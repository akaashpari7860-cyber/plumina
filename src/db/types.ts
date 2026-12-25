export type PostStatus = 'draft' | 'pending' | 'published' | 'rejected' | 'scheduled' | 'archived';

export interface Author {
  id: string;
  slug: string;
  name: string;
  email: string | null;
  role: 'admin' | 'editor' | 'writer';
  title: string;
  bio: string;
  avatar_color: string;
  avatar_url: string | null;
  location: string;
  website_url: string | null;
  x_handle: string;
  github_handle: string;
  created_at: string;
  updated_at: string;
  post_count?: number;
  total_reading_minutes?: number;
  follower_count?: number;
  following_count?: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  accent_color: string;
  sort_order: number;
  post_count?: number;
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
  post_count?: number;
}

export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_theme: string;
  cover_image_url: string | null;
  cover_image_credit: string;
  cover_image_alt: string;
  cover_image_author_name: string;
  cover_image_author_url: string;
  cover_image_unsplash_id: string;
  cover_image_download_location: string;
  status: PostStatus;
  featured: number;
  reading_time_minutes: number;
  word_count: number;
  seo_title: string | null;
  seo_description: string | null;
  ai_assisted: number;
  source_url: string | null;
  source_name: string;
  moderation_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string;
  created_at: string;
  updated_at: string;
  author: Pick<
    Author,
    'id' | 'slug' | 'name' | 'title' | 'bio' | 'avatar_color' | 'avatar_url' | 'website_url' | 'role'
  >;
  category: Pick<Category, 'id' | 'slug' | 'name' | 'accent_color'>;
  tags: Tag[];
  like_count?: number;
  comment_count?: number;
  bookmark_count?: number;
}

export interface PostDetail extends PostSummary {
  content_md: string;
}

export interface CommentItem {
  id: string;
  post_id: string;
  body_md: string;
  body_html: string;
  created_at: string;
  author: {
    id: string;
    slug: string;
    name: string;
    title: string;
    avatar_color: string;
    avatar_url: string | null;
    role: 'admin' | 'editor' | 'writer';
  };
}

export interface PostEngagement {
  likeCount: number;
  bookmarkCount: number;
  commentCount: number;
  liked: boolean;
  bookmarked: boolean;
}

export interface AuthorFollowState {
  followerCount: number;
  followingCount: number;
  following: boolean;
}

export interface SearchQuery {
  q?: string;
  category?: string;
  tag?: string;
  sort?: 'newest' | 'oldest' | 'reading_time';
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  posts: PostSummary[];
  total: number;
}
