# Robotics Daily

A static site that rebuilds itself every morning with robotics news and one influential paper. GitHub Actions collects and summarises, GitHub Pages hosts.

## Setup

1. Create a **public** repository and push this folder to the `main` branch. (Pages on private repositories needs a paid GitHub plan.)
2. Settings > Pages > Build and deployment > Source: **GitHub Actions**.
3. Actions > Daily edition > **Run workflow**. The site appears at `https://<user>.github.io/<repository>/`.
4. Optional, for AI summaries: enter `base_url` and `model` of any OpenAI-compatible provider under `llm` in `scripts/config.json`. Then add the key under Settings > Secrets and variables > Actions > New repository secret, name `LLM_API_KEY`. Never put the key in a file. Without a key, the site shows excerpts from the feeds and abstracts.

If a run fails because of rate limits at Semantic Scholar, request a free key there and add it as `S2_API_KEY`.

## Where the content comes from

- **Sources:** all news sites, conferences and journals are listed in `sources.txt`. Edit that file on GitHub to add or remove sources; it explains what works. Each page has a Sources list that shows whether they do.
- **News:** RSS feeds.
- **Theses:** the project pages of the labs in `sources.txt`. `scripts/theses.py` lets the model pick out open projects, keeps only titles that appear on the page, and reads a page again only when it changes.
- **Jobs:** the open job lists of the companies in `sources.txt`, read by `scripts/jobs.py`. Office roles are left out. Roundups, interviews and similar are dropped by rule. With a key, the model then scores the rest against `news_focus`, and only items with at least `news_min_score` appear. Edit `news_focus` to change what counts as interesting.
- **Papers:** three sources, mixed so that established and brand-new work alternate:
  - Semantic Scholar: citations per month over the last two years at ICRA, IROS, RSS, CoRL, and the other venues in `sources.txt`. CoRL papers are matched against the official PMLR title list
  - Hugging Face Papers: community upvotes in the last week
  - arXiv cs.RO: new preprints whose authors report an award, an oral or an acceptance

Each day stores five papers. The first is the paper of the day, the others appear with "Show me another". A paper of the day never repeats.

The Papers page can also search by keyword (OpenAlex) and add a paper by link (DataCite, OpenAlex, Crossref). Both run in the browser, need no key and use no AI. OpenAlex allows about 100 free searches a day.

## Files

- `scripts/build.py` builds an edition (Python standard library only)
- `sources.txt` news sites, conferences and journals
- `scripts/config.json` amounts, news criteria and model
- `site/` the website, with one JSON file per day in `site/data/`

Past editions stay in the repository. Items under Read later and My notes stay in your browser, so use "Back up my archive" in the archive to move them to another device.

Run it locally: `python3 scripts/build.py && python3 -m http.server -d site`
