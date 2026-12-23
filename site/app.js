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

const FIELDS = [["problem", "Problem", "What did not work before?"], ["solution", "Solution", "What is the trick, in one sentence?"], ["useful", "Personal use", "Where could I use this?"]];
const noted = p => FIELDS.some(([k]) => p?.notes?.[k]);
// Unsaved text is kept as a draft, so it survives a reload or switching papers.
let drafts = store.get("drafts", {});
const fields = (id, p) => `<div class="notes">${FIELDS.map(([k, l, h]) => `<label>${l}<textarea data-id="${esc(id)}" data-k="${k}" placeholder="${h}">${esc((drafts[id] || p?.notes)?.[k])}</textarea></label>`).join("")}</div>
  <div class="act save"><button class="btn" data-save="${esc(id)}" ${drafts[id] ? "" : "disabled"}>Save notes</button><span class="meta" role="status">${drafts[id] ? "Not saved yet" : noted(p) ? "Saved under My notes" : ""}</span></div>`;
const now = () => new Date().toLocaleDateString("sv");
const entry = p => ({ kind: "paper", title: p.title, url: p.url, venue: p.venue, bullets: p.bullets, at: now(), later: false, notes: {} });
const newsEntry = n => ({ kind: "news", title: n.title, url: n.url, venue: n.source, bullets: [{ label: "", text: n.summary }], at: now(), later: false, notes: {} });
// An item stays while it is marked "later" or has notes. Entries from before this split get a sensible default.
for (const p of Object.values(saved)) { p.kind ??= "paper"; p.later ??= !noted(p) }
const tidy = id => { if (saved[id] && !saved[id].later && !noted(saved[id])) delete saved[id] };
const toggle = (id, make) => { saved[id] ??= make(); saved[id].later = !saved[id].later; if (saved[id].later) saved[id].at = now(); tidy(id); keep() };
const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z"/></svg>';

function drawNews() {
  $("headlines").innerHTML = edition.news.map((n, i) => `<li><div class="line"><span class="meta">${esc(n.source)}, ${day(n.date, { day: "numeric", month: "short" })}</span>
    <button class="star" data-news="${i}" aria-pressed="${!!saved[n.url]?.later}" aria-label="Read later: ${esc(n.title)}" title="Read later">${icon}</button></div>
    <h2><a href="${link(n.url)}" ${ext}>${esc(n.title)}</a></h2><p>${esc(n.summary)}</p></li>`).join("") || "<li><p>No new robotics headlines today.</p></li>";
}
$("headlines").onclick = e => {
  const b = e.target.closest("[data-news]"); if (!b) return;
  const n = edition.news[b.dataset.news]; toggle(n.url, () => newsEntry(n));
  b.setAttribute("aria-pressed", !!saved[n.url]?.later);
};

// Papers you add by link join the picks of that day.
let own = store.get("own", {});
const picks = () => [...edition.papers, ...(own[edition.date] || []).filter(o => !edition.papers.some(p => p.id === o.id))];

function drawPaper() {
  const all = picks(), p = all[pick], base = edition.papers.length;
  if (!p) { $("paper").innerHTML = '<h2 id="ph">Paper of the day</h2><p>No paper was found today. The next edition comes tomorrow.</p>'; return }
  const who = p.authors.length > 3 ? `${p.authors[0]} and ${p.authors.length - 1}${p.authors.length > 11 ? "+" : ""} others` : p.authors.join(", ");
  $("paper").innerHTML = `<div class="head"><h2 id="ph">${p.own ? "Added by you" : pick ? "Another pick" : "Paper of the day"}</h2>
    <button class="star" id="star" aria-pressed="${!!saved[p.id]?.later}">${icon}${saved[p.id]?.later ? "Saved for later" : "Read later"}</button></div>
    <h3>${esc(p.title)}</h3><div class="meta">${who ? esc(who) + ". " : ""}${esc(p.venue)}${p.date ? ", " + day(p.date, { month: "long", year: "numeric" }) : ""}</div>
    ${p.why ? `<p class="why">${esc(p.why)}</p>` : ""}
    <ul class="points">${p.bullets.map(b => `<li>${b.label ? `<b>${esc(b.label)}</b>` : ""}${esc(b.text)}</li>`).join("")}</ul>
    <div class="act"><a class="btn go" href="${link(p.url)}" ${ext}>Read the paper</a>
    ${all.length > 1 ? `<button class="btn" id="next">${pick < all.length - 1 ? "Show me another" : "Back to the first"}</button>` : ""}
    <span class="meta">Pick ${p.own ? "+" + (pick + 1 - base) : pick + 1} of ${base}${all.length > base ? "+" + (all.length - base) : ""}</span>
    ${p.own ? `<button class="text" id="drop">Remove from picks</button>` : ""}</div>
    <h4>Your notes</h4>${fields(p.id, saved[p.id])}`;
  $("star").onclick = () => { toggle(p.id, () => entry(p)); drawPaper(); $("star").focus() };
  if ($("drop")) $("drop").onclick = () => {
    own[edition.date] = own[edition.date].filter(o => o.id !== p.id); store.set("own", own);
    if (saved[p.id]?.later) toggle(p.id);
    pick = 0; store.set("pick", { date: edition.date, id: 0 }); drawPaper();
  };
  if ($("next")) $("next").onclick = () => { pick = (pick + 1) % all.length; store.set("pick", { date: edition.date, id: pick }); drawPaper(); $("next").focus({ preventScroll: true }) };
}

