"""Collect open positions from the public job lists of robotics companies.

Most companies publish their openings through a hiring service with an open list. The
functions here read those lists; `b` is the build module, passed in for its helpers.
"""
import datetime as dt
import html
import json
import re
import urllib.parse
import xml.etree.ElementTree as ET

import theses

SERVICES = [
    ("lever", r"(?:jobs|api)\.(eu\.)?lever\.co/(?:v0/postings/)?([\w.-]+)"),
    ("greenhouse", r"greenhouse\.io/(?:v1/boards/)?(?:embed/job_board(?:/js)?\?for=)?()([\w-]+)"),
    ("ashby", r"(?:jobs|api)\.ashbyhq\.com/(?:posting-api/job-board/)?()([\w.%-]+)"),
    ("workable", r"apply\.workable\.com/(?:api/v1/widget/accounts/)?()([\w-]+)"),
    ("recruitee", r"()([\w-]+)\.recruitee\.com"),
    ("personio", r"()([\w-]+)\.jobs\.personio\.(?:de|com)"),
    ("smartrecruiters", r"(?:careers|jobs|api)\.smartrecruiters\.com/(?:v1/companies/)?()([\w-]+)"),
]
THESIS = re.compile(r"\bthes[ie]s\b|(bachelor|master|studien|diplom|abschluss|semester)arbeit|semester project", re.I)
INTERN = re.compile(r"\bintern(s|ship|ships)?\b|praktik|working student|werkstudent|\bstudents?\b|co-?op\b", re.I)
TECH = re.compile(r"engineer|ingenieur|research|scientist|developer|entwickler|robot|software|hardware|mechatronic|mechanical|electrical|firmware|embedded|perception|"
                  r"controls?\b|learning|\bAI\b|\bML\b|autonomy|simulation|vision|sensor|prototyp|technician|teleop", re.I)
OFFICE = re.compile(r"sales|account|recruit|talent|people|human resources|\bHR\b|marketing|financ|legal|counsel|payroll|tax\b|communications|customer|office|administrat|"
                    r"procurement|buyer|business|event|policy|speculative|general interest|facilit|community|executive|treasury|supply chain", re.I)
SWISS = re.compile(r"switzerland|schweiz|suisse|z[uü]rich|lausanne|gen[eè]v|basel|\bbern\b|paudex|lugano|winterthur|\bzug\b|st\.? gallen|, CH\b", re.I)
USA = re.compile(r"(?i:united states|\bU\.?S\.?A\b|california|texas|massachusetts|bay area|san francisco|new york|boston|austin|palo alto|mountain view|santa clara|sunnyvale|san jose|fremont|redwood city|los angeles|chicago|denver|\(TX\)|\(CA\)|pittsburgh|seattle)|\bUS\b|"
                 r", (AL|AK|AZ|AR|CA|CO|CT|FL|GA|HI|ID|IL|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b")
EUROPE = re.compile(r"europe|\bEU\b|EMEA|germany|deutschland|m[uü]nchen|munich|berlin|stuttgart|hamburg|k[oö]ln|cologne|frankfurt|leonberg|united kingdom|\bUK\b|england|london|oxford|"
                    r"cambridge|bristol|edinburgh|france|paris|netherlands|amsterdam|delft|eindhoven|belgium|austria|vienna|wien|\bgraz\b|linz|italy|milan|genoa|spain|barcelona|madrid|"
                    r"portugal|lisbon|denmark|odense|copenhagen|sweden|stockholm|norway|oslo|\bmoss\b|finland|helsinki|poland|warsaw|czech|prague|estonia|tallinn|ireland|dublin|"
                    r"greece|hungary|budapest|romania|serbia|belgrade|croatia|ukraine|kyiv", re.I)


def region(place):
    return "ch" if SWISS.search(place) else "us" if USA.search(place) else "eu" if EUROPE.search(place) else "other"


def detect(text):
    for name, pattern in SERVICES:
        for m in re.finditer(pattern, text, re.I):
            if m[2].lower() not in ("embed", "www", "api", "v0", "v1", "js", "cdn", "assets", "static", "widget"):
                return name, m[2], m[1] or ""
    return None


def day(value):
    if isinstance(value, (int, float)):
        return dt.datetime.fromtimestamp(value / 1000, dt.timezone.utc).date().isoformat()
    m = re.match(r"\d{4}-\d\d-\d\d", str(value or ""))
    return m[0] if m else None


