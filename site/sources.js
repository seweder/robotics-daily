// The Sources section at the bottom of each page. Changes go through a GitHub issue that only the owner can trigger;
// a GitHub job then checks the source and answers there. This page reads that answer and shows it.
const REPO = "seweder/robotics-daily";
const KINDS = {
  news: { title: "News sources", field: "Website address", hint: "https://example.com/blog", unit: ["recent article", "recent articles"],
    yes: ["Most tech news sites and company blogs", "Substack newsletters and YouTube channels", "Any other website with an RSS feed. You can enter the normal address, the feed is found for you."],
    no: ["LinkedIn, X, Instagram and Facebook, because posts need a login", "Websites that block automatic reading, such as The Robot Report", "Websites without an RSS feed"] },
  jobs: { title: "Companies", field: "Careers page", hint: "https://jobs.lever.co/anybotics", unit: ["position", "positions"],
    yes: ["Companies that hire through Lever, Greenhouse, Ashby, Workable, Recruitee, Personio or SmartRecruiters", "You can enter the company's normal careers page, the job list is found for you if possible.", "If that fails, open one of its job ads and enter that address"],
    no: ["LinkedIn, Indeed and Glassdoor", "Companies with their own hiring system or Workday, such as most large corporations", "University job boards"] },
  papers: { title: "Conferences and journals", field: "Full name", hint: "IEEE-RAS International Conference on Humanoid Robots", unit: ["paper among the most cited", "papers among the most cited"],
    yes: ["Any conference or journal that Semantic Scholar knows", "Use the full official name, without the year", "arXiv and Hugging Face Papers are always included"],
    no: ["Web addresses", "Abbreviations alone, such as ICRA", "Single papers. Use \"Add a paper by link\" at the top instead."] }
};
let kind = "news", status = null, tried = [], wait = 0;

async function drawSources(tab) {
  if (KINDS[tab] && tab !== kind) { kind = tab; $("srcs").innerHTML = ""; wait++ }
  try { if (!status) [status, tried] = await Promise.all([load("sources"), load("tried").catch(() => [])]) } catch { status = { news: [], papers: [] } }
  const bad = (status[kind] || []).filter(s => !s.ok).length;
  $("srchead").innerHTML = `${KINDS[kind].title} <span class="meta${bad ? " bad" : ""}">${bad ? `${bad} not working` : `${(status[kind] || []).length} active`}</span>`;
  if ($("sources").open) drawList();
}

function drawList() {
  const k = KINDS[kind], rows = status[kind] || [], failed = tried.filter(t => t.page === kind);
  const name = s => s.url ? `<a href="${link(s.url)}" ${ext}>${esc(s.name)}</a>` : esc(s.name);
  const state = s => s.ok ? s.recent ? `Works, ${s.recent} ${k.unit[s.recent === 1 ? 0 : 1]}` : kind === "jobs" ? "Works, no open positions right now" : "Works, nothing new right now" : `Not working${s.since ? ` since ${day(s.since, { day: "numeric", month: "short" })}` : ""}: ${esc(s.why)}`;
  const list = [...rows].sort((a, b) => a.ok - b.ok);
  $("srcs").innerHTML = `<ul class="srclist">${list.map(s => `<li><span>${name(s)}</span><span class="meta${s.ok ? "" : " bad"}">${state(s)}</span>
      <button class="text" data-drop="${esc(s.name)}" aria-label="Remove ${esc(s.name)}">Remove</button></li>`).join("")}</ul>
    ${failed.length ? `<h3>Could not be added</h3><ul class="srclist">${failed.map(t => `<li><span>${name(t)}</span><span class="meta bad">${esc(t.why[0].toUpperCase() + t.why.slice(1))}</span></li>`).join("")}</ul>` : ""}
    <h3>Add a source</h3>
    <div class="cols"><div><p class="ok">Works</p><ul>${k.yes.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><p class="bad">Does not work</p><ul>${k.no.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
    <form id="addsrc"><label for="srcurl">${k.field}<input id="srcurl" required maxlength="300" autocapitalize="off" placeholder="${esc(k.hint)}"></label>
      <label for="srcname">Short name<input id="srcname" required maxlength="60" placeholder="${{ news: "Example Blog", jobs: "ANYbotics", papers: "Humanoids" }[kind]}"></label>
      <button class="btn">Check and add</button></form>
    <p id="srcmsg" role="status"></p>
    <p class="meta">GitHub opens with everything filled in. Press Create there and come back: the result appears here after about a minute. Only the owner of this site can change sources.
      <a href="https://github.com/${REPO}/edit/main/sources.txt" ${ext}>Edit the whole list as text</a></p>`;
  $("addsrc").onsubmit = e => { e.preventDefault(); ask("add", $("srcname").value.trim(), $("srcurl").value.trim()) };
}

