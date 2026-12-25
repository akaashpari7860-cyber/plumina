import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { PluminaRepository } from '../src/db/repository';
import { runDailyCurator } from '../src/lib/daily-curator';
import { renderMarkdown } from '../src/lib/markdown';
import {
  UNSPLASH_HOME_URL,
  buildUnsplashReferralUrl,
  buildUnsplashSearchQuery,
  extractInlineImages,
  insertInlineImagesIntoMarkdown,
  isAllowedUnsplashDownloadLocation,
  isAllowedUnsplashImageUrl,
  removeInlineImageFromMarkdown,
  replaceInlineImageInMarkdown,
  searchUnsplashPhotos,
  triggerUnsplashDownload,
} from '../src/lib/unsplash';
import type { AppBindings } from '../src/types/app';
import { createAuthenticatedTestUser, createSeededTestEnv } from './helpers/test-db';

function makeUnsplashApiPayload() {
  return {
    total: 3,
    results: [
      {
        id: 'photo_cover_1',
        alt_description: 'Minimalist wooden desk with warm sunlight',
        urls: {
          regular: 'https://images.unsplash.com/photo-1111?ixid=abc123&w=1080&q=80',
          small: 'https://images.unsplash.com/photo-1111?ixid=abc123&w=400&q=80',
        },
        links: {
          download_location: 'https://api.unsplash.com/photos/photo_cover_1/download?ixid=abc123',
        },
        user: {
          name: 'Alex Morgan',
          username: 'alexmorgan',
          links: { html: 'https://unsplash.com/@alexmorgan' },
        },
      },
      {
        id: 'photo_inline_1',
        alt_description: 'Clean architectural concrete gallery wall',
        urls: {
          regular: 'https://images.unsplash.com/photo-2222?ixid=def456&w=1080&q=80',
          small: 'https://images.unsplash.com/photo-2222?ixid=def456&w=400&q=80',
        },
        links: {
          download_location: 'https://api.unsplash.com/photos/photo_inline_1/download?ixid=def456',
        },
        user: {
          name: 'Priya Nair',
          username: 'priyanair',
          links: { html: 'https://unsplash.com/@priyanair' },
        },
      },
      {
        id: 'photo_inline_2',
        alt_description: 'Open notebook beside laptop in calm studio',
        urls: {
          regular: 'https://images.unsplash.com/photo-3333?ixid=ghi789&w=1080&q=80',
          small: 'https://images.unsplash.com/photo-3333?ixid=ghi789&w=400&q=80',
        },
        links: {
          download_location: 'https://api.unsplash.com/photos/photo_inline_2/download?ixid=ghi789',
        },
        user: {
          name: 'Lukas Lind',
          username: 'lukaslind',
          links: { html: 'https://unsplash.com/@lukaslind' },
        },
      },
    ],
  };
}