function drawArchive() {
  const q = $("find").value.trim().toLowerCase(), hit = (...t) => !q || t.join(" ").toLowerCase().includes(q);
  const list = Object.entries(saved).filter(([, p]) => hit(p.title, p.venue, ...Object.values(p.notes || {}), ...(p.bullets || []).map(b => b.text))).sort((a, b) => b[1].at.localeCompare(a[1].at));
  const later = list.filter(([, p]) => p.later), notes = list.filter(([, p]) => noted(p));
  const head = (p, verb) => `<span class="meta">${p.kind === "news" ? "News" : "Paper"}, ${esc(p.venue)}, ${verb} ${day(p.at, { day: "numeric", month: "short", year: "numeric" })}</span>
    <h3><a href="${link(p.url)}" ${ext}>${esc(p.title)}</a></h3>`;
  const summary = p => `<details><summary class="meta">Summary</summary><ul>${(p.bullets || []).map(b => `<li>${b.label ? `<b>${esc(b.label)}:</b> ` : ""}${esc(b.text)}</li>`).join("")}</ul></details>`;
  $("later").innerHTML = later.map(([id, p]) => `<li>${head(p, "saved")}${summary(p)}
    ${p.kind === "paper" && !noted(p) ? `<details ${drafts[id] ? "open" : ""}><summary class="meta">Add notes</summary>${fields(id, p)}</details>` : ""}
    <button class="text" data-del="${esc(id)}" data-from="later">Remove from Read later</button></li>`).join("") || `<li>${q ? "Nothing here matches." : "Nothing saved yet. Tap the bookmark on an article or paper to keep it here."}</li>`;
  $("notes").innerHTML = notes.map(([id, p]) => `<li>${head(p, "notes from")}${summary(p)}${fields(id, p)}
    <button class="text" data-del="${esc(id)}" data-from="notes">Delete notes</button></li>`).join("") || `<li>${q ? "No notes match." : "No notes yet. When you save notes on a paper, it appears here."}</li>`;
  const days = index.map(d => ({ ...d, news: d.news.filter(n => hit(n.title, n.source)), papers: d.papers.filter(p => hit(p.title, p.venue)) })).filter(d => d.news.length || d.papers.length);
  $("days").innerHTML = days.map(d => `<li><h3><a href="#${esc(d.date)}">${day(d.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</a></h3>
    ${d.papers.map(p => `<div>Paper: <a href="${link(p.url)}" ${ext}>${esc(p.title)}</a></div>`).join("")}
    ${q ? `<ul>${d.news.map(n => `<li><a href="${link(n.url)}" ${ext}>${esc(n.title)}</a> <span class="meta">${esc(n.source)}</span></li>`).join("")}</ul>` : `<span class="meta">${d.news.length} headlines</span>`}</li>`).join("") || "<li>No edition matches.</li>";
}

