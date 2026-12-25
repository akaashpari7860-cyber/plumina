import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { AdSlot } from '../components/AdSlot';
import { PostCard } from '../components/PostCard';
import { buildSearchSeo } from '../lib/seo';
import type { AppContext } from '../types/app';

export async function searchHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const q = (c.req.query('q') ?? '').trim();
  const category = (c.req.query('category') ?? '').trim();
  const tag = (c.req.query('tag') ?? '').trim();
  const rawSort = c.req.query('sort') ?? 'newest';
  const sort = rawSort === 'oldest' || rawSort === 'reading_time' ? rawSort : 'newest';

  const [result, categories, tags, pendingCount, adSlots] = await Promise.all([
    repo.searchPosts({ q, category, tag, sort, limit: 30 }),
    repo.listCategories(),
    repo.listTags(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
    repo.getAdSlotMap(),
  ]);

  const seo = buildSearchSeo(siteUrl, q || undefined);
  const hasFilters = Boolean(q || category || tag);

  const page = (
    <Layout
      seo={seo}
      currentPath="/search"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Archive Explorer</span>
        </div>
        <h1 class="page-title">Search {SITE.name}</h1>
        <p class="page-subtitle">
          Search across titles, essays, authors, categories, and tags.
        </p>
      </section>

      <section class="search-panel" aria-label="Search articles">
        <form method="get" action="/search" class="search-form" role="search">
          <label style="display:flex; flex-direction:column; gap:0.3rem;">
            <span style="font-size:0.78rem; font-weight:600; color:var(--text-muted);">Keyword</span>
            <input
              type="search"
              name="q"
              value={q}
              placeholder="Search Cloudflare, typography, Gemini, RSS..."
              class="input-field"
              aria-label="Search articles"
            />
          </label>

          <label style="display:flex; flex-direction:column; gap:0.3rem;">
            <span style="font-size:0.78rem; font-weight:600; color:var(--text-muted);">Category</span>
            <select name="category" class="select-field" aria-label="Filter by category">
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option value={cat.slug} selected={cat.slug === category}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>

          <label style="display:flex; flex-direction:column; gap:0.3rem;">
            <span style="font-size:0.78rem; font-weight:600; color:var(--text-muted);">Sort</span>
            <select name="sort" class="select-field" aria-label="Sort results">
              <option value="newest" selected={sort === 'newest'}>
                Newest first
              </option>
              <option value="oldest" selected={sort === 'oldest'}>
                Oldest first
              </option>
              <option value="reading_time" selected={sort === 'reading_time'}>
                Quickest read
              </option>
            </select>
          </label>

          {tag && <input type="hidden" name="tag" value={tag} />}

          <div style="display:flex; align-items:flex-end;">
            <button type="submit" class="primary-btn" style="width:100%;">
              Search
            </button>
          </div>
        </form>

        {tags.length > 0 && (
          <div style="margin-top: 1rem;">
            <div class="pill-row" style="margin-block: 0;">
              <a href={q ? `/search?q=${encodeURIComponent(q)}` : '/search'} class={!tag ? 'pill is-active' : 'pill'}>
                All tags
              </a>
              {tags.map((item) => (
                <a
                  href={`/search?${new URLSearchParams({
                    ...(q ? { q } : {}),
                    ...(category ? { category } : {}),
                    tag: item.slug,
                    ...(sort !== 'newest' ? { sort } : {}),
                  }).toString()}`}
                  class={tag === item.slug ? 'pill is-active' : 'pill'}
                >
                  #{item.name}
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      <AdSlot slotKey="archive_banner" slots={adSlots} />

      <div class="section-heading-row">
        <h2 class="section-heading">
          {result.total} {result.total === 1 ? 'result' : 'results'}
          {q ? ` for “${q}”` : ''}
          {tag ? ` in #${tag}` : ''}
        </h2>
        {hasFilters && (
          <a href="/search" class="section-link">
            Reset filters
          </a>
        )}
      </div>

      {result.posts.length > 0 ? (
        <div class="post-grid">
          {result.posts.map((post) => (
            <PostCard post={post} />
          ))}
        </div>
      ) : (
        <div class="empty-state">
          <h3 style="margin: 0 0 0.5rem;">No matching essays found</h3>
          <p class="page-subtitle" style="margin: 0 auto 1.1rem;">
            Try broadening your search terms or exploring one of our popular tags below.
          </p>
          <div class="pill-row" style="justify-content:center; margin-block:0;">
            {tags.slice(0, 6).map((item) => (
              <a href={`/tags/${item.slug}`} class="pill">
                #{item.name}
              </a>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function tagDetailHandler(c: AppContext) {
  const slug = c.req.param('slug') ?? '';
  if (!slug) return c.notFound();

  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [tag, categories, allTags, pendingCount] = await Promise.all([
    repo.getTagBySlug(slug),
    repo.listCategories(),
    repo.listTags(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  if (!tag) {
    return c.notFound();
  }

  const [posts, adSlots] = await Promise.all([
    repo.listPublishedPosts({ tagSlug: tag.slug, limit: 30 }),
    repo.getAdSlotMap(),
  ]);

  const seo = {
    title: `#${tag.name} — Tag | ${SITE.name}`,
    description: `Explore ${SITE.name} articles tagged with ${tag.name}.`,
    canonicalUrl: `${siteUrl}/tags/${tag.slug}`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `#${tag.name} — ${SITE.name}`,
        url: `${siteUrl}/tags/${tag.slug}`,
      },
    ],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath={`/tags/${tag.slug}`}
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <a href="/search">Tags</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">#{tag.name}</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Tag Archive • {posts.length} essays</span>
        </div>
        <h1 class="page-title">#{tag.name}</h1>
        <p class="page-subtitle">All published {SITE.name} articles tagged with #{tag.name}.</p>

        <div class="pill-row">
          {allTags.map((t) => (
            <a href={`/tags/${t.slug}`} class={t.slug === tag.slug ? 'pill is-active' : 'pill'}>
              #{t.name}
            </a>
          ))}
        </div>
      </section>

      <AdSlot slotKey="archive_banner" slots={adSlots} />

      <div class="post-grid">
        {posts.map((post) => (
          <PostCard post={post} />
        ))}
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
