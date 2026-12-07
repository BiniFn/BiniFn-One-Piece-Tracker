(() => {
  const list = document.getElementById("arcList");
  const search = document.getElementById("arcSearch");
  const count = document.getElementById("arcCount");
  let arcs = [];
  let currentChapter = 1;

  function formatRange(start,end) { return end == null ? `Ch. ${start}–Latest` : `Ch. ${start}–${end}`; }
  function formatVolumes(start,end) {
    if (!Number.isFinite(start)) return "Volumes unavailable";
    if (end == null) return `Vol. ${start}–Latest`;
    return start === end ? `Vol. ${start}` : `Vol. ${start}–${end}`;
  }
  function render() {
    const query=search.value.trim().toLowerCase();
    const filtered=arcs.filter(a=>(a.name+" "+a.saga).toLowerCase().includes(query));
    count.textContent=`${filtered.length} ARCS · ${arcs.length} TOTAL`;
    if(!filtered.length){list.innerHTML='<div class="arc-empty">No arcs match your search.</div>';return;}
    const groups=new Map();
    for(const arc of filtered){if(!groups.has(arc.saga))groups.set(arc.saga,[]);groups.get(arc.saga).push(arc);}
    list.innerHTML="";
    for(const [saga,entries] of groups){
      const section=document.createElement("section");section.className="saga-section";
      const header=document.createElement("div");header.className="saga-heading";
      const h=document.createElement("h2");h.textContent=saga;
      const label=document.createElement("span");label.textContent=`${entries.length} ${entries.length===1?"ARC":"ARCS"}`;
      header.append(h,label);section.append(header);
      for(const arc of entries){
        const row=document.createElement("div");row.className="arc-entry";
        const left=document.createElement("div");
        const name=document.createElement("div");name.className="arc-name";name.textContent=arc.name;
        const isCurrent=currentChapter>=arc.start&&(arc.end==null||currentChapter<=arc.end);
        if(isCurrent){row.classList.add("current");const pill=document.createElement("span");pill.className="current-pill";pill.textContent="YOUR ARC";name.append(pill);}
        const sub=document.createElement("div");sub.className="arc-sub";sub.textContent=arc.saga;
        left.append(name,sub);
        const right=document.createElement("div");right.className="arc-entry-right";
        const chap=document.createElement("div");chap.className="chapter-range";chap.textContent=formatRange(arc.start,arc.end);
        const vol=document.createElement("div");vol.className="volume-range";vol.textContent=formatVolumes(arc.volumeStart,arc.volumeEnd);
        right.append(chap,vol);row.append(left,right);section.append(row);
      }
      list.append(section);
    }
  }
  search.addEventListener("input", render);
  function initialize(detail) {
    arcs = detail.arcs;
    currentChapter = detail.currentChapter;
    render();
  }
  if (window.TRACKER_ARC_DATA) initialize(window.TRACKER_ARC_DATA);
  else window.addEventListener("tracker-arcs-ready", (event) => initialize(event.detail), { once: true });
  window.addEventListener("tracker-arcs-error", () => {
    list.innerHTML = '<div class="arc-empty">Could not load arc catalogue. Please try again later.</div>';
    count.textContent = "CATALOGUE UNAVAILABLE";
  }, { once: true });
})();
