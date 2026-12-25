import type { FC } from 'hono/jsx';
import { buildShareLinks } from '../lib/share';

interface ShareBarProps {
  url: string;
  title: string;
}

export const ShareBar: FC<ShareBarProps> = ({ url, title }) => {
  const links = buildShareLinks(url, title);

  return (
    <section class="share-bar" aria-label="Share this article">
      <span class="share-label">Share</span>
      <button type="button" class="share-btn" data-copy-link={url}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        <span data-copy-label>Copy link</span>
      </button>

      {links.map((item) => (
        <a
          href={item.href}
          class="share-btn"
          target={item.id === 'email' ? undefined : '_blank'}
          rel={item.id === 'email' ? undefined : 'noopener noreferrer'}
          aria-label={`Share on ${item.label}`}
        >
          {item.label}
        </a>
      ))}
    </section>
  );
};
