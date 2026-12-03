# hass-nation.github.io/site

Source for my personal site and CV — **<https://hass-nation.github.io/site/>**

A multilingual, markdown-driven personal site: home, projects, experience, resources, blog, photography, a standalone CV and a portfolio, an apps launcher, light/dark themes, video and bubble backgrounds, and a settings page. It is a static site — no build step beyond two small index generators — and deploys as-is to GitHub Pages.

Every page ships in **English, French, Italian, Japanese and Mandarin Chinese**, with a language switcher in the header.

## Quick start

```bash
npm run dev          # serves the site at http://localhost:5500 (needs Python 3)
npm run build        # regenerates posts/index.json and music/index.json (needs Node 18+)
```

Open <http://localhost:5500>. Do not open `index.html` via `file://`: the pages fetch markdown at runtime.

## Where things live

| What | Where |
| --- | --- |
| Page content (all five languages) | `pages/*.md`: `home`, `projects`, `experience`, `resources`, `music`, `blog`, `info`, `apps`, `textbook-project`, `releases`, `footer`, `settings`, `404`, `demo` |
| Blog posts | `posts/YYYY-MM-DD-slug.md`; run `npm run build` to refresh `posts/index.json` |
| Music entries | `music/YYYY-MM-DD-slug.md`, audio in `assets/audio/`, scores in `music/scores/` |
| Photography | `photos/` plus `photos/index.json` (caption, description, tags, coordinates); intro text in `photography/photography.md` |
| Apps launcher | `switcher/apps.json` and `switcher/icons/` |
| UI strings, page titles and meta descriptions | `assets/js/i18n.js` |
| SEO, JSON-LD, Open Graph | `index.html` `<head>` and `assets/js/seo.js` |
| Standalone CV | `cv/` (`index.html`, `awards/`, `skills/`, `languages/`, `references/`) |
| Standalone portfolio | `portfolio/index.html` |
| Styles | `assets/css/` |

### The markdown dialect

Pages are plain markdown plus a few fenced blocks. `pages/demo.md` (served at `/demo`) shows all of them live. The important ones:

- ```` ```language-content ```` with `::en`, `::fr`, `::zh`, `::ja`, `::it` sections: per-language content. Add `hide` to omit the language pill.
- ```` ```projects-data ````, ```` ```experience-data ````, ```` ```resources-data ````: JSON arrays rendered as filterable cards.
- ```` ```rotations ````, ```` ```title-rotations ````: typed/rotating text.
- ```` ```carousel ```` with `--- 📸 Label` slides, ```` ```ipod-coverflow ````, ```` ```tcolorbox ````, ```` ```link-preview ````, ```` ```post-data ````.
- `::vspace 1em`, `{.wow .animated .fadeInUp}` (reveal animations), `[text]{tip: …}` (tooltips), `[cmd]{kbd}` (key caps), `[Mac]{fa:brands/apple}` (Font Awesome icons).

### Removing a language

Delete its `::xx` sections from the markdown pages, its entries in `assets/js/i18n.js`, and its option in `pages/settings.md` (`data-options="en,fr,it,ja,zh"`).

## Automation (GitHub Actions)

- `.github/workflows/update-content-indexes.yml` regenerates `posts/index.json` and `music/index.json` when posts or music are pushed.
- `.github/workflows/update-release-log.yml` appends each commit to `pages/releases.md` and updates the "Latest update" date in the footer.

## Keyboard shortcuts (built in)

`⌘/Ctrl + ,` settings · `⌘/Ctrl + M` minimal mode · `⌘/Ctrl + /` performance mode · `⌘/Ctrl + ;` video background · Ctrl/Cmd + \ toggles bubbles.

## Licence

Fonts under `assets/fonts/` are redistributable under the licences listed in `assets/fonts/README.md`.
