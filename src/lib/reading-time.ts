export interface ReadingStats {
  wordCount: number;
  minutes: number;
}

const WORDS_PER_MINUTE = 220;

export function estimateReadingTime(markdown: string): ReadingStats {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~\-|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) {
    return { wordCount: 0, minutes: 1 };
  }

  const wordCount = plain.split(' ').filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
  return { wordCount, minutes };
}

export function formatReadingTime(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  return `${safe} min read`;
}

export function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
