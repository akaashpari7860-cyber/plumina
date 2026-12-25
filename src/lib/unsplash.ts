import { SITE } from '../config/site';
import { estimateReadingTime } from './reading-time';
import { sanitizeHttpUrl, sanitizePlainText } from './sanitize';

export const UNSPLASH_UTM_SOURCE = 'plumina';
export const UNSPLASH_HOME_URL = `https://unsplash.com/?utm_source=${UNSPLASH_UTM_SOURCE}&utm_medium=referral`;
export const LONG_POST_MIN_WORDS = 450;
export const MAX_INLINE_IMAGES = 2;

export interface UnsplashPhoto {
  id: string;
  url: string;
  thumbUrl: string;
  alt: string;
  authorName: string;
  authorUrl: string;
  creditText: string;
  downloadLocation: string;
}

export interface UnsplashSearchResult {
  ok: boolean;
  photos: UnsplashPhoto[];
  rateLimited: boolean;
  remaining: number | null;
  error?: string;
}

export interface InlineMarkdownImage {
  index: number;
  url: string;
  alt: string;
  caption: string;
  authorName?: string;
  authorUrl?: string;
}

interface RawUnsplashPhoto {
  id?: string;
  alt_description?: string | null;
  description?: string | null;
  urls?: {
    regular?: string;
    small?: string;
    full?: string;
  };
  links?: {
    html?: string;
    download_location?: string;
  };
  user?: {
    name?: string;
    username?: string;
    links?: {
      html?: string;
    };
  };
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'in', 'on', 'to', 'with', 'from', 'by', 'at', 'as', 'is', 'are',
  'how', 'why', 'what', 'when', 'where', 'that', 'this', 'these', 'those', 'into', 'over', 'under', 'about',
  'your', 'our', 'their', 'using', 'without', 'stay', 'stays', 'keep', 'keeps', 'making', 'make', 'makes',
  'building', 'build', 'zero', 'cost', 'free', 'new', 'guide', 'modern', 'beyond', 'toward', 'towards',
  'practical', 'effortlessly', 'plumina',
]);

export function buildUnsplashReferralUrl(rawUrl: string | null | undefined, username?: string): string {
  const candidate = (rawUrl || (username ? `https://unsplash.com/@${encodeURIComponent(username)}` : '')).trim();
  if (!candidate) return UNSPLASH_HOME_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || (parsed.hostname !== 'unsplash.com' && !parsed.hostname.endsWith('.unsplash.com'))) {
      return UNSPLASH_HOME_URL;
    }
    parsed.searchParams.set('utm_source', UNSPLASH_UTM_SOURCE);
    parsed.searchParams.set('utm_medium', 'referral');
    return parsed.toString();
  } catch {
    return UNSPLASH_HOME_URL;
  }
}

export function isAllowedUnsplashImageUrl(rawUrl: string | null | undefined): boolean {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'images.unsplash.com' || parsed.hostname === 'plus.unsplash.com')
    );
  } catch {
    return false;
  }
}

export function isAllowedUnsplashDownloadLocation(rawUrl: string | null | undefined): boolean {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' && parsed.hostname === 'api.unsplash.com';
  } catch {
    return false;
  }
}

export function formatUnsplashCreditText(authorName: string): string {
  const clean = sanitizePlainText(authorName, 80) || 'Unsplash contributor';
  return `Photo by ${clean} on Unsplash`;
}

export function buildUnsplashSearchQuery(params: {
  title?: string;
  categoryName?: string;
  tags?: string[];
}): string {
  const tokens: string[] = [];
  const pushWords = (text: string) => {
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/^-+|-+$/g, ''))
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    for (const w of words) {
      if (!tokens.includes(w)) tokens.push(w);
    }
  };

  if (params.title) pushWords(params.title);
  if (params.tags?.length) {
    for (const tag of params.tags.slice(0, 3)) {
      pushWords(tag);
    }
  }
  if (tokens.length < 2 && params.categoryName) {
    pushWords(params.categoryName);
  }

  const query = tokens.slice(0, 4).join(' ').trim();
  return query || 'minimalist technology architecture';
}

