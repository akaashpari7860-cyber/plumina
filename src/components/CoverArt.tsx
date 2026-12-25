import type { FC } from 'hono/jsx';
import { UNSPLASH_HOME_URL, buildUnsplashReferralUrl } from '../lib/unsplash';

interface CoverArtProps {
  theme: string;
  label: string;
  seed: string;
  imageUrl?: string | null;
  imageAlt?: string;
  imageCredit?: string;
  authorName?: string;
  authorUrl?: string;
  title?: string;
  compact?: boolean;
  showCredit?: boolean;
  hideLabel?: boolean;
}

interface EditorialFallbackPalette {
  bg1: string;
  bg2: string;
  ink: string;
  accent: string;
}

const EDITORIAL_FALLBACKS: Record<string, EditorialFallbackPalette> = {
  'prism-cyan': {
    bg1: '#e6ecee',
    bg2: '#d5e0e4',
    ink: '#223138',
    accent: '#b44c2e',
  },
  'prism-violet': {
    bg1: '#ebe7e2',
    bg2: '#dcd5cc',
    ink: '#2a2520',
    accent: '#b44c2e',
  },
  'prism-amber': {
    bg1: '#efe9df',
    bg2: '#e2d7c5',
    ink: '#31281d',
    accent: '#b44c2e',
  },
  'prism-emerald': {
    bg1: '#e5ece8',
    bg2: '#d3e0d8',
    ink: '#1e3028',
    accent: '#b44c2e',
  },
};

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export const CoverCredit: FC<{ credit?: string; authorName?: string; authorUrl?: string }> = ({
  credit,
  authorName,
  authorUrl,
}) => {
  if (authorName && authorUrl) {
    const safeAuthorUrl = buildUnsplashReferralUrl(authorUrl);
    return (
      <figcaption class="cover-credit">
        Photo by{' '}
        <a href={safeAuthorUrl} target="_blank" rel="noopener noreferrer">
          {authorName}
        </a>{' '}
        on{' '}
        <a href={UNSPLASH_HOME_URL} target="_blank" rel="noopener noreferrer">
          Unsplash
        </a>
      </figcaption>
    );
  }
  if (!credit) return null;
  return <figcaption class="cover-credit">Image credit: {credit}</figcaption>;
};

export const CoverArt: FC<CoverArtProps> = ({
  theme,
  label,
  seed,
  imageUrl,
  imageAlt,
  imageCredit,
  authorName,
  authorUrl,
  title,
  compact = false,
  showCredit = false,
  hideLabel = false,
}) => {
  if (imageUrl) {
    const imgEl = (
      <img
        src={imageUrl}
        alt={imageAlt || (title ? `${title} cover image` : `${label} cover image`)}
        class="cover-photo"
        loading="lazy"
        decoding="async"
      />
    );
    if (showCredit && (imageCredit || (authorName && authorUrl))) {
      return (
        <figure class="cover-figure">
          {imgEl}
          <CoverCredit credit={imageCredit} authorName={authorName} authorUrl={authorUrl} />
        </figure>
      );
    }
    return imgEl;
  }

  // Tasteful minimal editorial print-inspired fallback that adapts cleanly to Light and Dark mode
  const palette = EDITORIAL_FALLBACKS[theme] ?? EDITORIAL_FALLBACKS['prism-violet']!;
  const hash = hashSeed(seed);
  const uid = `ed-${hash.toString(36)}`;
  const height = compact ? 450 : 420;
  const cx = 500 + (hash % 170);
  const cy = 140 + ((hash >> 5) % 120);
  const r = 95 + ((hash >> 9) % 45);

  return (
    <svg
      viewBox={`0 0 800 ${height}`}
      fill="none"
      role="img"
      aria-label={`${label} editorial artwork`}
      preserveAspectRatio="xMidYMid slice"
      class="cover-fallback-svg"
      style={`--fb-bg1:${palette.bg1};--fb-bg2:${palette.bg2};--fb-ink:${palette.ink};`}
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="800" y2={height} gradientUnits="userSpaceOnUse">
          <stop offset="0%" style="stop-color:var(--cover-fb-bg1, var(--fb-bg1));" />
          <stop offset="100%" style="stop-color:var(--cover-fb-bg2, var(--fb-bg2));" />
        </linearGradient>
      </defs>
      <rect width="800" height={height} fill={`url(#${uid}-bg)`} />
      {/* Subtle architectural hairline frame & editorial composition */}
      <rect x="28" y="28" width="744" height={height - 56} stroke="var(--cover-fb-ink, var(--fb-ink))" stroke-opacity="0.14" stroke-width="1" />
      {!hideLabel && (
        <line x1="28" y1={height - 84} x2="772" y2={height - 84} stroke="var(--cover-fb-ink, var(--fb-ink))" stroke-opacity="0.12" stroke-width="1" />
      )}
      <circle cx={cx} cy={cy} r={r} stroke="var(--cover-fb-ink, var(--fb-ink))" stroke-opacity="0.2" stroke-width="1.25" />
      <circle cx={cx - 48} cy={cy + 36} r={Math.round(r * 0.56)} fill="var(--accent)" fill-opacity="0.14" />
      <path
        d={`M${cx - 120} ${cy + 90} L${cx + 10} ${cy - 72} L${cx + 112} ${cy + 58} Z`}
        stroke="var(--cover-fb-ink, var(--fb-ink))"
        stroke-opacity="0.18"
        stroke-width="1.15"
      />
      {!hideLabel && (
        <text
          x="48"
          y={height - 48}
          fill="var(--cover-fb-ink, var(--fb-ink))"
          font-family="Inter, system-ui, sans-serif"
          font-size="13"
          font-weight="600"
          letter-spacing="0.18em"
          opacity="0.62"
        >
          {`PLUMINA  ·  ${label.toUpperCase()}`}
        </text>
      )}
    </svg>
  );
};
