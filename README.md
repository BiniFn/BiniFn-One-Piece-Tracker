# Bini's One Piece Tracker

A static One Piece reading-progress page.

## Automatic manga feed

GitHub Actions evaluates the five-day schedule every six hours and runs the official manga-feed update after 120 hours have elapsed. The workflow can also be run manually from the Actions tab.

- Latest chapter: read from the VIZ Shonen Jump One Piece chapter listing.
- Arc and volume ranges: refreshed from the fan-maintained OnePiece.media manga catalogue.
- Public JSON feed: [data/series.json](https://raw.githubusercontent.com/BiniFn/BiniFn-One-Piece-Tracker/main/data/series.json)

The automatic updater changes only `data/series.json` and its private check timestamp. It never changes `data/state.json`, so a new manga release will not mark a chapter as read or overwrite your personal status.

The current-chapter source is VIZ. Arc/volume metadata is a community-maintained catalogue and may be updated after the source catalogue itself changes.