function normalizePhoto(raw: RawUnsplashPhoto, fallbackAlt: string): UnsplashPhoto | null {
  const id = sanitizePlainText(raw.id ?? '', 40);
  const regularUrl = sanitizeHttpUrl(raw.urls?.regular ?? '');
  const smallUrl = sanitizeHttpUrl(raw.urls?.small ?? regularUrl ?? '');
  const downloadLocation = sanitizeHttpUrl(raw.links?.download_location ?? '');

  if (!id || !regularUrl || !isAllowedUnsplashImageUrl(regularUrl)) {
    return null;
  }

  const authorName = sanitizePlainText(raw.user?.name || raw.user?.username || 'Unsplash contributor', 80);
  const authorUrl = buildUnsplashReferralUrl(raw.user?.links?.html, raw.user?.username);
  const alt = sanitizePlainText(raw.alt_description || raw.description || fallbackAlt, 180) || fallbackAlt;

  return {
    id,
    url: regularUrl,
    thumbUrl: smallUrl && isAllowedUnsplashImageUrl(smallUrl) ? smallUrl : regularUrl,
    alt,
    authorName,
    authorUrl,
    creditText: formatUnsplashCreditText(authorName),
    downloadLocation: downloadLocation && isAllowedUnsplashDownloadLocation(downloadLocation) ? downloadLocation : '',
  };
}

/**
 * Searches Unsplash photos using direct hotlinked URLs.
 * Never downloads image bytes and never calls download_location during search previews.
 */
