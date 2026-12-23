const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const link = u => /^https:\/\//.test(u) ? esc(u) : "#";
const day = (d, o = { weekday: "long", day: "numeric", month: "long" }) => new Date(d + "T12:00").toLocaleDateString("en-GB", o);
const ext = 'target="_blank" rel="noopener"';

// Saved papers, notes and today's choice live in this browser only.
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
};
let saved = store.get("saved", {}), edition = null, index = [], pick = 0;
const keep = () => { if (!store.set("saved", saved)) $("foot").textContent = "This browser blocks storage, so saved papers will be lost when you close the page." };

const FIELDS = [["problem", "Problem", "What did not work before?"], ["solution", "Solution", "What is the trick, in one sentence?"], ["useful", "Useful for", "Where could I use this?"]];
const noted = p => FIELDS.some(([k]) => p?.notes?.[k]);
// Unsaved text is kept as a draft, so it survives a reload or switching papers.
let drafts = store.get("drafts", {});
const fields = (id, p) => `<div class="notes">${FIELDS.map(([k, l, h]) => `<label>${l}<textarea data-id="${esc(id)}" data-k="${k}" placeholder="${h}">${esc((drafts[id] || p?.notes)?.[k])}</textarea></label>`).join("")}</div>
  <div class="act save"><button class="btn" data-save="${esc(id)}" ${drafts[id] ? "" : "disabled"}>Save notes</button><span class="meta" role="status">${drafts[id] ? "Not saved yet" : noted(p) ? "Saved in your archive" : ""}</span></div>`;
const entry = p => ({ title: p.title, url: p.url, venue: p.venue, bullets: p.bullets, at: new Date().toLocaleDateString("sv"), notes: {} });

function drawNews() {
  $("headlines").innerHTML = edition.news.map(n => `<li><span class="meta">${esc(n.source)}, ${day(n.date, { day: "numeric", month: "short" })}</span>
    <h2><a href="${link(n.url)}" ${ext}>${esc(n.title)}</a></h2><p>${esc(n.summary)}</p></li>`).join("") || "<li><p>No new robotics headlines today.</p></li>";
}

function drawPaper() {
  const all = edition.papers, p = all[pick];
  if (!p) { $("paper").innerHTML = '<h2 id="ph">Paper of the day</h2><p>No paper was found today. The next edition comes tomorrow.</p>'; return }
  const who = p.authors.length > 3 ? `${p.authors[0]} and ${p.authors.length - 1}${p.authors.length > 11 ? "+" : ""} others` : p.authors.join(", ");
  $("paper").innerHTML = `<div class="head"><h2 id="ph">Paper of the day</h2>
    <button class="star" id="star" aria-pressed="${!!saved[p.id]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z"/></svg>${saved[p.id] ? "Saved" : "Save"}</button></div>
    <h3>${esc(p.title)}</h3><div class="meta">${esc(who)}. ${esc(p.venue)}, ${day(p.date, { month: "long", year: "numeric" })}</div>
    <p class="why">${esc(p.why)}</p>
    <ul class="points">${p.bullets.map(b => `<li>${b.label ? `<b>${esc(b.label)}</b>` : ""}${esc(b.text)}</li>`).join("")}</ul>
    <div class="act"><a class="btn go" href="${link(p.url)}" ${ext}>Read the paper</a>
    ${all.length > 1 ? `<button class="btn" id="next">${pick < all.length - 1 ? "Show me another" : "Back to the first"}</button>` : ""}
    <span class="meta">${pick + 1} of ${all.length} picks today</span></div>
    <h4>Your notes</h4>${fields(p.id, saved[p.id])}`;
  $("star").onclick = () => {
    if (saved[p.id]) { if (noted(saved[p.id])) { location.hash = "archive"; return } delete saved[p.id] }
    else saved[p.id] = entry(p);
    keep(); drawPaper(); $("star").focus();
  };
  if ($("next")) $("next").onclick = () => { pick = (pick + 1) % all.length; store.set("pick", { date: edition.date, id: pick }); drawPaper(); $("next").focus({ preventScroll: true }) };
}

