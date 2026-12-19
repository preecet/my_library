(() => {
  'use strict';

  const DEFAULT_PLATFORMS = {
    perlego: { label: 'Perlego', color: '#e05a47', baseUrl: 'https://www.perlego.com' },
    everand: { label: 'Everand', color: '#1e7b85', baseUrl: 'https://www.everand.com' },
    'internet-archive': { label: 'Internet Archive', color: '#4b5563', baseUrl: 'https://archive.org' },
    kindle: { label: 'Kindle', color: '#d97706', baseUrl: 'https://read.amazon.co.uk' },
    physical: { label: 'Physical', color: '#2f6f4e' },
  };

  const STATUS_LABELS = {
    reading: 'Reading',
    'want-to-read': 'Want to Read',
    finished: 'Finished',
  };

  const COVER_PALETTES = [
    ['#3b5249', '#25352f'],
    ['#7c3f34', '#52261e'],
    ['#2f4858', '#1d2f3b'],
    ['#5c4742', '#3a2c29'],
    ['#4a4e69', '#2f3246'],
    ['#6b5b3e', '#473c28'],
    ['#2b5876', '#1c3b50'],
  ];

  const state = {
    catalog: { updatedAt: '', platforms: { ...DEFAULT_PLATFORMS }, books: [] },
    originalCatalog: null,
    isPreviewingImport: false,
    platform: 'all',
    status: 'all',
    shelf: 'all',
    search: '',
    sort: 'added-desc',
    showAudiobooks: false,
    view: localStorage.getItem('library_view') || 'grid',
  };

  // DOM refs
  const els = {
    summary: document.getElementById('library-summary'),
    platformTabs: document.getElementById('platform-tabs'),
    searchInput: document.getElementById('search-input'),
    statusFilter: document.getElementById('status-filter'),
    shelfFilter: document.getElementById('shelf-filter'),
    sortSelect: document.getElementById('sort-select'),
    audiobooksToggle: document.getElementById('audiobooks-toggle'),
    audiobooksCount: document.getElementById('audiobooks-count'),
    viewBtns: Array.from(document.querySelectorAll('.view-btn')),
    resultsCount: document.getElementById('results-count'),
    clearFiltersBtn: document.getElementById('clear-filters-btn'),
    booksContainer: document.getElementById('books-container'),
    emptyState: document.getElementById('empty-state'),
    emptyResetBtn: document.getElementById('empty-reset-btn'),
    lastUpdated: document.getElementById('last-updated'),
    themeToggle: document.getElementById('theme-toggle'),
    unsavedBanner: document.getElementById('unsaved-banner'),
    bannerDownloadBtn: document.getElementById('banner-download-btn'),
    bannerResetBtn: document.getElementById('banner-reset-btn'),
    // Book modal
    bookModal: document.getElementById('book-modal'),
    closeBookModal: document.getElementById('close-book-modal'),
    modalCoverWrap: document.getElementById('modal-cover-wrap'),
    modalBadges: document.getElementById('modal-badges'),
    modalTitle: document.getElementById('modal-title'),
    modalAuthors: document.getElementById('modal-authors'),
    modalMeta: document.getElementById('modal-meta'),
    modalShelves: document.getElementById('modal-shelves'),
    modalOpenLink: document.getElementById('modal-open-link'),
    // Import modal
    openImportBtn: document.getElementById('open-import-btn'),
    importModal: document.getElementById('import-modal'),
    closeImportModal: document.getElementById('close-import-modal'),
    importFile: document.getElementById('import-file'),
    importShelf: document.getElementById('import-shelf'),
    importTextarea: document.getElementById('import-textarea'),
    importFeedback: document.getElementById('import-feedback'),
    applyImportBtn: document.getElementById('apply-import-btn'),
    downloadCurrentBtn: document.getElementById('download-current-btn'),
  };

  // Theme initialization
  function initTheme() {
    const saved = localStorage.getItem('library_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('library_theme', next);
  }

  function getPlatformMeta(key) {
    const k = (key || 'other').toLowerCase();
    return (
      (state.catalog.platforms && state.catalog.platforms[k]) ||
      DEFAULT_PLATFORMS[k] || {
        label: key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Other',
        color: '#6b7280',
      }
    );
  }

  function hashString(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function normalizeBook(raw, index) {
    const authors = Array.isArray(raw.authors)
      ? raw.authors.filter(Boolean)
      : raw.author
        ? [String(raw.author)]
        : [];
    const shelves = Array.isArray(raw.shelves)
      ? raw.shelves.filter(Boolean)
      : raw.tags && Array.isArray(raw.tags)
        ? raw.tags.filter(Boolean)
        : [];
    return {
      id: raw.id || `${raw.platform || 'book'}-${index}-${hashString(raw.title || '')}`,
      title: String(raw.title || 'Untitled Book').trim(),
      authors,
      platform: String(raw.platform || 'perlego').toLowerCase(),
      url: raw.url || '',
      cover: raw.cover || '',
      status: raw.status || 'want-to-read',
      shelves,
      publisher: raw.publisher || '',
      isbn: raw.isbn || '',
      language: raw.language || '',
      year: raw.year || '',
      addedAt: raw.addedAt || '',
      notes: raw.notes || '',
      available:
        raw.available === false ||
        /no longer available|unavailable/i.test(raw.availabilityNote || raw.notes || '')
          ? false
          : true,
      availabilityNote:
        raw.availabilityNote ||
        (/unavailable in your region/i.test(raw.notes || '')
          ? 'Unavailable in your region'
          : /no longer available|unavailable/i.test(raw.notes || '')
            ? 'No longer available'
            : ''),
    };
  }

  function parseRisBooks(text, shelfName) {
    const records = [];
    let cur = null;
    for (const rawLine of text.split(/\r?\n/)) {
      const m = rawLine.match(/^([A-Z0-9]{2})\s{2}-\s?(.*)$/);
      if (!m) continue;
      const tag = m[1];
      const val = m[2].trim();
      if (tag === 'TY') {
        cur = { AU: [] };
      } else if (tag === 'ER') {
        if (cur) records.push(cur);
        cur = null;
      } else if (cur) {
        if (tag === 'AU') {
          if (val) cur.AU.push(val);
        } else if (val && !cur[tag]) {
          cur[tag] = val;
        }
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    return records
      .filter((r) => r.TI)
      .map((r, i) => {
        const url = r.UR || '';
        const idMatch = url.match(/\/book\/(\d+)/);
        const bookId = idMatch ? idMatch[1] : '';
        const isbn = (r.SN || '').replace(/[^0-9Xx]/g, '');
        const isPerlego = /perlego\.com/i.test(url);
        const platform = isPerlego
          ? 'perlego'
          : /everand\.com/i.test(url)
            ? 'everand'
            : /archive\.org/i.test(url)
              ? 'internet-archive'
              : 'perlego';
        const cover =
          isPerlego && bookId && isbn
            ? `https://img.perlego.com/book-covers/${bookId}/${isbn}_300_450.jpg`
            : '';

        return normalizeBook(
          {
            id: bookId ? `${platform}-${bookId}` : undefined,
            title: r.TI,
            authors: r.AU || [],
            platform,
            url,
            cover,
            status: 'want-to-read',
            shelves: shelfName ? [shelfName] : ['Perlego Library'],
            publisher: r.PB || '',
            isbn: r.SN || '',
            language: r.LA || '',
            year: r.PY && /^\d{4}$/.test(r.PY) ? Number(r.PY) : '',
            addedAt: today,
          },
          i
        );
      });
  }

  function createCoverElement(book) {
    const wrapper = document.createDocumentFragment();
    const palette = COVER_PALETTES[hashString(book.title) % COVER_PALETTES.length];

    const buildFallback = () => {
      const fb = document.createElement('div');
      fb.className = 'cover-fallback';
      fb.style.background = `linear-gradient(145deg, ${palette[0]}, ${palette[1]})`;

      const t = document.createElement('div');
      t.className = 'cover-fallback-title';
      t.textContent = book.title;
      fb.appendChild(t);

      if (book.authors.length > 0) {
        const a = document.createElement('div');
        a.className = 'cover-fallback-author';
        a.textContent = book.authors.join(', ');
        fb.appendChild(a);
      }
      return fb;
    };

    if (book.cover) {
      const img = document.createElement('img');
      img.src = book.cover;
      img.alt = `Cover of ${book.title}`;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load', () => {
        if (img.naturalWidth <= 1 || img.naturalHeight <= 1) {
          img.replaceWith(buildFallback());
        }
      });
      img.addEventListener('error', () => {
        if (!img.dataset.retriedWebp && /_300_450\.jpg$/i.test(img.src)) {
          img.dataset.retriedWebp = '1';
          img.src = img.src.replace(/\.jpg$/i, '.webp');
        } else {
          img.replaceWith(buildFallback());
        }
      });
      wrapper.appendChild(img);
    } else {
      wrapper.appendChild(buildFallback());
    }

    return wrapper;
  }

  function isAudiobook(book) {
    if (book.format && String(book.format).toLowerCase() === 'audiobook') return true;
    if (Array.isArray(book.shelves) && book.shelves.some((s) => /^audiobooks?$/i.test(s))) return true;
    if (book.url && /\/(listen|audiobook)\//i.test(book.url)) return true;
    return false;
  }

  function getBaseBooks() {
    return state.showAudiobooks
      ? state.catalog.books
      : state.catalog.books.filter((b) => !isAudiobook(b));
  }

  function renderAudiobooksToggle() {
    if (!els.audiobooksToggle) return;
    const audiobookCount = state.catalog.books.filter(isAudiobook).length;
    els.audiobooksToggle.classList.toggle('hidden', audiobookCount === 0);
    els.audiobooksToggle.classList.toggle('active', state.showAudiobooks);
    els.audiobooksToggle.setAttribute('aria-pressed', String(state.showAudiobooks));
    if (els.audiobooksCount) {
      els.audiobooksCount.textContent = String(audiobookCount);
    }
  }

  function renderPlatformTabs() {
    const books = getBaseBooks();
    const counts = new Map();
    for (const b of books) {
      counts.set(b.platform, (counts.get(b.platform) || 0) + 1);
    }

    // Preserve known order, then any custom platforms
    const orderedKeys = Array.from(
      new Set([...Object.keys(state.catalog.platforms || {}), ...counts.keys()])
    ).filter((k) => counts.has(k) || DEFAULT_PLATFORMS[k]);

    els.platformTabs.innerHTML = '';

    const addTab = (key, label, count, color) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `platform-tab${state.platform === key ? ' active' : ''}`;
      btn.setAttribute('aria-selected', String(state.platform === key));

      if (color) {
        const dot = document.createElement('span');
        dot.className = 'platform-dot';
        dot.style.background = color;
        btn.appendChild(dot);
      }

      const text = document.createElement('span');
      text.textContent = label;
      btn.appendChild(text);

      const badge = document.createElement('span');
      badge.className = 'tab-count';
      badge.textContent = String(count);
      btn.appendChild(badge);

      btn.addEventListener('click', () => {
        state.platform = key;
        renderAll();
      });

      els.platformTabs.appendChild(btn);
    };

    addTab('all', 'All Platforms', books.length, null);
    for (const key of orderedKeys) {
      const meta = getPlatformMeta(key);
      addTab(key, meta.label, counts.get(key) || 0, meta.color);
    }
  }

  function renderShelfOptions() {
    const shelfSet = new Set();
    for (const b of getBaseBooks()) {
      for (const s of b.shelves) shelfSet.add(s);
    }
    const shelves = Array.from(shelfSet).sort((a, b) => a.localeCompare(b));
    const current = state.shelf;

    els.shelfFilter.innerHTML = '<option value="all">All Shelves</option>';
    for (const s of shelves) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      els.shelfFilter.appendChild(opt);
    }
    els.shelfFilter.value = shelves.includes(current) ? current : 'all';
    if (els.shelfFilter.value !== current) state.shelf = 'all';
  }

  function getFilteredBooks() {
    const q = state.search.trim().toLowerCase();

    const filtered = getBaseBooks().filter((b) => {
      if (state.platform !== 'all' && b.platform !== state.platform) return false;
      if (state.status !== 'all' && b.status !== state.status) return false;
      if (state.shelf !== 'all' && !b.shelves.includes(state.shelf)) return false;
      if (q) {
        const haystack = [
          b.title,
          b.authors.join(' '),
          b.shelves.join(' '),
          b.publisher,
          getPlatformMeta(b.platform).label,
          b.available === false ? `unavailable ${b.availabilityNote}` : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (state.sort) {
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'author-asc':
          return (a.authors[0] || 'zzz').localeCompare(b.authors[0] || 'zzz');
        case 'platform-asc':
          return a.platform.localeCompare(b.platform) || a.title.localeCompare(b.title);
        case 'added-desc':
        default:
          return (b.addedAt || '').localeCompare(a.addedAt || '') || a.title.localeCompare(b.title);
      }
    });

    return filtered;
  }

  function renderBooks() {
    const baseBooks = getBaseBooks();
    const books = getFilteredBooks();
    const total = baseBooks.length;
    const hiddenAudiobooks = state.showAudiobooks ? 0 : state.catalog.books.length - total;

    const platformCount = new Set(baseBooks.map((b) => b.platform)).size;
    els.summary.textContent = `${total} ${total === 1 ? 'book' : 'books'} across ${platformCount} ${platformCount === 1 ? 'platform' : 'platforms'}`;
    const hiddenNote = hiddenAudiobooks > 0 ? ` (${hiddenAudiobooks} audiobooks hidden)` : '';
    els.resultsCount.textContent =
      books.length === total
        ? `Showing all ${total} ${total === 1 ? 'book' : 'books'}${hiddenNote}`
        : `Showing ${books.length} of ${total} books${hiddenNote}`;

    const hasActiveFilter =
      state.platform !== 'all' ||
      state.status !== 'all' ||
      state.shelf !== 'all' ||
      state.search.trim() !== '';
    els.clearFiltersBtn.classList.toggle('hidden', !hasActiveFilter);

    els.viewBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === state.view);
    });

    els.booksContainer.className = state.view === 'list' ? 'books-list' : 'books-grid';
    els.booksContainer.innerHTML = '';

    if (books.length === 0) {
      els.emptyState.classList.remove('hidden');
      return;
    }
    els.emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();

    for (const book of books) {
      const pMeta = getPlatformMeta(book.platform);
      const statusLabel = STATUS_LABELS[book.status] || book.status;

      if (state.view === 'list') {
        const row = document.createElement('article');
        row.className = `book-row${book.available === false ? ' is-unavailable' : ''}`;
        row.tabIndex = 0;

        const thumb = document.createElement('div');
        thumb.className = 'row-thumb';
        thumb.appendChild(createCoverElement(book));

        const main = document.createElement('div');
        main.className = 'row-main';

        const title = document.createElement('h3');
        title.className = 'row-title';
        title.textContent = book.title;
        main.appendChild(title);

        const meta = document.createElement('div');
        meta.className = 'row-meta';

        if (book.authors.length) {
          const authorSpan = document.createElement('span');
          authorSpan.textContent = book.authors.join(', ');
          meta.appendChild(authorSpan);
        }

        const chip = document.createElement('span');
        chip.className = 'platform-chip';
        chip.style.background = pMeta.color;
        chip.textContent = pMeta.label;
        meta.appendChild(chip);

        const status = document.createElement('span');
        status.className = `status-pill status-${book.status}`;
        status.textContent = statusLabel;
        meta.appendChild(status);

        if (book.available === false) {
          const unavail = document.createElement('span');
          unavail.className = 'unavailable-pill';
          unavail.textContent = book.availabilityNote || 'Unavailable';
          meta.appendChild(unavail);
        }

        for (const shelf of book.shelves.slice(0, 3)) {
          const tag = document.createElement('span');
          tag.className = 'shelf-tag';
          tag.textContent = shelf;
          meta.appendChild(tag);
        }

        main.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'row-actions';
        if (book.url) {
          const link = document.createElement('a');
          link.className = 'btn btn-secondary btn-sm';
          link.href = book.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = `Open on ${pMeta.label}`;
          link.addEventListener('click', (e) => e.stopPropagation());
          actions.appendChild(link);
        }

        row.append(thumb, main, actions);
        row.addEventListener('click', () => openBookModal(book));
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openBookModal(book);
          }
        });
        frag.appendChild(row);
      } else {
        const card = document.createElement('article');
        card.className = `book-card${book.available === false ? ' is-unavailable' : ''}`;
        card.tabIndex = 0;

        const coverWrap = document.createElement('div');
        coverWrap.className = 'cover-wrap';
        coverWrap.appendChild(createCoverElement(book));

        const pBadge = document.createElement('span');
        pBadge.className = 'cover-platform-badge';
        pBadge.textContent = pMeta.label;
        pBadge.style.borderLeft = `3px solid ${pMeta.color}`;
        coverWrap.appendChild(pBadge);

        if (book.available === false) {
          const uBadge = document.createElement('span');
          uBadge.className = 'cover-unavailable-badge';
          uBadge.textContent = book.availabilityNote || 'Unavailable';
          uBadge.title = book.availabilityNote || 'No longer available';
          coverWrap.appendChild(uBadge);
        }

        const body = document.createElement('div');
        body.className = 'book-body';

        const title = document.createElement('h3');
        title.className = 'book-title';
        title.textContent = book.title;
        body.appendChild(title);

        const author = document.createElement('p');
        author.className = 'book-author';
        author.textContent = book.authors.length ? book.authors.join(', ') : 'Unknown author';
        body.appendChild(author);

        const footer = document.createElement('div');
        footer.className = 'book-footer';

        const status = document.createElement('span');
        status.className = `status-pill status-${book.status}`;
        status.textContent = statusLabel;
        footer.appendChild(status);

        if (book.url) {
          const open = document.createElement('a');
          open.className = 'quick-open';
          open.href = book.url;
          open.target = '_blank';
          open.rel = 'noopener noreferrer';
          open.textContent = 'Open ↗';
          open.addEventListener('click', (e) => e.stopPropagation());
          footer.appendChild(open);
        }

        body.appendChild(footer);
        card.append(coverWrap, body);
        card.addEventListener('click', () => openBookModal(book));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openBookModal(book);
          }
        });
        frag.appendChild(card);
      }
    }

    els.booksContainer.appendChild(frag);
  }

  function openBookModal(book) {
    const pMeta = getPlatformMeta(book.platform);
    const statusLabel = STATUS_LABELS[book.status] || book.status;

    els.modalCoverWrap.innerHTML = '';
    els.modalCoverWrap.appendChild(createCoverElement(book));

    els.modalBadges.innerHTML = '';
    const pChip = document.createElement('span');
    pChip.className = 'platform-chip';
    pChip.style.background = pMeta.color;
    pChip.textContent = pMeta.label;
    els.modalBadges.appendChild(pChip);

    const sChip = document.createElement('span');
    sChip.className = `status-pill status-${book.status}`;
    sChip.textContent = statusLabel;
    els.modalBadges.appendChild(sChip);

    if (book.available === false) {
      const uChip = document.createElement('span');
      uChip.className = 'unavailable-pill';
      uChip.textContent = book.availabilityNote || 'Unavailable';
      els.modalBadges.appendChild(uChip);
    }

    els.modalTitle.textContent = book.title;
    els.modalAuthors.textContent = book.authors.length ? `by ${book.authors.join(', ')}` : '';

    els.modalMeta.innerHTML = '';
    const addMeta = (label, value) => {
      if (!value) return;
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = String(value);
      els.modalMeta.append(dt, dd);
    };
    addMeta('Publisher', book.publisher);
    addMeta('Year', book.year);
    addMeta('ISBN', book.isbn);
    addMeta('Language', book.language);
    addMeta('Added', book.addedAt);
    addMeta('Notes', book.notes);

    els.modalShelves.innerHTML = '';
    for (const s of book.shelves) {
      const tag = document.createElement('span');
      tag.className = 'shelf-tag';
      tag.textContent = s;
      els.modalShelves.appendChild(tag);
    }

    if (book.url) {
      els.modalOpenLink.href = book.url;
      els.modalOpenLink.classList.remove('hidden');
      els.modalOpenLink.firstChild.textContent = `Open on ${pMeta.label} `;
    } else {
      els.modalOpenLink.classList.add('hidden');
    }

    els.bookModal.showModal();
  }

  function renderFooter() {
    if (state.catalog.updatedAt) {
      const d = new Date(state.catalog.updatedAt);
      const formatted = isNaN(d.getTime())
        ? state.catalog.updatedAt
        : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      els.lastUpdated.textContent = `Updated ${formatted}`;
    } else {
      els.lastUpdated.textContent = '';
    }
  }

  function renderAll() {
    renderAudiobooksToggle();
    renderPlatformTabs();
    renderShelfOptions();
    renderBooks();
    renderFooter();
    els.unsavedBanner.classList.toggle('hidden', !state.isPreviewingImport);
  }

  function resetFilters() {
    state.platform = 'all';
    state.status = 'all';
    state.shelf = 'all';
    state.search = '';
    els.searchInput.value = '';
    els.statusFilter.value = 'all';
    els.shelfFilter.value = 'all';
    renderAll();
  }

  function downloadCatalog() {
    const exportObj = {
      updatedAt: new Date().toISOString(),
      platforms: state.catalog.platforms,
      books: state.catalog.books,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'books.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function showImportFeedback(msg, isError = false) {
    els.importFeedback.textContent = msg;
    els.importFeedback.classList.remove('hidden', 'error');
    if (isError) els.importFeedback.classList.add('error');
  }

  function applyImport() {
    const rawText = els.importTextarea.value.trim();
    if (!rawText) {
      showImportFeedback('Please upload a .RIS or .JSON file (or paste its contents) first.', true);
      return;
    }

    let incoming = [];
    let importedPlatformsMeta = {};
    let isRis = false;

    if (/^TY\s{2}-/m.test(rawText)) {
      isRis = true;
      const shelfName = (els.importShelf && els.importShelf.value.trim()) || 'Perlego Library';
      incoming = parseRisBooks(rawText, shelfName);
      if (incoming.length === 0) {
        showImportFeedback('No valid RIS book records found.', true);
        return;
      }
    } else {
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        showImportFeedback(`Invalid JSON (and not a .RIS file): ${err.message}`, true);
        return;
      }

      const incomingRaw = Array.isArray(parsed) ? parsed : parsed.books;
      if (!Array.isArray(incomingRaw)) {
        showImportFeedback('JSON must be an array of books or an object with a "books" array.', true);
        return;
      }
      importedPlatformsMeta = parsed.platforms || {};
      incoming = incomingRaw.map((b, i) => normalizeBook(b, i));
    }

    const mode = document.querySelector('input[name="import-mode"]:checked').value;

    if (!state.originalCatalog) {
      state.originalCatalog = structuredClone(state.catalog);
    }

    let nextBooks = [];
    if (mode === 'replace-all') {
      nextBooks = incoming;
    } else if (mode === 'replace-platform') {
      const incomingPlatforms = new Set(incoming.map((b) => b.platform));
      nextBooks = [
        ...state.catalog.books.filter((b) => !incomingPlatforms.has(b.platform)),
        ...incoming,
      ];
    } else {
      const map = new Map();
      for (const b of state.catalog.books) {
        map.set(b.id || b.url, b);
      }
      for (const b of incoming) {
        const key = b.id || b.url;
        const existing = map.get(key);
        if (existing) {
          map.set(key, {
            ...existing,
            ...b,
            // Preserve existing reading status, availability, & verified cover when merging from RIS
            status: isRis ? existing.status : b.status || existing.status,
            available: isRis ? existing.available : b.available,
            availabilityNote: isRis ? existing.availabilityNote : b.availabilityNote || existing.availabilityNote,
            cover: existing.cover || b.cover,
            shelves: Array.from(new Set([...(existing.shelves || []), ...(b.shelves || [])])),
          });
        } else {
          map.set(key, b);
        }
      }
      nextBooks = Array.from(map.values());
    }

    state.catalog = {
      updatedAt: new Date().toISOString(),
      platforms: { ...DEFAULT_PLATFORMS, ...(state.catalog.platforms || {}), ...importedPlatformsMeta },
      books: nextBooks,
    };
    state.isPreviewingImport = true;

    els.importModal.close();
    renderAll();
  }

  async function loadCatalog() {
    try {
      const res = await fetch('./data/books.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rawBooks = Array.isArray(data) ? data : data.books || [];
      state.catalog = {
        updatedAt: data.updatedAt || '',
        platforms: { ...DEFAULT_PLATFORMS, ...(data.platforms || {}) },
        books: rawBooks.map((b, i) => normalizeBook(b, i)),
      };
      renderAll();
    } catch (err) {
      els.summary.textContent = 'Could not load data/books.json';
      els.booksContainer.innerHTML = `<p style="color:var(--text-muted)">Failed to load <code>data/books.json</code> (${err.message}). If you opened <code>index.html</code> directly from disk, serve this folder with a local server or GitHub Pages.</p>`;
    }
  }

  // Event listeners
  els.themeToggle.addEventListener('click', toggleTheme);
  els.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    renderBooks();
  });
  els.statusFilter.addEventListener('change', (e) => {
    state.status = e.target.value;
    renderBooks();
  });
  els.shelfFilter.addEventListener('change', (e) => {
    state.shelf = e.target.value;
    renderBooks();
  });
  els.sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderBooks();
  });
  if (els.audiobooksToggle) {
    els.audiobooksToggle.addEventListener('click', () => {
      state.showAudiobooks = !state.showAudiobooks;
      renderAll();
    });
  }
  els.viewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.view;
      localStorage.setItem('library_view', state.view);
      renderBooks();
    });
  });
  els.clearFiltersBtn.addEventListener('click', resetFilters);
  els.emptyResetBtn.addEventListener('click', resetFilters);

  els.closeBookModal.addEventListener('click', () => els.bookModal.close());
  els.bookModal.addEventListener('click', (e) => {
    if (e.target === els.bookModal) els.bookModal.close();
  });

  els.openImportBtn.addEventListener('click', () => {
    els.importFeedback.classList.add('hidden');
    els.importModal.showModal();
  });
  els.closeImportModal.addEventListener('click', () => els.importModal.close());
  els.importModal.addEventListener('click', (e) => {
    if (e.target === els.importModal) els.importModal.close();
  });

  els.importFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    els.importTextarea.value = text;
    if (/\.ris$/i.test(file.name) && els.importShelf && !els.importShelf.value.trim()) {
      els.importShelf.value = file.name.replace(/\.ris$/i, '');
    }
    showImportFeedback(`Loaded ${file.name}. Click "Preview Import" to merge.`);
  });

  els.applyImportBtn.addEventListener('click', applyImport);
  els.downloadCurrentBtn.addEventListener('click', downloadCatalog);
  els.bannerDownloadBtn.addEventListener('click', downloadCatalog);
  els.bannerResetBtn.addEventListener('click', () => {
    if (state.originalCatalog) {
      state.catalog = state.originalCatalog;
      state.originalCatalog = null;
      state.isPreviewingImport = false;
      renderAll();
    }
  });

  initTheme();
  loadCatalog();
})();
