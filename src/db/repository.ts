import { isValidAdSlotKey, type AdSlotConfig, type AdSlotKey, type AdSlotMap } from '../lib/ads';
import { isBlockedSourceDomain } from '../lib/dedupe';
import { estimateReadingTime } from '../lib/reading-time';
import type { ApprovedFeed } from '../lib/sources';
import {
  sanitizeCoverTheme,
  sanitizeHandle,
  sanitizeHexColor,
  sanitizeHttpUrl,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeSlug,
  type SanitizedTag,
} from '../lib/sanitize';
import type { SessionUser } from '../types/app';
import type {
  Author,
  AuthorFollowState,
  Category,
  CommentItem,
  PostDetail,
  PostEngagement,
  PostStatus,
  PostSummary,
  SearchQuery,
  SearchResult,
  Tag,
} from './types';

interface PostJoinRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content_md?: string;
  cover_theme: string;
  cover_image_url?: string | null;
  cover_image_credit?: string | null;
  cover_image_alt?: string | null;
  cover_image_author_name?: string | null;
  cover_image_author_url?: string | null;
  cover_image_unsplash_id?: string | null;
  cover_image_download_location?: string | null;
  status: PostStatus;
  featured: number;
  reading_time_minutes: number;
  word_count: number;
  seo_title: string | null;
  seo_description: string | null;
  ai_assisted?: number;
  source_url?: string | null;
  source_name?: string | null;
  moderation_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_id: string;
  author_slug: string;
  author_name: string;
  author_title: string;
  author_bio: string;
  author_avatar_color: string;
  author_avatar_url: string | null;
  author_website_url: string | null;
  author_role: 'admin' | 'editor' | 'writer';
  category_id: string;
  category_slug: string;
  category_name: string;
  category_accent_color: string;
  like_count?: number;
  comment_count?: number;
  bookmark_count?: number;
}

interface PostTagRow {
  post_id: string;
  id: string;
  slug: string;
  name: string;
}

interface CommentJoinRow {
  id: string;
  post_id: string;
  body_md: string;
  body_html: string;
  created_at: string;
  author_id: string;
  author_slug: string;
  author_name: string;
  author_title: string;
  author_avatar_color: string;
  author_avatar_url: string | null;
  author_role: 'admin' | 'editor' | 'writer';
}

const POST_SUMMARY_SELECT = `
  p.id, p.slug, p.title, p.excerpt, p.cover_theme, p.cover_image_url, p.cover_image_credit,
  p.cover_image_alt, p.cover_image_author_name, p.cover_image_author_url,
  p.cover_image_unsplash_id, p.cover_image_download_location,
  p.status, p.featured,
  p.reading_time_minutes, p.word_count, p.seo_title, p.seo_description,
  p.ai_assisted, p.source_url, p.source_name,
  p.moderation_note, p.reviewed_by, p.reviewed_at,
  p.published_at, p.created_at, p.updated_at,
  a.id AS author_id, a.slug AS author_slug, a.name AS author_name,
  a.title AS author_title, a.bio AS author_bio, a.avatar_color AS author_avatar_color,
  a.avatar_url AS author_avatar_url, a.website_url AS author_website_url, a.role AS author_role,
  c.id AS category_id, c.slug AS category_slug, c.name AS category_name,
  c.accent_color AS category_accent_color,
  (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id) AS like_count,
  (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.id AND cm.status = 'visible') AS comment_count,
  (SELECT COUNT(*) FROM post_bookmarks pb WHERE pb.post_id = p.id) AS bookmark_count
`;

function mapRowToPostSummary(row: PostJoinRow, tagsByPost: Map<string, Tag[]>): PostSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    cover_theme: row.cover_theme,
    cover_image_url: row.cover_image_url ?? null,
    cover_image_credit: row.cover_image_credit ?? '',
    cover_image_alt: row.cover_image_alt ?? '',
    cover_image_author_name: row.cover_image_author_name ?? '',
    cover_image_author_url: row.cover_image_author_url ?? '',
    cover_image_unsplash_id: row.cover_image_unsplash_id ?? '',
    cover_image_download_location: row.cover_image_download_location ?? '',
    status: row.status,
    featured: row.featured,
    reading_time_minutes: row.reading_time_minutes,
    word_count: row.word_count,
    seo_title: row.seo_title,
    seo_description: row.seo_description,
    ai_assisted: Number(row.ai_assisted ?? 0),
    source_url: row.source_url ?? null,
    source_name: row.source_name ?? '',
    moderation_note: row.moderation_note ?? '',
    reviewed_by: row.reviewed_by ?? null,
    reviewed_at: row.reviewed_at ?? null,
    published_at: row.published_at ?? row.updated_at ?? row.created_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: {
      id: row.author_id,
      slug: row.author_slug,
      name: row.author_name,
      title: row.author_title,
      bio: row.author_bio,
      avatar_color: row.author_avatar_color,
      avatar_url: row.author_avatar_url ?? null,
      website_url: row.author_website_url,
      role: row.author_role,
    },
    category: {
      id: row.category_id,
      slug: row.category_slug,
      name: row.category_name,
      accent_color: row.category_accent_color,
    },
    tags: tagsByPost.get(row.id) ?? [],
    like_count: Number(row.like_count ?? 0),
    comment_count: Number(row.comment_count ?? 0),
    bookmark_count: Number(row.bookmark_count ?? 0),
  };
}

const AVATAR_PALETTE = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

export class PluminaRepository {
  constructor(private readonly db: D1Database) {}

  private async loadTagsForPosts(postIds: string[]): Promise<Map<string, Tag[]>> {
    const map = new Map<string, Tag[]>();
    if (postIds.length === 0) return map;

    const placeholders = postIds.map(() => '?').join(', ');
    const sql = `
      SELECT pt.post_id, t.id, t.slug, t.name
      FROM post_tags pt
      JOIN tags t ON t.id = pt.tag_id
      WHERE pt.post_id IN (${placeholders})
      ORDER BY t.name ASC
    `;
    const { results } = await this.db
      .prepare(sql)
      .bind(...postIds)
      .all<PostTagRow>();

    for (const row of results) {
      const list = map.get(row.post_id) ?? [];
      list.push({ id: row.id, slug: row.slug, name: row.name });
      map.set(row.post_id, list);
    }
    return map;
  }

  private async hydrateSummaries(rows: PostJoinRow[]): Promise<PostSummary[]> {
    const tagsByPost = await this.loadTagsForPosts(rows.map((r) => r.id));
    return rows.map((row) => mapRowToPostSummary(row, tagsByPost));
  }

  // ---------- Public Reader Queries ----------

