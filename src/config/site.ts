export const SITE = {
  name: 'Plumina',
  tagline: 'Signal-first essays on edge engineering, calm futuristic design, and auto-assisted publishing.',
  description:
    'Plumina is an auto-assisted publication running on Cloudflare Workers and D1 — featuring calm futuristic design, deep technical essays, and open RSS syndication.',
  defaultUrl: 'https://plumina.workers.dev',
  locale: 'en_US',
  language: 'en',
  postsPerPage: 9,
  copyrightStartYear: 2026,
} as const;

export function resolveSiteUrl(configuredUrl?: string, requestUrl?: string): string {
  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return parsed.origin;
      }
    } catch {
      // Fallback below
    }
  }
  const base = (configuredUrl || SITE.defaultUrl).trim().replace(/\/+$/, '');
  return base || SITE.defaultUrl;
}