$("sources").ontoggle = async () => {
  if (!$("sources").open || $("srcs").childElementCount) return;
  const edit = `<p><a class="btn" href="https://github.com/seweder/robotics-daily/edit/main/sources.txt" ${ext}>Edit sources</a></p>
    <p class="meta">Opens the list on GitHub. Only the owner can save changes. The site updates about two minutes later.</p>`;
  try {
    const s = await load("sources");
    const row = x => `<li><span>${x.url ? `<a href="${link(x.url)}" ${ext}>${esc(x.name)}</a>` : esc(x.name)}</span>
      <span class="meta${x.ok ? "" : " bad"}">${x.ok ? (x.url ? `${x.recent} recent article${x.recent === 1 ? "" : "s"}` : `${x.recent} papers`) : "Not working: " + esc(x.why)}</span></li>`;
    $("srcs").innerHTML = `<div class="cols"><div><h3>News</h3><ul>${s.news.map(row).join("")}</ul></div><div><h3>Conferences and journals</h3><ul>${s.papers.map(row).join("")}</ul></div></div>${edit}<p class="meta">Last checked on ${day(s.checked)}.</p>`;
  } catch { $("srcs").innerHTML = edit }
};
$("find").oninput = drawArchive;
$("archive").oninput = $("paper").oninput = e => {
  const { id, k } = e.target.dataset; if (!id) return;
  drafts[id] = { ...saved[id]?.notes, ...drafts[id], [k]: e.target.value }; store.set("drafts", drafts);
  const bar = e.target.closest(".notes").nextElementSibling;
  bar.firstChild.disabled = false; bar.lastChild.textContent = "Not saved yet";
};
document.addEventListener("click", e => {
  const id = e.target.dataset?.save; if (!id || !drafts[id]) return;
  saved[id] ??= entry(picks()[pick]);
  const p = saved[id], first = !noted(p);
  p.notes = drafts[id]; delete drafts[id]; store.set("drafts", drafts);
  if (noted(p) && first) { p.later = false; p.at = now() } // read, so it moves from Read later to My notes
  tidy(id); keep();
  if (e.target.closest("#archive")) return drawArchive();
  $("star").setAttribute("aria-pressed", !!saved[id]?.later); $("star").lastChild.data = saved[id]?.later ? "Saved for later" : "Read later";
  e.target.disabled = true; e.target.nextElementSibling.textContent = saved[id] && noted(saved[id]) ? "Saved under My notes" : "";
});
$("archive").onclick = e => {
  const b = e.target, id = b.dataset.del; if (!id) return;
  if (b.dataset.from === "later") saved[id].later = false;
  else {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Really delete these notes?"; return }
    saved[id].notes = {}; delete drafts[id]; store.set("drafts", drafts);
  }
  tidy(id); keep(); drawArchive();
};
$("export").onclick = () => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(saved, null, 1)], { type: "application/json" }));
  a.download = "robotics-daily-archive.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("import").onclick = () => $("file").click();
$("file").onchange = async e => {
  try {
    const got = JSON.parse(await e.target.files[0].text());
    for (const [id, p] of Object.entries(got)) if (typeof p?.title === "string" && /^\d{4}-\d\d-\d\d$/.test(p.at) && !saved[id])
      saved[id] = { kind: p.kind === "news" ? "news" : "paper", later: p.later ?? !noted(p), title: p.title, url: String(p.url), venue: String(p.venue), bullets: Array.isArray(p.bullets) ? p.bullets : [], at: p.at, notes: Object.fromEntries(FIELDS.map(([k]) => [k, String(p.notes?.[k] || "")])) };
    keep(); drawArchive();
  } catch { $("import").textContent = "That file is not a valid backup" }
  e.target.value = "";
};

const load = async f => { const r = await fetch(`data/${f}.json`, { cache: "no-cache" }); if (!r.ok) throw Error(r.status); return r.json() };
async function route() {
  const h = location.hash.slice(1), arch = h === "archive";
  const past = /^\d{4}-\d\d-\d\d$/.test(h), tab = arch || past ? "archive" : h === "papers" ? "papers" : "news";
  $("archive").hidden = !arch; $("today").hidden = arch;
  $("tools").hidden = tab !== "papers"; $("newsbox").hidden = tab === "papers"; $("paperbox").hidden = tab === "news"; // a past edition shows both
  document.querySelectorAll("nav a").forEach(a => a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  try {
    if (!index.length) index = await load("index");
    if (arch) { drawArchive(); scrollTo(0, 0); return }
    const d = index.some(x => x.date === h) ? h : index[0].date;
    if (edition?.date !== d) { edition = await load(d); const c = store.get("pick", {}); pick = c.date === d && picks()[c.id] ? c.id : 0 }
    $("date").textContent = day(d);
    const old = (Date.now() - new Date(index[0].date + "T12:00")) / 864e5 > 1.6;
    $("notice").textContent = d !== index[0].date ? "You are reading a past edition." : old ? "This is the latest edition. Today's has not arrived yet." : "";
    drawNews(); drawPaper(); globalThis.drawResults?.(); scrollTo(0, 0);
    $("foot").textContent = edition.ai ? "Summaries are written by AI from the article feeds and paper abstracts. Check the source before you cite." : "Summaries are excerpts from the article feeds and paper abstracts.";
  } catch {
    if (arch) return drawArchive();
    $("date").textContent = "No edition yet"; $("notice").textContent = "The first one appears after the daily job has run. If this stays, check the Actions tab of the repository.";
  }
}
addEventListener("hashchange", route); route();
