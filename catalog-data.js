(() => {
  "use strict";
  const DATA_ROOT = ".";

  async function loadCatalog() {
    try {
      const [seriesResponse, stateResponse] = await Promise.all([
        fetch(`${DATA_ROOT}/data/series.json?v=${Date.now()}`, { cache: "no-store" }),
        fetch(`${DATA_ROOT}/data/state.json?v=${Date.now()}`, { cache: "no-store" })
      ]);
      if (!seriesResponse.ok) throw new Error("Arc catalogue unavailable");
      const series = await seriesResponse.json();
      const state = stateResponse.ok ? await stateResponse.json() : {};
      const arcs = Array.isArray(series.arcs) ? series.arcs : [];
      if (!arcs.length) throw new Error("Arc catalogue is empty");
      if (!arcs.some((arc) => arc.name.toLowerCase() === "loguetown")) {
        const arlongIndex = arcs.findIndex((arc) => arc.name.toLowerCase() === "arlong park");
        arcs.splice(arlongIndex + 1, 0, {
          saga: "East Blue",
          name: "Loguetown",
          start: 96,
          end: 100,
          volumeStart: 11,
          volumeEnd: 12
        });
      }
      window.TRACKER_ARC_DATA = {
        arcs,
        currentChapter: Number(state.chapter) || 1
      };
      window.dispatchEvent(new CustomEvent("tracker-arcs-ready", { detail: window.TRACKER_ARC_DATA }));
    } catch {
      window.dispatchEvent(new CustomEvent("tracker-arcs-error"));
    }
  }

  void loadCatalog();
})();
