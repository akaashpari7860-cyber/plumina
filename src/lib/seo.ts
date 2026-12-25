import { SITE } from '../config/site';
import type { Author, Category, PostDetail } from '../db/types';

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'article' | 'profile';
  ogImage: string;
  robots?: string;
  publishedTime?: string;
  modifiedTime?: string;
  authorName?: string;
  tags?: string[];
  jsonLd: Record<string, unknown>[];
}

export function buildHomeSeo(siteUrl: string): SeoMetadata {
  const canonicalUrl = `${siteUrl}/`;
  return {
    title: `${SITE.name} — Auto-Assisted Edge Publishing`,
    description: SITE.description,
    canonicalUrl,
    ogType: 'website',
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE.name,
        url: canonicalUrl,
        description: SITE.description,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${siteUrl}/search?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildArticleSeo(siteUrl: string, post: PostDetail): SeoMetadata {
  const canonicalUrl = `${siteUrl}/articles/${post.slug}`;
  const title = post.seo_title || `${post.title} | ${SITE.name}`;
  const description = post.seo_description || post.excerpt;
  const ogImage = post.cover_image_url || `${siteUrl}/og/${post.slug}.svg`;

  return {
    title,
    description,
    canonicalUrl,
    ogType: 'article',
    ogImage,
    publishedTime: post.published_at,
    modifiedTime: post.updated_at,
    authorName: post.author.name,
    tags: post.tags.map((t) => t.name),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description,
        image: ogImage,
        datePublished: post.published_at,
        dateModified: post.updated_at,
        wordCount: post.word_count,
        mainEntityOfPage: canonicalUrl,
        author: {
          '@type': 'Person',
          name: post.author.name,
          url: `${siteUrl}/authors/${post.author.slug}`,
        },
        publisher: {
          '@type': 'Organization',
          name: SITE.name,
          url: `${siteUrl}/`,
        },
        articleSection: post.category.name,
        keywords: post.tags.map((t) => t.name).join(', '),
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE.name, item: `${siteUrl}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: post.category.name,
            item: `${siteUrl}/categories/${post.category.slug}`,
          },
          { '@type': 'ListItem', position: 3, name: post.title, item: canonicalUrl },
        ],
      },
    ],
  };
}

export function buildCategorySeo(siteUrl: string, category: Category): SeoMetadata {
  const canonicalUrl = `${siteUrl}/categories/${category.slug}`;
  const description = category.description || `Explore ${category.name} articles on ${SITE.name}.`;
  return {
    title: `${category.name} — Categories | ${SITE.name}`,
    description,
    canonicalUrl,
    ogType: 'website',
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `${category.name} — ${SITE.name}`,
        description,
        url: canonicalUrl,
      },
    ],
  };
}

export function buildAuthorSeo(siteUrl: string, author: Author): SeoMetadata {
  const canonicalUrl = `${siteUrl}/authors/${author.slug}`;
  const description = author.bio || `Articles written by ${author.name} on ${SITE.name}.`;
  return {
    title: `${author.name} — Author | ${SITE.name}`,
    description,
    canonicalUrl,
    ogType: 'profile',
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: canonicalUrl,
        mainEntity: {
          '@type': 'Person',
          name: author.name,
          jobTitle: author.title,
          description,
          url: canonicalUrl,
        },
      },
    ],
  };
}

export function buildSearchSeo(siteUrl: string, query?: string): SeoMetadata {
  const canonicalUrl = `${siteUrl}/search`;
  const title = query ? `Search: ${query} | ${SITE.name}` : `Search Articles | ${SITE.name}`;
  return {
    title,
    description: `Search essays, topics, tags, and authors across ${SITE.name}.`,
    canonicalUrl,
    ogType: 'website',
    ogImage: `${siteUrl}/og/default.svg`,
    robots: query ? 'noindex, follow' : 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'SearchResultsPage',
        name: title,
        url: canonicalUrl,
      },
    ],
  };
}
