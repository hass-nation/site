#!/usr/bin/env python3
"""Sync my Trakt watchlist and history into the site.

Writes:
  data/watchlist.json     what the page is built from
  data/tmdb-cache.json    TMDB poster paths, so each title is looked up once
  watchlist/index.html    the page itself, plain HTML (works without JS)
  index.html              the one-line teaser between the watchlist:teaser markers

Environment:
  TRAKT_CLIENT_ID   Trakt API app client ID (required unless --render-only)
  TRAKT_USER        Trakt username; the profile must be public
  TMDB_API_KEY      optional; v3 API key or v4 read token, for posters

Usage:
  python3 scripts/sync_watchlist.py                 fetch, then render
  python3 scripts/sync_watchlist.py --render-only   re-render from data/watchlist.json

Standard library only, so the GitHub Action needs no pip install.
"""
import argparse
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "watchlist.json"
CACHE = ROOT / "data" / "tmdb-cache.json"
NOTES = ROOT / "data" / "watch-notes.json"
PAGE = ROOT / "watchlist" / "index.html"
HOME = ROOT / "index.html"

TRAKT = "https://api.trakt.tv"
TMDB = "https://api.themoviedb.org/3"
POSTER = "https://image.tmdb.org/t/p/w342"
UA = "personal-site-watchlist-sync/1.0"
RECENT_MAX = 24


# ---------------------------------------------------------------- fetching

def get(url, headers, params=None):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA, **headers})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read()
            return (json.loads(body) if body else None), r.headers
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None, e.headers
        raise SystemExit(f"{e.code} from {url.split('?')[0]}: {e.read()[:200]!r}")


class Trakt:
    def __init__(self, client_id, user):
        self.h = {"Content-Type": "application/json", "trakt-api-version": "2", "trakt-api-key": client_id}
        self.user = urllib.parse.quote(user)

    def __call__(self, path, **params):
        return get(f"{TRAKT}/users/{self.user}{path}", self.h, params or None)

    def history(self, since_year):
        """Newest first. Keeps paging until it has passed the start of since_year
        and has enough distinct titles for the recent list (capped at 20 pages)."""
        out, page = [], 1
        while page <= 20:
            items, hdr = self("/history", page=page, limit=100)
            if not items:
                break
            out += items
            pages = int(hdr.get("X-Pagination-Page-Count") or 1)
            oldest = items[-1]["watched_at"][:4]
            if page >= pages or (int(oldest) < since_year and len(distinct(out)) >= RECENT_MAX):
                break
            page += 1
        return out


class Tmdb:
    def __init__(self, key, cache):
        self.cache = cache
        self.h, self.p = {}, {}
        if key and key.startswith("eyJ"):
            self.h = {"Authorization": f"Bearer {key}"}
        elif key:
            self.p = {"api_key": key}
        self.on = bool(key)

    def poster(self, kind, tmdb_id):
        if not tmdb_id:
            return None
        k = f"{kind}:{tmdb_id}"
        if self.cache.get(k) is None and self.on:
            data, _ = get(f"{TMDB}/{'movie' if kind == 'film' else 'tv'}/{tmdb_id}", self.h, self.p)
            self.cache[k] = (data or {}).get("poster_path")
        path = self.cache.get(k)
        return POSTER + path if path else None


# ---------------------------------------------------------------- shaping

def key_of(entry):
    """(kind, media dict) for a Trakt watchlist/history/watching/ratings entry."""
    if entry.get("movie"):
        return "film", entry["movie"]
    return "tv", entry["show"]


def distinct(history):
    seen = set()
    for h in history:
        kind, m = key_of(h)
        seen.add((kind, m["ids"]["trakt"]))
    return seen


def ep_label(ep):
    return f"S{ep['season']} · E{ep['number']}" if ep else None


def item(kind, m, tmdb, ratings, notes, when=None, episode=None):
    slug = m["ids"].get("slug") or str(m["ids"]["trakt"])
    return {
        "kind": kind,
        "title": m.get("title") or "Untitled",
        "year": m.get("year"),
        "url": f"https://trakt.tv/{'movies' if kind == 'film' else 'shows'}/{slug}",
        "poster": tmdb.poster(kind, m["ids"].get("tmdb")),
        "rating": ratings.get((kind, m["ids"]["trakt"])),
        "note": notes.get(f"{kind}:{slug}"),
        "when": when,
        "episode": episode,
    }


