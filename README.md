# Bini's One Piece Tracker

A static One Piece reading-progress page.

## Automatic manga feed

GitHub Actions checks the official VIZ Shonen Jump listing every 15 minutes and can also be run manually from the Actions tab.

- Latest chapter: read from the VIZ Shonen Jump One Piece chapter listing.
- Arc and volume ranges: refreshed from the fan-maintained OnePiece.media manga catalogue.
- Public JSON feed: [data/series.json](https://raw.githubusercontent.com/BiniFn/BiniFn-One-Piece-Tracker/main/data/series.json)

The automatic updater changes only `data/series.json`. It never changes `data/state.json`, so a new manga release will not mark a chapter as read or overwrite your personal status.

The current-chapter source is VIZ. Arc/volume metadata is a community-maintained catalogue and may be updated after the source catalogue itself changes.
