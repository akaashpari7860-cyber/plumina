import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import type { AppContext } from '../types/app';

export async function notFoundHandler(c: AppContext) {
  const user = c.get('user');
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  let categories = [] as Awaited<ReturnType<PluminaRepository['listCategories']>>;
  try {
    categories = await new PluminaRepository(c.env.DB).listCategories();
  } catch {
    categories = [];
  }

  const seo = {
    title: `Page Not Found | ${SITE.name}`,
    description: `The page you requested could not be found on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/404`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/404"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
    >
      <section class="empty-state" style="margin-block: 3rem;">
        <div class="eyebrow" style="justify-content:center;">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Error 404</span>
        </div>
        <h1 class="page-title" style="margin-bottom:0.5rem;">
          Page not found
        </h1>
        <p class="page-subtitle" style="margin: 0 auto 1.5rem;">
          That story or archive doesn&apos;t exist on {SITE.name}. Try searching or heading back home.
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:0.75rem;">
          <a href="/" class="primary-btn">
            Back to {SITE.name} Home
          </a>
          <a href="/search" class="icon-btn" style="padding-inline:1rem;">
            Search Archive
          </a>
        </div>
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`, 404);
}