function refuse(address) {
  if (kind === "papers") return /^(https?:|www\.)/i.test(address) ? "Enter the full name of the conference or journal, not a web address." : "";
  let host; try { host = new URL(/^https?:/i.test(address) ? address : "https://" + address).hostname.replace(/^www\./, "") } catch { host = "" }
  if (!host.includes(".") || /\s/.test(address)) return "That is not a web address. It should look like https://example.com/blog.";
  const m = /(?:^|\.)(linkedin|instagram|facebook|threads|tiktok|twitter|x)\.(com|net)$/.exec(host);
  return m ? `This cannot work: the site only shows its content to people who are logged in. Try the company's own ${kind === "jobs" ? "careers" : "blog or news"} page.` : "";
}

function ask(action, name, address = "") {
  const say = (t, bad) => { $("srcmsg").textContent = t; $("srcmsg").className = bad ? "bad" : "" };
  const no = action === "add" && refuse(address);
  if (no) return say(no, true);
  const title = `Source: ${action} ${name}`, since = Date.now() - 5000;
  const a = document.createElement("a");
  a.href = `https://github.com/${REPO}/issues/new?${new URLSearchParams({ title, body: `Action: ${action}\nPage: ${kind}\nName: ${name}\nAddress: ${address}` })}`;
  a.target = "_blank"; a.rel = "noopener"; a.click();
  say(`Waiting for you to press Create on GitHub…`);
  watch(title, since, ++wait, say);
}

async function watch(title, since, me, say) {
  const api = async p => { const r = await fetch(`https://api.github.com/repos/${REPO}/issues${p}`, { cache: "no-store" }); if (!r.ok) throw Error(r.status); return r.json() };
  for (let n = 0, issue; n < 30; n++) {
    await new Promise(r => setTimeout(r, n < 12 ? 10000 : 20000));
    if (me !== wait) return;
    try {
      issue ??= (await api("?state=all&per_page=10&sort=created")).find(i => i.title === title && Date.parse(i.created_at) > since && i.user.login === REPO.split("/")[0]);
      if (!issue) continue;
      if ($("srcmsg")) say("Checking the source…");
      const answer = (await api(`/${issue.number}/comments`)).find(c => c.user.login === "github-actions[bot]");
      if (me !== wait || !answer) continue;
      const text = answer.body.trim(), name = title.replace(/^Source: \w+ /, "");
      if (/^(Added|Removed)/.test(text)) {
        status[kind] = status[kind].filter(s => s.name !== name); tried = tried.filter(t => t.name !== name);
        const n = /\. (\d+)/.exec(text); if (text.startsWith("Added")) status[kind].push({ name, ok: true, recent: n ? +n[1] : 0 });
      } else if (/^Not added/.test(text) && !/already on your list/.test(text)) tried = [{ page: kind, name, why: text.split("Reason: ")[1] || text }, ...tried.filter(t => t.name !== name)];
      drawSources(); if (!$("srcmsg")) drawList();
      $("srcmsg").textContent = text; $("srcmsg").className = text.startsWith("Not") ? "bad" : "ok"; return;
    } catch { /* offline or rate limited: try again on the next round */ }
  }
  if (me === wait && $("srcmsg")) say("No answer yet. Reload the page in a few minutes to see the result.", true);
}

$("sources").ontoggle = () => { if ($("sources").open && status && !$("srcs").childElementCount) drawList() };
$("srcs").onclick = e => {
  const b = e.target.closest("[data-drop]"); if (!b) return;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Really remove?"; return }
  ask("remove", b.dataset.drop); $("srcmsg").scrollIntoView({ block: "center" });
};
