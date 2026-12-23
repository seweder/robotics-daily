// The read-only Sources list at the bottom of each page: what is used and whether it works. The list itself is sources.txt.
const GROUPS = {
  news: { title: "News sources", unit: ["recent article", "recent articles"], none: "nothing new right now" },
  jobs: { title: "Companies", unit: ["position", "positions"], none: "no open positions right now" },
  theses: { title: "Labs", unit: ["open project", "open projects"], none: "no open projects right now" },
  papers: { title: "Conferences and journals", unit: ["paper among the most cited", "papers among the most cited"], none: "nothing new right now" }
};
const PAGES = { news: ["news"], jobs: ["jobs", "theses"], papers: ["papers"] };
let kind = "news", status = null;

async function drawSources(tab) {
  if (PAGES[tab]) kind = tab;
  try { status ??= await load("sources") } catch { status = {} }
  const groups = PAGES[kind], rows = groups.flatMap(g => status[g] || []), bad = rows.filter(s => !s.ok).length;
  const state = (s, k) => s.ok ? `Works, ${s.recent ? `${s.recent} ${k.unit[s.recent === 1 ? 0 : 1]}` : k.none}` : `Not working${s.since ? ` since ${day(s.since, { day: "numeric", month: "short" })}` : ""}: ${esc(s.why)}`;
  const list = g => `<ul class="srclist">${[...(status[g] || [])].sort((a, b) => a.ok - b.ok).map(s => `<li><span>${s.url ? `<a href="${link(s.url)}" ${ext}>${esc(s.name)}</a>` : esc(s.name)}</span>
    <span class="meta${s.ok ? "" : " bad"}">${state(s, GROUPS[g])}</span></li>`).join("")}</ul>`;
  $("srchead").innerHTML = `${groups.length > 1 ? "Sources" : GROUPS[kind].title} <span class="meta${bad ? " bad" : ""}">${bad ? `${bad} not working` : `${rows.length} active`}</span>`;
  $("srcs").innerHTML = groups.map(g => (groups.length > 1 ? `<h3>${GROUPS[g].title} <span class="meta">${(status[g] || []).length}</span></h3>` : "") + list(g)).join("")
    + (status.checked ? `<p class="meta">Last checked on ${day(status.checked)}.</p>` : "");
}