def build(trakt, tmdb, notes, now):
    ratings = {}
    for t in ("movies", "shows"):
        for r in trakt(f"/ratings/{t}")[0] or []:
            kind, m = key_of(r)
            ratings[(kind, m["ids"]["trakt"])] = r["rating"]

    watchlist = []
    for t in ("movies", "shows"):
        for w in trakt(f"/watchlist/{t}")[0] or []:
            kind, m = key_of(w)
            watchlist.append(item(kind, m, tmdb, ratings, notes, when=w.get("listed_at")))
    watchlist.sort(key=lambda x: x["when"] or "", reverse=True)

    history = trakt.history(now.year)
    recent, seen = [], set()
    for h in history:
        kind, m = key_of(h)
        k = (kind, m["ids"]["trakt"])
        if k in seen:
            continue
        seen.add(k)
        recent.append(item(kind, m, tmdb, ratings, notes, when=h["watched_at"], episode=ep_label(h.get("episode"))))
        if len(recent) == RECENT_MAX:
            break

    w, _ = trakt("/watching")
    watching = None
    if w:
        kind, m = key_of(w)
        watching = item(kind, m, tmdb, ratings, notes, when=w.get("started_at"), episode=ep_label(w.get("episode")))

    year = str(now.year)
    this_year = [h for h in history if h["watched_at"].startswith(year)]
    stats_all, _ = trakt("/stats")
    minutes = sum((stats_all or {}).get(t, {}).get("minutes", 0) for t in ("movies", "episodes"))
    rated = list(ratings.values())
    stats = {
        "year": now.year,
        "films_this_year": len({key_of(h)[1]["ids"]["trakt"] for h in this_year if h.get("movie")}),
        "episodes_this_year": sum(1 for h in this_year if h.get("episode")),
        "hours_all_time": round(minutes / 60),
        "avg_rating": round(sum(rated) / len(rated), 1) if rated else None,
    }
    return {"watching": watching, "watchlist": watchlist, "recent": recent, "stats": stats}


# ---------------------------------------------------------------- rendering

e = lambda s: html.escape(str(s), quote=True)


def fmt_date(iso):
    if not iso:
        return ""
    d = dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return f"{d.day} {d:%b %Y}"


def meta(it, show_when):
    bits = [str(it["year"])] if it["year"] else []
    bits.append("Film" if it["kind"] == "film" else "TV")
    if it["episode"]:
        bits.append(it["episode"])
    if it["rating"]:
        bits.append(f"{it['rating']}/10")
    if show_when and it["when"]:
        bits.append(fmt_date(it["when"]))
    return " · ".join(e(b) for b in bits)


def tile(it, show_when):
    art = (f'<img src="{e(it["poster"])}" alt="" loading="lazy" decoding="async" width="342" height="513">'
           if it["poster"] else f'<span class="noposter">{e(it["title"])}</span>')
    note = f'<p class="w-note">{e(it["note"])}</p>' if it["note"] else ""
    return (f'<li class="tile" data-kind="{it["kind"]}"><a href="{e(it["url"])}">'
            f'<span class="art">{art}</span><h3>{e(it["title"])}</h3></a>'
            f'<p class="w-meta">{meta(it, show_when)}</p>{note}</li>')


def grid(items, show_when, empty):
    if not items:
        return f'<p class="muted">{e(empty)}</p>'
    return '<ol class="tiles">' + "".join(tile(i, show_when) for i in items) + "</ol>"


def render_page(d):
    s = d.get("stats") or {}
    w = d.get("watching")
    watching = ""
    if w:
        art = f'<img src="{e(w["poster"])}" alt="" width="342" height="513">' if w["poster"] else ""
        what = f' <span class="w-ep">{e(w["episode"])}</span>' if w["episode"] else ""
        watching = (f'<a class="now" href="{e(w["url"])}">{art}<span><span class="live"><i></i> Watching now</span>'
                    f'<b>{e(w["title"])}</b>{what}</span></a>')

    def stat(v, label):
        shown = "–" if v is None else e(v)
        num = f' data-n="{e(v)}"' if isinstance(v, (int, float)) else ""
        return f'<div><b{num}>{shown}</b><span>{e(label)}</span></div>'

    stats = "".join([
        stat(s.get("films_this_year"), f"films in {s.get('year', '')}"),
        stat(s.get("episodes_this_year"), f"episodes in {s.get('year', '')}"),
        stat(s.get("hours_all_time"), "hours, all time"),
        stat(s.get("avg_rating"), "average rating /10"),
    ])
    updated = f"Updated {fmt_date(d['synced_at'])}." if d.get("synced_at") else "Not synced yet."
    profile = f"https://trakt.tv/users/{urllib.parse.quote(d['user'])}" if d.get("user") else "https://trakt.tv"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Watchlist · Hassan Ejaz</title>
