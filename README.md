# Bini's One Piece Tracker

A static One Piece reading-progress page.

## Manga data

- Latest chapter: read from the VIZ Shonen Jump One Piece chapter listing.
- Arc and volume ranges: refreshed from the fan-maintained OnePiece.media manga catalogue.
- Public JSON feed: [data/series.json](https://raw.githubusercontent.com/BiniFn/BiniFn-One-Piece-Tracker/main/data/series.json)

Refresh the feed manually with `python3 scripts/sync_manga_data.py`, then review and commit `data/series.json`. This does not change `data/state.json` or your reading status.

The current-chapter source is VIZ. Arc/volume metadata is a community-maintained catalogue and may be updated after the source catalogue itself changes.

## Manual publishing

This is a static site with no build step. In the repository's **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/(root)`. Commit and push the site files to publish them through GitHub Pages. The owner editor writes arc memories and tier rankings to their JSON files in the repository.

For a local preview, run `python3 -m http.server 8765` from the repository folder and open `http://localhost:8765/`. Use the three-line menu to open the arc guide, tier list, and key memories. Owner edits in the local preview stay in that browser.