def fetch(b, service, slug, eu=""):
    load = lambda u: json.loads(b.get(u, tries=2))
    rows = []
    if service == "lever":
        for j in load(f"https://api.{eu}lever.co/v0/postings/{slug}?mode=json"):
            c = j.get("categories") or {}
            rows.append((j["text"], j["hostedUrl"], c.get("location"), c.get("commitment"), j.get("createdAt")))
    elif service == "greenhouse":
        for j in load(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs")["jobs"]:
            rows.append((j["title"], j["absolute_url"], (j.get("location") or {}).get("name"), "", j.get("first_published") or j.get("updated_at")))
    elif service == "ashby":
        for j in load(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")["jobs"]:
            if j.get("isListed", True):
                rows.append((j["title"], j["jobUrl"], j.get("location"), j.get("employmentType"), j.get("publishedAt")))
    elif service == "workable":
        for j in load(f"https://apply.workable.com/api/v1/widget/accounts/{slug}")["jobs"]:
            rows.append((j["title"], j["url"], ", ".join(x for x in (j.get("city"), j.get("country")) if x), j.get("employment_type"), j.get("published_on")))
    elif service == "recruitee":
        for j in load(f"https://{slug}.recruitee.com/api/offers/")["offers"]:
            rows.append((j["title"], j["careers_url"], j.get("location"), j.get("employment_type_code"), j.get("published_at")))
    elif service == "smartrecruiters":
        for j in load(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100")["content"]:
            p = j.get("location") or {}
            rows.append((j["name"], f"https://jobs.smartrecruiters.com/{slug}/{j['id']}", ", ".join(x for x in (p.get("city"), (p.get("country") or "").upper()) if x), "", j.get("releasedDate")))
    elif service == "personio":
        for p in ET.fromstring(b.get(f"https://{slug}.jobs.personio.de/xml", tries=2)).iter("position"):
            rows.append((p.findtext("name"), f"https://{slug}.jobs.personio.de/job/{p.findtext('id')}", p.findtext("office"), p.findtext("employmentType"), p.findtext("createdAt")))
    return rows


def find(b, url):
    """Return (service, slug, eu) for a careers page, looking inside the page if needed."""
    if not re.match(r"https?://", url):
        url = "https://" + url
    found = detect(url)
    if found:
        return found
    page = html.unescape(b.get(url, tries=2).decode("utf-8", "replace"))
    found = detect(page.replace("\\/", "/"))
    if not found:
        raise ValueError("no readable job list was found on this page")
    return found


def positions(b, url, company):
    """All student positions and technical jobs of one company."""
    out = []
    for title, link, place, kind, posted in fetch(b, *find(b, url)):
        if "PERM" in (place or ""):  # legal notices, not real openings
            continue
        title, place, link = b.clean(title), b.clean(place), b.https(link)
        about = f"{title} {kind or ''}"
        types = [t for t, pattern in (("thesis", THESIS), ("intern", INTERN)) if pattern.search(about)]  # an ad can be both
        if not title or not link or OFFICE.search(title) or not (types or TECH.search(title)):
            continue
        out.append({"title": title, "url": link, "company": company, "place": place, "region": region(place), "type": " ".join(types) or "job", "date": day(posted)})
    return out


def collect(b):
    f = b.DATA / "jobs.json"
    old = json.loads(f.read_text())["jobs"] if f.exists() else []
    seen, jobs = {j["url"]: j["date"] for j in old}, {}
    for s in b.SOURCES["jobs"]:
        state = {"name": s["name"], "url": b.https(s["url"]) or "https://" + s["url"]}
        try:
            got = positions(b, s["url"], s["name"])
            b.STATUS["jobs"].append({**state, "ok": True, "recent": len(got)})
            b.log(f"jobs: {s['name']}: {len(got)}, {sum('intern' in j['type'] for j in got)} internships, {sum('thesis' in j['type'] for j in got)} theses")
        except Exception as e:
            got = [j for j in old if j["company"] == s["name"] and "id" not in j]  # keep the last known list for now
            why = "it no longer has a job list at this address" if getattr(e, "code", None) == 404 else b.reason(e)
            b.STATUS["jobs"].append({**state, "ok": False, "why": why})
            b.log(f"::warning::jobs {s['name']} failed: {e!r}")
        for j in got:
            j["date"] = j["date"] or seen.get(j["url"]) or str(b.TODAY)
            jobs[j["url"]] = j
    try:
        labs = theses.collect(b, region)
    except Exception as e:
        b.log(f"::warning::theses failed: {e!r}")
        labs = [j for j in old if "id" in j]
    rows = sorted([*jobs.values(), *labs], key=lambda j: (j["date"], -j.pop("turn", 0), j["company"]), reverse=True)
    f.write_text(json.dumps({"date": str(b.TODAY), "jobs": rows}, ensure_ascii=False, indent=0))
    b.log(f"jobs: {len(rows)} in total")
