/**
 * Perlego Library Extractor
 * -------------------------
 * Run this snippet in your browser's DevTools Console while logged into
 * your Perlego library or reading list page (e.g., https://www.perlego.com/library).
 *
 * It scrolls the page to load lazy-loaded books, extracts book metadata,
 * deduplicates entries, and downloads a `perlego-books.json` file that you can
 * import directly into your GitHub Pages library website.
 */
(async function extractPerlegoLibrary() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  console.log('[Perlego Extractor] Scrolling page to load all books...');
  let lastHeight = 0;
  for (let i = 0; i < 25; i++) {
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(600);
    const newHeight = document.body.scrollHeight;
    if (newHeight === lastHeight) break;
    lastHeight = newHeight;
  }
  window.scrollTo(0, 0);

  // Try to detect current shelf/list name from page heading
  const headingEl = document.querySelector('h1, [data-testid*="heading"], [data-testid*="list-title"]');
  const pageShelf = headingEl ? headingEl.textContent.trim() : 'My Library';
  const defaultShelf = /^(my\s+)?library$/i.test(pageShelf) ? 'Perlego Library' : pageShelf;

  // Find all links pointing to Perlego book pages (/book/<id>/...)
  const bookLinks = Array.from(document.querySelectorAll('a[href*="/book/"]'));
  const seen = new Map();

  for (const link of bookLinks) {
    const href = link.getAttribute('href') || '';
    const match = href.match(/\/book\/(\d+)/);
    if (!match) continue;

    const bookId = match[1];
    const fullUrl = new URL(href, 'https://www.perlego.com').href.split('?')[0];

    // Walk up to find the card container
    const card =
      link.closest('[data-testid*="book"], [data-testid*="card"], article, li') ||
      link.parentElement ||
      link;

    const img = card.querySelector('img') || link.querySelector('img');
    const cover = img ? img.currentSrc || img.src || '' : '';

    // Extract title: prefer heading or aria-label or alt text or link text
    const titleEl = card.querySelector('h2, h3, h4, [data-testid*="title"]');
    let title =
      (titleEl && titleEl.textContent.trim()) ||
      link.getAttribute('aria-label') ||
      (img && img.alt && img.alt.trim()) ||
      link.textContent.trim() ||
      '';

    // Clean up whitespace in title
    title = title.replace(/\s+/g, ' ').trim();
    if (!title || title.length < 2) continue;

    // Extract author(s)
    const authorEl = card.querySelector('[data-testid*="author"], p, span');
    let authorText = '';
    if (authorEl && authorEl.textContent.trim() !== title) {
      authorText = authorEl.textContent.replace(/\s+/g, ' ').trim();
    }
    const authors = authorText
      ? authorText
          .split(/,|&|\band\b/i)
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

    // Detect reading status & availability hints if present
    let status = 'want-to-read';
    let available = true;
    let availabilityNote = '';
    const cardText = card.textContent.toLowerCase();
    if (cardText.includes('unavailable in your region')) {
      available = false;
      availabilityNote = 'Unavailable in your region';
    } else if (cardText.includes('no longer available')) {
      available = false;
      availabilityNote = 'No longer available';
    }
    if (cardText.includes('continue reading') || /\b[1-9]\d?%\b/.test(cardText)) {
      status = 'reading';
    } else if (cardText.includes('finished') || cardText.includes('100%')) {
      status = 'finished';
    }

    const existing = seen.get(bookId);
    if (!existing) {
      const entry = {
        id: `perlego-${bookId}`,
        title,
        authors,
        platform: 'perlego',
        url: fullUrl,
        cover,
        status,
        shelves: [defaultShelf],
        addedAt: new Date().toISOString().slice(0, 10),
      };
      if (!available) {
        entry.available = false;
        entry.availabilityNote = availabilityNote;
      }
      seen.set(bookId, entry);
    } else {
      // Merge richer metadata if a second link for the same book has cover or author
      if (!existing.cover && cover) existing.cover = cover;
      if (existing.authors.length === 0 && authors.length > 0) existing.authors = authors;
      if (title.length > existing.title.length) existing.title = title;
    }
  }

  const books = Array.from(seen.values());
  const payload = {
    updatedAt: new Date().toISOString(),
    source: 'perlego',
    books,
  };

  console.log(`[Perlego Extractor] Found ${books.length} unique books.`, payload);

  // Download as JSON file
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'perlego-books.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return payload;
})();
