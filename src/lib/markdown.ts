export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocItem[];
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'section'
  );
}

function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function renderInline(raw: string): string {
  const codePlaceholders: string[] = [];
  let text = raw.replace(/`([^`]+)`/g, (_match, code: string) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  text = escapeHtml(text);

  // Links: [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, url: string) => {
    const decodedUrl = url.replace(/&amp;/g, '&');
    if (!isSafeUrl(decodedUrl)) {
      return label;
    }
    const external = decodedUrl.startsWith('http://') || decodedUrl.startsWith('https://');
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(decodedUrl)}"${attrs}>${label}</a>`;
  });

  // Strong & emphasis
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Restore inline code
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_match, idxStr: string) => {
    return codePlaceholders[Number(idxStr)] ?? '';
  });

  return text;
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  const toc: TocItem[] = [];
  const usedIds = new Map<string, number>();

  let i = 0;

  function uniqueId(rawHeading: string): string {
    const base = slugifyHeading(rawHeading);
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  }

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) {
        i += 1; // skip closing fence
      }
      const langBadge = lang ? `<div class="code-header"><span class="code-lang">${escapeHtml(lang)}</span></div>` : '';
      htmlParts.push(
        `<div class="code-block">${langBadge}<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`
      );
      continue;
    }

    // Standalone Markdown image figure: ![alt](https://...) with optional *caption* on next line
    const imageMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(trimmed);
    if (imageMatch) {
      const rawAlt = (imageMatch[1] ?? '').trim();
      const rawUrl = (imageMatch[2] ?? '').trim();
      if (isSafeUrl(rawUrl) && (rawUrl.startsWith('https://') || rawUrl.startsWith('http://'))) {
        let captionHtml = '';
        const nextTrimmed = (lines[i + 1] ?? '').trim();
        const capMatch = /^\*(.+)\*$/.exec(nextTrimmed);
        if (capMatch && capMatch[1]) {
          captionHtml = `<figcaption>${renderInline(capMatch[1].trim())}</figcaption>`;
          i += 1;
        }
        const safeAlt = escapeHtml(rawAlt || 'Article photo');
        htmlParts.push(
          `<figure class="article-inline-figure"><img src="${escapeHtml(rawUrl)}" alt="${safeAlt}" loading="lazy" decoding="async" />${captionHtml}</figure>`
        );
      }
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      htmlParts.push('<hr />');
      i += 1;
      continue;
    }

    // Headings (H2 - H4)
    const headingMatch = /^(#{2,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]!.length as 2 | 3 | 4;
      const rawText = headingMatch[2]!.trim();
      const plainText = rawText.replace(/\*\*|\*|`+/g, '');
      const id = uniqueId(plainText);
      if (level === 2 || level === 3) {
        toc.push({ id, text: plainText, level });
      }
      htmlParts.push(
        `<h${level} id="${escapeHtml(id)}"><a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a>${renderInline(rawText)}</h${level}>`
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      htmlParts.push(`<blockquote><p>${renderInline(quoteLines.join(' '))}</p></blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      htmlParts.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      htmlParts.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? '').trim();
      if (
        !current ||
        current.startsWith('```') ||
        /^(#{2,4})\s+/.test(current) ||
        current.startsWith('>') ||
        /^[-*]\s+/.test(current) ||
        /^\d+\.\s+/.test(current) ||
        /^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(current) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(current)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    htmlParts.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
  }

  return {
    html: htmlParts.join('\n'),
    toc,
  };
}
