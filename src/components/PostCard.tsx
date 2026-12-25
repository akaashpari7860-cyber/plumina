import type { FC } from 'hono/jsx';
import type { PostSummary } from '../db/types';
import { formatDate, formatReadingTime } from '../lib/reading-time';
import { Avatar } from './Avatar';
import { CoverArt, CoverCredit } from './CoverArt';

export const PostCard: FC<{ post: PostSummary }> = ({ post }) => (
  <article class="post-card">
    <a href={`/articles/${post.slug}`} class="post-card-cover" tabindex={-1} aria-hidden="true">
      <CoverArt
        theme={post.cover_theme}
        label={post.category.name}
        seed={post.slug}
        imageUrl={post.cover_image_url}
        imageAlt={post.cover_image_alt}
        title={post.title}
        compact
      />
    </a>
    <div class="post-card-body">
      {post.cover_image_url && (post.cover_image_author_name || post.cover_image_credit) && (
        <CoverCredit
          credit={post.cover_image_credit}
          authorName={post.cover_image_author_name}
          authorUrl={post.cover_image_author_url}
        />
      )}

      <div class="meta-row">
        <a href={`/categories/${post.category.slug}`} class="category-badge">
          {post.category.name}
        </a>
        {post.ai_assisted === 1 && <span class="badge-ai-assisted">AI-assisted</span>}
        <span>{formatReadingTime(post.reading_time_minutes)}</span>
        {(post.like_count ?? 0) > 0 && <span>♥ {post.like_count}</span>}
        {(post.comment_count ?? 0) > 0 && <span>💬 {post.comment_count}</span>}
      </div>

      <h3 class="post-card-title">
        <a href={`/articles/${post.slug}`}>{post.title}</a>
      </h3>

      <p class="post-card-excerpt">{post.excerpt}</p>

      {post.tags.length > 0 && (
        <div class="tag-list" aria-label="Article tags">
          {post.tags.slice(0, 3).map((tag) => (
            <a href={`/tags/${tag.slug}`} class="tag-chip">
              #{tag.name}
            </a>
          ))}
        </div>
      )}

      <div class="author-inline">
        <a href={`/authors/${post.author.slug}`} class="author-chip">
          <Avatar name={post.author.name} color={post.author.avatar_color} url={post.author.avatar_url} size="sm" />
          <span>{post.author.name}</span>
        </a>
        <time datetime={post.published_at} class="meta-row">
          {formatDate(post.published_at)}
        </time>
      </div>
    </div>
  </article>
);
