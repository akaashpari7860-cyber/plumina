export type AdSlotKey =
  | 'home_banner'
  | 'sidebar_rect'
  | 'article_top_banner'
  | 'article_bottom_native'
  | 'archive_banner';

export type AdSlotFormat = 'leaderboard' | 'rectangle' | 'native';

export interface AdSlotConfig {
  slot_key: AdSlotKey;
  label: string;
  ad_type: 'banner' | 'native';
  format: AdSlotFormat;
  code: string;
  enabled: number;
  updated_at?: string;
}

export type AdSlotMap = Partial<Record<AdSlotKey, AdSlotConfig>>;

export const AD_SLOT_KEYS: readonly AdSlotKey[] = [
  'home_banner',
  'sidebar_rect',
  'article_top_banner',
  'article_bottom_native',
  'archive_banner',
] as const;

export function isValidAdSlotKey(key: string): key is AdSlotKey {
  return (AD_SLOT_KEYS as readonly string[]).includes(key);
}

/**
 * Validates and cleans an admin-supplied Adsterra banner or native snippet.
 * - Empty input is allowed and disables output (slot renders nothing).
 * - Blocks mixed-content http:// script sources, javascript: URLs, and fixed/fullscreen overlay CSS
 *   so ad units can never cover content.
 */
export function validateAdsterraSnippet(raw: unknown): { ok: true; code: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: true, code: '' };
  }

  const cleaned = raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!cleaned) {
    return { ok: true, code: '' };
  }

  if (cleaned.length > 4000) {
    return { ok: false, error: 'Ad snippet exceeds the 4,000-character limit.' };
  }

  // Block insecure non-HTTPS script src or javascript: pseudo-protocol
  if (/src\s*=\s*["']\s*(?:http:\/\/|javascript:|data:)/i.test(cleaned)) {
    return { ok: false, error: 'Ad script sources must use https:// (or protocol-relative //) URLs.' };
  }

  // Prevent full-screen/fixed overlay styles that could cover site content
  if (/position\s*:\s*fixed/i.test(cleaned) || /position\s*:\s*sticky/i.test(cleaned)) {
    return { ok: false, error: 'Fixed or sticky overlay ad snippets are not permitted; use inline banner or native Adsterra codes.' };
  }

  // Enforce No-Reddit brand policy
  if (/\breddit\.com\b|\bredd\.it\b/i.test(cleaned)) {
    return { ok: false, error: 'Reddit embeds are not permitted on Plumina.' };
  }

  return { ok: true, code: cleaned };
}

/**
 * Returns the active trimmed HTML/JS snippet for a given slot, or null if empty/disabled.
 */
export function getActiveAdCode(slots: AdSlotMap | undefined, key: AdSlotKey): AdSlotConfig | null {
  const slot = slots?.[key];
  if (!slot || slot.enabled !== 1) return null;
  const trimmed = slot.code.trim();
  if (!trimmed) return null;
  return { ...slot, code: trimmed };
}
