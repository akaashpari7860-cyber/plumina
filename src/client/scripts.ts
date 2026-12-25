/**
 * Runs inline in <head> before first paint to avoid dark/light theme flash.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('plumina-theme');var t=(s==='light'||s==='dark')?s:'light';document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();`;

/**
 * Progressive-enhancement client script:
 * - Dark / Light theme toggle
 * - Mobile navigation drawer
 * - Copy link share button feedback
 * - Reading progress bar & desktop TOC scrollspy
 * - Likes, Bookmarks, Follows & Comments
 * - Markdown Editor toolbar, debounced autosave, live sanitized server preview & save/submit
 * - Admin moderation approve/reject actions
 */
export const CLIENT_ENHANCEMENTS_SCRIPT = `(function(){
  var root = document.documentElement;
  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

  function apiFetch(url, options) {
    var opts = Object.assign({ headers: {} }, options || {});
    opts.headers = Object.assign({ 'Accept': 'application/json' }, opts.headers);
    if (csrfToken) opts.headers['X-CSRF-Token'] = csrfToken;
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    return fetch(url, opts).then(function(res) {
      return res.json().catch(function(){ return {}; }).then(function(data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  // Theme toggle
  var toggleBtn = document.querySelector('[data-theme-toggle]');
  function syncThemeButton() {
    if (!toggleBtn) return;
    var isLight = root.dataset.theme === 'light';
    toggleBtn.setAttribute('aria-pressed', String(isLight));
    toggleBtn.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
    var label = toggleBtn.querySelector('.theme-label');
    if (label) label.textContent = isLight ? 'Dark' : 'Light';
  }
  syncThemeButton();
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function(){
      var next = root.dataset.theme === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem('plumina-theme', next); } catch (e) {}
      syncThemeButton();
    });
  }

  // Mobile nav
  var menuBtn = document.querySelector('[data-menu-toggle]');
  var mobileNav = document.getElementById('mobile-nav');
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', function(){
      var open = mobileNav.getAttribute('data-open') === 'true';
      mobileNav.setAttribute('data-open', String(!open));
      menuBtn.setAttribute('aria-expanded', String(!open));
    });
  }

  // Close profile menu on outside click or Escape key
  var profileMenu = document.querySelector('[data-profile-menu]');
  if (profileMenu) {
    document.addEventListener('click', function(ev){
      if (profileMenu.open && !profileMenu.contains(ev.target)) {
        profileMenu.open = false;
      }
    });
    document.addEventListener('keydown', function(ev){
      if (ev.key === 'Escape' && profileMenu.open) {
        profileMenu.open = false;
      }
    });
  }

  // Copy link
  document.querySelectorAll('[data-copy-link]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var url = btn.getAttribute('data-copy-link') || window.location.href;
      var labelEl = btn.querySelector('[data-copy-label]');
      function confirmCopied() {
        if (!labelEl) return;
        var prev = labelEl.textContent;
        labelEl.textContent = 'Copied!';
        setTimeout(function(){ labelEl.textContent = prev; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(confirmCopied).catch(function(){});
      } else {
        var input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        try { document.execCommand('copy'); confirmCopied(); } catch (e) {}
        document.body.removeChild(input);
      }
    });
  });

  // Reading progress
  var progressBar = document.getElementById('reading-progress');
  var articleEl = document.querySelector('[data-article-body]');
  if (progressBar && articleEl) {
    window.addEventListener('scroll', function(){
      var rect = articleEl.getBoundingClientRect();
      var total = articleEl.offsetHeight - window.innerHeight * 0.65;
      var scrolled = -rect.top;
      var pct = total > 0 ? Math.min(100, Math.max(0, (scrolled / total) * 100)) : 0;
      progressBar.style.width = pct.toFixed(1) + '%';
    }, { passive: true });
  }

  // Desktop TOC scrollspy
  var tocLinks = Array.from(document.querySelectorAll('.toc-desktop .toc-link'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var linkById = new Map();
    tocLinks.forEach(function(link){
      var href = link.getAttribute('href') || '';
      if (href.startsWith('#')) linkById.set(href.slice(1), link);
    });
    var headings = Array.from(linkById.keys()).map(function(id){ return document.getElementById(id); }).filter(Boolean);
    var observer = new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if (entry.isIntersecting) {
          tocLinks.forEach(function(l){ l.classList.remove('is-active'); });
          var active = linkById.get(entry.target.id);
          if (active) active.classList.add('is-active');
        }
      });
    }, { rootMargin: '-88px 0px -65% 0px', threshold: 0 });
    headings.forEach(function(h){ observer.observe(h); });
  }

  // Likes
  document.querySelectorAll('[data-like-btn]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (btn.getAttribute('data-signed-in') !== 'true') {
        window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
        return;
      }
      var postId = btn.getAttribute('data-like-btn');
      apiFetch('/api/posts/' + encodeURIComponent(postId) + '/like', { method: 'POST' }).then(function(r){
        if (!r.ok) { alert(r.data.message || 'Could not update like.'); return; }
        btn.classList.toggle('is-engaged', Boolean(r.data.liked));
        btn.setAttribute('aria-pressed', String(Boolean(r.data.liked)));
        var heart = btn.querySelector('span[aria-hidden="true"]');
        if (heart) heart.textContent = r.data.liked ? '♥' : '♡';
        var countEl = btn.querySelector('[data-like-count]');
        if (countEl) countEl.textContent = String(r.data.likeCount);
      });
    });
  });

  // Bookmarks
  document.querySelectorAll('[data-bookmark-btn]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (btn.getAttribute('data-signed-in') !== 'true') {
        window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
        return;
      }
      var postId = btn.getAttribute('data-bookmark-btn');
      apiFetch('/api/posts/' + encodeURIComponent(postId) + '/bookmark', { method: 'POST' }).then(function(r){
        if (!r.ok) { alert(r.data.message || 'Could not update bookmark.'); return; }
        btn.classList.toggle('is-engaged', Boolean(r.data.bookmarked));
        btn.setAttribute('aria-pressed', String(Boolean(r.data.bookmarked)));
        var icon = btn.querySelector('span[aria-hidden="true"]');
        if (icon) icon.textContent = r.data.bookmarked ? '★' : '☆';
        var label = btn.querySelector('[data-bookmark-label]');
        if (label) label.textContent = r.data.bookmarked ? 'Bookmarked' : 'Bookmark';
        var countEl = btn.querySelector('[data-bookmark-count]');
        if (countEl) countEl.textContent = String(r.data.bookmarkCount);
      });
    });
  });

  // Follows
  document.querySelectorAll('[data-follow-btn]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (btn.getAttribute('data-signed-in') !== 'true') {
        window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
        return;
      }
      var authorId = btn.getAttribute('data-follow-btn');
      apiFetch('/api/authors/' + encodeURIComponent(authorId) + '/follow', { method: 'POST' }).then(function(r){
        if (!r.ok) { alert(r.data.message || 'Could not update follow.'); return; }
        var isFollowing = Boolean(r.data.following);
        btn.className = isFollowing ? 'icon-btn is-engaged' : 'primary-btn';
        btn.setAttribute('aria-pressed', String(isFollowing));
        btn.textContent = isFollowing ? 'Following' : 'Follow';
        document.querySelectorAll('[data-follower-count="' + authorId + '"]').forEach(function(el){
          el.textContent = String(r.data.followerCount) + ' followers';
        });
      });
    });
  });

  // Delete comments
  document.querySelectorAll('[data-delete-comment]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var id = btn.getAttribute('data-delete-comment');
      apiFetch('/api/comments/' + encodeURIComponent(id), { method: 'DELETE' }).then(function(r){
        if (!r.ok) { alert(r.data.message || 'Could not delete comment.'); return; }
        var card = btn.closest('[data-comment-id]');
        if (card) card.remove();
      });
    });
  });

  // Delete studio posts
  document.querySelectorAll('[data-delete-post]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (!confirm('Delete this article permanently?')) return;
      var id = btn.getAttribute('data-delete-post');
      apiFetch('/api/posts/' + encodeURIComponent(id), { method: 'DELETE' }).then(function(r){
        if (!r.ok) { alert(r.data.message || 'Could not delete post.'); return; }
        window.location.href = '/studio?msg=deleted';
      });
    });
  });

  // Admin moderation approve / reject
  document.querySelectorAll('[data-moderate-action]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var action = btn.getAttribute('data-moderate-action');
      var postId = btn.getAttribute('data-post-id');
      var noteEl = document.querySelector('[data-moderation-note="' + postId + '"]');
      var note = noteEl ? noteEl.value : '';
      btn.disabled = true;
      apiFetch('/api/admin/posts/' + encodeURIComponent(postId) + '/' + action, {
        method: 'POST',
        body: { note: note }
      }).then(function(r){
        if (!r.ok) {
          btn.disabled = false;
          alert(r.data.message || 'Moderation action failed.');
          return;
        }
        var card = document.querySelector('[data-moderation-card="' + postId + '"]');
        if (card) card.remove();
        window.location.reload();
      });
    });
  });

  // Admin: Fetch, search, select, and remove Unsplash images (moderation + published posts)
  document.querySelectorAll('[data-fetch-post-image]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var postId = btn.getAttribute('data-fetch-post-image');
      var feedback =
        document.querySelector('[data-image-feedback="' + postId + '"]') ||
        document.querySelector('[data-article-image-status]');
      btn.disabled = true;
      if (feedback) feedback.textContent = 'Fetching relevant photo from Unsplash…';
      apiFetch('/api/admin/posts/' + encodeURIComponent(postId) + '/images/fetch', {
        method: 'POST',
        body: {}
      }).then(function(r){
        btn.disabled = false;
        if (!r.ok || !r.data.ok) {
          if (feedback) feedback.textContent = (r.data && r.data.message) || 'Could not fetch image right now.';
          return;
        }
        if (feedback) feedback.textContent = 'Image saved. Reloading…';
        window.location.reload();
      });
    });
  });

  document.querySelectorAll('[data-remove-post-image]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var postId = btn.getAttribute('data-remove-post-image');
      var target = btn.getAttribute('data-remove-target') || 'cover';
      var slotRaw = btn.getAttribute('data-remove-slot');
      var feedback = document.querySelector('[data-image-feedback="' + postId + '"]');
      btn.disabled = true;
      if (feedback) feedback.textContent = 'Removing image…';
      apiFetch('/api/admin/posts/' + encodeURIComponent(postId) + '/images/remove', {
        method: 'POST',
        body: {
          target: target,
          slotIndex: slotRaw !== null ? Number(slotRaw) : undefined
        }
      }).then(function(r){
        btn.disabled = false;
        if (!r.ok) {
          if (feedback) feedback.textContent = (r.data && r.data.message) || 'Could not remove image.';
          return;
        }
        window.location.reload();
      });
    });
  });

  function runUnsplashPickerSearch(postId) {
    var picker = document.querySelector('[data-unsplash-picker="' + postId + '"]');
    if (!picker) return;
    var queryInput = picker.querySelector('[data-picker-query="' + postId + '"]');
    var statusEl = picker.querySelector('[data-picker-status="' + postId + '"]');
    var resultsEl = picker.querySelector('[data-picker-results="' + postId + '"]');
    var query = queryInput ? queryInput.value.trim() : '';
    if (statusEl) statusEl.textContent = 'Searching Unsplash…';
    if (resultsEl) resultsEl.textContent = '';

    apiFetch('/api/admin/posts/' + encodeURIComponent(postId) + '/images/search', {
      method: 'POST',
      body: { query: query }
    }).then(function(r){
      if (!r.ok || !r.data.ok) {
        if (statusEl) statusEl.textContent = (r.data && r.data.message) || 'Unsplash search unavailable.';
        return;
      }
      var photos = r.data.photos || [];
      if (!photos.length) {
        if (statusEl) statusEl.textContent = 'No photos matched "' + (r.data.query || query) + '". Try broader keywords.';
        return;
      }
      if (statusEl) {
        var rem = typeof r.data.remaining === 'number' ? ' · ' + r.data.remaining + ' requests left this hour' : '';
        statusEl.textContent = 'Click a photo to select it' + rem;
      }
      if (!resultsEl) return;
      photos.forEach(function(photo){
        var item = document.createElement('div');
        item.className = 'mod-picker-item';

        var img = document.createElement('img');
        img.src = photo.thumbUrl || photo.url;
        img.alt = photo.alt || 'Unsplash photo option';
        img.loading = 'lazy';
        img.className = 'mod-picker-thumb';
        item.appendChild(img);

        var credit = document.createElement('div');
        credit.className = 'cover-credit';
        credit.appendChild(document.createTextNode('Photo by '));
        var authorLink = document.createElement('a');
        authorLink.href = photo.authorUrl;
        authorLink.target = '_blank';
        authorLink.rel = 'noopener noreferrer';
        authorLink.textContent = photo.authorName;
        credit.appendChild(authorLink);
        credit.appendChild(document.createTextNode(' on '));
        var unsplashLink = document.createElement('a');
        unsplashLink.href = 'https://unsplash.com/?utm_source=plumina&utm_medium=referral';
        unsplashLink.target = '_blank';
        unsplashLink.rel = 'noopener noreferrer';
        unsplashLink.textContent = 'Unsplash';
        credit.appendChild(unsplashLink);
        item.appendChild(credit);

        var useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'primary-btn mod-picker-use-btn';
        useBtn.textContent = 'Use photo';
        useBtn.addEventListener('click', function(){
          var target = picker.getAttribute('data-active-target') || 'cover';
          var slotStr = picker.getAttribute('data-active-slot');
          useBtn.disabled = true;
          if (statusEl) statusEl.textContent = 'Saving selected image…';
          apiFetch('/api/admin/posts/' + encodeURIComponent(postId) + '/images/select', {
            method: 'POST',
            body: {
              target: target,
              slotIndex: slotStr !== null && slotStr !== '' ? Number(slotStr) : undefined,
              photo: photo
            }
          }).then(function(sr){
            useBtn.disabled = false;
            if (!sr.ok) {
              if (statusEl) statusEl.textContent = (sr.data && sr.data.message) || 'Could not apply image.';
              return;
            }
            window.location.reload();
          });
        });
        item.appendChild(useBtn);
        resultsEl.appendChild(item);
      });
    });
  }

  document.querySelectorAll('[data-open-unsplash-picker]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var postId = btn.getAttribute('data-open-unsplash-picker');
      var target = btn.getAttribute('data-picker-target') || 'cover';
      var slot = btn.getAttribute('data-picker-slot') || '';
      var defaultQuery = btn.getAttribute('data-default-query') || '';
      var picker = document.querySelector('[data-unsplash-picker="' + postId + '"]');
      if (!picker) return;
      picker.hidden = false;
      picker.setAttribute('data-active-target', target);
      picker.setAttribute('data-active-slot', slot);
      var modeLabel = picker.querySelector('[data-picker-mode-label]');
      if (modeLabel) {
        modeLabel.textContent =
          target === 'inline'
            ? 'Choose in-article photo #' + String(Number(slot || '0') + 1)
            : 'Choose cover photo';
      }
      var queryInput = picker.querySelector('[data-picker-query="' + postId + '"]');
      if (queryInput && !queryInput.value.trim()) queryInput.value = defaultQuery;
      runUnsplashPickerSearch(postId);
    });
  });

  document.querySelectorAll('[data-close-unsplash-picker]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var postId = btn.getAttribute('data-close-unsplash-picker');
      var picker = document.querySelector('[data-unsplash-picker="' + postId + '"]');
      if (picker) picker.hidden = true;
    });
  });

  document.querySelectorAll('[data-picker-search-btn]').forEach(function(btn){
    btn.addEventListener('click', function(){
      runUnsplashPickerSearch(btn.getAttribute('data-picker-search-btn'));
    });
  });

  document.querySelectorAll('[data-picker-query]').forEach(function(input){
    input.addEventListener('keydown', function(ev){
      if (ev.key === 'Enter') {
        ev.preventDefault();
        runUnsplashPickerSearch(input.getAttribute('data-picker-query'));
      }
    });
  });

  // Admin: Run daily AI curator on demand & manage approved RSS feeds
  var runCuratorBtn = document.querySelector('[data-run-curator]');
  var curatorStatus = document.querySelector('[data-curator-status]');
  if (runCuratorBtn) {
    runCuratorBtn.addEventListener('click', function(){
      runCuratorBtn.disabled = true;
      if (curatorStatus) curatorStatus.textContent = 'Fetching topics & drafting via Gemini…';
      apiFetch('/api/admin/cron/run', { method: 'POST' }).then(function(r){
        runCuratorBtn.disabled = false;
        if (!r.ok) {
          var errMsg = (r.data && r.data.errors && r.data.errors.join('; ')) || r.data.message || 'Curator run failed.';
          if (curatorStatus) curatorStatus.textContent = errMsg;
          return;
        }
        var count = (r.data && r.data.createdPosts && r.data.createdPosts.length) || 0;
        if (curatorStatus) curatorStatus.textContent = 'Created ' + count + ' pending AI-assisted draft(s). Reloading…';
        window.location.reload();
      });
    });
  }

  document.querySelectorAll('[data-toggle-feed]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var id = btn.getAttribute('data-toggle-feed');
      apiFetch('/api/admin/feeds/' + encodeURIComponent(id) + '/toggle', { method: 'POST' }).then(function(r){
        if (r.ok) window.location.reload();
      });
    });
  });

  document.querySelectorAll('[data-delete-feed]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (!confirm('Remove this approved RSS feed?')) return;
      var id = btn.getAttribute('data-delete-feed');
      apiFetch('/api/admin/feeds/' + encodeURIComponent(id), { method: 'DELETE' }).then(function(r){
        if (r.ok) window.location.reload();
      });
    });
  });

  // Admin: Save / Clear reusable Adsterra ad slots
  document.querySelectorAll('[data-ad-slot-form]').forEach(function(form){
    var slotKey = form.getAttribute('data-ad-slot-form');
    var feedback = form.querySelector('[data-ad-slot-feedback]');
    var textarea = form.querySelector('textarea[name="code"]');
    var enabledBox = form.querySelector('input[name="enabled"]');

    function submitSlot(codeVal) {
      if (feedback) feedback.textContent = 'Saving…';
      apiFetch('/api/admin/ad-slots/' + encodeURIComponent(slotKey), {
        method: 'POST',
        body: {
          code: codeVal,
          enabled: enabledBox ? enabledBox.checked : true
        }
      }).then(function(r){
        if (!r.ok) {
          if (feedback) feedback.textContent = r.data.message || 'Could not save ad slot.';
          return;
        }
        window.location.reload();
      });
    }

    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      submitSlot(textarea ? textarea.value : '');
    });

    var clearBtn = form.querySelector('[data-clear-ad-slot]');
    if (clearBtn) {
      clearBtn.addEventListener('click', function(){
        if (textarea) textarea.value = '';
        submitSlot('');
      });
    }
  });

  // Markdown Studio Editor (Autosave + Live Sanitized Preview + Toolbar)
  var editorForm = document.getElementById('plumina-editor-form');
  if (editorForm) {
    var workspace = editorForm.querySelector('.editor-workspace');
    var mdInput = document.getElementById('editor-markdown-input');
    var previewOutput = document.getElementById('editor-preview-output');
    var autosaveLabel = document.querySelector('[data-autosave-status]');
    var statsLabel = document.querySelector('[data-editor-stats]');
    var statusPill = document.querySelector('[data-editor-status-pill]');
    var postIdInput = editorForm.querySelector('input[name="postId"]');
    var autosaveTimer = null;
    var previewTimer = null;

    function collectPayload(action) {
      var fd = new FormData(editorForm);
      return {
        postId: String(fd.get('postId') || ''),
        title: String(fd.get('title') || ''),
        slug: String(fd.get('slug') || ''),
        excerpt: String(fd.get('excerpt') || ''),
        contentMd: String(fd.get('contentMd') || ''),
        categoryId: String(fd.get('categoryId') || ''),
        coverTheme: String(fd.get('coverTheme') || 'prism-cyan'),
        coverImageUrl: String(fd.get('coverImageUrl') || ''),
        coverImageCredit: String(fd.get('coverImageCredit') || ''),
        tags: String(fd.get('tags') || ''),
        action: action || 'draft'
      };
    }

    function updatePreview() {
      if (!mdInput || !previewOutput) return;
      apiFetch('/api/markdown/preview', {
        method: 'POST',
        body: { markdown: mdInput.value }
      }).then(function(r){
        if (!r.ok) return;
        previewOutput.innerHTML = r.data.html || '';
        if (statsLabel) {
          statsLabel.textContent = String(r.data.wordCount || 0) + ' words • ' + String(r.data.readingTimeMinutes || 1) + ' min read';
        }
      });
    }

    function runAutosave() {
      var payload = collectPayload('draft');
      if (!payload.title.trim() && payload.contentMd.trim().length < 5) return;
      try {
        localStorage.setItem('plumina-draft-backup:' + (payload.postId || 'new'), JSON.stringify(payload));
      } catch (e) {}
      if (autosaveLabel) autosaveLabel.textContent = 'Saving…';
      apiFetch('/api/posts/autosave', { method: 'POST', body: payload }).then(function(r){
        if (!r.ok) {
          if (autosaveLabel) autosaveLabel.textContent = r.data.message || 'Autosave paused';
          return;
        }
        if (r.data.post && r.data.post.id) {
          if (postIdInput && !postIdInput.value) {
            postIdInput.value = r.data.post.id;
            editorForm.setAttribute('data-post-id', r.data.post.id);
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, '', '/studio/posts/' + r.data.post.id);
            }
          }
          var slugField = editorForm.querySelector('input[name="slug"]');
          if (slugField && !slugField.value && r.data.post.slug) slugField.value = r.data.post.slug;
          if (statusPill && r.data.post.status) {
            statusPill.textContent = r.data.post.status === 'pending' ? 'Pending Review' : r.data.post.status;
            statusPill.className = 'status-pill status-' + r.data.post.status;
          }
          if (autosaveLabel) {
            var now = new Date();
            autosaveLabel.textContent = 'Saved ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          }
        }
      });
    }

    editorForm.addEventListener('input', function(ev){
      clearTimeout(autosaveTimer);
      if (autosaveLabel) autosaveLabel.textContent = 'Unsaved changes…';
      autosaveTimer = setTimeout(runAutosave, 1600);

      if (ev.target === mdInput) {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(updatePreview, 350);
      }
    });

    // Mobile Write / Preview tabs
    editorForm.querySelectorAll('[data-editor-tab]').forEach(function(tab){
      tab.addEventListener('click', function(){
        var mode = tab.getAttribute('data-editor-tab');
        if (workspace) workspace.setAttribute('data-active-pane', mode);
        editorForm.querySelectorAll('[data-editor-tab]').forEach(function(t){
          var active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        if (mode === 'preview') updatePreview();
      });
    });

    // Markdown toolbar helpers
    var snippets = {
      h2: ['\\n## ', 'Section Heading\\n'],
      h3: ['\\n### ', 'Subheading\\n'],
      bold: ['**', 'bold text**'],
      italic: ['*', 'italic text*'],
      code: ['\\n\`\`\`ts\\n', '// code\\n\`\`\`\\n'],
      quote: ['\\n> ', 'Pull quote\\n'],
      list: ['\\n- ', 'List item\\n'],
      link: ['[', 'link text](https://example.com)']
    };
    editorForm.querySelectorAll('[data-md-insert]').forEach(function(btn){
      btn.addEventListener('click', function(){
        if (!mdInput) return;
        var kind = btn.getAttribute('data-md-insert');
        var pair = snippets[kind];
        if (!pair) return;
        var start = mdInput.selectionStart || 0;
        var end = mdInput.selectionEnd || 0;
        var selected = mdInput.value.slice(start, end);
        var insert = pair[0] + (selected || pair[1]);
        mdInput.value = mdInput.value.slice(0, start) + insert + mdInput.value.slice(end);
        mdInput.focus();
        mdInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });

    // Explicit Save Draft / Submit for Review / Publish Now buttons
    document.querySelectorAll('[data-save-action]').forEach(function(btn){
      btn.addEventListener('click', function(){
        clearTimeout(autosaveTimer);
        var action = btn.getAttribute('data-save-action');
        btn.disabled = true;
        apiFetch('/api/posts/save', { method: 'POST', body: collectPayload(action) }).then(function(r){
          btn.disabled = false;
          if (!r.ok) {
            alert(r.data.message || 'Could not save article.');
            return;
          }
          if (action === 'submit') {
            window.location.href = '/studio?msg=submitted';
          } else if (action === 'publish') {
            window.location.href = '/studio?msg=published';
          } else {
            if (postIdInput && r.data.post && r.data.post.id) {
              postIdInput.value = r.data.post.id;
              if (window.history && window.history.replaceState) {
                window.history.replaceState({}, '', '/studio/posts/' + r.data.post.id);
              }
            }
            if (autosaveLabel) autosaveLabel.textContent = 'Draft saved';
          }
        });
      });
    });
  }
})();`;
