/**
 * Amazon Kindle Library Extractor (Page-by-page 1..N)
 * ---------------------------------------------------
 * 1. Open Page 1 of https://www.amazon.co.uk/hz/mycd/digital-console/contentlist/booksAll/dateDsc/
 * 2. Open DevTools Console (F12 -> Console tab).
 * 3. Paste this entire script and press Enter.
 * 4. Steps through EVERY page (1, 2, 3, ..., 24), grabs covers + metadata,
 *    and downloads `kindle-books.json` with all ~599 books.
 */
(async function extractKindleLibrary() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const parseAuthors = (raw) =>
    !raw ? [] : String(raw).split(/[:;]/).map((s) => s.trim()).filter(Boolean);

  const parseDate = (raw) => {
    const cleaned = String(raw || '').replace(/^(Acquired|Borrowed)\s+on\s+/i, '').trim();
    const d = new Date(cleaned);
    return cleaned && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
  };

  const upgradeCover = (src) =>
    src ? src.replace(/\._[^.]+_\.(jpg|jpeg|png|webp)$/i, '._SL300_.$1') : '';

  const readPage = () =>
    Array.from(document.querySelectorAll('[id^="content-title-"]')).map((el) => {
      const asin = el.id.replace('content-title-', '').trim();
      // Walk up until we reach the row containing the book's checkbox & cover image
      let row = el.parentElement;
      for (let i = 0; i < 8 && row; i++) {
        if (row.querySelector('input[type="checkbox"]') && row.querySelector('img')) break;
        row = row.parentElement;
      }
      const authorEl = document.getElementById(`content-author-${asin}`);
      const dateEl = document.getElementById(`content-acquired-date-${asin}`);
      const imgEl =
        document.getElementById(`content-image-${asin}`) ||
        (row &&
          Array.from(row.querySelectorAll('img')).find((img) =>
            /^https?:\/\//i.test(img.currentSrc || img.src || '')
          ));
      const txt = row ? row.textContent : '';
      const isKU = /Kindle Unlimited|Borrowed on/i.test(txt);
      return {
        id: `kindle-${asin}`,
        title: el.textContent.trim(),
        authors: parseAuthors(authorEl ? authorEl.textContent : ''),
        platform: 'kindle',
        url: `https://read.amazon.co.uk/?asin=${asin}`,
        cover:
          upgradeCover(imgEl ? imgEl.currentSrc || imgEl.src || '' : '') ||
          `https://images-eu.ssl-images-amazon.com/images/P/${asin}.02.LZZZZZZZ.jpg`,
        status: /\bREAD\b/.test(txt) ? 'finished' : 'want-to-read',
        shelves: isKU ? ['Kindle Library', 'Kindle Unlimited'] : ['Kindle Library'],
        addedAt: parseDate(dateEl ? dateEl.textContent : ''),
        notes: isKU ? 'KindleUnlimited' : '',
      };
    });

  const findPaginationButton = (label) => {
    const re = new RegExp(`^\\s*${label}\\s*$`, 'i');
    // Search near the bottom pagination bar (prefer elements with id starting with page- or pagination)
    const byId = document.getElementById(`page-${label}`);
    if (byId && byId.offsetParent !== null) return byId;

    const all = Array.from(document.querySelectorAll('a, button, span, div, li')).filter(
      (el) => el.children.length === 0 && re.test(el.textContent || '') && el.offsetParent !== null
    );
    // Prefer the one lowest on the page (in the pagination bar, not in a book title/header)
    all.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    return (
      all.find(
        (el) =>
          !el.disabled &&
          el.getAttribute('aria-disabled') !== 'true' &&
          !/disabled/i.test(el.className || '') &&
          !(el.parentElement && /disabled/i.test(el.parentElement.className || ''))
      ) || null
    );
  };

  // Detect total pages from "Showing X to Y of Z items"
  const showingMatch = (document.body.textContent || '').match(/Showing\s+\d+\s+to\s+\d+\s+of\s+([\d,]+)\s+items/i);
  const totalItems = showingMatch ? parseInt(showingMatch[1].replace(/,/g, ''), 10) : 600;
  const totalPages = Math.ceil(totalItems / 25);
  console.log(`[Kindle Extractor] Detected ~${totalItems} items across ${totalPages} pages.`);

  const books = [];
  const seen = new Set();

  for (let page = 1; page <= totalPages; page++) {
    const pageBooks = readPage();
    const firstId = pageBooks[0] ? pageBooks[0].id : '';
    let added = 0;
    for (const b of pageBooks) {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        books.push(b);
        added++;
      }
    }
    const coversOnPage = pageBooks.filter((b) => b.cover).length;
    console.log(`[Kindle Extractor] Page ${page}/${totalPages}: +${added} books (${coversOnPage} covers) — total ${books.length}`);

    if (page >= totalPages) break;

    const nextPageNum = page + 1;
    // Try clicking exact page number first; if not in current 7-page window, click "Next"
    const targetBtn = findPaginationButton(String(nextPageNum)) || findPaginationButton('Next');
    if (!targetBtn) {
      console.warn(`[Kindle Extractor] Could not find button for page ${nextPageNum}. Stopping.`);
      break;
    }

    targetBtn.click();

    let changed = false;
    for (let w = 0; w < 40; w++) {
      await sleep(250);
      const cur = document.querySelector('[id^="content-title-"]');
      if (cur && `kindle-${cur.id.replace('content-title-', '').trim()}` !== firstId) {
        changed = true;
        break;
      }
    }
    if (!changed && targetBtn.parentElement) {
      targetBtn.parentElement.click();
      for (let w = 0; w < 20; w++) {
        await sleep(250);
        const cur = document.querySelector('[id^="content-title-"]');
        if (cur && `kindle-${cur.id.replace('content-title-', '').trim()}` !== firstId) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) {
      console.warn(`[Kindle Extractor] Page did not advance from page ${page}. Stopping.`);
      break;
    }
    await sleep(300);
  }

  const out = { updatedAt: new Date().toISOString(), source: 'kindle', books };
  const blob = new Blob([JSON.stringify(out, null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kindle-books.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  console.log(`[Kindle Extractor] Done! Downloaded ${books.length} Kindle books.`);
  return out;
})();
