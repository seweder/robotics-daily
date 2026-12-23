// The read-only Sources list at the bottom of each page: what is used and whether it works. The list itself is sources.txt.
const KINDS = {
  news: { title: "News sources", unit: ["recent article", "recent articles"], none: "nothing new right now" },
  jobs: { title: "Companies and labs", unit: ["position", "positions"], none: "no open positions right now" },
  papers: { title: "Conferences and journals", unit: ["paper among the most cited", "papers among the most cited"], none: "nothing new right now" }
};
let kind = "news", status = null;

async function drawSources(tab) {
  if (KINDS[tab]) kind = tab;
  try { status ??= await load("sources") } catch { status = {} }
  const k = KINDS[kind], rows = [...(status[kind] || []), ...(kind === "jobs" ? (status.theses || []).map(s => ({ ...s, lab: true })) : [])], bad = rows.filter(s => !s.ok).length;
  const state = s => s.ok ? `Works, ${s.recent ? `${s.recent} ${(s.lab ? ["open project", "open projects"] : k.unit)[s.recent === 1 ? 0 : 1]}` : s.lab ? "no open projects right now" : k.none}` : `Not working${s.since ? ` since ${day(s.since, { day: "numeric", month: "short" })}` : ""}: ${esc(s.why)}`;
  $("srchead").innerHTML = `${k.title} <span class="meta${bad ? " bad" : ""}">${bad ? `${bad} not working` : `${rows.length} active`}</span>`;
  $("srcs").innerHTML = `<ul class="srclist">${[...rows].sort((a, b) => a.ok - b.ok).map(s => `<li><span>${s.url ? `<a href="${link(s.url)}" ${ext}>${esc(s.name)}</a>` : esc(s.name)}</span>
    <span class="meta${s.ok ? "" : " bad"}">${state(s)}</span></li>`).join("")}</ul>${status.checked ? `<p class="meta">Last checked on ${day(status.checked)}.</p>` : ""}`;
}
