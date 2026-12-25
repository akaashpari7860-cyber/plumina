import { PluminaRepository } from '../db/repository';
import { requireAuthApi, verifyCsrf } from '../lib/auth';
import { enforceRateLimit } from '../lib/rate-limit';
import { renderSafeCommentHtml } from '../lib/sanitize';
import type { AppContext } from '../types/app';

export async function toggleLikeApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'reaction', `user:${auth.id}`);
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post || post.status !== 'published') {
    return c.json({ error: 'not_found', message: 'Published article not found.' }, 404);
  }

  const result = await repo.togglePostLike(post.id, auth.id);
  return c.json({ ok: true, ...result });
}

export async function toggleBookmarkApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'reaction', `user:${auth.id}`);
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post || post.status !== 'published') {
    return c.json({ error: 'not_found', message: 'Published article not found.' }, 404);
  }

  const result = await repo.togglePostBookmark(post.id, auth.id);
  return c.json({ ok: true, ...result });
}

export async function toggleFollowApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'reaction', `user:${auth.id}`);
  if (limited) return limited;

  const authorId = c.req.param('id') ?? '';
  if (authorId === auth.id) {
    return c.json({ error: 'cannot_follow_self', message: 'You cannot follow yourself.' }, 400);
  }

  const repo = new PluminaRepository(c.env.DB);
  const target = await repo.getAuthorById(authorId);
  if (!target) {
    return c.json({ error: 'not_found', message: 'Author not found.' }, 404);
  }

  const result = await repo.toggleAuthorFollow(auth.id, target.id);
  return c.json({ ok: true, ...result });
}

export async function createCommentApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  const contentType = c.req.header('content-type') ?? '';
  let bodyText = '';
  let formCsrf: string | undefined;

  if (contentType.includes('application/json')) {
    const payload = (await c.req.json().catch(() => ({}))) as { body?: string; _csrf?: string };
    bodyText = typeof payload.body === 'string' ? payload.body : '';
    formCsrf = payload._csrf;
  } else {
    const form = await c.req.parseBody();
    bodyText = typeof form.body === 'string' ? form.body : '';
    formCsrf = typeof form._csrf === 'string' ? form._csrf : undefined;
  }

  if (!(await verifyCsrf(c, formCsrf))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'comment', `user:${auth.id}`);
  if (limited) return limited;

  const postId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const post = await repo.getPostById(postId);
  if (!post || post.status !== 'published') {
    return c.json({ error: 'not_found', message: 'Published article not found.' }, 404);
  }

  const { bodyMd, bodyHtml } = renderSafeCommentHtml(bodyText);
  if (bodyMd.length < 2) {
    return c.json({ error: 'invalid_comment', message: 'Comment must be at least 2 characters.' }, 400);
  }

  const comment = await repo.createComment({
    postId: post.id,
    authorId: auth.id,
    bodyMd,
    bodyHtml,
  });

  if (contentType.includes('application/json')) {
    return c.json({ ok: true, comment }, 201);
  }
  return c.redirect(`/articles/${post.slug}#comments`);
}

export async function deleteCommentApiHandler(c: AppContext) {
  const auth = requireAuthApi(c);
  if (auth instanceof Response) return auth;

  if (!(await verifyCsrf(c))) {
    return c.json({ error: 'invalid_csrf', message: 'Invalid CSRF token.' }, 403);
  }

  const limited = await enforceRateLimit(c, 'comment', `user:${auth.id}`);
  if (limited) return limited;

  const commentId = c.req.param('id') ?? '';
  const repo = new PluminaRepository(c.env.DB);
  const existing = await repo.getCommentById(commentId);
  if (!existing) {
    return c.json({ error: 'not_found', message: 'Comment not found.' }, 404);
  }

  // Server-enforced permission check: only comment author or admin can delete
  if (existing.author_id !== auth.id && auth.role !== 'admin') {
    return c.json({ error: 'forbidden', message: 'You can only delete your own comments.' }, 403);
  }

  await repo.deleteComment(existing.id);
  return c.json({ ok: true, deletedId: existing.id });
}
