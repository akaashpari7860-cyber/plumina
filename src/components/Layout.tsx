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
    { href: '/categories', label: 'Categories' },
    { href: '/authors', label: 'Authors' },
    { href: '/search', label: 'Search' },
    { href: '/about', label: 'About' },
    { href: '/contact', label: 'Contact' },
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

        {/* Editorial Typography: Barlow Condensed (headings), Newsreader (serif body), Inter (UI meta), JetBrains Mono */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&display=swap"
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
          {/* Subtle top utility bar */}
          <div class="utility-strip">
            <div class="container utility-inner">
              <span class="utility-note">Independent Edge Journal</span>

              <div class="header-actions">
                {user ? (
                  <div class="user-menu-desktop">
                    <a
                      href="/profile/settings"
                      class="utility-btn"
                      title={`Profile settings for ${user.name}`}
                    >
                      <Avatar name={user.name} color={user.avatar_color} url={user.avatar_url} size="sm" />
                      <span>{user.name.split(' ')[0]}</span>
                    </a>
                    <form method="post" action="/auth/logout" style="margin:0;">
                      <input type="hidden" name="_csrf" value={csrfToken ?? ''} />
                      <button type="submit" class="utility-btn" aria-label="Sign out">
                        Sign out
                      </button>
                    </form>
                  </div>
                ) : (
                  <a href="/login" class="utility-btn utility-signin">
                    Sign in
                  </a>
                )}

                <button
                  type="button"
                  class="utility-btn"
                  data-theme-toggle
                  aria-label="Switch color theme"
                  aria-pressed="false"
                >
                  <span class="icon-sun" aria-hidden="true">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                    </svg>
                  </span>
                  <span class="icon-moon" aria-hidden="true">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
                    </svg>
                  </span>
                  <span class="theme-label">Dark</span>
                </button>

                <button
                  type="button"
                  class="utility-btn mobile-menu-btn"
                  data-menu-toggle
                  aria-controls="mobile-nav"
                  aria-expanded="false"
                  aria-label="Toggle navigation menu"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="M4 7h16M4 12h16M4 17h16" />
                  </svg>
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </div>

          {/* Centered Editorial Masthead */}
          <div class="container masthead-block">
            <a href="/" aria-label={`${SITE.name} home`} class="masthead-link">
              <PluminaLogo size={30} masthead />
            </a>
            <p class="masthead-tagline">
              Calm essays on edge engineering, thoughtful design, and the open web.
            </p>
          </div>

          {/* Simple Uppercase Navigation with Thin Hairline Dividers */}
          <div class="nav-bar">
            <nav class="container nav-desktop" aria-label="Primary">
              {navItems.map((item) => (
                <a
                  href={item.href}
                  class="nav-link"
                  aria-current={isCurrent(item.href) ? 'page' : undefined}
                >
                  {item.label}
                </a>
              ))}
              {user && (
                <>
                  <span class="nav-divider" aria-hidden="true" />
                  <a
                    href="/studio"
                    class="nav-link"
                    aria-current={isCurrent('/studio') ? 'page' : undefined}
                  >
                    Studio
                  </a>
                  <a
                    href="/bookmarks"
                    class="nav-link"
                    aria-current={isCurrent('/bookmarks') ? 'page' : undefined}
                  >
                    Saved
                  </a>
                  {user.role === 'admin' && (
                    <a
                      href="/admin/moderation"
                      class="nav-link"
                      aria-current={isCurrent('/admin') ? 'page' : undefined}
                    >
                      Moderation
                      {pendingCount > 0 && <span class="nav-badge">{pendingCount}</span>}
                    </a>
                  )}
                </>
              )}
              <a href="/rss.xml" class="nav-link">
                RSS
              </a>
            </nav>

            <nav id="mobile-nav" class="nav-mobile" data-open="false" aria-label="Mobile">
              {navItems.map((item) => (
                <a
                  href={item.href}
                  class="nav-link"
                  aria-current={isCurrent(item.href) ? 'page' : undefined}
                >
                  {item.label}
                </a>
              ))}
              {user ? (
                <>
                  <a href="/studio" class="nav-link" aria-current={isCurrent('/studio') ? 'page' : undefined}>
                    Writing Studio
                  </a>
                  <a href="/bookmarks" class="nav-link" aria-current={isCurrent('/bookmarks') ? 'page' : undefined}>
                    Saved &amp; Following
                  </a>
                  <a href="/profile/settings" class="nav-link" aria-current={isCurrent('/profile') ? 'page' : undefined}>
                    Profile Settings
                  </a>
                  {user.role === 'admin' && (
                    <a href="/admin/moderation" class="nav-link" aria-current={isCurrent('/admin') ? 'page' : undefined}>
                      Moderation {pendingCount > 0 ? `(${pendingCount})` : ''}
                    </a>
                  )}
                  <form method="post" action="/auth/logout" style="margin:0.5rem 0 0;">
                    <input type="hidden" name="_csrf" value={csrfToken ?? ''} />
                    <button type="submit" class="icon-btn" style="width:100%;">
                      Sign out ({user.name})
                    </button>
                  </form>
                </>
              ) : (
                <a href="/login" class="primary-btn" style="margin-top:0.5rem;">
                  Sign in with Google
                </a>
              )}
              <a href="/rss.xml" class="nav-link">
                RSS Feed
              </a>
            </nav>
          </div>
        </header>

        <main id="main-content" class="container main-content">
          {children}
        </main>

        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <a href="/" aria-label={`${SITE.name} home`}>
                  <PluminaLogo size={24} />
                </a>
                <p class="footer-tagline">{SITE.tagline}</p>
              </div>

              <div>
                <h2 class="footer-heading">Explore</h2>
                <ul class="footer-links">
                  <li><a href="/">Home</a></li>
                  <li><a href="/categories">Categories</a></li>
                  <li><a href="/authors">Authors</a></li>
                  <li><a href="/search">Search</a></li>
                  <li><a href="/about">About</a></li>
                  <li><a href="/contact">Contact</a></li>
                </ul>
              </div>

              <div>
                <h2 class="footer-heading">Syndication &amp; Legal</h2>
                <ul class="footer-links">
                  {categories.slice(0, 2).map((cat) => (
                    <li>
                      <a href={`/categories/${cat.slug}`}>{cat.name}</a>
                    </li>
                  ))}
                  <li><a href="/rss.xml">RSS 2.0 Feed</a></li>
                  <li><a href="/sitemap.xml">XML Sitemap</a></li>
                  <li><a href="/privacy">Privacy Policy</a></li>
                  <li><a href="/terms">Terms of Service</a></li>
                </ul>
              </div>
            </div>

            <div class="footer-bottom">
              <span>
                © {SITE.copyrightStartYear} {SITE.name}. Built on Cloudflare Workers &amp; D1.
              </span>
              <span>Editorial magazine • Auto-assisted &amp; human reviewed</span>
            </div>
          </div>
        </footer>

        <script dangerouslySetInnerHTML={{ __html: CLIENT_ENHANCEMENTS_SCRIPT }} />
        {raw('')}
      </body>
    </html>
  );
};
