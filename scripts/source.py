"""Add or remove a source. Runs when the owner opens a "Source:" issue from the website.

Checks the source, updates sources.txt and site/data, and writes the answer to answer.txt.
"""
import datetime as dt
import json
import os
import re
import urllib.parse

import build as b
import jobs

LIST, TRIED = b.ROOT / "sources.txt", b.DATA / "tried.json"
LOGIN = {"linkedin.com": "LinkedIn", "x.com": "X", "twitter.com": "X", "instagram.com": "Instagram", "facebook.com": "Facebook", "threads.net": "Threads", "tiktok.com": "TikTok"}


class Refused(Exception):
    """The source cannot be used; the message says why and what to do."""


def tidy(text, n):
    return " ".join(re.sub(r"[|\[\]#;<>]", " ", text or "").split())[:n]


def refuse_logins(url, instead):
    host = (urllib.parse.urlparse(url if "//" in url else "https://" + url).hostname or "").removeprefix("www.")
    for bad, label in LOGIN.items():
        if host == bad or host.endswith("." + bad):
            raise Refused(f"{label} only shows its content to people who are logged in. {instead}")


def check_news(url, name):
    refuse_logins(url, "Try the company's own blog or news page.")
    if any(b.urllib.parse.urlparse(s["url"]).hostname == urllib.parse.urlparse(url).hostname and s["name"].lower() == name.lower() for s in b.SOURCES["news"]):
        raise Refused("it is already on your list.")
    try:
        feed, raw = b.find_feed(url)
        items = [i for i in b.parse_feed(raw, name) if i]
    except Exception as e:
        why = "this address is not a readable feed" if isinstance(e, b.ET.ParseError) else b.reason(e)
        tip = {401: "This cannot be changed from here.", 403: "This cannot be changed from here.", 404: "Check the address for typing mistakes."}.get(getattr(e, "code", None),
              "Look for a link called RSS on the website, or try its blog or news page." if isinstance(e, (ValueError, b.ET.ParseError)) else "Try again later.")
        raise Refused(f"{why}. {tip}")
    if any(s["url"].rstrip("/") == feed.rstrip("/") for s in b.SOURCES["news"]):
        raise Refused("it is already on your list.")
    if not items:
        raise Refused("its feed is empty.")
    newest = max(i["when"] for i in items)
    if b.NOW - newest > dt.timedelta(days=120):
        raise Refused(f"its last article is from {newest:%d %B %Y}, so it no longer seems active.")
    about = [i for i in items if b.TOPIC.search(i["title"] + " " + i["blurb"])]
    mixed = len(about) < len(items) / 2
    recent = sum(b.NOW - i["when"] <= dt.timedelta(days=b.CFG["news_max_age_days"]) for i in (about if mixed else items))
    note = f"{recent} recent article{'' if recent == 1 else 's'}" + (" about robots. The site also covers other topics, so only those are used." if mixed else ".")
    return f"{name} | {feed}" + (" | robots only" if mixed else ""), {"name": name, "url": b.https(feed), "ok": True, "recent": recent}, note


def check_jobs(url, name):
    refuse_logins(url, "Enter the careers page of the company itself.")
    if name.lower() in [s["name"].lower() for s in b.SOURCES["jobs"]]:
        raise Refused("it is already on your list.")
    try:
        service, slug, _ = jobs.find(b, url)
        got = jobs.positions(b, url, name)
    except Exception as e:
        code = getattr(e, "code", None)
        if isinstance(e, ValueError):
            raise Refused("no readable job list was found on this page. Open one of the company's job ads and enter that address instead.")
        raise Refused(f"{b.reason(e)}. " + ("Check the address for typing mistakes." if code == 404 else "This cannot be changed from here." if code in (401, 403) else "Try again later."))
    n = sum(j["type"] != "job" for j in got)
    return f"{name} | {url}", {"name": name, "url": b.https(url) or "https://" + url, "ok": True, "recent": len(got)}, f"{len(got)} technical position{'' if len(got) == 1 else 's'}, {n} internship{'' if n == 1 else 's'} or theses."


