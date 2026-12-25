import { SITE } from '../config/site';
import type { Author, Category, PostSummary, Tag } from '../db/types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(value?: string): string {
  if (!value) return new Date().toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function toRfc2822(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

export function buildSitemapXml(
  siteUrl: string,
  data: {
    posts: PostSummary[];
    categories: Category[];
    authors: Author[];
    tags: Tag[];
  }
): string {
  const latestPostDate = data.posts[0]?.updated_at ?? data.posts[0]?.published_at;
  const entries: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [
    { loc: `${siteUrl}/`, lastmod: latestPostDate, changefreq: 'daily', priority: '1.0' },
    { loc: `${siteUrl}/categories`, lastmod: latestPostDate, changefreq: 'weekly', priority: '0.7' },
    { loc: `${siteUrl}/authors`, lastmod: latestPostDate, changefreq: 'weekly', priority: '0.7' },
    { loc: `${siteUrl}/search`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${siteUrl}/about`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${siteUrl}/contact`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${siteUrl}/privacy`, changefreq: 'yearly', priority: '0.4' },
    { loc: `${siteUrl}/terms`, changefreq: 'yearly', priority: '0.4' },
  ];

  for (const post of data.posts) {
    entries.push({
      loc: `${siteUrl}/articles/${post.slug}`,
      lastmod: post.updated_at || post.published_at,
      changefreq: 'monthly',
      priority: '0.9',
    });
  }

  for (const category of data.categories) {
    entries.push({
      loc: `${siteUrl}/categories/${category.slug}`,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  for (const author of data.authors) {
    entries.push({
      loc: `${siteUrl}/authors/${author.slug}`,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  for (const tag of data.tags) {
    entries.push({
      loc: `${siteUrl}/tags/${tag.slug}`,
      changefreq: 'weekly',
      priority: '0.6',
    });
  }

  const urlsXml = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(toIsoDate(entry.lastmod))}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

export function buildRssXml(siteUrl: string, posts: PostSummary[]): string {
  const lastBuildDate = posts[0]?.published_at ? toRfc2822(posts[0].published_at) : new Date().toUTCString();

  const itemsXml = posts
    .map((post) => {
      const link = `${siteUrl}/articles/${post.slug}`;
      const categories = [
        post.category.name,
        ...(post.ai_assisted === 1 ? ['AI-assisted'] : []),
        ...post.tags.map((t) => t.name),
      ]
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join('\n');

      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(toRfc2822(post.published_at))}</pubDate>
      <dc:creator>${escapeXml(post.author.name)}</dc:creator>
${categories}
      <description><![CDATA[${post.excerpt}]]></description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(SITE.name)}</title>
    <link>${escapeXml(`${siteUrl}/`)}</link>
    <description>${escapeXml(SITE.description)}</description>
    <language>${escapeXml(SITE.language)}</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${escapeXml(`${siteUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

export function buildRobotsTxt(siteUrl: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}
