import { isBlockedSourceDomain } from './dedupe';
import {
  sanitizeCoverTheme,
  sanitizeHttpUrl,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeTagsInput,
  type SanitizedTag,
} from './sanitize';
import type { TopicCandidate } from './sources';

export interface GeneratedDraft {
  title: string;
  excerpt: string;
  contentMd: string;
  tags: SanitizedTag[];
  coverTheme: string;
  model: string;
  promptSummary: string;
  rawOutput: string;
}

const SYSTEM_INSTRUCTION = `You are an editorial researcher writing an original, AI-assisted draft for Plumina (an independent engineering, design, and open-web publication).

NON-NEGOTIABLE RULES:
1. ORIGINALITY: Never copy sentences, phrases, or paragraphs from the source text. Write completely original synthesis and commentary in a calm, clear editorial voice.
2. ZERO FABRICATION: Never invent facts, benchmarks, version numbers, dates, quotes, author names, pricing, user counts, or technical specifications that are NOT explicitly present in VERIFIED_SOURCE_FACTS.
3. HONEST SCOPE: If a detail is not in VERIFIED_SOURCE_FACTS, frame it as an open question or encourage readers to verify it at the linked primary source.
4. ATTRIBUTION: Include a final "## Sources & Further Reading" section linking ONLY the exact verified URL(s) provided. Never invent or guess external URLs.
5. BRANDING & POLICY: Brand name is always "Plumina". Never mention "Lumina" or "Reddit".
6. FORMAT: Return valid JSON matching the requested schema with well-structured Markdown using ## and ### headings (for Table of Contents) and 280-550 words.`;

function buildUserPrompt(candidate: TopicCandidate): string {
  const verifiedLinks = [candidate.url, candidate.discussionUrl].filter(Boolean);
  return `Write an original Plumina AI-assisted draft analyzing why this topic matters to builders and readers.

VERIFIED_SOURCE_FACTS:
${candidate.facts.map((f) => `- ${f}`).join('\n')}

VERIFIED_URLS_ONLY (do not link any other external URL):
${verifiedLinks.map((u) => `- ${u}`).join('\n')}

Return ONLY a JSON object with this exact shape:
{
  "title": "Original compelling Plumina headline (not copied verbatim)",
  "excerpt": "1-2 original sentences summarizing the angle (max 240 chars)",
  "content_md": "Original Markdown body starting with ## headings and ending with ## Sources & Further Reading containing the exact verified URL(s)",
  "tags": ["tag-one", "tag-two", "tag-three"],
  "cover_theme": "prism-cyan | prism-violet | prism-amber | prism-emerald"
}`;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Checks whether generated prose copies source text using 6-word n-gram overlap.
 * Returns { copied: true } if verbatim copying is detected.
 */
export function detectSourceCopying(
  sourceText: string,
  generatedText: string,
  ngramSize = 6
): { copied: boolean; overlapRatio: number; matchedShingles: number } {
  const sourceWords = normalizeWords(sourceText);
  if (sourceWords.length < ngramSize) {
    return { copied: false, overlapRatio: 0, matchedShingles: 0 };
  }

  const genWords = normalizeWords(generatedText);
  if (genWords.length < ngramSize) {
    return { copied: false, overlapRatio: 0, matchedShingles: 0 };
  }

  const sourceShingles = new Set<string>();
  for (let i = 0; i <= sourceWords.length - ngramSize; i += 1) {
    sourceShingles.add(sourceWords.slice(i, i + ngramSize).join(' '));
  }

  const genShingles = new Set<string>();
  for (let i = 0; i <= genWords.length - ngramSize; i += 1) {
    genShingles.add(genWords.slice(i, i + ngramSize).join(' '));
  }

  let matched = 0;
  for (const s of sourceShingles) {
    if (genShingles.has(s)) matched += 1;
  }

  const overlapRatio = sourceShingles.size > 0 ? matched / sourceShingles.size : 0;
  // Flag if 3+ contiguous 6-word shingles (or >25% of source summary shingles) are copied
  const copied = matched >= 3 || (sourceShingles.size >= 4 && overlapRatio > 0.25);
  return { copied, overlapRatio, matchedShingles: matched };
}

/**
 * Strips any hallucinated external URLs not present in the verified source URLs allowlist,
 * while preserving safe internal links and verified source attribution.
 */
export function enforceVerifiedLinksOnly(markdown: string, allowedUrls: string[]): string {
  const allowedSet = new Set(
    allowedUrls
      .map((u) => sanitizeHttpUrl(u))
      .filter((u): u is string => Boolean(u))
      .map((u) => u.replace(/\/+$/, ''))
  );

  // Replace Markdown links [label](url) whose external URL is not in the verified allowlist
  return markdown.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi, (_full, label: string, url: string) => {
    const safe = sanitizeHttpUrl(url);
    if (!safe || isBlockedSourceDomain(safe)) {
      return label;
    }
    const normalized = safe.replace(/\/+$/, '');
    if (!allowedSet.has(normalized)) {
      return label;
    }
    return `[${label}](${safe})`;
  });
}

