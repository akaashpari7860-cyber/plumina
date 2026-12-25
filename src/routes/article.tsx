import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { AdSlot } from '../components/AdSlot';
import { Avatar } from '../components/Avatar';
import { CoverArt, CoverCredit } from '../components/CoverArt';
import { DesktopTableOfContents, MobileTableOfContents } from '../components/TableOfContents';
import { ShareBar } from '../components/ShareBar';
import { PostCard } from '../components/PostCard';
import { renderMarkdown } from '../lib/markdown';
import { estimateReadingTime, formatDate, formatReadingTime } from '../lib/reading-time';
import { buildArticleSeo } from '../lib/seo';
import type { AppContext } from '../types/app';

export async function articleHandler(c: AppContext) {
  const slug = c.req.param('slug') ?? '';
  if (!slug) return c.notFound();

  const user = c.get('user');
  const csrfToken = c.get('csrfToken');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [post, categories, pendingCount] = await Promise.all([
    repo.getPublishedPostBySlug(slug),
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  if (!post) {
    return c.notFound();
  }

  const [relatedPosts, engagement, comments, authorFollow, adSlots] = await Promise.all([
    repo.getRelatedPosts(post, 3),
    repo.getPostEngagement(post.id, user?.id),
    repo.listCommentsForPost(post.id),
    repo.getAuthorFollowState(post.author.id, user?.id),
    repo.getAdSlotMap(),
  ]);

  const { html, toc } = renderMarkdown(post.content_md);
  const computedReading = estimateReadingTime(post.content_md);
  const readingMinutes = Math.max(post.reading_time_minutes, computedReading.minutes);
  const canonicalUrl = `${siteUrl}/articles/${post.slug}`;
  const seo = buildArticleSeo(siteUrl, {
    ...post,
    reading_time_minutes: readingMinutes,
    word_count: computedReading.wordCount || post.word_count,
  });
  const canFollowAuthor = !user || user.id !== post.author.id;

  const page = (
    <Layout
      seo={seo}
      currentPath={`/articles/${post.slug}`}
      categories={categories}
      showReadingProgress
      user={user}
      csrfToken={csrfToken}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <a href={`/categories/${post.category.slug}`}>{post.category.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{post.title}</span>
      </nav>

      <header class="article-header">
        <div class="meta-row article-meta-row">
          <a href={`/categories/${post.category.slug}`} class="category-badge">
            {post.category.name}
          </a>
          {post.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
          <time datetime={post.published_at}>{formatDate(post.published_at)}</time>
          <span class="meta-pill">{formatReadingTime(readingMinutes)}</span>
          {post.updated_at && post.updated_at !== post.published_at && (
            <span class="meta-pill">Updated {formatDate(post.updated_at)}</span>
          )}
        </div>

        <h1 class="article-title">{post.title}</h1>
        <p class="article-excerpt">{post.excerpt}</p>

        <div class="meta-row" style="gap: 1rem;">
          <a href={`/authors/${post.author.slug}`} class="author-chip">
            <Avatar
              name={post.author.name}
              color={post.author.avatar_color}
              url={post.author.avatar_url}
            />
            <span>
              {post.author.name}
              <span style="display:block; font-size:0.78rem; font-weight:400; color:var(--text-muted);">
                {post.author.title}
              </span>
            </span>
          </a>
        </div>
      </header>

      <figure class="article-cover cover-figure">
        <div class="article-cover-frame">
          <CoverArt
            theme={post.cover_theme}
            label={post.category.name}
            seed={post.slug}
            imageUrl={post.cover_image_url}
            imageAlt={post.cover_image_alt}
            title={post.title}
          />
        </div>
        {post.cover_image_url && (
          <CoverCredit
            credit={post.cover_image_credit}
            authorName={post.cover_image_author_name}
            authorUrl={post.cover_image_author_url}
          />
        )}
      </figure>

      {user?.role === 'admin' && (
        <div class="admin-article-bar" data-admin-article-images={post.id}>
          <span class="meta-row" data-article-image-status>
            Admin: {post.cover_image_url ? 'Unsplash/cover image active' : 'No cover image yet'}
          </span>
          <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
            <button type="button" class="icon-btn" data-fetch-post-image={post.id}>
              Fetch image
            </button>
            <a href="/admin/moderation?status=published" class="icon-btn">
              Manage images
            </a>
          </div>
        </div>
      )}

      {post.ai_assisted === 1 && (
        <aside class="alert-box alert-info" aria-label="AI-assisted editorial disclosure" style="margin-bottom:1.5rem;">
          <strong>AI-assisted:</strong> This original {SITE.name} article was drafted with Gemini assistance and reviewed by an editor before publication.
          {post.source_url && (
            <>
              {' '}
              Primary source:{' '}
              <a href={post.source_url} target="_blank" rel="noopener noreferrer" class="section-link">
                {post.source_name || post.source_url} ↗
              </a>
            </>
          )}
        </aside>
      )}

      <AdSlot slotKey="article_top_banner" slots={adSlots} />

      <div class="article-shell">
        <div class="article-main">
          <MobileTableOfContents items={toc} />

          <article
            class="prose"
            data-article-body
            dangerouslySetInnerHTML={{ __html: html }}
          />

          {post.tags.length > 0 && (
            <div style="margin-top: 2rem;" aria-label="Article tags">
              <div class="tag-list">
                {post.tags.map((tag) => (
                  <a href={`/tags/${tag.slug}`} class="tag-chip">
                    #{tag.name}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Engagement Bar: Likes, Bookmarks, Comments jump */}
          <section class="engagement-bar" aria-label="Reader actions">
            <button
              type="button"
              class={engagement.liked ? 'share-btn is-engaged' : 'share-btn'}
              data-like-btn={post.id}
              data-signed-in={user ? 'true' : 'false'}
              aria-pressed={engagement.liked ? 'true' : 'false'}
            >
              <span aria-hidden="true">{engagement.liked ? '♥' : '♡'}</span>
              <span>Like</span>
              <span class="pill-count" data-like-count>
                {engagement.likeCount}
              </span>
            </button>

            <button
              type="button"
              class={engagement.bookmarked ? 'share-btn is-engaged' : 'share-btn'}
              data-bookmark-btn={post.id}
              data-signed-in={user ? 'true' : 'false'}
              aria-pressed={engagement.bookmarked ? 'true' : 'false'}
            >
              <span aria-hidden="true">{engagement.bookmarked ? '★' : '☆'}</span>
              <span data-bookmark-label>{engagement.bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
              <span class="pill-count" data-bookmark-count>
                {engagement.bookmarkCount}
              </span>
            </button>

            <a href="#comments" class="share-btn">
              <span>Comments</span>
              <span class="pill-count" data-comment-count>
                {engagement.commentCount}
              </span>
            </a>
          </section>

          <ShareBar url={canonicalUrl} title={post.title} />

          <section class="author-box" aria-label="About the author">
            <div class="author-box-header">
              <div class="author-box-top">
                <Avatar
                  name={post.author.name}
                  color={post.author.avatar_color}
                  url={post.author.avatar_url}
                  size="lg"
                />
                <div>
                  <h2 style="margin: 0; font-size: 1.2rem;">
                    <a href={`/authors/${post.author.slug}`}>{post.author.name}</a>
                  </h2>
                  <div class="author-role">{post.author.title}</div>
                  <div class="meta-row" style="margin-top:0.2rem;">
                    <span data-follower-count={post.author.id}>{authorFollow.followerCount} followers</span>
                  </div>
                </div>
              </div>

              {canFollowAuthor && (
                <button
                  type="button"
                  class={authorFollow.following ? 'icon-btn is-engaged' : 'primary-btn'}
                  data-follow-btn={post.author.id}
                  data-signed-in={user ? 'true' : 'false'}
                  aria-pressed={authorFollow.following ? 'true' : 'false'}
                >
                  {authorFollow.following ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
            <p style="margin: 0; color: var(--text-secondary);">{post.author.bio}</p>
            <div>
              <a href={`/authors/${post.author.slug}`} class="section-link">
                View all essays by {post.author.name} →
              </a>
            </div>
          </section>

          {/* Comments Section */}
          <section id="comments" class="comments-section" aria-labelledby="comments-heading">
            <div class="section-heading-row">
              <h2 id="comments-heading" class="section-heading">
                Discussion ({comments.length})
              </h2>
            </div>

            {user ? (
              <form
                method="post"
                action={`/api/posts/${post.id}/comments`}
                class="panel-card comment-form"
                data-comment-form={post.id}
              >
                <input type="hidden" name="_csrf" value={csrfToken ?? ''} />
                <label class="field-group">
                  <span class="field-label">
                    Add a comment as <strong>{user.name}</strong> (basic Markdown supported, HTML escaped)
                  </span>
                  <textarea
                    name="body"
                    rows={3}
                    required
                    minlength={2}
                    maxlength={2000}
                    placeholder="Share a thoughtful takeaway, question, or counterexample..."
                    class="textarea-field"
                  />
                </label>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem;">
                  <span class="meta-row" data-comment-feedback />
                  <button type="submit" class="primary-btn">
                    Post Comment
                  </button>
                </div>
              </form>
            ) : (
              <div class="panel-card" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:1rem; margin-bottom:1.25rem;">
                <p style="margin:0; color:var(--text-secondary);">
                  Sign in with Google to join the discussion, like, bookmark, or follow authors.
                </p>
                <a href={`/login?next=${encodeURIComponent(`/articles/${post.slug}#comments`)}`} class="primary-btn">
                  Sign in with Google
                </a>
              </div>
            )}

            <div class="comment-list" data-comment-list>
              {comments.length > 0 ? (
                comments.map((comment) => {
                  const canDelete = Boolean(user && (user.id === comment.author.id || user.role === 'admin'));
                  return (
                    <article class="comment-card" data-comment-id={comment.id}>
                      <div class="comment-header">
                        <a href={`/authors/${comment.author.slug}`} class="author-chip">
                          <Avatar
                            name={comment.author.name}
                            color={comment.author.avatar_color}
                            url={comment.author.avatar_url}
                            size="sm"
                          />
                          <span>{comment.author.name}</span>
                          {comment.author.role === 'admin' && <span class="status-pill status-published">Admin</span>}
                        </a>
                        <div class="meta-row">
                          <time datetime={comment.created_at}>{formatDate(comment.created_at)}</time>
                          {canDelete && (
                            <button
                              type="button"
                              class="link-danger-btn"
                              data-delete-comment={comment.id}
                              aria-label="Delete comment"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                      <div class="comment-body" dangerouslySetInnerHTML={{ __html: comment.body_html }} />
                    </article>
                  );
                })
              ) : (
                <p class="meta-row" data-comments-empty>
                  No comments yet. Be the first to share a perspective.
                </p>
              )}
            </div>
          </section>
        </div>

        <DesktopTableOfContents items={toc} />
      </div>

      <AdSlot slotKey="article_bottom_native" slots={adSlots} />

      {relatedPosts.length > 0 && (
        <section style="margin-top: 3.25rem;" aria-labelledby="related-heading">
          <div class="section-heading-row">
            <h2 id="related-heading" class="section-heading">
              Related Posts
            </h2>
            <a href={`/categories/${post.category.slug}`} class="section-link">
              More in {post.category.name} →
            </a>
          </div>
          <div class="post-grid">
            {relatedPosts.map((related) => (
              <PostCard post={related} />
            ))}
          </div>
        </section>
      )}
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
