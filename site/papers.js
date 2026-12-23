// Keyword search and "add by link" on the Papers page. Uses free public databases, no AI and no key.
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const getJSON = async u => {
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(Error(r.status), { status: r.status });
  return r.json();
};

// The same three-sentence excerpt that scripts/build.py makes when no AI summary exists.
function excerpt(text) {
  const s = clean(text).replace(/^abstract\s*/i, "").split(/(?<=[.!?])\s+(?=[A-Z])/).filter(x => x.length > 20);
  if (!s.length) return [];
  const idea = s.find(x => /\bwe (present|propose|introduce|develop|show)|this (paper|work)/i.test(x));
  const result = s.findLast(x => /\d/.test(x) && x !== idea) ?? s.at(-1);
  return s.filter(x => [s[0], idea, result].includes(x)).map(x => ({ label: "", text: x.length > 300 ? x.slice(0, 300).replace(/\s\S*$/, "") + "…" : x }));
}
const VENUES = [["Intelligent Robots and Systems", "IROS"], ["Conference on Robotics and Automation", "ICRA"], ["Science and Systems", "RSS"], ["Conference on Robot Learning", "CoRL"],
  ["Transactions on Robotics", "T-RO"], ["Robotics and Automation Letters", "RA-L"], ["Journal of Robotics Research", "IJRR"], ["arXiv", "arXiv"]];
const venue = v => VENUES.find(([k]) => (v || "").toLowerCase().includes(k.toLowerCase()))?.[1] ?? (clean(v).split("/")[0] || "Paper");
const arxivId = u => /arxiv(?:\.org\/(?:abs|pdf|html)\/|\.)(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})/i.exec(u || "")?.[1];

function fromOpenAlex(w) {
  const words = [];
  for (const [t, at] of Object.entries(w.abstract_inverted_index || {})) for (const i of at) words[i] = t;
  const doi = (w.doi || "").replace("https://doi.org/", "");
  const ax = arxivId(doi) || (w.locations || []).map(l => arxivId(l.landing_page_url)).find(Boolean);
  return { id: ax || doi || w.id, title: clean(w.display_name), url: ax ? `https://arxiv.org/abs/${ax}` : w.doi || w.id, venue: venue(w.primary_location?.source?.display_name || (ax ? "arXiv" : "")),
    authors: (w.authorships || []).map(a => a.author?.display_name).filter(Boolean), date: w.publication_date, cites: w.cited_by_count || 0, bullets: excerpt(words.join(" ")) };
}

// ---------- search ----------
let results = [], page = 1, run = 0, asked = null;
const SELECT = "id,doi,display_name,publication_date,cited_by_count,primary_location,locations,authorships,abstract_inverted_index";

function drawResults() {
  $("results").innerHTML = results.map((p, i) => `<li><div class="line"><span class="meta">${esc(p.venue)}, ${p.date ? day(p.date, { month: "long", year: "numeric" }) : "no date"}, ${p.cites} citation${p.cites === 1 ? "" : "s"}</span>
    <button class="star" data-found="${i}" aria-pressed="${!!saved[p.id]?.later}" aria-label="Read later: ${esc(p.title)}" title="Read later">${icon}</button></div>
    <h3><a href="${link(p.url)}" ${ext}>${esc(p.title)}</a></h3>
    <span class="meta">${esc(p.authors.length > 3 ? p.authors[0] + " and others" : p.authors.join(", "))}</span>
    ${p.bullets.length ? `<details><summary class="meta">Summary</summary><ul>${p.bullets.map(b => `<li>${esc(b.text)}</li>`).join("")}</ul></details>` : ""}</li>`).join("");
}

async function search(more) {
  const me = ++run;
  if (!more) { asked = { q: $("q").value, sort: $("sort").value }; page = 1; results = []; drawResults() }
  $("found").hidden = false; $("more").hidden = true; $("count").textContent = "Searching…";
  // Plain words and "exact phrases" only, so the text cannot change the query's structure.
  const words = (asked.q.toLowerCase().match(/"[\p{L}\p{N}\s-]+"|[\p{L}\p{N}-]+/gu) || []).filter(w => !["and", "or", "not"].includes(w)).join(" ");
  if (!words) { $("count").textContent = "Type at least one word."; return }
  const filter = [`title_and_abstract.search:(${words}) AND (robot OR robots OR robotic OR robotics OR humanoid)`, "has_abstract:true", "language:en", `to_publication_date:${now()}`].join(",");
  try {
    const j = await getJSON(`https://api.openalex.org/works?${new URLSearchParams({ filter, select: SELECT, "per-page": 10, page, ...(asked.sort && { sort: asked.sort }) })}`);
    if (me !== run) return;
    const seen = new Set(results.map(p => p.id));
    results.push(...j.results.map(fromOpenAlex).filter(p => p.title && !seen.has(p.id) && seen.add(p.id)));
    const n = j.meta.count;
    $("count").textContent = n ? `${n.toLocaleString("en")} robotics paper${n === 1 ? "" : "s"} for "${asked.q.trim()}", from OpenAlex` : `No robotics paper found for "${asked.q.trim()}". Try fewer or more general words.`;
    $("more").hidden = page * 10 >= Math.min(n, 10000); drawResults();
  } catch (e) {
    if (me !== run) return;
    if (more) page--;
    $("more").hidden = !more;
    $("count").textContent = e.status === 429 ? "The free daily search limit is used up. It resets tomorrow." : "The paper database did not answer. Try again in a moment.";
  }
}
$("search").onsubmit = e => { e.preventDefault(); search() };
$("sort").onchange = () => { if ($("q").value.trim() && asked) search() };
$("more").onclick = () => { page++; search(true) };
$("clear").onclick = () => { run++; results = []; asked = null; $("q").value = ""; $("found").hidden = true; $("q").focus() };
$("results").onclick = e => {
  const b = e.target.closest("[data-found]"); if (!b) return;
  const p = results[b.dataset.found]; toggle(p.id, () => entry(p)); b.setAttribute("aria-pressed", !!saved[p.id]?.later);
};

