import { describe, expect, it } from 'vitest';
import { buildShareLinks } from '../src/lib/share';
import { buildRobotsTxt, buildRssXml, buildSitemapXml } from '../src/lib/feeds';
import { createSeededTestEnv } from './helpers/test-db';
import { PluminaRepository } from '../src/db/repository';

describe('Share links (No Reddit policy)', () => {
  it('includes X, LinkedIn, Bluesky, and Email, and excludes Reddit', () => {
    const links = buildShareLinks('https://plumina.workers.dev/articles/demo', 'Hello Plumina');
    const ids = links.map((l) => l.id);
    expect(ids).toEqual(['x', 'linkedin', 'bluesky', 'email']);
    const serialized = JSON.stringify(links).toLowerCase();
    expect(serialized).not.toContain('reddit');
    expect(serialized).not.toMatch(/\blumina\b/i);
  });
});

describe('Sitemap, RSS, and robots.txt generation', () => {
  it('generates valid Plumina sitemap.xml and rss.xml from seeded posts', async () => {
    const { env, close } = createSeededTestEnv();
    try {
      const repo = new PluminaRepository(env.DB);
      const [posts, categories, authors, tags] = await Promise.all([
        repo.listPublishedPosts({ limit: 50 }),
        repo.listCategories(),
        repo.listAuthors(),
        repo.listTags(),
      ]);

      const sitemap = buildSitemapXml('https://plumina.workers.dev', { posts, categories, authors, tags });
      expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
      expect(sitemap).toContain('<loc>https://plumina.workers.dev/</loc>');
      expect(sitemap).toContain('/articles/designing-futuristic-interfaces-that-stay-readable');
      expect(sitemap).toContain('/categories/edge-engineering');
      expect(sitemap).toContain('/authors/aria-chen');
      expect(sitemap).toContain('/tags/cloudflare-workers');

      const rss = buildRssXml('https://plumina.workers.dev', posts);
      expect(rss).toContain('<rss version="2.0"');
      expect(rss).toContain('<title>Plumina</title>');
      expect(rss).toContain('href="https://plumina.workers.dev/rss.xml" rel="self"');
      expect(rss).toContain('<dc:creator>Marcus Okafor</dc:creator>');
      expect(rss).toContain('<item>');

      const robots = buildRobotsTxt('https://plumina.workers.dev');
      expect(robots).toContain('Sitemap: https://plumina.workers.dev/sitemap.xml');
    } finally {
      close();
    }
  });
});
