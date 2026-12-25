import { buildTitleFingerprint, canonicalizeUrl, isBlockedSourceDomain } from './dedupe';
import { sanitizePlainText } from './sanitize';

export interface ApprovedFeed {
  id: string;
  name: string;
  feed_url: string;
  category_id: string;
  enabled: number;
  created_at?: string;
}

export interface TopicCandidate {
  sourceType: 'hackernews' | 'github' | 'rss';
  sourceName: string;
  title: string;
  url: string;
  canonicalUrl: string;
  titleFingerprint: string;
  discussionUrl?: string;
  summary: string;
  facts: string[];
  suggestedCategoryId: string;
  publishedAt?: string;
  score: number;
}

const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KiB safety cap to protect Worker memory
const FETCH_TIMEOUT_MS = 8000;

async function readBoundedText(res: Response, maxBytes = MAX_RESPONSE_BYTES): Promise<string> {
  if (!res.body) {
    return (await res.text()).slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let out = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        const overflow = total - maxBytes;
        const allowedSlice = value.subarray(0, Math.max(0, value.byteLength - overflow));
        out += decoder.decode(allowedSlice, { stream: false });
        await reader.cancel();
        break;
      }
      out += decoder.decode(value, { stream: true });
    }
    out += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return out;
}

function stripXmlTags(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = re.exec(block);
  return match?.[1] ? stripXmlTags(match[1]) : '';
}

function extractAtomLink(block: string): string {
  const altMatch = /<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (altMatch?.[1]) return altMatch[1].trim();
  const hrefMatch = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();
  return extractTag(block, 'link');
}

function inferCategoryId(text: string, fallback = 'cat_edge'): string {
  const lower = text.toLowerCase();
  if (/\b(ai|llm|gemini|model|agent|neural|machine learning|inference)\b/.test(lower)) return 'cat_ai';
  if (/\b(css|design|typography|ui|ux|accessibility|a11y|font|theme|browser)\b/.test(lower)) return 'cat_design';
  if (/\b(rss|seo|open web|web standard|privacy|indie|blog|protocol|html)\b/.test(lower)) return 'cat_openweb';
  return fallback;
}

interface HnItem {
  id: number;
  type?: string;
  title?: string;
  url?: string;
  score?: number;
  descendants?: number;
  time?: number;
}

export async function fetchHackerNewsTopics(limit = 6): Promise<TopicCandidate[]> {
  const candidates: TopicCandidate[] = [];
  const idsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: 'application/json' },
  });
  if (!idsRes.ok) {
    throw new Error(`Hacker News topstories returned ${idsRes.status}`);
  }

  const ids = (JSON.parse(await readBoundedText(idsRes, 128 * 1024)) as number[]).slice(0, 14);
  const items = await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        return (await res.json()) as HnItem;
      } catch {
        return null;
      }
    })
  );

  for (const item of items) {
    if (!item || item.type !== 'story' || !item.title || !item.url) continue;
    if ((item.score ?? 0) < 30) continue;
    const canonicalUrl = canonicalizeUrl(item.url);
    if (!canonicalUrl) continue;

    const cleanTitle = sanitizePlainText(item.title, 180);
    if (cleanTitle.length < 10) continue;
    const titleFingerprint = await buildTitleFingerprint(cleanTitle);
    const discussionUrl = `https://news.ycombinator.com/item?id=${item.id}`;
    const publishedAt = item.time ? new Date(item.time * 1000).toISOString() : undefined;

    const facts = [
      `Headline on Hacker News: "${cleanTitle}"`,
      `Primary link: ${item.url}`,
      `Hacker News discussion: ${discussionUrl}`,
      `Community traction at fetch time: ${item.score ?? 0} points and ${item.descendants ?? 0} comments.`,
    ];
    if (publishedAt) facts.push(`Submitted timestamp (UTC): ${publishedAt}`);

    candidates.push({
      sourceType: 'hackernews',
      sourceName: 'Hacker News',
      title: cleanTitle,
      url: item.url,
      canonicalUrl,
      titleFingerprint,
      discussionUrl,
      summary: `Trending Hacker News story (${item.score ?? 0} points, ${item.descendants ?? 0} comments): ${cleanTitle}.`,
      facts,
      suggestedCategoryId: inferCategoryId(cleanTitle, 'cat_edge'),
      publishedAt,
      score: Math.min(100, 40 + Math.round((item.score ?? 0) / 8)),
    });

    if (candidates.length >= limit) break;
  }

  return candidates;
}

interface GitHubRepoItem {
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count?: number;
  topics?: string[];
  updated_at?: string;
}

