export const SITE = {
  name: 'Plumina',
  tagline: 'Thoughtful essays on technology, design, and the web.',
  description:
    'Plumina is an independent publication featuring thoughtful essays on technology, design, and the web, reviewed by editors and available via RSS.',
  defaultUrl: 'https://plumina.workers.dev',
  locale: 'en_US',
  language: 'en',
  postsPerPage: 9,
  copyrightStartYear: 2026,
  defaultGeminiModel: 'gemini-3.5-flash-lite',
} as const;

export function resolveGeminiModel(configuredModel?: string): string {
  const trimmed = configuredModel?.trim();
  return trimmed || SITE.defaultGeminiModel;
}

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
