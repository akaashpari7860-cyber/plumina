import { SITE, resolveGeminiModel, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { Avatar } from '../components/Avatar';
import { CoverCredit } from '../components/CoverArt';
import { isValidAdSlotKey, validateAdsterraSnippet } from '../lib/ads';
import { requireAdminApi, verifyCsrf } from '../lib/auth';
import { runDailyCurator } from '../lib/daily-curator';
import { renderMarkdown } from '../lib/markdown';
import { enforceRateLimit } from '../lib/rate-limit';
import { formatDate, formatReadingTime } from '../lib/reading-time';
import { sanitizePlainText } from '../lib/sanitize';
import {
  MAX_INLINE_IMAGES,
  UNSPLASH_HOME_URL,
  appendInlineImageToMarkdown,
  buildUnsplashReferralUrl,
  buildUnsplashSearchQuery,
  extractInlineImages,
  formatUnsplashCreditText,
  insertInlineImagesIntoMarkdown,
  isAllowedUnsplashDownloadLocation,
  isAllowedUnsplashImageUrl,
  removeInlineImageFromMarkdown,
  replaceInlineImageInMarkdown,
  searchUnsplashPhotos,
  selectUnsplashImagesForPost,
  shouldIncludeInlineImages,
  triggerUnsplashDownload,
  type UnsplashPhoto,
} from '../lib/unsplash';
import type { AppContext } from '../types/app';

export async function adminModerationPageHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.redirect('/login?next=/admin/moderation');
  }

  const repo = new PluminaRepository(c.env.DB);
  const categories = await repo.listCategories();
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  // Strictly enforce admin permission on the server
  if (user.role !== 'admin') {
    const forbiddenSeo = {
      title: `Forbidden | ${SITE.name}`,
      description: `Admin access required on ${SITE.name}.`,
      canonicalUrl: `${siteUrl}/admin/moderation`,
      ogType: 'website' as const,
      ogImage: `${siteUrl}/og/default.svg`,
      robots: 'noindex, nofollow',
      jsonLd: [],
    };
    const forbiddenPage = (
      <Layout
        seo={forbiddenSeo}
        currentPath="/admin/moderation"
        categories={categories}
        user={user}
        csrfToken={c.get('csrfToken')}
      >
        <section class="empty-state" style="margin-block:3rem;">
          <h1 class="page-title">Admin access only</h1>
          <p class="page-subtitle" style="margin:0 auto 1.25rem;">
            Only the {SITE.name} administrator can approve or reject submitted articles.
          </p>
          <a href="/studio" class="primary-btn">
            Back to Studio
          </a>
        </section>
      </Layout>
    );
    return c.html(`<!doctype html>\n${String(forbiddenPage)}`, 403);
  }

  const rawFilter = c.req.query('status') ?? 'pending';
  const filter: 'pending' | 'rejected' | 'published' =
    rawFilter === 'rejected' || rawFilter === 'published' ? rawFilter : 'pending';

  const [posts, pendingCount, approvedFeeds, cronRuns, adSlots] = await Promise.all([
    repo.listModerationPosts(filter),
    repo.countPendingPosts(),
    repo.listApprovedFeeds(),
    repo.listRecentCronRuns(6),
    repo.listAdSlots(),
  ]);

  const geminiConfigured = Boolean(c.env.GEMINI_API_KEY);
  const feedAdded = c.req.query('feed') === 'added';
  const feedError = c.req.query('feed_error') ?? '';

  const seo = {
    title: `Moderation Queue | ${SITE.name}`,
    description: `Review and approve submitted articles on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/admin/moderation`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/admin/moderation"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      {/* Calm, compact moderation header: small title + curator button */}
      <div class="moderation-topbar">
        <div>
          <h1 class="moderation-title">Moderation Queue</h1>
          <span class="meta-row" data-curator-status>
            {geminiConfigured
              ? `Daily drafts at 07:00 UTC · ${resolveGeminiModel(c.env.GEMINI_MODEL)}`
              : `Daily model: ${resolveGeminiModel(c.env.GEMINI_MODEL)} (add GEMINI_API_KEY secret to enable)`}
          </span>
        </div>

        <button type="button" class="primary-btn" data-run-curator>
          Run Daily Curator (2 Topics)
        </button>
      </div>

      {/* Queue filter tabs */}
      <nav class="pill-row" style="margin-top:0;" aria-label="Filter queue">
        <a href="/admin/moderation?status=pending" class={filter === 'pending' ? 'pill is-active' : 'pill'}>
          <span>Pending</span>
          <span class="pill-count">{pendingCount}</span>
        </a>
        <a href="/admin/moderation?status=rejected" class={filter === 'rejected' ? 'pill is-active' : 'pill'}>
          Rejected
        </a>
        <a href="/admin/moderation?status=published" class={filter === 'published' ? 'pill is-active' : 'pill'}>
          Published
        </a>
      </nav>

      {/* Moderation Queue */}
      {posts.length > 0 ? (
        <div class="moderation-list">
          {posts.map((post) => {
            const preview = renderMarkdown(post.content_md);
            const inlineImages = extractInlineImages(post.content_md);
            const defaultQuery = buildUnsplashSearchQuery({
              title: post.title,
              categoryName: post.category.name,
              tags: post.tags.map((t) => t.name),
            });

            return (
              <article class="panel-card moderation-card" data-moderation-card={post.id}>
                <div class="meta-row" style="margin-bottom:0.45rem;">
                  <span class={`status-pill status-${post.status}`}>{post.status}</span>
                  {post.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
                  <span class="category-badge">{post.category.name}</span>
                  <span>{formatReadingTime(post.reading_time_minutes)}</span>
                  <span>Updated {formatDate(post.updated_at)}</span>
                </div>

                <h2 style="margin:0 0 0.45rem; font-size:1.3rem;">
                  {post.status === 'published' ? (
                    <a href={`/articles/${post.slug}`}>{post.title}</a>
                  ) : (
                    post.title
                  )}
                </h2>
                <p style="margin:0 0 0.85rem; color:var(--text-secondary);">{post.excerpt}</p>

                {post.source_url && (
                  <div class="meta-row" style="margin-bottom:0.75rem;">
                    <span>Source ({post.source_name || 'Link'}):</span>
                    <a href={post.source_url} target="_blank" rel="noopener noreferrer" class="section-link">
                      {post.source_url} ↗
                    </a>
                  </div>
                )}

                <div class="meta-row" style="margin-bottom:0.85rem;">
                  <a href={`/authors/${post.author.slug}`} class="author-chip">
                    <Avatar
                      name={post.author.name}
                      color={post.author.avatar_color}
                      url={post.author.avatar_url}
                      size="sm"
                    />
                    <span>{post.author.name}</span>
                  </a>
                  {post.tags.map((tag) => (
                    <span class="tag-chip">#{tag.name}</span>
                  ))}
                </div>

                {/* Unsplash Image Preview, Fetch, Change & Remove Controls */}
                <section class="mod-images-box" data-post-images-box={post.id} aria-label="Article images">
                  <div class="mod-images-header">
                    <strong class="mod-images-label">Images</strong>
                    <div class="mod-images-actions">
                      <button
                        type="button"
                        class="icon-btn"
                        data-fetch-post-image={post.id}
                      >
                        Fetch image
                      </button>
                      <button
                        type="button"
                        class="icon-btn"
                        data-open-unsplash-picker={post.id}
                        data-picker-target="cover"
                        data-default-query={defaultQuery}
                      >
                        {post.cover_image_url ? 'Change cover' : 'Choose cover'}
                      </button>
                      {post.cover_image_url && (
                        <button
                          type="button"
                          class="icon-btn btn-danger"
                          data-remove-post-image={post.id}
                          data-remove-target="cover"
                        >
                          Remove cover
                        </button>
                      )}
                      {inlineImages.length < MAX_INLINE_IMAGES && (
                        <button
                          type="button"
                          class="icon-btn"
                          data-open-unsplash-picker={post.id}
                          data-picker-target="inline"
                          data-picker-slot={String(inlineImages.length)}
                          data-default-query={defaultQuery}
                        >
                          + In-article image
                        </button>
                      )}
                    </div>
                  </div>

                  <div class="meta-row" data-image-feedback={post.id} aria-live="polite" />

                  <div class="mod-image-grid">
                    <div class="mod-image-card">
                      <span class="mod-image-slot-tag">Cover</span>
                      {post.cover_image_url ? (
                        <figure class="cover-figure" style="margin:0;">
                          <img
                            src={post.cover_image_url}
                            alt={post.cover_image_alt || `${post.title} cover preview`}
                            class="mod-image-thumb"
                            loading="lazy"
                            decoding="async"
                          />
                          <CoverCredit
                            credit={post.cover_image_credit}
                            authorName={post.cover_image_author_name}
                            authorUrl={post.cover_image_author_url}
                          />
                          {post.cover_image_alt && (
                            <span class="mod-image-alt">Alt: {post.cover_image_alt}</span>
                          )}
                        </figure>
                      ) : (
                        <p class="meta-row" style="margin:0.35rem 0 0;">
                          No cover image (uses fallback artwork)
                        </p>
                      )}
                    </div>

                    {inlineImages.map((img) => (
                      <div class="mod-image-card">
                        <div class="mod-image-card-top">
                          <span class="mod-image-slot-tag">In-article #{img.index + 1}</span>
                          <div style="display:flex; gap:0.35rem;">
                            <button
                              type="button"
                              class="mod-mini-btn"
                              data-open-unsplash-picker={post.id}
                              data-picker-target="inline"
                              data-picker-slot={String(img.index)}
                              data-default-query={defaultQuery}
                            >
                              Change
                            </button>
                            <button
                              type="button"
                              class="mod-mini-btn mod-mini-danger"
                              data-remove-post-image={post.id}
                              data-remove-target="inline"
                              data-remove-slot={String(img.index)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        <figure class="cover-figure" style="margin:0;">
                          <img
                            src={img.url}
                            alt={img.alt || 'In-article photo preview'}
                            class="mod-image-thumb"
                            loading="lazy"
                            decoding="async"
                          />
                          {img.authorName && img.authorUrl ? (
                            <figcaption class="cover-credit">
                              Photo by{' '}
                              <a href={buildUnsplashReferralUrl(img.authorUrl)} target="_blank" rel="noopener noreferrer">
                                {img.authorName}
                              </a>{' '}
                              on{' '}
                              <a href={UNSPLASH_HOME_URL} target="_blank" rel="noopener noreferrer">
                                Unsplash
                              </a>
                            </figcaption>
                          ) : img.caption ? (
                            <figcaption class="cover-credit">{img.caption}</figcaption>
                          ) : null}
                          {img.alt && <span class="mod-image-alt">Alt: {img.alt}</span>}
                        </figure>
                      </div>
                    ))}
                  </div>

                  {/* Inline Unsplash Picker (populated via server-side search API) */}
                  <div class="mod-picker-panel" data-unsplash-picker={post.id} hidden>
                    <div class="mod-picker-bar">
                      <span class="mod-picker-mode" data-picker-mode-label>
                        Choose cover photo
                      </span>
                      <button type="button" class="mod-mini-btn" data-close-unsplash-picker={post.id}>
                        Close
                      </button>
                    </div>
                    <div class="mod-picker-search">
                      <input
                        type="search"
                        class="input-field"
                        value={defaultQuery}
                        placeholder="Search Unsplash photos..."
                        data-picker-query={post.id}
                        aria-label={`Search Unsplash for ${post.title}`}
                      />
                      <button type="button" class="primary-btn" data-picker-search-btn={post.id}>
                        Search
                      </button>
                    </div>
                    <div class="meta-row" data-picker-status={post.id} />
                    <div class="mod-picker-results" data-picker-results={post.id} />
                  </div>
                </section>

                <details class="toc-mobile" style="display:block; margin-bottom:0.9rem;">
                  <summary>Preview full article</summary>
                  <div class="prose" style="margin-top:1rem;" dangerouslySetInnerHTML={{ __html: preview.html }} />
                </details>

                <div class="moderation-controls">
                  <input
                    type="text"
                    class="input-field"
                    placeholder="Optional note or feedback for the writer..."
                    maxlength={400}
                    value={post.moderation_note}
                    data-moderation-note={post.id}
                    aria-label={`Review note for ${post.title}`}
                  />
                  <div style="display:flex; flex-wrap:wrap; gap:0.55rem;">
                    {post.status !== 'published' && (
                      <button
                        type="button"
                        class="primary-btn"
                        data-moderate-action="approve"
                        data-post-id={post.id}
                      >
                        Approve &amp; Publish
                      </button>
                    )}
                    {post.status !== 'rejected' && (
                      <button
                        type="button"
                        class="icon-btn btn-danger"
                        data-moderate-action="reject"
                        data-post-id={post.id}
                      >
                        Reject
                      </button>
                    )}
                    <a href={`/studio/posts/${post.id}`} class="icon-btn">
                      Edit
                    </a>
                    {post.status === 'published' && (
                      <a href={`/articles/${post.slug}`} class="icon-btn">
                        View live
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div class="empty-state">
          <h2 style="margin:0 0 0.35rem; font-size:1.25rem;">All caught up</h2>
          <p class="page-subtitle" style="margin:0 auto;">
            There are no {filter} posts in the queue right now.
          </p>
        </div>
      )}

      {/* Secondary Admin Settings tucked cleanly below the queue */}
      <div class="admin-settings-group">
        <details class="admin-drawer" open={feedAdded || Boolean(feedError)}>
          <summary>Approved RSS Feeds ({approvedFeeds.length})</summary>
          <div class="admin-drawer-body">
            {feedAdded && (
              <div class="alert-box alert-success" role="status">
                Feed added.
              </div>
            )}
            {feedError && (
              <div class="alert-box alert-error" role="alert">
                {feedError}
              </div>
            )}

            <form method="post" action="/api/admin/feeds" class="search-form" style="margin-bottom:1rem;">
              <input type="hidden" name="_csrf" value={c.get('csrfToken') ?? ''} />
              <input type="text" name="name" placeholder="Feed name (e.g. MDN Blog)" required maxlength={80} class="input-field" />
              <input type="url" name="feedUrl" placeholder="https://example.com/rss.xml" required maxlength={300} class="input-field" />
              <select name="categoryId" class="select-field" aria-label="Topic">
                {categories.map((cat) => (
                  <option value={cat.id}>{cat.name}</option>
                ))}
              </select>
              <button type="submit" class="primary-btn">
                Add Feed
              </button>
            </form>

            <div class="studio-list">
              {approvedFeeds.map((feed) => (
                <div class="studio-row">
                  <div>
                    <div class="meta-row" style="margin-bottom:0.2rem;">
                      <span class={feed.enabled === 1 ? 'status-pill status-published' : 'status-pill'}>
                        {feed.enabled === 1 ? 'Enabled' : 'Paused'}
                      </span>
                      <strong>{feed.name}</strong>
                    </div>
                    <span class="meta-row font-mono" style="font-size:0.78rem;">
                      {feed.feed_url}
                    </span>
                  </div>
                  <div class="studio-row-actions">
                    <button type="button" class="icon-btn" data-toggle-feed={feed.id}>
                      {feed.enabled === 1 ? 'Pause' : 'Enable'}
                    </button>
                    <button type="button" class="icon-btn btn-danger" data-delete-feed={feed.id}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>

        <details class="admin-drawer">
          <summary>Ad Slots ({adSlots.length})</summary>
          <div class="admin-drawer-body">
            <p class="meta-row" style="margin-bottom:1rem;">
              Paste Adsterra banner or native codes below. Empty slots show nothing.
            </p>
            <div class="studio-list">
              {adSlots.map((slot) => {
                const hasCode = slot.code.trim().length > 0;
                return (
                  <form class="panel-card stack-form" data-ad-slot-form={slot.slot_key}>
                    <div class="author-box-header">
                      <div>
                        <div class="meta-row" style="margin-bottom:0.25rem;">
                          <span class={hasCode && slot.enabled === 1 ? 'status-pill status-published' : 'status-pill'}>
                            {hasCode && slot.enabled === 1 ? 'Active' : hasCode ? 'Paused' : 'Empty'}
                          </span>
                          <span class="category-badge">{slot.ad_type}</span>
                          <span class="font-mono" style="font-size:0.74rem;">
                            {slot.slot_key}
                          </span>
                        </div>
                        <strong style="font-family:'Inter',sans-serif; font-weight:700; font-size:1rem; letter-spacing:-0.02em;">
                          {slot.label}
                        </strong>
                      </div>

                      <label class="meta-row" style="cursor:pointer;">
                        <input type="checkbox" name="enabled" checked={slot.enabled === 1} />
                        <span>Enabled</span>
                      </label>
                    </div>

                    <label class="field-group">
                      <span class="field-label">Ad code (leave blank to hide)</span>
                      <textarea
                        name="code"
                        rows={3}
                        maxlength={4000}
                        placeholder="Paste Adsterra HTTPS snippet..."
                        class="textarea-field font-mono"
                        style="font-size:0.82rem;"
                      >
                        {slot.code}
                      </textarea>
                    </label>

                    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0.65rem;">
                      <span class="meta-row" data-ad-slot-feedback />
                      <div style="display:flex; gap:0.5rem;">
                        <button type="button" class="icon-btn" data-clear-ad-slot={slot.slot_key}>
                          Clear
                        </button>
                        <button type="submit" class="primary-btn">
                          Save Slot
                        </button>
                      </div>
                    </div>
                  </form>
                );
              })}
            </div>
          </div>
        </details>

        <details class="admin-drawer">
          <summary>Recent Scheduled Runs ({cronRuns.length})</summary>
          <div class="admin-drawer-body">
            {cronRuns.length > 0 ? (
              <div class="studio-list">
                {cronRuns.map((run) => {
                  let parsed: { createdPosts?: unknown[]; skippedDuplicates?: number; errors?: string[] } = {};
                  try {
                    parsed = JSON.parse(run.details) as typeof parsed;
                  } catch {
                    parsed = {};
                  }
                  return (
                    <div class="studio-row">
                      <div>
                        <div class="meta-row">
                          <span class={run.status === 'ok' ? 'status-pill status-published' : 'status-pill status-rejected'}>
                            {run.status}
                          </span>
                          <strong>{run.job_name}</strong>
                          <span>{formatDate(run.ran_at)}</span>
                        </div>
                        <p class="meta-row" style="margin:0.35rem 0 0;">
                          Created: {parsed.createdPosts?.length ?? 0} draft(s) · Skipped duplicates:{' '}
                          {parsed.skippedDuplicates ?? 0}
                          {parsed.errors && parsed.errors.length > 0 ? ` · Notes: ${parsed.errors.join('; ')}` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p class="meta-row" style="margin:0;">
                No scheduled runs recorded yet.
              </p>
            )}
          </div>
        </details>
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

async function handleModerationDecision(c: AppContext, decision: 'approve' | 'reject') {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `admin:${admin.id}`);
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const body = (await c.req.json().catch(() => ({}))) as { note?: string };
  const note = sanitizePlainText(body.note ?? '', 400);

  const repo = new PluminaRepository(c.env.DB);
  const updated = await repo.moderatePost({
    postId,
    adminId: admin.id,
    decision,
    note,
  });

  if (!updated) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  console.log(
    JSON.stringify({
      level: 'info',
      service: SITE.name,
      message: decision === 'approve' ? 'post_approved' : 'post_rejected',
      postId: updated.id,
      adminId: admin.id,
      status: updated.status,
    })
  );

  return c.json({
    ok: true,
    post: {
      id: updated.id,
      slug: updated.slug,
      status: updated.status,
      moderationNote: updated.moderation_note,
      publishedAt: updated.published_at,
    },
  });
}

export async function approvePostApiHandler(c: AppContext) {
  return handleModerationDecision(c, 'approve');
}

export async function rejectPostApiHandler(c: AppContext) {
  return handleModerationDecision(c, 'reject');
}

export async function runDailyCuratorApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `curator:${admin.id}`, {
    limit: 6,
    windowSeconds: 600,
  });
  if (limited) return limited;

  const summary = await runDailyCurator(c.env, { trigger: 'manual_admin' });
  return c.json(summary, summary.ok ? 200 : 503);
}

export async function addApprovedFeedApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  const contentType = c.req.header('content-type') ?? '';
  let name = '';
  let feedUrl = '';
  let categoryId = '';
  let csrf: string | undefined;

  if (contentType.includes('application/json')) {
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      feedUrl?: string;
      categoryId?: string;
      _csrf?: string;
    };
    name = body.name ?? '';
    feedUrl = body.feedUrl ?? '';
    categoryId = body.categoryId ?? '';
    csrf = body._csrf;
  } else {
    const form = await c.req.parseBody();
    name = typeof form.name === 'string' ? form.name : '';
    feedUrl = typeof form.feedUrl === 'string' ? form.feedUrl : '';
    categoryId = typeof form.categoryId === 'string' ? form.categoryId : '';
    csrf = typeof form._csrf === 'string' ? form._csrf : undefined;
  }

  if (!(await verifyCsrf(c, csrf))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `admin:${admin.id}`);
  if (limited) return limited;

  const repo = new PluminaRepository(c.env.DB);
  try {
    const feed = await repo.addApprovedFeed({ name, feedUrl, categoryId });
    if (contentType.includes('application/json')) {
      return c.json({ ok: true, feed }, 201);
    }
    return c.redirect('/admin/moderation?feed=added');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not add feed.';
    if (contentType.includes('application/json')) {
      return c.json({ error: 'invalid_feed', message: msg }, 400);
    }
    return c.redirect(`/admin/moderation?feed_error=${encodeURIComponent(msg)}`);
  }
}

export async function toggleApprovedFeedApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;
  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf' }, 403);
  }
  const feedId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const res = await repo.toggleApprovedFeed(feedId);
  if (!res) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true, ...res });
}

export async function deleteApprovedFeedApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;
  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf' }, 403);
  }
  const feedId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  await repo.deleteApprovedFeed(feedId);
  return c.json({ ok: true, deletedId: feedId });
}

export async function updateAdSlotApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `admin:${admin.id}`);
  if (limited) return limited;

  const slotKey = c.req.param('slotKey') ?? '';
  if (!isValidAdSlotKey(slotKey)) {
    return c.json({ error: 'invalid_slot', message: 'Unknown ad slot key.' }, 404);
  }

  const payload = (await c.req.json().catch(() => null)) as { code?: string; enabled?: boolean } | null;
  if (!payload) {
    return c.json({ error: 'invalid_json', message: 'Invalid request body.' }, 400);
  }

  const validated = validateAdsterraSnippet(payload.code ?? '');
  if (!validated.ok) {
    return c.json({ error: 'invalid_snippet', message: validated.error }, 400);
  }

  const repo = new PluminaRepository(c.env.DB);
  const updated = await repo.updateAdSlot(slotKey, {
    code: validated.code,
    enabled: payload.enabled !== false,
  });

  if (!updated) {
    return c.json({ error: 'not_found', message: 'Ad slot not found.' }, 404);
  }

  return c.json({ ok: true, slot: updated });
}

// ---------- Admin Unsplash Image Search, Fetch, Select & Remove APIs ----------

export async function searchPostUnsplashApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `unsplash_search:${admin.id}`, {
    limit: 30,
    windowSeconds: 300,
  });
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  const body = (await c.req.json().catch(() => ({}))) as { query?: string };
  const query =
    sanitizePlainText(body.query ?? '', 120) ||
    buildUnsplashSearchQuery({
      title: post.title,
      categoryName: post.category.name,
      tags: post.tags.map((t) => t.name),
    });

  // Search ONLY — never triggers download_location during preview browsing
  const result = await searchUnsplashPhotos({
    accessKey: c.env.UNSPLASH_ACCESS_KEY,
    query,
    perPage: 8,
    orientation: 'landscape',
    fallbackAlt: post.title,
  });

  if (!result.ok) {
    return c.json(
      {
        ok: false,
        rateLimited: result.rateLimited,
        message: result.error || 'Could not search Unsplash right now.',
        photos: [],
      },
      result.rateLimited ? 429 : 503
    );
  }

  return c.json({
    ok: true,
    query,
    remaining: result.remaining,
    photos: result.photos,
  });
}

export async function fetchPostImageApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `unsplash_fetch:${admin.id}`, {
    limit: 20,
    windowSeconds: 300,
  });
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  const body = (await c.req.json().catch(() => ({}))) as { includeInline?: boolean };
  const existingInline = extractInlineImages(post.content_md);
  const wantInline =
    body.includeInline !== undefined
      ? Boolean(body.includeInline)
      : existingInline.length === 0 && shouldIncludeInlineImages(post.content_md);

  const picked = await selectUnsplashImagesForPost({
    accessKey: c.env.UNSPLASH_ACCESS_KEY,
    title: post.title,
    categoryName: post.category.name,
    tags: post.tags.map((t) => t.name),
    contentMd: post.content_md,
    includeInline: wantInline,
  });

  if (picked.rateLimited) {
    return c.json(
      {
        ok: false,
        rateLimited: true,
        message:
          picked.error ||
          'Unsplash API hourly limit reached. You can still approve and publish without an image.',
      },
      429
    );
  }

  if (!picked.cover) {
    return c.json(
      {
        ok: false,
        rateLimited: false,
        message: picked.error || 'No matching Unsplash photos found for this article.',
      },
      c.env.UNSPLASH_ACCESS_KEY ? 404 : 503
    );
  }

  let nextContentMd = post.content_md;
  if (picked.inlinePhotos.length > 0 && existingInline.length === 0) {
    nextContentMd = insertInlineImagesIntoMarkdown(post.content_md, picked.inlinePhotos);
  }

  const updated = await repo.updatePostImages(post.id, {
    cover: {
      url: picked.cover.url,
      credit: picked.cover.creditText,
      alt: picked.cover.alt,
      authorName: picked.cover.authorName,
      authorUrl: picked.cover.authorUrl,
      unsplashId: picked.cover.id,
      downloadLocation: picked.cover.downloadLocation,
    },
    contentMd: nextContentMd !== post.content_md ? nextContentMd : undefined,
  });

  return c.json({
    ok: true,
    cover: picked.cover,
    inlineAdded: picked.inlinePhotos.length,
    postId: updated?.id ?? post.id,
  });
}

