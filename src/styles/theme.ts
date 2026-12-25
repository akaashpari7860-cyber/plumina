export const THEME_CSS = `
:root,
:root[data-theme="light"] {
  color-scheme: light;
  --bg-canvas: #faf9f6;
  --bg-surface: #ffffff;
  --bg-surface-elevated: #f3f0ea;
  --bg-code: #181715;
  --border-subtle: #e6e1d7;
  --border-strong: #ccc5b8;
  --text-primary: #151412;
  --text-secondary: #37342f;
  --text-muted: #6e6961;
  --accent: #b44c2e;
  --accent-hover: #8f3920;
  --accent-soft: rgba(180, 76, 46, 0.08);
  --accent-border: rgba(180, 76, 46, 0.3);
  --shadow-subtle: 0 2px 14px rgba(21, 20, 18, 0.04);
  --focus-ring: 0 0 0 3px rgba(180, 76, 46, 0.28);
}

:root[data-theme="dark"] {
  color-scheme: dark;
  --bg-canvas: #121210;
  --bg-surface: #1a1917;
  --bg-surface-elevated: #23221f;
  --bg-code: #0c0c0b;
  --border-subtle: #2e2c28;
  --border-strong: #46433d;
  --text-primary: #f4f1ea;
  --text-secondary: #cfc9be;
  --text-muted: #979084;
  --accent: #df7554;
  --accent-hover: #ed8b6d;
  --accent-soft: rgba(223, 117, 84, 0.14);
  --accent-border: rgba(223, 117, 84, 0.36);
  --shadow-subtle: 0 4px 18px rgba(0, 0, 0, 0.26);
  --focus-ring: 0 0 0 3px rgba(223, 117, 84, 0.38);
  --cover-fb-bg1: #242320;
  --cover-fb-bg2: #191816;
  --cover-fb-ink: #e5dfd3;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  overflow-x: clip;
  background-color: var(--bg-canvas);
  color: var(--text-primary);
  font-family: 'Source Serif 4', Georgia, 'Times New Roman', serif;
  font-size: 18px;
  line-height: 1.7;
  text-rendering: optimizeLegibility;
}

h1, h2, h3, h4, .font-display {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.18;
  color: var(--text-primary);
}

.font-ui,
button,
input,
select,
textarea,
nav,
.meta-row,
.breadcrumbs,
.pill,
.tag-chip,
.category-badge,
.status-pill,
.badge-ai-assisted,
.utility-strip,
.sidebar-heading,
.footer-heading,
.footer-bottom {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

code, pre, .font-mono {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

a {
  color: inherit;
  text-decoration: none;
  transition: color 150ms ease, border-color 150ms ease, background-color 150ms ease;
}

a:focus-visible,
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  box-shadow: var(--focus-ring);
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0.75rem;
  z-index: 100;
  padding: 0.55rem 0.95rem;
  background: var(--accent);
  color: #ffffff;
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
}
.skip-link:focus {
  left: 0.75rem;
}

.reading-progress {
  position: fixed;
  top: 0;
  left: 0;
  width: 0%;
  height: 2.5px;
  background: var(--accent);
  z-index: 80;
  transition: width 80ms linear;
}

.container {
  width: 100%;
  max-width: 1140px;
  margin-inline: auto;
  padding-inline: 1.15rem;
}

/* Compact One-Line Sticky Header with Profile Menu */
.site-header {
  position: sticky;
  top: 0;
  z-index: 60;
  background: var(--bg-canvas);
  border-bottom: 1px solid var(--border-subtle);
}

.header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 3.85rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  min-width: 0;
}

.header-brand {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.brand-wordmark {
  font-family: 'Barlow Condensed', sans-serif;
  font-weight: 700;
  font-size: 1.38rem;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  line-height: 1;
  color: var(--text-primary);
}

.nav-desktop {
  display: none;
  align-items: center;
  gap: 0.25rem;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  padding: 0.4rem 0.7rem;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 0.875rem;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--text-secondary);
  border-radius: 4px;
}

.nav-link:hover,
.nav-link[aria-current="page"] {
  color: var(--accent);
  background: var(--accent-soft);
}

.nav-link[aria-current="page"] {
  font-weight: 600;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
}

.header-write-btn {
  min-height: 2.5rem;
  padding: 0.45rem 0.95rem;
  border-radius: 4px;
  font-size: 0.82rem;
  text-transform: none;
  letter-spacing: 0.01em;
}

.header-icon-btn {
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0;
  border-radius: 4px;
  border-color: var(--border-subtle);
}

.header-signin-link {
  display: none;
  min-height: 2.5rem;
  padding: 0.45rem 0.85rem;
  border-radius: 4px;
  font-size: 0.82rem;
  text-transform: none;
  letter-spacing: 0.01em;
}

[data-theme="dark"] .icon-sun { display: inline-flex; }
[data-theme="dark"] .icon-moon { display: none; }
[data-theme="light"] .icon-sun { display: none; }
[data-theme="light"] .icon-moon { display: inline-flex; }

/* Profile Menu Dropdown */
.profile-menu {
  position: relative;
  display: none;
}

.profile-trigger {
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.5rem;
  padding: 0.3rem 0.65rem 0.3rem 0.4rem;
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
}

.profile-trigger::-webkit-details-marker {
  display: none;
}

.profile-trigger:hover {
  border-color: var(--accent);
}

.profile-trigger-name {
  max-width: 7rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 0.4rem);
  min-width: 215px;
  padding: 0.4rem;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--bg-surface);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.14);
  z-index: 90;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.profile-dropdown-header {
  padding: 0.5rem 0.65rem 0.6rem;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 0.25rem;
  display: flex;
  flex-direction: column;
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
}

.profile-dropdown-header span {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.dropdown-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 2.4rem;
  padding: 0.45rem 0.65rem;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary);
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.dropdown-item:hover {
  background: var(--accent-soft);
  color: var(--accent);
}

.dropdown-signout {
  color: var(--text-muted);
}

.dropdown-divider {
  height: 1px;
  background: var(--border-subtle);
  margin: 0.35rem 0;
}

.nav-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.2rem;
  height: 1.2rem;
  padding-inline: 0.3rem;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-family: 'Inter', sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
}

.nav-mobile {
  display: none;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.75rem 1.15rem 1rem;
  background: var(--bg-surface);
  border-top: 1px solid var(--border-subtle);
}

.nav-mobile[data-open="true"] {
  display: flex;
}

.mobile-nav-link {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0.45rem 0.6rem;
  border-radius: 4px;
  font-family: 'Inter', sans-serif;
  font-size: 0.94rem;
  font-weight: 500;
  color: var(--text-primary);
}

.mobile-nav-link:hover,
.mobile-nav-link[aria-current="page"] {
  background: var(--accent-soft);
  color: var(--accent);
}

/* Main Content — Articles start right near the top */
.main-content {
  flex: 1;
  padding-block: 1.5rem 3.75rem;
}

/* Cover Photo & Tasteful Fallback */
.cover-photo,
.cover-fallback-svg {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.cover-figure {
  margin: 0;
}

.cover-credit {
  margin: 0;
  padding-top: 0.45rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  font-style: italic;
  color: var(--text-muted);
}

/* Home Page: Large Overlaid Featured Story */
.featured-hero {
  margin-bottom: 3rem;
}

.featured-hero-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
  min-height: 310px;
}

.featured-hero-media {
  position: absolute;
  inset: 0;
  transition: transform 420ms ease;
}

.featured-hero-frame:hover .featured-hero-media {
  transform: scale(1.018);
}

.featured-hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(16, 15, 13, 0.88) 0%,
    rgba(16, 15, 13, 0.48) 48%,
    rgba(16, 15, 13, 0.12) 100%
  );
}

.featured-hero-overlay {
  position: relative;
  z-index: 2;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 1.4rem 1.35rem;
  color: #f9f7f2;
}

.featured-hero-kicker {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
  margin-bottom: 0.65rem;
}

.hero-category-tag {
  display: inline-block;
  padding: 0.24rem 0.62rem;
  background: var(--accent);
  color: #ffffff;
  font-family: 'Inter', sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.featured-hero-title {
  margin: 0 0 0.65rem;
  max-width: 24ch;
  color: #ffffff;
  font-size: clamp(1.75rem, 4.1vw, 2.85rem);
  line-height: 1.12;
  letter-spacing: -0.025em;
}

.featured-hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.9rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: rgba(249, 247, 242, 0.85);
}

/* Home Two-Column Editorial Magazine Grid (Sidebar moves below posts on mobile) */
.magazine-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3rem;
  align-items: start;
}

.magazine-main {
  min-width: 0;
}

.editorial-section-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.65rem;
  margin-bottom: 1.75rem;
  border-bottom: 1px solid var(--border-strong);
}

.editorial-section-title {
  margin: 0;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-primary);
}

.section-link {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--accent);
}

.section-link:hover {
  color: var(--accent-hover);
  text-decoration: underline;
  text-underline-offset: 4px;
}

/* Editorial Post List (Home Main Column) */
.editorial-list {
  display: flex;
  flex-direction: column;
}

.editorial-entry {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
  padding-bottom: 2.25rem;
  margin-bottom: 2.25rem;
  border-bottom: 1px solid var(--border-subtle);
}

.editorial-entry:last-child {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: none;
}

.editorial-entry-media {
  display: block;
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  aspect-ratio: 16 / 10;
  background: var(--bg-surface-elevated);
}

.editorial-entry-media img,
.editorial-entry-media svg {
  transition: transform 350ms ease;
}

.editorial-entry-media:hover img,
.editorial-entry-media:hover svg {
  transform: scale(1.02);
}

.editorial-entry-body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.editorial-entry-title {
  margin: 0;
  font-size: clamp(1.35rem, 2.5vw, 1.72rem);
  line-height: 1.2;
  letter-spacing: -0.025em;
}

.editorial-entry-title a:hover {
  color: var(--accent);
}

.editorial-entry-excerpt {
  margin: 0;
  color: var(--text-secondary);
  font-family: 'Source Serif 4', Georgia, 'Times New Roman', serif;
  font-size: 18px;
  line-height: 1.7;
}

.editorial-entry-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.35rem;
}

.continue-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--accent);
}

.continue-link:hover {
  color: var(--accent-hover);
  gap: 0.6rem;
}

/* Right Sidebar (Moves cleanly below posts on phones) */
.sidebar-rail {
  display: flex;
  flex-direction: column;
  gap: 2.25rem;
  padding-top: 2rem;
  border-top: 1px solid var(--border-strong);
}

.sidebar-widget {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.sidebar-heading {
  margin: 0;
  padding-bottom: 0.55rem;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-primary);
}

.sidebar-text {
  margin: 0;
  font-family: 'Source Serif 4', Georgia, serif;
  font-size: 16.5px;
  line-height: 1.68;
  color: var(--text-secondary);
}

.sidebar-follow-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.sidebar-follow-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  font-family: 'Inter', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.sidebar-follow-link:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.popular-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.popular-item {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
  gap: 0.65rem;
  align-items: start;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-subtle);
}

.popular-item:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.popular-rank {
  font-family: 'Inter', sans-serif;
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
  color: var(--accent);
}

.popular-title {
  display: block;
  font-family: 'Inter', sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.popular-title:hover {
  color: var(--accent);
}

.voices-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.voice-item a {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--border-subtle);
}

.voice-item:last-child a {
  padding-bottom: 0;
  border-bottom: none;
}

.voice-name {
  display: block;
  font-family: 'Inter', sans-serif;
  font-size: 0.96rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.2;
  color: var(--text-primary);
}

.voice-item a:hover .voice-name {
  color: var(--accent);
}

.voice-meta {
  display: block;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

/* Shared Section Headers, Pills & Cards (Secondary Pages) */
.hero-intro {
  margin-bottom: 2rem;
  padding-bottom: 1.4rem;
  border-bottom: 1px solid var(--border-subtle);
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 0.5rem;
}

.eyebrow-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--accent);
}

.page-title {
  margin: 0 0 0.55rem;
  font-size: clamp(1.9rem, 4.2vw, 2.75rem);
  line-height: 1.14;
  letter-spacing: -0.028em;
}

.page-subtitle {
  margin: 0;
  max-width: 62ch;
  color: var(--text-muted);
  font-family: 'Source Serif 4', Georgia, serif;
  font-size: 18px;
  line-height: 1.7;
}

.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-block: 1.15rem 1.6rem;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.15rem;
  padding: 0.3rem 0.78rem;
  border-radius: 2px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.pill:hover,
.pill.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.pill-count {
  font-size: 0.72rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.section-heading-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.6rem;
  margin-bottom: 1.35rem;
  border-bottom: 1px solid var(--border-subtle);
}

.section-heading {
  margin: 0;
  font-size: 1.35rem;
  letter-spacing: -0.02em;
}

.post-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.75rem;
}

.post-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  box-shadow: var(--shadow-subtle);
  transition: border-color 180ms ease;
}

.post-card:hover {
  border-color: var(--accent-border);
}

.post-card-cover {
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
}

.post-card-cover img,
.post-card-cover svg {
  transition: transform 350ms ease;
}

.post-card:hover .post-card-cover img,
.post-card:hover .post-card-cover svg {
  transform: scale(1.02);
}

.post-card-body {
  padding: 1.2rem 1.25rem 1.3rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  flex: 1;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.75rem;
  font-size: 0.78rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.category-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.5rem;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--accent-border);
}

.post-card-title {
  margin: 0;
  font-size: 1.22rem;
  line-height: 1.24;
  letter-spacing: -0.02em;
}

.post-card-title a:hover {
  color: var(--accent);
}

.post-card-excerpt {
  margin: 0;
  color: var(--text-secondary);
  font-family: 'Source Serif 4', Georgia, 'Times New Roman', serif;
  font-size: 17px;
  line-height: 1.7;
  flex: 1;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.55rem;
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--text-muted);
  background: var(--bg-surface-elevated);
  border: 1px solid var(--border-subtle);
}

.tag-chip:hover {
  color: var(--accent);
  border-color: var(--accent-border);
}

.author-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.75rem;
  margin-top: auto;
  border-top: 1px solid var(--border-subtle);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
}

.author-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  color: var(--text-primary);
}
.author-chip:hover {
  color: var(--accent);
}

.avatar-circle {
  width: 1.95rem;
  height: 1.95rem;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: 'Inter', sans-serif;
  font-weight: 700;
  font-size: 0.78rem;
  color: #ffffff;
  flex-shrink: 0;
}

.avatar-sm {
  width: 1.5rem;
  height: 1.5rem;
  font-size: 0.72rem;
}

.avatar-lg {
  width: 3.75rem;
  height: 3.75rem;
  font-size: 1.45rem;
}

.avatar-img {
  object-fit: cover;
  border: 1px solid var(--border-strong);
}

/* Buttons */
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.65rem;
  padding: 0.48rem 0.95rem;
  border-radius: 4px;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-primary);
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0.005em;
}

.icon-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 2.65rem;
  padding: 0.5rem 1.1rem;
  border-radius: 4px;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: #ffffff;
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 0.85rem;
  letter-spacing: 0.005em;
  cursor: pointer;
}

.primary-btn:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

/* Article Layout */
.breadcrumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.76rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 1.25rem;
}

.breadcrumbs a:hover {
  color: var(--accent);
}

.article-header {
  max-width: 680px;
  margin-bottom: 1.65rem;
}

.article-meta-row {
  gap: 0.45rem 0.75rem;
}

.meta-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.14rem 0.52rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 0.74rem;
  white-space: nowrap;
}

.article-title {
  margin: 0.85rem 0 0.85rem;
  font-size: clamp(1.9rem, 4.4vw, 2.75rem);
  line-height: 1.14;
  letter-spacing: -0.028em;
}

.article-excerpt {
  margin: 0 0 1.3rem;
  font-family: 'Source Serif 4', Georgia, 'Times New Roman', serif;
  font-size: 18px;
  color: var(--text-secondary);
  line-height: 1.7;
}

.article-cover {
  margin-bottom: 2rem;
}

.article-cover-frame {
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
  aspect-ratio: 16 / 9;
}

.article-shell {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.25rem;
  align-items: start;
}

.article-main {
  min-width: 0;
}

/* Table of Contents */
.toc-mobile {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  padding: 0.85rem 1rem;
  margin-bottom: 1.6rem;
}

.toc-mobile summary {
  font-family: 'Inter', sans-serif;
  font-weight: 700;
  font-size: 0.78rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toc-mobile summary::after {
  content: '+';
  font-size: 1.1rem;
  color: var(--accent);
}

.toc-mobile[open] summary::after {
  content: '−';
}

.toc-desktop {
  display: none;
  align-self: stretch;
}

.toc-card {
  position: sticky;
  top: 5rem;
  border-top: 1px solid var(--border-strong);
  padding-top: 1rem;
}

.toc-heading {
  margin: 0 0 0.75rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.toc-list {
  list-style: none;
  margin: 0.65rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  border-left: 1px solid var(--border-subtle);
}

.toc-link {
  display: block;
  padding: 0.28rem 0 0.28rem 0.85rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  line-height: 1.42;
  color: var(--text-muted);
  border-left: 2px solid transparent;
  margin-left: -1px;
}

.toc-item-h3 .toc-link {
  padding-left: 1.45rem;
  font-size: 0.8rem;
}

.toc-link:hover,
.toc-link.is-active {
  color: var(--accent);
  border-left-color: var(--accent);
}

/* Article Prose (Source Serif 4: 18px mobile, 20px desktop, 1.7 line-height, ~680px column) */
.prose {
  max-width: 680px;
  font-family: 'Source Serif 4', Georgia, 'Times New Roman', serif;
  font-size: 18px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.prose h2,
.prose h3,
.prose h4 {
  scroll-margin-top: 5rem;
  margin-top: 2.4rem;
  margin-bottom: 0.85rem;
}

.prose h2 {
  font-size: clamp(1.45rem, 2.4vw, 1.75rem);
  letter-spacing: -0.025em;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid var(--border-subtle);
}

.prose h3 {
  font-size: clamp(1.18rem, 2vw, 1.38rem);
  letter-spacing: -0.02em;
}

.heading-anchor {
  margin-right: 0.45rem;
  color: var(--accent);
  opacity: 0.45;
  font-weight: 600;
}

.prose h2:hover .heading-anchor,
.prose h3:hover .heading-anchor,
.heading-anchor:focus-visible {
  opacity: 1;
}

.prose p {
  margin: 0 0 1.35rem;
}

.prose strong {
  color: var(--text-primary);
  font-weight: 600;
}

.prose a:not(.heading-anchor) {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.prose ul,
.prose ol {
  margin: 0 0 1.4rem;
  padding-left: 1.45rem;
}

.prose li {
  margin-bottom: 0.5rem;
}

.prose blockquote {
  margin: 1.8rem 0;
  padding: 0.95rem 1.35rem;
  border-left: 3px solid var(--accent);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-style: italic;
  font-size: 1.18rem;
}

.prose blockquote p {
  margin: 0;
}

.prose code {
  font-size: 0.82em;
  padding: 0.12rem 0.35rem;
  background: var(--bg-surface-elevated);
  color: var(--accent);
}

.code-block {
  margin: 1.6rem 0;
  border: 1px solid var(--border-subtle);
  background: var(--bg-code);
  overflow: hidden;
}

.code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.42rem 0.9rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.code-lang {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #e4b6a4;
}

.code-block pre {
  margin: 0;
  padding: 1rem 1.15rem;
  overflow-x: auto;
  font-size: 0.84rem;
  line-height: 1.62;
  color: #f1eee8;
}

.code-block pre code {
  padding: 0;
  background: transparent;
  color: inherit;
}

/* Engagement Bar, Share Bar & Author Box */
.engagement-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
  margin-top: 2rem;
}

.share-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1.25rem;
  padding: 1rem 1.15rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.share-label {
  font-family: 'Inter', sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-right: 0.35rem;
}

.share-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0.4rem 0.85rem;
  border-radius: 4px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.share-btn:hover,
.is-engaged {
  border-color: var(--accent) !important;
  background: var(--accent-soft) !important;
  color: var(--accent) !important;
}

.author-box {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  margin-top: 2rem;
  padding: 1.4rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.author-box-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.author-box-top {
  display: flex;
  align-items: center;
  gap: 0.95rem;
}

.author-role {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: var(--accent);
  font-weight: 600;
  letter-spacing: 0.04em;
}

/* Directory, Search, Forms, Studio & Moderation */
.info-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.35rem;
}

.info-card,
.panel-card {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 1.35rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  box-shadow: var(--shadow-subtle);
}

.info-card:hover {
  border-color: var(--accent-border);
}

.search-panel {
  padding: 1.25rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  margin-bottom: 1.85rem;
}

.search-form {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
}

.input-field,
.select-field,
.textarea-field {
  width: 100%;
  padding: 0.62rem 0.85rem;
  border-radius: 2px;
  border: 1px solid var(--border-strong);
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-size: 0.92rem;
}

.input-field,
.select-field {
  min-height: 2.75rem;
}

.textarea-field {
  line-height: 1.62;
  resize: vertical;
}

.empty-state {
  padding: 2.5rem 1.5rem;
  text-align: center;
  border: 1px dashed var(--border-strong);
  background: var(--bg-surface);
}

.auth-card {
  max-width: 520px;
  margin: 2rem auto;
  padding: 2rem 1.6rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  box-shadow: var(--shadow-subtle);
}

.alert-box {
  padding: 0.85rem 1rem;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  font-family: 'Inter', sans-serif;
  font-size: 0.88rem;
  margin-bottom: 1rem;
}

.alert-success {
  border-left: 3px solid #15803d;
}

.alert-error {
  border-left: 3px solid #b91c1c;
}

.alert-info {
  border-left: 3px solid var(--accent);
}

.stack-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field-label {
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
  margin-bottom: 2rem;
}

.stat-card {
  padding: 1.1rem 1.2rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.stat-label {
  font-family: 'Inter', sans-serif;
  font-size: 0.72rem;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 600;
}

.stat-value {
  font-family: 'Inter', sans-serif;
  font-weight: 700;
  letter-spacing: -0.025em;
  font-size: 1.75rem;
  line-height: 1.1;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.5rem;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface-elevated);
  color: var(--text-secondary);
}

.status-published {
  border-color: rgba(21, 128, 61, 0.38);
  color: #15803d;
}
:root[data-theme="dark"] .status-published { color: #4ade80; }

.status-pending {
  border-color: var(--accent-border);
  color: var(--accent);
}

.status-rejected {
  border-color: rgba(185, 28, 28, 0.4);
  color: #b91c1c;
}
:root[data-theme="dark"] .status-rejected { color: #f87171; }

.badge-ai-assisted {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.52rem;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface-elevated);
  color: var(--text-secondary);
}

.studio-list,
.moderation-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.studio-row {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.2rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.studio-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.btn-danger {
  border-color: rgba(185, 28, 28, 0.45);
  color: #b91c1c;
}
:root[data-theme="dark"] .btn-danger { color: #f87171; }

.btn-admin-publish {
  border-color: rgba(21, 128, 61, 0.45);
  color: #15803d;
}
:root[data-theme="dark"] .btn-admin-publish { color: #4ade80; }

/* Markdown Editor */
.editor-topbar {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 1.35rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-subtle);
}

.editor-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}

.editor-meta-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.9rem;
  padding: 1.25rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  margin-bottom: 1.15rem;
}

.input-title {
  font-family: 'Inter', sans-serif;
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.editor-mode-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}

.editor-workspace {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

.editor-workspace[data-active-pane="write"] .editor-pane-preview { display: none; }
.editor-workspace[data-active-pane="preview"] .editor-pane-write { display: none; }

.editor-pane {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
}

.md-toolbar,
.preview-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding: 0.55rem 0.8rem;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
  font-family: 'Inter', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
}

.md-toolbar { justify-content: flex-start; }

.md-tool-btn {
  min-width: 2.5rem;
  min-height: 2.5rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 0.8rem;
  cursor: pointer;
}

.md-tool-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.editor-textarea {
  width: 100%;
  min-height: 440px;
  padding: 1rem 1.15rem;
  border: none;
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-size: 0.9rem;
  line-height: 1.65;
  resize: vertical;
}

.editor-textarea:focus { outline: none; }

.preview-canvas {
  padding: 1.2rem 1.35rem;
  max-width: none;
  min-height: 440px;
}

.moderation-controls {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

/* Comments */
.comments-section {
  margin-top: 2.5rem;
}

.comment-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-bottom: 1.35rem;
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.comment-card {
  padding: 1.1rem 1.2rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.comment-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  margin-bottom: 0.55rem;
}

.comment-body {
  color: var(--text-secondary);
  font-size: 1rem;
  line-height: 1.65;
}

.comment-body p { margin: 0 0 0.6rem; }
.comment-body p:last-child { margin-bottom: 0; }
.comment-body a { color: var(--accent); text-decoration: underline; }

.link-danger-btn {
  background: none;
  border: none;
  color: #b91c1c;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
:root[data-theme="dark"] .link-danger-btn { color: #f87171; }
.link-danger-btn:hover { text-decoration: underline; }

/* Reusable Adsterra Banner & Native Slots (CLS-safe, never overlaps content) */
.ad-slot {
  position: relative;
  z-index: 0;
  isolation: isolate;
  contain: layout style;
  width: 100%;
  max-width: 100%;
  margin-block: 1.75rem;
  padding: 0.7rem 0.85rem 0.85rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  overflow: hidden;
  text-align: center;
}

.sidebar-rail .ad-slot {
  margin-block: 0;
  padding: 0.65rem;
}

.ad-slot-label {
  display: block;
  margin-bottom: 0.5rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.66rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.ad-slot-frame {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 100%;
  overflow: hidden;
}

/* Reserved heights prevent Cumulative Layout Shift (CLS) when async ad scripts load */
.ad-frame--leaderboard {
  min-height: 60px;
}

.ad-frame--rectangle {
  min-height: 250px;
  max-width: 300px;
  margin-inline: auto;
}

.ad-frame--native {
  min-height: 180px;
  align-items: stretch;
  text-align: left;
}

.ad-slot-frame iframe,
.ad-slot-frame img,
.ad-slot-frame ins,
.ad-slot-frame > div {
  max-width: 100% !important;
  position: relative !important;
}

@media (min-width: 768px) {
  .ad-frame--leaderboard {
    min-height: 96px;
  }
  .ad-frame--native {
    min-height: 220px;
  }
}

/* Compact Moderation Page Bar & Settings Drawers */
.moderation-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem 1.25rem;
  padding-bottom: 1rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--border-subtle);
}

.moderation-title {
  margin: 0;
  font-size: 1.55rem;
  letter-spacing: -0.025em;
}

.admin-settings-group {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-top: 2.25rem;
}

.admin-drawer {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  padding: 0.9rem 1.15rem;
}

.admin-drawer summary {
  font-family: 'Inter', sans-serif;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 2.25rem;
}

.admin-drawer summary::-webkit-details-marker {
  display: none;
}

.admin-drawer summary::after {
  content: '+';
  color: var(--accent);
  font-size: 1.2rem;
  font-weight: 600;
}

.admin-drawer[open] summary::after {
  content: '−';
}

.admin-drawer-body {
  padding-top: 1rem;
  margin-top: 0.75rem;
  border-top: 1px solid var(--border-subtle);
}

/* Unsplash Attribution, In-Article Figures & Moderation Image Picker */
.cover-credit a {
  color: var(--text-secondary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.cover-credit a:hover {
  color: var(--accent);
}

.article-inline-figure {
  margin: 2rem 0;
  padding: 0;
}

.article-inline-figure img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 520px;
  object-fit: cover;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
}

.article-inline-figure figcaption {
  margin-top: 0.5rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.article-inline-figure figcaption a {
  color: var(--text-secondary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.article-inline-figure figcaption a:hover {
  color: var(--accent);
}

.admin-article-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.mod-images-box {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.95rem 1rem;
  margin-bottom: 0.9rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-canvas);
}

.mod-images-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
}

.mod-images-label {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.mod-images-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.mod-image-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.85rem;
}

.mod-image-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.65rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  min-width: 0;
}

.mod-image-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.mod-image-slot-tag {
  font-family: 'Inter', sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.mod-image-thumb {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-elevated);
}

.mod-image-alt {
  display: block;
  margin-top: 0.25rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.72rem;
  color: var(--text-muted);
  line-height: 1.35;
}

.mod-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2rem;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.74rem;
  font-weight: 500;
  cursor: pointer;
}

.mod-mini-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.mod-mini-danger {
  border-color: rgba(185, 28, 28, 0.45);
  color: #b91c1c;
}
:root[data-theme="dark"] .mod-mini-danger { color: #f87171; }

.mod-picker-panel {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 0.85rem;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
}

.mod-picker-panel[hidden] {
  display: none;
}

.mod-picker-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.mod-picker-mode {
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-primary);
}

.mod-picker-search {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.5rem;
}

.mod-picker-results {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
  gap: 0.75rem;
}

.mod-picker-item {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.5rem;
  border: 1px solid var(--border-subtle);
  background: var(--bg-canvas);
}

.mod-picker-thumb {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  background: var(--bg-surface-elevated);
}

.mod-picker-use-btn {
  margin-top: auto;
  width: 100%;
  min-height: 2.2rem;
  font-size: 0.78rem;
  padding: 0.35rem 0.6rem;
}

/* Footer */
.site-footer {
  border-top: 1px solid var(--border-strong);
  background: var(--bg-surface);
  padding-block: 3rem 2.25rem;
  margin-top: auto;
}

.footer-tagline {
  margin: 0.75rem 0 0;
  max-width: 38ch;
  color: var(--text-muted);
  font-size: 0.96rem;
  line-height: 1.6;
}

.footer-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2rem;
  margin-bottom: 2.25rem;
}

.footer-heading {
  margin: 0 0 0.8rem;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-primary);
}

.footer-links {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.86rem;
  color: var(--text-secondary);
}

.footer-links a:hover {
  color: var(--accent);
}

.footer-bottom {
  padding-top: 1.25rem;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.78rem;
  color: var(--text-muted);
}

/* Mobile-First Responsive Breakpoints */
@media (min-width: 640px) {
  .container { padding-inline: 1.75rem; }
  .brand-wordmark { font-size: 1.55rem; letter-spacing: 0.12em; }
  .theme-label { display: inline; }
  .featured-hero-overlay { padding: 2.25rem 2.5rem; }
  .editorial-entry {
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 1.65rem;
    align-items: start;
  }
  .post-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .info-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .form-row-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stat-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .editor-meta-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .search-form { grid-template-columns: 2fr 1fr 1fr auto; }
  .studio-row {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .footer-grid { grid-template-columns: 2fr 1fr 1fr; }
  .footer-bottom {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
  }
}

@media (min-width: 768px) {
  .nav-desktop { display: flex; }
  .mobile-menu-btn { display: none; }
  .nav-mobile { display: none !important; }
  .profile-menu,
  .header-signin-link { display: inline-flex; }
}

@media (min-width: 960px) {
  .featured-hero-frame { aspect-ratio: 21 / 10; }
  .magazine-grid {
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 3.5rem;
  }
  .sidebar-rail {
    padding-top: 0;
    border-top: none;
    padding-left: 2rem;
    border-left: 1px solid var(--border-subtle);
  }
  .post-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .article-shell {
    grid-template-columns: minmax(0, 680px) 250px;
    justify-content: space-between;
    gap: 3.25rem;
  }
  .toc-mobile { display: none; }
  .toc-desktop { display: block; }
  .prose,
  .article-excerpt,
  .editorial-entry-excerpt {
    font-size: 20px;
    line-height: 1.7;
  }
  .editor-topbar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .editor-mode-tabs { display: none; }
  .editor-workspace { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .editor-workspace[data-active-pane="write"] .editor-pane-preview,
  .editor-workspace[data-active-pane="preview"] .editor-pane-write { display: flex; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
`;
