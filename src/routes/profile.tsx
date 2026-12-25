import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { verifyCsrf } from '../lib/auth';
import { enforceRateLimit } from '../lib/rate-limit';
import type { AppContext } from '../types/app';

export async function profileSettingsGetHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.redirect('/login?next=/profile/settings');
  }

  const repo = new PluminaRepository(c.env.DB);
  const [categories, pendingCount, followState] = await Promise.all([
    repo.listCategories(),
    user.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
    repo.getAuthorFollowState(user.id, user.id),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const saved = c.req.query('saved') === '1';

  const seo = {
    title: `Profile Settings | ${SITE.name}`,
    description: `Manage your public ${SITE.name} author profile.`,
    canonicalUrl: `${siteUrl}/profile/settings`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/profile/settings"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Account &amp; Profile</span>
        </div>
        <h1 class="page-title">Profile Settings</h1>
        <p class="page-subtitle">
          Customize how your profile appears on articles, comments, and{' '}
          <a href={`/authors/${user.slug}`} class="section-link">
            /authors/{user.slug}
          </a>
          .
        </p>
      </section>

      {saved && (
        <div class="alert-box alert-success" role="status" style="margin-bottom:1.25rem;">
          Profile updated cleanly.
        </div>
      )}

      <div class="studio-grid">
        <section class="panel-card">
          <div class="author-box-top" style="margin-bottom:1.25rem;">
            <Avatar name={user.name} color={user.avatar_color} url={user.avatar_url} size="lg" />
            <div>
              <h2 style="margin:0; font-size:1.3rem;">{user.name}</h2>
              <div class="author-role">
                {user.title} • <span class="status-pill status-published">{user.role}</span>
              </div>
              <div class="meta-row" style="margin-top:0.3rem;">
                <span>{followState.followerCount} followers</span>
                <span>•</span>
                <span>{followState.followingCount} following</span>
              </div>
            </div>
          </div>

          <form method="post" action="/profile/settings" class="stack-form">
            <input type="hidden" name="_csrf" value={c.get('csrfToken') ?? ''} />

            <div class="form-row-2">
              <label class="field-group">
                <span class="field-label">Display Name</span>
                <input type="text" name="name" value={user.name} required maxlength={80} class="input-field" />
              </label>

              <label class="field-group">
                <span class="field-label">Headline / Role</span>
                <input
                  type="text"
                  name="title"
                  value={user.title}
                  maxlength={80}
                  placeholder="e.g. Systems Writer"
                  class="input-field"
                />
              </label>
            </div>

            <label class="field-group">
              <span class="field-label">Bio (plain text, up to 600 characters)</span>
              <textarea name="bio" rows={4} maxlength={600} class="textarea-field">
                {user.bio}
              </textarea>
            </label>

            <div class="form-row-2">
              <label class="field-group">
                <span class="field-label">Location</span>
                <input
                  type="text"
                  name="location"
                  value={user.location}
                  maxlength={80}
                  placeholder="e.g. Bengaluru, IN"
                  class="input-field"
                />
              </label>

              <label class="field-group">
                <span class="field-label">Avatar Accent Color</span>
                <input type="color" name="avatar_color" value={user.avatar_color} class="input-field" style="padding:0.25rem;" />
              </label>
            </div>

            <div class="form-row-2">
              <label class="field-group">
                <span class="field-label">Avatar Image URL (https:// only)</span>
                <input
                  type="url"
                  name="avatar_url"
                  value={user.avatar_url ?? ''}
                  maxlength={300}
                  placeholder="https://..."
                  class="input-field"
                />
              </label>

              <label class="field-group">
                <span class="field-label">Website URL (https:// only)</span>
                <input
                  type="url"
                  name="website_url"
                  value={user.website_url ?? ''}
                  maxlength={300}
                  placeholder="https://yoursite.dev"
                  class="input-field"
                />
              </label>
            </div>

            <div class="form-row-2">
              <label class="field-group">
                <span class="field-label">X Handle (without @)</span>
                <input
                  type="text"
                  name="x_handle"
                  value={user.x_handle}
                  maxlength={40}
                  placeholder="handle"
                  class="input-field"
                />
              </label>

              <label class="field-group">
                <span class="field-label">GitHub Handle</span>
                <input
                  type="text"
                  name="github_handle"
                  value={user.github_handle}
                  maxlength={40}
                  placeholder="username"
                  class="input-field"
                />
              </label>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:0.75rem; margin-top:0.5rem;">
              <button type="submit" class="primary-btn">
                Save Profile
              </button>
              <a href={`/authors/${user.slug}`} class="icon-btn" style="padding-inline:1rem;">
                View Public Profile
              </a>
            </div>
          </form>
        </section>
      </div>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function profileSettingsPostHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'unauthorized' }, 401);
  }

  const limited = await enforceRateLimit(c, 'profile_update', `user:${user.id}`);
  if (limited) return limited;

  const form = await c.req.parseBody();
  const csrf = typeof form._csrf === 'string' ? form._csrf : undefined;
  if (!(await verifyCsrf(c, csrf))) {
    return c.text('Invalid CSRF token.', 403);
  }

  const repo = new PluminaRepository(c.env.DB);
  await repo.updateAuthorProfile(user.id, {
    name: String(form.name ?? user.name),
    title: String(form.title ?? ''),
    bio: String(form.bio ?? ''),
    location: String(form.location ?? ''),
    avatar_color: String(form.avatar_color ?? user.avatar_color),
    avatar_url: typeof form.avatar_url === 'string' ? form.avatar_url : null,
    website_url: typeof form.website_url === 'string' ? form.website_url : null,
    x_handle: String(form.x_handle ?? ''),
    github_handle: String(form.github_handle ?? ''),
  });

  return c.redirect('/profile/settings?saved=1');
}

export async function bookmarksPageHandler(c: AppContext) {
  const user = c.get('user');
  if (!user) {
    return c.redirect('/login?next=/bookmarks');
  }

  const repo = new PluminaRepository(c.env.DB);
  const [categories, bookmarks, followingPosts, pendingCount] = await Promise.all([
    repo.listCategories(),
    repo.listBookmarkedPosts(user.id),
    repo.listFollowingFeed(user.id, 12),
    user.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const seo = {
    title: `Saved & Following | ${SITE.name}`,
    description: `Your bookmarked articles and followed writers on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/bookmarks`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, nofollow',
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/bookmarks"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Reading List</span>
        </div>
        <h1 class="page-title">Saved &amp; Following</h1>
        <p class="page-subtitle">Your bookmarked Plumina essays and latest dispatches from authors you follow.</p>
      </section>

      <section aria-labelledby="saved-heading" style="margin-bottom:2.75rem;">
        <div class="section-heading-row">
          <h2 id="saved-heading" class="section-heading">
            Bookmarked Articles ({bookmarks.length})
          </h2>
        </div>
        {bookmarks.length > 0 ? (
          <div class="post-grid">
            {bookmarks.map((post) => (
              <PostCard post={post} />
            ))}
          </div>
        ) : (
          <div class="empty-state">
            <p class="page-subtitle" style="margin:0 auto 1rem;">
              You haven&apos;t bookmarked any articles yet.
            </p>
            <a href="/" class="primary-btn">
              Browse Plumina Home
            </a>
          </div>
        )}
      </section>

      <section aria-labelledby="following-heading">
        <div class="section-heading-row">
          <h2 id="following-heading" class="section-heading">
            From Authors You Follow ({followingPosts.length})
          </h2>
          <a href="/authors" class="section-link">
            Discover authors →
          </a>
        </div>
        {followingPosts.length > 0 ? (
          <div class="post-grid">
            {followingPosts.map((post) => (
              <PostCard post={post} />
            ))}
          </div>
        ) : (
          <div class="empty-state">
            <p class="page-subtitle" style="margin:0 auto;">
              Follow writers on their author pages to see their newest articles here.
            </p>
          </div>
        )}
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
