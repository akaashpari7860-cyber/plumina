import type { FC, PropsWithChildren } from 'hono/jsx';
import { raw } from 'hono/html';
import { SITE } from '../config/site';
import type { Category } from '../db/types';
import type { SeoMetadata } from '../lib/seo';
import type { SessionUser } from '../types/app';
import { THEME_CSS } from '../styles/theme';
import { CLIENT_ENHANCEMENTS_SCRIPT, THEME_INIT_SCRIPT } from '../client/scripts';
import { PluminaLogo } from './Logo';
import { Avatar } from './Avatar';

interface LayoutProps {
  seo: SeoMetadata;
  currentPath: string;
  categories?: Category[];
  showReadingProgress?: boolean;
  user?: SessionUser | null;
  csrfToken?: string | null;
  pendingCount?: number;
}

export const Layout: FC<PropsWithChildren<LayoutProps>> = ({
  seo,
  currentPath,
  categories = [],
  showReadingProgress = false,
  user = null,
  csrfToken = null,
  pendingCount = 0,
  children,
}) => {
  const navItems = [
    { href: '/', label: 'Home' },
    { href: '/categories', label: 'Topics' },
    { href: '/search', label: 'Search' },
  ];

  const isCurrent = (href: string) => {
    if (href === '/') return currentPath === '/';
    return currentPath === href || currentPath.startsWith(`${href}/`);
  };

  return (
    <html lang={SITE.language} data-theme="light">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{seo.title}</title>
        <meta name="description" content={seo.description} />
        <meta name="robots" content={seo.robots ?? 'index, follow'} />
        {csrfToken && <meta name="csrf-token" content={csrfToken} />}
        <link rel="canonical" href={seo.canonicalUrl} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate" type="application/rss+xml" title={`${SITE.name} RSS Feed`} href="/rss.xml" />

        {/* Open Graph */}
        <meta property="og:site_name" content={SITE.name} />
        <meta property="og:locale" content={SITE.locale} />
        <meta property="og:type" content={seo.ogType} />
        <meta property="og:title" content={seo.title} />
        <meta property="og:description" content={seo.description} />
        <meta property="og:url" content={seo.canonicalUrl} />
        <meta property="og:image" content={seo.ogImage} />
        {seo.publishedTime && <meta property="article:published_time" content={seo.publishedTime} />}
        {seo.modifiedTime && <meta property="article:modified_time" content={seo.modifiedTime} />}
        {seo.authorName && <meta property="article:author" content={seo.authorName} />}
        {seo.tags?.map((tag) => (
          <meta property="article:tag" content={tag} />
        ))}

        {/* Twitter / X Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={seo.title} />
        <meta name="twitter:description" content={seo.description} />
        <meta name="twitter:image" content={seo.ogImage} />

        {/* Editorial Typography: Inter (headings, menu, buttons), Source Serif 4 (article text & excerpts), Barlow Condensed (Plumina wordmark only), JetBrains Mono */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,500;0,8..60,600;1,8..60,400&display=swap"
        />

        {/* Flash-free Light/Dark theme initializer */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />

        {/* Structured Data (JSON-LD) */}
        {seo.jsonLd.map((schema) => (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
        ))}
      </head>
      <body>
        <a href="#main-content" class="skip-link">
          Skip to content
        </a>
        {showReadingProgress && <div id="reading-progress" class="reading-progress" aria-hidden="true" />}

        <header class="site-header">
          <div class="container header-bar">
            <div class="header-left">
              <a href="/" aria-label={`${SITE.name} home`} class="header-brand">
                <PluminaLogo size={24} />
              </a>

              <nav class="nav-desktop" aria-label="Primary">
                {navItems.map((item) => (
                  <a
                    href={item.href}
                    class="nav-link"
                    aria-current={isCurrent(item.href) ? 'page' : undefined}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>

            <div class="header-actions">
              <a
                href={user ? '/studio/posts/new' : '/login?next=/studio/posts/new'}
                class="primary-btn header-write-btn"
              >
                Write
              </a>

              <button
                type="button"
                class="icon-btn header-icon-btn"
                data-theme-toggle
                aria-label="Switch color theme"
                aria-pressed="false"
                title="Switch color theme"
              >
                <span class="icon-sun" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                  </svg>
                </span>
                <span class="icon-moon" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
                  </svg>
                </span>
              </button>

              {user ? (
                <details class="profile-menu" data-profile-menu>
                  <summary class="profile-trigger" aria-label="Open account menu">
                    <Avatar name={user.name} color={user.avatar_color} url={user.avatar_url} size="sm" />
                    <span class="profile-trigger-name">{user.name.split(' ')[0]}</span>
                    {user.role === 'admin' && pendingCount > 0 && (
                      <span class="nav-badge" title={`${pendingCount} pending`}>
                        {pendingCount}
                      </span>
                    )}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </summary>

                  <div class="profile-dropdown" role="menu">
                    <div class="profile-dropdown-header">
                      <strong>{user.name}</strong>
                      <span>{user.role === 'admin' ? 'Admin' : 'Writer'}</span>
                    </div>
                    <a href="/studio" class="dropdown-item" role="menuitem">
                      Studio
                    </a>
                    <a href="/bookmarks" class="dropdown-item" role="menuitem">
                      Saved
                    </a>
                    {user.role === 'admin' && (
                      <a href="/admin/moderation" class="dropdown-item" role="menuitem">
                        <span>Moderation</span>
                        {pendingCount > 0 && <span class="nav-badge">{pendingCount}</span>}
                      </a>
                    )}
                    <a href="/profile/settings" class="dropdown-item" role="menuitem">
                      Profile settings
                    </a>
                    <a href={`/authors/${user.slug}`} class="dropdown-item" role="menuitem">
                      Public profile
                    </a>
                    <div class="dropdown-divider" role="separator" />
                    <form method="post" action="/auth/logout" style="margin:0;">
                      <input type="hidden" name="_csrf" value={csrfToken ?? ''} />
                      <button type="submit" class="dropdown-item dropdown-signout" role="menuitem">
                        Sign out
                      </button>
                    </form>
                  </div>
                </details>
              ) : (
                <a href="/login" class="icon-btn header-signin-link">
                  Sign in
                </a>
              )}

              <button
                type="button"
                class="icon-btn header-icon-btn mobile-menu-btn"
                data-menu-toggle
                aria-controls="mobile-nav"
                aria-expanded="false"
                aria-label="Open menu"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
            </div>
          </div>

          <nav id="mobile-nav" class="nav-mobile" data-open="false" aria-label="Mobile menu">
            {navItems.map((item) => (
              <a
                href={item.href}
                class="mobile-nav-link"
                aria-current={isCurrent(item.href) ? 'page' : undefined}
              >
                {item.label}
              </a>
            ))}
            <a href="/authors" class="mobile-nav-link" aria-current={isCurrent('/authors') ? 'page' : undefined}>
              Writers
            </a>
            {user ? (
              <>
                <div class="dropdown-divider" />
                <a href="/studio" class="mobile-nav-link">
                  Studio
                </a>
                <a href="/bookmarks" class="mobile-nav-link">
                  Saved
                </a>
                {user.role === 'admin' && (
                  <a href="/admin/moderation" class="mobile-nav-link">
                    Moderation {pendingCount > 0 ? `(${pendingCount})` : ''}
                  </a>
                )}
                <a href="/profile/settings" class="mobile-nav-link">
                  Profile settings
                </a>
                <form method="post" action="/auth/logout" style="margin:0.5rem 0 0;">
                  <input type="hidden" name="_csrf" value={csrfToken ?? ''} />
                  <button type="submit" class="icon-btn" style="width:100%;">
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <a href="/login" class="icon-btn" style="margin-top:0.5rem; width:100%;">
                Sign in
              </a>
            )}
          </nav>
        </header>

        <main id="main-content" class="container main-content">
          {children}
        </main>

        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <a href="/" aria-label={`${SITE.name} home`}>
                  <PluminaLogo size={22} />
                </a>
                <p class="footer-tagline">{SITE.tagline}</p>
              </div>

              <div>
                <h2 class="footer-heading">Read</h2>
                <ul class="footer-links">
                  <li><a href="/">Home</a></li>
                  <li><a href="/categories">Topics</a></li>
                  <li><a href="/authors">Writers</a></li>
                  <li><a href="/search">Search</a></li>
                  {categories.slice(0, 2).map((cat) => (
                    <li>
                      <a href={`/categories/${cat.slug}`}>{cat.name}</a>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h2 class="footer-heading">Plumina</h2>
                <ul class="footer-links">
                  <li><a href="/about">About</a></li>
                  <li><a href="/contact">Contact</a></li>
                  <li><a href="/rss.xml">RSS Feed</a></li>
                  <li><a href="/sitemap.xml">Sitemap</a></li>
                  <li><a href="/privacy">Privacy</a></li>
                  <li><a href="/terms">Terms</a></li>
                </ul>
              </div>
            </div>

            <div class="footer-bottom">
              <span>© {SITE.copyrightStartYear} {SITE.name}</span>
              <span>Independent writing, reviewed before publication</span>
            </div>
          </div>
        </footer>

        <script dangerouslySetInnerHTML={{ __html: CLIENT_ENHANCEMENTS_SCRIPT }} />
        {raw('')}
      </body>
    </html>
  );
};
