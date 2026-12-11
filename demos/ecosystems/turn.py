#!/usr/bin/env python3
"""Run an ecosyste.ms sample through the AI commons flywheel.

Reads sample.json (or a fuller pull from fetch.py), scores each step of the
commons flywheel and the funder loop, and writes:
  results.json   - every number the write-up uses
  demo-data.js   - the same, as window.ECOSYSTEMS_DEMO for demo.html

Usage: python3 -I turn.py [path/to/sample.json]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "sample.json")
S = json.load(open(SRC))

PYTORCH = S["funds"]["pytorch"]
KERAS = S["funds"]["keras"]
PYTHON = S["funds"]["python"]
PKG_COLS = S["packages"]["columns"]
PKGS = [dict(zip(PKG_COLS, r)) for r in S["packages"]["rows"]]


# ---------- Map: where is weight high and the base thin? ----------
def gap_score(p):
    """Dependency weight times fragility times lack of a funding route.

    weight    log10 of dependent repos (how much breaks if it stops)
    fragility 1 - DDS (share of commits by the top committer)
    route     1 with no funding link, 0.5 with one
    owner     1.2 for a personal account, 1 for an organization
    """
    if p["dependent_repos"] is None or p["dds"] is None:
        return None
    weight = math.log10(p["dependent_repos"] + 1)
    fragility = 1 - p["dds"]
    route = 1.0 if not p["funding_links"] else 0.5
    owner = 1.2 if p["owner_kind"] == "user" else 1.0
    return round(weight * fragility * route * owner, 2)


gaps = []
for p in PKGS:
    s = gap_score(p)
    if s is not None:
        gaps.append({**p, "gap_score": s, "top_committer_share": round(1 - p["dds"], 2)})
gaps.sort(key=lambda g: -g["gap_score"])
no_route = [p["name"] for p in PKGS if not p["funding_links"]]


# ---------- Invite: if money arrived, where would it go? ----------
def allocate(rows, budget, key):
    total = sum(key(r) for r in rows)
    return {r["name"]: round(budget * key(r) / total, 2) for r in rows}


fund_rows = [dict(zip(PYTORCH["columns"], r)) for r in PYTORCH["top_projects"]]
BUDGET = 100_000
by_usage = allocate(fund_rows, BUDGET, lambda r: r["dependent_repos"])

# Same budget, but usage weighted by fragility where we know it.
dds_by_name = {p["name"]: p["dds"] for p in PKGS if p["dds"] is not None}

def fragile_weight(r):
    d = dds_by_name.get(r["name"])
    f = (1 - d) if d is not None else 0.5  # unknown: middle of the range
    return r["dependent_repos"] * f


by_fragility = allocate(fund_rows, BUDGET, fragile_weight)
top_usage = sorted(by_usage.items(), key=lambda kv: -kv[1])[:5]


def share(alloc, name):
    return round(100 * alloc.get(name, 0) / BUDGET, 1)


# ---------- Funder loop: does capital come back? ----------
pf = PYTHON["funders_page"]
top_funder_share = round(100 * PYTHON["top_funder_amount_on_fund_page"] / PYTHON["donated"], 1)
repeat_share = round(100 * pf["repeat"] / pf["total"], 1)
rounds = PYTHON["rounds"]
skipped = [r for r in rounds if r["amount"] == 0]

# ---------- Verdict per step ----------
steps = [
    {"loop": "commons", "id": "map", "title": "Map", "state": "turns",
     "evidence": f"{len(gaps)} packages scored; top gaps {', '.join(g['name'] for g in gaps[:3])}",
     "detail": "Dependency weight, committer concentration and funding links are all in the package data."},
    {"loop": "commons", "id": "discover", "title": "Discover", "state": "turns",
     "evidence": f"PyTorch fund lists {PYTORCH['projects']:,} projects, Keras {KERAS['projects']:,}",
     "detail": "ecosyste.ms already finds and ranks candidates by topic and usage."},
    {"loop": "commons", "id": "invite", "title": "Invite", "state": "stalls",
     "evidence": f"AI funds hold $0 from 0 funders; {len(no_route)} of {len(PKGS)} sampled AI packages have no funding link",
     "detail": "The machinery works in the Python fund (invitations, monthly rounds), but nothing flows in AI, and the most fragile projects have no route to receive money."},
    {"loop": "commons", "id": "build", "title": "Build", "state": "dark",
     "evidence": "Not in ecosyste.ms",
     "detail": "What Current AI or a partner builds is outside the data. Releases and commits could show work after funding, once there is funding to compare against."},
    {"loop": "commons", "id": "showcase", "title": "Showcase", "state": "dark",
     "evidence": "Not in ecosyste.ms",
     "detail": "Alpha is ours. Adoption (dependents, downloads) is visible, but only as today's snapshot; it feeds the next Map rather than proving this turn."},
    {"loop": "funder", "id": "match", "title": "Match", "state": "turns",
     "evidence": "Topic funds already exist for pytorch and keras",
     "detail": "The match from a funder's interest to a slice of the stack is pre-built."},
    {"loop": "funder", "id": "codesign", "title": "Co-design", "state": "stalls",
     "evidence": "One formula for every fund: split by usage",
     "detail": f"Split by usage, $100k in the PyTorch fund sends {share(by_usage, 'einops')}% to einops and {share(by_usage, 'transformers')}% to transformers. Weighting by fragility moves einops to {share(by_fragility, 'einops')}%."},
    {"loop": "funder", "id": "renew", "title": "Return", "state": "stalls",
     "evidence": f"Python fund: {pf['repeat']} of {pf['total']} funders gave more than once; one funder is {top_funder_share}% of all money",
     "detail": f"A round with too little money is skipped ({', '.join(r['month'] for r in skipped)}). The loop turns when one company gives, and stops when it doesn't."},
    {"loop": "alpha", "id": "alpha", "title": "Alpha loop", "state": "dark",
     "evidence": "Not in ecosyste.ms", "detail": "Forks of Alpha and pilots are ours to record."},
    {"loop": "compute", "id": "compute", "title": "Compute loop", "state": "dark",
     "evidence": "Not in ecosyste.ms", "detail": "No compute donations or deployments in the data."},
]

results = {
    "source": SRC.replace(HERE + os.sep, ""),
    "retrieved": S["retrieved"],
    "verdict": "Half a turn: Map, Discover and Match run on real data; Invite and the funder loop stall for AI; Build, Showcase, Alpha and Compute are dark.",
    "steps": steps,
    "gaps": gaps,
    "allocation": {
        "budget": BUDGET,
        "note": "Split by dependent repos across the 25 PyTorch-fund projects the page showed (my stand-in for ecosyste.ms's usage weighting), and the same split weighted by 1 - DDS where known (0.5 where not).",
        "top5_by_usage": top_usage,
        "einops_pct": {"usage": share(by_usage, "einops"), "fragility": share(by_fragility, "einops")},
        "by_usage": by_usage,
        "by_fragility": by_fragility,
    },
    "funders": {
        "python_donated": PYTHON["donated"],
        "top_funder_share_pct": top_funder_share,
        "repeat_funders": pf["repeat"], "total_funders": pf["total"], "repeat_share_pct": repeat_share,
        "rounds": rounds,
        "ai_funds": {"pytorch": PYTORCH["donated"], "keras": KERAS["donated"]},
        "huggingface_as_funder": S["opencollective"]["huggingface_as_funder"],
    },
}

json.dump(results, open(os.path.join(HERE, "results.json"), "w"), indent=2)
with open(os.path.join(HERE, "demo-data.js"), "w") as f:
    f.write("window.ECOSYSTEMS_DEMO = " + json.dumps(results, indent=2) + ";\n")

print(results["verdict"])
print("\nTop gaps (weight x fragility x no funding route):")
for g in gaps[:6]:
    print(f"  {g['name']:<22} score {g['gap_score']:<5} dependents {g['dependent_repos']:>7,}  "
          f"top committer {int(g['top_committer_share']*100)}%  owner {g['owner_kind']}  funding links {g['funding_links']}")
print(f"\n$100k in the PyTorch fund, split by usage: top 5 {[(n, round(v)) for n, v in top_usage]}")
print(f"einops gets {share(by_usage, 'einops')}% by usage, {share(by_fragility, 'einops')}% weighted by fragility")
print(f"\nPython fund: top funder {top_funder_share}% of ${PYTHON['donated']:,}; "
      f"{pf['repeat']}/{pf['total']} repeat funders; skipped rounds {[r['month'] for r in skipped]}")
for s in steps:
    print(f"  [{s['state']:<6}] {s['loop']:<8} {s['title']:<10} {s['evidence']}")
