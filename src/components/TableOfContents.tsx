import type { FC } from 'hono/jsx';
import type { TocItem } from '../lib/markdown';

const TocList: FC<{ items: TocItem[] }> = ({ items }) => (
  <ol class="toc-list">
    {items.map((item) => (
      <li class={item.level === 3 ? 'toc-item-h3' : 'toc-item-h2'}>
        <a href={`#${item.id}`} class="toc-link">
          {item.text}
        </a>
      </li>
    ))}
  </ol>
);

export const MobileTableOfContents: FC<{ items: TocItem[] }> = ({ items }) => {
  if (items.length === 0) return null;
  return (
    <details class="toc-mobile">
      <summary>Table of contents ({items.length})</summary>
      <nav aria-label="Table of contents">
        <TocList items={items} />
      </nav>
    </details>
  );
};

export const DesktopTableOfContents: FC<{ items: TocItem[] }> = ({ items }) => {
  if (items.length === 0) return null;
  return (
    <aside class="toc-desktop" aria-label="Table of contents">
      <div class="toc-card">
        <p class="toc-heading">On this page</p>
        <nav aria-label="Article sections">
          <TocList items={items} />
        </nav>
      </div>
    </aside>
  );
};
