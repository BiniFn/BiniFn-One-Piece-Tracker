(() => {
  "use strict";

  const CONFIG = window.TRACKER_CONFIG || {};
  const OWNER = String(CONFIG.owner || "BiniFn");
  const REPO = String(CONFIG.repo || "BiniFn-One-Piece-Tracker");
  const BRANCH = String(CONFIG.branch || "main");
  const API_ROOT = "https://api.github.com";
  const DATA_ROOT = ".";
  const LOCAL_PREVIEW = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  const MEMORY_FILE = "data/key-memories.json";
  const TOKEN_COOKIE_NAME = "bini_tracker_owner_token";
  const TOKEN_COOKIE_PATH = LOCAL_PREVIEW ? "/" : "/BiniFn-One-Piece-Tracker/";
  const TOKEN_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

  const elements = {
    list: document.getElementById("memoryList"),
    editorList: document.getElementById("memoryEditorList"),
    panel: document.getElementById("memoryAdminPanel"),
    locked: document.getElementById("memoryLockedView"),
    editor: document.getElementById("memoryEditorView"),
    open: document.getElementById("openMemoryAdmin"),
    close: document.getElementById("closeMemoryAdmin"),
    token: document.getElementById("memoryGithubToken"),
    unlock: document.getElementById("memoryUnlockButton"),
    unlockMessage: document.getElementById("memoryUnlockMessage"),
    lock: document.getElementById("memoryLockButton"),
    saveMessage: document.getElementById("memorySaveMessage"),
    addCatalogForm: document.getElementById("addCatalogArcForm"),
    catalogSelect: document.getElementById("catalogArcSelect"),
    addCustomForm: document.getElementById("addCustomArcForm"),
    customName: document.getElementById("customArcName"),
    customSaga: document.getElementById("customArcSaga"),
    customStart: document.getElementById("customArcStart"),
    customEnd: document.getElementById("customArcEnd"),
    progress: document.getElementById("memoryProgress")
  };

  let catalogArcs = [];
  let currentChapter = 1;
  let memoryData = { schemaVersion: 1, arcs: [] };
  let memoryLoaded = false;
  let baseline = null;
  let ownerToken = "";
  let ownerTools = null;
  let busy = false;

  function setMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
  }

  function readOwnerTokenCookie() {
    const prefix = `${TOKEN_COOKIE_NAME}=`;
    const entry = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
    if (!entry) return "";
    try { return decodeURIComponent(entry.slice(prefix.length)); } catch { return ""; }
  }

  function saveOwnerTokenCookie(token) {
    document.cookie = `${TOKEN_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${TOKEN_COOKIE_MAX_AGE}; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  function deleteOwnerTokenCookie() {
    document.cookie = `${TOKEN_COOKIE_NAME}=; Max-Age=0; Path=${TOKEN_COOKIE_PATH}; SameSite=Strict; Secure`;
  }

  function arcId(arc) {
    const slug = String(arc.name).toLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${slug || "arc"}-${arc.start}`;
  }

  function normalizeMemoryData(data) {
    const arcs = Array.isArray(data && data.arcs) ? data.arcs : [];
    return {
      schemaVersion: 1,
      arcs: arcs.filter((arc) => arc && typeof arc === "object" && typeof arc.id === "string")
        .map((arc) => ({
          id: arc.id,
          name: String(arc.name || "").trim(),
          saga: String(arc.saga || "").trim(),
          start: Number.isInteger(Number(arc.start)) && Number(arc.start) > 0 ? Number(arc.start) : 1,
          end: Number.isInteger(Number(arc.end)) && Number(arc.end) > 0 ? Number(arc.end) : null,
          memories: Array.isArray(arc.memories)
            ? arc.memories.map((item) => {
              if (item && typeof item === "object") {
                return {
                  chapter: Number.isInteger(Number(item.chapter)) && Number(item.chapter) > 0 ? Number(item.chapter) : Number(arc.start) || 1,
                  text: String(item.text || "").trim()
                };
              }
              return { chapter: Number(arc.start) || 1, text: String(item).trim() };
            }).filter((item) => item.text).slice(0, 12)
            : []
        }))
        .filter((arc) => arc.name && arc.saga)
    };
  }

  function renderPublicMemories() {
    if (!memoryLoaded) {
      elements.list.innerHTML = '<div class="arc-loading">LOADING MEMORIES…</div>';
      return;
    }
    const catalogOrder = new Map(catalogArcs.map((arc) => [arcId(arc), Number(arc.start)]));
    const visible = memoryData.arcs
      .map((arc) => ({ ...arc, memories: arc.memories.filter((point) => point.chapter <= currentChapter) }))
      .filter((arc) => {
        const end = arcEnd(arc);
        return end !== null && currentChapter >= end && arc.memories.length > 0;
      })
      .sort((a, b) => (catalogOrder.get(a.id) ?? a.start) - (catalogOrder.get(b.id) ?? b.start) || a.name.localeCompare(b.name));

    if (elements.progress) elements.progress.textContent = `READ THROUGH CHAPTER ${currentChapter.toLocaleString()}`;

    if (!visible.length) {
      const empty = document.createElement("div");
      empty.className = "arc-empty";
      empty.textContent = "No key memories yet.";
      elements.list.replaceChildren(empty);
      return;
    }

    const groups = new Map();
    for (const arc of visible) {
      if (!groups.has(arc.saga)) groups.set(arc.saga, []);
      groups.get(arc.saga).push(arc);
    }
    const fragment = document.createDocumentFragment();
    for (const [saga, entries] of groups) {
      const group = document.createElement("section");
      group.className = "memory-saga";
      const heading = document.createElement("h3");
      heading.className = "memory-saga-heading";
      heading.textContent = saga;
      const cards = document.createElement("div");
      cards.className = "memory-card-grid";
      for (const arc of entries) {
        const card = document.createElement("article");
        card.className = "memory-card";
        const title = document.createElement("h4");
        title.textContent = arc.name;
        const list = document.createElement("ul");
        for (const point of arc.memories) {
          const item = document.createElement("li");
          item.textContent = point.text;
          list.append(item);
        }
        card.append(title, list);
        cards.append(card);
      }
      group.append(heading, cards);
      fragment.append(group);
    }
    elements.list.replaceChildren(fragment);
  }

  function arcEnd(arc) {
    const catalogArc = catalogArcs.find((item) => arcId(item) === arc.id);
    const end = catalogArc ? catalogArc.end : arc.end;
    return Number.isInteger(Number(end)) && Number(end) > 0 ? Number(end) : null;
  }

  function populateCatalogSelect() {
    const existing = new Set(memoryData.arcs.map((arc) => arc.id));
    const available = catalogArcs.filter((arc) => !existing.has(arcId(arc)));
    elements.catalogSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = available.length ? "Choose an arc…" : "All catalogue arcs added";
    elements.catalogSelect.append(placeholder);
    for (const arc of available) {
      const option = document.createElement("option");
      option.value = arcId(arc);
      option.textContent = `${arc.name} · ${arc.saga}`;
      elements.catalogSelect.append(option);
    }
    elements.catalogSelect.disabled = busy || !available.length;
  }

  function renderEditor() {
    populateCatalogSelect();
    const fragment = document.createDocumentFragment();
    const completedArcs = memoryData.arcs.filter((arc) => {
      const end = arcEnd(arc);
      return end !== null && currentChapter >= end;
    });
    for (const arc of completedArcs) {
      const form = document.createElement("form");
      form.className = "memory-editor-card";
      form.dataset.arcId = arc.id;

      const top = document.createElement("div");
      top.className = "memory-editor-top";
      const nameWrap = document.createElement("div");
      nameWrap.className = "memory-editor-field";
      const nameLabel = document.createElement("label");
      nameLabel.className = "field-label";
      nameLabel.textContent = "ARC";
      const name = document.createElement("input");
      name.name = "name";
      name.maxLength = 80;
      name.value = arc.name;
      name.required = true;
      nameLabel.htmlFor = `memory-name-${arc.id}`;
      name.id = nameLabel.htmlFor;
      nameWrap.append(nameLabel, name);

      const sagaWrap = document.createElement("div");
      sagaWrap.className = "memory-editor-field";
      const sagaLabel = document.createElement("label");
      sagaLabel.className = "field-label";
      sagaLabel.textContent = "SAGA";
      const saga = document.createElement("input");
      saga.name = "saga";
      saga.maxLength = 80;
      saga.value = arc.saga;
      saga.required = true;
      sagaLabel.htmlFor = `memory-saga-${arc.id}`;
      saga.id = sagaLabel.htmlFor;
      sagaWrap.append(sagaLabel, saga);

      const startWrap = document.createElement("div");
      startWrap.className = "memory-editor-field";
      const startLabel = document.createElement("label");
      startLabel.className = "field-label";
      startLabel.textContent = "START CHAPTER";
      const startInput = document.createElement("input");
      startInput.type = "number";
      startInput.name = "start";
      startInput.min = "1";
      startInput.max = "9999";
      startInput.step = "1";
      startInput.value = String(arc.start);
      startInput.required = true;
      startInput.id = `memory-start-${arc.id}`;
      startLabel.htmlFor = startInput.id;
      startWrap.append(startLabel, startInput);

      const endWrap = document.createElement("div");
      endWrap.className = "memory-editor-field";
      const endLabel = document.createElement("label");
      endLabel.className = "field-label";
      endLabel.textContent = "COMPLETE AT CHAPTER";
      const endInput = document.createElement("input");
      endInput.type = "number";
      endInput.name = "end";
      endInput.min = String(arc.start);
      endInput.max = "9999";
      endInput.step = "1";
      const arcLastChapter = arcEnd(arc);
      endInput.value = arcLastChapter === null ? "" : String(arcLastChapter);
      endInput.id = `memory-end-${arc.id}`;
      endLabel.htmlFor = endInput.id;
      endWrap.append(endLabel, endInput);
      top.append(nameWrap, sagaWrap, startWrap, endWrap);

      const memoryLabel = document.createElement("label");
      memoryLabel.className = "field-label memory-points-label";
      memoryLabel.textContent = "KEY MEMORIES · ONE PER LINE";
      const textarea = document.createElement("textarea");
      textarea.name = "memories";
      textarea.rows = 3;
      textarea.maxLength = 2400;
      textarea.value = arc.memories.map((item) => `${item.chapter}: ${item.text}`).join("\n");
      memoryLabel.htmlFor = `memory-points-${arc.id}`;
      textarea.id = memoryLabel.htmlFor;

      const actions = document.createElement("div");
      actions.className = "memory-editor-actions";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "mini-action-button memory-remove-button";
      remove.textContent = "REMOVE ARC";
      remove.addEventListener("click", () => removeArc(arc.id));
      const save = document.createElement("button");
      save.type = "submit";
      save.className = "primary-button";
      save.textContent = "SAVE ARC";
      actions.append(remove, save);

      form.append(top, memoryLabel, textarea, actions);
      form.addEventListener("submit", (event) => saveArc(event, arc.id, form));
      fragment.append(form);
    }
    elements.editorList.replaceChildren(fragment);
    setEditorBusy(busy);
  }

  function setEditorBusy(value) {
    busy = value;
    elements.editor.querySelectorAll("button, input, textarea, select").forEach((control) => {
      control.disabled = busy;
    });
    if (!busy) populateCatalogSelect();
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
    if (!ownerToken) throw new Error("Owner access has expired. Sign in again.");
    return {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${ownerToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    };
  }

  function contentsUrl(path) {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    return `${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${encodedPath}?ref=${encodeURIComponent(BRANCH)}`;
  }

  async function readRepositoryJson(path) {
    const response = await fetch(contentsUrl(path), { headers: apiHeaders(), cache: "no-store" });
    if (response.status === 401) {
      forgetOwnerLogin("Your GitHub key expired. Enter it again.");
      throw new Error("Your GitHub key expired. Enter it again.");
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.message || `Could not load ${path} (${response.status}).`);
    }
    const file = await response.json();
    const value = JSON.parse(decodeBase64Utf8(file.content));
    return { value, sha: file.sha, baseline: JSON.stringify(value) };
  }

  async function saveRepositoryJson(path, value, expectedBaseline, message) {
    const current = await readRepositoryJson(path);
    if (expectedBaseline && current.baseline !== expectedBaseline) {
      throw new Error("This file changed on GitHub. Refresh the page before saving again.");
    }
    const response = await fetch(`${API_ROOT}/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "PUT",
      headers: apiHeaders(),
      body: JSON.stringify({
        message,
        content: encodeBase64Utf8(`${JSON.stringify(value, null, 2)}\n`),
        sha: current.sha,
        branch: BRANCH
      })
    });
    if (response.status === 401) {
      forgetOwnerLogin("Your GitHub key expired. Enter it again.");
      throw new Error("Your GitHub key expired. Enter it again.");
    }
    if (response.status === 403) throw new Error("This key needs Contents: Read and write access to this repository.");
    if (response.status === 409 || response.status === 422) throw new Error("GitHub could not save the file. Refresh the page and try again.");
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.message || `Could not save ${path} (${response.status}).`);
    }
    return JSON.stringify(value);
  }

  function makeOwnerTools() {
    if (LOCAL_PREVIEW) {
      return Object.freeze({
        readJson: async (path) => {
          const previewKey = `bini_tracker_preview_${path}`;
          let value = null;
          try { value = JSON.parse(localStorage.getItem(previewKey) || "null"); } catch { value = null; }
          if (!value) {
            const response = await fetch(`${DATA_ROOT}/${path}?v=${Date.now()}`, { cache: "no-store" });
            if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
            value = await response.json();
          }
          return { value, baseline: JSON.stringify(value) };
        },
        saveJson: async (path, value, expectedBaseline) => {
          if (!ownerToken) throw new Error("Owner access has expired. Sign in again.");
          const current = await ownerTools.readJson(path);
          if (expectedBaseline && current.baseline !== expectedBaseline) {
            throw new Error("This local file changed. Refresh the page before saving again.");
          }
          localStorage.setItem(`bini_tracker_preview_${path}`, JSON.stringify(value));
          return JSON.stringify(value);
        }
      });
    }
    return Object.freeze({
      readJson: async (path) => {
        const { value, baseline: currentBaseline } = await readRepositoryJson(path);
        return { value, baseline: currentBaseline };
      },
      saveJson: saveRepositoryJson
    });
  }

  function forgetOwnerLogin(message) {
    ownerToken = "";
    ownerTools = null;
    baseline = null;
    deleteOwnerTokenCookie();
    window.TRACKER_OWNER_TOOLS = null;
    window.dispatchEvent(new CustomEvent("tracker-owner-logged-out"));
    elements.locked.hidden = false;
    elements.editor.hidden = true;
    if (message) setMessage(elements.unlockMessage, message, true);
  }

  async function verifyAndUnlock(token) {
    elements.unlock.disabled = true;
    elements.unlock.textContent = "CHECKING…";
    setMessage(elements.unlockMessage, "Checking your key…");
    try {
      ownerToken = token;
      const response = await fetch(`${API_ROOT}/user`, {
        headers: {
          "Accept": "application/vnd.github+json",
          "Authorization": `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store"
      });
      if (!response.ok) {
        if (response.status === 401) throw new Error("GitHub did not accept this key. Check that it still works.");
        throw new Error(`Could not check the key (${response.status}).`);
      }
      const user = await response.json();
      if (!user.login || user.login.toLowerCase() !== OWNER.toLowerCase()) {
        throw new Error(`Only the ${OWNER} GitHub account can edit this page.`);
      }

      saveOwnerTokenCookie(token);
      ownerTools = makeOwnerTools();
      window.TRACKER_OWNER_TOOLS = ownerTools;
      const remote = await ownerTools.readJson(MEMORY_FILE);
      memoryData = normalizeMemoryData(remote.value);
      baseline = remote.baseline;
      memoryLoaded = true;
      renderPublicMemories();
      elements.locked.hidden = true;
      elements.editor.hidden = false;
      renderEditor();
      setMessage(elements.saveMessage, `Signed in as ${user.login}. Other visitors can only read.`);
      setMessage(elements.unlockMessage, "");
      window.dispatchEvent(new CustomEvent("tracker-owner-authenticated", { detail: { tools: ownerTools } }));
    } catch (error) {
      if (ownerToken) {
        ownerToken = "";
        ownerTools = null;
        window.TRACKER_OWNER_TOOLS = null;
        deleteOwnerTokenCookie();
      }
      setMessage(elements.unlockMessage, error.message || "Could not check this key.", true);
    } finally {
      elements.unlock.disabled = false;
      elements.unlock.textContent = "OPEN";
    }
  }

  async function saveMemoryData(next, message) {
    if (!ownerToken || !ownerTools) {
      forgetOwnerLogin("Sign in as the owner to edit this page.");
      return false;
    }
    setEditorBusy(true);
    setMessage(elements.saveMessage, "Saving to GitHub…");
    try {
      baseline = await ownerTools.saveJson(MEMORY_FILE, next, baseline, message);
      memoryData = normalizeMemoryData(next);
      renderPublicMemories();
      renderEditor();
      setMessage(elements.saveMessage, LOCAL_PREVIEW
        ? "Saved in this local preview."
        : "Saved to GitHub. Visitors can read the update now.");
      return true;
    } catch (error) {
      setMessage(elements.saveMessage, error.message || "Could not save these changes.", true);
      return false;
    } finally {
      setEditorBusy(false);
    }
  }

  async function saveArc(event, id, form) {
    event.preventDefault();
    if (busy) return;
    const name = form.elements.namedItem("name").value.trim();
    const saga = form.elements.namedItem("saga").value.trim();
    const start = Number(form.elements.namedItem("start").value);
    const rawEnd = form.elements.namedItem("end").value.trim();
    const end = rawEnd ? Number(rawEnd) : null;
    const memories = form.elements.namedItem("memories").value.split(/\r?\n/).map((line) => {
      const item = line.trim();
      if (!item) return null;
      const match = item.match(/^(\d{1,4})\s*:\s*(.+)$/);
      return match ? { chapter: Number(match[1]), text: match[2].trim() } : { chapter: start, text: item };
    }).filter(Boolean);
    if (!name || !saga || name.length > 80 || saga.length > 80 || !Number.isInteger(start) || start < 1 || start > 9999 ||
      (end !== null && (!Number.isInteger(end) || end < start || end > 9999))) {
      setMessage(elements.saveMessage, "Enter arc and saga names plus valid start and completion chapters.", true);
      return;
    }
    if (memories.length > 12 || memories.some((item) => item.text.length > 160 || item.chapter < start || item.chapter > (end ?? 9999))) {
      setMessage(elements.saveMessage, "Use up to 12 memories, dated from this arc's starting chapter, with 160 characters each.", true);
      return;
    }
    const next = structuredClone(memoryData);
    const index = next.arcs.findIndex((arc) => arc.id === id);
    if (index < 0) return;
    next.arcs[index] = { ...next.arcs[index], name, saga, start, end, memories };
    await saveMemoryData(next, `Update ${name} key memories`);
  }

  async function removeArc(id) {
    if (busy || !window.confirm("Remove this arc and its key memories?")) return;
    const arc = memoryData.arcs.find((entry) => entry.id === id);
    const next = structuredClone(memoryData);
    next.arcs = next.arcs.filter((entry) => entry.id !== id);
    await saveMemoryData(next, `Remove ${arc ? arc.name : "arc"} key memories`);
  }

  function uniqueId(base, existing) {
    let id = base;
    let suffix = 2;
    while (existing.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    return id;
  }

  elements.addCatalogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const arc = catalogArcs.find((entry) => arcId(entry) === elements.catalogSelect.value);
    if (!arc) return;
    const next = structuredClone(memoryData);
    next.arcs.push({ id: arcId(arc), name: arc.name, saga: arc.saga, start: Number(arc.start), end: arc.end === null ? null : Number(arc.end), memories: [] });
    if (await saveMemoryData(next, `Add ${arc.name} memory arc`)) elements.addCatalogForm.reset();
  });

  elements.addCustomForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = elements.customName.value.trim();
    const saga = elements.customSaga.value.trim();
    const start = Number(elements.customStart.value);
    const end = Number(elements.customEnd.value);
    if (!name || !saga || !Number.isInteger(start) || start < 1 || start > 9999 || !Number.isInteger(end) || end < start || end > 9999) return;
    const existing = new Set(memoryData.arcs.map((arc) => arc.id));
    const slug = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom-arc";
    const next = structuredClone(memoryData);
    next.arcs.push({ id: uniqueId(`custom-${slug}`, existing), name, saga, start, end, memories: [] });
    if (await saveMemoryData(next, `Add ${name} memory arc`)) elements.addCustomForm.reset();
  });

  elements.open.addEventListener("click", async () => {
    elements.panel.hidden = false;
    elements.panel.scrollIntoView({ behavior: "smooth", block: "center" });
    const savedToken = readOwnerTokenCookie();
    if (savedToken) {
      await verifyAndUnlock(savedToken);
    } else {
      elements.locked.hidden = false;
      elements.editor.hidden = true;
    }
  });
  elements.close.addEventListener("click", () => { elements.panel.hidden = true; });
  elements.unlock.addEventListener("click", () => void verifyAndUnlock(elements.token.value.trim()));
  elements.token.addEventListener("keydown", (event) => {
    if (event.key === "Enter") void verifyAndUnlock(elements.token.value.trim());
  });
  elements.lock.addEventListener("click", () => {
    ownerToken = "";
    ownerTools = null;
    baseline = null;
    deleteOwnerTokenCookie();
    window.TRACKER_OWNER_TOOLS = null;
    window.dispatchEvent(new CustomEvent("tracker-owner-logged-out"));
    elements.token.value = "";
    elements.locked.hidden = false;
    elements.editor.hidden = true;
    setMessage(elements.unlockMessage, "Logged out. Only the owner can edit.");
    setMessage(elements.saveMessage, "");
  });

  async function loadPublicMemories() {
    try {
      const previewKey = `bini_tracker_preview_${MEMORY_FILE}`;
      let data = null;
      if (LOCAL_PREVIEW) {
        try { data = JSON.parse(localStorage.getItem(previewKey) || "null"); } catch { data = null; }
      }
      if (!data) {
        const response = await fetch(`${DATA_ROOT}/${MEMORY_FILE}?v=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Memory file unavailable");
        data = await response.json();
      }
      memoryData = normalizeMemoryData(data);
    } catch {
      memoryData = { schemaVersion: 1, arcs: [] };
    }
    memoryLoaded = true;
    renderPublicMemories();
  }

  function useCatalog(detail) {
    if (!detail || !Array.isArray(detail.arcs)) return;
    catalogArcs = detail.arcs;
    currentChapter = Number(detail.currentChapter) || 1;
    renderPublicMemories();
    if (!elements.editor.hidden) renderEditor();
  }

  if (window.TRACKER_ARC_DATA) useCatalog(window.TRACKER_ARC_DATA);
  else window.addEventListener("tracker-arcs-ready", (event) => useCatalog(event.detail), { once: true });
  if (LOCAL_PREVIEW) {
    const footnote = document.querySelector(".memory-admin-panel .admin-footnote");
    if (footnote) footnote.textContent = "Local preview edits stay in this browser. The deployed page saves to the repository.";
  }
  void loadPublicMemories();
})();
