(() => {
  const RAW_ROOT = "https://raw.githubusercontent.com/BiniFn/BiniFn-One-Piece-Tracker/main";
  const list = document.getElementById("arcList");
  const search = document.getElementById("arcSearch");
  const count = document.getElementById("arcCount");
  let arcs = [];
  let currentChapter = 442;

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
  search.addEventListener("input",render);
  async function init(){
    try{
      const [series,state]=await Promise.all([
        fetch(`${RAW_ROOT}/data/series.json?v=${Date.now()}`,{cache:"no-store"}),
        fetch(`${RAW_ROOT}/data/state.json?v=${Date.now()}`,{cache:"no-store"})
      ]);
      if(!series.ok)throw new Error("Feed unavailable");
      const data=await series.json();arcs=data.arcs||[];
      if(state.ok){const p=await state.json();currentChapter=Number(p.chapter)||currentChapter;}
      if(!arcs.length)throw new Error("No arcs");
      render();
    }catch(error){list.innerHTML='<div class="arc-empty">Could not load arc catalogue. Please try again later.</div>';count.textContent="CATALOGUE UNAVAILABLE";}
  }
  init();
})();