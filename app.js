/* ==========================================================================
   Pustaka Pribadi — Web Novel Platform Logic
   Zero-dependency SPA with Reader Mode & Author Studio
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'webnovel_studio_data_v1';
  const READER_PREFS_KEY = 'webnovel_reader_prefs_v1';
  const PROGRESS_KEY = 'webnovel_reading_progress_v1';
  const LIKES_KEY = 'webnovel_likes_v1';

  const COVER_GRADIENTS = [
    { name: 'Senja', css: 'linear-gradient(145deg, #2C3E50 0%, #7B435B 55%, #D98A6C 100%)' },
    { name: 'Hutan Malam', css: 'linear-gradient(145deg, #0F2027 0%, #203A43 55%, #2C5364 100%)' },
    { name: 'Marun Klasik', css: 'linear-gradient(145deg, #3A1C2A 0%, #7C2A3B 60%, #B85D43 100%)' },
    { name: 'Langit Fajar', css: 'linear-gradient(145deg, #1E2A4A 0%, #4A5589 55%, #C89B7B 100%)' },
    { name: 'Zamrud Tua', css: 'linear-gradient(145deg, #16302B 0%, #2C5E4F 55%, #6B8E78 100%)' },
    { name: 'Tinta & Emas', css: 'linear-gradient(145deg, #1C1B1A 0%, #3E352B 60%, #A9844F 100%)' },
    { name: 'Lavender Kabut', css: 'linear-gradient(145deg, #2B2238 0%, #584673 55%, #A68BA8 100%)' },
    { name: 'Samudra', css: 'linear-gradient(145deg, #13293D 0%, #1B4965 55%, #5FA8D3 100%)' }
  ];

  const GENRE_OPTIONS = [
    'Fiksi Sastra',
    'Romansa',
    'Fantasi',
    'Misteri & Thriller',
    'Fiksi Ilmiah',
    'Horor',
    'Sejarah',
    'Petualangan',
    'Slice of Life',
    'Drama',
    'Komedi',
    'Lainnya'
  ];

  // State Aplikasi
  let appData = loadAppData();
  let readerPrefs = loadReaderPrefs();
  let readingProgress = loadJSON(PROGRESS_KEY, {});
  let likedChapters = loadJSON(LIKES_KEY, {});

  // UI transient state
  const uiState = {
    searchQuery: '',
    selectedGenre: 'Semua',
    studioTab: 'chapters', // 'chapters' | 'info' | 'site'
    selectedNovelId: appData.novels[0]?.id || null,
    selectedChapterId: appData.novels[0]?.chapters[0]?.id || null,
    settingsOpen: false
  };

  // DOM References
  const rootEl = document.getElementById('app-root');
  const progressBarEl = document.getElementById('reading-progress-bar');
  const toastContainerEl = document.getElementById('toast-container');
  const modalOverlayEl = document.getElementById('modal-overlay');
  const modalCardEl = document.getElementById('modal-card');

  // ========================================================================
  // Storage Helpers
  // ========================================================================
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function loadAppData() {
    const fallback = deepClone(window.INITIAL_NOVEL_SITE_DATA || {
      dataVersion: 'default',
      site: {
        brandName: 'Pustaka Pribadi',
        authorName: 'Penulis',
        tagline: 'Ruang cerita dan karya tulis orisinal.',
        bio: 'Selamat datang di ruang tulisku.',
        accentColor: '#B5533C'
      },
      novels: []
    });

    const saved = loadJSON(STORAGE_KEY, null);
    if (
      saved &&
      saved.site &&
      Array.isArray(saved.novels) &&
      (!fallback.dataVersion || saved.dataVersion === fallback.dataVersion)
    ) {
      return saved;
    }
    return fallback;
  }

  function saveAppData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
      applySiteBranding();
      return true;
    } catch (err) {
      showToast('Gagal menyimpan: penyimpanan browser penuh (coba gunakan sampul warna atau gambar lebih kecil).');
      return false;
    }
  }

  function loadReaderPrefs() {
    return Object.assign(
      { theme: 'light', font: 'serif', size: 19, lineHeight: 1.9 },
      loadJSON(READER_PREFS_KEY, {})
    );
  }

  function saveReaderPrefs() {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(readerPrefs));
    applyReaderPrefs();
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  // ========================================================================
  // Formatting & Utility Helpers
  // ========================================================================
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function countWords(text) {
    const cleaned = String(text || '').trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  function estimateReadMinutes(words) {
    return Math.max(1, Math.ceil(words / 210));
  }

  function formatDateId(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(new Date(iso));
    } catch {
      return '';
    }
  }

  function getPublishedChapters(novel) {
    return (novel.chapters || []).filter((ch) => ch.status === 'published');
  }

  function getTotalWords(novel, publishedOnly = true) {
    const list = publishedOnly ? getPublishedChapters(novel) : (novel.chapters || []);
    return list.reduce((sum, ch) => sum + countWords(ch.content), 0);
  }

  function renderNovelProse(rawText) {
    const blocks = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .trim()
      .split(/\n\s*\n/);

    return blocks
      .map((block) => {
        const trimmed = block.trim();
        if (!trimmed) return '';
        if (/^(\*\s*\*\s*\*|-\s*-\s*-)$/.test(trimmed)) {
          return '<div class="scene-break" aria-hidden="true">✦ ✦ ✦</div>';
        }
        if (trimmed.startsWith('>')) {
          const quoteBody = trimmed
            .split('\n')
            .map((line) => line.replace(/^>\s?/, ''))
            .join('<br />');
          return `<blockquote>${formatInline(quoteBody)}</blockquote>`;
        }
        return `<p>${formatInline(trimmed).replace(/\n/g, '<br />')}</p>`;
      })
      .join('');
  }

  function formatInline(text) {
    let safe = escapeHtml(text);
    // Bold **text**
    safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Italic *text*
    safe = safe.replace(/\*(.+?)\*/g, '<em>$1</em>');
    return safe;
  }

  function renderBookCover(novel, sizeClass = 'book-cover-md') {
    const hasImg = novel.coverType === 'image' && novel.coverImage;
    const bgStyle = hasImg
      ? `background-image: url('${escapeHtml(novel.coverImage)}')`
      : `background: ${novel.coverGradient || COVER_GRADIENTS[0].css}`;

    return `
      <div class="book-cover ${sizeClass} ${hasImg ? 'has-image' : ''}" style="${bgStyle}">
        <span class="book-cover-genre">${escapeHtml(novel.genre || 'Novel')}</span>
        <div class="book-cover-title">${escapeHtml(novel.title || 'Tanpa Judul')}</div>
        <div class="book-cover-author">${escapeHtml(appData.site.authorName || 'Penulis')}</div>
      </div>
    `;
  }

  function showToast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastContainerEl.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function openModal(html) {
    modalCardEl.innerHTML = html;
    modalOverlayEl.classList.remove('hidden');
  }

  function closeModal() {
    modalOverlayEl.classList.add('hidden');
    modalCardEl.innerHTML = '';
  }

  modalOverlayEl.addEventListener('click', (e) => {
    if (e.target === modalOverlayEl) closeModal();
  });

  // ========================================================================
  // Branding & Reader Theme Application
  // ========================================================================
  function applySiteBranding() {
    const brand = appData.site.brandName || 'Pustaka Pribadi';
    const author = appData.site.authorName || 'Penulis';
    document.title = `${brand} — Web Novel`;

    const headerBrand = document.getElementById('header-brand-name');
    const footerBrand = document.getElementById('footer-brand-name');
    const footerAuthor = document.getElementById('footer-author-credit');

    if (headerBrand) headerBrand.textContent = brand;
    if (footerBrand) footerBrand.textContent = brand;
    if (footerAuthor) {
      footerAuthor.textContent = `Ditulis dan diterbitkan secara mandiri oleh ${author}.`;
    }

    if (appData.site.accentColor) {
      document.documentElement.style.setProperty('--accent', appData.site.accentColor);
    }
  }

  function applyReaderPrefs(isReaderPage = false) {
    document.body.classList.remove('reader-theme-sepia', 'reader-theme-dark');
    if (isReaderPage) {
      if (readerPrefs.theme === 'sepia') document.body.classList.add('reader-theme-sepia');
      if (readerPrefs.theme === 'dark') document.body.classList.add('reader-theme-dark');
    }

    const fontMap = {
      serif: 'var(--font-serif)',
      sans: 'var(--font-sans)',
      display: 'Georgia, "Times New Roman", serif'
    };

    document.documentElement.style.setProperty('--reader-font-size', `${readerPrefs.size}px`);
    document.documentElement.style.setProperty('--reader-line-height', String(readerPrefs.lineHeight));
    document.documentElement.style.setProperty(
      '--reader-font-family',
      fontMap[readerPrefs.font] || fontMap.serif
    );
  }

  function updateNavHighlight(route) {
    document.querySelectorAll('[data-nav]').forEach((el) => el.classList.remove('active'));
    if (route === 'home') {
      document.querySelector('[data-nav="home"]')?.classList.add('active');
    } else if (route === 'about') {
      document.querySelector('[data-nav="about"]')?.classList.add('active');
    } else if (route === 'studio') {
      document.querySelector('[data-nav="studio"]')?.classList.add('active');
    }
  }

  // ========================================================================
  // Router
  // ========================================================================
  function parseRoute() {
    const hash = window.location.hash.replace(/^#/, '') || '/';
    const parts = hash.split('/').filter(Boolean);

    if (parts.length === 0) return { view: 'home' };
    if (parts[0] === 'tentang') return { view: 'about' };
    if (parts[0] === 'studio') return { view: 'studio' };
    if (parts[0] === 'novel' && parts[1]) return { view: 'novel', novelId: parts[1] };
    if (parts[0] === 'baca' && parts[1] && parts[2]) {
      return { view: 'reader', novelId: parts[1], chapterId: parts[2] };
    }
    return { view: 'home' };
  }

  function renderCurrentRoute() {
    const route = parseRoute();
    uiState.settingsOpen = false;
    progressBarEl.style.width = '0%';

    if (route.view === 'reader') {
      applyReaderPrefs(true);
      updateNavHighlight('');
      renderReaderView(route.novelId, route.chapterId);
    } else {
      applyReaderPrefs(false);
      if (route.view === 'home') {
        updateNavHighlight('home');
        renderHomeView();
      } else if (route.view === 'novel') {
        updateNavHighlight('home');
        renderNovelDetailView(route.novelId);
      } else if (route.view === 'about') {
        updateNavHighlight('about');
        renderAboutView();
      } else if (route.view === 'studio') {
        updateNavHighlight('studio');
        renderStudioView();
      }
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ========================================================================
  // VIEW 1: HOME (KATALOG NOVEL)
  // ========================================================================
  function renderHomeView() {
    const novels = appData.novels || [];
    const featured = novels[0];

    const genres = ['Semua', ...new Set(novels.map((n) => n.genre).filter(Boolean))];
    const filteredNovels = novels.filter((novel) => {
      const matchGenre = uiState.selectedGenre === 'Semua' || novel.genre === uiState.selectedGenre;
      const q = uiState.searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        (novel.title || '').toLowerCase().includes(q) ||
        (novel.synopsis || '').toLowerCase().includes(q) ||
        (novel.genre || '').toLowerCase().includes(q) ||
        (novel.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchGenre && matchQuery;
    });

    const featuredCardHtml = featured
      ? (() => {
          const pubCount = getPublishedChapters(featured).length;
          return `
            <a href="#/novel/${escapeHtml(featured.id)}" class="hero-featured-card">
              ${renderBookCover(featured, 'book-cover-sm')}
              <div class="hero-featured-info">
                <span class="badge badge-accent">Karya Unggulan</span>
                <h3>${escapeHtml(featured.title)}</h3>
                <p>${escapeHtml(featured.synopsis)}</p>
                <span style="font-size:0.82rem; font-weight:600; color:var(--accent);">
                  Baca sekarang (${pubCount} bab) →
                </span>
              </div>
            </a>
          `;
        })()
      : `
        <div class="empty-state">
          <h3>Belum ada novel</h3>
          <p>Mulai tulis novel pertamamu sekarang di Studio Penulis.</p>
          <a href="#/studio" class="btn btn-primary">Buka Studio Penulis</a>
        </div>
      `;

    const gridHtml = filteredNovels.length
      ? `<div class="novels-grid">
          ${filteredNovels
            .map((novel) => {
              const pubChapters = getPublishedChapters(novel);
              const totalWords = getTotalWords(novel, true);
              const badgeClass =
                novel.status === 'Tamat'
                  ? 'badge-success'
                  : novel.status === 'Hiatus'
                  ? 'badge-warning'
                  : 'badge-accent';

              return `
                <a href="#/novel/${escapeHtml(novel.id)}" class="novel-card">
                  ${renderBookCover(novel, 'book-cover-md')}
                  <div class="novel-card-meta">
                    <span class="badge ${badgeClass}">${escapeHtml(novel.status || 'Sedang Ditulis')}</span>
                    <span style="font-size:0.78rem; color:var(--text-subtle);">${escapeHtml(novel.genre || '')}</span>
                  </div>
                  <h3 class="novel-card-title">${escapeHtml(novel.title)}</h3>
                  <p class="novel-card-synopsis">${escapeHtml(novel.synopsis || 'Belum ada sinopsis.')}</p>
                  <div class="novel-card-footer">
                    <span>${pubChapters.length} Bab</span>
                    <span>~${estimateReadMinutes(totalWords)} mnt baca</span>
                  </div>
                </a>
              `;
            })
            .join('')}
        </div>`
      : `
        <div class="empty-state">
          <h3>Cerita tidak ditemukan</h3>
          <p>Coba kata kunci atau filter genre lain, atau tambahkan karya baru di Studio Penulis.</p>
          <button class="btn btn-secondary" id="reset-filter-btn">Tampilkan Semua</button>
        </div>
      `;

    rootEl.innerHTML = `
      <section class="hero-section">
        <div class="container hero-grid">
          <div>
            <div class="hero-eyebrow">✦ Koleksi Karya ${escapeHtml(appData.site.authorName)}</div>
            <h1 class="hero-title">${escapeHtml(appData.site.tagline || 'Ruang cerita dan imajinasi.')}</h1>
            <p class="hero-desc">${escapeHtml(appData.site.bio)}</p>
            <div class="hero-actions">
              ${
                featured
                  ? `<a href="#/novel/${escapeHtml(featured.id)}" class="btn btn-primary">Mulai Membaca</a>`
                  : ''
              }
              <a href="#/studio" class="btn btn-secondary">Tulis Novel Baru</a>
            </div>
          </div>
          <div>${featuredCardHtml}</div>
        </div>
      </section>

      <section class="library-section">
        <div class="container">
          <div class="section-header">
            <div>
              <h2 class="section-title">Rak Novel</h2>
              <p class="section-subtitle">${novels.length} judul tersedia di pustaka ini</p>
            </div>
            <div class="library-controls">
              <div class="search-input-wrap">
                <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input type="search" id="novel-search-input" class="search-input" placeholder="Cari judul atau genre..." value="${escapeHtml(uiState.searchQuery)}" />
              </div>
            </div>
          </div>

          <div class="genre-pills" id="genre-pills">
            ${genres
              .map(
                (g) => `
              <button class="genre-pill ${uiState.selectedGenre === g ? 'active' : ''}" data-genre="${escapeHtml(g)}">
                ${escapeHtml(g)}
              </button>
            `
              )
              .join('')}
          </div>

          ${gridHtml}
        </div>
      </section>
    `;

    // Bind events
    const searchInput = document.getElementById('novel-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        uiState.searchQuery = e.target.value;
        renderHomeView();
        const fresh = document.getElementById('novel-search-input');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(fresh.value.length, fresh.value.length);
        }
      });
    }

    document.querySelectorAll('.genre-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.selectedGenre = btn.dataset.genre;
        renderHomeView();
      });
    });

    document.getElementById('reset-filter-btn')?.addEventListener('click', () => {
      uiState.searchQuery = '';
      uiState.selectedGenre = 'Semua';
      renderHomeView();
    });
  }

  // ========================================================================
  // VIEW 2: NOVEL DETAIL & DAFTAR BAB
  // ========================================================================
  function renderNovelDetailView(novelId) {
    const novel = appData.novels.find((n) => n.id === novelId);
    if (!novel) {
      rootEl.innerHTML = `
        <section class="novel-detail-section">
          <div class="container">
            <div class="empty-state">
              <h3>Novel tidak ditemukan</h3>
              <p>Mungkin novel ini telah dihapus atau alamat tautan berubah.</p>
              <a href="#/" class="btn btn-primary">Kembali ke Beranda</a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const publishedChapters = getPublishedChapters(novel);
    const totalWords = getTotalWords(novel, true);
    const savedChapterId = readingProgress[novel.id];
    const resumeChapter = publishedChapters.find((c) => c.id === savedChapterId) || publishedChapters[0];
    const isResuming = Boolean(savedChapterId && publishedChapters.some((c) => c.id === savedChapterId));

    const tagsHtml = (novel.tags || [])
      .map((t) => `<span class="badge badge-neutral">#${escapeHtml(t)}</span>`)
      .join(' ');

    const partsRoadmapHtml =
      Array.isArray(novel.parts) && novel.parts.length
        ? `
          <div class="parts-roadmap-card">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
              <h2 class="section-title" style="font-size:1.55rem;">Perjalanan Cerita</h2>
              ${
                novel.targetChapters
                  ? `<span style="font-size:0.84rem; color:var(--text-subtle);">Target: ${novel.targetChapters} bab · ${(novel.targetWords || 40000).toLocaleString('id-ID')} kata</span>`
                  : ''
              }
            </div>
            <div class="parts-roadmap-grid">
              ${novel.parts
                .map((part) => {
                  const countInPart = publishedChapters.filter(
                    (c) => c.partId === part.id || c.partLabel === part.label
                  ).length;
                  return `
                    <div class="part-step-item ${countInPart > 0 ? 'has-chapters' : ''}">
                      <div class="part-step-label">${escapeHtml(part.label)}</div>
                      <div class="part-step-sub">${escapeHtml(part.subtitle || '')}</div>
                      <div class="part-step-count">${countInPart > 0 ? `${countInPart} bab tersedia` : 'Segera hadir'}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
        : '';

    let lastRenderedPart = null;
    const chaptersListHtml = publishedChapters.length
      ? publishedChapters
          .map((ch, idx) => {
            const words = countWords(ch.content);
            const partObj = (novel.parts || []).find((p) => p.id === ch.partId);
            const partLabel = ch.partLabel || partObj?.label || '';
            const partSub = ch.partSubtitle || partObj?.subtitle || '';
            let partHeaderHtml = '';
            if (partLabel && partLabel !== lastRenderedPart) {
              lastRenderedPart = partLabel;
              partHeaderHtml = `
                <div class="toc-part-header">
                  <div class="toc-part-label">${escapeHtml(partLabel)}</div>
                  ${partSub ? `<div class="toc-part-subtitle">${escapeHtml(partSub)}</div>` : ''}
                </div>
              `;
            }
            return `
              ${partHeaderHtml}
              <a href="#/baca/${escapeHtml(novel.id)}/${escapeHtml(ch.id)}" class="chapter-row">
                <div class="chapter-row-left">
                  <span class="chapter-num">Bab ${idx + 1}</span>
                  <span class="chapter-title-text">${escapeHtml(ch.title || 'Tanpa Judul')}</span>
                </div>
                <span class="chapter-meta">${words.toLocaleString('id-ID')} kata · ~${estimateReadMinutes(words)} mnt</span>
              </a>
            `;
          })
          .join('')
      : `
        <div class="empty-state" style="margin-top:16px;">
          <h3>Belum ada bab yang diterbitkan</h3>
          <p>Tambahkan dan terbitkan bab pertamamu di Studio Penulis.</p>
          <a href="#/studio" class="btn btn-primary" id="jump-to-studio-btn">Tulis Bab Pertama</a>
        </div>
      `;

    rootEl.innerHTML = `
      <section class="novel-detail-section">
        <div class="container">
          <a href="#/" class="back-link">← Kembali ke Rak Novel</a>

          <div class="novel-detail-hero">
            ${renderBookCover(novel, 'book-cover-lg')}
            <div>
              <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                <span class="badge badge-accent">${escapeHtml(novel.genre || 'Novel')}</span>
                <span class="badge badge-success">${escapeHtml(novel.status || 'Sedang Ditulis')}</span>
                ${tagsHtml}
              </div>

              <h1 class="novel-detail-title">${escapeHtml(novel.title)}</h1>
              ${novel.subtitle ? `<p class="novel-detail-subtitle">${escapeHtml(novel.subtitle)}</p>` : ''}

              <div class="novel-stats-row">
                <span>Penulis: <strong>${escapeHtml(appData.site.authorName)}</strong></span>
                <span><strong>${publishedChapters.length}</strong> Bab</span>
                <span><strong>${totalWords.toLocaleString('id-ID')}</strong> Kata</span>
                <span>Diperbarui: <strong>${formatDateId(novel.updatedAt)}</strong></span>
              </div>

              <div class="novel-synopsis-full">${escapeHtml(novel.synopsis || 'Belum ada sinopsis.')}</div>

              <div class="novel-detail-actions">
                ${
                  resumeChapter
                    ? `<a href="#/baca/${escapeHtml(novel.id)}/${escapeHtml(resumeChapter.id)}" class="btn btn-primary">
                        ${isResuming ? 'Lanjutkan Membaca' : 'Mulai Membaca (Bab 1)'}
                      </a>`
                    : ''
                }
                <button class="btn btn-secondary" id="share-novel-btn">Salin Tautan</button>
                <button class="btn btn-ghost" id="edit-this-novel-btn">Edit di Studio</button>
              </div>
            </div>
          </div>

          ${partsRoadmapHtml}

          <div class="chapters-card">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
              <h2 class="section-title" style="font-size:1.65rem;">Daftar Isi</h2>
              <span style="font-size:0.86rem; color:var(--text-subtle);">${publishedChapters.length} bab diterbitkan</span>
            </div>
            <div class="chapters-list">${chaptersListHtml}</div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('share-novel-btn')?.addEventListener('click', () => {
      const url = window.location.href;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => showToast('Tautan novel disalin!'));
      } else {
        showToast('Salin tautan dari bilah alamat browser.');
      }
    });

    document.getElementById('edit-this-novel-btn')?.addEventListener('click', () => {
      uiState.selectedNovelId = novel.id;
      uiState.selectedChapterId = novel.chapters[0]?.id || null;
      uiState.studioTab = 'chapters';
      window.location.hash = '#/studio';
    });

    document.getElementById('jump-to-studio-btn')?.addEventListener('click', () => {
      uiState.selectedNovelId = novel.id;
      uiState.studioTab = 'chapters';
    });
  }

  // ========================================================================
  // VIEW 3: IMMERSIVE READER
  // ========================================================================
  function renderReaderView(novelId, chapterId) {
    const novel = appData.novels.find((n) => n.id === novelId);
    const chapters = novel ? getPublishedChapters(novel) : [];
    const currentIndex = chapters.findIndex((c) => c.id === chapterId);
    const chapter = currentIndex >= 0 ? chapters[currentIndex] : null;

    if (!novel || !chapter) {
      rootEl.innerHTML = `
        <section class="novel-detail-section">
          <div class="container">
            <div class="empty-state">
              <h3>Bab tidak ditemukan</h3>
              <p>Bab ini mungkin masih berstatus Draft atau sudah dihapus.</p>
              <a href="#/" class="btn btn-primary">Kembali ke Beranda</a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    // Simpan progres baca
    readingProgress[novel.id] = chapter.id;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(readingProgress));

    const prevCh = currentIndex > 0 ? chapters[currentIndex - 1] : null;
    const nextCh = currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;
    const words = countWords(chapter.content);
    const likeKey = `${novel.id}:${chapter.id}`;
    const isLiked = Boolean(likedChapters[likeKey]);

    rootEl.innerHTML = `
      <div class="reader-toolbar">
        <div class="container reader-toolbar-inner">
          <div class="reader-breadcrumb">
            <a href="#/novel/${escapeHtml(novel.id)}">← ${escapeHtml(novel.title)}</a>
            <span>/</span>
            <span>Bab ${currentIndex + 1}</span>
          </div>

          <div class="reader-controls-group">
            <select id="chapter-jump-select" class="form-select" style="padding:6px 12px; font-size:0.84rem; width:auto; max-width:200px;" aria-label="Pilih bab">
              ${chapters
                .map(
                  (c, i) => `
                <option value="${escapeHtml(c.id)}" ${c.id === chapter.id ? 'selected' : ''}>
                  Bab ${i + 1}: ${escapeHtml(c.title)}
                </option>
              `
                )
                .join('')}
            </select>

            <button class="btn btn-secondary btn-sm" id="toggle-reader-settings" aria-expanded="false">
              Aa Tampilan
            </button>

            <div class="reader-settings-panel hidden" id="reader-settings-panel">
              <div class="settings-group">
                <span class="settings-label">Tema Kertas</span>
                <div class="theme-swatches">
                  <button class="theme-swatch light ${readerPrefs.theme === 'light' ? 'active' : ''}" data-theme="light">Terang</button>
                  <button class="theme-swatch sepia ${readerPrefs.theme === 'sepia' ? 'active' : ''}" data-theme="sepia">Sepia</button>
                  <button class="theme-swatch dark ${readerPrefs.theme === 'dark' ? 'active' : ''}" data-theme="dark">Gelap</button>
                </div>
              </div>

              <div class="settings-group">
                <span class="settings-label">Jenis Huruf</span>
                <div class="segmented-control">
                  <button class="seg-btn ${readerPrefs.font === 'serif' ? 'active' : ''}" data-font="serif">Lora</button>
                  <button class="seg-btn ${readerPrefs.font === 'display' ? 'active' : ''}" data-font="display">Georgia</button>
                  <button class="seg-btn ${readerPrefs.font === 'sans' ? 'active' : ''}" data-font="sans">Sans</button>
                </div>
              </div>

              <div class="settings-group">
                <span class="settings-label">Ukuran Huruf</span>
                <div class="font-size-stepper">
                  <button class="btn-icon" id="font-dec-btn" aria-label="Perkecil huruf">A-</button>
                  <strong id="font-size-val">${readerPrefs.size}px</strong>
                  <button class="btn-icon" id="font-inc-btn" aria-label="Perbesar huruf">A+</button>
                </div>
              </div>

              <div class="settings-group">
                <span class="settings-label">Jarak Baris</span>
                <div class="segmented-control">
                  <button class="seg-btn ${readerPrefs.lineHeight === 1.65 ? 'active' : ''}" data-lh="1.65">Rapat</button>
                  <button class="seg-btn ${readerPrefs.lineHeight === 1.9 ? 'active' : ''}" data-lh="1.9">Nyaman</button>
                  <button class="seg-btn ${readerPrefs.lineHeight === 2.2 ? 'active' : ''}" data-lh="2.2">Lega</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <article class="reader-article">
        <div class="container-narrow">
          <header class="reader-header">
            ${
              (() => {
                const pObj = (novel.parts || []).find((p) => p.id === chapter.partId);
                const pLabel = chapter.partLabel || pObj?.label || '';
                const pSub = chapter.partSubtitle || pObj?.subtitle || '';
                return pLabel
                  ? `<div class="reader-part-banner">
                      <div class="reader-part-label">${escapeHtml(pLabel)}</div>
                      ${pSub ? `<div class="reader-part-sub">${escapeHtml(pSub)}</div>` : ''}
                    </div>`
                  : '';
              })()
            }
            <div class="reader-chapter-label">Bab ${currentIndex + 1}</div>
            <h1 class="reader-chapter-title">${escapeHtml(chapter.title)}</h1>
            <div class="reader-chapter-meta">
              ${escapeHtml(appData.site.authorName)} · ${words.toLocaleString('id-ID')} kata · ~${estimateReadMinutes(words)} menit baca
            </div>
          </header>

          <div class="reader-content">
            ${renderNovelProse(chapter.content)}
          </div>

          <footer class="reader-footer-box">
            <div class="reader-appreciation">
              <p style="margin:0; font-size:0.9rem; color:var(--text-muted);">Menyukai bab ini? Berikan apresiasi untuk penulis!</p>
              <button class="like-btn ${isLiked ? 'liked' : ''}" id="like-chapter-btn">
                <span>${isLiked ? '❤️' : '🤍'}</span>
                <span>Apresiasi (<span id="like-count">${chapter.likes || 0}</span>)</span>
              </button>
            </div>

            <div class="reader-nav-buttons">
              <div class="reader-nav-prev">
                ${
                  prevCh
                    ? `<a href="#/baca/${escapeHtml(novel.id)}/${escapeHtml(prevCh.id)}" class="btn btn-secondary">← Bab Sebelumnya</a>`
                    : ''
                }
              </div>
              <div class="reader-nav-toc">
                <a href="#/novel/${escapeHtml(novel.id)}" class="btn btn-ghost">Daftar Isi</a>
              </div>
              <div class="reader-nav-next">
                ${
                  nextCh
                    ? `<a href="#/baca/${escapeHtml(novel.id)}/${escapeHtml(nextCh.id)}" class="btn btn-primary">Bab Selanjutnya →</a>`
                    : `<a href="#/novel/${escapeHtml(novel.id)}" class="btn btn-secondary">Selesai · Kembali ke Detail</a>`
                }
              </div>
            </div>
          </footer>
        </div>
      </article>
    `;

    // Bind reader events
    document.getElementById('chapter-jump-select')?.addEventListener('change', (e) => {
      window.location.hash = `#/baca/${novel.id}/${e.target.value}`;
    });

    const panel = document.getElementById('reader-settings-panel');
    document.getElementById('toggle-reader-settings')?.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.toggle('hidden');
    });

    panel?.addEventListener('click', (e) => e.stopPropagation());

    panel?.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        readerPrefs.theme = btn.dataset.theme;
        saveReaderPrefs();
        applyReaderPrefs(true);
        panel.querySelectorAll('[data-theme]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    panel?.querySelectorAll('[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        readerPrefs.font = btn.dataset.font;
        saveReaderPrefs();
        applyReaderPrefs(true);
        panel.querySelectorAll('[data-font]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    panel?.querySelectorAll('[data-lh]').forEach((btn) => {
      btn.addEventListener('click', () => {
        readerPrefs.lineHeight = parseFloat(btn.dataset.lh);
        saveReaderPrefs();
        applyReaderPrefs(true);
        panel.querySelectorAll('[data-lh]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('font-dec-btn')?.addEventListener('click', () => {
      readerPrefs.size = Math.max(15, readerPrefs.size - 1);
      saveReaderPrefs();
      applyReaderPrefs(true);
      document.getElementById('font-size-val').textContent = `${readerPrefs.size}px`;
    });

    document.getElementById('font-inc-btn')?.addEventListener('click', () => {
      readerPrefs.size = Math.min(26, readerPrefs.size + 1);
      saveReaderPrefs();
      applyReaderPrefs(true);
      document.getElementById('font-size-val').textContent = `${readerPrefs.size}px`;
    });

    document.getElementById('like-chapter-btn')?.addEventListener('click', () => {
      const btn = document.getElementById('like-chapter-btn');
      if (likedChapters[likeKey]) {
        delete likedChapters[likeKey];
        chapter.likes = Math.max(0, (chapter.likes || 1) - 1);
        btn.classList.remove('liked');
        btn.querySelector('span').textContent = '🤍';
      } else {
        likedChapters[likeKey] = true;
        chapter.likes = (chapter.likes || 0) + 1;
        btn.classList.add('liked');
        btn.querySelector('span').textContent = '❤️';
        showToast('Terima kasih atas apresiasimu!');
      }
      document.getElementById('like-count').textContent = chapter.likes;
      localStorage.setItem(LIKES_KEY, JSON.stringify(likedChapters));
      saveAppData();
    });
  }

  // ========================================================================
  // VIEW 4: TENTANG PENULIS
  // ========================================================================
  function renderAboutView() {
    const totalNovels = appData.novels.length;
    const totalChapters = appData.novels.reduce((s, n) => s + getPublishedChapters(n).length, 0);
    const totalWords = appData.novels.reduce((s, n) => s + getTotalWords(n, true), 0);
    const initial = (appData.site.authorName || 'P').trim().charAt(0).toUpperCase();

    rootEl.innerHTML = `
      <section class="about-section">
        <div class="container-narrow">
          <div class="about-card">
            <div class="about-avatar">${escapeHtml(initial)}</div>
            <div class="hero-eyebrow">Tentang Penulis</div>
            <h1 class="section-title" style="font-size:2.4rem;">${escapeHtml(appData.site.authorName)}</h1>
            <p style="color:var(--text-subtle); margin:4px 0 0;">Pendiri & Penulis di ${escapeHtml(appData.site.brandName)}</p>

            <div class="about-bio">${escapeHtml(appData.site.bio)}</div>

            <div class="novel-stats-row">
              <span><strong>${totalNovels}</strong> Novel</span>
              <span><strong>${totalChapters}</strong> Bab Diterbitkan</span>
              <span><strong>${totalWords.toLocaleString('id-ID')}</strong> Total Kata</span>
            </div>

            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <a href="#/" class="btn btn-primary">Jelajahi Karya</a>
              <a href="#/studio" class="btn btn-secondary" id="edit-profile-shortcut">Edit Profil Penulis</a>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('edit-profile-shortcut')?.addEventListener('click', () => {
      uiState.studioTab = 'site';
    });
  }

  // ========================================================================
  // VIEW 5: STUDIO PENULIS (AUTHOR MODE)
  // ========================================================================
  function renderStudioView() {
    if (!appData.novels.some((n) => n.id === uiState.selectedNovelId)) {
      uiState.selectedNovelId = appData.novels[0]?.id || null;
    }

    const activeNovel = appData.novels.find((n) => n.id === uiState.selectedNovelId) || null;
    if (activeNovel && !activeNovel.chapters.some((c) => c.id === uiState.selectedChapterId)) {
      uiState.selectedChapterId = activeNovel.chapters[0]?.id || null;
    }

    const sidebarListHtml = appData.novels.length
      ? appData.novels
          .map((n) => {
            const bg =
              n.coverType === 'image' && n.coverImage
                ? `background-image:url('${escapeHtml(n.coverImage)}')`
                : `background:${n.coverGradient || COVER_GRADIENTS[0].css}`;
            const pubCount = getPublishedChapters(n).length;
            return `
              <button class="studio-novel-item ${n.id === uiState.selectedNovelId ? 'active' : ''}" data-select-novel="${escapeHtml(n.id)}">
                <div class="studio-mini-cover" style="${bg}"></div>
                <div class="studio-novel-item-info">
                  <div class="studio-novel-item-title">${escapeHtml(n.title)}</div>
                  <div class="studio-novel-item-sub">${n.chapters.length} bab (${pubCount} terbit)</div>
                </div>
              </button>
            `;
          })
          .join('')
      : `<p style="font-size:0.85rem; color:var(--text-subtle); text-align:center; padding:16px 0;">Belum ada novel. Klik "+ Novel Baru" untuk memulai!</p>`;

    let mainPanelHtml = '';
    if (uiState.studioTab === 'site') {
      mainPanelHtml = renderSiteProfileForm();
    } else if (!activeNovel) {
      mainPanelHtml = `
        <div class="empty-state">
          <h3>Mulai Karya Pertamamu</h3>
          <p>Klik tombol di bawah untuk membuat judul novel baru dan mulai menulis bab pertama.</p>
          <button class="btn btn-primary" id="empty-create-novel-btn">+ Buat Novel Baru</button>
        </div>
      `;
    } else if (uiState.studioTab === 'info') {
      mainPanelHtml = renderNovelInfoForm(activeNovel);
    } else if (uiState.studioTab === 'blueprint') {
      mainPanelHtml = renderNovelBlueprint(activeNovel);
    } else {
      mainPanelHtml = renderChaptersStudio(activeNovel);
    }

    rootEl.innerHTML = `
      <section class="studio-section">
        <div class="container">
          <div class="studio-topbar">
            <div>
              <div class="hero-eyebrow" style="margin-bottom:4px;">Mode Penulis</div>
              <h1 class="section-title">Studio Penulis</h1>
            </div>
            <div class="studio-topbar-actions">
              <button class="btn btn-secondary btn-sm" id="backup-import-btn">Impor Backup</button>
              <button class="btn btn-secondary btn-sm" id="backup-export-btn">Simpan Backup (.json)</button>
              <button class="btn btn-primary btn-sm" id="publish-guide-btn">🚀 Publikasikan ke Internet</button>
              <input type="file" id="import-json-input" accept=".json" class="hidden" />
            </div>
          </div>

          <div class="studio-layout">
            <aside class="studio-sidebar">
              <div class="studio-sidebar-header">
                <h3>Novel Kamu (${appData.novels.length})</h3>
                <button class="btn btn-primary btn-sm" id="create-novel-btn">+ Baru</button>
              </div>
              <div class="studio-novel-list">${sidebarListHtml}</div>
            </aside>

            <div class="studio-panel">
              <div class="studio-tabs">
                <button class="studio-tab ${uiState.studioTab === 'chapters' ? 'active' : ''}" data-studio-tab="chapters">✍️ Tulis & Kelola Bab</button>
                <button class="studio-tab ${uiState.studioTab === 'blueprint' ? 'active' : ''}" data-studio-tab="blueprint">🧭 Rencana & Target</button>
                <button class="studio-tab ${uiState.studioTab === 'info' ? 'active' : ''}" data-studio-tab="info">📘 Detail & Sampul Novel</button>
                <button class="studio-tab ${uiState.studioTab === 'site' ? 'active' : ''}" data-studio-tab="site">⚙️ Profil Web & Penulis</button>
              </div>
              ${mainPanelHtml}
            </div>
          </div>
        </div>
      </section>
    `;

    bindStudioEvents(activeNovel);
  }

  function renderChaptersStudio(novel) {
    const activeChapter = novel.chapters.find((c) => c.id === uiState.selectedChapterId) || null;

    const listHtml = novel.chapters.length
      ? novel.chapters
          .map(
            (ch, idx) => `
          <div class="chapter-studio-row ${ch.id === uiState.selectedChapterId ? 'editing' : ''}">
            <div style="min-width:0; flex:1; cursor:pointer;" data-edit-chapter="${escapeHtml(ch.id)}">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong style="font-size:0.86rem; color:var(--accent);">Bab ${idx + 1}</strong>
                <span style="font-weight:600; font-size:0.94rem;">${escapeHtml(ch.title || 'Tanpa Judul')}</span>
                <span class="badge ${ch.status === 'published' ? 'badge-success' : 'badge-warning'}">
                  ${ch.status === 'published' ? 'Terbit' : 'Draft'}
                </span>
              </div>
              <div style="font-size:0.78rem; color:var(--text-subtle); margin-top:2px;">
                ${countWords(ch.content).toLocaleString('id-ID')} kata · Diperbarui ${formatDateId(ch.updatedAt)}
              </div>
            </div>
            <div class="chapter-studio-actions">
              <button class="btn-icon" title="Naikkan urutan" data-move-up="${escapeHtml(ch.id)}" ${idx === 0 ? 'disabled style="opacity:0.35"' : ''}>↑</button>
              <button class="btn-icon" title="Turunkan urutan" data-move-down="${escapeHtml(ch.id)}" ${idx === novel.chapters.length - 1 ? 'disabled style="opacity:0.35"' : ''}>↓</button>
              <button class="btn btn-secondary btn-sm" data-edit-chapter="${escapeHtml(ch.id)}">Edit</button>
              <button class="btn btn-danger btn-sm" data-delete-chapter="${escapeHtml(ch.id)}">Hapus</button>
            </div>
          </div>
        `
          )
          .join('')
      : `<div class="callout-box">Novel <strong>${escapeHtml(novel.title)}</strong> belum punya bab. Klik <strong>"+ Tambah Bab Baru"</strong> di atas untuk mulai menulis!</div>`;

    const editorHtml = activeChapter
      ? (() => {
          const words = countWords(activeChapter.content);
          return `
            <div class="editor-card">
              <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
                <h3 style="margin:0; font-family:var(--font-display); font-size:1.55rem;">Editor Bab</h3>
                <div style="display:flex; gap:8px; align-items:center;">
                  ${
                    activeChapter.status === 'published'
                      ? `<a href="#/baca/${escapeHtml(novel.id)}/${escapeHtml(activeChapter.id)}" class="btn btn-ghost btn-sm">Lihat Tampilan Pembaca ↗</a>`
                      : ''
                  }
                </div>
              </div>

              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label" for="chapter-title-input">Judul Bab</label>
                  <input type="text" id="chapter-title-input" class="form-input" value="${escapeHtml(activeChapter.title)}" placeholder="Contoh: Sebelum Kita Memiliki Nama" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="chapter-status-select">Status Publikasi</label>
                  <select id="chapter-status-select" class="form-select">
                    <option value="published" ${activeChapter.status === 'published' ? 'selected' : ''}>Terbitkan (Tampil untuk Pembaca)</option>
                    <option value="draft" ${activeChapter.status === 'draft' ? 'selected' : ''}>Draft (Hanya di Studio)</option>
                  </select>
                </div>
                ${
                  Array.isArray(novel.parts) && novel.parts.length
                    ? `<div class="form-group full">
                        <label class="form-label" for="chapter-part-select">Bagian Novel</label>
                        <select id="chapter-part-select" class="form-select">
                          <option value="">— Tanpa Bagian —</option>
                          ${novel.parts
                            .map(
                              (p) =>
                                `<option value="${escapeHtml(p.id)}" ${activeChapter.partId === p.id ? 'selected' : ''}>${escapeHtml(p.label)} (${escapeHtml(p.subtitle || '')})</option>`
                            )
                            .join('')}
                        </select>
                      </div>`
                    : ''
                }
              </div>

              <div class="form-group">
                <label class="form-label" for="chapter-content-input">Isi Cerita</label>
                <div class="editor-toolbar">
                  <div class="editor-format-btns">
                    <button type="button" class="format-btn" data-fmt="bold" title="Tebal"><strong>B</strong> Tebal</button>
                    <button type="button" class="format-btn" data-fmt="italic" title="Miring"><em>I</em> Miring</button>
                    <button type="button" class="format-btn" data-fmt="quote" title="Kutipan / Surat">❝ Kutipan</button>
                    <button type="button" class="format-btn" data-fmt="break" title="Pemisah adegan">✦ Pemisah Adegan</button>
                  </div>
                  <span style="font-size:0.78rem; color:var(--text-subtle);">Tekan Enter 2× untuk paragraf baru</span>
                </div>
                <textarea id="chapter-content-input" class="editor-textarea" placeholder="Mulailah menulis ceritamu di sini...">${escapeHtml(activeChapter.content)}</textarea>
                <div class="editor-statusbar">
                  <span id="live-word-count">${words.toLocaleString('id-ID')} kata · ~${estimateReadMinutes(words)} menit baca</span>
                  <span id="autosave-status">Tersimpan otomatis di browser</span>
                </div>
              </div>

              <div style="display:flex; justify-content:flex-end; gap:10px;">
                <button class="btn btn-primary" id="save-chapter-btn">Simpan Bab</button>
              </div>
            </div>
          `;
        })()
      : '';

    return `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
        <div>
          <h2 style="margin:0; font-family:var(--font-display); font-size:1.7rem;">${escapeHtml(novel.title)}</h2>
          <span style="font-size:0.84rem; color:var(--text-subtle);">Pilih bab untuk diedit atau tambah bab baru.</span>
        </div>
        <button class="btn btn-primary btn-sm" id="add-chapter-btn">+ Tambah Bab Baru</button>
      </div>

      <div class="chapter-studio-list">${listHtml}</div>
      ${editorHtml}
    `;
  }

  function renderNovelBlueprint(novel) {
    const totalChapters = novel.chapters.length;
    const totalWords = getTotalWords(novel, false);
    const targetChapters = novel.targetChapters || 30;
    const targetWords = novel.targetWords || 40000;
    const chPct = Math.min(100, Math.round((totalChapters / targetChapters) * 100));
    const wordPct = Math.min(100, Math.round((totalWords / targetWords) * 100));
    const id = novel.storyIdentity || {};
    const parts = novel.parts || [];

    return `
      <div class="target-progress-card">
        <h3 style="margin:0; font-family:var(--font-display); font-size:1.5rem;">Progres Penulisan Naskah</h3>
        <div class="progress-metrics">
          <div>
            <div class="progress-metric-head">
              <span>Target Bab</span>
              <strong>${totalChapters} / ${targetChapters} bab (${chPct}%)</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.max(2, chPct)}%"></div></div>
          </div>
          <div>
            <div class="progress-metric-head">
              <span>Target Kata</span>
              <strong>${totalWords.toLocaleString('id-ID')} / ${targetWords.toLocaleString('id-ID')} kata (${wordPct}%)</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.max(2, wordPct)}%"></div></div>
          </div>
        </div>
      </div>

      ${
        Object.keys(id).length
          ? `<h3 style="margin:0 0 12px; font-family:var(--font-display); font-size:1.45rem;">Identitas Cerita</h3>
             <div class="blueprint-grid">
               ${id.protagonist ? `<div class="blueprint-item"><strong>Tokoh Utama</strong><p>${escapeHtml(id.protagonist)}</p></div>` : ''}
               ${id.maleLead ? `<div class="blueprint-item"><strong>Tokoh Laki-Laki</strong><p>${escapeHtml(id.maleLead)}</p></div>` : ''}
               ${id.setting ? `<div class="blueprint-item"><strong>Latar</strong><p>${escapeHtml(id.setting)}</p></div>` : ''}
               ${id.conflict ? `<div class="blueprint-item"><strong>Konflik Utama</strong><p>${escapeHtml(id.conflict)}</p></div>` : ''}
               ${id.resolution ? `<div class="blueprint-item"><strong>Penyelesaian</strong><p>${escapeHtml(id.resolution)}</p></div>` : ''}
             </div>`
          : ''
      }

      ${
        parts.length
          ? `<h3 style="margin:0 0 12px; font-family:var(--font-display); font-size:1.45rem;">Struktur 5 Bagian Besar</h3>
             <div class="parts-roadmap-grid" style="margin-top:0;">
               ${parts
                 .map((part) => {
                   const cnt = novel.chapters.filter((c) => c.partId === part.id).length;
                   return `
                     <div class="part-step-item ${cnt > 0 ? 'has-chapters' : ''}">
                       <div class="part-step-label">${escapeHtml(part.label)}</div>
                       <div class="part-step-sub">${escapeHtml(part.subtitle || '')}</div>
                       <div class="part-step-count">${cnt} bab ditulis</div>
                     </div>
                   `;
                 })
                 .join('')}
             </div>`
          : ''
      }
    `;
  }

  function renderNovelInfoForm(novel) {
    return `
      <div style="display:flex; gap:24px; flex-wrap:wrap; align-items:flex-start; margin-bottom:24px;">
        <div id="live-cover-preview">${renderBookCover(novel, 'book-cover-sm')}</div>
        <div style="flex:1; min-width:240px;">
          <h3 style="margin:0 0 8px; font-family:var(--font-display); font-size:1.5rem;">Desain Sampul Buku</h3>
          <p class="form-hint" style="margin:0 0 12px;">Pilih palet warna estetis atau unggah gambar sampul buatanmu sendiri.</p>
          <div class="gradient-picker" id="gradient-picker">
            ${COVER_GRADIENTS.map(
              (g) => `
              <button type="button" class="gradient-swatch ${novel.coverType !== 'image' && novel.coverGradient === g.css ? 'active' : ''}" style="background:${g.css}" title="${g.name}" data-gradient="${escapeHtml(g.css)}"></button>
            `
            ).join('')}
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              Unggah Gambar Sampul
              <input type="file" id="cover-upload-input" accept="image/*" class="hidden" />
            </label>
            ${
              novel.coverType === 'image'
                ? `<button type="button" class="btn btn-ghost btn-sm" id="remove-cover-img-btn">Kembali ke Sampul Warna</button>`
                : ''
            }
          </div>
        </div>
      </div>

      <form id="novel-info-form">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label" for="novel-title-input">Judul Novel</label>
            <input type="text" id="novel-title-input" class="form-input" value="${escapeHtml(novel.title)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="novel-subtitle-input">Subjudul / Tagline (Opsional)</label>
            <input type="text" id="novel-subtitle-input" class="form-input" value="${escapeHtml(novel.subtitle || '')}" placeholder="Kalimat singkat yang memikat pembaca" />
          </div>
          <div class="form-group">
            <label class="form-label" for="novel-genre-select">Genre Utama</label>
            <select id="novel-genre-select" class="form-select">
              ${GENRE_OPTIONS.map(
                (g) => `<option value="${escapeHtml(g)}" ${novel.genre === g ? 'selected' : ''}>${escapeHtml(g)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="novel-status-select">Status Novel</label>
            <select id="novel-status-select" class="form-select">
              <option value="Sedang Ditulis" ${novel.status === 'Sedang Ditulis' ? 'selected' : ''}>Sedang Ditulis (Ongoing)</option>
              <option value="Tamat" ${novel.status === 'Tamat' ? 'selected' : ''}>Tamat</option>
              <option value="Hiatus" ${novel.status === 'Hiatus' ? 'selected' : ''}>Hiatus</option>
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label" for="novel-tags-input">Tag / Kata Kunci (pisahkan dengan koma)</label>
            <input type="text" id="novel-tags-input" class="form-input" value="${escapeHtml((novel.tags || []).join(', '))}" placeholder="Contoh: Romansa, Misteri, Kota Hujan" />
          </div>
          <div class="form-group full">
            <label class="form-label" for="novel-synopsis-input">Sinopsis / Blurb</label>
            <textarea id="novel-synopsis-input" class="form-textarea" rows="5">${escapeHtml(novel.synopsis || '')}</textarea>
          </div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-top:12px;">
          <button type="button" class="btn btn-danger btn-sm" id="delete-novel-btn">Hapus Novel Ini</button>
          <button type="submit" class="btn btn-primary">Simpan Perubahan Novel</button>
        </div>
      </form>
    `;
  }

  function renderSiteProfileForm() {
    const s = appData.site;
    const accents = ['#B5533C', '#2E6B5E', '#3D5A80', '#7B435B', '#9C6B30', '#5E4B8B'];

    return `
      <div class="callout-box">
        Atur identitas website novelmu di sini—nama situs, nama penamu, sambutan di halaman utama, serta warna aksen utama.
      </div>

      <form id="site-profile-form">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label" for="site-brand-input">Nama Website Novel</label>
            <input type="text" id="site-brand-input" class="form-input" value="${escapeHtml(s.brandName)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="site-author-input">Nama Penulis / Nama Pena</label>
            <input type="text" id="site-author-input" class="form-input" value="${escapeHtml(s.authorName)}" required />
          </div>
          <div class="form-group full">
            <label class="form-label" for="site-tagline-input">Judul Utama di Beranda (Tagline)</label>
            <input type="text" id="site-tagline-input" class="form-input" value="${escapeHtml(s.tagline)}" />
          </div>
          <div class="form-group full">
            <label class="form-label" for="site-bio-input">Bio / Sambutan Penulis</label>
            <textarea id="site-bio-input" class="form-textarea" rows="4">${escapeHtml(s.bio)}</textarea>
          </div>
          <div class="form-group full">
            <label class="form-label">Warna Aksen Website</label>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
              ${accents
                .map(
                  (c) => `
                <button type="button" class="accent-choice" data-accent="${c}" style="width:34px; height:34px; border-radius:50%; background:${c}; border:3px solid ${
                    s.accentColor === c ? 'var(--text)' : 'transparent'
                  };" aria-label="Pilih warna ${c}"></button>
              `
                )
                .join('')}
              <input type="color" id="site-accent-input" value="${escapeHtml(s.accentColor || '#B5533C')}" style="width:42px; height:34px; border:none; background:none; cursor:pointer;" />
            </div>
          </div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <button type="button" class="btn btn-ghost btn-sm" id="reset-demo-btn">Reset ke Data Awal</button>
          <button type="submit" class="btn btn-primary">Simpan Profil Website</button>
        </div>
      </form>
    `;
  }

  function bindStudioEvents(activeNovel) {
    // Switch tabs
    document.querySelectorAll('[data-studio-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.studioTab = btn.dataset.studioTab;
        renderStudioView();
      });
    });

    // Select novel in sidebar
    document.querySelectorAll('[data-select-novel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.selectedNovelId = btn.dataset.selectNovel;
        const found = appData.novels.find((n) => n.id === uiState.selectedNovelId);
        uiState.selectedChapterId = found?.chapters[0]?.id || null;
        if (uiState.studioTab === 'site') uiState.studioTab = 'chapters';
        renderStudioView();
      });
    });

    // Create new novel
    const createNovelHandler = () => {
      const randomGrad = COVER_GRADIENTS[Math.floor(Math.random() * COVER_GRADIENTS.length)].css;
      const newNovel = {
        id: generateId('novel'),
        title: 'Judul Novel Baruku',
        subtitle: '',
        genre: 'Romansa',
        tags: [],
        status: 'Sedang Ditulis',
        coverType: 'gradient',
        coverGradient: randomGrad,
        coverImage: '',
        synopsis: 'Tuliskan sinopsis singkat yang membuat pembaca penasaran dengan ceritamu...',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        chapters: [
          {
            id: generateId('bab'),
            number: 1,
            title: 'Bab Pertama',
            status: 'draft',
            likes: 0,
            updatedAt: new Date().toISOString(),
            content: ''
          }
        ]
      };
      appData.novels.unshift(newNovel);
      uiState.selectedNovelId = newNovel.id;
      uiState.selectedChapterId = newNovel.chapters[0].id;
      uiState.studioTab = 'info';
      saveAppData();
      showToast('Novel baru dibuat! Silakan lengkapi judul & sinopsisnya.');
      renderStudioView();
    };

    document.getElementById('create-novel-btn')?.addEventListener('click', createNovelHandler);
    document.getElementById('empty-create-novel-btn')?.addEventListener('click', createNovelHandler);

    // Backup export/import & publish modal
    document.getElementById('backup-export-btn')?.addEventListener('click', () => {
      downloadFile(
        `backup-novel-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(appData, null, 2),
        'application/json'
      );
      showToast('File backup (.json) berhasil diunduh!');
    });

    document.getElementById('backup-import-btn')?.addEventListener('click', () => {
      document.getElementById('import-json-input')?.click();
    });

    document.getElementById('import-json-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed.site || !Array.isArray(parsed.novels)) {
            throw new Error('Format tidak valid');
          }
          appData = parsed;
          uiState.selectedNovelId = appData.novels[0]?.id || null;
          uiState.selectedChapterId = appData.novels[0]?.chapters[0]?.id || null;
          saveAppData();
          showToast('Backup berhasil dipulihkan!');
          renderStudioView();
        } catch {
          showToast('File backup tidak valid. Pastikan memilih file .json dari web ini.');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('publish-guide-btn')?.addEventListener('click', showPublishModal);

    // Chapters tab events
    if (activeNovel && uiState.studioTab === 'chapters') {
      document.getElementById('add-chapter-btn')?.addEventListener('click', () => {
        const num = activeNovel.chapters.length + 1;
        const lastCh = activeNovel.chapters[activeNovel.chapters.length - 1];
        const defaultPart =
          (activeNovel.parts || []).find((p) => p.id === lastCh?.partId) ||
          (activeNovel.parts || [])[0] ||
          null;
        const newCh = {
          id: generateId('bab'),
          number: num,
          partId: defaultPart?.id || '',
          partLabel: defaultPart?.label || '',
          partSubtitle: defaultPart?.subtitle || '',
          title: `Bab ${num}`,
          status: 'draft',
          likes: 0,
          updatedAt: new Date().toISOString(),
          content: ''
        };
        activeNovel.chapters.push(newCh);
        activeNovel.updatedAt = new Date().toISOString();
        uiState.selectedChapterId = newCh.id;
        saveAppData();
        showToast(`Bab ${num} ditambahkan.`);
        renderStudioView();
      });

      document.querySelectorAll('[data-edit-chapter]').forEach((el) => {
        el.addEventListener('click', () => {
          uiState.selectedChapterId = el.dataset.editChapter;
          renderStudioView();
        });
      });

      document.querySelectorAll('[data-move-up]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = activeNovel.chapters.findIndex((c) => c.id === btn.dataset.moveUp);
          if (idx > 0) {
            [activeNovel.chapters[idx - 1], activeNovel.chapters[idx]] = [
              activeNovel.chapters[idx],
              activeNovel.chapters[idx - 1]
            ];
            saveAppData();
            renderStudioView();
          }
        });
      });

      document.querySelectorAll('[data-move-down]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = activeNovel.chapters.findIndex((c) => c.id === btn.dataset.moveDown);
          if (idx >= 0 && idx < activeNovel.chapters.length - 1) {
            [activeNovel.chapters[idx], activeNovel.chapters[idx + 1]] = [
              activeNovel.chapters[idx + 1],
              activeNovel.chapters[idx]
            ];
            saveAppData();
            renderStudioView();
          }
        });
      });

      document.querySelectorAll('[data-delete-chapter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.deleteChapter;
          const target = activeNovel.chapters.find((c) => c.id === targetId);
          if (!target) return;
          if (!confirm(`Yakin ingin menghapus bab "${target.title}"?`)) return;
          activeNovel.chapters = activeNovel.chapters.filter((c) => c.id !== targetId);
          if (uiState.selectedChapterId === targetId) {
            uiState.selectedChapterId = activeNovel.chapters[0]?.id || null;
          }
          saveAppData();
          showToast('Bab dihapus.');
          renderStudioView();
        });
      });

      const activeCh = activeNovel.chapters.find((c) => c.id === uiState.selectedChapterId);
      if (activeCh) {
        const titleInput = document.getElementById('chapter-title-input');
        const statusSelect = document.getElementById('chapter-status-select');
        const partSelect = document.getElementById('chapter-part-select');
        const contentInput = document.getElementById('chapter-content-input');
        const wordCountEl = document.getElementById('live-word-count');
        const autoSaveEl = document.getElementById('autosave-status');

        let saveTimer = null;
        const persistDraft = (silent = true) => {
          activeCh.title = titleInput.value.trim() || 'Tanpa Judul';
          activeCh.status = statusSelect.value;
          if (partSelect) {
            const pObj = (activeNovel.parts || []).find((p) => p.id === partSelect.value);
            activeCh.partId = pObj?.id || '';
            activeCh.partLabel = pObj?.label || '';
            activeCh.partSubtitle = pObj?.subtitle || '';
          }
          activeCh.content = contentInput.value;
          activeCh.updatedAt = new Date().toISOString();
          activeNovel.updatedAt = activeCh.updatedAt;
          saveAppData();
          if (autoSaveEl) autoSaveEl.textContent = 'Tersimpan barusan ✓';
          if (!silent) {
            showToast(
              activeCh.status === 'published'
                ? 'Bab disimpan & diterbitkan untuk pembaca!'
                : 'Bab disimpan sebagai Draft.'
            );
            renderStudioView();
          }
        };

        const scheduleAutosave = () => {
          if (autoSaveEl) autoSaveEl.textContent = 'Menyimpan...';
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => persistDraft(true), 600);
        };

        contentInput?.addEventListener('input', () => {
          const w = countWords(contentInput.value);
          if (wordCountEl) {
            wordCountEl.textContent = `${w.toLocaleString('id-ID')} kata · ~${estimateReadMinutes(w)} menit baca`;
          }
          scheduleAutosave();
        });

        titleInput?.addEventListener('input', scheduleAutosave);
        statusSelect?.addEventListener('change', () => persistDraft(false));
        partSelect?.addEventListener('change', () => persistDraft(true));
        document.getElementById('save-chapter-btn')?.addEventListener('click', () => persistDraft(false));

        // Formatting buttons
        document.querySelectorAll('[data-fmt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            applyEditorFormat(contentInput, btn.dataset.fmt);
            contentInput.dispatchEvent(new Event('input'));
          });
        });
      }
    }

    // Novel Info tab events
    if (activeNovel && uiState.studioTab === 'info') {
      document.querySelectorAll('[data-gradient]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeNovel.coverType = 'gradient';
          activeNovel.coverGradient = btn.dataset.gradient;
          saveAppData();
          renderStudioView();
        });
      });

      document.getElementById('cover-upload-input')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        compressCoverImage(file, (dataUrl) => {
          activeNovel.coverType = 'image';
          activeNovel.coverImage = dataUrl;
          saveAppData();
          showToast('Sampul berhasil diunggah!');
          renderStudioView();
        });
      });

      document.getElementById('remove-cover-img-btn')?.addEventListener('click', () => {
        activeNovel.coverType = 'gradient';
        activeNovel.coverImage = '';
        saveAppData();
        renderStudioView();
      });

      document.getElementById('novel-info-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        activeNovel.title = document.getElementById('novel-title-input').value.trim() || 'Tanpa Judul';
        activeNovel.subtitle = document.getElementById('novel-subtitle-input').value.trim();
        activeNovel.genre = document.getElementById('novel-genre-select').value;
        activeNovel.status = document.getElementById('novel-status-select').value;
        activeNovel.tags = document
          .getElementById('novel-tags-input')
          .value.split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        activeNovel.synopsis = document.getElementById('novel-synopsis-input').value.trim();
        activeNovel.updatedAt = new Date().toISOString();
        saveAppData();
        showToast('Detail novel berhasil disimpan!');
        renderStudioView();
      });

      document.getElementById('delete-novel-btn')?.addEventListener('click', () => {
        if (!confirm(`Hapus novel "${activeNovel.title}" beserta semua babnya?`)) return;
        appData.novels = appData.novels.filter((n) => n.id !== activeNovel.id);
        uiState.selectedNovelId = appData.novels[0]?.id || null;
        uiState.selectedChapterId = appData.novels[0]?.chapters[0]?.id || null;
        saveAppData();
        showToast('Novel telah dihapus.');
        renderStudioView();
      });
    }

    // Site Profile tab events
    if (uiState.studioTab === 'site') {
      document.querySelectorAll('.accent-choice').forEach((btn) => {
        btn.addEventListener('click', () => {
          const color = btn.dataset.accent;
          document.getElementById('site-accent-input').value = color;
          appData.site.accentColor = color;
          saveAppData();
          renderStudioView();
        });
      });

      document.getElementById('site-profile-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        appData.site.brandName = document.getElementById('site-brand-input').value.trim() || 'Pustaka Pribadi';
        appData.site.authorName = document.getElementById('site-author-input').value.trim() || 'Penulis';
        appData.site.tagline = document.getElementById('site-tagline-input').value.trim();
        appData.site.bio = document.getElementById('site-bio-input').value.trim();
        appData.site.accentColor = document.getElementById('site-accent-input').value;
        saveAppData();
        showToast('Profil website berhasil diperbarui!');
        renderStudioView();
      });

      document.getElementById('reset-demo-btn')?.addEventListener('click', () => {
        if (!confirm('Reset semua data kembali ke isi awal file novels-data.js? Perubahan lokal yang belum di-backup akan hilang.')) {
          return;
        }
        localStorage.removeItem(STORAGE_KEY);
        appData = loadAppData();
        uiState.selectedNovelId = appData.novels[0]?.id || null;
        uiState.selectedChapterId = appData.novels[0]?.chapters[0]?.id || null;
        applySiteBranding();
        showToast('Data dikembalikan ke awal.');
        renderStudioView();
      });
    }
  }

  function applyEditorFormat(textarea, fmt) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end);
    let replacement = '';

    if (fmt === 'bold') {
      replacement = `**${selected || 'teks tebal'}**`;
    } else if (fmt === 'italic') {
      replacement = `*${selected || 'teks miring'}*`;
    } else if (fmt === 'quote') {
      replacement = `\n> ${selected || 'Tuliskan kutipan atau isi surat di sini...'}\n`;
    } else if (fmt === 'break') {
      replacement = `\n\n***\n\n`;
    }

    textarea.setRangeText(replacement, start, end, 'end');
    textarea.focus();
  }

  function compressCoverImage(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(e.target.result);
    };
    reader.readAsDataURL(file);
  }

  function showPublishModal() {
    openModal(`
      <div class="modal-header">
        <h3>Publikasikan Web Novelmu Gratis</h3>
        <button class="btn-icon" id="close-modal-btn" aria-label="Tutup">✕</button>
      </div>
      <p style="margin:0; color:var(--text-muted); font-size:0.94rem;">
        Semua tulisan yang kamu buat di Studio saat ini tersimpan di browser perangkatmu. Supaya semua orang di internet bisa membaca novelmu:
      </p>
      <ol class="publish-steps">
        <li>Klik tombol <strong>Unduh novels-data.js</strong> di bawah ini.</li>
        <li>Ganti (timpa) file <code>novels-data.js</code> yang ada di dalam folder website novelmu dengan file yang baru diunduh.</li>
        <li>Unggah seluruh folder website tersebut secara <strong>gratis</strong> ke <a href="https://app.netlify.com/drop" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">Netlify Drop</a> (tinggal tarik & lepas foldernya!) atau ke <strong>GitHub Pages</strong> / <strong>Vercel</strong>.</li>
        <li>Selesai! Kamu langsung punya alamat website sendiri untuk dibagikan ke pembaca.</li>
      </ol>
      <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
        <button class="btn btn-secondary" id="close-modal-btn-2">Tutup</button>
        <button class="btn btn-primary" id="export-publish-js-btn">⬇️ Unduh novels-data.js</button>
      </div>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('close-modal-btn-2')?.addEventListener('click', closeModal);
    document.getElementById('export-publish-js-btn')?.addEventListener('click', () => {
      const content =
        '// File data publikasi novel (dihasilkan otomatis oleh Studio Penulis)\n' +
        'window.INITIAL_NOVEL_SITE_DATA = ' +
        JSON.stringify(appData, null, 2) +
        ';\n';
      downloadFile('novels-data.js', content, 'application/javascript');
      showToast('File novels-data.js diunduh! Ganti file lama sebelum upload.');
    });
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ========================================================================
  // Scroll Progress Bar & Global Listeners
  // ========================================================================
  window.addEventListener('scroll', () => {
    const route = parseRoute();
    if (route.view !== 'reader') {
      progressBarEl.style.width = '0%';
      return;
    }
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - doc.clientHeight;
    const pct = scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0;
    progressBarEl.style.width = `${pct}%`;
  });

  document.addEventListener('click', () => {
    const panel = document.getElementById('reader-settings-panel');
    if (panel && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
    }
  });

  window.addEventListener('hashchange', renderCurrentRoute);

  // Init
  applySiteBranding();
  renderCurrentRoute();
})();