export async function fetchGitHubTopics(options?: { token?: string; limit?: number }): Promise<TopicCandidate[]> {
  const limit = options?.limit ?? 6;
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const query = encodeURIComponent(`stars:>200 pushed:>${sevenDaysAgo}`);
  const url = `https://api.github.com/search/repositories?q=${query}&sort=stars&order=desc&per_page=${Math.min(limit + 2, 10)}`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Plumina-Editorial-Bot/1.0',
  };
  if (options?.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers,
  });
  if (!res.ok) {
    throw new Error(`GitHub search API returned ${res.status}`);
  }

  const payload = JSON.parse(await readBoundedText(res, 256 * 1024)) as { items?: GitHubRepoItem[] };
  const candidates: TopicCandidate[] = [];

  for (const repo of payload.items ?? []) {
    if (!repo.full_name || !repo.html_url) continue;
    const canonicalUrl = canonicalizeUrl(repo.html_url);
    if (!canonicalUrl) continue;

    const cleanDesc = sanitizePlainText(repo.description ?? '', 260);
    const displayTitle = sanitizePlainText(
      cleanDesc ? `${repo.full_name}: ${cleanDesc.slice(0, 90)}` : `GitHub Project ${repo.full_name}`,
      180
    );
    const titleFingerprint = await buildTitleFingerprint(repo.full_name);

    const facts = [
      `Repository: ${repo.full_name}`,
      `Repository URL: ${repo.html_url}`,
      `Stars at fetch time: ${repo.stargazers_count}`,
    ];
    if (repo.language) facts.push(`Primary programming language: ${repo.language}`);
    if (cleanDesc) facts.push(`Repository summary metadata: ${cleanDesc}`);
    if (repo.topics && repo.topics.length > 0) {
      facts.push(`Repository topics: ${repo.topics.slice(0, 6).join(', ')}`);
    }
    if (repo.updated_at) facts.push(`Last updated (UTC): ${repo.updated_at}`);

    candidates.push({
      sourceType: 'github',
      sourceName: `GitHub (${repo.full_name})`,
      title: displayTitle,
      url: repo.html_url,
      canonicalUrl,
      titleFingerprint,
      summary: cleanDesc || `Active open-source GitHub repository ${repo.full_name}.`,
      facts,
      suggestedCategoryId: inferCategoryId(`${repo.full_name} ${cleanDesc} ${(repo.topics ?? []).join(' ')}`, 'cat_edge'),
      publishedAt: repo.updated_at,
      score: Math.min(95, 50 + Math.round(Math.log10(Math.max(10, repo.stargazers_count)) * 12)),
    });

    if (candidates.length >= limit) break;
  }

  return candidates;
}

export async function parseRssFeedXml(xml: string, feed: ApprovedFeed, limit = 4): Promise<TopicCandidate[]> {
  const candidates: TopicCandidate[] = [];

  // Support both RSS 2.0 (<item>) and Atom (<entry>)
  const itemMatches = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi));
  const entryMatches = itemMatches.length > 0 ? itemMatches : Array.from(xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi));

  for (const match of entryMatches) {
    const block = match[1] ?? '';
    const title = sanitizePlainText(extractTag(block, 'title'), 180);
    const rawLink = itemMatches.length > 0 ? extractTag(block, 'link') : extractAtomLink(block);
    const rawDesc =
      extractTag(block, 'description') || extractTag(block, 'summary') || extractTag(block, 'content');
    const pubDate = extractTag(block, 'pubDate') || extractTag(block, 'updated') || extractTag(block, 'published');

    if (!title || title.length < 8 || !rawLink) continue;
    const canonicalUrl = canonicalizeUrl(rawLink);
    if (!canonicalUrl) continue;

    const cleanSummary = sanitizePlainText(rawDesc, 260);
    const titleFingerprint = await buildTitleFingerprint(title);
    const parsedDate = pubDate && !Number.isNaN(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : undefined;

    const facts = [
      `Approved RSS feed: ${feed.name}`,
      `Original article title: "${title}"`,
      `Primary URL: ${rawLink}`,
    ];
    if (parsedDate) facts.push(`Feed publish date (UTC): ${parsedDate}`);
    if (cleanSummary) facts.push(`Feed brief excerpt (for factual context only — do NOT copy): ${cleanSummary}`);

    candidates.push({
      sourceType: 'rss',
      sourceName: feed.name,
      title,
      url: rawLink,
      canonicalUrl,
      titleFingerprint,
      summary: cleanSummary || `${feed.name} article: ${title}`,
      facts,
      suggestedCategoryId: feed.category_id || inferCategoryId(title, 'cat_openweb'),
      publishedAt: parsedDate,
      score: 75,
    });

    if (candidates.length >= limit) break;
  }

  return candidates;
}

export async function fetchApprovedRssTopics(feeds: ApprovedFeed[], perFeedLimit = 3): Promise<TopicCandidate[]> {
  const enabledFeeds = feeds.filter(
    (feed) => feed.enabled === 1 && feed.feed_url.startsWith('https://') && !isBlockedSourceDomain(feed.feed_url)
  );

  const results = await Promise.all(
    enabledFeeds.map(async (feed) => {
      try {
        const res = await fetch(feed.feed_url, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: {
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
            'User-Agent': 'Plumina-Editorial-Bot/1.0',
          },
        });
        if (!res.ok) return [] as TopicCandidate[];
        const xml = await readBoundedText(res, MAX_RESPONSE_BYTES);
        return parseRssFeedXml(xml, feed, perFeedLimit);
      } catch {
        return [] as TopicCandidate[];
      }
    })
  );

  return results.flat();
}
