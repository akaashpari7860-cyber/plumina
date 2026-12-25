import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { AdSlot } from '../components/AdSlot';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { buildAuthorSeo } from '../lib/seo';
import type { AppContext } from '../types/app';

export async function authorsIndexHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const [authors, categories, pendingCount] = await Promise.all([
    repo.listAuthors(),
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const seo = {
    title: `Authors | ${SITE.name}`,
    description: `Meet the writers and editors behind ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/authors`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `Authors — ${SITE.name}`,
        url: `${siteUrl}/authors`,
      },
    ],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/authors"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Masthead</span>
        </div>
        <h1 class="page-title">Authors</h1>
        <p class="page-subtitle">
          The engineers, designers, and editorial strategists writing for {SITE.name}.
        </p>
      </section>

      <div class="info-grid">
        {authors.map((author) => (
          <a href={`/authors/${author.slug}`} class="info-card">
            <div class="author-box-top">
              <Avatar name={author.name} color={author.avatar_color} url={author.avatar_url} size="lg" />
              <div>
                <h2 style="margin:0; font-size:1.25rem;">{author.name}</h2>
                <div class="author-role">{author.title}</div>
              </div>
            </div>
            <p style="margin:0; color:var(--text-secondary);">{author.bio || `Contributor at ${SITE.name}.`}</p>
            <div class="meta-row" style="margin-top:auto;">
              <span>{author.post_count ?? 0} published essays</span>
              <span>•</span>
              <span>{author.follower_count ?? 0} followers</span>
            </div>
          </a>
        ))}
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function authorDetailHandler(c: AppContext) {
  const slug = c.req.param('slug') ?? '';
  if (!slug) return c.notFound();

  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [author, categories, pendingCount] = await Promise.all([
    repo.getAuthorBySlug(slug),
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  if (!author) {
    return c.notFound();
  }

  const [posts, followState, adSlots] = await Promise.all([
    repo.listPublishedPosts({ authorSlug: author.slug, limit: 30 }),
    repo.getAuthorFollowState(author.id, user?.id),
    repo.getAdSlotMap(),
  ]);

  const seo = buildAuthorSeo(siteUrl, author);
  const isSelf = Boolean(user && user.id === author.id);

  const page = (
    <Layout
      seo={seo}
      currentPath={`/authors/${author.slug}`}
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <a href="/authors">Authors</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{author.name}</span>
      </nav>

      <section class="author-box" style="margin-top:0; margin-bottom:2rem;">
        <div class="author-box-header">
          <div class="author-box-top">
            <Avatar name={author.name} color={author.avatar_color} url={author.avatar_url} size="lg" />
            <div>
              <h1 style="margin:0; font-size:clamp(1.6rem, 3.5vw, 2.3rem);">{author.name}</h1>
              <div class="author-role">{author.title}</div>
            </div>
          </div>

          {isSelf ? (
            <a href="/profile/settings" class="icon-btn" style="padding-inline:1rem;">
              Edit Profile
            </a>
          ) : (
            <button
              type="button"
              class={followState.following ? 'icon-btn is-engaged' : 'primary-btn'}
              data-follow-btn={author.id}
              data-signed-in={user ? 'true' : 'false'}
              aria-pressed={followState.following ? 'true' : 'false'}
            >
              {followState.following ? 'Following' : 'Follow'}
            </button>
          )}
        </div>

        <p style="margin:0; max-width:66ch; color:var(--text-secondary);">
          {author.bio || `Contributor at ${SITE.name}.`}
        </p>

        <div class="meta-row">
          <span>{author.post_count ?? posts.length} published articles</span>
          <span>•</span>
          <span>{author.total_reading_minutes ?? 0} minutes of reading</span>
          <span>•</span>
          <span data-follower-count={author.id}>{followState.followerCount} followers</span>
          <span>•</span>
          <span>{followState.followingCount} following</span>
          {author.location && (
            <>
              <span>•</span>
              <span>{author.location}</span>
            </>
          )}
        </div>

        {(author.website_url || author.x_handle || author.github_handle) && (
          <div class="tag-list">
            {author.website_url && (
              <a href={author.website_url} target="_blank" rel="noopener noreferrer" class="tag-chip">
                Website ↗
              </a>
            )}
            {author.x_handle && (
              <a href={`https://x.com/${author.x_handle}`} target="_blank" rel="noopener noreferrer" class="tag-chip">
                X @{author.x_handle}
              </a>
            )}
            {author.github_handle && (
              <a
                href={`https://github.com/${author.github_handle}`}
                target="_blank"
                rel="noopener noreferrer"
                class="tag-chip"
              >
                GitHub @{author.github_handle}
              </a>
            )}
          </div>
        )}
      </section>

      <AdSlot slotKey="archive_banner" slots={adSlots} />

      <section aria-labelledby="author-posts-heading">
        <div class="section-heading-row">
          <h2 id="author-posts-heading" class="section-heading">
            Published by {author.name}
          </h2>
        </div>

        {posts.length > 0 ? (
          <div class="post-grid">
            {posts.map((post) => (
              <PostCard post={post} />
            ))}
          </div>
        ) : (
          <div class="empty-state">
            <p class="page-subtitle" style="margin-inline:auto;">
              No published stories by {author.name} yet.
            </p>
          </div>
        )}
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