describe('Plumina Unsplash API integration & guidelines compliance', () => {
  let env: AppBindings;
  let close: () => void;
  const app = createApp();

  beforeEach(() => {
    const setup = createSeededTestEnv();
    env = { ...setup.env, UNSPLASH_ACCESS_KEY: 'test-unsplash-secret-key' };
    close = setup.close;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    close();
  });

  it('enforces UTM referral attribution, direct hotlink validation, SSRF-safe download_location, and Markdown figures', () => {
    expect(buildUnsplashReferralUrl('https://unsplash.com/@janedoe')).toBe(
      'https://unsplash.com/@janedoe?utm_source=plumina&utm_medium=referral'
    );
    expect(buildUnsplashReferralUrl('https://evil.example.com/@janedoe')).toBe(UNSPLASH_HOME_URL);

    expect(isAllowedUnsplashImageUrl('https://images.unsplash.com/photo-123?ixid=xyz')).toBe(true);
    expect(isAllowedUnsplashImageUrl('https://evil.example.com/photo.jpg')).toBe(false);

    expect(isAllowedUnsplashDownloadLocation('https://api.unsplash.com/photos/abc/download?ixid=xyz')).toBe(true);
    expect(isAllowedUnsplashDownloadLocation('https://attacker.example.com/steal-key')).toBe(false);

    expect(buildUnsplashSearchQuery({ title: 'How to Build Typography Systems for Calm Reading', tags: ['Design'] })).toContain('typography');

    const md = [
      '## First Section',
      'Some opening copy.',
      '',
      '![Warm wooden studio desk](https://images.unsplash.com/photo-1111?ixid=abc123&w=1080)',
      '*Photo by [Alex Morgan](https://unsplash.com/@alexmorgan?utm_source=plumina&utm_medium=referral) on [Unsplash](https://unsplash.com/?utm_source=plumina&utm_medium=referral)*',
    ].join('\n');

    const rendered = renderMarkdown(md);
    expect(rendered.html).toContain('<figure class="article-inline-figure">');
    expect(rendered.html).toContain('src="https://images.unsplash.com/photo-1111?ixid=abc123&amp;w=1080"');
    expect(rendered.html).toContain('alt="Warm wooden studio desk"');
    expect(rendered.html).toContain('Photo by <a href="https://unsplash.com/@alexmorgan?utm_source=plumina&amp;utm_medium=referral"');
    expect(rendered.html).toContain('on <a href="https://unsplash.com/?utm_source=plumina&amp;utm_medium=referral"');

    const extracted = extractInlineImages(md);
    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.authorName).toBe('Alex Morgan');
  });

  it('never calls download_location during search previews, and blocks non-Unsplash download_location URLs', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('https://api.unsplash.com/search/photos')) {
        expect((init?.headers as Record<string, string>)?.Authorization).toBe('Client-ID test-unsplash-secret-key');
        return new Response(JSON.stringify(makeUnsplashApiPayload()), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-Ratelimit-Remaining': '48' },
        });
      }
      throw new Error(`Unexpected fetch during search: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const search = await searchUnsplashPhotos({
      accessKey: 'test-unsplash-secret-key',
      query: 'minimalist workspace',
    });

    expect(search.ok).toBe(true);
    expect(search.photos).toHaveLength(3);
    expect(search.photos[0]?.url).toContain('https://images.unsplash.com/photo-1111?ixid=abc123');
    expect(search.photos[0]?.authorUrl).toContain('utm_source=plumina&utm_medium=referral');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // SSRF guard: must never send Authorization to a non-api.unsplash.com URL
    const blocked = await triggerUnsplashDownload('test-unsplash-secret-key', 'https://evil.example.com/download');
    expect(blocked.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetches 1 cover + up to 2 in-article images for longer drafts, calls download_location, and degrades cleanly on rate limits', async () => {
    const trackedDownloads: string[] = [];
    let rateLimited = false;

    const longBody = [
      '## Architecture Overview',
      'Modern web teams can keep publishing infrastructure lightweight and dependable by rendering HTML on the server while keeping databases tightly indexed. '.repeat(14),
      '',
      '## Practical Patterns',
      'Using clear separation between ingestion, draft generation, and human editorial review keeps quality high without adding operational overhead. '.repeat(14),
      '',
      '## Looking Ahead',
      'Small independent publications thrive when pages load rapidly and readers are never distracted by heavy client scripts or invasive popups. '.repeat(14),
      '',
      '## Primary Source',
      'Read more at [Cloudflare Blog](https://blog.cloudflare.com/workers-d1-guide).',
    ].join('\n');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

        if (url.includes('hacker-news.firebaseio.com/v0/topstories.json')) {
          return new Response(JSON.stringify([101]), { status: 200 });
        }
        if (url.includes('hacker-news.firebaseio.com/v0/item/101.json')) {
          return new Response(
            JSON.stringify({
              id: 101,
              type: 'story',
              title: 'Lightweight Publishing on Workers and SQLite',
              url: 'https://blog.cloudflare.com/workers-d1-guide',
              score: 210,
            }),
            { status: 200 }
          );
        }
        if (url.includes('api.github.com/search/repositories')) {
          return new Response(JSON.stringify({ items: [] }), { status: 200 });
        }
        if (url.includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          title: 'Calm Server-Rendered Publishing With SQLite',
                          excerpt: 'How lightweight tools keep publishing fast and dependable.',
                          cover_theme: 'prism-cyan',
                          tags: ['Web', 'Publishing', 'SQLite'],
                          content_md: longBody,
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.startsWith('https://api.unsplash.com/search/photos')) {
          if (rateLimited) {
            return new Response('Rate Limit Exceeded', {
              status: 403,
              headers: { 'X-Ratelimit-Remaining': '0' },
            });
          }
          return new Response(JSON.stringify(makeUnsplashApiPayload()), {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'X-Ratelimit-Remaining': '45' },
          });
        }
        if (url.startsWith('https://api.unsplash.com/photos/') && url.includes('/download')) {
          trackedDownloads.push(url);
          return new Response(JSON.stringify({ url: 'https://images.unsplash.com/download-tracked' }), { status: 200 });
        }

        return new Response('', { status: 404 });
      })
    );

    const run1 = await runDailyCurator(env, { trigger: 'test', targetCount: 1 });
    expect(run1.ok).toBe(true);
    expect(run1.createdPosts).toHaveLength(1);

    const repo = new PluminaRepository(env.DB);
    const created = await repo.getPostById(run1.createdPosts[0]!.id);
    expect(created).not.toBeNull();
    expect(created?.cover_image_url).toBe('https://images.unsplash.com/photo-1111?ixid=abc123&w=1080&q=80');
    expect(created?.cover_image_author_name).toBe('Alex Morgan');
    expect(created?.cover_image_author_url).toContain('utm_source=plumina&utm_medium=referral');
    expect(created?.cover_image_alt).toBe('Minimalist wooden desk with warm sunlight');

    // Longer post got 2 unique in-article images
    const inline = extractInlineImages(created!.content_md);
    expect(inline).toHaveLength(2);
    expect(inline[0]?.url).toContain('photo-2222');
    expect(inline[1]?.url).toContain('photo-3333');

    // Download tracking fired for all 3 selected images (1 cover + 2 inline)
    expect(trackedDownloads).toHaveLength(3);

    // Now test rate-limit resilience: draft STILL gets created cleanly without an image
    rateLimited = true;
    const secondRunEnv = createSeededTestEnv();
    try {
      const limitedEnv: AppBindings = { ...secondRunEnv.env, UNSPLASH_ACCESS_KEY: 'test-unsplash-secret-key' };
      const run2 = await runDailyCurator(limitedEnv, { trigger: 'test_rate_limit', targetCount: 1 });
      expect(run2.ok).toBe(true);
      expect(run2.createdPosts).toHaveLength(1);
      const repo2 = new PluminaRepository(limitedEnv.DB);
      const createdNoImg = await repo2.getPostById(run2.createdPosts[0]!.id);
      expect(createdNoImg?.cover_image_url).toBeNull();
      expect(extractInlineImages(createdNoImg!.content_md)).toHaveLength(0);
    } finally {
      secondRunEnv.close();
    }
  });

  it('supports admin preview, change, remove in moderation AND Fetch image on published posts (blocking non-admins)', async () => {
    const admin = await createAuthenticatedTestUser(env, {
      sub: 'admin-unsplash',
      email: 'admin@plumina.dev',
      name: 'Plumina Admin',
      isAdmin: true,
    });
    const writer = await createAuthenticatedTestUser(env, {
      sub: 'writer-unsplash',
      email: 'writer@example.com',
      name: 'Maya Writer',
      isAdmin: false,
    });

    const repo = new PluminaRepository(env.DB);
    const publishedList = await repo.listPublishedPosts({ limit: 1 });
    const publishedPost = publishedList[0]!;

    const trackedDownloads: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.startsWith('https://api.unsplash.com/search/photos')) {
          return new Response(JSON.stringify(makeUnsplashApiPayload()), {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'X-Ratelimit-Remaining': '42' },
          });
        }
        if (url.startsWith('https://api.unsplash.com/photos/') && url.includes('/download')) {
          trackedDownloads.push(url);
          return new Response(JSON.stringify({ url: 'ok' }), { status: 200 });
        }
        return new Response('', { status: 404 });
      })
    );

    // Non-admin must get 403 on all Unsplash admin endpoints
    const forbiddenFetch = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/fetch`, {
        method: 'POST',
        headers: {
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
          'Content-Type': 'application/json',
        },
        body: '{}',
      }),
      env
    );
    expect(forbiddenFetch.status).toBe(403);

    // Search preview (should NOT call download_location)
    const searchRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/search`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: 'minimalist design' }),
      }),
      env
    );
    expect(searchRes.status).toBe(200);
    const searchData = (await searchRes.json()) as { ok: boolean; photos: Array<{ id: string; url: string; authorName: string; authorUrl: string; downloadLocation: string; alt: string; thumbUrl: string }> };
    expect(searchData.ok).toBe(true);
    expect(searchData.photos).toHaveLength(3);
    expect(trackedDownloads).toHaveLength(0);

    // "Fetch image" on a published post updates its cover & triggers download_location
    const fetchRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/fetch`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ includeInline: false }),
      }),
      env
    );
    expect(fetchRes.status).toBe(200);
    expect(trackedDownloads).toHaveLength(1);

    // Live article page now displays linked "Photo by Alex Morgan on Unsplash" + alt text, and NEVER exposes UNSPLASH_ACCESS_KEY
    const articleRes = await app.fetch(
      new Request(`https://plumina.workers.dev/articles/${publishedPost.slug}`, {
        headers: { Cookie: admin.cookie },
      }),
      env
    );
    const articleHtml = await articleRes.text();
    expect(articleHtml).toContain('Photo by');
    expect(articleHtml).toContain('Alex Morgan');
    expect(articleHtml).toContain('https://unsplash.com/@alexmorgan?utm_source=plumina&amp;utm_medium=referral');
    expect(articleHtml).toContain('alt="Minimalist wooden desk with warm sunlight"');
    expect(articleHtml).toContain('Fetch image');
    expect(articleHtml).not.toContain('test-unsplash-secret-key');

    // Select a different cover photo explicitly (triggers download_location)
    const selectRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/select`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target: 'cover', photo: searchData.photos[1] }),
      }),
      env
    );
    expect(selectRes.status).toBe(200);
    expect(trackedDownloads).toHaveLength(2);
    const afterSelect = await repo.getPostById(publishedPost.id);
    expect(afterSelect?.cover_image_author_name).toBe('Priya Nair');

    // Add and then remove an in-article image
    const addInline = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/select`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target: 'inline', slotIndex: 0, photo: searchData.photos[2] }),
      }),
      env
    );
    expect(addInline.status).toBe(200);
    const withInline = await repo.getPostById(publishedPost.id);
    expect(extractInlineImages(withInline!.content_md)).toHaveLength(1);

    const removeInline = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/remove`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target: 'inline', slotIndex: 0 }),
      }),
      env
    );
    expect(removeInline.status).toBe(200);
    const withoutInline = await repo.getPostById(publishedPost.id);
    expect(extractInlineImages(withoutInline!.content_md)).toHaveLength(0);

    // Remove cover photo cleanly
    const removeCover = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${publishedPost.id}/images/remove`, {
        method: 'POST',
        headers: {
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target: 'cover' }),
      }),
      env
    );
    expect(removeCover.status).toBe(200);
    const withoutCover = await repo.getPostById(publishedPost.id);
    expect(withoutCover?.cover_image_url).toBeNull();

    // Moderation page renders image controls cleanly for published tab too
    const modRes = await app.fetch(
      new Request('https://plumina.workers.dev/admin/moderation?status=published', {
        headers: { Cookie: admin.cookie },
      }),
      env
    );
    expect(modRes.status).toBe(200);
    const modHtml = await modRes.text();
    expect(modHtml).toContain('Fetch image');
    expect(modHtml).toContain('Choose cover');
    expect(modHtml).not.toContain('test-unsplash-secret-key');

    // Pure Markdown helpers sanity check
    const replaced = replaceInlineImageInMarkdown(
      insertInlineImagesIntoMarkdown('## One\nPara.\n\n## Two\nPara.', [searchData.photos[0] as never]),
      0,
      searchData.photos[1] as never
    );
    expect(replaced).toContain('Priya Nair');
    expect(removeInlineImageFromMarkdown(replaced, 0)).not.toContain('Priya Nair');
  });
});