export async function selectPostImageApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `unsplash_select:${admin.id}`, {
    limit: 30,
    windowSeconds: 300,
  });
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  const body = (await c.req.json().catch(() => null)) as {
    target?: 'cover' | 'inline';
    slotIndex?: number;
    photo?: Partial<UnsplashPhoto>;
  } | null;

  if (!body || !body.photo || !isAllowedUnsplashImageUrl(body.photo.url)) {
    return c.json({ error: 'invalid_photo', message: 'Please select a valid Unsplash image URL.' }, 400);
  }

  const photoId = sanitizePlainText(body.photo.id ?? '', 40);
  const authorName = sanitizePlainText(body.photo.authorName ?? 'Unsplash contributor', 80);
  const authorUrl = buildUnsplashReferralUrl(body.photo.authorUrl);
  const alt = sanitizePlainText(body.photo.alt ?? post.title, 180) || post.title;
  const downloadLocation =
    body.photo.downloadLocation && isAllowedUnsplashDownloadLocation(body.photo.downloadLocation)
      ? body.photo.downloadLocation
      : '';

  const normalized: UnsplashPhoto = {
    id: photoId || 'unsplash',
    url: body.photo.url!,
    thumbUrl: isAllowedUnsplashImageUrl(body.photo.thumbUrl) ? body.photo.thumbUrl! : body.photo.url!,
    alt,
    authorName,
    authorUrl,
    creditText: formatUnsplashCreditText(authorName),
    downloadLocation,
  };

  // Trigger Unsplash download tracking strictly on explicit selection
  if (downloadLocation) {
    await triggerUnsplashDownload(c.env.UNSPLASH_ACCESS_KEY, downloadLocation);
  }

  const target = body.target === 'inline' ? 'inline' : 'cover';
  if (target === 'cover') {
    await repo.updatePostImages(post.id, {
      cover: {
        url: normalized.url,
        credit: normalized.creditText,
        alt: normalized.alt,
        authorName: normalized.authorName,
        authorUrl: normalized.authorUrl,
        unsplashId: normalized.id,
        downloadLocation: normalized.downloadLocation,
      },
    });
  } else {
    const existing = extractInlineImages(post.content_md);
    const slotIndex =
      typeof body.slotIndex === 'number' && Number.isInteger(body.slotIndex) && body.slotIndex >= 0
        ? body.slotIndex
        : existing.length;
    const nextMd =
      slotIndex < existing.length
        ? replaceInlineImageInMarkdown(post.content_md, slotIndex, normalized)
        : appendInlineImageToMarkdown(post.content_md, normalized);
    await repo.updatePostImages(post.id, { contentMd: nextMd });
  }

  return c.json({ ok: true, target, photo: normalized });
}

export async function removePostImageApiHandler(c: AppContext) {
  const admin = requireAdminApi(c);
  if (admin instanceof Response) return admin;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'moderation', `unsplash_remove:${admin.id}`, {
    limit: 30,
    windowSeconds: 300,
  });
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    target?: 'cover' | 'inline';
    slotIndex?: number;
  };
  const target = body.target === 'inline' ? 'inline' : 'cover';

  if (target === 'cover') {
    await repo.updatePostImages(post.id, {
      cover: {
        url: null,
        credit: '',
        alt: '',
        authorName: '',
        authorUrl: '',
        unsplashId: '',
        downloadLocation: '',
      },
    });
  } else {
    const slotIndex =
      typeof body.slotIndex === 'number' && Number.isInteger(body.slotIndex) && body.slotIndex >= 0
        ? body.slotIndex
        : 0;
    const nextMd = removeInlineImageFromMarkdown(post.content_md, slotIndex);
    await repo.updatePostImages(post.id, { contentMd: nextMd });
  }

  return c.json({ ok: true, target });
}