def check_papers(venue, name):
    if re.match(r"https?://|www\.", venue):
        raise Refused("this is a web address. Enter the full name of the conference or journal instead.")
    if b.short_venue(venue) != venue or name.lower() in [s["name"].lower() for s in b.SOURCES["papers"]]:
        raise Refused("it is already on your list.")
    q = urllib.parse.urlencode({"query": "robot | robotic | humanoid | manipulation | locomotion", "venue": venue,
                                "publicationDateOrYear": f"{b.TODAY - dt.timedelta(days=730)}:", "fields": "title,venue"})
    try:
        rows = json.loads(b.get("https://api.semanticscholar.org/graph/v1/paper/search/bulk?" + q, tries=6)).get("data") or []
    except Exception:
        raise Refused("Semantic Scholar is busy right now, so it could not be checked. Try again in a few minutes.")
    names = [n for n in dict.fromkeys(r.get("venue") for r in rows) if n]
    if not names:
        raise Refused("Semantic Scholar knows no recent robotics papers under this name. Use the full official name, without the year.")
    return f"{name} | " + " ; ".join(names[:4]), {"name": name, "ok": True, "recent": len(rows)}, f"{len(rows)} robotics papers in the last two years."


def edit_list(kind, add=None, remove=None):
    out, section, done = [], None, False
    for line in LIST.read_text().splitlines():
        if line.startswith("["):
            if section == kind and add and not done:
                while out and (not out[-1].strip() or out[-1].startswith("#")):
                    held.insert(0, out.pop())
                out += [add, *held]
                done = True
            section = b.section_of(line)
        held = []
        if section == kind and remove and line.split("|")[0].strip().lower() == remove.lower() and not line.startswith("#"):
            done = True
            continue
        out.append(line)
    if add and not done:
        out.append(add)
    LIST.write_text("\n".join(out).rstrip() + "\n")
    return done


def main():
    form = dict(re.findall(r"^(Action|Page|Name|Address):[ \t]*(.*?)[ \t\r]*$", os.environ["ISSUE_BODY"], re.M))
    kind = form.get("Page", "").lower()
    kind = kind if kind in ("papers", "jobs") else "news"
    address = form.get("Address", "").strip()[:500]
    address = tidy(address, 200) if kind == "papers" else address
    if kind != "papers" and re.search(r"[\s|]", address):
        address = ""
    name = tidy(form.get("Name"), 60) or tidy((urllib.parse.urlparse(address if "//" in address else "https://" + address).hostname or "").removeprefix("www.") if kind != "papers" else address, 60)
    status = b.previous_status()
    tried = [t for t in (json.loads(TRIED.read_text()) if TRIED.exists() else [])
             if (b.TODAY - dt.date.fromisoformat(t["date"])).days < 14 and not (t["page"] == kind and t["name"].lower() == name.lower())]
    rows = [s for s in status.get(kind, []) if s["name"].lower() != name.lower()]
    if form.get("Action") == "remove":
        answer = f"Removed: {name}." if edit_list(kind, remove=name) else f"Not removed: {name} is not on your list."
        status[kind] = rows
    else:
        try:
            if not address:
                raise Refused("the address is missing or contains spaces.")
            line, row, note = {"news": check_news, "jobs": check_jobs, "papers": check_papers}[kind](address, name)
            edit_list(kind, add=line)
            status[kind] = rows + [row]
            answer = f"Added: {name}. {note} It is used from the next edition."
        except Refused as e:
            answer = f"Not added: {name}. Reason: {e}"
            if "already on your list" not in str(e):
                tried.insert(0, {"page": kind, "name": name, "url": b.https(address) if kind != "papers" else "", "why": str(e), "date": str(b.TODAY)})
    b.DATA.mkdir(parents=True, exist_ok=True)
    (b.DATA / "sources.json").write_text(json.dumps(status, ensure_ascii=False, indent=1))
    TRIED.write_text(json.dumps(tried[:10], ensure_ascii=False, indent=1))
    (b.ROOT / "answer.txt").write_text(answer + "\n")
    print(answer)


if __name__ == "__main__":
    main()
