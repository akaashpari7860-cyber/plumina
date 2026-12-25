import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import type { PostDetail } from '../db/types';
import { Layout } from '../components/Layout';
import { requireAuthApi, verifyCsrf } from '../lib/auth';
import { renderMarkdown } from '../lib/markdown';
import { enforceRateLimit } from '../lib/rate-limit';
import { estimateReadingTime, formatDate, formatReadingTime } from '../lib/reading-time';
import { sanitizeMultilineText, sanitizeTagsInput } from '../lib/sanitize';
import type { AppContext } from '../types/app';

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  pending: 'Pending Review',
  published: 'Published',
  rejected: 'Needs Revision',
  scheduled: 'Scheduled',
  archived: 'Archived',
};

export async function studioDashboardHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.redirect('/login?next=/studio');
  }

  const repo = new PluminaRepository(c.env.DB);
  const [categories, posts, pendingCount, followState] = await Promise.all([
    repo.listCategories(),
    repo.listPostsByAuthorAllStatuses(user.id),
    user.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
    repo.getAuthorFollowState(user.id, user.id),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const flash = c.req.query('msg') ?? '';
  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const userPendingCount = posts.filter((p) => p.status === 'pending').length;
  const totalLikes = posts.reduce((sum, p) => sum + (p.like_count ?? 0), 0);

  const seo = {
    title: `Writing Studio | ${SITE.name}`,
    description: `Draft, preview, and submit articles for editorial review on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/studio`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/studio"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro" style="display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:1rem;">
        <div>
          <div class="eyebrow">
            <span class="eyebrow-dot" aria-hidden="true" />
            <span>{SITE.name} Writing Studio</span>
          </div>
          <h1 class="page-title" style="margin-bottom:0.35rem;">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p class="page-subtitle">
            {user.role === 'admin'
              ? 'You are signed in as the Plumina Admin. You can publish directly and approve or reject community submissions.'
              : 'Draft with live preview and autosave. Submitted posts enter moderation as pending until the Plumina admin approves them.'}
          </p>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:0.65rem;">
          <a href="/studio/posts/new" class="primary-btn">
            + New Article
          </a>
          {user.role === 'admin' && (
            <a href="/admin/moderation" class="icon-btn" style="padding-inline:1rem;">
              Moderation Queue ({pendingCount})
            </a>
          )}
        </div>
      </section>

      {flash === 'submitted' && (
        <div class="alert-box alert-success" role="status" style="margin-bottom:1.25rem;">
          Your article has been submitted and is now <strong>pending</strong> admin review.
        </div>
      )}
      {flash === 'published' && (
        <div class="alert-box alert-success" role="status" style="margin-bottom:1.25rem;">
          Article published live on {SITE.name}.
        </div>
      )}
      {flash === 'deleted' && (
        <div class="alert-box alert-info" role="status" style="margin-bottom:1.25rem;">
          Article deleted.
        </div>
      )}

      <section class="stat-grid" aria-label="Author stats">
        <div class="stat-card">
          <span class="stat-label">Published</span>
          <strong class="stat-value">{publishedCount}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Pending Review</span>
          <strong class="stat-value">{userPendingCount}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Total Likes</span>
          <strong class="stat-value">{totalLikes}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Followers</span>
          <strong class="stat-value">{followState.followerCount}</strong>
        </div>
      </section>

      <section aria-labelledby="your-posts-heading">
        <div class="section-heading-row">
          <h2 id="your-posts-heading" class="section-heading">
            Your Articles ({posts.length})
          </h2>
          <a href="/profile/settings" class="section-link">
            Edit profile →
          </a>
        </div>

        {posts.length > 0 ? (
          <div class="studio-list">
            {posts.map((post) => (
              <article class="studio-row">
                <div class="studio-row-main">
                  <div class="meta-row" style="margin-bottom:0.35rem;">
                    <span class={`status-pill status-${post.status}`}>
                      {STATUS_LABELS[post.status] ?? post.status}
                    </span>
                    <span>{post.category.name}</span>
                    <span>•</span>
                    <span>{formatReadingTime(post.reading_time_minutes)}</span>
                    <span>•</span>
                    <span>Updated {formatDate(post.updated_at)}</span>
                  </div>

                  <h3 style="margin:0 0 0.35rem; font-size:1.15rem;">
                    <a href={`/studio/posts/${post.id}`}>{post.title}</a>
                  </h3>
                  <p style="margin:0; color:var(--text-muted); font-size:0.9rem;">{post.excerpt}</p>

                  {post.status === 'rejected' && post.moderation_note && (
                    <div class="alert-box alert-error" style="margin-top:0.65rem; padding:0.6rem 0.85rem; font-size:0.86rem;">
                      <strong>Admin feedback:</strong> {post.moderation_note}
                    </div>
                  )}
                </div>

                <div class="studio-row-actions">
                  <a href={`/studio/posts/${post.id}`} class="icon-btn" style="padding-inline:0.9rem;">
                    Edit
                  </a>
                  {post.status === 'published' && (
                    <a href={`/articles/${post.slug}`} class="icon-btn" style="padding-inline:0.9rem;">
                      View
                    </a>
                  )}
                  <button
                    type="button"
                    class="icon-btn btn-danger"
                    data-delete-post={post.id}
                    aria-label={`Delete ${post.title}`}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div class="empty-state">
            <h3 style="margin:0 0 0.5rem;">Start your first Plumina essay</h3>
            <p class="page-subtitle" style="margin:0 auto 1.15rem;">
              Write in clean Markdown with real-time autosave and live sanitized preview.
            </p>
            <a href="/studio/posts/new" class="primary-btn">
              Open Markdown Editor
            </a>
          </div>
        )}
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

async function renderEditorPage(c: AppContext, existingPost: PostDetail | null) {
  const user = c.get('user');
  if (!user) {
    return c.redirect(`/login?next=${encodeURIComponent(c.req.path)}`);
  }

  const repo = new PluminaRepository(c.env.DB);
  const [categories, pendingCount] = await Promise.all([
    repo.listCategories(),
    user.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const initialMd = existingPost?.content_md ?? '## Introduction\n\nStart writing your Plumina essay here...\n';
  const rendered = renderMarkdown(initialMd);
  const stats = estimateReadingTime(initialMd);
  const tagsString = existingPost ? existingPost.tags.map((t) => t.name).join(', ') : '';

  const seo = {
    title: `${existingPost ? `Edit: ${existingPost.title}` : 'New Article'} — Studio | ${SITE.name}`,
    description: `Markdown editor with autosave and live preview on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}${c.req.path}`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/studio"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <div class="editor-topbar">
        <div>
          <nav class="breadcrumbs" style="margin-bottom:0.35rem;">
            <a href="/studio">Studio</a>
            <span aria-hidden="true">/</span>
            <span>{existingPost ? 'Edit Article' : 'New Article'}</span>
          </nav>
          <div class="meta-row">
            <span
              class={`status-pill status-${existingPost?.status ?? 'draft'}`}
              data-editor-status-pill
            >
              {STATUS_LABELS[existingPost?.status ?? 'draft'] ?? 'Draft'}
            </span>
            <span data-autosave-status>Autosave ready</span>
            <span>•</span>
            <span data-editor-stats>
              {stats.wordCount} words • {formatReadingTime(stats.minutes)}
            </span>
          </div>
        </div>

        <div class="editor-actions">
          <button type="button" class="icon-btn" data-save-action="draft">
            Save Draft
          </button>
          <button type="button" class="primary-btn" data-save-action="submit">
            {existingPost?.status === 'rejected' ? 'Resubmit for Review' : 'Submit for Review'}
          </button>
          {user.role === 'admin' && (
            <button type="button" class="icon-btn btn-admin-publish" data-save-action="publish">
              Publish Now
            </button>
          )}
        </div>
      </div>

      {existingPost?.status === 'rejected' && existingPost.moderation_note && (
        <div class="alert-box alert-error" style="margin-bottom:1.1rem;">
          <strong>Revision note from Admin:</strong> {existingPost.moderation_note}
        </div>
      )}

      <form
        id="plumina-editor-form"
        class="editor-form"
        data-post-id={existingPost?.id ?? ''}
        data-is-admin={user.role === 'admin' ? 'true' : 'false'}
      >
        <input type="hidden" name="postId" value={existingPost?.id ?? ''} />

        <div class="editor-meta-grid">
          <label class="field-group" style="grid-column: 1 / -1;">
            <span class="field-label">Article Title</span>
            <input
              type="text"
              name="title"
              value={existingPost?.title ?? ''}
              placeholder="Write a sharp, clear headline..."
              maxlength={160}
              required
              class="input-field input-title"
            />
          </label>

          <label class="field-group">
            <span class="field-label">URL Slug (optional)</span>
            <input
              type="text"
              name="slug"
              value={existingPost?.slug ?? ''}
              placeholder="auto-generated-from-title"
              maxlength={80}
              class="input-field font-mono"
            />
          </label>

          <label class="field-group">
            <span class="field-label">Category</span>
            <select name="categoryId" class="select-field">
              {categories.map((cat) => (
                <option value={cat.id} selected={existingPost ? cat.id === existingPost.category.id : false}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>

          <label class="field-group">
            <span class="field-label">Cover Artwork Theme</span>
            <select name="coverTheme" class="select-field">
              <option value="prism-cyan" selected={(existingPost?.cover_theme ?? 'prism-cyan') === 'prism-cyan'}>
                Prism Cyan
              </option>
              <option value="prism-violet" selected={existingPost?.cover_theme === 'prism-violet'}>
                Prism Violet
              </option>
              <option value="prism-amber" selected={existingPost?.cover_theme === 'prism-amber'}>
                Prism Amber
              </option>
              <option value="prism-emerald" selected={existingPost?.cover_theme === 'prism-emerald'}>
                Prism Emerald
              </option>
            </select>
          </label>

          <label class="field-group">
            <span class="field-label">Tags (comma-separated, up to 6)</span>
            <input
              type="text"
              name="tags"
              value={tagsString}
              placeholder="cloudflare-workers, typography, ai"
              maxlength={180}
              class="input-field"
            />
          </label>

          <label class="field-group">
            <span class="field-label">Cover Image URL (optional, rights-verified https://)</span>
            <input
              type="url"
              name="coverImageUrl"
              value={existingPost?.cover_image_url ?? ''}
              placeholder="https://... (leave blank for editorial fallback)"
              maxlength={300}
              class="input-field"
            />
          </label>

          <label class="field-group">
            <span class="field-label">Image Credit / Attribution</span>
            <input
              type="text"
              name="coverImageCredit"
              value={existingPost?.cover_image_credit ?? ''}
              placeholder="Photo by Name / License (shown beneath cover)"
              maxlength={160}
              class="input-field"
            />
          </label>

          <label class="field-group" style="grid-column: 1 / -1;">
            <span class="field-label">Excerpt / Summary (shown on cards, RSS &amp; SEO)</span>
            <input
              type="text"
              name="excerpt"
              value={existingPost?.excerpt ?? ''}
              placeholder="One or two crisp sentences summarizing your essay..."
              maxlength={320}
              class="input-field"
            />
          </label>
        </div>

        <div class="editor-mode-tabs" role="tablist" aria-label="Editor view mode">
          <button type="button" class="pill is-active" data-editor-tab="write" role="tab" aria-selected="true">
            Write Markdown
          </button>
          <button type="button" class="pill" data-editor-tab="preview" role="tab" aria-selected="false">
            Live Preview
          </button>
        </div>

        <div class="editor-workspace" data-active-pane="write">
          <div class="editor-pane editor-pane-write">
            <div class="md-toolbar" role="toolbar" aria-label="Markdown formatting">
              <button type="button" class="md-tool-btn" data-md-insert="h2" title="Heading 2">H2</button>
              <button type="button" class="md-tool-btn" data-md-insert="h3" title="Heading 3">H3</button>
              <button type="button" class="md-tool-btn" data-md-insert="bold" title="Bold"><strong>B</strong></button>
              <button type="button" class="md-tool-btn" data-md-insert="italic" title="Italic"><em>I</em></button>
              <button type="button" class="md-tool-btn" data-md-insert="code" title="Code block">{'</>'}</button>
              <button type="button" class="md-tool-btn" data-md-insert="quote" title="Blockquote">“</button>
              <button type="button" class="md-tool-btn" data-md-insert="list" title="Bullet list">• List</button>
              <button type="button" class="md-tool-btn" data-md-insert="link" title="Link">Link</button>
            </div>
            <textarea
              name="contentMd"
              id="editor-markdown-input"
              rows={22}
              class="editor-textarea font-mono"
              placeholder="Write in Markdown... Use ## and ### headings to auto-generate the Table of Contents."
            >
              {initialMd}
            </textarea>
          </div>

          <div class="editor-pane editor-pane-preview">
            <div class="preview-header">
              <span>Sanitized Live Preview</span>
              <span class="meta-row">Matches published rendering</span>
            </div>
            <div id="editor-preview-output" class="prose preview-canvas" dangerouslySetInnerHTML={{ __html: rendered.html }} />
          </div>
        </div>
      </form>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function studioNewPostHandler(c: AppContext) {
  return renderEditorPage(c, null);
}

export async function studioEditPostHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.redirect(`/login?next=${encodeURIComponent(c.req.path)}`);
  }

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post) {
    return c.notFound();
  }

  // Server-enforced ownership check: only author or admin may open editor
  if (post.author.id !== user.id && user.role !== 'admin') {
    return c.text('Forbidden — you do not have permission to edit this article.', 403);
  }

  return renderEditorPage(c, post);
}

interface PostPayload {
  postId?: string;
  title?: string;
  slug?: string;
  excerpt?: string;
  contentMd?: string;
  categoryId?: string;
  coverTheme?: string;
  coverImageUrl?: string;
  coverImageCredit?: string;
  tags?: string | string[];
  action?: 'draft' | 'submit' | 'publish';
}

export async function autosavePostApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'post_autosave', `user:${auth.id}`);
  if (limited) return limited;

  const payload = (await c.req.json().catch(() => null)) as PostPayload | null;
  if (!payload) {
    return c.json({ error: 'invalid_json', message: 'Invalid request body.' }, 400);
  }

  const repo = new PluminaRepository(c.env.DB);
  let requestedAction: 'draft' | 'submit' | 'publish' = 'draft';

  if (payload.postId) {
    const existing = await repo.getPostById(payload.postId);
    if (!existing) {
      return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
    }
    if (existing.author.id !== auth.id && auth.role !== 'admin') {
      return c.json({ error: 'forbidden', message: 'You cannot modify another author’s post.' }, 403);
    }
    // Preserve status appropriately during autosave:
    // - Admins editing a published post keep it published
    // - Authors editing a pending post keep it pending (never auto-publishing!)
    if (existing.status === 'published' && auth.role === 'admin') {
      requestedAction = 'publish';
    } else if (existing.status === 'pending') {
      requestedAction = 'submit';
    }
  } else {
    // Creating a new post also counts toward post_create rate limit
    const createLimited = await enforceRateLimit(c, 'post_create', `user:${auth.id}`);
    if (createLimited) return createLimited;
  }

  try {
    const { post, created } = await repo.savePost({
      postId: payload.postId || undefined,
      actor: auth,
      title: payload.title ?? '',
      slug: payload.slug,
      excerpt: payload.excerpt ?? '',
      contentMd: payload.contentMd ?? '',
      categoryId: payload.categoryId ?? '',
      coverTheme: payload.coverTheme ?? 'prism-cyan',
      coverImageUrl: payload.coverImageUrl,
      coverImageCredit: payload.coverImageCredit,
      tags: sanitizeTagsInput(payload.tags),
      requestedAction,
    });

    return c.json(
      {
        ok: true,
        created,
        post: {
          id: post.id,
          slug: post.slug,
          status: post.status,
          readingTimeMinutes: post.reading_time_minutes,
          wordCount: post.word_count,
          updatedAt: post.updated_at,
        },
      },
      created ? 201 : 200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Save failed';
    if (message === 'FORBIDDEN') return c.json({ error: 'forbidden' }, 403);
    if (message === 'POST_NOT_FOUND') return c.json({ error: 'not_found' }, 404);
    return c.json({ error: 'save_failed', message }, 400);
  }
}

export async function savePostApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const payload = (await c.req.json().catch(() => null)) as PostPayload | null;
  if (!payload) {
    return c.json({ error: 'invalid_json', message: 'Invalid request body.' }, 400);
  }

  const scope = payload.postId ? 'post_autosave' : 'post_create';
  const limited = await enforceRateLimit(c, scope, `user:${auth.id}`);
  if (limited) return limited;

  const action = payload.action === 'publish' || payload.action === 'submit' ? payload.action : 'draft';

  // Strict server-side permission check: only admin may publish directly
  if (action === 'publish' && auth.role !== 'admin') {
    return c.json(
      {
        error: 'forbidden',
        message: 'Only the Plumina admin can publish directly. Submit your article for review instead.',
      },
      403
    );
  }

  if (action !== 'draft') {
    const cleanTitle = (payload.title ?? '').trim();
    const cleanMd = (payload.contentMd ?? '').trim();
    if (cleanTitle.length < 4 || cleanMd.length < 30) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Please include a title (4+ chars) and article body (30+ chars) before submitting.',
        },
        400
      );
    }
  }

  const repo = new PluminaRepository(c.env.DB);
  try {
    const { post, created } = await repo.savePost({
      postId: payload.postId || undefined,
      actor: auth,
      title: payload.title ?? '',
      slug: payload.slug,
      excerpt: payload.excerpt ?? '',
      contentMd: payload.contentMd ?? '',
      categoryId: payload.categoryId ?? '',
      coverTheme: payload.coverTheme ?? 'prism-cyan',
      coverImageUrl: payload.coverImageUrl,
      coverImageCredit: payload.coverImageCredit,
      tags: sanitizeTagsInput(payload.tags),
      requestedAction: action,
    });

    return c.json(
      {
        ok: true,
        created,
        post: {
          id: post.id,
          slug: post.slug,
          status: post.status,
          readingTimeMinutes: post.reading_time_minutes,
          wordCount: post.word_count,
          updatedAt: post.updated_at,
        },
      },
      created ? 201 : 200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Save failed';
    if (message === 'FORBIDDEN') {
      return c.json({ error: 'forbidden', message: 'You cannot edit another author’s article.' }, 403);
    }
    if (message === 'POST_NOT_FOUND') {
      return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
    }
    return c.json({ error: 'save_failed', message }, 400);
  }
}

export async function deletePostApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'post_autosave', `user:${auth.id}`);
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const existing = await repo.getPostById(postId);
  if (!existing) {
    return c.json({ error: 'not_found', message: 'Post not found.' }, 404);
  }

  if (existing.author.id !== auth.id && auth.role !== 'admin') {
    return c.json({ error: 'forbidden', message: 'You can only delete your own posts.' }, 403);
  }

  await repo.deletePost(existing.id);
  return c.json({ ok: true, deletedId: existing.id });
}

export async function markdownPreviewApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'preview', `user:${auth.id}`);
  if (limited) return limited;

  const payload = (await c.req.json().catch(() => null)) as { markdown?: string } | null;
  const cleanMd = sanitizeMultilineText(payload?.markdown ?? '', 60000);
  const { html, toc } = renderMarkdown(cleanMd);
  const stats = estimateReadingTime(cleanMd);

  return c.json({
    ok: true,
    html,
    toc,
    wordCount: stats.wordCount,
    readingTimeMinutes: stats.minutes,
  });
}
