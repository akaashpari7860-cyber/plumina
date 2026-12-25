import type { Context } from 'hono';

export type AppBindings = Omit<Env, 'ADMIN_EMAIL' | 'SITE_URL' | 'GEMINI_MODEL'> & {
  ADMIN_EMAIL: string;
  SITE_URL: string;
  GEMINI_MODEL: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  UNSPLASH_ACCESS_KEY?: string;
  GITHUB_TOKEN?: string;
  DEV_TEST_LOGIN?: string;
};

export interface SessionUser {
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
}

export interface AppVariables {
  user: SessionUser | null;
  csrfToken: string | null;
  sessionId: string | null;
}

export type AppContext = Context<{ Bindings: AppBindings; Variables: AppVariables }>;