export async function searchUnsplashPhotos(params: {
  accessKey?: string;
  query: string;
  perPage?: number;
  orientation?: 'landscape' | 'portrait' | 'squarish';
  fallbackAlt?: string;
}): Promise<UnsplashSearchResult> {
  const accessKey = params.accessKey?.trim();
  if (!accessKey) {
    return {
      ok: false,
      photos: [],
      rateLimited: false,
      remaining: null,
      error: 'UNSPLASH_ACCESS_KEY secret is not configured.',
    };
  }

  const cleanQuery = sanitizePlainText(params.query, 120) || 'minimalist workspace';
  const perPage = Math.min(Math.max(params.perPage ?? 8, 1), 12);
  const orientation = params.orientation ?? 'landscape';

  const endpoint = new URL('https://api.unsplash.com/search/photos');
  endpoint.searchParams.set('query', cleanQuery);
  endpoint.searchParams.set('per_page', String(perPage));
  endpoint.searchParams.set('orientation', orientation);
  endpoint.searchParams.set('content_filter', 'high');

  try {
    const res = await fetch(endpoint.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Client-ID ${accessKey}`,
        'Accept-Version': 'v1',
        Accept: 'application/json',
      },
    });

    const remainingHeader = res.headers.get('X-Ratelimit-Remaining');
    const remaining = remainingHeader !== null ? Number.parseInt(remainingHeader, 10) : null;
    const validRemaining = remaining !== null && Number.isFinite(remaining) ? remaining : null;

    if (res.status === 429 || (res.status === 403 && (validRemaining === 0 || validRemaining === null))) {
      const bodyText = await res.text().catch(() => '');
      const isRateLimit = res.status === 429 || validRemaining === 0 || /rate limit/i.test(bodyText);
      return {
        ok: false,
        photos: [],
        rateLimited: isRateLimit,
        remaining: validRemaining ?? 0,
        error: isRateLimit
          ? 'Unsplash API hourly limit reached. You can still save and publish without an image.'
          : `Unsplash API rejected request (HTTP ${res.status}).`,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        photos: [],
        rateLimited: false,
        remaining: validRemaining,
        error: `Unsplash API error (HTTP ${res.status}).`,
      };
    }

    const payload = (await res.json()) as { results?: RawUnsplashPhoto[] };
    const fallbackAlt = sanitizePlainText(params.fallbackAlt || cleanQuery, 140) || 'Editorial photo';
    const seenIds = new Set<string>();
    const photos: UnsplashPhoto[] = [];

    for (const item of payload.results ?? []) {
      const normalized = normalizePhoto(item, fallbackAlt);
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        photos.push(normalized);
      }
    }

    return {
      ok: true,
      photos,
      rateLimited: validRemaining === 0,
      remaining: validRemaining,
    };
  } catch (err) {
    return {
      ok: false,
      photos: [],
      rateLimited: false,
      remaining: null,
      error: err instanceof Error ? err.message : 'Network error calling Unsplash API.',
    };
  }
}

/**
 * Triggers Unsplash's required download tracking endpoint ONLY when an image is actually selected for a post.
 * Strictly validates the host is api.unsplash.com before attaching Authorization.
 */
export async function triggerUnsplashDownload(
  accessKey: string | undefined,
  downloadLocation: string | null | undefined
): Promise<{ ok: boolean; rateLimited?: boolean }> {
  const key = accessKey?.trim();
  if (!key || !downloadLocation || !isAllowedUnsplashDownloadLocation(downloadLocation)) {
    return { ok: false };
  }

  try {
    const res = await fetch(downloadLocation, {
      method: 'GET',
      headers: {
        Authorization: `Client-ID ${key}`,
        'Accept-Version': 'v1',
        Accept: 'application/json',
      },
    });

    if (res.status === 429 || res.status === 403) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          service: SITE.name,
          message: 'unsplash_download_track_limited',
          status: res.status,
        })
      );
      return { ok: false, rateLimited: true };
    }

    return { ok: res.ok };
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        service: SITE.name,
        message: 'unsplash_download_track_error',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return { ok: false };
  }
}

export function shouldIncludeInlineImages(contentMd: string): boolean {
  const stats = estimateReadingTime(contentMd);
  if (stats.wordCount >= LONG_POST_MIN_WORDS) return true;
  const h2Count = (contentMd.match(/^##\s+.+$/gm) ?? []).length;
  return h2Count >= 3;
}

/**
 * Fetches 1 cover photo plus up to 2 unique in-article photos (for longer posts)
 * in a single Unsplash search call, triggering download tracking only for selected photos.
 * Gracefully degrades to null cover / empty inline list on missing key or rate limit.
 */
export async function selectUnsplashImagesForPost(params: {
  accessKey?: string;
  title: string;
  categoryName?: string;
  tags?: string[];
  contentMd: string;
  includeInline?: boolean;
}): Promise<{
  cover: UnsplashPhoto | null;
  inlinePhotos: UnsplashPhoto[];
  rateLimited: boolean;
  error?: string;
}> {
  const query = buildUnsplashSearchQuery({
    title: params.title,
    categoryName: params.categoryName,
    tags: params.tags,
  });

  const wantInline = params.includeInline !== undefined ? params.includeInline : shouldIncludeInlineImages(params.contentMd);
  const result = await searchUnsplashPhotos({
    accessKey: params.accessKey,
    query,
    perPage: 8,
    orientation: 'landscape',
    fallbackAlt: params.title,
  });

  if (!result.ok || result.photos.length === 0) {
    return {
      cover: null,
      inlinePhotos: [],
      rateLimited: result.rateLimited,
      error: result.error,
    };
  }

  const cover = result.photos[0] ?? null;
  const inlinePhotos = wantInline ? result.photos.slice(1, 1 + MAX_INLINE_IMAGES) : [];

  // Trigger download tracking strictly for the selected images
  const chosen = [cover, ...inlinePhotos].filter((p): p is UnsplashPhoto => Boolean(p));
  await Promise.allSettled(
    chosen.map((photo) => triggerUnsplashDownload(params.accessKey, photo.downloadLocation))
  );

  return {
    cover,
    inlinePhotos,
    rateLimited: false,
  };
}

function escapeMdAlt(alt: string): string {
  return sanitizePlainText(alt, 180).replace(/[\[\]]/g, '').trim() || 'Editorial photo';
}

function escapeMdLabel(label: string): string {
  return sanitizePlainText(label, 80).replace(/[\[\]]/g, '').trim() || 'Unsplash contributor';
}

export function formatInlineUnsplashMarkdown(photo: UnsplashPhoto): string {
  const safeAlt = escapeMdAlt(photo.alt);
  const safeAuthor = escapeMdLabel(photo.authorName);
  const safeAuthorUrl = buildUnsplashReferralUrl(photo.authorUrl);
  return `![${safeAlt}](${photo.url})\n*Photo by [${safeAuthor}](${safeAuthorUrl}) on [Unsplash](${UNSPLASH_HOME_URL})*`;
}

const IMAGE_LINE_RE = /^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/;
const CAPTION_LINE_RE = /^\*(.+)\*$/;
const UNSPLASH_CAPTION_RE = /Photo by \[([^\]]+)\]\((https?:\/\/[^\s)]+)\) on \[Unsplash\]/i;

interface ParsedImageRange {
  image: InlineMarkdownImage;
  startLine: number;
  endLine: number; // inclusive
}

function findInlineImageRanges(contentMd: string): ParsedImageRange[] {
  const lines = contentMd.replace(/\r\n/g, '\n').split('\n');
  const ranges: ParsedImageRange[] = [];
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const imgMatch = IMAGE_LINE_RE.exec(trimmed);
    if (!imgMatch) continue;

    const alt = imgMatch[1] ?? '';
    const url = imgMatch[2] ?? '';
    let endLine = i;
    let caption = '';
    let authorName: string | undefined;
    let authorUrl: string | undefined;

    const nextTrimmed = (lines[i + 1] ?? '').trim();
    const capMatch = CAPTION_LINE_RE.exec(nextTrimmed);
    if (capMatch) {
      caption = capMatch[1] ?? '';
      endLine = i + 1;
      const creditMatch = UNSPLASH_CAPTION_RE.exec(caption);
      if (creditMatch) {
        authorName = creditMatch[1];
        authorUrl = creditMatch[2];
      }
    }

    ranges.push({
      image: {
        index: ranges.length,
        url,
        alt,
        caption,
        authorName,
        authorUrl,
      },
      startLine: i,
      endLine,
    });
    i = endLine;
  }

  return ranges;
}

export function extractInlineImages(contentMd: string): InlineMarkdownImage[] {
  return findInlineImageRanges(contentMd).map((r) => r.image);
}

/**
 * Inserts up to 2 Unsplash Markdown figures cleanly after evenly spaced H2 sections
 * (never inside fenced code blocks).
 */
export function insertInlineImagesIntoMarkdown(contentMd: string, photos: UnsplashPhoto[]): string {
  const toInsert = photos.slice(0, MAX_INLINE_IMAGES);
  if (toInsert.length === 0) return contentMd;

  const lines = contentMd.replace(/\r\n/g, '\n').split('\n');
  const h2Lines: number[] = [];
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? '').trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!inCodeFence && /^##\s+/.test(trimmed)) {
      h2Lines.push(i);
    }
  }

  // Pick insertion indices just before evenly spaced subsequent H2 headings (or end of first paragraph)
  const insertionPoints: number[] = [];
  if (h2Lines.length >= 3) {
    insertionPoints.push(h2Lines[1]!);
    if (toInsert.length > 1) {
      insertionPoints.push(h2Lines[Math.min(h2Lines.length - 1, 3)]!);
    }
  } else if (h2Lines.length === 2) {
    insertionPoints.push(h2Lines[1]!);
    if (toInsert.length > 1) {
      insertionPoints.push(lines.length);
    }
  } else {
    // Fallback: insert after first non-empty paragraph
    let paraEnd = lines.length;
    let seenText = false;
    for (let i = 0; i < lines.length; i += 1) {
      const trimmed = (lines[i] ?? '').trim();
      if (trimmed && !trimmed.startsWith('#')) seenText = true;
      else if (seenText && !trimmed) {
        paraEnd = i;
        break;
      }
    }
    insertionPoints.push(paraEnd);
    if (toInsert.length > 1) insertionPoints.push(lines.length);
  }

  // Apply from bottom to top so earlier line indices remain stable
  const pairs = toInsert
    .map((photo, idx) => ({ photo, lineIdx: insertionPoints[idx] ?? lines.length }))
    .sort((a, b) => b.lineIdx - a.lineIdx);

  for (const { photo, lineIdx } of pairs) {
    const block = ['', ...formatInlineUnsplashMarkdown(photo).split('\n'), ''];
    lines.splice(lineIdx, 0, ...block);
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function replaceInlineImageInMarkdown(contentMd: string, slotIndex: number, photo: UnsplashPhoto): string {
  const ranges = findInlineImageRanges(contentMd);
  const target = ranges[slotIndex];
  if (!target) {
    return appendInlineImageToMarkdown(contentMd, photo);
  }

  const lines = contentMd.replace(/\r\n/g, '\n').split('\n');
  const replacementLines = formatInlineUnsplashMarkdown(photo).split('\n');
  lines.splice(target.startLine, target.endLine - target.startLine + 1, ...replacementLines);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function removeInlineImageFromMarkdown(contentMd: string, slotIndex: number): string {
  const ranges = findInlineImageRanges(contentMd);
  const target = ranges[slotIndex];
  if (!target) return contentMd;

  const lines = contentMd.replace(/\r\n/g, '\n').split('\n');
  lines.splice(target.startLine, target.endLine - target.startLine + 1);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function appendInlineImageToMarkdown(contentMd: string, photo: UnsplashPhoto): string {
  const existing = extractInlineImages(contentMd);
  if (existing.length >= MAX_INLINE_IMAGES) {
    return replaceInlineImageInMarkdown(contentMd, MAX_INLINE_IMAGES - 1, photo);
  }
  return insertInlineImagesIntoMarkdown(contentMd, [photo]);
}
