import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { AdSlot } from '../components/AdSlot';
import { PostCard } from '../components/PostCard';
import { buildCategorySeo } from '../lib/seo';
import type { AppContext } from '../types/app';

export async function categoriesIndexHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const [categories, pendingCount] = await Promise.all([
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const seo = {
    title: `Categories | ${SITE.name}`,
    description: `Browse editorial topics and categories published on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/categories`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `Categories — ${SITE.name}`,
        url: `${siteUrl}/categories`,
      },
    ],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/categories"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Topics</span>
        </div>
        <h1 class="page-title">Categories</h1>
        <p class="page-subtitle">
          Curated editorial tracks across edge engineering, calm futuristic design, auto-assisted AI workflows, and the open web.
        </p>
      </section>

      <div class="info-grid">
        {categories.map((cat) => (
          <a href={`/categories/${cat.slug}`} class="info-card">
            <div class="meta-row">
              <span class="category-badge">{cat.name}</span>
              <span>
                {cat.post_count ?? 0} {(cat.post_count ?? 0) === 1 ? 'article' : 'articles'}
              </span>
            </div>
            <h2 style="margin:0; font-size:1.3rem;">{cat.name}</h2>
            <p style="margin:0; color:var(--text-secondary);">{cat.description}</p>
            <span class="section-link" style="margin-top:auto;">
              Explore {cat.name} →
            </span>
          </a>
        ))}
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function categoryDetailHandler(c: AppContext) {
  const slug = c.req.param('slug') ?? '';
  if (!slug) return c.notFound();

  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);

  const [category, categories, pendingCount] = await Promise.all([
    repo.getCategoryBySlug(slug),
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  if (!category) {
    return c.notFound();
  }

  const [posts, adSlots] = await Promise.all([
    repo.listPublishedPosts({ categorySlug: category.slug, limit: 30 }),
    repo.getAdSlotMap(),
  ]);
  const seo = buildCategorySeo(siteUrl, category);

  const page = (
    <Layout
      seo={seo}
      currentPath={`/categories/${category.slug}`}
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <a href="/categories">Categories</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{category.name}</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Category • {category.post_count ?? posts.length} essays</span>
        </div>
        <h1 class="page-title">{category.name}</h1>
        <p class="page-subtitle">{category.description}</p>

        <nav class="pill-row" aria-label="Switch category">
          {categories.map((cat) => (
            <a
              href={`/categories/${cat.slug}`}
              class={cat.slug === category.slug ? 'pill is-active' : 'pill'}
            >
              <span>{cat.name}</span>
              <span class="pill-count">{cat.post_count ?? 0}</span>
            </a>
          ))}
        </nav>
      </section>

      <AdSlot slotKey="archive_banner" slots={adSlots} />

      {posts.length > 0 ? (
        <div class="post-grid">
          {posts.map((post) => (
            <PostCard post={post} />
          ))}
        </div>
      ) : (
        <div class="empty-state">
          <p class="page-subtitle" style="margin-inline:auto;">
            No published articles in {category.name} yet.
          </p>
        </div>
      )}
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
