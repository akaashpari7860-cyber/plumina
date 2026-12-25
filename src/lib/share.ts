export interface ShareLink {
  id: 'x' | 'linkedin' | 'bluesky' | 'email';
  label: string;
  href: string;
}

/**
 * Generates zero-tracker static share links.
 * Explicitly excludes Reddit per Plumina product guidelines.
 */
export function buildShareLinks(url: string, title: string): ShareLink[] {
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const encodedBluesky = encodeURIComponent(`${title} — Plumina ${url}`);
  const encodedEmailBody = encodeURIComponent(`I thought you might enjoy this Plumina article:\n\n${title}\n${url}`);

  return [
    {
      id: 'x',
      label: 'X',
      href: `https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      id: 'bluesky',
      label: 'Bluesky',
      href: `https://bsky.app/intent/compose?text=${encodedBluesky}`,
    },
    {
      id: 'email',
      label: 'Email',
      href: `mailto:?subject=${encodedTitle}&body=${encodedEmailBody}`,
    },
  ];
}
