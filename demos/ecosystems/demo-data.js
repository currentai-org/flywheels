window.ECOSYSTEMS_DEMO = {
  "source": "sample.json",
  "retrieved": "2026-12-11",
  "verdict": "Half a turn: Map, Discover and Match run on real data; Invite and the funder loop stall for AI; Build, Showcase, Alpha and Compute are dark.",
  "steps": [
    {
      "loop": "commons",
      "id": "map",
      "title": "Map",
      "state": "turns",
      "evidence": "7 packages scored; top gaps einops, ftfy, safetensors",
      "detail": "Dependency weight, committer concentration and funding links are all in the package data."
    },
    {
      "loop": "commons",
      "id": "discover",
      "title": "Discover",
      "state": "turns",
      "evidence": "PyTorch fund lists 1,692 projects, Keras 429",
      "detail": "ecosyste.ms already finds and ranks candidates by topic and usage."
    },
    {
      "loop": "commons",
      "id": "invite",
      "title": "Invite",
      "state": "stalls",
      "evidence": "AI funds hold $0 from 0 funders; 7 of 10 sampled AI packages have no funding link",
      "detail": "The machinery works in the Python fund (invitations, monthly rounds), but nothing flows in AI, and the most fragile projects have no route to receive money."
    },
    {
      "loop": "commons",
      "id": "build",
      "title": "Build",
      "state": "dark",
      "evidence": "Not in ecosyste.ms",
      "detail": "What Current AI or a partner builds is outside the data. Releases and commits could show work after funding, once there is funding to compare against."
    },
    {
      "loop": "commons",
      "id": "showcase",
      "title": "Showcase",
      "state": "dark",
      "evidence": "Not in ecosyste.ms",
      "detail": "Alpha is ours. Adoption (dependents, downloads) is visible, but only as today's snapshot; it feeds the next Map rather than proving this turn."
    },
    {
      "loop": "funder",
      "id": "match",
      "title": "Match",
      "state": "turns",
      "evidence": "Topic funds already exist for pytorch and keras",
      "detail": "The match from a funder's interest to a slice of the stack is pre-built."
    },
    {
      "loop": "funder",
      "id": "codesign",
      "title": "Co-design",
      "state": "stalls",
      "evidence": "One formula for every fund: split by usage",
      "detail": "Split by usage, $100k in the PyTorch fund sends 7.6% to einops and 16.7% to transformers. Weighting by fragility moves einops to 11.6%."
    },
    {
      "loop": "funder",
      "id": "renew",
      "title": "Return",
      "state": "stalls",
      "evidence": "Python fund: 6 of 36 funders gave more than once; one funder is 79.2% of all money",
      "detail": "A round with too little money is skipped (2026-10). The loop turns when one company gives, and stops when it doesn't."
    },
    {
      "loop": "alpha",
      "id": "alpha",
      "title": "Alpha loop",
      "state": "dark",
      "evidence": "Not in ecosyste.ms",
      "detail": "Forks of Alpha and pilots are ours to record."
    },
    {
      "loop": "compute",
      "id": "compute",
      "title": "Compute loop",
      "state": "dark",
      "evidence": "Not in ecosyste.ms",
      "detail": "No compute donations or deployments in the data."
    }
  ],
  "gaps": [
    {
      "name": "einops",
      "downloads_last_month": 27718524,
      "dependent_repos": 14487,
      "dependent_packages": 871,
      "owner_kind": "user",
      "total_committers": 29,
      "dds": 0.1997,
      "funding_links": 0,
      "latest_release": "2026-01-26",
      "gap_score": 4.0,
      "top_committer_share": 0.8
    },
    {
      "name": "ftfy",
      "downloads_last_month": 18758639,
      "dependent_repos": 5891,
      "dependent_packages": 224,
      "owner_kind": "user",
      "total_committers": 17,
      "dds": 0.1664,
      "funding_links": 0,
      "latest_release": "2024-10-26",
      "gap_score": 3.77,
      "top_committer_share": 0.83
    },
    {
      "name": "safetensors",
      "downloads_last_month": 73895584,
      "dependent_repos": 6234,
      "dependent_packages": 247,
      "owner_kind": "organization",
      "total_committers": 47,
      "dds": 0.2915,
      "funding_links": 0,
      "latest_release": "2026-06-09",
      "gap_score": 2.69,
      "top_committer_share": 0.71
    },
    {
      "name": "sentence-transformers",
      "downloads_last_month": 22585940,
      "dependent_repos": 5182,
      "dependent_packages": 710,
      "owner_kind": "organization",
      "total_committers": 173,
      "dds": 0.3633,
      "funding_links": 0,
      "latest_release": "2026-11-11",
      "gap_score": 2.37,
      "top_committer_share": 0.64
    },
    {
      "name": "tqdm",
      "downloads_last_month": 550000000.0,
      "dependent_repos": 143000,
      "dependent_packages": 12400,
      "owner_kind": "organization",
      "total_committers": 120,
      "dds": 0.3072,
      "funding_links": 5,
      "latest_release": "2026-09-11",
      "gap_score": 1.79,
      "top_committer_share": 0.69
    },
    {
      "name": "accelerate",
      "downloads_last_month": 25290228,
      "dependent_repos": 15021,
      "dependent_packages": 705,
      "owner_kind": "organization",
      "total_committers": 194,
      "dds": 0.6637,
      "funding_links": 0,
      "latest_release": "2026-11-16",
      "gap_score": 1.4,
      "top_committer_share": 0.34
    },
    {
      "name": "peft",
      "downloads_last_month": 10439998,
      "dependent_repos": 527,
      "dependent_packages": 192,
      "owner_kind": "organization",
      "total_committers": 212,
      "dds": 0.7519,
      "funding_links": 0,
      "latest_release": "2026-11-19",
      "gap_score": 0.68,
      "top_committer_share": 0.25
    }
  ],
  "allocation": {
    "budget": 100000,
    "note": "Split by dependent repos across the 25 PyTorch-fund projects the page showed (my stand-in for ecosyste.ms's usage weighting), and the same split weighted by 1 - DDS where known (0.5 where not).",
    "top5_by_usage": [
      [
        "transformers",
        16674.48
      ],
      [
        "keras",
        13652.23
      ],
      [
        "huggingface_hub",
        8076.7
      ],
      [
        "datasets",
        7816.16
      ],
      [
        "einops",
        7555.63
      ]
    ],
    "einops_pct": {
      "usage": 7.6,
      "fragility": 11.6
    },
    "by_usage": {
      "onnxruntime": 6669.79,
      "huggingface_hub": 8076.7,
      "transformers": 16674.48,
      "datasets": 7816.16,
      "burn": 103.69,
      "thinc": 4569.85,
      "ray": 2042.62,
      "sagemaker-python-sdk": 360.06,
      "einops": 7555.63,
      "tch-rs": 698.24,
      "keras": 13652.23,
      "wandb": 4892.92,
      "onnx": 4549.01,
      "torchmetrics": 3882.03,
      "pytorch-image-models": 4043.56,
      "peft": 274.61,
      "audio": 5940.28,
      "diffusers": 2699.18,
      "tensorboardx": 1255.8,
      "ultralytics": 614.87,
      "open_clip": 599.24,
      "array-api-compat": 0.52,
      "nx": 88.06,
      "deepmd-kit": 1.56,
      "kornia": 2938.88
    },
    "by_fragility": {
      "onnxruntime": 6388.72,
      "huggingface_hub": 7736.34,
      "transformers": 15971.79,
      "datasets": 7486.78,
      "burn": 99.32,
      "thinc": 4377.27,
      "ray": 1956.54,
      "sagemaker-python-sdk": 344.89,
      "einops": 11583.89,
      "tch-rs": 668.82,
      "keras": 13076.91,
      "wandb": 4686.72,
      "onnx": 4357.31,
      "torchmetrics": 3718.43,
      "pytorch-image-models": 3873.16,
      "peft": 130.52,
      "audio": 5689.95,
      "diffusers": 2585.43,
      "tensorboardx": 1202.88,
      "ultralytics": 588.96,
      "open_clip": 573.99,
      "array-api-compat": 0.5,
      "nx": 84.35,
      "deepmd-kit": 1.5,
      "kornia": 2815.03
    }
  },
  "funders": {
    "python_donated": 40263.67,
    "top_funder_share_pct": 79.2,
    "repeat_funders": 6,
    "total_funders": 36,
    "repeat_share_pct": 16.7,
    "rounds": [
      {
        "round": 19,
        "month": "2026-10",
        "amount": 0.0,
        "status": "skipped, below minimum"
      },
      {
        "round": 20,
        "month": "2026-11",
        "amount": 15499.66,
        "status": "allocated 2026-11-28"
      },
      {
        "round": 21,
        "month": "2026-12",
        "amount": 7411.53,
        "status": "in progress"
      }
    ],
    "ai_funds": {
      "pytorch": 0,
      "keras": 0
    },
    "huggingface_as_funder": {
      "source": "https://opencollective.ecosyste.ms/funders/huggingface",
      "collectives": [
        [
          "Svelte",
          4345.15
        ],
        [
          "typescript-eslint",
          2938.1
        ],
        [
          "Pyodide",
          2742.4
        ]
      ],
      "first": "2021-10-05",
      "last": "2024-10-02",
      "note": "Sums of the transactions the page listed; monthly gifts of about $100 to each, ending October 2024 on that page. The list may be incomplete."
    }
  }
};
