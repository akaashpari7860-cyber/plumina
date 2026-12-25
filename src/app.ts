import { Hono } from 'hono';
import { SITE } from './config/site';
import { sessionMiddleware } from './lib/auth';
import { homeHandler } from './routes/home';
import { articleHandler } from './routes/article';
import { categoriesIndexHandler, categoryDetailHandler } from './routes/category';
import { authorDetailHandler, authorsIndexHandler } from './routes/author';
import { searchHandler, tagDetailHandler } from './routes/search';
import { faviconHandler, ogImageHandler, robotsHandler, rssHandler, sitemapHandler } from './routes/feeds';
import { notFoundHandler } from './routes/not-found';
import {
  devTestLoginHandler,
  googleAuthCallbackHandler,
  googleAuthStartHandler,
  loginPageHandler,
  logoutHandler,
} from './routes/auth';
import { aboutPageHandler, contactGetHandler, contactPostHandler, privacyPageHandler, termsPageHandler } from './routes/pages';
import { bookmarksPageHandler, profileSettingsGetHandler, profileSettingsPostHandler } from './routes/profile';
import {
  autosavePostApiHandler,
  deletePostApiHandler,
  markdownPreviewApiHandler,
  savePostApiHandler,
  studioDashboardHandler,
  studioEditPostHandler,
  studioNewPostHandler,
} from './routes/studio';
import {
  addApprovedFeedApiHandler,
  adminModerationPageHandler,
  approvePostApiHandler,
  deleteApprovedFeedApiHandler,
  fetchPostImageApiHandler,
  rejectPostApiHandler,
  removePostImageApiHandler,
  runDailyCuratorApiHandler,
  searchPostUnsplashApiHandler,
  selectPostImageApiHandler,
  toggleApprovedFeedApiHandler,
  updateAdSlotApiHandler,
} from './routes/admin';
import {
  createCommentApiHandler,
  deleteCommentApiHandler,
  toggleBookmarkApiHandler,
  toggleFollowApiHandler,
  toggleLikeApiHandler,
} from './routes/community';
import type { AppBindings, AppVariables } from './types/app';

export function createApp() {
  const app = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

  // Security headers middleware
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('X-Frame-Options', 'SAMEORIGIN');
  });

  // Load authenticated user session & CSRF token from D1
  app.use('*', sessionMiddleware);

  // Public Milestone 1 pages
  app.get('/', homeHandler);
  app.get('/articles/:slug', articleHandler);
  app.get('/categories', categoriesIndexHandler);
  app.get('/categories/:slug', categoryDetailHandler);
  app.get('/authors', authorsIndexHandler);
  app.get('/authors/:slug', authorDetailHandler);
  app.get('/search', searchHandler);
  app.get('/tags/:slug', tagDetailHandler);
  app.get('/about', aboutPageHandler);
  app.get('/contact', contactGetHandler);
  app.post('/contact', contactPostHandler);
  app.get('/privacy', privacyPageHandler);
  app.get('/terms', termsPageHandler);

  // Google Sign-In & Auth routes (Milestone 2)
  app.get('/login', loginPageHandler);
  app.get('/auth/google', googleAuthStartHandler);
  app.get('/auth/google/callback', googleAuthCallbackHandler);
  app.post('/auth/logout', logoutHandler);
  app.post('/auth/dev-login', devTestLoginHandler);

  // Profiles, Bookmarks & Following (Milestone 2)
  app.get('/profile/settings', profileSettingsGetHandler);
  app.post('/profile/settings', profileSettingsPostHandler);
  app.get('/bookmarks', bookmarksPageHandler);

  // Studio & Markdown Editor (Milestone 2)
  app.get('/studio', studioDashboardHandler);
  app.get('/studio/posts/new', studioNewPostHandler);
  app.get('/studio/posts/:id', studioEditPostHandler);

  // Admin Moderation Queue (Admin only — server-enforced)
  app.get('/admin/moderation', adminModerationPageHandler);

  // Authenticated & Rate-Limited APIs
  app.post('/api/posts/autosave', autosavePostApiHandler);
  app.post('/api/posts/save', savePostApiHandler);
  app.delete('/api/posts/:id', deletePostApiHandler);
  app.post('/api/markdown/preview', markdownPreviewApiHandler);

  app.post('/api/admin/posts/:id/approve', approvePostApiHandler);
  app.post('/api/admin/posts/:id/reject', rejectPostApiHandler);
  app.post('/api/admin/posts/:id/images/search', searchPostUnsplashApiHandler);
  app.post('/api/admin/posts/:id/images/fetch', fetchPostImageApiHandler);
  app.post('/api/admin/posts/:id/images/select', selectPostImageApiHandler);
  app.post('/api/admin/posts/:id/images/remove', removePostImageApiHandler);
  app.post('/api/admin/cron/run', runDailyCuratorApiHandler);
  app.post('/api/admin/feeds', addApprovedFeedApiHandler);
  app.post('/api/admin/feeds/:id/toggle', toggleApprovedFeedApiHandler);
  app.delete('/api/admin/feeds/:id', deleteApprovedFeedApiHandler);
  app.post('/api/admin/ad-slots/:slotKey', updateAdSlotApiHandler);

  app.post('/api/posts/:id/like', toggleLikeApiHandler);
  app.post('/api/posts/:id/bookmark', toggleBookmarkApiHandler);
  app.post('/api/authors/:id/follow', toggleFollowApiHandler);
  app.post('/api/posts/:id/comments', createCommentApiHandler);
  app.delete('/api/comments/:id', deleteCommentApiHandler);

  // SEO, feeds & SVG assets
  app.get('/sitemap.xml', sitemapHandler);
  app.get('/rss.xml', rssHandler);
  app.get('/robots.txt', robotsHandler);
  app.get('/favicon.svg', faviconHandler);
  app.get('/og/:slug', ogImageHandler);

  // Health endpoint
  app.get('/health', (c) => c.json({ status: 'ok', service: SITE.name }));

  // Styled 404
  app.notFound(notFoundHandler);

  // Structured JSON error logging
  app.onError((err, c) => {
    console.error(
      JSON.stringify({
        level: 'error',
        service: SITE.name,
        message: 'unhandled_request_error',
        path: new URL(c.req.url).pathname,
        error: err.message,
      })
    );
    return c.text(`Internal Server Error — ${SITE.name}`, 500);
  });

  return app;
}

export const app = createApp();
