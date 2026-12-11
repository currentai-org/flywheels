#!/usr/bin/env python3
"""Pull a fuller sample from the ecosyste.ms APIs, in the shape turn.py reads.

Not run yet: the session that wrote this could not reach *.ecosyste.ms directly,
so sample.json was read by hand. Run this from a machine that can.

  python3 -I fetch.py pytorch keras > sample-full.json
  python3 -I turn.py sample-full.json

Polite by default: one request a second, a generic client name, and it stops on
HTTP 402/403/429 instead of retrying. Some funds endpoints may want an API key;
set ECOSYSTEMS_API_KEY if you have one.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "flywheel-demo/0.1"
PAUSE = 1.0
KEY = os.environ.get("ECOSYSTEMS_API_KEY")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, **({"X-API-Key": KEY} if KEY else {})})
    time.sleep(PAUSE)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code in (402, 403, 429):
            sys.exit(f"Stopped: {e.code} from {url}")
        return None


def fund(slug, limit=100):
    f = get(f"https://funds.ecosyste.ms/api/v1/funds/{slug}") or {}
    p = get(f"https://funds.ecosyste.ms/api/v1/funds/{slug}/projects?limit={limit}") or {}
    rows = [[x["name"], x.get("downloads"), x.get("dependent_repos"), x.get("dependent_packages")]
            for x in p.get("projects", [])]
    amt = (f.get("total_donation_amount") or {}).get("value", 0)
    return {"source": f"https://funds.ecosyste.ms/funds/{slug}", "donated": amt,
            "funders": f.get("total_donors", 0), "projects": f.get("projects_count", 0),
            "columns": ["name", "downloads", "dependent_repos", "dependent_packages"], "top_projects": rows}


def package(name):
    d = get(f"https://packages.ecosyste.ms/api/v1/registries/pypi.org/packages/{urllib.parse.quote(name)}")
    if not d:
        return None
    repo = d.get("repo_metadata") or {}
    cs = repo.get("commit_stats") or {}
    links = d.get("funding_links") or (repo.get("owner_record") or {}).get("funding_links") or []
    return [name, d.get("downloads"), d.get("dependent_repos_count"), d.get("dependent_packages_count"),
            (repo.get("owner_record") or {}).get("kind"), cs.get("total_committers"), cs.get("dds"),
            len(links), (d.get("latest_release_published_at") or "")[:10]]


if __name__ == "__main__":
    slugs = sys.argv[1:] or ["pytorch", "keras"]
    funds = {s: fund(s) for s in slugs}
    names = [r[0] for r in funds[slugs[0]]["top_projects"][:50]]
    rows = [r for r in (package(n) for n in names) if r]
    # Start from the hand-read sample, which keeps the Python fund's funder detail and
    # the Open Collective rows that the APIs here don't cover, and replace the rest.
    here = os.path.dirname(os.path.abspath(__file__))
    out = json.load(open(os.path.join(here, "sample.json")))
    out["retrieved"] = time.strftime("%Y-%m-%d")
    out["funds"].update(funds)
    out["packages"]["rows"] = rows
    json.dump(out, sys.stdout, indent=2)