// ---------- add by link ----------
async function lookup(url) {
  const ax = arxivId(url) || /(?:huggingface\.co\/papers|alphaxiv\.org\/\w+)\/(\d{4}\.\d{4,5})/.exec(url)?.[1] || /^(?:https:\/\/)?(?:arxiv:)?(\d{4}\.\d{4,5})(?:v\d+)?$/i.exec(url)?.[1];
  if (ax) {
    const a = (await getJSON(`https://api.datacite.org/dois/10.48550/arXiv.${ax}`)).data.attributes;
    return { id: ax, title: clean(a.titles[0].title), url: `https://arxiv.org/abs/${ax}`, venue: "arXiv", authors: (a.creators || []).map(c => [c.givenName, c.familyName].filter(Boolean).join(" ") || c.name),
      date: a.dates?.find(d => d.dateType === "Submitted")?.date.slice(0, 10), bullets: excerpt(a.descriptions?.find(d => d.descriptionType === "Abstract")?.description) };
  }
  let doi = /10\.\d{4,9}\/[^\s?#&]+/.exec(url)?.[0] ?? (/nature\.com\/articles\/([\w-]+)/.exec(url) ? "10.1038/" + RegExp.$1 : null);
  if (!doi) return null;
  doi = doi.replace(/(v\d+)?(\.full.*|\.abstract)?(\/(full|pdf|abstract|epdf))?\/?$/, "").replace(/\.pdf$/, "");
  try { return fromOpenAlex(await getJSON(`https://api.openalex.org/works/doi:${encodeURI(doi)}`)) }
  catch {
    const m = (await getJSON(`https://api.crossref.org/works/${encodeURIComponent(doi)}`)).message;
    return { id: doi, title: clean(m.title?.[0]), url: `https://doi.org/${doi}`, venue: venue(m["container-title"]?.[0]), bullets: excerpt(m.abstract),
      authors: (m.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")), date: m.issued?.["date-parts"]?.[0]?.[0] ? m.issued["date-parts"][0].concat(1, 1).slice(0, 3).map(n => String(n).padStart(2, "0")).join("-") : null };
  }
}
$("url").oninput = () => { $("manual").hidden = true; $("title").value = ""; $("added").textContent = "" };
$("add").onsubmit = async e => {
  e.preventDefault();
  const btn = e.submitter ?? $("add").querySelector("button"), typed = $("title").value.trim();
  if (!edition) return;
  let url = $("url").value.trim().replace(/^http:/i, "https:"), p = null;
  if (!/^https:\/\//i.test(url)) url = "https://" + url;
  try { url = decodeURI(new URL(url).href) } catch { $("added").textContent = "That does not look like a link."; return }
  btn.disabled = true; $("added").textContent = "Looking it up…";
  if (!$("manual").hidden && typed) p = { id: url, title: typed, url: encodeURI(url), venue: new URL(url).hostname.replace(/^www\./, ""), authors: [], date: null, bullets: [] };
  else p = await lookup(url).catch(() => null);
  btn.disabled = false;
  if (!p?.title) { $("manual").hidden = false; $("added").textContent = "No details found for this link. Type the title and press Add again."; $("title").focus(); return }
  let at = picks().findIndex(x => x.id === p.id);
  if (at < 0) {
    own[edition.date] = [...(own[edition.date] || []), { ...p, own: true }]; store.set("own", own);
    at = picks().length - 1;
    // Also under Read later, so it is still there tomorrow. Saving notes moves it to My notes.
    if (!saved[p.id]?.later && !noted(saved[p.id])) toggle(p.id, () => entry(p));
    $("added").textContent = `Added to today's picks: ${p.title}`;
  } else $("added").textContent = `Already in today's picks: ${p.title}`;
  pick = at; store.set("pick", { date: edition.date, id: at }); drawPaper(); drawResults();
  $("paperbox").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $("add").reset(); $("manual").hidden = true;
};
