import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { validateAdsterraSnippet } from '../src/lib/ads';
import type { AppBindings } from '../src/types/app';
import { createAuthenticatedTestUser, createSeededTestEnv } from './helpers/test-db';

describe('Plumina Reusable Adsterra Banner & Native Ad Slots', () => {
  let env: AppBindings;
  let close: () => void;
  const app = createApp();

  beforeEach(() => {
    const setup = createSeededTestEnv();
    env = setup.env;
    close = setup.close;
  });

  afterEach(() => {
    close();
  });

  it('renders NOTHING on any public page when ad slots are empty', async () => {
    for (const path of [
      '/',
      '/articles/designing-futuristic-interfaces-that-stay-readable',
      '/categories/edge-engineering',
      '/authors/aria-chen',
      '/search',
    ]) {
      const res = await app.fetch(new Request(`https://plumina.workers.dev${path}`), env);
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).not.toContain('data-ad-slot=');
      expect(html).not.toContain('class="ad-slot-label"');
    }
  });

  it('validates Adsterra snippets: rejects insecure http://, fixed overlays, and Reddit embeds', () => {
    expect(validateAdsterraSnippet('   ')).toEqual({ ok: true, code: '' });
    expect(
      validateAdsterraSnippet(
        '<script async="async" data-cfasync="false" src="https://pl12345.effectivegatecpm.com/abc/invoke.js"></script><div id="container-abc"></div>'
      ).ok
    ).toBe(true);

    expect(validateAdsterraSnippet('<script src="http://insecure.example/ad.js"></script>').ok).toBe(false);
    expect(validateAdsterraSnippet('<div style="position: fixed; inset: 0;">cover</div>').ok).toBe(false);
    expect(validateAdsterraSnippet('<script src="https://reddit.com/embed.js"></script>').ok).toBe(false);
  });

  it('enforces admin-only editing, renders populated banner & native slots cleanly, and hides again when cleared', async () => {
    const writer = await createAuthenticatedTestUser(env, {
      sub: 'g-ad-writer',
      email: 'writer@example.com',
      name: 'Writer User',
      isAdmin: false,
    });
    const admin = await createAuthenticatedTestUser(env, {
      sub: 'g-ad-admin',
      email: 'admin@plumina.dev',
      name: 'Admin User',
      isAdmin: true,
    });

    // Non-admin gets 403 Forbidden
    const writerAttempt = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/ad-slots/home_banner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: writer.cookie,
          'X-CSRF-Token': writer.csrfToken,
        },
        body: JSON.stringify({ code: '<div>ad</div>', enabled: true }),
      }),
      env
    );
    expect(writerAttempt.status).toBe(403);

    // Admin sets Adsterra banner on home_banner and native banner on article_bottom_native
    const bannerCode =
      '<script>atOptions = { key: "demo123", format: "iframe", height: 90, width: 728 };</script><script src="https://www.highperformanceformat.com/demo123/invoke.js"></script>';
    const nativeCode =
      '<script async="async" data-cfasync="false" src="https://pl9999.effectivegatecpm.com/xyz/invoke.js"></script><div id="container-xyz"></div>';

    const saveBanner = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/ad-slots/home_banner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ code: bannerCode, enabled: true }),
      }),
      env
    );
    expect(saveBanner.status).toBe(200);

    const saveNative = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/ad-slots/article_bottom_native', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ code: nativeCode, enabled: true }),
      }),
      env
    );
    expect(saveNative.status).toBe(200);

    // Home renders ONLY home_banner (sidebar_rect is still empty so hidden!)
    const homeHtml = await (await app.fetch(new Request('https://plumina.workers.dev/'), env)).text();
    expect(homeHtml).toContain('data-ad-slot="home_banner"');
    expect(homeHtml).toContain('data-ad-type="banner"');
    expect(homeHtml).toContain('highperformanceformat.com/demo123/invoke.js');
    expect(homeHtml).not.toContain('data-ad-slot="sidebar_rect"');

    // Article renders ONLY article_bottom_native (article_top_banner is still empty so hidden!)
    const articleHtml = await (
      await app.fetch(new Request('https://plumina.workers.dev/articles/designing-futuristic-interfaces-that-stay-readable'), env)
    ).text();
    expect(articleHtml).toContain('data-ad-slot="article_bottom_native"');
    expect(articleHtml).toContain('data-ad-type="native"');
    expect(articleHtml).toContain('id="container-xyz"');
    expect(articleHtml).not.toContain('data-ad-slot="article_top_banner"');

    // Clearing home_banner hides it completely again
    const clearBanner = await app.fetch(
      new Request('https://plumina.workers.dev/api/admin/ad-slots/home_banner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
          'X-CSRF-Token': admin.csrfToken,
        },
        body: JSON.stringify({ code: '', enabled: true }),
      }),
      env
    );
    expect(clearBanner.status).toBe(200);

    const homeAfterClear = await (await app.fetch(new Request('https://plumina.workers.dev/'), env)).text();
    expect(homeAfterClear).not.toContain('data-ad-slot="home_banner"');
  });
});
