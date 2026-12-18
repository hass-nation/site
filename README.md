# hass-nation.github.io/site

My personal site: **https://hass-nation.github.io/site/**

Plain HTML, CSS and JavaScript. No build step, no framework. GitHub Pages serves the repo as-is.

Motion uses [GSAP](https://gsap.com) (ScrollTrigger, SplitText, Flip, DrawSVG), [Lenis](https://lenis.darkroom.engineering) for smooth scrolling and [Vanta.js](https://www.vantajs.com) NET behind the hero. They're stored in `assets/vendor/` (see its README), not loaded from a CDN.

```
index.html          the page
assets/style.css    styles
assets/main.js      order book demo, project list, colouring puzzle, nav
assets/motion.js    GSAP animations, Lenis, Vanta (optional: the page works without it)
assets/vendor/      third-party libraries, unmodified
cv/index.html       printable CV
watchlist/          films and TV page, generated from Trakt (don't edit by hand)
scripts/            sync_watchlist.py, run by .github/workflows/watchlist.yml
data/               watchlist.json (generated), watch-notes.json (yours to edit)
404.html            not-found page
```

To preview locally:

```bash
python3 -m http.server 5500
```

then open http://localhost:5500.

The order book at the top is a toy version of [LOB Lab](https://github.com/hass-nation/lob-lab). The puzzle is the Moser spindle, the 7-vertex graph behind the lower bound of 4 for the chromatic number of the plane.

Instrument Serif is under the SIL Open Font License.

## Watchlist

`/watchlist/` is built from my [Trakt](https://trakt.tv) profile by a GitHub Action every 6 hours. It commits only when something changed.

One-off setup, in the repo's **Settings → Secrets and variables → Actions**:

- Secret `TRAKT_CLIENT_ID`: client ID of an API app made at https://trakt.tv/oauth/applications (redirect URI `urn:ietf:wg:oauth:2.0:oob`).
- Secret `TMDB_API_KEY`: optional, for posters. A v3 API key or v4 read token from https://www.themoviedb.org/settings/api.
- Variable `TRAKT_USER`: my Trakt username. The profile must be public.

Then run **Actions → Sync watchlist → Run workflow** once.

Short takes on titles go in `data/watch-notes.json`, keyed by type and Trakt slug:

```json
{ "film:dune-part-two-2024": "Saw it twice.", "tv:severance": "Best opening of any show this decade." }
```

To rebuild the page from the saved data without calling Trakt: `python3 scripts/sync_watchlist.py --render-only`.
