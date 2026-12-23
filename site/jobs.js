// The Jobs page: open positions collected by scripts/jobs.py, filtered in the browser.
let jobs = null, shown = 25;
const jobPrefs = store.get("jobs", {});
for (const id of ["jobtype", "jobplace"]) if ([...$(id).options].some(o => o.value === jobPrefs[id])) $(id).value = jobPrefs[id];

function matching() {
  const words = $("jobq").value.toLowerCase().split(/[\s,]+/).filter(Boolean), type = $("jobtype").value, place = $("jobplace").value;
  return jobs.filter(j => (!type || j.type.split(" ").includes(type)) && (!place || j.region === place || place === "eu" && j.region === "ch")
    && words.every(w => `${j.title} ${j.company} ${j.place}`.toLowerCase().includes(w)));
}
async function drawJobs() {
  try { jobs ??= (await load("jobs")).jobs } catch { $("jobcount").textContent = "No job list yet. It appears after the next daily run."; return }
  const all = matching(), fresh = new Date(Date.now() - 7 * 864e5).toLocaleDateString("sv");
  const firms = new Set(all.map(j => j.company)).size;
  $("jobcount").textContent = `${all.length} position${all.length === 1 ? "" : "s"} from ${firms} ${firms === 1 ? "company" : "companies"}, newest first`;
  $("joblist").innerHTML = all.slice(0, shown).map(j => `<li><div class="line"><span class="meta">${esc(j.company)}${j.place ? ", " + esc(j.place) : ""}</span>
    <button class="star" data-job="${esc(j.url)}" aria-pressed="${!!saved[j.url]?.later}" aria-label="Read later: ${esc(j.title)}" title="Read later">${icon}</button></div>
    <h3><a href="${link(j.url)}" ${ext}>${esc(j.title)}</a></h3>
    <span class="meta">${j.date >= fresh ? "<b>New</b>, posted" : "Posted"} ${day(j.date, { day: "numeric", month: "short", year: "numeric" })}</span></li>`).join("")
    || `<li>${$("jobtype").value === "thesis" && !jobs.some(j => j.type.includes("thesis")) ? "None of these companies advertises a thesis right now. Many only offer them on request or through universities." : "Nothing matches. Try another type or place, or fewer words."}</li>`;
  $("jobmore").hidden = all.length <= shown;
}
$("jobform").oninput = () => { shown = 25; store.set("jobs", { jobtype: $("jobtype").value, jobplace: $("jobplace").value }); if (jobs) drawJobs() };
$("jobform").onsubmit = e => e.preventDefault();
$("jobmore").onclick = () => { shown += 25; drawJobs() };
$("joblist").onclick = e => {
  const b = e.target.closest("[data-job]"); if (!b) return;
  const j = jobs.find(x => x.url === b.dataset.job);
  toggle(j.url, () => ({ kind: "job", title: j.title, url: j.url, venue: j.company + (j.place ? ", " + j.place : ""), bullets: [], at: now(), later: false, notes: {} }));
  b.setAttribute("aria-pressed", !!saved[j.url]?.later);
};
if (location.hash === "#jobs") drawJobs();
