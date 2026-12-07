(() => {
  "use strict";

  const CONFIG = window.TRACKER_CONFIG || {};
  const OWNER = String(CONFIG.owner || "BiniFn");
  const REPO = String(CONFIG.repo || "BiniFn-One-Piece-Tracker");
  const BRANCH = String(CONFIG.branch || "main");
  const STATE_PATH = String(CONFIG.statePath || "data/state.json");
  const OWNER_NAME = String(CONFIG.ownerDisplayName || "Bini");
  const API_ROOT = "https://api.github.com";
  const RAW_ROOT = `https://raw.githubusercontent.com/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/${encodeURIComponent(BRANCH)}`;

  // Chapter ranges for the main manga story arcs. Anime-only filler arcs are omitted.
  const ARCS = [
    { saga: "East Blue Saga", name: "Romance Dawn", start: 1, end: 7 },
    { saga: "East Blue Saga", name: "Orange Town", start: 8, end: 21 },
    { saga: "East Blue Saga", name: "Syrup Village", start: 22, end: 41 },
    { saga: "East Blue Saga", name: "Baratie", start: 42, end: 68 },
    { saga: "East Blue Saga", name: "Arlong Park", start: 69, end: 95 },
    { saga: "East Blue Saga", name: "Loguetown", start: 96, end: 100 },
    { saga: "Arabasta Saga", name: "Reverse Mountain", start: 101, end: 105 },
    { saga: "Arabasta Saga", name: "Whisky Peak", start: 106, end: 114 },
    { saga: "Arabasta Saga", name: "Little Garden", start: 115, end: 129 },
    { saga: "Arabasta Saga", name: "Drum Island", start: 130, end: 154 },
    { saga: "Arabasta Saga", name: "Arabasta", start: 155, end: 217 },
    { saga: "Sky Island Saga", name: "Jaya", start: 218, end: 236 },
    { saga: "Sky Island Saga", name: "Skypiea", start: 237, end: 302 },
    { saga: "Water 7 Saga", name: "Long Ring Long Land", start: 303, end: 321 },
    { saga: "Water 7 Saga", name: "Water 7", start: 322, end: 374 },
    { saga: "Water 7 Saga", name: "Enies Lobby", start: 375, end: 430 },
    { saga: "Water 7 Saga", name: "Post-Enies Lobby", start: 431, end: 441 },
    { saga: "Thriller Bark Saga", name: "Thriller Bark", start: 442, end: 489 },
    { saga: "Summit War Saga", name: "Sabaody Archipelago", start: 490, end: 513 },
    { saga: "Summit War Saga", name: "Amazon Lily", start: 514, end: 524 },
    { saga: "Summit War Saga", name: "Impel Down", start: 525, end: 549 },
    { saga: "Summit War Saga", name: "Marineford", start: 550, end: 580 },
    { saga: "Summit War Saga", name: "Post-War", start: 581, end: 597 },
    { saga: "Fish-Man Island Saga", name: "Return to Sabaody", start: 598, end: 602 },
    { saga: "Fish-Man Island Saga", name: "Fish-Man Island", start: 603, end: 653 },
    { saga: "Dressrosa Saga", name: "Punk Hazard", start: 654, end: 699 },
    { saga: "Dressrosa Saga", name: "Dressrosa", start: 700, end: 801 },
    { saga: "Four Emperors Saga", name: "Zou", start: 802, end: 824 },
    { saga: "Four Emperors Saga", name: "Whole Cake Island", start: 825, end: 902 },
    { saga: "Four Emperors Saga", name: "Levely", start: 903, end: 908 },
    { saga: "Four Emperors Saga", name: "Wano Country", start: 909, end: 1057 },
    { saga: "Final Saga", name: "Egghead", start: 1058, end: 1125 },
    { saga: "Final Saga", name: "Elbaph", start: 1126, end: null }
  ];

  // First chapter included in each collected Japanese volume (Volumes 1–116).
  // The current arc may continue beyond the latest collected volume.
  const VOLUME_START_CHAPTERS = [
    1, 9, 18, 27, 36, 45, 54, 63, 72, 82, 91, 100, 109, 118, 127,
    137, 146, 156, 167, 177, 187, 196, 206, 217, 227, 237, 247, 256,
    265, 276, 286, 296, 306, 317, 328, 337, 347, 358, 368, 378, 389,
    400, 410, 420, 431, 441, 450, 460, 471, 482, 492, 503, 513, 523,
    533, 542, 552, 563, 574, 585, 595, 604, 615, 627, 637, 647, 657,
    668, 679, 691, 701, 712, 722, 732, 743, 753, 764, 776, 786, 796,
    807, 817, 828, 839, 849, 859, 870, 880, 890, 901, 911, 922, 932,
    943, 954, 965, 975, 985, 995, 1005, 1016, 1026, 1036, 1047, 1056,
    1066, 1077, 1089, 1101, 1111, 1122, 1134, 1145, 1156, 1167, 1180
  ];

  function volumeForChapter(chapter) {
    let volume = 1;
    for (let i = 0; i < VOLUME_START_CHAPTERS.length; i += 1) {
      if (chapter < VOLUME_START_CHAPTERS[i]) break;
      volume = i + 1;
    }
    return volume;
  }

  const $ = (id) => document.getElementById(id);
  const elements = {
    chapterNumber: $("chapterNumber"), arcName: $("arcName"), sagaName: $("sagaName"),
    arcRange: $("arcRange"), arcVolumes: $("arcVolumes"), nextArcName: $("nextArcName"),
    latestChapter: $("latestChapter"), latestChecked: $("latestChecked"),
    arcProgressFill: $("arcProgressFill"), arcProgressText: $("arcProgressText"),
    currentStatus: $("currentStatus"), lastUpdated: $("lastUpdated"), nextChapter: $("nextChapter"),
    chaptersBehind: $("chaptersBehind"), catchupProgressText: $("catchupProgressText"),
    catchupProgressFill: $("catchupProgressFill"), catchupProgressTrack: $("catchupProgressTrack"),
    latestReadLink: $("latestReadLink"), releaseBadge: $("releaseBadge"),
    refreshMangaButton: $("refreshMangaButton"), notifyButton: $("notifyButton"),
    syncState: $("syncState"), syncText: $("syncText"), openAdmin: $("openAdmin"), closeAdmin: $("closeAdmin"),
    adminPanel: $("adminPanel"), lockedView: $("lockedView"), editorView: $("editorView"),
    githubToken: $("githubToken"), unlockButton: $("unlockButton"), unlockMessage: $("unlockMessage"),
    lockButton: $("lockButton"), progressForm: $("progressForm"), chapterInput: $("chapterInput"),
    nextChapterButton: $("nextChapterButton"), statusInput: $("statusInput"),
    saveButton: $("saveButton"), saveMessage: $("saveMessage")
  };

  const TOKEN_COOKIE_NAME = "bini_tracker_owner_token";
  const TOKEN_COOKIE_PATH = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
    ? "/"
    : "/BiniFn-One-Piece-Tracker/";
  const TOKEN_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

  function readOwnerTokenCookie() {
    const prefix = `${TOKEN_COOKIE_NAME}=`;
    const entry = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
    if (!entry) return "";
    try {
      return decodeURIComponent(entry.slice(prefix.length));
    } catch {
      return "";
    }
  }

  function saveOwnerTokenCookie(token) {
    document.cookie = `${TOKEN_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${TOKEN_COOKIE_MAX_AGE}; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  function deleteOwnerTokenCookie() {
    document.cookie = `${TOKEN_COOKIE_NAME}=; Max-Age=0; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  let currentState = { chapter: 324, status: "Reading Water 7.", updatedAt: null };
  let latestReleaseChapter = null;
  let seriesLoadInProgress = false;
  const ALERTS_ENABLED_KEY = "bini_tracker_release_alerts_enabled";
  const LAST_ALERTED_CHAPTER_KEY = "bini_tracker_last_alerted_chapter";
  const OFFICIAL_VIZ_LIST_URL = "https://www.viz.com/shonenjump/chapters/one-piece";
  // The saved cookie is checked with GitHub before enabling the editor.
  let ownerToken = "";

  let activeArcs = ARCS;

  function findArc(chapter) {
    return activeArcs.find((arc) => chapter >= arc.start && (arc.end === null || chapter <= arc.end)) || null;
  }

  function formatUpdatedAt(value) {
    if (!value) return "Not yet";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not yet";
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit"
    }).format(date);
  }

  function render(state) {
    const chapter = Number.isInteger(Number(state.chapter)) && Number(state.chapter) > 0 ? Number(state.chapter) : 324;
    const arc = findArc(chapter);
    const status = typeof state.status === "string" && state.status.trim() ? state.status.trim() : "No status yet.";

    elements.chapterNumber.replaceChildren(document.createTextNode(String(chapter)), Object.assign(document.createElement("span"), { textContent: "." }));
    elements.currentStatus.textContent = status;
    elements.lastUpdated.textContent = formatUpdatedAt(state.updatedAt);
    elements.nextChapter.textContent = String(chapter + 1);

    if (arc) {
      const isOngoing = arc.end === null;
      const progress = isOngoing ? 0 : Math.max(0, Math.min(100, ((chapter - arc.start + 1) / (arc.end - arc.start + 1)) * 100));
      const arcIndex = activeArcs.indexOf(arc);
      const nextArc = activeArcs[arcIndex + 1] || null;
      const firstVolume = Number.isInteger(Number(arc.volumeStart)) ? Number(arc.volumeStart) : volumeForChapter(arc.start);
      const lastVolume = Number.isInteger(Number(arc.volumeEnd))
        ? Number(arc.volumeEnd)
        : (isOngoing ? null : volumeForChapter(arc.end));
      const volumeRange = lastVolume === null
        ? `Vol. ${firstVolume}–Present`
        : `Vol. ${firstVolume}–${lastVolume}${isOngoing ? "+" : ""}`;

      elements.arcName.textContent = arc.name;
      elements.sagaName.textContent = arc.saga;
      elements.arcRange.textContent = `Ch. ${arc.start.toLocaleString()}–${isOngoing ? "Present" : arc.end.toLocaleString()}`;
      elements.arcVolumes.textContent = volumeRange;
      elements.nextArcName.textContent = nextArc ? nextArc.name : "Not announced";
      elements.arcProgressFill.style.width = `${progress}%`;
      elements.arcProgressText.textContent = isOngoing ? "ONGOING" : `${Math.round(progress)}%`;
    } else {
      elements.arcName.textContent = "Not found";
      elements.sagaName.textContent = "Unknown";
      elements.arcRange.textContent = "No arc data";
      elements.arcVolumes.textContent = "No volume data";
      elements.nextArcName.textContent = "Unknown";
      elements.arcProgressFill.style.width = "0%";
      elements.arcProgressText.textContent = "—";
    }
    if (latestReleaseChapter !== null) {
      const difference = latestReleaseChapter - chapter;
      const progress = latestReleaseChapter > 0
        ? Math.max(0, Math.min(100, (chapter / latestReleaseChapter) * 100))
        : 0;

      elements.chaptersBehind.textContent = difference > 0
        ? `${difference.toLocaleString()} chapters behind`
        : (difference === 0 ? "You're caught up" : `${Math.abs(difference).toLocaleString()} chapters ahead`);
      elements.catchupProgressText.textContent = `${Math.round(progress)}% of the official release read`;
      elements.catchupProgressFill.style.width = `${progress}%`;
      elements.catchupProgressTrack.setAttribute("aria-valuenow", String(Math.round(progress)));
    } else {
      elements.chaptersBehind.textContent = "—";
      elements.catchupProgressText.textContent = "Waiting for release data…";
      elements.catchupProgressFill.style.width = "0%";
      elements.catchupProgressTrack.setAttribute("aria-valuenow", "0");
    }

    elements.chapterInput.value = String(chapter);
    elements.statusInput.value = status === "No status yet." ? "" : status;
  }

  function setSync(message, isError = false) {
    elements.syncText.textContent = message;
    elements.syncState.classList.toggle("error", isError);
  }

  function setMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
  }

  async function loadState() {
    try {
      const response = await fetch(`${RAW_ROOT}/${STATE_PATH}?v=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Could not read the public data file (${response.status}).`);
      const data = await response.json();
      if (!Number.isInteger(Number(data.chapter)) || Number(data.chapter) < 1) throw new Error("The chapter in data/state.json is invalid.");
      currentState = {
        chapter: Number(data.chapter),
        status: typeof data.status === "string" ? data.status : "No status yet.",
        updatedAt: data.updatedAt || null
      };
      render(currentState);
      setSync("UP TO DATE");
    } catch (error) {
      render(currentState);
      setSync("COULD NOT LOAD LATEST UPDATE", true);
      console.warn("Could not refresh the public One Piece log:", error);
    }
  }

  function updateAlertButton() {
    let enabled = false;
    try {
      enabled = localStorage.getItem(ALERTS_ENABLED_KEY) === "true";
    } catch {
      enabled = false;
    }

    if (typeof Notification === "undefined") {
      elements.notifyButton.textContent = "ALERTS UNSUPPORTED";
      elements.notifyButton.disabled = true;
    } else if (Notification.permission === "denied") {
      elements.notifyButton.textContent = "ALERTS BLOCKED";
    } else {
      elements.notifyButton.textContent = enabled && Notification.permission === "granted"
        ? "ALERTS ON"
        : "ENABLE ALERTS";
    }
  }

  function announceNewChapter(chapter, chapterUrl) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    let enabled = false;
    let lastAlerted = 0;
    try {
      enabled = localStorage.getItem(ALERTS_ENABLED_KEY) === "true";
      lastAlerted = Number(localStorage.getItem(LAST_ALERTED_CHAPTER_KEY) || 0);
    } catch {
      return;
    }
    if (!enabled) return;

    // On the first enabled visit, save the current chapter as the baseline.
    if (!Number.isFinite(lastAlerted) || lastAlerted <= 0) {
      try { localStorage.setItem(LAST_ALERTED_CHAPTER_KEY, String(chapter)); } catch {}
      return;
    }
    if (chapter <= lastAlerted) return;

    try {
      const notice = new Notification(`One Piece Chapter ${chapter} is out`, {
        body: "The official English chapter is listed on VIZ Shonen Jump.",
        tag: `one-piece-chapter-${chapter}`
      });
      notice.onclick = () => {
        window.open(chapterUrl || OFFICIAL_VIZ_LIST_URL, "_blank", "noopener");
        notice.close();
      };
      localStorage.setItem(LAST_ALERTED_CHAPTER_KEY, String(chapter));
    } catch (error) {
      console.warn("Could not show the new chapter notification:", error);
    }
  }

  async function enableReleaseAlerts() {
    if (typeof Notification === "undefined") {
      elements.notifyButton.textContent = "NOT SUPPORTED";
      return;
    }

    try {
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;

      if (permission !== "granted") {
        elements.notifyButton.textContent = permission === "denied" ? "ALLOW IN BROWSER" : "ALERTS OFF";
        return;
      }

      localStorage.setItem(ALERTS_ENABLED_KEY, "true");
      if (latestReleaseChapter !== null) {
        localStorage.setItem(LAST_ALERTED_CHAPTER_KEY, String(latestReleaseChapter));
      }
      updateAlertButton();
      elements.latestChecked.textContent = "Alerts enabled on this device. Keep this page open for release checks.";
    } catch (error) {
      console.warn("Could not enable release alerts:", error);
      elements.latestChecked.textContent = "Your browser could not enable notifications.";
    }
  }

  async function loadSeriesData(options = {}) {
    if (seriesLoadInProgress) return;
    seriesLoadInProgress = true;
    if (elements.refreshMangaButton) {
      elements.refreshMangaButton.disabled = true;
      if (options.manual) elements.refreshMangaButton.textContent = "REFRESHING…";
    }

    try {
      const response = await fetch(`${RAW_ROOT}/data/series.json?v=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Could not load the manga feed (${response.status}).`);
      const data = await response.json();

      if (!Array.isArray(data.arcs) || data.arcs.length < 25) {
        throw new Error("The manga feed does not contain a complete arc catalogue.");
      }

      const cleanedArcs = data.arcs
        .map((arc) => ({
          saga: String(arc.saga || "One Piece"),
          name: String(arc.name || ""),
          start: Number(arc.start),
          end: arc.end === null ? null : Number(arc.end),
          volumeStart: Number(arc.volumeStart),
          volumeEnd: arc.volumeEnd === null ? null : Number(arc.volumeEnd)
        }))
        .filter((arc) => arc.name && Number.isInteger(arc.start) && arc.start > 0 &&
          (arc.end === null || (Number.isInteger(arc.end) && arc.end >= arc.start)));

      if (cleanedArcs.length < 25) throw new Error("The manga feed contains invalid arc data.");

      // Keep every bundled arc and refresh the matching chapter/volume details from the feed.
      const mergedArcs = ARCS.map((arc) => ({ ...arc }));
      const normalizeArcName = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "");
      const highestBundledStart = Math.max(...ARCS.map((arc) => arc.start));

      for (const sourceArc of cleanedArcs) {
        const existingArc = mergedArcs.find(
          (arc) => normalizeArcName(arc.name) === normalizeArcName(sourceArc.name)
        );
        if (existingArc) {
          existingArc.start = sourceArc.start;
          existingArc.end = sourceArc.end;
          existingArc.volumeStart = sourceArc.volumeStart;
          existingArc.volumeEnd = sourceArc.volumeEnd;
        } else if (sourceArc.start > highestBundledStart) {
          const currentLastArc = mergedArcs.reduce(
            (latest, arc) => (!latest || arc.start > latest.start ? arc : latest),
            null
          );
          if (currentLastArc && currentLastArc.end === null && sourceArc.start > currentLastArc.start) {
            currentLastArc.end = sourceArc.start - 1;
          }
          mergedArcs.push(sourceArc);
        }
      }

      mergedArcs.sort((left, right) => left.start - right.start);
      for (let index = 1; index < mergedArcs.length; index += 1) {
        const previousArc = mergedArcs[index - 1];
        if (previousArc.end === null || mergedArcs[index].start !== previousArc.end + 1) {
          throw new Error("The refreshed arc data has a gap or overlap; built-in arc data is being kept.");
        }
      }

      activeArcs = mergedArcs;
      const latestChapter = Number(data.latestChapter);
      if (!Number.isInteger(latestChapter) || latestChapter < 1) {
        throw new Error("The official latest chapter number is invalid.");
      }

      latestReleaseChapter = latestChapter;
      const chapterUrl = typeof data.latestChapterUrl === "string" &&
        /^https:\/\/www\.viz\.com\/shonenjump\//.test(data.latestChapterUrl)
        ? data.latestChapterUrl
        : OFFICIAL_VIZ_LIST_URL;

      elements.latestChapter.textContent = latestChapter.toLocaleString();
      elements.latestReadLink.href = chapterUrl;
      elements.latestReadLink.textContent = "OPEN ON VIZ ↗";
      elements.releaseBadge.textContent = "OFFICIAL LIST";
      elements.releaseBadge.classList.remove("stale");
      elements.latestChecked.textContent = data.updatedAt
        ? `LAST CHECK ${formatUpdatedAt(data.updatedAt)} · CHECKED EVERY 15 MIN`
        : "AUTO-CHECKED EVERY 15 MIN";

      render(currentState);
      announceNewChapter(latestChapter, chapterUrl);
      updateAlertButton();
    } catch (error) {
      elements.releaseBadge.textContent = "LAST KNOWN";
      elements.releaseBadge.classList.add("stale");
      elements.latestChecked.textContent = "Could not refresh. Showing the last known release.";
      console.warn("Could not load the automatic One Piece manga feed:", error);
    } finally {
      seriesLoadInProgress = false;
      if (elements.refreshMangaButton) {
        elements.refreshMangaButton.disabled = false;
        elements.refreshMangaButton.textContent = "REFRESH FEED";
      }
      updateAlertButton();
    }
  }

  function openAdminPanel() {
    elements.adminPanel.hidden = false;

    if (ownerToken) {
      elements.lockedView.hidden = true;
      elements.editorView.hidden = false;
      elements.chapterInput.value = String(currentState.chapter);
      elements.statusInput.value = currentState.status;
      setMessage(elements.saveMessage, "Login remembered on this device.");
    } else {
      elements.lockedView.hidden = false;
      elements.editorView.hidden = true;
    }

    elements.adminPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function restoreRememberedAdminLogin() {
    const savedToken = readOwnerTokenCookie();
    if (!savedToken) return;

    elements.adminPanel.hidden = false;
    elements.lockedView.hidden = false;
    elements.editorView.hidden = true;
    setMessage(elements.unlockMessage, "Checking your saved login…");
    elements.adminPanel.scrollIntoView({ behavior: "smooth", block: "center" });

    try {
      const response = await fetch(`${API_ROOT}/user`, {
        headers: {
          "Accept": "application/vnd.github+json",
          "Authorization": `Bearer ${savedToken}`,
          "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store"
      });

      if (response.status === 401 || response.status === 403) {
        deleteOwnerTokenCookie();
        setMessage(elements.unlockMessage, "Your saved GitHub login expired. Enter your key again.", true);
        return;
      }
      if (!response.ok) {
        throw new Error(`Could not verify your saved login (${response.status}). Refresh to try again.`);
      }

      const user = await response.json();
      if (!user.login || user.login.toLowerCase() !== OWNER.toLowerCase()) {
        deleteOwnerTokenCookie();
        setMessage(elements.unlockMessage, `Only the ${OWNER} GitHub account can edit this page.`, true);
        return;
      }

      ownerToken = savedToken;
      openAdminPanel();
    } catch (error) {
      setMessage(elements.unlockMessage, error.message || "Could not verify your saved login. Refresh to try again.", true);
    }
  }

  function forgetOwnerLogin() {
    ownerToken = "";
    deleteOwnerTokenCookie();
    elements.githubToken.value = "";
    elements.lockedView.hidden = false;
    elements.editorView.hidden = true;
    setMessage(elements.unlockMessage, "Your saved login is no longer valid. Enter your GitHub key again.", true);
  }

  function lockEditor() {
    ownerToken = "";
    deleteOwnerTokenCookie();
    elements.githubToken.value = "";
    elements.lockedView.hidden = false;
    elements.editorView.hidden = true;
    setMessage(elements.unlockMessage, "Logged out. Your saved login was removed from this browser.");
    setMessage(elements.saveMessage, "");
  }

  async function unlockEditor() {
    const token = elements.githubToken.value.trim();
    if (!token) {
      setMessage(elements.unlockMessage, "Enter your GitHub key.", true);
      return;
    }

    elements.unlockButton.disabled = true;
    elements.unlockButton.textContent = "CHECKING…";
    setMessage(elements.unlockMessage, "Checking your key…");

    try {
      const response = await fetch(`${API_ROOT}/user`, {
        headers: {
          "Accept": "application/vnd.github+json",
          "Authorization": `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store"
      });
      if (!response.ok) {
        if (response.status === 401) throw new Error("GitHub did not accept this key. Check that it is correct and still works.");
        throw new Error(`Could not check the key (${response.status}).`);
      }
      const user = await response.json();
      if (!user.login || user.login.toLowerCase() !== OWNER.toLowerCase()) {
        throw new Error(`Only the ${OWNER} GitHub account can edit this page.`);
      }

      ownerToken = token;
      saveOwnerTokenCookie(token);
      elements.githubToken.value = "";
      elements.lockedView.hidden = true;
      elements.editorView.hidden = false;
      elements.chapterInput.value = String(currentState.chapter);
      elements.statusInput.value = currentState.status;
      setMessage(elements.unlockMessage, "");
      setMessage(elements.saveMessage, `Signed in as ${user.login}. This browser will remember you for 30 days.`);
    } catch (error) {
      setMessage(elements.unlockMessage, error.message || "Could not check this key.", true);
    } finally {
      elements.unlockButton.disabled = false;
      elements.unlockButton.textContent = "UNLOCK";
    }
  }

  function encodeBase64Utf8(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  async function saveProgress(event) {
    if (event) event.preventDefault();
    if (!ownerToken) {
      lockEditor();
      setMessage(elements.unlockMessage, "You are locked out. Enter your key again.", true);
      return;
    }

    const chapter = Number(elements.chapterInput.value);
    const status = elements.statusInput.value.trim();
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 9999) {
      setMessage(elements.saveMessage, "Enter a chapter number from 1 to 9999.", true);
      return;
    }
    if (!status || status.length > 120) {
      setMessage(elements.saveMessage, "Enter a status (up to 120 characters).", true);
      return;
    }

    elements.saveButton.disabled = true;
    elements.nextChapterButton.disabled = true;
    elements.saveButton.textContent = "SAVING…";
    setMessage(elements.saveMessage, "Saving to GitHub…");

    try {
      const headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${ownerToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json"
      };
      const fileUrl = `${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${STATE_PATH.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(BRANCH)}`;
      const existingResponse = await fetch(fileUrl, { headers, cache: "no-store" });
      if (!existingResponse.ok) {
        const problem = await existingResponse.json().catch(() => ({}));
        if (existingResponse.status === 401) {
          forgetOwnerLogin();
          return;
        }
        if (existingResponse.status === 403) {
          throw new Error("This GitHub key does not have permission to edit this repository. Give it Contents: Read and write access.");
        }
        throw new Error(problem.message || `Could not load the saved data (${existingResponse.status}).`);
      }
      const existingFile = await existingResponse.json();
      const updatedState = {
        chapter,
        status,
        updatedAt: new Date().toISOString()
      };
      const putUrl = `${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${STATE_PATH.split("/").map(encodeURIComponent).join("/")}`;
      const updateResponse = await fetch(putUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: `Update chapter to ${chapter}`,
          content: encodeBase64Utf8(`${JSON.stringify(updatedState, null, 2)}\n`),
          sha: existingFile.sha,
          branch: BRANCH
        })
      });
      if (!updateResponse.ok) {
        const problem = await updateResponse.json().catch(() => ({}));
        if (updateResponse.status === 401) {
          forgetOwnerLogin();
          return;
        }
        if (updateResponse.status === 403) {
          throw new Error("This GitHub key does not have permission to edit this repository. Give it Contents: Read and write access.");
        }
        if (updateResponse.status === 409 || updateResponse.status === 422) {
          throw new Error("GitHub detected a file conflict. Reload the page and try again.");
        }
        throw new Error(problem.message || `Could not save the update (${updateResponse.status}).`);
      }

      currentState = updatedState;
      render(currentState);
      setSync("SAVED TO GITHUB");
      setMessage(elements.saveMessage, "Saved! Your friends can see the update now.");
    } catch (error) {
      setMessage(elements.saveMessage, error.message || "Could not save the update.", true);
    } finally {
      elements.saveButton.disabled = false;
      elements.nextChapterButton.disabled = false;
      elements.saveButton.textContent = 'SAVE';
    }
  }

  function saveNextChapter() {
    if (!ownerToken) {
      setMessage(elements.unlockMessage, "Log in before updating your progress.", true);
      elements.adminPanel.hidden = false;
      elements.lockedView.hidden = false;
      elements.editorView.hidden = true;
      return;
    }

    const typedValue = elements.chapterInput.value.trim();
    const baseChapter = typedValue === "" ? Number(currentState.chapter) : Number(typedValue);

    if (!Number.isInteger(baseChapter) || baseChapter < 1 || baseChapter >= 9999) {
      setMessage(elements.saveMessage, "Enter a valid chapter from 1 to 9998 before moving to the next one.", true);
      return;
    }

    elements.chapterInput.value = String(baseChapter + 1);
    // Save directly instead of relying on the form's requestSubmit support.
    void saveProgress();
  }

  elements.openAdmin.addEventListener("click", openAdminPanel);
  elements.closeAdmin.addEventListener("click", () => { elements.adminPanel.hidden = true; });
  elements.unlockButton.addEventListener("click", unlockEditor);
  elements.githubToken.addEventListener("keydown", (event) => { if (event.key === "Enter") unlockEditor(); });
  elements.lockButton.addEventListener("click", lockEditor);
  elements.nextChapterButton.addEventListener("click", saveNextChapter);
  elements.progressForm.addEventListener("submit", saveProgress);
  elements.refreshMangaButton.addEventListener("click", () => loadSeriesData({ manual: true }));
  elements.notifyButton.addEventListener("click", enableReleaseAlerts);

  render(currentState);
  updateAlertButton();
  loadSeriesData();
  loadState().then(restoreRememberedAdminLogin);

  // GitHub refreshes the feed on a 15-minute schedule. While the page is open,
  // refresh the small JSON feed every 5 minutes so viewers see new updates quickly.
  window.setInterval(() => {
    if (document.visibilityState === "visible") loadSeriesData();
  }, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") loadSeriesData();
  });
})();