<meta name="description" content="Films and TV Hassan Ejaz is watching, has watched, and wants to watch. Synced from Trakt.">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../assets/style.css">
</head>
<body>
<!-- Generated by scripts/sync_watchlist.py. Edit the script, not this file. -->
<nav class="nav">
  <a class="nav-mark" href="../">HE</a>
  <div class="nav-links">
    <a href="../#work">Work</a>
    <a href="../#about">About</a>
    <a href="./" class="here" aria-current="page">Watchlist</a>
    <a href="../cv/">CV</a>
  </div>
</nav>
<main>
<header class="section w-head">
  <p class="kicker">Films and TV · synced from Trakt</p>
  <h2>Watchlist</h2>
  {watching}
  <div class="stats w-stats">{stats}</div>
</header>
<section class="section" id="next">
  <div class="section-head">
    <h2>Up next</h2>
    <div class="filters" aria-label="Filter by type">
      <button class="on" data-k="all" aria-pressed="true">All</button>
      <button data-k="film" aria-pressed="false">Films</button>
      <button data-k="tv" aria-pressed="false">TV</button>
    </div>
  </div>
  {grid(d.get("watchlist") or [], False, "Nothing on the list right now.")}
</section>
<section class="section" id="recent">
  <div class="section-head"><h2>Recently watched</h2></div>
  {grid(d.get("recent") or [], True, "Nothing watched yet.")}
</section>
</main>
<footer class="foot">
  <span>{e(updated)} <a href="{e(profile)}">Trakt profile ↗</a></span>
  <span class="tmdb">Posters from <a href="https://www.themoviedb.org/">TMDB</a>. This site uses the TMDB API but is not endorsed or certified by TMDB.</span>
</footer>
<script src="../assets/watchlist.js"></script>
</body>
</html>
"""


TEASER = re.compile(r"(<!-- watchlist:teaser -->)(.*?)(<!-- /watchlist:teaser -->)", re.S)


def render_teaser(d):
    last = (d.get("recent") or [None])[0]
    if not last:
        return '<p class="watch-teaser"><a href="watchlist/">What I\'m watching →</a></p>'
    bits = [f'<a href="{e(last["url"])}">{e(last["title"])}</a>']
    if last["year"]:
        bits.append(f" ({e(last['year'])})")
    if last["rating"]:
        bits.append(f" · {e(last['rating'])}/10")
    return f'<p class="watch-teaser">Last watched: {"".join(bits)}. <a href="watchlist/">Full watchlist →</a></p>'


# ---------------------------------------------------------------- main

def load(p, default):
    return json.loads(p.read_text()) if p.exists() else default


def write_if_changed(p, text):
    if p.exists() and p.read_text() == text:
        return False
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--render-only", action="store_true")
    args = ap.parse_args()

    old = load(DATA, {})
    data = old
    if not args.render_only:
        cid, user = os.environ.get("TRAKT_CLIENT_ID"), os.environ.get("TRAKT_USER")
        if not cid or not user:
            sys.exit("Set TRAKT_CLIENT_ID (secret) and TRAKT_USER (variable). See README.")
        cache = load(CACHE, {})
        tmdb = Tmdb(os.environ.get("TMDB_API_KEY"), cache)
        now = dt.datetime.now(dt.timezone.utc)
        fresh = {"user": user, **build(Trakt(cid, user), tmdb, load(NOTES, {}), now)}
        prev = {k: v for k, v in old.items() if k != "synced_at"}
        # Only bump the timestamp when something actually changed, so a quiet
        # run produces no diff and the Action makes no commit.
        data = {**fresh, "synced_at": old.get("synced_at") if fresh == prev else now.isoformat(timespec="seconds")}
        write_if_changed(CACHE, json.dumps(cache, indent=1, sort_keys=True) + "\n")

    changed = write_if_changed(DATA, json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    changed |= write_if_changed(PAGE, render_page(data))
    home = HOME.read_text()
    if TEASER.search(home):
        changed |= write_if_changed(HOME, TEASER.sub(lambda m: m[1] + render_teaser(data) + m[3], home, count=1))
    print("changed" if changed else "no changes")


if __name__ == "__main__":
    main()
