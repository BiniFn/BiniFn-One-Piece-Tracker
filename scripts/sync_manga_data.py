#!/usr/bin/env python3
"""Refresh the public One Piece release/arc feed without touching personal reading progress."""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "series.json"

VIZ_URL = "https://www.viz.com/shonenjump/chapters/one-piece"
ARC_CATALOG_URL = "https://onepiece.media/manga/"
USER_AGENT = "BiniFn-OnePieceTracker/1.0 (+https://github.com/BiniFn/BiniFn-One-Piece-Tracker)"

CHAPTER_LINK_RE = re.compile(r"one-piece-chapter-(\d+)", re.IGNORECASE)
CHAPTER_RANGE_RE = re.compile(r"\bCh(?:apter)?\.?\s*(\d+)\s*[–—−-]\s*(\d+|9999|\+|Present)\b", re.IGNORECASE)
VOLUME_RANGE_RE = re.compile(r"\bVol(?:ume)?s?\.?\s*(\d+)\s*[–—−-]\s*(\d+)\b", re.IGNORECASE)


def fetch_html(url: str) -> str:
    last_error = None
    for attempt in range(3):
        try:
            request = Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept": "text/html,application/xhtml+xml",
                    "Accept-Language": "en-US,en;q=0.9",
                },
            )
            with urlopen(request, timeout=35) as response:
                body = response.read()
                if not body:
                    raise RuntimeError("The source returned an empty response.")
                return body.decode("utf-8", errors="replace")
        except Exception as error:  # network/source errors should not destroy the last good feed
            last_error = error
    raise RuntimeError(f"Could not fetch {url}: {last_error}")


class VizChapterParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[int, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        href = dict(attrs).get("href") or ""
        match = CHAPTER_LINK_RE.search(href)
        if match:
            self.links.append((int(match.group(1)), urljoin("https://www.viz.com", href)))


def get_latest_viz_chapter(html: str) -> tuple[int, str]:
    parser = VizChapterParser()
    parser.feed(html)
    found = parser.links

    # VIZ also embeds these paths in page scripts on some responses.
    if not found:
        found = [
            (int(match.group(1)), "https://www.viz.com/shonenjump/chapters/one-piece")
            for match in CHAPTER_LINK_RE.finditer(html)
        ]

    if not found:
        raise RuntimeError("Could not find any One Piece chapter links in the VIZ listing.")

    latest_number, latest_url = max(found, key=lambda item: item[0])
    if latest_number < 100:
        raise RuntimeError(f"VIZ returned an implausible chapter number: {latest_number}")
    return latest_number, latest_url


class ArcCatalogParser(HTMLParser):
    """Read arc cards from the public manga catalogue's server-rendered headings."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.heading_tag: str | None = None
        self.heading_parts: list[str] = []
        self.current_saga = "One Piece"
        self.current_arc: dict | None = None
        self.arcs: list[dict] = []
        self.between_parts: list[str] = []
        self.ignore_depth = 0

    @staticmethod
    def clean(value: str) -> str:
        return re.sub(r"\s+", " ", value).strip()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        if tag in ("script", "style", "noscript"):
            self.ignore_depth += 1
            return
        if self.ignore_depth:
            return
        if tag in ("h2", "h3"):
            self.finish_arc()
            self.heading_tag = tag
            self.heading_parts = []

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in ("script", "style", "noscript") and self.ignore_depth:
            self.ignore_depth -= 1
            return
        if self.ignore_depth or self.heading_tag != tag:
            return

        heading = self.clean(" ".join(self.heading_parts))
        self.heading_tag = None
        self.heading_parts = []

        if tag == "h2" and heading:
            self.current_saga = heading
            self.between_parts = []
        elif tag == "h3" and heading:
            # The catalogue prints the arc chapter range immediately BEFORE its h3
            # title, then the volume range immediately AFTER it.
            preceding_text = self.clean(" ".join(self.between_parts))
            chapter_matches = list(CHAPTER_RANGE_RE.finditer(preceding_text))
            chapter_match = chapter_matches[-1] if chapter_matches else None
            self.current_arc = {
                "name": heading,
                "saga": self.current_saga,
                "start": int(chapter_match.group(1)) if chapter_match else None,
                "end": (
                    None
                    if chapter_match and (
                        chapter_match.group(2).lower() == "present"
                        or chapter_match.group(2) == "+"
                        or int(chapter_match.group(2)) >= 9999
                    )
                    else (int(chapter_match.group(2)) if chapter_match else None)
                ),
                "body": [],
            }
            self.between_parts = []

    def handle_data(self, data: str) -> None:
        if self.ignore_depth:
            return
        if self.heading_tag:
            self.heading_parts.append(data)
        else:
            self.between_parts.append(data)
            if self.current_arc is not None:
                self.current_arc["body"].append(data)

    def finish_arc(self) -> None:
        if not self.current_arc:
            return

        body = self.clean(" ".join(self.current_arc["body"]))
        volume_match = VOLUME_RANGE_RE.search(body)
        start = self.current_arc["start"]
        end = self.current_arc["end"]

        if start and volume_match:
            volume_start = int(volume_match.group(1))
            volume_end = int(volume_match.group(2))

            if volume_start > 0 and volume_end >= volume_start and (end is None or end >= start):
                self.arcs.append({
                    "saga": self.current_arc["saga"],
                    "name": self.current_arc["name"],
                    "start": start,
                    "end": end,
                    "volumeStart": volume_start,
                    "volumeEnd": volume_end,
                })

        self.current_arc = None


def get_arc_catalog(html: str) -> list[dict]:
    parser = ArcCatalogParser()
    parser.feed(html)
    arcs = sorted(parser.arcs, key=lambda arc: arc["start"])

    # Do not replace a working catalogue with a partial scrape or malformed page.
    if len(arcs) < 25:
        raise RuntimeError(f"Arc catalogue returned only {len(arcs)} usable arcs; keeping the previous data.")
    if arcs[0]["start"] != 1:
        raise RuntimeError("Arc catalogue does not begin at chapter 1.")
    for index, arc in enumerate(arcs):
        if index and arc["start"] <= arcs[index - 1]["start"]:
            raise RuntimeError("Arc catalogue contains duplicate or unordered chapter ranges.")
        if index and arcs[index - 1]["end"] is None:
            raise RuntimeError("An open-ended arc appeared before the final arc.")
        if index and arcs[index - 1]["end"] is not None and arc["start"] <= arcs[index - 1]["end"]:
            raise RuntimeError("Arc catalogue contains overlapping chapter ranges.")
    # Some catalogue editions omit smaller transitional arcs (for example,
    # Loguetown); the browser merges this feed with its complete built-in list.
    return arcs


def load_previous() -> dict:
    if not OUTPUT.exists():
        return {}
    try:
        data = json.loads(OUTPUT.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def main() -> int:
    previous = load_previous()
    series = dict(previous)
    changed = False

    try:
        latest_html = fetch_html(VIZ_URL)
        latest_number, latest_url = get_latest_viz_chapter(latest_html)
        previous_number = int(previous.get("latestChapter", 0) or 0)
        if latest_number > previous_number or not previous_number:
            series["latestChapter"] = latest_number
            series["latestChapterUrl"] = latest_url
            series["latestSource"] = "VIZ Shonen Jump"
            changed = True
            print(f"Latest VIZ chapter: {latest_number}")
        elif latest_number < previous_number:
            print(
                f"VIZ currently exposed chapter {latest_number}, but the saved feed has "
                f"{previous_number}; keeping the higher saved number."
            )
        else:
            print(f"No new chapter. Latest remains {latest_number}.")
    except Exception as error:
        print(f"WARNING: chapter check failed; keeping the last saved chapter. {error}")

    try:
        catalogue_html = fetch_html(ARC_CATALOG_URL)
        arcs = get_arc_catalog(catalogue_html)
        if arcs != previous.get("arcs"):
            series["arcs"] = arcs
            series["arcSource"] = (
                "onepiece.media manga catalogue (fan-maintained; it cites One Piece Wiki and Wikipedia)"
            )
            changed = True
            print(f"Arc catalogue refreshed: {len(arcs)} arcs.")
        else:
            print(f"Arc catalogue unchanged: {len(arcs)} arcs.")
    except Exception as error:
        print(f"WARNING: arc check failed; keeping the last saved catalogue. {error}")

    if not series.get("latestChapter") or not isinstance(series.get("arcs"), list):
        print("No complete previous feed is available; nothing was written.")
        return 0

    if not changed:
        print("No feed changes; no Git commit is needed.")
        return 0

    series["schemaVersion"] = 1
    series["updatedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(series, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"Saved data/series.json: latest chapter {series['latestChapter']}; "
        f"{len(series['arcs'])} arcs. Personal progress was not changed."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
