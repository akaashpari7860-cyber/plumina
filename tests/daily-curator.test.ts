import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { PluminaRepository } from '../src/db/repository';
import { runDailyCurator } from '../src/lib/daily-curator';
import { canonicalizeUrl, isBlockedSourceDomain } from '../src/lib/dedupe';
import { detectSourceCopying, enforceVerifiedLinksOnly, verifyAndFinalizeDraft } from '../src/lib/gemini';
import type { TopicCandidate } from '../src/lib/sources';
import type { AppBindings } from '../src/types/app';
import { createAuthenticatedTestUser, createSeededTestEnv } from './helpers/test-db';

describe('Plumina Daily AI-Assisted Curator (HN, GitHub, Approved RSS + Gemini)', () => {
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

  it('canonicalizes URLs, strips tracking params, and blocks Reddit domains', () => {
    expect(canonicalizeUrl('https://www.Example.com/post/?utm_source=hn&b=2&a=1#top')).toBe(
      'https://example.com/post?a=1&b=2'
    );
    expect(isBlockedSourceDomain('https://www.reddit.com/r/programming')).toBe(true);
    expect(isBlockedSourceDomain('https://redd.it/abc123')).toBe(true);
    expect(canonicalizeUrl('https://reddit.com/r/webdev/comments/123')).toBeNull();
  });

  it('detects copied source text and strips hallucinated external URLs', () => {
    const sourceSummary =
      'Cloudflare launched a new zero-overhead SQLite read replica layer designed to reduce read latency for global Workers applications.';

    const copiedAttempt = `## Overview\n\n${sourceSummary}\n\nThis helps teams scale globally.`;
    expect(detectSourceCopying(sourceSummary, copiedAttempt).copied).toBe(true);

    const originalSynthesis =
      '## Why Edge Replicas Matter\n\nDistributing read-heavy workloads closer to visitors lowers tail latency without requiring teams to abandon simple relational modeling.';
    expect(detectSourceCopying(sourceSummary, originalSynthesis).copied).toBe(false);

    // Hallucinated URLs not in allowlist must be stripped to plain text while verified link stays intact
    const mdWithUnverified =
      'Read [primary](https://blog.cloudflare.com/post-1) and [invented](https://fake-benchmark.example/stats).';
    const cleaned = enforceVerifiedLinksOnly(mdWithUnverified, ['https://blog.cloudflare.com/post-1']);
    expect(cleaned).toContain('[primary](https://blog.cloudflare.com/post-1)');
    expect(cleaned).not.toContain('https://fake-benchmark.example/stats');
    expect(cleaned).toContain('invented');

    // Verify finalize rejects drafts that copy source text verbatim
    const candidate: TopicCandidate = {
      sourceType: 'rss',
      sourceName: 'Cloudflare Blog',
      title: 'Edge SQLite Replicas',
      url: 'https://blog.cloudflare.com/post-1',
      canonicalUrl: 'https://blog.cloudflare.com/post-1',
      titleFingerprint: 'fp-1',
      summary: sourceSummary,
      facts: [`Original title: Edge SQLite Replicas`],
      suggestedCategoryId: 'cat_edge',
      score: 80,
    };

    expect(() =>
      verifyAndFinalizeDraft(
        JSON.stringify({
          title: 'Edge SQLite Replicas Overview',
          excerpt: 'Short summary.',
          content_md: `${copiedAttempt} Adding extra filler words so minimum length passes while copied source text remains verbatim inside the article body for testing.`,
          tags: ['edge'],
        }),
        candidate,
        'gemini-3.5-flash-lite'
      )
    ).toThrow(/anti-copy/i);
  });

  it('picks 2 diverse non-Reddit topics, drafts original AI-assisted pending posts with source links, and skips duplicates on re-run', async () => {
    let geminiCallCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      // Hacker News top stories (includes a blocked Reddit link that MUST be skipped!)
      if (url === 'https://hacker-news.firebaseio.com/v0/topstories.json') {
        return new Response(JSON.stringify([101, 102]), { status: 200 });
      }
      if (url === 'https://hacker-news.firebaseio.com/v0/item/101.json') {
        return new Response(
          JSON.stringify({
            id: 101,
            type: 'story',
            title: 'Blocked Reddit thread should never be picked',
            url: 'https://www.reddit.com/r/programming/comments/xyz',
            score: 999,
            descendants: 400,
          }),
          { status: 200 }
        );
      }
      if (url === 'https://hacker-news.firebaseio.com/v0/item/102.json') {
        return new Response(
          JSON.stringify({
            id: 102,
            type: 'story',
            title: 'SQLite WAL Checkpoint Tuning for Serverless Apps',
            url: 'https://sqlite-notes.example.org/wal-tuning?utm_source=hn',
            score: 210,
            descendants: 85,
            time: 1766500000,
          }),
          { status: 200 }
        );
      }

      // GitHub Search API
      if (url.startsWith('https://api.github.com/search/repositories')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                full_name: 'plumina-lab/edge-markdown-ast',
                html_url: 'https://github.com/plumina-lab/edge-markdown-ast',
                description: 'Tiny zero-dependency Markdown AST utilities for edge workers.',
                language: 'TypeScript',
                stargazers_count: 1450,
                topics: ['markdown', 'cloudflare-workers'],
                updated_at: '2026-12-24T12:00:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }

      // Approved RSS feeds
      if (url.includes('blog.cloudflare.com')) {
        return new Response(
          `<?xml version="1.0"?><rss version="2.0"><channel><title>Cloudflare Blog</title>
            <item>
              <title>Observability Tracing Updates for Free Tier Workers</title>
              <link>https://blog.cloudflare.com/workers-tracing-updates/</link>
              <description>Improved trace sampling visibility for developers building lightweight edge services.</description>
              <pubDate>Thu, 24 Dec 2026 09:00:00 GMT</pubDate>
            </item>
          </channel></rss>`,
          { status: 200 }
        );
      }
      if (url.includes('web.dev') || url.includes('blog.google')) {
        return new Response('<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>', { status: 200 });
      }

      // Gemini API — verify key is sent strictly via header, NEVER in URL query string
      if (url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/')) {
        expect(url).not.toContain('key=');
        const headers = new Headers(init?.headers);
        expect(headers.get('x-goog-api-key')).toBe('test-gemini-secret-key');

        geminiCallCount += 1;
        const bodyText = String(init?.body ?? '');
        const isGitHub = bodyText.includes('edge-markdown-ast');
        const primaryUrl = isGitHub
          ? 'https://github.com/plumina-lab/edge-markdown-ast'
          : 'https://sqlite-notes.example.org/wal-tuning?utm_source=hn';

        const draftPayload = isGitHub
          ? {
              title: 'Why Lightweight Markdown Tooling Fits Edge Publishing',
              excerpt: 'An original look at why compact TypeScript parsing libraries matter under strict Worker CPU budgets.',
              content_md: `## Minimal Parsing at the Edge\n\nPublishing platforms deployed on serverless edge runtimes benefit when content rendering avoids heavy dependency trees. The open-source repository \`plumina-lab/edge-markdown-ast\` highlights ongoing community interest in compact TypeScript tooling.\n\n### Practical Questions for Builders\n\nBefore adopting any parser, teams should review the repository directly to evaluate security escaping, maintenance cadence, and edge compatibility.\n\n## Sources & Further Reading\n\n- [GitHub Repository](${primaryUrl})`,
              tags: ['typescript', 'edge-ssr', 'ai-assisted'],
              cover_theme: 'prism-cyan',
            }
          : {
              title: 'Understanding Write-Ahead Logging Tradeoffs in Embedded Databases',
              excerpt: 'Why Hacker News engineers are revisiting SQLite checkpoint behavior for modern serverless workloads.',
              content_md: `## Revisiting Storage Fundamentals\n\nEmbedded SQLite engines remain popular for edge and serverless services because operational simplicity often outweighs distributed complexity. A recent discussion drawing 210 points on Hacker News puts renewed attention on WAL checkpoint tuning.\n\n### What Readers Should Inspect\n\nConsult the primary write-up and community thread to compare how checkpoint intervals behave under your own write concurrency profile.\n\n## Sources & Further Reading\n\n- [Primary Write-Up](${primaryUrl})\n- [Hacker News Discussion](https://news.ycombinator.com/item?id=102)`,
              tags: ['d1-sqlite', 'cloudflare-workers', 'ai-assisted'],
              cover_theme: 'prism-violet',
            };

        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(draftPayload) }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected fetch URL in test: ${url}`);
    });

    // Run 1: Should pick 2 diverse topics, draft 2 AI-assisted pending posts
    const run1 = await runDailyCurator(env, { trigger: '0 7 * * *' });
    expect(run1.ok).toBe(true);
    expect(run1.createdPosts).toHaveLength(2);
    expect(geminiCallCount).toBe(2);

    // Ensure diverse source types (not both from same source)
    const sourceTypes = new Set(run1.selectedTopics.map((t) => t.sourceType));
    expect(sourceTypes.size).toBe(2);

    // Every generated draft must be status='pending', ai_assisted=1, and hidden publicly until admin approves
    const repo = new PluminaRepository(env.DB);
    for (const created of run1.createdPosts) {
      expect(created.status).toBe('pending');
      expect(created.aiAssisted).toBe(true);
      const dbPost = await repo.getPostById(created.id);
      expect(dbPost?.status).toBe('pending');
      expect(dbPost?.ai_assisted).toBe(1);
      expect(dbPost?.source_url).toBeTruthy();
      expect(dbPost?.content_md).toContain(created.sourceUrl);

      const publicRes = await app.fetch(new Request(`https://plumina.workers.dev/articles/${created.slug}`), env);
      expect(publicRes.status).toBe(404);
    }

    // Run 2 (same day / same items): Must skip ALL already-ingested topics as duplicates!
    const run2 = await runDailyCurator(env, { trigger: '0 7 * * *', targetCount: 2 });
    expect(run2.skippedDuplicates).toBeGreaterThanOrEqual(2);
    // Only the 1 remaining fresh RSS item (Cloudflare Blog) could be drafted, never the 2 already drafted
    expect(run2.createdPosts.length).toBeLessThanOrEqual(1);
    const run1Urls = new Set(run1.createdPosts.map((p) => p.sourceUrl));
    for (const p of run2.createdPosts) {
      expect(run1Urls.has(p.sourceUrl)).toBe(false);
    }

    // Run 3: All 3 items are now in ingested_topics -> 0 created, 3 skipped duplicates
    const run3 = await runDailyCurator(env, { trigger: '0 7 * * *', targetCount: 2 });
    expect(run3.createdPosts).toHaveLength(0);
    expect(run3.skippedDuplicates).toBeGreaterThanOrEqual(3);

    // Admin approves one AI-assisted post -> public page & RSS show "AI-assisted" label + source link
    const admin = await createAuthenticatedTestUser(env, {
      sub: 'g-admin-cron',
      email: 'admin@plumina.dev',
      name: 'Plumina Admin',
      isAdmin: true,
    });
    const firstPost = run1.createdPosts[0]!;
    const approveRes = await app.fetch(
      new Request(`https://plumina.workers.dev/api/admin/posts/${firstPost.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ note: 'Verified source links' }),
      }),
      env
    );
    expect(approveRes.status).toBe(200);

    const liveArticle = await app.fetch(new Request(`https://plumina.workers.dev/articles/${firstPost.slug}`), env);
    expect(liveArticle.status).toBe(200);
    const html = await liveArticle.text();
    expect(html).toContain('AI-assisted');
    expect(html).toContain(firstPost.sourceUrl);
    expect(html).not.toMatch(/\breddit\b/i);

    const rssRes = await app.fetch(new Request('https://plumina.workers.dev/rss.xml'), env);
    expect(await rssRes.text()).toContain('<category>AI-assisted</category>');
  });

  it('restricts manual cron trigger & approved RSS management strictly to admin and blocks Reddit feeds', async () => {
    const writer = await createAuthenticatedTestUser(env, {
      sub: 'g-writer-cron',
      email: 'writer@example.com',
      name: 'Regular Writer',
      isAdmin: false,
    });
    const admin = await createAuthenticatedTestUser(env, {
      sub: 'g-admin-feeds',
      email: 'admin@plumina.dev',
      name: 'Plumina Admin',
      isAdmin: true,
    });

    // Non-admin CANNOT trigger cron or add feeds (403)
    const writerCron = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/cron/run', {
        method: 'POST',
        headers: { Cookie: writer.cookie, 'X-CSRF-Token': writer.csrfToken },
      }),
      env
    );
    expect(writerCron.status).toBe(403);

    const writerFeed = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/feeds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({ name: 'Test', feedUrl: 'https://example.com/rss.xml', categoryId: 'cat_edge' }),
      }),
      env
    );
    expect(writerFeed.status).toBe(403);

    // Admin CANNOT add a Reddit RSS feed (400)
    const redditFeed = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/feeds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({
          name: 'Reddit Prog',
          feedUrl: 'https://www.reddit.com/r/programming/.rss',
          categoryId: 'cat_edge',
        }),
      }),
      env
    );
    expect(redditFeed.status).toBe(400);

    // Admin CAN add a valid HTTPS non-Reddit feed (201)
    const goodFeed = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/feeds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({
          name: 'MDN Web Docs Blog',
          feedUrl: 'https://developer.mozilla.org/en-US/blog/rss.xml',
          categoryId: 'cat_openweb',
        }),
      }),
      env
    );
    expect(goodFeed.status).toBe(201);
  });
});
