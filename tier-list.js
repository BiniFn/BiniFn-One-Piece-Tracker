(() => {
  "use strict";

  const CONFIG = window.TRACKER_CONFIG || {};
  const OWNER = String(CONFIG.owner || "BiniFn");
  const REPO = String(CONFIG.repo || "BiniFn-One-Piece-Tracker");
  const BRANCH = String(CONFIG.branch || "main");
  const API_ROOT = "https://api.github.com";
  const DATA_ROOT = ".";
  const TIER_FILE = "data/tier-list.json";
  const PREVIEW_KEY = `bini_tracker_preview_${TIER_FILE}`;
  const TOKEN_COOKIE_NAME = "bini_tracker_owner_token";
  const LOCAL_PREVIEW = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  const TOKEN_COOKIE_PATH = LOCAL_PREVIEW ? "/" : "/BiniFn-One-Piece-Tracker/";
  const TIERS = ["S++", "S+", "S", "A", "B", "C", "D"];
  const LANES = [...TIERS, "UNRANKED"];
  const board = document.getElementById("tierBoard");
  const status = document.getElementById("tierStatus");
  const openAdmin = document.getElementById("openTierAdmin");
  const adminPanel = document.getElementById("tierAdminPanel");
  const closeAdmin = document.getElementById("closeTierAdmin");
  const lockedView = document.getElementById("tierLockedView");
  const editorView = document.getElementById("tierEditorView");
  const tokenInput = document.getElementById("tierGithubToken");
  const unlockButton = document.getElementById("tierUnlockButton");
  const unlockMessage = document.getElementById("tierUnlockMessage");
  const lockButton = document.getElementById("tierLockButton");
  const adminFootnote = document.getElementById("tierAdminFootnote");
  let arcs = [];
  let placements = null;
  let drag = null;
  let ownerTools = null;
  let baseline = null;
  let canEdit = false;
  let saving = false;
  let dataReady = false;
  let resolveDataReady;
  const dataReadyPromise = new Promise((resolve) => { resolveDataReady = resolve; });
  let ownerToken = "";

  function arcId(arc) {
    const slug = String(arc.name).toLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${slug || "arc"}-${arc.start}`;
  }

  function readPlacements(availableIds) {
    const saved = placementsSource;
    const next = Object.fromEntries(LANES.map((lane) => [lane, []]));
    const seen = new Set();
    if (saved && typeof saved === "object") {
      const savedTiers = saved.tiers && typeof saved.tiers === "object" ? saved.tiers : saved;
      for (const lane of LANES) {
        if (!Array.isArray(savedTiers[lane])) continue;
        for (const id of savedTiers[lane]) {
          if (availableIds.has(id) && !seen.has(id)) {
            next[lane].push(id);
            seen.add(id);
          }
        }
      }
    }
    for (const id of availableIds) {
      if (!seen.has(id)) next.UNRANKED.push(id);
    }
    return next;
  }

  let placementsSource = null;

  function readOwnerTokenCookie() {
    const prefix = `${TOKEN_COOKIE_NAME}=`;
    const entry = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
    if (!entry) return "";
    try { return decodeURIComponent(entry.slice(prefix.length)); } catch { return ""; }
  }

  function saveOwnerTokenCookie(token) {
    document.cookie = `${TOKEN_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${30 * 24 * 60 * 60}; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  function deleteOwnerTokenCookie() {
    document.cookie = `${TOKEN_COOKIE_NAME}=; Max-Age=0; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  function decodeBase64Utf8(value) {
    const binary = atob(String(value || "").replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function encodeBase64Utf8(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  function apiHeaders() {
    return {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${ownerToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    };
  }

  async function readJson(path) {
    if (!ownerToken) throw new Error("Owner access expired. Sign in again.");
    if (LOCAL_PREVIEW) {
      let value = null;
      try { value = JSON.parse(localStorage.getItem(`bini_tracker_preview_${path}`) || "null"); } catch { value = null; }
      if (!value) {
        const response = await fetch(`${DATA_ROOT}/${path}?v=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
        value = await response.json();
      }
      return { value, baseline: JSON.stringify(value) };
    }
    const url = `${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(BRANCH)}`;
    const response = await fetch(url, { headers: apiHeaders(), cache: "no-store" });
    if (response.status === 401) throw new Error("Your GitHub key expired. Sign in again.");
    if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
    const file = await response.json();
    const value = JSON.parse(decodeBase64Utf8(file.content));
    return { value, sha: file.sha, baseline: JSON.stringify(value) };
  }

  async function saveJson(path, value, expectedBaseline) {
    const current = await readJson(path);
    if (expectedBaseline && current.baseline !== expectedBaseline) throw new Error("This file changed. Refresh the page before saving again.");
    if (LOCAL_PREVIEW) {
      localStorage.setItem(`bini_tracker_preview_${path}`, JSON.stringify(value));
      return JSON.stringify(value);
    }
    const url = `${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
    const response = await fetch(url, {
      method: "PUT",
      headers: apiHeaders(),
      body: JSON.stringify({
        message: "Update One Piece arc tier list",
        content: encodeBase64Utf8(`${JSON.stringify(value, null, 2)}\n`),
        sha: current.sha,
        branch: BRANCH
      })
    });
    if (response.status === 401) throw new Error("Your GitHub key expired. Sign in again.");
    if (response.status === 403) throw new Error("This key needs Contents: Read and write access to this repository.");
    if (!response.ok) throw new Error(`Could not save ${path} (${response.status}).`);
    return JSON.stringify(value);
  }

  function setUnlockMessage(message, isError = false) {
    unlockMessage.textContent = message;
    unlockMessage.classList.toggle("error", isError);
  }

  async function unlockOwner(token) {
    if (!token) {
      setUnlockMessage("Enter your GitHub key.", true);
      return;
    }
    unlockButton.disabled = true;
    unlockButton.textContent = "CHECKING…";
    setUnlockMessage("Checking your key…");
    ownerToken = token;
    try {
      const response = await fetch(`${API_ROOT}/user`, {
        headers: { "Accept": "application/vnd.github+json", "Authorization": `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error(response.status === 401 ? "GitHub did not accept this key." : `Could not check the key (${response.status}).`);
      const user = await response.json();
      if (!user.login || user.login.toLowerCase() !== OWNER.toLowerCase()) throw new Error(`Only the ${OWNER} GitHub account can edit this page.`);
      saveOwnerTokenCookie(token);
      ownerTools = { readJson, saveJson };
      await enableOwnerEditing(ownerTools);
      if (!canEdit) throw new Error(status.textContent || "Could not load the tier list.");
      tokenInput.value = "";
      lockedView.hidden = true;
      editorView.hidden = false;
      adminFootnote.textContent = LOCAL_PREVIEW
        ? "Local preview changes stay in this browser."
        : "Owner changes are saved to this repository.";
      setUnlockMessage("");
    } catch (error) {
      ownerToken = "";
      ownerTools = null;
      deleteOwnerTokenCookie();
      setUnlockMessage(error.message || "Could not check this key.", true);
    } finally {
      unlockButton.disabled = false;
      unlockButton.textContent = "OPEN";
    }
  }

  function logOut() {
    ownerToken = "";
    ownerTools = null;
    baseline = null;
    canEdit = false;
    deleteOwnerTokenCookie();
    editorView.hidden = true;
    lockedView.hidden = false;
    tokenInput.value = "";
    render();
    status.textContent = "Read only. Only the owner can change rankings.";
  }

  function makeCard(arc, tier) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tier-item";
    button.dataset.arcId = arc.id;
    button.textContent = arc.name;
    button.disabled = !canEdit || saving;
    button.title = canEdit ? "Drag to move. Arrow keys also work." : "Only the owner can change rankings.";
    button.setAttribute("aria-label", `${arc.name}, ${tier === "UNRANKED" ? "unranked" : `${tier} tier`}.${canEdit ? " Use left and right arrows to reorder, up and down to change tiers." : " Read only."}`);
    return button;
  }

  function render() {
    if (!placements) return;
    const fragment = document.createDocumentFragment();
    const arcById = new Map(arcs.map((arc) => [arc.id, arc]));
    for (const tier of LANES) {
      const row = document.createElement("div");
      row.className = `tier-row${tier === "UNRANKED" ? " tier-row-unranked" : ""}`;
      row.dataset.tier = tier;

      const label = document.createElement("div");
      label.className = "tier-label";
      label.dataset.tier = tier;
      label.textContent = tier;

      const items = document.createElement("div");
      items.className = "tier-items";
      items.dataset.tierLane = tier;
      for (const id of placements[tier]) {
        const arc = arcById.get(id);
        if (arc) items.append(makeCard(arc, tier));
      }
      row.append(label, items);
      fragment.append(row);
    }
    board.replaceChildren(fragment);
  }

  function announce(arc, tier) {
    status.textContent = `${arc.name} moved to ${tier === "UNRANKED" ? "unranked" : `${tier} tier`}.`;
  }

  async function moveArc(id, fromTier, toTier, targetIndex) {
    if (!canEdit || saving) return;
    const source = placements[fromTier];
    const sourceIndex = source.indexOf(id);
    if (sourceIndex < 0) return;
    const previous = Object.fromEntries(LANES.map((lane) => [lane, [...placements[lane]]]));
    source.splice(sourceIndex, 1);
    const destination = placements[toTier];
    const boundedIndex = Math.max(0, Math.min(targetIndex, destination.length));
    destination.splice(boundedIndex, 0, id);
    saving = true;
    render();
    const arc = arcs.find((entry) => entry.id === id);
    if (arc) announce(arc, toTier);
    try {
      if (!ownerTools) throw new Error("Owner access is required to save rankings.");
      baseline = await ownerTools.saveJson(TIER_FILE, { schemaVersion: 1, tiers: placements }, baseline, "Update One Piece arc tier list");
      status.textContent = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
        ? "Saved in this local preview."
        : "Tier list saved for all visitors.";
    } catch (error) {
      placements = previous;
      status.textContent = error.message || "Could not save the tier list.";
    } finally {
      saving = false;
      render();
      focusCard(id);
    }
  }

  function focusCard(id) {
    const card = [...board.querySelectorAll(".tier-item")].find((item) => item.dataset.arcId === id);
    if (card) card.focus();
  }

  board.addEventListener("keydown", (event) => {
    const card = event.target.closest(".tier-item");
    if (!canEdit || !card || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const id = card.dataset.arcId;
    const lane = card.closest("[data-tier-lane]").dataset.tierLane;
    const laneIndex = LANES.indexOf(lane);
    const itemIndex = placements[lane].indexOf(id);
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const nextIndex = itemIndex + (event.key === "ArrowLeft" ? -1 : 1);
      if (nextIndex < 0 || nextIndex >= placements[lane].length) return;
      moveArc(id, lane, lane, nextIndex);
      return;
    }
    const nextLaneIndex = laneIndex + (event.key === "ArrowUp" ? -1 : 1);
    if (nextLaneIndex < 0 || nextLaneIndex >= LANES.length) return;
    moveArc(id, lane, LANES[nextLaneIndex], placements[LANES[nextLaneIndex]].length);
  });

  function clearDropTargets() {
    board.querySelectorAll(".tier-items.drop-target").forEach((lane) => lane.classList.remove("drop-target"));
  }

  function finishDrag(event, shouldDrop) {
    if (!drag) return;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerCancel);
    drag.card.classList.remove("is-dragging");
    if (drag.ghost) drag.ghost.remove();
    clearDropTargets();

    if (shouldDrop) {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const laneElement = hit && hit.closest("[data-tier-lane]");
      if (laneElement && board.contains(laneElement)) {
        const targetLane = laneElement.dataset.tierLane;
        const targetCard = hit.closest(".tier-item");
        const targetId = targetCard && targetCard.dataset.arcId;
        const destination = placements[targetLane].filter((id) => id !== drag.id);
        let targetIndex = destination.length;
        if (targetId === drag.id) {
          drag = null;
          return;
        }
        if (targetId) {
          targetIndex = destination.indexOf(targetId);
          const rect = targetCard.getBoundingClientRect();
          const after = event.clientX > rect.left + rect.width / 2;
          if (after) targetIndex += 1;
        }
        moveArc(drag.id, drag.lane, targetLane, targetIndex);
      }
    }
    drag = null;
  }

  function onPointerMove(event) {
    if (!drag) return;
    event.preventDefault();
    if (drag.ghost) {
      drag.ghost.style.left = `${event.clientX - drag.offsetX}px`;
      drag.ghost.style.top = `${event.clientY - drag.offsetY}px`;
    }
    clearDropTargets();
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const lane = hit && hit.closest("[data-tier-lane]");
    if (lane && board.contains(lane)) lane.classList.add("drop-target");
  }

  function onPointerUp(event) { finishDrag(event, true); }
  function onPointerCancel(event) { finishDrag(event, false); }

  board.addEventListener("pointerdown", (event) => {
    const card = event.target.closest(".tier-item");
    if (!canEdit || saving || !card || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const rect = card.getBoundingClientRect();
    const ghost = card.cloneNode(true);
    ghost.classList.add("tier-drag-ghost");
    ghost.style.width = `${rect.width}px`;
    ghost.style.left = `${event.clientX - Math.min(event.clientX - rect.left, rect.width)}px`;
    ghost.style.top = `${event.clientY - Math.min(event.clientY - rect.top, rect.height)}px`;
    document.body.append(ghost);
    drag = {
      id: card.dataset.arcId,
      lane: card.closest("[data-tier-lane]").dataset.tierLane,
      card,
      ghost,
      offsetX: Math.min(event.clientX - rect.left, rect.width),
      offsetY: Math.min(event.clientY - rect.top, rect.height)
    };
    card.classList.add("is-dragging");
    document.addEventListener("pointermove", onPointerMove, { passive: false });
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerCancel);
  });

  async function loadPublicBoard() {
    placementsSource = null;
    if (LOCAL_PREVIEW) {
      try {
        const preview = localStorage.getItem(PREVIEW_KEY);
        if (preview) placementsSource = JSON.parse(preview);
      } catch {
        placementsSource = null;
      }
    }
    if (!placementsSource) {
      try {
        const response = await fetch(`${DATA_ROOT}/${TIER_FILE}?v=${Date.now()}`, { cache: "no-store" });
        if (response.ok) placementsSource = await response.json();
      } catch {
        placementsSource = null;
      }
    }
    placements = readPlacements(new Set(arcs.map((arc) => arc.id)));
    dataReady = true;
    resolveDataReady(true);
    render();
    status.textContent = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
      ? "Local preview. Only the owner can change rankings."
      : "Read only. Only the owner can change rankings.";
  }

  async function enableOwnerEditing(tools) {
    ownerTools = tools || null;
    canEdit = false;
    if (!ownerTools) return false;
    if (!dataReady && !(await dataReadyPromise)) return false;
    try {
      const remote = await ownerTools.readJson(TIER_FILE);
      placementsSource = remote.value;
      baseline = remote.baseline;
      placements = readPlacements(new Set(arcs.map((arc) => arc.id)));
      canEdit = true;
      status.textContent = "Owner mode. Drag or use arrow keys to rank arcs.";
      render();
      return true;
    } catch (error) {
      status.textContent = error.message || "Could not load the saved tier list.";
      return false;
    }
  }

  function initialize(detail) {
    if (!detail || !Array.isArray(detail.arcs) || !detail.arcs.length) {
      board.innerHTML = '<div class="arc-empty">Could not load arcs for the tier list.</div>';
      resolveDataReady(false);
      return;
    }
    arcs = detail.arcs.map((arc) => ({ ...arc, id: arcId(arc) }));
    void loadPublicBoard();
  }

  openAdmin.addEventListener("click", () => {
    adminPanel.hidden = false;
    adminPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    const savedToken = readOwnerTokenCookie();
    if (savedToken) void unlockOwner(savedToken);
    else {
      lockedView.hidden = false;
      editorView.hidden = true;
    }
  });
  closeAdmin.addEventListener("click", () => { adminPanel.hidden = true; });
  unlockButton.addEventListener("click", () => void unlockOwner(tokenInput.value.trim()));
  tokenInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") void unlockOwner(tokenInput.value.trim());
  });
  lockButton.addEventListener("click", logOut);
  window.addEventListener("tracker-arcs-error", () => resolveDataReady(false), { once: true });

  if (window.TRACKER_ARC_DATA) initialize(window.TRACKER_ARC_DATA);
  else window.addEventListener("tracker-arcs-ready", (event) => initialize(event.detail), { once: true });
})();
