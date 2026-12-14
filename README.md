# My Library — Cross-Platform Bookshelf

A static, tablet-friendly website to browse all of your books across **Perlego**, **Everand**, **Internet Archive**, and any other platform you add. Built with plain HTML, CSS, and JavaScript so it deploys directly to **GitHub Pages** with zero build step.

## Features
- **Cover Grid & List views** with responsive layout for desktop, tablet, and mobile
- **Instant search & filters** by platform, reading status (`Reading`, `Want to Read`, `Finished`), and shelf/tag
- **Direct launch links** to open any book straight on Perlego, Everand, or Internet Archive
- **Dark & Light themes**
- **Built-in Import / Merge tool** to preview new JSON exports and download an updated `data/books.json`

## Project Structure
```
├── index.html               # Main library page
├── styles.css               # Responsive light/dark styles
├── app.js                   # Filtering, views, modals, and JSON import/merge
├── data/
│   └── books.json           # Your static book catalog
├── scripts/
│   └── extract-perlego.js   # Browser console script to export your Perlego library
└── .nojekyll                # Ensures GitHub Pages serves files as-is
```

## Exporting & Updating Your Books from Perlego

### Option 1: Perlego's Built-in `.RIS` Download (Recommended — No Code Needed)
1. Open your Perlego bookshelf (e.g. `https://www.perlego.com/workspace/<id>`) and click **Download reference list**.
2. Save the `.ris` file (named after your bookshelf, e.g. `My first bookshelf.ris`).
3. Open your library website, click **Import / Update**, and upload the `.ris` file.
   - The shelf name auto-fills from the filename, cover images are resolved automatically from the Perlego book ID + ISBN, and existing reading statuses are preserved when merging.
4. Click **Preview Import**, then **Download books.json**, replace `data/books.json`, and commit/push.

### Option 2: Browser Console Script (Captures Reading Status)
1. Log in to [Perlego](https://www.perlego.com/) and open your bookshelf page.
2. Open DevTools Console (`F12`), paste `scripts/extract-perlego.js`, and press **Enter** to download `perlego-books.json`.
3. Upload `perlego-books.json` via **Import / Update** and download the merged `books.json`.

## Adding Everand, Internet Archive, or Other Platforms
`data/books.json` uses a simple schema that works for any platform:

```json
{
  "id": "everand-12345",
  "title": "Book Title",
  "authors": ["Author Name"],
  "platform": "everand",
  "url": "https://www.everand.com/book/12345/...",
  "cover": "https://...",
  "status": "want-to-read",
  "shelves": ["Non-Fiction"],
  "publisher": "Publisher Name",
  "year": 2024,
  "addedAt": "2026-12-14"
}
```

Supported built-in platform keys: `perlego`, `everand`, `internet-archive`. You can also add custom platforms under the `"platforms"` object in `data/books.json`.

## Publishing to GitHub Pages
1. Create a new repository on GitHub (e.g. `my-library`).
2. Push this folder to the repository:
   ```bash
   git init
   git add .
   git commit -m "Initial library site"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. In your GitHub repository, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose **`main`** and **`/ (root)`**, and click **Save**.
5. After ~1 minute, your site will be live at `https://<your-username>.github.io/<your-repo>/` — ready to bookmark or add to your tablet's Home Screen!
