import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { AppBindings } from '../src/types/app';
import { createSeededTestEnv } from './helpers/test-db';

describe('Plumina Milestone 1 HTTP routes', () => {
  let env: AppBindings;
  let close: () => void;
  const app = createApp();

  beforeEach(() => {
    const setup = createSeededTestEnv();
    env = setup.env;
    close = setup.close;
  });

  afterEach(() => {
    close();
  });

  function assertBrandGuardrails(body: string) {
    // Must contain Plumina and must never mention legacy "Lumina" (as standalone word) or "Reddit"
    expect(body).toContain('Plumina');
    expect(body).not.toMatch(/\blumina\b/i);
    expect(body).not.toMatch(/\breddit\b/i);
  }

  it('GET / renders Home page with featured story, latest posts, theme toggle, and SEO tags', async () => {
    const res = await app.fetch(new Request('https://plumina.workers.dev/'), env);
    expect(res.status).toBe(200);
    const html = await res.text();

    assertBrandGuardrails(html);
    expect(html).toContain('<title>Plumina — Thoughtful Writing &amp; Ideas</title>');
    expect(html).toContain('property="og:site_name" content="Plumina"');
    expect(html).toContain('type="application/rss+xml"');
    expect(html).toContain('data-theme-toggle');
    expect(html).toContain('Designing Futuristic Interfaces That Stay Effortlessly Readable');
    expect(html).toContain('Building Zero-Cost Publishing on Cloudflare Workers and D1');
    expect(html).toContain('Continue reading');
    expect(html).toContain('Popular Posts');
    expect(html).toContain('Fresh Voices');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('© 2026 Plumina');
  });

  it('GET /articles/:slug renders Article with reading time, TOC, tags, share buttons, related posts, and JSON-LD', async () => {
    const res = await app.fetch(
      new Request('https://plumina.workers.dev/articles/designing-futuristic-interfaces-that-stay-readable'),
      env
    );
    expect(res.status).toBe(200);
    const html = await res.text();

    assertBrandGuardrails(html);
    expect(html).toContain('min read');
    expect(html).toContain('Table of contents');
    expect(html).toContain('On this page');
    expect(html).toContain('href="#why-most-futuristic-uis-fail-readers"');
    expect(html).toContain('id="why-most-futuristic-uis-fail-readers"');
    expect(html).toContain('data-copy-link="https://plumina.workers.dev/articles/designing-futuristic-interfaces-that-stay-readable"');
    expect(html).toContain('Share on Bluesky');
    expect(html).toContain('Related Posts');
    expect(html).toContain('Adaptive Dark and Light Color Tokens for Long-Form Reading');
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('#Design Systems');
  });

  it('GET /categories and /categories/:slug render category archives', async () => {
    const indexRes = await app.fetch(new Request('https://plumina.workers.dev/categories'), env);
    expect(indexRes.status).toBe(200);
    const indexHtml = await indexRes.text();
    assertBrandGuardrails(indexHtml);
    expect(indexHtml).toContain('Edge Engineering');
    expect(indexHtml).toContain('Design Craft');

    const detailRes = await app.fetch(new Request('https://plumina.workers.dev/categories/edge-engineering'), env);
    expect(detailRes.status).toBe(200);
    const detailHtml = await detailRes.text();
    assertBrandGuardrails(detailHtml);
    expect(detailHtml).toContain('Building Zero-Cost Publishing on Cloudflare Workers and D1');
    expect(detailHtml).toContain('Indexing SQLite at the Edge: Staying Fast Under Free Quotas');
    expect(detailHtml).not.toContain('Human-in-the-Loop Editorial Workflows with the Gemini API');
  });

  it('GET /authors and /authors/:slug render author profiles and essays', async () => {
    const indexRes = await app.fetch(new Request('https://plumina.workers.dev/authors'), env);
    expect(indexRes.status).toBe(200);
    const indexHtml = await indexRes.text();
    assertBrandGuardrails(indexHtml);
    expect(indexHtml).toContain('Aria Chen');
    expect(indexHtml).toContain('Marcus Okafor');
    expect(indexHtml).toContain('Elena Vasquez');

    const detailRes = await app.fetch(new Request('https://plumina.workers.dev/authors/aria-chen'), env);
    expect(detailRes.status).toBe(200);
    const detailHtml = await detailRes.text();
    assertBrandGuardrails(detailHtml);
    expect(detailHtml).toContain('Principal Systems Editor');
    expect(detailHtml).toContain('2 published articles');
    expect(detailHtml).toContain('"@type":"ProfilePage"');
  });

  it('GET /search and /tags/:slug filter articles accurately', async () => {
    const searchRes = await app.fetch(new Request('https://plumina.workers.dev/search?q=Gemini'), env);
    expect(searchRes.status).toBe(200);
    const searchHtml = await searchRes.text();
    assertBrandGuardrails(searchHtml);
    expect(searchHtml).toContain('1 result for “Gemini”');
    expect(searchHtml).toContain('Human-in-the-Loop Editorial Workflows with the Gemini API');

    const emptyRes = await app.fetch(new Request('https://plumina.workers.dev/search?q=nonexistentkeyword999'), env);
    expect(emptyRes.status).toBe(200);
    const emptyHtml = await emptyRes.text();
    expect(emptyHtml).toContain('No matching essays found');

    const tagRes = await app.fetch(new Request('https://plumina.workers.dev/tags/cloudflare-workers'), env);
    expect(tagRes.status).toBe(200);
    const tagHtml = await tagRes.text();
    assertBrandGuardrails(tagHtml);
    expect(tagHtml).toContain('#Cloudflare Workers');
    expect(tagHtml).toContain('Building Zero-Cost Publishing on Cloudflare Workers and D1');
  });

  it('serves /sitemap.xml, /rss.xml, /robots.txt, /favicon.svg, and /og/:slug.svg', async () => {
    const sitemapRes = await app.fetch(new Request('https://plumina.workers.dev/sitemap.xml'), env);
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.headers.get('content-type')).toContain('application/xml');
    expect(await sitemapRes.text()).toContain('https://plumina.workers.dev/articles/');

    const rssRes = await app.fetch(new Request('https://plumina.workers.dev/rss.xml'), env);
    expect(rssRes.status).toBe(200);
    expect(rssRes.headers.get('content-type')).toContain('application/rss+xml');
    const rssText = await rssRes.text();
    assertBrandGuardrails(rssText);
    expect(rssText).toContain('<rss version="2.0"');

    const robotsRes = await app.fetch(new Request('https://plumina.workers.dev/robots.txt'), env);
    expect(robotsRes.status).toBe(200);
    expect(await robotsRes.text()).toContain('Sitemap: https://plumina.workers.dev/sitemap.xml');

    const faviconRes = await app.fetch(new Request('https://plumina.workers.dev/favicon.svg'), env);
    expect(faviconRes.status).toBe(200);
    expect(faviconRes.headers.get('content-type')).toContain('image/svg+xml');

    const ogRes = await app.fetch(
      new Request('https://plumina.workers.dev/og/building-zero-cost-publishing-on-cloudflare-workers-and-d1.svg'),
      env
    );
    expect(ogRes.status).toBe(200);
    expect(ogRes.headers.get('content-type')).toContain('image/svg+xml');
    expect(await ogRes.text()).toContain('Plumina');
  });

  it('returns styled Plumina 404 for unknown routes', async () => {
    const res = await app.fetch(new Request('https://plumina.workers.dev/articles/does-not-exist'), env);
    expect(res.status).toBe(404);
    const html = await res.text();
    assertBrandGuardrails(html);
    expect(html).toContain('Page not found');
  });

  it('serves About, Contact (GET & POST), Privacy, and Terms pages and blocks dev-login in production', async () => {
    for (const [path, heading] of [
      ['/about', 'About Plumina'],
      ['/contact', 'Contact Plumina'],
      ['/privacy', 'Privacy Policy'],
      ['/terms', 'Terms of Service'],
    ] as const) {
      const res = await app.fetch(new Request(`https://plumina.workers.dev${path}`), env);
      expect(res.status).toBe(200);
      const html = await res.text();
      assertBrandGuardrails(html);
      expect(html).toContain(heading);
    }

    // Contact POST saves message cleanly
    const contactPost = await app.fetch(
      new Request('https://plumina.workers.dev/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': '203.0.113.10' },
        body: new URLSearchParams({
          name: 'Jordan Lee',
          email: 'jordan@example.com',
          subject: 'RSS Feed Suggestion',
          message: 'Would love to see the WebKit blog considered for Plumina.',
        }).toString(),
      }),
      env
    );
    expect(contactPost.status).toBe(302);
    expect(contactPost.headers.get('location')).toBe('/contact?sent=1');

    // Sitemap includes About, Contact, Privacy, Terms
    const sitemap = await (await app.fetch(new Request('https://plumina.workers.dev/sitemap.xml'), env)).text();
    expect(sitemap).toContain('https://plumina.workers.dev/about');
    expect(sitemap).toContain('https://plumina.workers.dev/contact');
    expect(sitemap).toContain('https://plumina.workers.dev/privacy');
    expect(sitemap).toContain('https://plumina.workers.dev/terms');

    // Dev test login MUST return 404 when DEV_TEST_LOGIN is not enabled
    const devLoginProd = await app.fetch(
      new Request('https://plumina.workers.dev/auth/dev-login', { method: 'POST' }),
      env
    );
    expect(devLoginProd.status).toBe(404);
  });
});
