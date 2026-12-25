import type { FC } from 'hono/jsx';
import { SITE } from '../config/site';

export const PluminaLogo: FC<{ size?: number; masthead?: boolean }> = ({ size = 24, masthead = false }) => (
  <span class={masthead ? 'masthead-brand' : 'brand-link'}>
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      class="brand-emblem"
    >
      <rect x="2" y="2" width="60" height="60" rx="6" stroke="currentColor" stroke-width="2.5" opacity="0.22" />
      <path d="M18 47L30 15L47 27L32 37L18 47Z" fill="var(--accent)" />
      <circle cx="44" cy="45" r="4.5" fill="currentColor" opacity="0.85" />
    </svg>
    <span class={masthead ? 'masthead-wordmark' : 'brand-wordmark'}>{SITE.name}</span>
  </span>
);