  async getFeaturedPost(): Promise<PostSummary | null> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.status = 'published'
      ORDER BY p.featured DESC, p.published_at DESC
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).first<PostJoinRow>();
    if (!row) return null;
    const [summary] = await this.hydrateSummaries([row]);
    return summary ?? null;
  }

  async listPopularPosts(limit = 4): Promise<PostSummary[]> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.status = 'published'
      ORDER BY (like_count * 2 + comment_count * 3 + bookmark_count) DESC, p.featured DESC, p.published_at DESC
      LIMIT ?
    `;
    const { results } = await this.db.prepare(sql).bind(limit).all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async listPublishedPosts(options?: {
    limit?: number;
    offset?: number;
    excludeId?: string;
    categorySlug?: string;
    authorSlug?: string;
    tagSlug?: string;
  }): Promise<PostSummary[]> {
    const conditions: string[] = ["p.status = 'published'"];
    const params: unknown[] = [];

    if (options?.excludeId) {
      conditions.push('p.id != ?');
      params.push(options.excludeId);
    }
    if (options?.categorySlug) {
      conditions.push('c.slug = ?');
      params.push(options.categorySlug);
    }
    if (options?.authorSlug) {
      conditions.push('a.slug = ?');
      params.push(options.authorSlug);
    }
    if (options?.tagSlug) {
      conditions.push(
        'EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id AND t.slug = ?)'
      );
      params.push(options.tagSlug);
    }

    const limit = Math.min(Math.max(options?.limit ?? 20, 1), 100);
    const offset = Math.max(options?.offset ?? 0, 0);

    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.published_at DESC
      LIMIT ? OFFSET ?
    `;

    const { results } = await this.db
      .prepare(sql)
      .bind(...params, limit, offset)
      .all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async getPublishedPostBySlug(slug: string): Promise<PostDetail | null> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}, p.content_md
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.slug = ? AND p.status = 'published'
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).bind(slug).first<PostJoinRow>();
    if (!row) return null;
    const tagsByPost = await this.loadTagsForPosts([row.id]);
    const summary = mapRowToPostSummary(row, tagsByPost);
    return {
      ...summary,
      content_md: row.content_md ?? '',
    };
  }

  async getPostById(postId: string): Promise<PostDetail | null> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}, p.content_md
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.id = ?
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).bind(postId).first<PostJoinRow>();
    if (!row) return null;
    const tagsByPost = await this.loadTagsForPosts([row.id]);
    const summary = mapRowToPostSummary(row, tagsByPost);
    return {
      ...summary,
      content_md: row.content_md ?? '',
    };
  }

  async getRelatedPosts(post: PostSummary, limit = 3): Promise<PostSummary[]> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT},
        (
          SELECT COUNT(*)
          FROM post_tags pt1
          JOIN post_tags pt2 ON pt1.tag_id = pt2.tag_id
          WHERE pt1.post_id = p.id AND pt2.post_id = ?
        ) AS shared_tags,
        CASE WHEN p.category_id = ? THEN 1 ELSE 0 END AS same_category
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.status = 'published' AND p.id != ?
      ORDER BY shared_tags DESC, same_category DESC, p.published_at DESC
      LIMIT ?
    `;
    const { results } = await this.db
      .prepare(sql)
      .bind(post.id, post.category.id, post.id, limit)
      .all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async searchPosts(query: SearchQuery): Promise<SearchResult> {
    const conditions: string[] = ["p.status = 'published'"];
    const params: unknown[] = [];

    const trimmedQ = query.q?.trim();
    if (trimmedQ) {
      const pattern = `%${trimmedQ.toLowerCase()}%`;
      conditions.push(`(
        LOWER(p.title) LIKE ?
        OR LOWER(p.excerpt) LIKE ?
        OR LOWER(p.content_md) LIKE ?
        OR LOWER(a.name) LIKE ?
        OR LOWER(c.name) LIKE ?
        OR EXISTS (
          SELECT 1 FROM post_tags pt
          JOIN tags t ON t.id = pt.tag_id
          WHERE pt.post_id = p.id AND (LOWER(t.name) LIKE ? OR LOWER(t.slug) LIKE ?)
        )
      )`);
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    if (query.category?.trim()) {
      conditions.push('c.slug = ?');
      params.push(query.category.trim());
    }

    if (query.tag?.trim()) {
      conditions.push(
        'EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id AND t.slug = ?)'
      );
      params.push(query.tag.trim());
    }

    const whereClause = conditions.join(' AND ');

    const countRow = await this.db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM posts p
         JOIN authors a ON a.id = p.author_id
         JOIN categories c ON c.id = p.category_id
         WHERE ${whereClause}`
      )
      .bind(...params)
      .first<{ total: number }>();

    const orderBy =
      query.sort === 'oldest'
        ? 'p.published_at ASC'
        : query.sort === 'reading_time'
          ? 'p.reading_time_minutes ASC, p.published_at DESC'
          : 'p.published_at DESC';

    const limit = Math.min(Math.max(query.limit ?? 24, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);

    const { results } = await this.db
      .prepare(
        `SELECT ${POST_SUMMARY_SELECT}
         FROM posts p
         JOIN authors a ON a.id = p.author_id
         JOIN categories c ON c.id = p.category_id
         WHERE ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, offset)
      .all<PostJoinRow>();

    return {
      posts: await this.hydrateSummaries(results),
      total: Number(countRow?.total ?? 0),
    };
  }

  async listCategories(): Promise<Category[]> {
    const sql = `
      SELECT c.id, c.slug, c.name, c.description, c.accent_color, c.sort_order,
        COUNT(p.id) AS post_count
      FROM categories c
      LEFT JOIN posts p ON p.category_id = c.id AND p.status = 'published'
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name ASC
    `;
    const { results } = await this.db.prepare(sql).all<Category>();
    return results.map((r) => ({ ...r, post_count: Number(r.post_count ?? 0) }));
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    const sql = `
      SELECT c.id, c.slug, c.name, c.description, c.accent_color, c.sort_order,
        COUNT(p.id) AS post_count
      FROM categories c
      LEFT JOIN posts p ON p.category_id = c.id AND p.status = 'published'
      WHERE c.slug = ?
      GROUP BY c.id
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).bind(slug).first<Category>();
    return row ? { ...row, post_count: Number(row.post_count ?? 0) } : null;
  }

  async getCategoryById(id: string): Promise<Category | null> {
    return this.db
      .prepare('SELECT id, slug, name, description, accent_color, sort_order FROM categories WHERE id = ? LIMIT 1')
      .bind(id)
      .first<Category>();
  }

  async listAuthors(): Promise<Author[]> {
    const sql = `
      SELECT a.id, a.slug, a.name, a.email, a.role, a.title, a.bio,
        a.avatar_color, a.avatar_url, a.location, a.website_url, a.x_handle, a.github_handle,
        a.created_at, a.updated_at,
        COUNT(p.id) AS post_count,
        COALESCE(SUM(p.reading_time_minutes), 0) AS total_reading_minutes,
        (SELECT COUNT(*) FROM author_follows af WHERE af.following_id = a.id) AS follower_count,
        (SELECT COUNT(*) FROM author_follows af WHERE af.follower_id = a.id) AS following_count
      FROM authors a
      LEFT JOIN posts p ON p.author_id = a.id AND p.status = 'published'
      GROUP BY a.id
      ORDER BY post_count DESC, follower_count DESC, a.name ASC
    `;
    const { results } = await this.db.prepare(sql).all<Author>();
    return results.map((r) => ({
      ...r,
      location: r.location ?? '',
      x_handle: r.x_handle ?? '',
      github_handle: r.github_handle ?? '',
      post_count: Number(r.post_count ?? 0),
      total_reading_minutes: Number(r.total_reading_minutes ?? 0),
      follower_count: Number(r.follower_count ?? 0),
      following_count: Number(r.following_count ?? 0),
    }));
  }

  async getAuthorBySlug(slug: string): Promise<Author | null> {
    const sql = `
      SELECT a.id, a.slug, a.name, a.email, a.role, a.title, a.bio,
        a.avatar_color, a.avatar_url, a.location, a.website_url, a.x_handle, a.github_handle,
        a.created_at, a.updated_at,
        COUNT(p.id) AS post_count,
        COALESCE(SUM(p.reading_time_minutes), 0) AS total_reading_minutes,
        (SELECT COUNT(*) FROM author_follows af WHERE af.following_id = a.id) AS follower_count,
        (SELECT COUNT(*) FROM author_follows af WHERE af.follower_id = a.id) AS following_count
      FROM authors a
      LEFT JOIN posts p ON p.author_id = a.id AND p.status = 'published'
      WHERE a.slug = ?
      GROUP BY a.id
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).bind(slug).first<Author>();
    return row
      ? {
          ...row,
          location: row.location ?? '',
          x_handle: row.x_handle ?? '',
          github_handle: row.github_handle ?? '',
          post_count: Number(row.post_count ?? 0),
          total_reading_minutes: Number(row.total_reading_minutes ?? 0),
          follower_count: Number(row.follower_count ?? 0),
          following_count: Number(row.following_count ?? 0),
        }
      : null;
  }

  async getAuthorById(id: string): Promise<Author | null> {
    return this.db
      .prepare(
        `SELECT id, slug, name, email, role, title, bio, avatar_color, avatar_url,
                location, website_url, x_handle, github_handle, created_at, updated_at
         FROM authors WHERE id = ? LIMIT 1`
      )
      .bind(id)
      .first<Author>();
  }

  async listTags(): Promise<Tag[]> {
    const sql = `
      SELECT t.id, t.slug, t.name, COUNT(p.id) AS post_count
      FROM tags t
      JOIN post_tags pt ON pt.tag_id = t.id
      JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
      GROUP BY t.id
      HAVING COUNT(p.id) > 0
      ORDER BY post_count DESC, t.name ASC
    `;
    const { results } = await this.db.prepare(sql).all<Tag>();
    return results.map((r) => ({ ...r, post_count: Number(r.post_count ?? 0) }));
  }

  async getTagBySlug(slug: string): Promise<Tag | null> {
    const sql = `
      SELECT t.id, t.slug, t.name, COUNT(p.id) AS post_count
      FROM tags t
      JOIN post_tags pt ON pt.tag_id = t.id
      JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
      WHERE t.slug = ?
      GROUP BY t.id
      HAVING COUNT(p.id) > 0
      LIMIT 1
    `;
    const row = await this.db.prepare(sql).bind(slug).first<Tag>();
    return row ? { ...row, post_count: Number(row.post_count ?? 0) } : null;
  }

  // ---------- Auth & Profile Management ----------

  private async ensureUniqueAuthorSlug(baseSlug: string): Promise<string> {
    let candidate = sanitizeSlug(baseSlug, 'writer');
    for (let i = 0; i < 20; i += 1) {
      const exists = await this.db.prepare('SELECT id FROM authors WHERE slug = ? LIMIT 1').bind(candidate).first();
      if (!exists) return candidate;
      candidate = `${sanitizeSlug(baseSlug, 'writer')}-${crypto.randomUUID().slice(0, 6)}`;
    }
    return `writer-${crypto.randomUUID().slice(0, 8)}`;
  }

  async upsertGoogleUser(params: {
    sub: string;
    email: string;
    name: string;
    picture?: string;
    isAdmin: boolean;
  }): Promise<SessionUser> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const safeName = sanitizePlainText(params.name || normalizedEmail.split('@')[0] || 'Plumina Writer', 80);
    const safePicture = sanitizeHttpUrl(params.picture);
    const now = new Date().toISOString();

    const existing = await this.db
      .prepare(
        `SELECT id, slug, name, email, role, title, bio, avatar_color, avatar_url,
                location, website_url, x_handle, github_handle, google_sub
         FROM authors
         WHERE google_sub = ? OR LOWER(email) = ?
         LIMIT 1`
      )
      .bind(params.sub, normalizedEmail)
      .first<SessionUser & { google_sub: string | null }>();

    if (existing) {
      // Promote to admin ONLY if server-verified email matches ADMIN_EMAIL; never downgrade existing admin
      const nextRole = params.isAdmin || existing.role === 'admin' ? 'admin' : existing.role;
      const nextAvatarUrl = existing.avatar_url ?? safePicture;
      await this.db
        .prepare(
          `UPDATE authors
           SET google_sub = ?, email = ?, role = ?, avatar_url = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(params.sub, normalizedEmail, nextRole, nextAvatarUrl, now, existing.id)
        .run();

      return {
        ...existing,
        email: normalizedEmail,
        role: nextRole,
        avatar_url: nextAvatarUrl,
        location: existing.location ?? '',
        x_handle: existing.x_handle ?? '',
        github_handle: existing.github_handle ?? '',
      };
    }

    const id = `auth_${crypto.randomUUID()}`;
    const slug = await this.ensureUniqueAuthorSlug(safeName);
    const role: 'admin' | 'writer' = params.isAdmin ? 'admin' : 'writer';
    const title = params.isAdmin ? 'Plumina Admin' : 'Plumina Contributor';
    const avatarColor = AVATAR_PALETTE[id.charCodeAt(5) % AVATAR_PALETTE.length] ?? '#06b6d4';

    await this.db
      .prepare(
        `INSERT INTO authors (
           id, slug, name, email, google_sub, role, title, bio, avatar_color, avatar_url,
           location, website_url, x_handle, github_handle, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, '', NULL, '', '', ?, ?)`
      )
      .bind(id, slug, safeName, normalizedEmail, params.sub, role, title, avatarColor, safePicture, now, now)
      .run();

    return {
      id,
      slug,
      name: safeName,
      email: normalizedEmail,
      role,
      title,
      bio: '',
      avatar_color: avatarColor,
      avatar_url: safePicture,
      location: '',
      website_url: null,
      x_handle: '',
      github_handle: '',
    };
  }

  async updateAuthorProfile(
    authorId: string,
    input: {
      name: string;
      title: string;
      bio: string;
      location: string;
      avatar_color: string;
      avatar_url: string | null;
      website_url: string | null;
      x_handle: string;
      github_handle: string;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `UPDATE authors
         SET name = ?, title = ?, bio = ?, location = ?,
             avatar_color = ?, avatar_url = ?, website_url = ?,
             x_handle = ?, github_handle = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        sanitizePlainText(input.name, 80) || 'Plumina Writer',
        sanitizePlainText(input.title, 80) || 'Contributor',
        sanitizeMultilineText(input.bio, 600),
        sanitizePlainText(input.location, 80),
        sanitizeHexColor(input.avatar_color, '#06b6d4'),
        sanitizeHttpUrl(input.avatar_url),
        sanitizeHttpUrl(input.website_url),
        sanitizeHandle(input.x_handle, 40),
        sanitizeHandle(input.github_handle, 40),
        now,
        authorId
      )
      .run();
  }

  // ---------- Studio & Moderation Post Operations ----------

  async listPostsByAuthorAllStatuses(authorId: string): Promise<PostSummary[]> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.author_id = ?
      ORDER BY p.updated_at DESC
      LIMIT 100
    `;
    const { results } = await this.db.prepare(sql).bind(authorId).all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async listModerationPosts(status?: 'pending' | 'rejected' | 'published'): Promise<PostDetail[]> {
    const whereClause = status ? 'WHERE p.status = ?' : "WHERE p.status IN ('pending', 'rejected', 'published')";
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}, p.content_md
      FROM posts p
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      ${whereClause}
      ORDER BY
        CASE p.status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END ASC,
        p.updated_at DESC
      LIMIT 60
    `;
    const stmt = status ? this.db.prepare(sql).bind(status) : this.db.prepare(sql);
    const { results } = await stmt.all<PostJoinRow>();
    const tagsByPost = await this.loadTagsForPosts(results.map((r) => r.id));
    return results.map((row) => ({
      ...mapRowToPostSummary(row, tagsByPost),
      content_md: row.content_md ?? '',
    }));
  }

  async countPendingPosts(): Promise<number> {
    const row = await this.db
      .prepare("SELECT COUNT(*) AS cnt FROM posts WHERE status = 'pending'")
      .first<{ cnt: number }>();
    return Number(row?.cnt ?? 0);
  }

  private async ensureUniquePostSlug(desired: string, excludePostId?: string): Promise<string> {
    const base = sanitizeSlug(desired, 'untitled-draft');
    let candidate = base;
    for (let i = 0; i < 20; i += 1) {
      const row = await this.db
        .prepare('SELECT id FROM posts WHERE slug = ? LIMIT 1')
        .bind(candidate)
        .first<{ id: string }>();
      if (!row || (excludePostId && row.id === excludePostId)) {
        return candidate;
      }
      candidate = `${base}-${crypto.randomUUID().slice(0, 6)}`;
    }
    return `${base}-${crypto.randomUUID().slice(0, 8)}`;
  }

  private async syncPostTags(postId: string, tags: SanitizedTag[]): Promise<void> {
    await this.db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId).run();
    for (const tag of tags) {
      const existing = await this.db
        .prepare('SELECT id FROM tags WHERE slug = ? LIMIT 1')
        .bind(tag.slug)
        .first<{ id: string }>();
      let tagId = existing?.id;
      if (!tagId) {
        tagId = `tag_${crypto.randomUUID().slice(0, 12)}`;
        await this.db
          .prepare('INSERT OR IGNORE INTO tags (id, slug, name) VALUES (?, ?, ?)')
          .bind(tagId, tag.slug, tag.name)
          .run();
        const inserted = await this.db
          .prepare('SELECT id FROM tags WHERE slug = ? LIMIT 1')
          .bind(tag.slug)
          .first<{ id: string }>();
        tagId = inserted?.id ?? tagId;
      }
      await this.db
        .prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)')
        .bind(postId, tagId)
        .run();
    }
  }

  /**
   * Server-enforced post create/update/autosave.
   * Non-admins can NEVER set status = 'published' or 'rejected'; submitting goes to 'pending'.
   */
  async savePost(params: {
    postId?: string;
    actor: SessionUser;
    title: string;
    slug?: string;
    excerpt: string;
    contentMd: string;
    categoryId: string;
    coverTheme: string;
    coverImageUrl?: string | null;
    coverImageCredit?: string;
    tags: SanitizedTag[];
    requestedAction: 'draft' | 'submit' | 'publish';
  }): Promise<{ post: PostDetail; created: boolean }> {
    const isAdmin = params.actor.role === 'admin';
    const now = new Date().toISOString();

    const safeTitle = sanitizePlainText(params.title, 160) || 'Untitled Draft';
    const safeContent = sanitizeMultilineText(params.contentMd, 60000);
    const safeExcerpt =
      sanitizePlainText(params.excerpt, 320) ||
      sanitizePlainText(safeContent.replace(/[#>*`_\-\[\]()]/g, ' '), 200) ||
      'Work in progress on Plumina.';
    const safeCover = sanitizeCoverTheme(params.coverTheme);
    const safeCoverImageUrl = sanitizeHttpUrl(params.coverImageUrl);
    const safeCoverImageCredit = safeCoverImageUrl ? sanitizePlainText(params.coverImageCredit ?? '', 160) : '';
    const stats = estimateReadingTime(safeContent);

    // Ensure category exists; fall back to first category if invalid
    let category = await this.getCategoryById(params.categoryId);
    if (!category) {
      const allCats = await this.listCategories();
      category = allCats[0] ?? null;
    }
    if (!category) {
      throw new Error('No categories available in database.');
    }

    // Enforce status transition strictly on the server
    let nextStatus: PostStatus;
    if (params.requestedAction === 'publish' && isAdmin) {
      nextStatus = 'published';
    } else if (params.requestedAction === 'submit' || (params.requestedAction === 'publish' && !isAdmin)) {
      // Any user submission (or non-admin attempting to publish) goes strictly to 'pending'
      nextStatus = 'pending';
    } else {
      nextStatus = 'draft';
    }

    if (params.postId) {
      const existing = await this.getPostById(params.postId);
      if (!existing) {
        throw new Error('POST_NOT_FOUND');
      }
      if (!isAdmin && existing.author.id !== params.actor.id) {
        throw new Error('FORBIDDEN');
      }

      const nextSlug = await this.ensureUniquePostSlug(params.slug || existing.slug || safeTitle, existing.id);
      const publishedAt =
        nextStatus === 'published'
          ? existing.status === 'published'
            ? existing.published_at
            : now
          : existing.status === 'published' && isAdmin
            ? existing.published_at
            : null;

      const coverUrlChanged = safeCoverImageUrl !== (existing.cover_image_url ?? null);
      const nextCoverAlt = coverUrlChanged ? '' : existing.cover_image_alt;
      const nextAuthorName = coverUrlChanged ? '' : existing.cover_image_author_name;
      const nextAuthorUrl = coverUrlChanged ? '' : existing.cover_image_author_url;
      const nextUnsplashId = coverUrlChanged ? '' : existing.cover_image_unsplash_id;
      const nextDownloadLocation = coverUrlChanged ? '' : existing.cover_image_download_location;

      await this.db
        .prepare(
          `UPDATE posts
           SET slug = ?, title = ?, excerpt = ?, content_md = ?, cover_theme = ?,
               cover_image_url = ?, cover_image_credit = ?,
               cover_image_alt = ?, cover_image_author_name = ?, cover_image_author_url = ?,
               cover_image_unsplash_id = ?, cover_image_download_location = ?,
               status = ?, reading_time_minutes = ?, word_count = ?,
               category_id = ?, published_at = ?, updated_at = ?,
               moderation_note = CASE WHEN ? = 'pending' THEN '' ELSE moderation_note END
           WHERE id = ?`
        )
        .bind(
          nextSlug,
          safeTitle,
          safeExcerpt,
          safeContent,
          safeCover,
          safeCoverImageUrl,
          safeCoverImageCredit,
          nextCoverAlt,
          nextAuthorName,
          nextAuthorUrl,
          nextUnsplashId,
          nextDownloadLocation,
          nextStatus,
          stats.minutes,
          stats.wordCount,
          category.id,
          publishedAt,
          now,
          nextStatus,
          existing.id
        )
        .run();

      await this.syncPostTags(existing.id, params.tags);
      const updated = await this.getPostById(existing.id);
      if (!updated) throw new Error('POST_NOT_FOUND');
      return { post: updated, created: false };
    }

    const newId = `post_${crypto.randomUUID().slice(0, 12)}`;
    const newSlug = await this.ensureUniquePostSlug(params.slug || safeTitle);
    const publishedAt = nextStatus === 'published' ? now : null;

    await this.db
      .prepare(
        `INSERT INTO posts (
           id, slug, title, excerpt, content_md, cover_theme, cover_image_url, cover_image_credit, status, featured,
           reading_time_minutes, word_count, moderation_note,
           author_id, category_id, published_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, '', ?, ?, ?, ?, ?)`
      )
      .bind(
        newId,
        newSlug,
        safeTitle,
        safeExcerpt,
        safeContent,
        safeCover,
        safeCoverImageUrl,
        safeCoverImageCredit,
        nextStatus,
        stats.minutes,
        stats.wordCount,
        params.actor.id,
        category.id,
        publishedAt,
        now,
        now
      )
      .run();

    await this.syncPostTags(newId, params.tags);
    const createdPost = await this.getPostById(newId);
    if (!createdPost) throw new Error('Failed to load created post');
    return { post: createdPost, created: true };
  }

  async deletePost(postId: string): Promise<void> {
    await this.db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
  }

  /**
   * Updates cover image metadata and/or in-article Markdown images without altering
   * post publication status, slug, or author. Used by Admin Moderation & Fetch Image.
   */
  async updatePostImages(
    postId: string,
    params: {
      cover?: {
        url: string | null;
        credit: string;
        alt: string;
        authorName: string;
        authorUrl: string;
        unsplashId: string;
        downloadLocation: string;
      };
      contentMd?: string;
    }
  ): Promise<PostDetail | null> {
    const existing = await this.getPostById(postId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextContent =
      params.contentMd !== undefined ? sanitizeMultilineText(params.contentMd, 60000) : existing.content_md;
    const stats = estimateReadingTime(nextContent);

    const coverUrl =
      params.cover !== undefined ? sanitizeHttpUrl(params.cover.url) : existing.cover_image_url;
    const coverCredit =
      params.cover !== undefined
        ? coverUrl
          ? sanitizePlainText(params.cover.credit, 160)
          : ''
        : existing.cover_image_credit;
    const coverAlt =
      params.cover !== undefined
        ? coverUrl
          ? sanitizePlainText(params.cover.alt, 180)
          : ''
        : existing.cover_image_alt;
    const authorName =
      params.cover !== undefined
        ? coverUrl
          ? sanitizePlainText(params.cover.authorName, 80)
          : ''
        : existing.cover_image_author_name;
    const authorUrl =
      params.cover !== undefined
        ? coverUrl
          ? sanitizeHttpUrl(params.cover.authorUrl) ?? ''
          : ''
        : existing.cover_image_author_url;
    const unsplashId =
      params.cover !== undefined
        ? coverUrl
          ? sanitizePlainText(params.cover.unsplashId, 40)
          : ''
        : existing.cover_image_unsplash_id;
    const downloadLocation =
      params.cover !== undefined
        ? coverUrl
          ? sanitizeHttpUrl(params.cover.downloadLocation) ?? ''
          : ''
        : existing.cover_image_download_location;

    await this.db
      .prepare(
        `UPDATE posts
         SET content_md = ?, reading_time_minutes = ?, word_count = ?,
             cover_image_url = ?, cover_image_credit = ?, cover_image_alt = ?,
             cover_image_author_name = ?, cover_image_author_url = ?,
             cover_image_unsplash_id = ?, cover_image_download_location = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nextContent,
        stats.minutes,
        stats.wordCount,
        coverUrl,
        coverCredit,
        coverAlt,
        authorName,
        authorUrl,
        unsplashId,
        downloadLocation,
        now,
        postId
      )
      .run();

    return this.getPostById(postId);
  }

  async moderatePost(params: {
    postId: string;
    adminId: string;
    decision: 'approve' | 'reject';
    note: string;
  }): Promise<PostDetail | null> {
    const existing = await this.getPostById(params.postId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const safeNote = sanitizePlainText(params.note, 400);

    if (params.decision === 'approve') {
      const publishedAt = existing.status === 'published' ? existing.published_at : now;
      await this.db
        .prepare(
          `UPDATE posts
           SET status = 'published', published_at = ?, moderation_note = ?,
               reviewed_by = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(publishedAt, safeNote, params.adminId, now, now, params.postId)
        .run();
    } else {
      await this.db
        .prepare(
          `UPDATE posts
           SET status = 'rejected', moderation_note = ?,
               reviewed_by = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(safeNote || 'Changes requested by Plumina editorial review.', params.adminId, now, now, params.postId)
        .run();
    }

    return this.getPostById(params.postId);
  }

  // ---------- Community: Likes, Bookmarks, Follows, Comments ----------

  async getPostEngagement(postId: string, viewerId?: string | null): Promise<PostEngagement> {
    const counts = await this.db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM post_likes WHERE post_id = ?) AS like_count,
           (SELECT COUNT(*) FROM post_bookmarks WHERE post_id = ?) AS bookmark_count,
           (SELECT COUNT(*) FROM comments WHERE post_id = ? AND status = 'visible') AS comment_count`
      )
      .bind(postId, postId, postId)
      .first<{ like_count: number; bookmark_count: number; comment_count: number }>();

    let liked = false;
    let bookmarked = false;

    if (viewerId) {
      const [likeRow, bookmarkRow] = await Promise.all([
        this.db
          .prepare('SELECT 1 AS ok FROM post_likes WHERE post_id = ? AND user_id = ? LIMIT 1')
          .bind(postId, viewerId)
          .first(),
        this.db
          .prepare('SELECT 1 AS ok FROM post_bookmarks WHERE post_id = ? AND user_id = ? LIMIT 1')
          .bind(postId, viewerId)
          .first(),
      ]);
      liked = Boolean(likeRow);
      bookmarked = Boolean(bookmarkRow);
    }

    return {
      likeCount: Number(counts?.like_count ?? 0),
      bookmarkCount: Number(counts?.bookmark_count ?? 0),
      commentCount: Number(counts?.comment_count ?? 0),
      liked,
      bookmarked,
    };
  }

  async togglePostLike(postId: string, userId: string): Promise<{ liked: boolean; likeCount: number }> {
    const existing = await this.db
      .prepare('SELECT 1 AS ok FROM post_likes WHERE post_id = ? AND user_id = ? LIMIT 1')
      .bind(postId, userId)
      .first();

    let liked: boolean;
    if (existing) {
      await this.db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').bind(postId, userId).run();
      liked = false;
    } else {
      await this.db
        .prepare('INSERT OR IGNORE INTO post_likes (post_id, user_id) VALUES (?, ?)')
        .bind(postId, userId)
        .run();
      liked = true;
    }

    const row = await this.db
      .prepare('SELECT COUNT(*) AS cnt FROM post_likes WHERE post_id = ?')
      .bind(postId)
      .first<{ cnt: number }>();

    return { liked, likeCount: Number(row?.cnt ?? 0) };
  }

  async togglePostBookmark(postId: string, userId: string): Promise<{ bookmarked: boolean; bookmarkCount: number }> {
    const existing = await this.db
      .prepare('SELECT 1 AS ok FROM post_bookmarks WHERE post_id = ? AND user_id = ? LIMIT 1')
      .bind(postId, userId)
      .first();

    let bookmarked: boolean;
    if (existing) {
      await this.db
        .prepare('DELETE FROM post_bookmarks WHERE post_id = ? AND user_id = ?')
        .bind(postId, userId)
        .run();
      bookmarked = false;
    } else {
      await this.db
        .prepare('INSERT OR IGNORE INTO post_bookmarks (post_id, user_id) VALUES (?, ?)')
        .bind(postId, userId)
        .run();
      bookmarked = true;
    }

    const row = await this.db
      .prepare('SELECT COUNT(*) AS cnt FROM post_bookmarks WHERE post_id = ?')
      .bind(postId)
      .first<{ cnt: number }>();

    return { bookmarked, bookmarkCount: Number(row?.cnt ?? 0) };
  }

  async listBookmarkedPosts(userId: string): Promise<PostSummary[]> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM post_bookmarks pb
      JOIN posts p ON p.id = pb.post_id
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE pb.user_id = ? AND p.status = 'published'
      ORDER BY pb.created_at DESC
      LIMIT 50
    `;
    const { results } = await this.db.prepare(sql).bind(userId).all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async getAuthorFollowState(authorId: string, viewerId?: string | null): Promise<AuthorFollowState> {
    const counts = await this.db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM author_follows WHERE following_id = ?) AS follower_count,
           (SELECT COUNT(*) FROM author_follows WHERE follower_id = ?) AS following_count`
      )
      .bind(authorId, authorId)
      .first<{ follower_count: number; following_count: number }>();

    let following = false;
    if (viewerId && viewerId !== authorId) {
      const row = await this.db
        .prepare('SELECT 1 AS ok FROM author_follows WHERE follower_id = ? AND following_id = ? LIMIT 1')
        .bind(viewerId, authorId)
        .first();
      following = Boolean(row);
    }

    return {
      followerCount: Number(counts?.follower_count ?? 0),
      followingCount: Number(counts?.following_count ?? 0),
      following,
    };
  }

  async toggleAuthorFollow(followerId: string, followingId: string): Promise<{ following: boolean; followerCount: number }> {
    if (followerId === followingId) {
      throw new Error('CANNOT_FOLLOW_SELF');
    }

    const existing = await this.db
      .prepare('SELECT 1 AS ok FROM author_follows WHERE follower_id = ? AND following_id = ? LIMIT 1')
      .bind(followerId, followingId)
      .first();

    let following: boolean;
    if (existing) {
      await this.db
        .prepare('DELETE FROM author_follows WHERE follower_id = ? AND following_id = ?')
        .bind(followerId, followingId)
        .run();
      following = false;
    } else {
      await this.db
        .prepare('INSERT OR IGNORE INTO author_follows (follower_id, following_id) VALUES (?, ?)')
        .bind(followerId, followingId)
        .run();
      following = true;
    }

    const row = await this.db
      .prepare('SELECT COUNT(*) AS cnt FROM author_follows WHERE following_id = ?')
      .bind(followingId)
      .first<{ cnt: number }>();

    return { following, followerCount: Number(row?.cnt ?? 0) };
  }

  async listFollowingFeed(userId: string, limit = 12): Promise<PostSummary[]> {
    const sql = `
      SELECT ${POST_SUMMARY_SELECT}
      FROM author_follows af
      JOIN posts p ON p.author_id = af.following_id
      JOIN authors a ON a.id = p.author_id
      JOIN categories c ON c.id = p.category_id
      WHERE af.follower_id = ? AND p.status = 'published'
      ORDER BY p.published_at DESC
      LIMIT ?
    `;
    const { results } = await this.db.prepare(sql).bind(userId, limit).all<PostJoinRow>();
    return this.hydrateSummaries(results);
  }

  async listCommentsForPost(postId: string): Promise<CommentItem[]> {
    const sql = `
      SELECT
        cm.id, cm.post_id, cm.body_md, cm.body_html, cm.created_at,
        a.id AS author_id, a.slug AS author_slug, a.name AS author_name,
        a.title AS author_title, a.avatar_color AS author_avatar_color,
        a.avatar_url AS author_avatar_url, a.role AS author_role
      FROM comments cm
      JOIN authors a ON a.id = cm.author_id
      WHERE cm.post_id = ? AND cm.status = 'visible'
      ORDER BY cm.created_at ASC
      LIMIT 200
    `;
    const { results } = await this.db.prepare(sql).bind(postId).all<CommentJoinRow>();
    return results.map((r) => ({
      id: r.id,
      post_id: r.post_id,
      body_md: r.body_md,
      body_html: r.body_html,
      created_at: r.created_at,
      author: {
        id: r.author_id,
        slug: r.author_slug,
        name: r.author_name,
        title: r.author_title,
        avatar_color: r.author_avatar_color,
        avatar_url: r.author_avatar_url ?? null,
        role: r.author_role,
      },
    }));
  }

  async createComment(params: {
    postId: string;
    authorId: string;
    bodyMd: string;
    bodyHtml: string;
  }): Promise<CommentItem> {
    const id = `cmt_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, body_md, body_html, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'visible', ?, ?)`
      )
      .bind(id, params.postId, params.authorId, params.bodyMd, params.bodyHtml, now, now)
      .run();

    const row = await this.db
      .prepare(
        `SELECT
           cm.id, cm.post_id, cm.body_md, cm.body_html, cm.created_at,
           a.id AS author_id, a.slug AS author_slug, a.name AS author_name,
           a.title AS author_title, a.avatar_color AS author_avatar_color,
           a.avatar_url AS author_avatar_url, a.role AS author_role
         FROM comments cm
         JOIN authors a ON a.id = cm.author_id
         WHERE cm.id = ? LIMIT 1`
      )
      .bind(id)
      .first<CommentJoinRow>();

    if (!row) throw new Error('Failed to load created comment');
    return {
      id: row.id,
      post_id: row.post_id,
      body_md: row.body_md,
      body_html: row.body_html,
      created_at: row.created_at,
      author: {
        id: row.author_id,
        slug: row.author_slug,
        name: row.author_name,
        title: row.author_title,
        avatar_color: row.author_avatar_color,
        avatar_url: row.author_avatar_url ?? null,
        role: row.author_role,
      },
    };
  }

  async getCommentById(commentId: string): Promise<{ id: string; post_id: string; author_id: string } | null> {
    return this.db
      .prepare('SELECT id, post_id, author_id FROM comments WHERE id = ? LIMIT 1')
      .bind(commentId)
      .first<{ id: string; post_id: string; author_id: string }>();
  }

  async deleteComment(commentId: string): Promise<void> {
    await this.db.prepare('DELETE FROM comments WHERE id = ?').bind(commentId).run();
  }

  // ---------- Daily AI-Assisted Curator, Approved RSS Feeds & Cron Runs ----------

  async listApprovedFeeds(): Promise<ApprovedFeed[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, name, feed_url, category_id, enabled, created_at
         FROM approved_feeds
         ORDER BY name ASC`
      )
      .all<ApprovedFeed>();
    return results.map((r) => ({ ...r, enabled: Number(r.enabled ?? 0) }));
  }

  async addApprovedFeed(params: {
    name: string;
    feedUrl: string;
    categoryId: string;
  }): Promise<ApprovedFeed> {
    const safeName = sanitizePlainText(params.name, 80);
    const safeUrl = sanitizeHttpUrl(params.feedUrl);
    if (!safeName || !safeUrl || !safeUrl.startsWith('https://')) {
      throw new Error('Feed requires a name and a valid https:// URL.');
    }
    if (isBlockedSourceDomain(safeUrl)) {
      throw new Error('Reddit feeds are not permitted on Plumina.');
    }
    const category = await this.getCategoryById(params.categoryId);
    if (!category) {
      throw new Error('Invalid category.');
    }

    const id = `feed_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO approved_feeds (id, name, feed_url, category_id, enabled, created_at)
         VALUES (?, ?, ?, ?, 1, ?)`
      )
      .bind(id, safeName, safeUrl, category.id, now)
      .run();

    return {
      id,
      name: safeName,
      feed_url: safeUrl,
      category_id: category.id,
      enabled: 1,
      created_at: now,
    };
  }

  async toggleApprovedFeed(feedId: string): Promise<{ enabled: number } | null> {
    const existing = await this.db
      .prepare('SELECT id, enabled FROM approved_feeds WHERE id = ? LIMIT 1')
      .bind(feedId)
      .first<{ id: string; enabled: number }>();
    if (!existing) return null;
    const next = Number(existing.enabled) === 1 ? 0 : 1;
    await this.db.prepare('UPDATE approved_feeds SET enabled = ? WHERE id = ?').bind(next, feedId).run();
    return { enabled: next };
  }

  async deleteApprovedFeed(feedId: string): Promise<void> {
    await this.db.prepare('DELETE FROM approved_feeds WHERE id = ?').bind(feedId).run();
  }

  async getDeduplicationSnapshot(): Promise<{
    canonicalUrls: Set<string>;
    titleFingerprints: Set<string>;
    existingTitles: string[];
  }> {
    const [ingestedRows, postRows] = await Promise.all([
      this.db
        .prepare('SELECT canonical_url, title_fingerprint, title FROM ingested_topics ORDER BY created_at DESC LIMIT 500')
        .all<{ canonical_url: string; title_fingerprint: string; title: string }>(),
      this.db
        .prepare('SELECT title, source_url FROM posts ORDER BY created_at DESC LIMIT 500')
        .all<{ title: string; source_url: string | null }>(),
    ]);

    const canonicalUrls = new Set<string>();
    const titleFingerprints = new Set<string>();
    const existingTitles: string[] = [];

    for (const row of ingestedRows.results) {
      if (row.canonical_url) canonicalUrls.add(row.canonical_url);
      if (row.title_fingerprint) titleFingerprints.add(row.title_fingerprint);
      if (row.title) existingTitles.push(row.title);
    }
    for (const row of postRows.results) {
      if (row.title) existingTitles.push(row.title);
      if (row.source_url) canonicalUrls.add(row.source_url);
    }

    return { canonicalUrls, titleFingerprints, existingTitles };
  }

  /**
   * Saves a Gemini-generated original draft strictly as `status = 'pending'` and `ai_assisted = 1`,
   * and records deduplication + AI audit entries in D1.
   */
  async createAiAssistedPendingPost(params: {
    title: string;
    excerpt: string;
    contentMd: string;
    categoryId: string;
    coverTheme: string;
    coverImageUrl?: string | null;
    coverImageCredit?: string;
    coverImageAlt?: string;
    coverImageAuthorName?: string;
    coverImageAuthorUrl?: string;
    coverImageUnsplashId?: string;
    coverImageDownloadLocation?: string;
    tags: SanitizedTag[];
    sourceType: 'hackernews' | 'github' | 'rss';
    sourceName: string;
    sourceUrl: string;
    canonicalUrl: string;
    sourceHash: string;
    titleFingerprint: string;
    candidateTitle: string;
    model: string;
    promptSummary: string;
    rawOutput: string;
  }): Promise<PostDetail> {
    const now = new Date().toISOString();
    const safeTitle = sanitizePlainText(params.title, 160);
    const safeExcerpt = sanitizePlainText(params.excerpt, 320);
    const safeContent = sanitizeMultilineText(params.contentMd, 60000);
    const safeCover = sanitizeCoverTheme(params.coverTheme);
    const safeCoverImageUrl = sanitizeHttpUrl(params.coverImageUrl);
    const safeCoverImageCredit = safeCoverImageUrl ? sanitizePlainText(params.coverImageCredit ?? '', 160) : '';
    const safeCoverImageAlt = safeCoverImageUrl ? sanitizePlainText(params.coverImageAlt ?? '', 180) : '';
    const safeCoverAuthorName = safeCoverImageUrl ? sanitizePlainText(params.coverImageAuthorName ?? '', 80) : '';
    const safeCoverAuthorUrl = safeCoverImageUrl ? sanitizeHttpUrl(params.coverImageAuthorUrl) ?? '' : '';
    const safeCoverUnsplashId = safeCoverImageUrl ? sanitizePlainText(params.coverImageUnsplashId ?? '', 40) : '';
    const safeCoverDownloadLoc = safeCoverImageUrl ? sanitizeHttpUrl(params.coverImageDownloadLocation) ?? '' : '';
    const safeSourceUrl = sanitizeHttpUrl(params.sourceUrl);
    const safeSourceName = sanitizePlainText(params.sourceName, 100);
    const stats = estimateReadingTime(safeContent);

    let category = await this.getCategoryById(params.categoryId);
    if (!category) {
      const all = await this.listCategories();
      category = all[0] ?? null;
    }
    if (!category) {
      throw new Error('No categories configured.');
    }

    // Attribute to dedicated Plumina Editorial Desk author (seeded in 0004 migration)
    let deskAuthor = await this.getAuthorById('auth_plumina_desk');
    if (!deskAuthor) {
      const authors = await this.listAuthors();
      deskAuthor = authors[0] ?? null;
    }
    if (!deskAuthor) {
      throw new Error('No author available for AI-assisted drafts.');
    }

    const postId = `post_${crypto.randomUUID().slice(0, 12)}`;
    const slug = await this.ensureUniquePostSlug(safeTitle);

    await this.db
      .prepare(
        `INSERT INTO posts (
           id, slug, title, excerpt, content_md, cover_theme,
           cover_image_url, cover_image_credit, cover_image_alt,
           cover_image_author_name, cover_image_author_url,
           cover_image_unsplash_id, cover_image_download_location,
           status, featured,
           reading_time_minutes, word_count, ai_assisted, source_url, source_name, source_hash,
           moderation_note, author_id, category_id, published_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, 1, ?, ?, ?, '', ?, ?, NULL, ?, ?)`
      )
      .bind(
        postId,
        slug,
        safeTitle,
        safeExcerpt,
        safeContent,
        safeCover,
        safeCoverImageUrl,
        safeCoverImageCredit,
        safeCoverImageAlt,
        safeCoverAuthorName,
        safeCoverAuthorUrl,
        safeCoverUnsplashId,
        safeCoverDownloadLoc,
        stats.minutes,
        stats.wordCount,
        safeSourceUrl,
        safeSourceName,
        params.sourceHash,
        deskAuthor.id,
        category.id,
        now,
        now
      )
      .run();

    await this.syncPostTags(postId, params.tags);

    await this.db
      .prepare(
        `INSERT INTO ingested_topics (
           id, source_type, source_name, source_url, canonical_url, title_fingerprint, title, post_id, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'drafted', ?)`
      )
      .bind(
        `ing_${crypto.randomUUID().slice(0, 12)}`,
        params.sourceType,
        safeSourceName,
        safeSourceUrl ?? params.canonicalUrl,
        params.canonicalUrl,
        params.titleFingerprint,
        sanitizePlainText(params.candidateTitle, 180),
        postId,
        now
      )
      .run();

    await this.db
      .prepare(
        `INSERT INTO ai_generations (
           id, author_id, post_id, kind, model, prompt_summary, output_text, status, created_at
         ) VALUES (?, ?, ?, 'draft', ?, ?, ?, 'completed', ?)`
      )
      .bind(
        `ai_${crypto.randomUUID().slice(0, 12)}`,
        deskAuthor.id,
        postId,
        sanitizePlainText(params.model, 80),
        sanitizePlainText(params.promptSummary, 400),
        sanitizeMultilineText(params.rawOutput, 12000),
        now
      )
      .run();

    const created = await this.getPostById(postId);
    if (!created) throw new Error('Failed to load created AI-assisted post.');
    return created;
  }

  async recordAiGenerationFailure(params: {
    model: string;
    promptSummary: string;
    errorMessage: string;
  }): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO ai_generations (
           id, author_id, post_id, kind, model, prompt_summary, output_text, status, created_at
         ) VALUES (?, NULL, NULL, 'draft', ?, ?, ?, 'failed', ?)`
      )
      .bind(
        `ai_${crypto.randomUUID().slice(0, 12)}`,
        sanitizePlainText(params.model, 80),
        sanitizePlainText(params.promptSummary, 400),
        sanitizePlainText(params.errorMessage, 1000),
        new Date().toISOString()
      )
      .run();
  }

  async recordCronRun(jobName: string, status: 'ok' | 'error', details: unknown): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO cron_runs (id, job_name, status, details, ran_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(
        `cron_${crypto.randomUUID().slice(0, 12)}`,
        sanitizePlainText(jobName, 60),
        status,
        JSON.stringify(details).slice(0, 8000),
        new Date().toISOString()
      )
      .run();
  }

  async listRecentCronRuns(limit = 8): Promise<Array<{ id: string; job_name: string; status: string; details: string; ran_at: string }>> {
    const { results } = await this.db
      .prepare('SELECT id, job_name, status, details, ran_at FROM cron_runs ORDER BY ran_at DESC LIMIT ?')
      .bind(limit)
      .all<{ id: string; job_name: string; status: string; details: string; ran_at: string }>();
    return results;
  }

  async pruneExpiredSessions(): Promise<number> {
    const now = new Date().toISOString();
    const res = await this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
    return Number(res.meta?.changes ?? 0);
  }

  async saveContactMessage(params: {
    name: string;
    email: string;
    subject: string;
    message: string;
    senderIp: string;
  }): Promise<{ id: string; created_at: string }> {
    const id = `msg_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO contact_messages (id, name, email, subject, message, sender_ip, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        sanitizePlainText(params.name, 80),
        sanitizePlainText(params.email, 160),
        sanitizePlainText(params.subject, 140),
        sanitizeMultilineText(params.message, 3000),
        sanitizePlainText(params.senderIp, 64),
        now
      )
      .run();
    return { id, created_at: now };
  }

  async listRecentContactMessages(
    limit = 15
  ): Promise<Array<{ id: string; name: string; email: string; subject: string; message: string; created_at: string }>> {
    const { results } = await this.db
      .prepare('SELECT id, name, email, subject, message, created_at FROM contact_messages ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<{ id: string; name: string; email: string; subject: string; message: string; created_at: string }>();
    return results;
  }

  // ---------- Reusable Adsterra Ad Slots ----------

  async listAdSlots(): Promise<AdSlotConfig[]> {
    const { results } = await this.db
      .prepare(
        `SELECT slot_key, label, ad_type, format, code, enabled, updated_at
         FROM ad_slots
         ORDER BY CASE slot_key
           WHEN 'home_banner' THEN 1
           WHEN 'sidebar_rect' THEN 2
           WHEN 'article_top_banner' THEN 3
           WHEN 'article_bottom_native' THEN 4
           WHEN 'archive_banner' THEN 5
           ELSE 99
         END ASC`
      )
      .all<AdSlotConfig>();
    return results.map((r) => ({ ...r, enabled: Number(r.enabled ?? 0) }));
  }

  async getAdSlotMap(): Promise<AdSlotMap> {
    const rows = await this.listAdSlots();
    const map: AdSlotMap = {};
    for (const row of rows) {
      if (isValidAdSlotKey(row.slot_key)) {
        map[row.slot_key] = row;
      }
    }
    return map;
  }

  async updateAdSlot(slotKey: AdSlotKey, params: { code: string; enabled: boolean }): Promise<AdSlotConfig | null> {
    const now = new Date().toISOString();
    await this.db
      .prepare('UPDATE ad_slots SET code = ?, enabled = ?, updated_at = ? WHERE slot_key = ?')
      .bind(params.code, params.enabled ? 1 : 0, now, slotKey)
      .run();

    const row = await this.db
      .prepare('SELECT slot_key, label, ad_type, format, code, enabled, updated_at FROM ad_slots WHERE slot_key = ? LIMIT 1')
      .bind(slotKey)
      .first<AdSlotConfig>();
    return row ? { ...row, enabled: Number(row.enabled ?? 0) } : null;
  }
}
