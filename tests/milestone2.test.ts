import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { checkRateLimit } from '../src/lib/rate-limit';
import { renderSafeCommentHtml, sanitizeHttpUrl, sanitizeReturnPath } from '../src/lib/sanitize';
import type { AppBindings } from '../src/types/app';
import { createAuthenticatedTestUser, createSeededTestEnv } from './helpers/test-db';

describe('Plumina Milestone 2: Auth, Studio, Moderation, Engagement, Sanitization & Rate Limits', () => {
  let env: AppBindings;
  let close: () => void;
  const app = createApp();

  beforeEach(() => {
    const setup = createSeededTestEnv();
    env = setup.env;
    close = setup.close;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    close();
  });

  it('completes Google OAuth PKCE flow, assigns admin role strictly to ADMIN_EMAIL, and blocks open redirects', async () => {
    expect(sanitizeReturnPath('//evil.com')).toBe('/studio');
    expect(sanitizeReturnPath('/studio/posts/new')).toBe('/studio/posts/new');

    // Step 1: Start OAuth
    const startRes = await app.fetch(
      new Request('https://plumina.workers.dev/auth/google?next=//evil.com'),
      env
    );
    expect(startRes.status).toBe(302);
    const location = startRes.headers.get('location') ?? '';
    expect(location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    expect(location).toContain('code_challenge_method=S256');
    const oauthUrl = new URL(location);
    const state = oauthUrl.searchParams.get('state')!;
    const setCookie = startRes.headers.get('set-cookie')!;
    const oauthCookiePair = setCookie.split(';')[0]!;

    // Tampered state must fail
    const badCallback = await app.fetch(
      new Request('https://plumina.workers.dev/auth/google/callback?code=abc&state=tampered', {
        headers: { Cookie: oauthCookiePair },
      }),
      env
    );
    expect(badCallback.status).toBe(302);
    expect(badCallback.headers.get('location')).toBe('/login?error=state_mismatch');

    // Mock Google token + userinfo for ADMIN_EMAIL
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://openidconnect.googleapis.com/v1/userinfo') {
        return new Response(
          JSON.stringify({
            sub: 'google-sub-admin-1',
            email: 'admin@plumina.dev',
            email_verified: true,
            name: 'Akaash Admin',
            picture: 'https://lh3.googleusercontent.com/avatar.png',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const cbRes = await app.fetch(
      new Request(`https://plumina.workers.dev/auth/google/callback?code=valid-code&state=${encodeURIComponent(state)}`, {
        headers: { Cookie: oauthCookiePair },
      }),
      env
    );
    expect(cbRes.status).toBe(302);
    // Open redirect //evil.com fell back to /studio
    expect(cbRes.headers.get('location')).toBe('/studio');
    const cookies = cbRes.headers.getSetCookie();
    const sessionCookie = cookies.find((c) => c.startsWith('plumina_session='))!;
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');

    // Admin can open /admin/moderation
    const modRes = await app.fetch(
      new Request('https://plumina.workers.dev/admin/moderation', {
        headers: { Cookie: sessionCookie.split(';')[0]! },
      }),
      env
    );
    expect(modRes.status).toBe(200);
    expect(await modRes.text()).toContain('Moderation Queue');
  });

  it('enforces writer pending workflow and admin-only approve/reject permissions on the server', async () => {
    const writer = await createAuthenticatedTestUser(env, {
      sub: 'g-writer-1',
      email: 'writer@example.com',
      name: 'Nadia Writer',
      isAdmin: false,
    });
    const otherWriter = await createAuthenticatedTestUser(env, {
      sub: 'g-writer-2',
      email: 'other@example.com',
      name: 'Sam Other',
      isAdmin: false,
    });
    const admin = await createAuthenticatedTestUser(env, {
      sub: 'g-admin-1',
      email: 'admin@plumina.dev',
      name: 'Plumina Owner',
      isAdmin: true,
    });

    // 1. Writer autosaves a draft
    const autosaveRes = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/autosave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({
          title: 'Edge Patterns for Plumina Writers',
          excerpt: 'How independent writers publish safely at the edge.',
          contentMd: '## Draft Section\n\nTesting autosave with **Markdown** and <script>alert(1)</script>.',
          categoryId: 'cat_edge',
          tags: 'cloudflare-workers, edge-ssr',
        }),
      }),
      env
    );
    expect(autosaveRes.status).toBe(201);
    const autosaveData = (await autosaveRes.json()) as { ok: boolean; post: { id: string; slug: string; status: string } };
    expect(autosaveData.post.status).toBe('draft');
    const postId = autosaveData.post.id;
    const postSlug = autosaveData.post.slug;

    // 2. Another writer CANNOT edit or delete this post (403 Forbidden)
    const hijackEdit = await app.fetch(
      new Request(`https://plumina.workers.dev/studio/posts/${postId}`, {
        headers: { Cookie: otherWriter.cookie },
      }),
      env
    );
    expect(hijackEdit.status).toBe(403);

    const hijackDelete = await app.fetch(
      new Request(`https://plumina.workers.dev/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { Cookie: otherWriter.cookie, 'X-CSRF-Token': otherWriter.csrfToken },
      }),
      env
    );
    expect(hijackDelete.status).toBe(403);

    // 3. Writer CANNOT publish directly (403 Forbidden)
    const directPublishAttempt = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({
          postId,
          title: 'Edge Patterns for Plumina Writers',
          contentMd: '## Draft Section\n\nThis body is plenty long enough to attempt publishing directly.',
          categoryId: 'cat_edge',
          action: 'publish',
        }),
      }),
      env
    );
    expect(directPublishAttempt.status).toBe(403);

    // 4. Writer submits post -> transitions strictly to 'pending'
    const submitRes = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({
          postId,
          title: 'Edge Patterns for Plumina Writers',
          excerpt: 'How independent writers publish safely at the edge.',
          contentMd: '## Draft Section\n\nThis body is plenty long enough to submit for admin editorial review.',
          categoryId: 'cat_edge',
          coverImageUrl: 'https://images.example.org/editorial-photo.jpg',
          coverImageCredit: 'Photo by Nadia Writer / CC BY 4.0',
          tags: 'cloudflare-workers, unapproved-secret-tag',
          action: 'submit',
        }),
      }),
      env
    );
    expect(submitRes.status).toBe(200);
    const submitData = (await submitRes.json()) as { post: { status: string } };
    expect(submitData.post.status).toBe('pending');

    // Pending post AND its brand-new tag must NOT leak publicly yet (404 / omitted from Home & Sitemap)
    const publicBeforeApprove = await app.fetch(
      new Request(`https://plumina.workers.dev/articles/${postSlug}`),
      env
    );
    expect(publicBeforeApprove.status).toBe(404);

    const homeBeforeApprove = await (await app.fetch(new Request('https://plumina.workers.dev/'), env)).text();
    expect(homeBeforeApprove).not.toContain('unapproved-secret-tag');
    const tagBeforeApprove = await app.fetch(
      new Request('https://plumina.workers.dev/tags/unapproved-secret-tag'),
      env
    );
    expect(tagBeforeApprove.status).toBe(404);

    // 5. Writer CANNOT access /admin/moderation or approve/reject (403 Forbidden)
    const writerAdminPage = await app.fetch(
      new Request('https://plumina.workers.dev/admin/moderation', {
        headers: { Cookie: writer.cookie },
      }),
      env
    );
    expect(writerAdminPage.status).toBe(403);

    const writerApproveAttempt = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${postId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({ note: 'self approve' }),
      }),
      env
    );
    expect(writerApproveAttempt.status).toBe(403);

    // 6. Admin rejects first -> status becomes 'rejected' with note
    const rejectRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${postId}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ note: 'Please add a benchmark section.' }),
      }),
      env
    );
    expect(rejectRes.status).toBe(200);
    const rejectData = (await rejectRes.json()) as { post: { status: string; moderationNote: string } };
    expect(rejectData.post.status).toBe('rejected');
    expect(rejectData.post.moderationNote).toBe('Please add a benchmark section.');

    // 7. Admin approves -> status becomes 'published' and is immediately live & sanitized
    const approveRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${postId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ note: 'Great read!' }),
      }),
      env
    );
    expect(approveRes.status).toBe(200);
    const approveData = (await approveRes.json()) as { post: { status: string } };
    expect(approveData.post.status).toBe('published');

    const publicAfterApprove = await app.fetch(
      new Request(`https://plumina.workers.dev/articles/${postSlug}`),
      env
    );
    expect(publicAfterApprove.status).toBe(200);
    const articleHtml = await publicAfterApprove.text();
    expect(articleHtml).toContain('Edge Patterns for Plumina Writers');
    expect(articleHtml).toContain('https://images.example.org/editorial-photo.jpg');
    expect(articleHtml).toContain('Image credit: Photo by Nadia Writer / CC BY 4.0');
    expect(articleHtml).not.toContain('<script>alert(1)</script>');
  });

  it('sanitizes live Markdown previews, profiles, and comments while enforcing CSRF and comment delete ownership', async () => {
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpUrl('https://plumina.workers.dev')).toBe('https://plumina.workers.dev/');

    const safeComment = renderSafeCommentHtml('Hello <img src=x onerror=alert(1)> [bad](javascript:alert(1)) **nice**');
    expect(safeComment.bodyHtml).not.toContain('<img');
    expect(safeComment.bodyHtml).not.toContain('javascript:');
    expect(safeComment.bodyHtml).toContain('&lt;img');
    expect(safeComment.bodyHtml).toContain('<strong>nice</strong>');

    const userA = await createAuthenticatedTestUser(env, {
      sub: 'g-user-a',
      email: 'a@example.com',
      name: 'User Alpha',
    });
    const userB = await createAuthenticatedTestUser(env, {
      sub: 'g-user-b',
      email: 'b@example.com',
      name: 'User Beta',
    });

    // Missing CSRF token must be rejected with 403
    const missingCsrf = await app.fetch(
      new Request('https://plumina.workers.dev/api/markdown/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userA.cookie },
        body: JSON.stringify({ markdown: '## Hi' }),
      }),
      env
    );
    expect(missingCsrf.status).toBe(403);

    // Valid live Markdown preview sanitizes XSS
    const previewRes = await app.fetch(
      new Request('https://plumina.workers.dev/api/markdown/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          'X-CSRF-Token': userA.csrfToken,
        },
        body: JSON.stringify({ markdown: '## Hello\n\n<script>evil()</script> [ok](https://plumina.workers.dev)' }),
      }),
      env
    );
    expect(previewRes.status).toBe(200);
    const previewData = (await previewRes.json()) as { html: string; toc: Array<{ id: string }> };
    expect(previewData.html).not.toContain('<script>');
    expect(previewData.toc[0]?.id).toBe('hello');

    // Profile update sanitizes unsafe URLs
    const form = new URLSearchParams({
      _csrf: userA.csrfToken,
      name: 'Alpha Updated',
      title: 'Edge Writer',
      bio: 'Writes about Cloudflare Workers.',
      location: 'Austin, TX',
      avatar_color: '#06b6d4',
      avatar_url: 'javascript:alert(1)',
      website_url: 'https://alpha.example.com',
      x_handle: '@alpha_dev',
      github_handle: 'alpha-gh',
    });
    const profileRes = await app.fetch(
      new Request('https://plumina.workers.dev/profile/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: userA.cookie },
        body: form.toString(),
      }),
      env
    );
    expect(profileRes.status).toBe(302);
    const authorPage = await app.fetch(new Request(`https://plumina.workers.dev/authors/${userA.user.slug}`), env);
    const authorHtml = await authorPage.text();
    expect(authorHtml).toContain('Alpha Updated');
    expect(authorHtml).toContain('Austin, TX');
    expect(authorHtml).toContain('https://alpha.example.com/');
    expect(authorHtml).not.toContain('javascript:');

    // Comments + Ownership Enforcement
    const commentRes = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/post_01/comments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          'X-CSRF-Token': userA.csrfToken,
        },
        body: JSON.stringify({ body: 'Great article! <script>alert(1)</script>' }),
      }),
      env
    );
    expect(commentRes.status).toBe(201);
    const commentData = (await commentRes.json()) as { comment: { id: string; body_html: string } };
    expect(commentData.comment.body_html).not.toContain('<script>');

    // User B cannot delete User A's comment (403)
    const forbiddenDel = await app.fetch(
      new Request(`https://plumina.workers.dev/api/comments/${commentData.comment.id}`, {
        method: 'DELETE',
        headers: { Cookie: userB.cookie, 'X-CSRF-Token': userB.csrfToken },
      }),
      env
    );
    expect(forbiddenDel.status).toBe(403);

    // User A can delete their own comment (200)
    const ownDel = await app.fetch(
      new Request(`https://plumina.workers.dev/api/comments/${commentData.comment.id}`, {
        method: 'DELETE',
        headers: { Cookie: userA.cookie, 'X-CSRF-Token': userA.csrfToken },
      }),
      env
    );
    expect(ownDel.status).toBe(200);
  });

  it('supports likes, bookmarks, follows (blocking self-follow), and D1 rate limits', async () => {
    const reader = await createAuthenticatedTestUser(env, {
      sub: 'g-reader-1',
      email: 'reader@example.com',
      name: 'Riley Reader',
    });

    // Like toggle on + off
    const like1 = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/post_01/like', {
        method: 'POST',
        headers: { Cookie: reader.cookie, 'X-CSRF-Token': reader.csrfToken },
      }),
      env
    );
    expect(like1.status).toBe(200);
    expect(await like1.json()).toMatchObject({ ok: true, liked: true, likeCount: 1 });

    // Bookmark toggle + appears on /bookmarks
    const bm1 = await app.fetch(
      new Request('https://plumina.workers.dev/api/posts/post_01/bookmark', {
        method: 'POST',
        headers: { Cookie: reader.cookie, 'X-CSRF-Token': reader.csrfToken },
      }),
      env
    );
    expect(bm1.status).toBe(200);
    expect(await bm1.json()).toMatchObject({ ok: true, bookmarked: true, bookmarkCount: 1 });

    // Follow Aria Chen + block self-follow
    const followSelf = await app.fetch(
      new Request(`https://plumina.workers.dev/api/authors/${reader.user.id}/follow`, {
        method: 'POST',
        headers: { Cookie: reader.cookie, 'X-CSRF-Token': reader.csrfToken },
      }),
      env
    );
    expect(followSelf.status).toBe(400);

    const followAria = await app.fetch(
      new Request('https://plumina.workers.dev/api/authors/auth_aria/follow', {
        method: 'POST',
        headers: { Cookie: reader.cookie, 'X-CSRF-Token': reader.csrfToken },
      }),
      env
    );
    expect(followAria.status).toBe(200);
    expect(await followAria.json()).toMatchObject({ ok: true, following: true, followerCount: 1 });

    // /bookmarks shows both bookmarked post AND followed author's posts
    const bookmarksPage = await app.fetch(
      new Request('https://plumina.workers.dev/bookmarks', {
        headers: { Cookie: reader.cookie },
      }),
      env
    );
    expect(bookmarksPage.status).toBe(200);
    const bmHtml = await bookmarksPage.text();
    expect(bmHtml).toContain('Designing Futuristic Interfaces That Stay Effortlessly Readable');
    expect(bmHtml).toContain('Building Zero-Cost Publishing on Cloudflare Workers and D1');

    // Rate limit enforcement: D1 window blocks after limit and resets after window expires
    const now = 1_750_000_000_000;
    const r1 = await checkRateLimit(env.DB, 'comment', 'user:rl-test', { limit: 2, windowSeconds: 60 }, now);
    const r2 = await checkRateLimit(env.DB, 'comment', 'user:rl-test', { limit: 2, windowSeconds: 60 }, now + 1000);
    const r3 = await checkRateLimit(env.DB, 'comment', 'user:rl-test', { limit: 2, windowSeconds: 60 }, now + 2000);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);

    // After window expires, counter resets cleanly
    const r4 = await checkRateLimit(env.DB, 'comment', 'user:rl-test', { limit: 2, windowSeconds: 60 }, now + 61_000);
    expect(r4.allowed).toBe(true);
    expect(r4.count).toBe(1);

    // HTTP-level 429 check on comments endpoint (15/10min default -> 16th returns 429 + Retry-After)
    let status429Seen = false;
    for (let i = 0; i < 16; i += 1) {
      const res = await app.fetch(
        new Request('https://plumina.workers.dev/api/posts/post_01/comments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: reader.cookie,
            'X-CSRF-Token': reader.csrfToken,
          },
          body: JSON.stringify({ body: `Rate limit probe comment #${i}` }),
        }),
        env
      );
      if (res.status === 429) {
        status429Seen = true;
        expect(res.headers.get('retry-after')).toBeTruthy();
        break;
      }
    }
    expect(status429Seen).toBe(true);
  });
});
