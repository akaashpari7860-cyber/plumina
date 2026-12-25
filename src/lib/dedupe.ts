import { sha256Base64Url } from './crypto';
import { sanitizeHttpUrl } from './sanitize';

const TRACKING_PARAM_PREFIXES = ['utm_', 'mc_', 'pk_'];
const TRACKING_PARAMS = new Set([
  'ref',
  'ref_src',
  'source',
  'fbclid',
  'gclid',
  'igshid',
  'mkt_tok',
  'yclid',
  's',
]);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'about',
  'how', 'why', 'what', 'when', 'where', 'new', 'using', 'build', 'building',
  'guide', 'intro', 'introduction', 'release', 'announcing', 'introducing',
  'are', 'was', 'were', 'has', 'have', 'had', 'not', 'but', 'you', 'our', 'its',
]);

export function isBlockedSourceDomain(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return (
      host === 'reddit.com' ||
      host.endsWith('.reddit.com') ||
      host === 'redd.it' ||
      host.endsWith('.redd.it')
    );
  } catch {
    return true;
  }
}

export function canonicalizeUrl(rawUrl: string): string | null {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe || isBlockedSourceDomain(safe)) {
    return null;
  }
  try {
    const url = new URL(safe);
    url.hash = '';
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    if ((url.protocol === 'https:' && url.port === '443') || (url.protocol === 'http:' && url.port === '80')) {
      url.port = '';
    }

    const keptParams: Array<[string, string]> = [];
    for (const [k, v] of url.searchParams.entries()) {
      const lower = k.toLowerCase();
      if (TRACKING_PARAMS.has(lower)) continue;
      if (TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix))) continue;
      keptParams.push([k, v]);
    }
    keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    url.search = '';
    for (const [k, v] of keptParams) {
      url.searchParams.append(k, v);
    }

    let pathname = url.pathname.replace(/\/+$/, '');
    if (!pathname) pathname = '/';
    url.pathname = pathname;
    return url.toString();
  } catch {
    return null;
  }
}

export function extractSignificantTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
  return new Set(tokens);
}

export async function buildTitleFingerprint(title: string): Promise<string> {
  const sorted = Array.from(extractSignificantTokens(title)).sort().join(' ');
  const basis = sorted || title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return sha256Base64Url(basis);
}

export async function buildSourceHash(canonicalUrl: string): Promise<string> {
  return sha256Base64Url(canonicalUrl);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function isNearDuplicateTitle(
  candidateTitle: string,
  existingTitles: string[],
  threshold = 0.65
): boolean {
  const candidateTokens = extractSignificantTokens(candidateTitle);
  if (candidateTokens.size === 0) return false;
  for (const existing of existingTitles) {
    const existingTokens = extractSignificantTokens(existing);
    if (jaccardSimilarity(candidateTokens, existingTokens) >= threshold) {
      return true;
    }
  }
  return false;
}

export interface SelectableCandidate {
  sourceType: 'hackernews' | 'github' | 'rss';
  title: string;
  canonicalUrl: string;
  titleFingerprint: string;
  score: number;
}

/**
 * Picks up to `count` non-duplicate candidates while preferring diversity across source types
 * (Hacker News, GitHub, and approved RSS feeds).
 */
export function selectDiverseTopics<T extends SelectableCandidate>(
  candidates: T[],
  existingCanonicalUrls: Set<string>,
  existingFingerprints: Set<string>,
  existingTitles: string[],
  count: number
): { selected: T[]; skippedDuplicates: T[] } {
  const selected: T[] = [];
  const skippedDuplicates: T[] = [];
  const seenUrls = new Set(existingCanonicalUrls);
  const seenFingerprints = new Set(existingFingerprints);
  const seenTitles = [...existingTitles];

  // Filter out duplicates first while preserving priority score order
  const uniqueFresh: T[] = [];
  const sorted = [...candidates].sort((a, b) => b.score - a.score);

  for (const item of sorted) {
    if (
      seenUrls.has(item.canonicalUrl) ||
      seenFingerprints.has(item.titleFingerprint) ||
      isNearDuplicateTitle(item.title, seenTitles)
    ) {
      skippedDuplicates.push(item);
      continue;
    }
    seenUrls.add(item.canonicalUrl);
    seenFingerprints.add(item.titleFingerprint);
    seenTitles.push(item.title);
    uniqueFresh.push(item);
  }

  // Pass 1: pick highest-scoring candidate from distinct source types first
  const usedSourceTypes = new Set<string>();
  const remaining: T[] = [];

  for (const item of uniqueFresh) {
    if (selected.length >= count) break;
    if (!usedSourceTypes.has(item.sourceType)) {
      selected.push(item);
      usedSourceTypes.add(item.sourceType);
    } else {
      remaining.push(item);
    }
  }

  // Pass 2: fill any remaining slots up to `count`
  for (const item of remaining) {
    if (selected.length >= count) break;
    selected.push(item);
  }

  return { selected, skippedDuplicates };
}