function ensureSourcesSection(markdown: string, candidate: TopicCandidate): string {
  const hasPrimaryUrl = markdown.includes(candidate.url);
  if (hasPrimaryUrl && /##\s+Sources/i.test(markdown)) {
    return markdown;
  }
  const sourceLines = [`- Primary source (${candidate.sourceName}): [${candidate.title}](${candidate.url})`];
  if (candidate.discussionUrl) {
    sourceLines.push(`- Community discussion: [Hacker News Thread](${candidate.discussionUrl})`);
  }
  return `${markdown.trim()}\n\n## Sources & Further Reading\n\n${sourceLines.join('\n')}\n`;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

interface RawGeminiDraftJson {
  title?: string;
  excerpt?: string;
  content_md?: string;
  tags?: string[] | string;
  cover_theme?: string;
}

export function verifyAndFinalizeDraft(
  rawJsonText: string,
  candidate: TopicCandidate,
  model: string
): GeneratedDraft {
  const parsed = JSON.parse(stripJsonCodeFences(rawJsonText)) as RawGeminiDraftJson;

  const title = sanitizePlainText(parsed.title ?? '', 160);
  const excerpt = sanitizePlainText(parsed.excerpt ?? '', 280);
  const rawMd = sanitizeMultilineText(parsed.content_md ?? '', 30000);

  if (title.length < 10 || rawMd.length < 180) {
    throw new Error('Gemini output was too short or missing required fields.');
  }

  // Brand & no-Reddit policy check
  if (/\blumina\b/i.test(title) || /\blumina\b/i.test(rawMd)) {
    throw new Error('Draft failed Plumina brand guardrail check.');
  }
  if (/\breddit\b/i.test(title) || /\breddit\b/i.test(rawMd)) {
    throw new Error('Draft failed No-Reddit policy guardrail check.');
  }

  // Anti-copy check against source snippet
  const copyCheck = detectSourceCopying(candidate.summary, `${title}\n${excerpt}\n${rawMd}`);
  if (copyCheck.copied) {
    throw new Error(`Draft rejected by anti-copy check (${copyCheck.matchedShingles} overlapping n-grams).`);
  }

  const allowedUrls = [candidate.url, ...(candidate.discussionUrl ? [candidate.discussionUrl] : [])];
  let finalizedMd = enforceVerifiedLinksOnly(rawMd, allowedUrls);
  finalizedMd = ensureSourcesSection(finalizedMd, candidate);

  const tags = sanitizeTagsInput(parsed.tags ?? [candidate.sourceType, 'ai-assisted'], 6);
  const coverTheme = sanitizeCoverTheme(parsed.cover_theme);

  return {
    title,
    excerpt: excerpt || sanitizePlainText(`AI-assisted Plumina overview of ${candidate.title}.`, 240),
    contentMd: finalizedMd,
    tags,
    coverTheme,
    model,
    promptSummary: `[${candidate.sourceType}] ${candidate.title} (${candidate.canonicalUrl})`,
    rawOutput: rawJsonText.slice(0, 12000),
  };
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string; code?: number };
}

export async function generateOriginalDraftWithGemini(params: {
  apiKey: string;
  model: string;
  candidate: TopicCandidate;
}): Promise<GeneratedDraft> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: buildUserPrompt(params.candidate) }],
        },
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1600,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (res.status === 429) {
    throw new Error('GEMINI_RATE_LIMITED');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as GeminiApiResponse;
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) {
    throw new Error('Gemini API returned empty content.');
  }

  return verifyAndFinalizeDraft(text, params.candidate, params.model);
}
