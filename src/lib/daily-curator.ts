import { SITE, resolveGeminiModel } from '../config/site';
import { PluminaRepository } from '../db/repository';
import type { AppBindings } from '../types/app';
import { buildSourceHash, selectDiverseTopics } from './dedupe';
import { generateOriginalDraftWithGemini } from './gemini';
import {
  fetchApprovedRssTopics,
  fetchGitHubTopics,
  fetchHackerNewsTopics,
  type TopicCandidate,
} from './sources';
import { insertInlineImagesIntoMarkdown, selectUnsplashImagesForPost } from './unsplash';

export interface DailyCuratorSummary {
  ok: boolean;
  trigger: string;
  targetCount: number;
  candidatesFetched: {
    hackernews: number;
    github: number;
    rss: number;
  };
  skippedDuplicates: number;
  selectedTopics: Array<{ sourceType: string; title: string; url: string }>;
  createdPosts: Array<{ id: string; slug: string; title: string; status: 'pending'; aiAssisted: true; sourceUrl: string }>;
  errors: string[];
  prunedSessions: number;
}

export async function runDailyCurator(
  env: AppBindings,
  options?: { trigger?: string; targetCount?: number }
): Promise<DailyCuratorSummary> {
  const trigger = options?.trigger ?? '0 7 * * *';
  const configuredCount = Number.parseInt(env.DAILY_DRAFT_COUNT || '2', 10);
  const targetCount = Math.min(Math.max(options?.targetCount ?? (Number.isFinite(configuredCount) ? configuredCount : 2), 1), 5);
  const model = resolveGeminiModel(env.GEMINI_MODEL);

  const repo = new PluminaRepository(env.DB);
  const errors: string[] = [];

  // Daily housekeeping: prune expired sessions
  let prunedSessions = 0;
  try {
    prunedSessions = await repo.pruneExpiredSessions();
  } catch (err) {
    errors.push(`session_prune: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!env.GEMINI_API_KEY) {
    const summary: DailyCuratorSummary = {
      ok: false,
      trigger,
      targetCount,
      candidatesFetched: { hackernews: 0, github: 0, rss: 0 },
      skippedDuplicates: 0,
      selectedTopics: [],
      createdPosts: [],
      errors: [...errors, 'GEMINI_API_KEY secret is not configured.'],
      prunedSessions,
    };
    await repo.recordCronRun('daily_ai_curator', 'error', summary);
    console.error(JSON.stringify({ level: 'error', service: SITE.name, message: 'daily_curator_missing_key', trigger }));
    return summary;
  }

  // Fetch topics from all 3 free sources in parallel, isolating per-source failures
  const approvedFeeds = await repo.listApprovedFeeds();
  const [hnSettled, ghSettled, rssSettled] = await Promise.allSettled([
    fetchHackerNewsTopics(6),
    fetchGitHubTopics({ token: env.GITHUB_TOKEN, limit: 6 }),
    fetchApprovedRssTopics(approvedFeeds, 3),
  ]);

  const hnTopics: TopicCandidate[] = hnSettled.status === 'fulfilled' ? hnSettled.value : [];
  const ghTopics: TopicCandidate[] = ghSettled.status === 'fulfilled' ? ghSettled.value : [];
  const rssTopics: TopicCandidate[] = rssSettled.status === 'fulfilled' ? rssSettled.value : [];

  if (hnSettled.status === 'rejected') errors.push(`hackernews: ${String(hnSettled.reason)}`);
  if (ghSettled.status === 'rejected') errors.push(`github: ${String(ghSettled.reason)}`);
  if (rssSettled.status === 'rejected') errors.push(`rss: ${String(rssSettled.reason)}`);

  const allCandidates = [...hnTopics, ...ghTopics, ...rssTopics];

  // Deduplicate against ingested_topics + existing posts
  const dedupe = await repo.getDeduplicationSnapshot();
  const { selected, skippedDuplicates } = selectDiverseTopics(
    allCandidates,
    dedupe.canonicalUrls,
    dedupe.titleFingerprints,
    dedupe.existingTitles,
    targetCount
  );

  const createdPosts: DailyCuratorSummary['createdPosts'] = [];
  const categories = await repo.listCategories();
  const categoryNameById = new Map(categories.map((cat) => [cat.id, cat.name]));
  let unsplashRateLimited = false;

  for (const candidate of selected) {
    try {
      const draft = await generateOriginalDraftWithGemini({
        apiKey: env.GEMINI_API_KEY,
        model,
        candidate,
      });

      // Fetch relevant Unsplash cover + up to 2 in-article images (for longer posts).
      // Gracefully continue without images if key is missing or Unsplash rate limit is reached.
      let contentMd = draft.contentMd;
      let coverMeta: {
        url: string | null;
        credit: string;
        alt: string;
        authorName: string;
        authorUrl: string;
        unsplashId: string;
        downloadLocation: string;
      } = {
        url: null,
        credit: '',
        alt: '',
        authorName: '',
        authorUrl: '',
        unsplashId: '',
        downloadLocation: '',
      };

      if (env.UNSPLASH_ACCESS_KEY && !unsplashRateLimited) {
        const picked = await selectUnsplashImagesForPost({
          accessKey: env.UNSPLASH_ACCESS_KEY,
          title: draft.title,
          categoryName: categoryNameById.get(candidate.suggestedCategoryId),
          tags: draft.tags.map((t) => t.name),
          contentMd: draft.contentMd,
        });

        if (picked.rateLimited) {
          unsplashRateLimited = true;
          errors.push('unsplash: hourly rate limit reached; continuing draft without images.');
        } else if (picked.cover) {
          coverMeta = {
            url: picked.cover.url,
            credit: picked.cover.creditText,
            alt: picked.cover.alt,
            authorName: picked.cover.authorName,
            authorUrl: picked.cover.authorUrl,
            unsplashId: picked.cover.id,
            downloadLocation: picked.cover.downloadLocation,
          };
          if (picked.inlinePhotos.length > 0) {
            contentMd = insertInlineImagesIntoMarkdown(draft.contentMd, picked.inlinePhotos);
          }
        }
      }

      const sourceHash = await buildSourceHash(candidate.canonicalUrl);
      const saved = await repo.createAiAssistedPendingPost({
        title: draft.title,
        excerpt: draft.excerpt,
        contentMd,
        categoryId: candidate.suggestedCategoryId,
        coverTheme: draft.coverTheme,
        coverImageUrl: coverMeta.url,
        coverImageCredit: coverMeta.credit,
        coverImageAlt: coverMeta.alt,
        coverImageAuthorName: coverMeta.authorName,
        coverImageAuthorUrl: coverMeta.authorUrl,
        coverImageUnsplashId: coverMeta.unsplashId,
        coverImageDownloadLocation: coverMeta.downloadLocation,
        tags: draft.tags,
        sourceType: candidate.sourceType,
        sourceName: candidate.sourceName,
        sourceUrl: candidate.url,
        canonicalUrl: candidate.canonicalUrl,
        sourceHash,
        titleFingerprint: candidate.titleFingerprint,
        candidateTitle: candidate.title,
        model: draft.model,
        promptSummary: draft.promptSummary,
        rawOutput: draft.rawOutput,
      });

      createdPosts.push({
        id: saved.id,
        slug: saved.slug,
        title: saved.title,
        status: 'pending',
        aiAssisted: true,
        sourceUrl: candidate.url,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`draft[${candidate.sourceType}:${candidate.canonicalUrl}]: ${msg}`);
      await repo.recordAiGenerationFailure({
        model,
        promptSummary: `[${candidate.sourceType}] ${candidate.title}`,
        errorMessage: msg,
      });
    }
  }

  const ok = createdPosts.length > 0 || (selected.length === 0 && errors.length === 0);
  const summary: DailyCuratorSummary = {
    ok,
    trigger,
    targetCount,
    candidatesFetched: {
      hackernews: hnTopics.length,
      github: ghTopics.length,
      rss: rssTopics.length,
    },
    skippedDuplicates: skippedDuplicates.length,
    selectedTopics: selected.map((s) => ({
      sourceType: s.sourceType,
      title: s.title,
      url: s.url,
    })),
    createdPosts,
    errors,
    prunedSessions,
  };

  await repo.recordCronRun('daily_ai_curator', ok ? 'ok' : 'error', summary);

  console.log(
    JSON.stringify({
      level: ok ? 'info' : 'error',
      service: SITE.name,
      message: 'daily_curator_finished',
      trigger,
      created: createdPosts.length,
      skippedDuplicates: skippedDuplicates.length,
      errorsCount: errors.length,
    })
  );

  return summary;
}
