import { escapeHtml } from './markdown';

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ALL_CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const VALID_COVER_THEMES = new Set(['prism-cyan', 'prism-violet', 'prism-amber', 'prism-emerald']);

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(ALL_CONTROL_CHARS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultilineText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(CONTROL_CHARS_RE, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSlug(input: unknown, fallback = 'untitled-post'): string {
  const raw = typeof input === 'string' ? input : '';
  const cleaned = raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function sanitizeHexColor(input: unknown, fallback = '#06b6d4'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeHttpUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.replace(ALL_CONTROL_CHARS_RE, '').trim();
  if (!trimmed || trimmed.length > 300) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeHandle(input: unknown, maxLen = 40): string {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, maxLen);
}

export function sanitizeCoverTheme(input: unknown): string {
  if (typeof input === 'string' && VALID_COVER_THEMES.has(input)) {
    return input;
  }
  return 'prism-cyan';
}

export function sanitizeReturnPath(input: unknown, fallback = '/studio'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  // Allow only single-slash relative internal paths; prevent open redirects (//evil.com, /\evil.com)
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\') || /[\r\n]/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export interface SanitizedTag {
  name: string;
  slug: string;
}

export function sanitizeTagsInput(input: unknown, maxTags = 6): SanitizedTag[] {
  const rawList = Array.isArray(input)
    ? input.map(String)
    : typeof input === 'string'
      ? input.split(',')
      : [];

  const seen = new Set<string>();
  const result: SanitizedTag[] = [];

  for (const item of rawList) {
    const name = sanitizePlainText(item.replace(/^#+/, ''), 30);
    if (!name) continue;
    const slug = sanitizeSlug(name, '');
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    result.push({ name, slug });
    if (result.length >= maxTags) break;
  }

  return result;
}

/**
 * Renders a tightly restricted, XSS-safe Markdown subset for user comments.
 * Raw HTML is escaped first; only paragraphs, bold, italic, inline code, and safe http(s) links are allowed.
 */
export function renderSafeCommentHtml(rawComment: string): { bodyMd: string; bodyHtml: string } {
  const bodyMd = sanitizeMultilineText(rawComment, 2000);
  if (!bodyMd) {
    return { bodyMd: '', bodyHtml: '' };
  }

  const paragraphs = bodyMd
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const htmlBlocks = paragraphs.map((block) => {
    const codePlaceholders: string[] = [];
    let text = block.replace(/`([^`\n]+)`/g, (_m, code: string) => {
      const idx = codePlaceholders.length;
      codePlaceholders.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CC${idx}\u0000`;
    });

    text = escapeHtml(text);

    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, rawUrl: string) => {
      const decoded = rawUrl.replace(/&amp;/g, '&');
      const safe = sanitizeHttpUrl(decoded);
      if (!safe) return label;
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
    });

    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/\n/g, '<br />');

    text = text.replace(/\u0000CC(\d+)\u0000/g, (_m, idx: string) => codePlaceholders[Number(idx)] ?? '');

    return `<p>${text}</p>`;
  });

  return {
    bodyMd,
    bodyHtml: htmlBlocks.join('\n'),
  };
}
