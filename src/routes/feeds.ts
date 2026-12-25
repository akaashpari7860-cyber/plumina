import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { renderFaviconSvg, renderOgSvg } from '../lib/artwork';
import { buildRobotsTxt, buildRssXml, buildSitemapXml } from '../lib/feeds';
import { formatReadingTime } from '../lib/reading-time';
import type { AppContext } from '../types/app';

export async function sitemapHandler(c: AppContext) {
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [posts, categories, authors, tags] = await Promise.all([
    repo.listPublishedPosts({ limit: 100 }),
    repo.listCategories(),
    repo.listAuthors(),
    repo.listTags(),
  ]);

  const xml = buildSitemapXml(siteUrl, { posts, categories, authors, tags });
  return c.body(xml, 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
  });
}

export async function rssHandler(c: AppContext) {
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const posts = await repo.listPublishedPosts({ limit: 50 });

  const xml = buildRssXml(siteUrl, posts);
  return c.body(xml, 200, {
    'Content-Type': 'application/rss+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
  });
}

export function robotsHandler(c: AppContext) {
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  return c.text(buildRobotsTxt(siteUrl), 200, {
    'Cache-Control': 'public, max-age=3600',
  });
}

export function faviconHandler(c: AppContext) {
  return c.body(renderFaviconSvg(), 200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=86400',
  });
}

export async function ogImageHandler(c: AppContext) {
  const rawSlug = (c.req.param('slug') ?? 'default').replace(/\.svg$/i, '');
  if (rawSlug === 'default') {
    const svg = renderOgSvg({
      title: `${SITE.name} — Auto-Assisted Edge Publishing`,
      subtitle: SITE.tagline,
      category: 'Editorial Dispatch',
      theme: 'prism-cyan',
    });
    return c.body(svg, 200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    });
  }

  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPublishedPostBySlug(rawSlug);
  if (!post) {
    const fallback = renderOgSvg({
      title: SITE.name,
      subtitle: SITE.tagline,
      theme: 'prism-cyan',
    });
    return c.body(fallback, 200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    });
  }

  const svg = renderOgSvg({
    title: post.title,
    category: post.category.name,
    author: post.author.name,
    readingTime: formatReadingTime(post.reading_time_minutes),
    theme: post.cover_theme,
  });

  return c.body(svg, 200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  });
}
