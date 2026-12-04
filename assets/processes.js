/*
 * The repeatable process behind each flywheel step, and the kinds of
 * contribution a partner can make. This is the staff layer: it shows in the
 * explorer only when the partner layer is on, and in the pipeline dashboard.
 *
 * Draft wording: edit freely. Step keys match the node ids in data.js.
 *   - partner: what the partner does at this step
 *   - us: what Current AI does
 *   - done: how we know the step is done for this partner
 *   - kinds: the contribution kinds this step usually produces
 *
 * Contribution kinds:
 *   - unit: what an amount is counted in, if anything
 *   - feeds: the commons step a contribution of this kind lands in
 */
window.FLYWHEEL_PROCESSES = {
  steps: {
    // Commons flywheel
    map: {
      partner: "Flag gaps from their own work, and review the gaps in their area.",
      us: "Keep the Gap Map current and credit whoever flagged each gap.",
      done: "The gap is on the Map with an owner or an open call.",
      kinds: ["gaps", "expertise"]
    },
    discover: {
      partner: "Scout and introduce projects, people and tools that could fill a gap.",
      us: "Triage every lead within 5 working days and log it in the tracker.",
      done: "The lead is matched to a gap, or closed with a reason.",
      kinds: ["connections"]
    },
    invite: {
      partner: "Join a program (Potluck grants, maintainer support) and sign up to the shared roadmap and standards.",
      us: "Fund or organize the work, set a dated milestone, and name an owner.",
      done: "Signed, or no paper needed, with a dated milestone.",
      kinds: ["code", "data", "expertise"]
    },
    build: {
      partner: "Co-build a big bet with us: models, data or infrastructure.",
      us: "Build only what no one else will, and build it in the open.",
      done: "Released under an open licence, with docs.",
      kinds: ["code", "data", "compute", "expertise"]
    },
    showcase: {
      partner: "Land the work in Alpha: integrate it, document it, demo it.",
      us: "Review and integrate it, and tell the builder's story.",
      done: "Live in Alpha with a credit and a how-to.",
      kinds: ["code", "data"]
    },

    // Funder flywheel
    match: {
      partner: "Share their priorities and pick the gaps that fit them.",
      us: "Map the funder's interest to gaps on the Map, in the funder's own terms.",
      done: "A shortlist of gaps the funder wants to back.",
      kinds: ["capital"]
    },
    codesign: {
      partner: "Co-design and fund a grant program.",
      us: "Bring our pipeline of builders and run the program in the open.",
      done: "Program agreed, budget committed, first call out.",
      kinds: ["capital"]
    },

    // Alpha flywheel
    customize: {
      partner: "Fork Alpha and tune it for their own setting.",
      us: "Support the fork and document how it was tuned.",
      done: "A working custom Alpha with a tuning write-up.",
      kinds: ["users", "code"]
    },
    pilot: {
      partner: "Co-build with real users in a real setting.",
      us: "Pair an engineer and agree what success looks like.",
      done: "The pilot ran with real users and has a written result.",
      kinds: ["users"]
    },
    feedback: {
      partner: "Contribute tools back and flag the gaps they hit.",
      us: "Land the tools in Alpha and add the gaps to the Map.",
      done: "At least one tool merged or one gap listed.",
      kinds: ["code", "gaps"]
    },

    // Compute flywheel
    deploy: {
      partner: "Run a deployment for real users.",
      us: "Help move what works in Alpha into real use.",
      done: "Serving real users, with usage measured.",
      kinds: ["users", "compute"]
    },
    prove: {
      partner: "Share usage evidence from the deployment.",
      us: "Write verified use-cases and stories a donor can check.",
      done: "A verified use-case, published or sent to the donor.",
      kinds: ["users"]
    },
    pledge: {
      partner: "Pledge compute capacity: GPU hours, credits or an allocation.",
      us: "Route the capacity to builders and big builds, and report back on use.",
      done: "Capacity allocated, with a usage report scheduled.",
      kinds: ["compute"]
    }
  },

  kinds: {
    capital:     { label: "Capital",          unit: "USD",       feeds: "invite" },
    compute:     { label: "Compute",          unit: "GPU-hours", feeds: "build" },
    code:        { label: "Code and models",  unit: "",          feeds: "showcase" },
    data:        { label: "Data",             unit: "",          feeds: "showcase" },
    expertise:   { label: "Expertise and evals", unit: "",       feeds: "build" },
    users:       { label: "Users and pilots", unit: "users",     feeds: "map" },
    gaps:        { label: "Gaps flagged",     unit: "gaps",      feeds: "map" },
    connections: { label: "Introductions",    unit: "intros",    feeds: "discover" }
  },

  // Where a placement stands in its step.
  placementStatus: [
    { id: "proposed", label: "Proposed" },
    { id: "active", label: "Active" },
    { id: "done", label: "Done" },
    { id: "declined", label: "Declined" }
  ],

  // How far a contribution has got. "In the commons" means open and usable by anyone.
  contributionStatus: [
    { id: "pledged", label: "Pledged" },
    { id: "delivered", label: "Delivered" },
    { id: "commons", label: "In the commons" }
  ]
};
