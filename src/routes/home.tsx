import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { AdSlot } from '../components/AdSlot';
import { Avatar } from '../components/Avatar';
import { CoverArt, CoverCredit } from '../components/CoverArt';
import { formatDate, formatReadingTime } from '../lib/reading-time';
import { buildHomeSeo } from '../lib/seo';
import type { AppContext } from '../types/app';

export async function homeHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [featured, categories, popularPosts, authors, tags, pendingCount, adSlots] = await Promise.all([
    repo.getFeaturedPost(),
    repo.listCategories(),
    repo.listPopularPosts(4),
    repo.listAuthors(),
    repo.listTags(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
    repo.getAdSlotMap(),
  ]);

  const latestPosts = await repo.listPublishedPosts({
    limit: SITE.postsPerPage,
    excludeId: featured?.id,
  });

  const freshVoices = authors.slice(0, 4);
  const seo = buildHomeSeo(siteUrl);

  const page = (
    <Layout
      seo={seo}
      currentPath="/"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      {/* 1. Large Featured Post with Overlaid Image, Category Tag & Bold Condensed Title */}
      {featured && (
        <section class="featured-hero" aria-label="Featured story">
          <a href={`/articles/${featured.slug}`} class="featured-hero-frame">
            <div class="featured-hero-media">
              <CoverArt
                theme={featured.cover_theme}
                label={featured.category.name}
                seed={featured.slug}
                imageUrl={featured.cover_image_url}
                title={featured.title}
                hideLabel
              />
            </div>
            <div class="featured-hero-scrim" aria-hidden="true" />
            <div class="featured-hero-overlay">
              <div class="featured-hero-kicker">
                <span class="hero-category-tag">{featured.category.name}</span>
                {featured.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
              </div>
              <h1 class="featured-hero-title">{featured.title}</h1>
              <div class="featured-hero-meta">
                <span>By {featured.author.name}</span>
                <time datetime={featured.published_at}>{formatDate(featured.published_at)}</time>
                <span>{formatReadingTime(featured.reading_time_minutes)}</span>
              </div>
            </div>
          </a>
          {featured.cover_image_url && <CoverCredit credit={featured.cover_image_credit} />}
        </section>
      )}

      <AdSlot slotKey="home_banner" slots={adSlots} />

      {/* 2. Magazine Two-Column Grid: Editorial Post List + Right Sidebar (Sidebar moves below on phones) */}
      <div class="magazine-grid">
        <div class="magazine-main">
          <div class="editorial-section-header">
            <h2 class="editorial-section-title">Latest Essays</h2>
            <a href="/search" class="section-link">
              All archive →
            </a>
          </div>

          {latestPosts.length > 0 ? (
            <div class="editorial-list">
              {latestPosts.map((post) => (
                <article class="editorial-entry">
                  <div>
                    <a
                      href={`/articles/${post.slug}`}
                      class="editorial-entry-media"
                      tabindex={-1}
                      aria-hidden="true"
                    >
                      <CoverArt
                        theme={post.cover_theme}
                        label={post.category.name}
                        seed={post.slug}
                        imageUrl={post.cover_image_url}
                        title={post.title}
                        compact
                      />
                    </a>
                    {post.cover_image_url && <CoverCredit credit={post.cover_image_credit} />}
                  </div>

                  <div class="editorial-entry-body">
                    <div class="meta-row">
                      <a href={`/categories/${post.category.slug}`} class="category-badge">
                        {post.category.name}
                      </a>
                      {post.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
                      <time datetime={post.published_at}>{formatDate(post.published_at)}</time>
                      <span>{formatReadingTime(post.reading_time_minutes)}</span>
                    </div>

                    <h3 class="editorial-entry-title">
                      <a href={`/articles/${post.slug}`}>{post.title}</a>
                    </h3>

                    <p class="editorial-entry-excerpt">{post.excerpt}</p>

                    {post.tags.length > 0 && (
                      <div class="tag-list" aria-label="Article tags">
                        {post.tags.slice(0, 3).map((tag) => (
                          <a href={`/tags/${tag.slug}`} class="tag-chip">
                            #{tag.name}
                          </a>
                        ))}
                      </div>
                    )}

                    <div class="editorial-entry-footer">
                      <a href={`/authors/${post.author.slug}`} class="author-chip">
                        <Avatar
                          name={post.author.name}
                          color={post.author.avatar_color}
                          url={post.author.avatar_url}
                          size="sm"
                        />
                        <span>{post.author.name}</span>
                      </a>

                      <a href={`/articles/${post.slug}`} class="continue-link">
                        <span>Continue reading</span>
                        <span aria-hidden="true">→</span>
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div class="empty-state">
              <p class="page-subtitle" style="margin-inline:auto;">
                No published stories yet. Run local D1 migrations to load the Plumina sample posts.
              </p>
            </div>
          )}
        </div>

        {/* Right Sidebar: About, Follow, Popular Posts, Fresh Voices */}
        <aside class="sidebar-rail" aria-label="Editorial sidebar">
          <section class="sidebar-widget" aria-labelledby="sidebar-about">
            <h2 id="sidebar-about" class="sidebar-heading">
              About
            </h2>
            <p class="sidebar-text">
              <strong>{SITE.name}</strong> is an independent, auto-assisted magazine covering edge engineering, calm web typography, and open publishing. Every essay is reviewed by an editor before publication.
            </p>
            <a href="/about" class="section-link">
              Read our manifesto →
            </a>
          </section>

          <section class="sidebar-widget" aria-labelledby="sidebar-follow">
            <h2 id="sidebar-follow" class="sidebar-heading">
              Follow
            </h2>
            <ul class="sidebar-follow-list">
              <li>
                <a href="/rss.xml" class="sidebar-follow-link">
                  <span>RSS Feed</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </li>
              <li>
                <a href="/sitemap.xml" class="sidebar-follow-link">
                  <span>Sitemap</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </li>
              <li>
                <a href={user ? '/studio/posts/new' : '/login'} class="sidebar-follow-link">
                  <span>{user ? 'Write' : 'Sign in'}</span>
                  <span aria-hidden="true">→</span>
                </a>
              </li>
              <li>
                <a href="/contact" class="sidebar-follow-link">
                  <span>Contact</span>
                  <span aria-hidden="true">→</span>
                </a>
              </li>
            </ul>
          </section>

          <AdSlot slotKey="sidebar_rect" slots={adSlots} />

          <section class="sidebar-widget" aria-labelledby="sidebar-popular">
            <h2 id="sidebar-popular" class="sidebar-heading">
              Popular Posts
            </h2>
            <ol class="popular-list">
              {popularPosts.map((post, idx) => (
                <li class="popular-item">
                  <span class="popular-rank" aria-hidden="true">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <a href={`/articles/${post.slug}`} class="popular-title">
                      {post.title}
                    </a>
                    <div class="meta-row">
                      <span>{post.category.name}</span>
                      <span>•</span>
                      <span>{formatReadingTime(post.reading_time_minutes)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section class="sidebar-widget" aria-labelledby="sidebar-voices">
            <h2 id="sidebar-voices" class="sidebar-heading">
              Fresh Voices
            </h2>
            <ul class="voices-list">
              {freshVoices.map((author) => (
                <li class="voice-item">
                  <a href={`/authors/${author.slug}`}>
                    <Avatar
                      name={author.name}
                      color={author.avatar_color}
                      url={author.avatar_url}
                    />
                    <div>
                      <span class="voice-name">{author.name}</span>
                      <span class="voice-meta">
                        {author.title} · {author.post_count ?? 0}{' '}
                        {(author.post_count ?? 0) === 1 ? 'essay' : 'essays'}
                      </span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          {tags.length > 0 && (
            <section class="sidebar-widget" aria-labelledby="sidebar-tags">
              <h2 id="sidebar-tags" class="sidebar-heading">
                Topics
              </h2>
              <div class="tag-list">
                {tags.slice(0, 10).map((tag) => (
                  <a href={`/tags/${tag.slug}`} class="tag-chip">
                    #{tag.name}
                  </a>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
