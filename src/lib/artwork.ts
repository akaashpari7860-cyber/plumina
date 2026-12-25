import { escapeHtml } from './markdown';

interface CoverPalette {
  bg1: string;
  bg2: string;
  glowA: string;
  glowB: string;
  stroke: string;
}

const PALETTES: Record<string, CoverPalette> = {
  'prism-cyan': {
    bg1: '#061326',
    bg2: '#0b2540',
    glowA: '#38bdf8',
    glowB: '#2dd4bf',
    stroke: '#7dd3fc',
  },
  'prism-violet': {
    bg1: '#120a2a',
    bg2: '#1f1147',
    glowA: '#a78bfa',
    glowB: '#38bdf8',
    stroke: '#c4b5fd',
  },
  'prism-amber': {
    bg1: '#1c1208',
    bg2: '#2e1d0b',
    glowA: '#f59e0b',
    glowB: '#fb7185',
    stroke: '#fcd34d',
  },
  'prism-emerald': {
    bg1: '#051c17',
    bg2: '#0b3329',
    glowA: '#34d399',
    glowB: '#38bdf8',
    stroke: '#6ee7b7',
  },
};

function getPalette(theme: string): CoverPalette {
  return PALETTES[theme] ?? PALETTES['prism-cyan']!;
}

export function renderFaviconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="plumina-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="55%" stop-color="#818cf8"/>
      <stop offset="100%" stop-color="#c084fc"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="#090f1d"/>
  <path d="M18 46L30 14L48 26L32 36L18 46Z" fill="url(#plumina-grad)" opacity="0.92"/>
  <path d="M30 14L32 36L48 26" stroke="#f8fafc" stroke-width="2" stroke-linejoin="round" opacity="0.7"/>
  <circle cx="44" cy="44" r="5" fill="#38bdf8"/>
</svg>`;
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1] ?? '';
    lines[maxLines - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }
  return lines;
}

export function renderOgSvg(options: {
  title: string;
  subtitle?: string;
  category?: string;
  author?: string;
  readingTime?: string;
  theme?: string;
}): string {
  const p = getPalette(options.theme ?? 'prism-cyan');
  const titleLines = wrapLines(options.title, 34, 3);
  const metaParts = [options.author, options.readingTime].filter(Boolean).join('  •  ');

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="84" y="${265 + idx * 66}" fill="#f8fafc" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="54" font-weight="700" letter-spacing="-0.03em">${escapeHtml(line)}</text>`
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${p.bg1}"/>
      <stop offset="100%" stop-color="${p.bg2}"/>
    </linearGradient>
    <radialGradient id="glow1" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(980 120) rotate(135) scale(460)">
      <stop offset="0%" stop-color="${p.glowA}" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="${p.glowA}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(220 560) rotate(45) scale(420)">
      <stop offset="0%" stop-color="${p.glowB}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${p.glowB}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow1)"/>
  <rect width="1200" height="630" fill="url(#glow2)"/>
  <g opacity="0.14" stroke="${p.stroke}" stroke-width="1">
    <path d="M0 120H1200M0 240H1200M0 360H1200M0 480H1200"/>
    <path d="M240 0V630M480 0V630M720 0V630M960 0V630"/>
  </g>
  <rect x="44" y="44" width="1112" height="542" rx="28" stroke="${p.stroke}" stroke-opacity="0.28" stroke-width="1.5"/>
  <g transform="translate(84, 92)">
    <rect width="42" height="42" rx="11" fill="#090f1d" stroke="${p.stroke}" stroke-opacity="0.45"/>
    <path d="M12 31L20 10L32 18L21 25L12 31Z" fill="${p.glowA}"/>
    <circle cx="29" cy="29" r="3.2" fill="${p.glowB}"/>
    <text x="56" y="30" fill="#f8fafc" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="28" font-weight="700" letter-spacing="-0.02em">Plumina</text>
  </g>
  ${
    options.category
      ? `<g transform="translate(84, 168)">
    <rect width="${Math.max(150, options.category.length * 13 + 38)}" height="38" rx="19" fill="${p.glowA}" fill-opacity="0.18" stroke="${p.stroke}" stroke-opacity="0.5"/>
    <text x="20" y="25" fill="${p.stroke}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" letter-spacing="0.06em">${escapeHtml(options.category.toUpperCase())}</text>
  </g>`
      : ''
  }
  ${titleSvg}
  ${
    options.subtitle
      ? `<text x="84" y="486" fill="#cbd5e1" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="24">${escapeHtml(options.subtitle.slice(0, 86))}</text>`
      : ''
  }
  <text x="84" y="544" fill="${p.stroke}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="21" font-weight="500">${escapeHtml(metaParts || 'Plumina • Auto-Assisted Edge Publishing')}</text>
</svg>`;
}

export function getCoverPalette(theme: string): CoverPalette {
  return getPalette(theme);
}
