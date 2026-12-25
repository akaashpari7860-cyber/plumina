import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../src/lib/markdown';
import { estimateReadingTime, formatReadingTime } from '../src/lib/reading-time';

describe('Markdown renderer & TOC extraction', () => {
  it('extracts H2 and H3 headings into unique TOC items and renders anchors', () => {
    const md = `
## Overview
Intro paragraph with **bold**, *italic*, and \`inlineCode()\`.

### Deep Dive
Details here.

### Deep Dive
Second section with duplicate heading title.

#### Minor Heading
Not included in TOC.
`;
    const { html, toc } = renderMarkdown(md);
    expect(toc).toEqual([
      { id: 'overview', text: 'Overview', level: 2 },
      { id: 'deep-dive', text: 'Deep Dive', level: 3 },
      { id: 'deep-dive-2', text: 'Deep Dive', level: 3 },
    ]);
    expect(html).toContain('<h2 id="overview">');
    expect(html).toContain('<h3 id="deep-dive-2">');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('<code>inlineCode()</code>');
  });

  it('escapes raw HTML and rejects unsafe javascript: links', () => {
    const md = `
<script>alert('xss')</script>
Check [click](javascript:alert(1)) and [safe](https://plumina.workers.dev).
`;
    const { html } = renderMarkdown(md);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="https://plumina.workers.dev"');
  });

  it('renders fenced code blocks, blockquotes, and lists', () => {
    const md = `
> Clarity beats noise.

- First bullet
- Second bullet

\`\`\`ts
const brand = "Plumina";
\`\`\`
`;
    const { html } = renderMarkdown(md);
    expect(html).toContain('<blockquote><p>Clarity beats noise.</p></blockquote>');
    expect(html).toContain('<ul><li>First bullet</li><li>Second bullet</li></ul>');
    expect(html).toContain('class="code-lang">ts</span>');
    expect(html).toContain('const brand = &quot;Plumina&quot;;');
  });
});

describe('Reading time estimation', () => {
  it('calculates reading time with a 1-minute floor', () => {
    expect(estimateReadingTime('Short post').minutes).toBe(1);
    const words450 = Array.from({ length: 450 }, () => 'plumina').join(' ');
    const stats = estimateReadingTime(words450);
    expect(stats.wordCount).toBe(450);
    expect(stats.minutes).toBe(3);
    expect(formatReadingTime(stats.minutes)).toBe('3 min read');
  });
});