function drawArchive() {
  const q = $("find").value.trim().toLowerCase(), hit = (...t) => !q || t.join(" ").toLowerCase().includes(q);
  const mine = Object.entries(saved).filter(([, p]) => hit(p.title, p.venue, ...Object.values(p.notes || {}), ...(p.bullets || []).map(b => b.text))).sort((a, b) => b[1].at.localeCompare(a[1].at));
  $("saved").innerHTML = mine.map(([id, p]) => `<li><span class="meta">${esc(p.venue)}, saved ${day(p.at, { day: "numeric", month: "short", year: "numeric" })}</span>
    <h3><a href="${link(p.url)}" ${ext}>${esc(p.title)}</a></h3>
    <details><summary class="meta">Summary</summary><ul>${(p.bullets || []).map(b => `<li>${b.label ? `<b>${esc(b.label)}:</b> ` : ""}${esc(b.text)}</li>`).join("")}</ul></details>
    ${fields(id, p)}
    <button class="text" data-del="${esc(id)}">Remove</button></li>`).join("") || `<li>${q ? "No saved paper matches." : "Nothing saved yet. Use Save on a paper to keep it here with your notes."}</li>`;
  const days = index.map(d => ({ ...d, news: d.news.filter(n => hit(n.title, n.source)), papers: d.papers.filter(p => hit(p.title, p.venue)) })).filter(d => d.news.length || d.papers.length);
  $("days").innerHTML = days.map(d => `<li><h3><a href="#${esc(d.date)}">${day(d.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</a></h3>
    ${d.papers.map(p => `<div>Paper: <a href="${link(p.url)}" ${ext}>${esc(p.title)}</a></div>`).join("")}
    ${q ? `<ul>${d.news.map(n => `<li><a href="${link(n.url)}" ${ext}>${esc(n.title)}</a> <span class="meta">${esc(n.source)}</span></li>`).join("")}</ul>` : `<span class="meta">${d.news.length} headlines</span>`}</li>`).join("") || "<li>No edition matches.</li>";
}

$("find").oninput = drawArchive;
$("saved").oninput = $("paper").oninput = e => {
  const { id, k } = e.target.dataset; if (!id) return;
  drafts[id] = { ...saved[id]?.notes, ...drafts[id], [k]: e.target.value }; store.set("drafts", drafts);
  const bar = e.target.closest(".notes").nextElementSibling;
  bar.firstChild.disabled = false; bar.lastChild.textContent = "Not saved yet";
};
document.addEventListener("click", e => {
  const id = e.target.dataset?.save; if (!id || !drafts[id]) return;
  if (!saved[id]) { saved[id] = entry(edition.papers[pick]); $("star").setAttribute("aria-pressed", true); $("star").lastChild.data = "Saved" }
  saved[id].notes = drafts[id]; delete drafts[id]; store.set("drafts", drafts); keep();
  e.target.disabled = true; e.target.nextElementSibling.textContent = "Saved in your archive";
});
$("saved").onclick = e => {
  const b = e.target, id = b.dataset.del; if (!id) return;
  if (noted(saved[id]) && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Remove with your notes?"; return }
  delete saved[id]; delete drafts[id]; store.set("drafts", drafts); keep(); drawArchive();
};
$("export").onclick = () => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(saved, null, 1)], { type: "application/json" }));
  a.download = "robotics-daily-saved.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("import").onclick = () => $("file").click();
$("file").onchange = async e => {
  try {
    const got = JSON.parse(await e.target.files[0].text());
    for (const [id, p] of Object.entries(got)) if (typeof p?.title === "string" && /^\d{4}-\d\d-\d\d$/.test(p.at) && !saved[id])
      saved[id] = { title: p.title, url: String(p.url), venue: String(p.venue), bullets: Array.isArray(p.bullets) ? p.bullets : [], at: p.at, notes: Object.fromEntries(FIELDS.map(([k]) => [k, String(p.notes?.[k] || "")])) };
    keep(); drawArchive();
  } catch { $("import").textContent = "That file is not a valid backup" }
  e.target.value = "";
};

const load = async f => { const r = await fetch(`data/${f}.json`, { cache: "no-cache" }); if (!r.ok) throw Error(r.status); return r.json() };
async function route() {
  const h = location.hash.slice(1), arch = h === "archive";
  const past = /^\d{4}-\d\d-\d\d$/.test(h), tab = arch || past ? "archive" : h === "papers" ? "papers" : "news";
  $("archive").hidden = !arch; $("today").hidden = arch;
  $("newsbox").hidden = tab === "papers"; $("paperbox").hidden = tab === "news"; // a past edition shows both
  document.querySelectorAll("nav a").forEach(a => a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  try {
    if (!index.length) index = await load("index");
    if (arch) { drawArchive(); scrollTo(0, 0); return }
    const d = index.some(x => x.date === h) ? h : index[0].date;
    if (edition?.date !== d) { edition = await load(d); const c = store.get("pick", {}); pick = c.date === d && edition.papers[c.id] ? c.id : 0 }
    $("date").textContent = day(d);
    const old = (Date.now() - new Date(index[0].date + "T12:00")) / 864e5 > 1.6;
    $("notice").textContent = d !== index[0].date ? "You are reading a past edition." : old ? "This is the latest edition. Today's has not arrived yet." : "";
    drawNews(); drawPaper(); scrollTo(0, 0);
    $("foot").textContent = edition.ai ? "Summaries are written by AI from the article feeds and paper abstracts. Check the source before you cite." : "Summaries are excerpts from the article feeds and paper abstracts.";
  } catch {
    if (arch) return drawArchive();
    $("date").textContent = "No edition yet"; $("notice").textContent = "The first one appears after the daily job has run. If this stays, check the Actions tab of the repository.";
  }
}
addEventListener("hashchange", route); route();
