import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { Avatar } from '../components/Avatar';
import { isValidAdSlotKey, validateAdsterraSnippet } from '../lib/ads';
import { requireAdminApi, verifyCsrf } from '../lib/auth';
import { runDailyCurator } from '../lib/daily-curator';
import { renderMarkdown } from '../lib/markdown';
import { enforceRateLimit } from '../lib/rate-limit';
import { formatDate, formatReadingTime } from '../lib/reading-time';
import { sanitizePlainText } from '../lib/sanitize';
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
          <div class="eyebrow" style="justify-content:center;">
            <span class="eyebrow-dot" aria-hidden="true" />
            <span>403 Forbidden</span>
          </div>
          <h1 class="page-title">Admin access only</h1>
          <p class="page-subtitle" style="margin:0 auto 1.25rem;">
            Only the {SITE.name} administrator can approve or reject submitted articles.
          </p>
          <a href="/studio" class="primary-btn">
            Return to Writing Studio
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
    description: `Approve or reject submitted articles and manage daily AI-assisted curation on ${SITE.name}.`,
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
      <section class="hero-intro" style="display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:1rem;">
        <div>
          <div class="eyebrow">
            <span class="eyebrow-dot" aria-hidden="true" />
            <span>Admin Editorial Control</span>
          </div>
          <h1 class="page-title">Moderation Queue</h1>
          <p class="page-subtitle">
            Review submitted user posts and daily AI-assisted Gemini drafts before they publish live on {SITE.name}.
          </p>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:0.65rem; align-items:center;">
          <button type="button" class="primary-btn" data-run-curator>
            Run Daily Curator Now (2 Topics)
          </button>
          <span class="meta-row" data-curator-status>
            {geminiConfigured ? `Daily cron: 07:00 UTC (${c.env.GEMINI_MODEL || 'gemini-2.5-flash'})` : 'Set GEMINI_API_KEY secret'}
          </span>
        </div>
      </section>

      <nav class="pill-row" aria-label="Filter moderation queue">
        <a href="/admin/moderation?status=pending" class={filter === 'pending' ? 'pill is-active' : 'pill'}>
          <span>Pending Review</span>
          <span class="pill-count">{pendingCount}</span>
        </a>
        <a href="/admin/moderation?status=rejected" class={filter === 'rejected' ? 'pill is-active' : 'pill'}>
          Rejected
        </a>
        <a href="/admin/moderation?status=published" class={filter === 'published' ? 'pill is-active' : 'pill'}>
          Published
        </a>
      </nav>

      {posts.length > 0 ? (
        <div class="moderation-list">
          {posts.map((post) => {
            const preview = renderMarkdown(post.content_md);
            return (
              <article class="panel-card moderation-card" data-moderation-card={post.id}>
                <div class="meta-row" style="margin-bottom:0.5rem;">
                  <span class={`status-pill status-${post.status}`}>{post.status}</span>
                  {post.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
                  <span class="category-badge">{post.category.name}</span>
                  <span>{formatReadingTime(post.reading_time_minutes)}</span>
                  <span>•</span>
                  <span>Updated {formatDate(post.updated_at)}</span>
                </div>

                <h2 style="margin:0 0 0.5rem; font-size:1.35rem;">{post.title}</h2>
                <p style="margin:0 0 0.85rem; color:var(--text-secondary);">{post.excerpt}</p>

                {post.source_url && (
                  <div class="meta-row" style="margin-bottom:0.75rem;">
                    <span>Primary source ({post.source_name || 'Verified Link'}):</span>
                    <a href={post.source_url} target="_blank" rel="noopener noreferrer" class="section-link">
                      {post.source_url} ↗
                    </a>
                  </div>
                )}

                <div class="meta-row" style="margin-bottom:0.9rem;">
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

                <details class="toc-mobile" style="display:block; margin-bottom:1rem;">
                  <summary>Inspect sanitized full article preview</summary>
                  <div class="prose" style="margin-top:1rem;" dangerouslySetInnerHTML={{ __html: preview.html }} />
                </details>

                <div class="moderation-controls">
                  <input
                    type="text"
                    class="input-field"
                    placeholder="Optional approval note or required rejection feedback..."
                    maxlength={400}
                    value={post.moderation_note}
                    data-moderation-note={post.id}
                    aria-label={`Moderation note for ${post.title}`}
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
                    <a href={`/studio/posts/${post.id}`} class="icon-btn" style="padding-inline:0.9rem;">
                      Open in Editor
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div class="empty-state">
          <h2 style="margin:0 0 0.4rem;">Queue is clear</h2>
          <p class="page-subtitle" style="margin:0 auto;">
            There are no {filter} posts to review right now.
          </p>
        </div>
      )}

      {/* Approved RSS Feeds Manager */}
      <section style="margin-top:3rem;" aria-labelledby="feeds-heading">
        <div class="section-heading-row">
          <h2 id="feeds-heading" class="section-heading">
            Approved RSS Feeds ({approvedFeeds.length})
          </h2>
          <span class="meta-row">Used alongside Hacker News &amp; GitHub in daily 07:00 UTC cron</span>
        </div>

        {feedAdded && (
          <div class="alert-box alert-success" role="status">
            Approved RSS feed added.
          </div>
        )}
        {feedError && (
          <div class="alert-box alert-error" role="alert">
            {feedError}
          </div>
        )}

        <div class="panel-card" style="margin-bottom:1.15rem;">
          <form method="post" action="/api/admin/feeds" class="search-form">
            <input type="hidden" name="_csrf" value={c.get('csrfToken') ?? ''} />
            <input type="text" name="name" placeholder="Feed name (e.g. MDN Blog)" required maxlength={80} class="input-field" />
            <input type="url" name="feedUrl" placeholder="https://example.com/rss.xml" required maxlength={300} class="input-field" />
            <select name="categoryId" class="select-field" aria-label="Default category">
              {categories.map((cat) => (
                <option value={cat.id}>{cat.name}</option>
              ))}
            </select>
            <button type="submit" class="primary-btn">
              Add Feed
            </button>
          </form>
        </div>

        <div class="studio-list">
          {approvedFeeds.map((feed) => (
            <div class="studio-row">
              <div>
                <div class="meta-row" style="margin-bottom:0.25rem;">
                  <span class={feed.enabled === 1 ? 'status-pill status-published' : 'status-pill'}>
                    {feed.enabled === 1 ? 'Enabled' : 'Paused'}
                  </span>
                  <strong>{feed.name}</strong>
                </div>
                <span class="meta-row font-mono" style="font-size:0.8rem;">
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
      </section>

      {/* Reusable Adsterra Banner & Native Ad Slots */}
      <section style="margin-top:2.75rem;" aria-labelledby="ad-slots-heading">
        <div class="section-heading-row">
          <h2 id="ad-slots-heading" class="section-heading">
            Adsterra Ad Slots ({adSlots.length})
          </h2>
          <span class="meta-row">Leave empty to show nothing • Inline &amp; CLS-safe only</span>
        </div>

        <div class="studio-list">
          {adSlots.map((slot) => {
            const hasCode = slot.code.trim().length > 0;
            return (
              <form
                class="panel-card stack-form"
                data-ad-slot-form={slot.slot_key}
              >
                <div class="author-box-header">
                  <div>
                    <div class="meta-row" style="margin-bottom:0.25rem;">
                      <span class={hasCode && slot.enabled === 1 ? 'status-pill status-published' : 'status-pill'}>
                        {hasCode && slot.enabled === 1 ? 'Active' : hasCode ? 'Paused' : 'Empty (Hidden)'}
                      </span>
                      <span class="category-badge">{slot.ad_type}</span>
                      <span class="font-mono" style="font-size:0.74rem;">
                        {slot.slot_key}
                      </span>
                    </div>
                    <strong style="font-family:'Barlow Condensed',sans-serif; font-size:1.25rem;">{slot.label}</strong>
                  </div>

                  <label class="meta-row" style="cursor:pointer;">
                    <input type="checkbox" name="enabled" checked={slot.enabled === 1} />
                    <span>Enabled</span>
                  </label>
                </div>

                <label class="field-group">
                  <span class="field-label">
                    Adsterra {slot.ad_type === 'native' ? 'Native Banner' : 'Banner'} HTML/JS Snippet (https:// only; clear to hide slot)
                  </span>
                  <textarea
                    name="code"
                    rows={4}
                    maxlength={4000}
                    placeholder={
                      slot.ad_type === 'native'
                        ? '<script async="async" data-cfasync="false" src="https://...invoke.js"></script>\n<div id="container-..."></div>'
                        : '<script>atOptions = { ... };</script>\n<script src="https://...invoke.js"></script>'
                    }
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
      </section>

      {/* Recent Daily Cron Runs */}
      <section style="margin-top:2.75rem;" aria-labelledby="cron-runs-heading">
        <div class="section-heading-row">
          <h2 id="cron-runs-heading" class="section-heading">
            Recent Daily Cron Runs
          </h2>
        </div>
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
                      <span>•</span>
                      <span>{formatDate(run.ran_at)}</span>
                    </div>
                    <p class="meta-row" style="margin:0.35rem 0 0;">
                      Created: {parsed.createdPosts?.length ?? 0} pending draft(s) • Skipped duplicates:{' '}
                      {parsed.skippedDuplicates ?? 0}
                      {parsed.errors && parsed.errors.length > 0 ? ` • Errors: ${parsed.errors.join('; ')}` : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div class="empty-state">
            <p class="meta-row" style="justify-content:center;">
              No cron runs recorded yet. Click “Run Daily Curator Now” or wait for the 07:00 UTC schedule.
            </p>
          </div>
        )}
      </section>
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

  // Strictly rate-limit manual triggers to protect Gemini free tier quotas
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
