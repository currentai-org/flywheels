/*
 * Ways in: how each kind of partner reaches the flywheels.
 *
 * Everyone who reaches out lands on one of these paths. Each path is a plain
 * action (bring something, give time, gather people, build, deploy, improve,
 * test or fund), and each one also brings the next person in.
 *
 * Draft wording: edit freely. Fields:
 *   - n, id, name, action: the path, as a reader meets it
 *   - who: the kind of partner it is for
 *   - happens: what happens once they arrive
 *   - back: what they get back, which is also what brings the next person in
 *   - enters: flywheel steps it feeds, as "loop/step" (node ids in data.js)
 *   - setup: "self" (they serve themselves) or "us" (it comes through Current AI)
 *   - proposed: true for paths that are an idea, not yet how we work
 *   - demo: which mock-up in ways-in.js to show beside it
 *   - surface: where a partner meets it in the product (site, and what they see)
 *   - match: how the partner layer suggests this path for a tracker row
 *     (contributor types, Offers options, and words in the offer or ask)
 */
window.WAYS_IN = {
  title: "Ways in",
  lede: "Everyone who reaches out lands on one of these paths. Each is a plain action: bring something, give time, gather people, build, deploy, improve, test or fund. Each one also brings the next person in, and each feeds a step of the flywheels.",

  paths: [
    {
      n: 1, id: "bring", name: "Bring a project", action: "List your open project on the Map.",
      who: "Builders with a finished open project and nowhere to hand it over.",
      happens: "Self-serve. An agent fills in the listing and suggests the gaps it fills the same day.",
      back: "An \"on the table\" badge for the README. Every badge click and every agent lookup of the project is counted.",
      enters: ["commons/map", "commons/discover"], setup: "self", demo: "badge",
      surface: { site: "aipotluck.org", what: "A listing on the Map, and a badge for the README" },
      match: { types: ["Builder"], offers: ["Foundation model", "Fine-tuning capabilities", "Datasets / multilingual data"] }
    },
    {
      n: 2, id: "seat", name: "Give your time", action: "Take a task on something being built.",
      who: "Individual open-source contributors who want a task, credit and a person who cares.",
      happens: "Open seats on builds and posted needs become tasks, each with a template to start from.",
      back: "Their name on what they helped build, and a card to share: \"I took a seat.\"",
      enters: ["commons/invite", "commons/build"], setup: "self", demo: "ladder",
      surface: { site: "aipotluck.org", what: "Open tasks on each build, and a share card" },
      match: { offers: ["Maintainer work"], words: /\b(volunteer|contribut\w* time|maintain\w*|triage)\b/i }
    },
    {
      n: 3, id: "host", name: "Host a theme", action: "Your community runs its own theme page.",
      who: "Local groups and communities who want to gather their own people around a theme.",
      happens: "They open a theme page in playground mode and recruit their network. Enough supporters sends it for review; approved themes get a steward.",
      back: "A page they grow with their own network. The host shares it to reach the threshold.",
      enters: ["commons/discover", "commons/map"], setup: "self", proposed: true, demo: "playground",
      surface: { site: "aipotluck.org", what: "A theme page in playground mode, with a supporter count" },
      match: { types: ["Connector"], words: /\b(community|meetup|newsletter|chapter|network)\b/i }
    },
    {
      n: 4, id: "share", name: "Share what you built", action: "Show something built from pieces on the Map.",
      who: "Teams who built something real from open pieces.",
      happens: "We track reuse, and an agent drafts a short feature on the best ones for a reviewer to publish.",
      back: "A fork count and \"built by\" credit on what they shared.",
      enters: ["commons/showcase"], setup: "self", proposed: true, demo: "feature",
      surface: { site: "aipotluck.org", what: "The gallery, and an agent-drafted feature" },
      match: { offers: ["Application layer"], words: /\b(built with|we built|showcase|case study)\b/i }
    },
    {
      n: 5, id: "plugin", name: "Build a plugin", action: "Add a feature that snaps into Alpha.",
      who: "Teams with a tool that would work inside Alpha.",
      happens: "A plugin template. Once merged, it runs in every deployment of Alpha that turns it on.",
      back: "Credit inside Alpha, with a count of the deployments running it.",
      enters: ["commons/showcase", "alpha/feedback"], setup: "self", demo: "plugin",
      surface: { site: "Alpha", what: "A plugin template, and credit inside the app" },
      match: { offers: ["Safety tooling"], words: /\b(plugin|extension|integration|MCP|tool(s|ing)?)\b/i }
    },
    {
      n: 6, id: "deploy", name: "Deploy it", action: "Run Alpha for your own users.",
      who: "Organizations that serve people: public services, nonprofits, companies.",
      happens: "Current AI keeps the reference build. Verified deployers are listed beside it, ranked by what they give back, and \"Get matched\" comes to us.",
      back: "\"Built with Alpha\" on the deployment, and their users' stories told alongside ours.",
      enters: ["alpha/customize", "alpha/pilot", "compute/deploy"], setup: "us", demo: "deployers",
      surface: { site: "currentai.org", what: "\"Run this\" on each build page: verified deployers and Get matched" },
      match: { words: /\b(deploy\w*|pilot|fork|customi[sz]e|production|public service)\b/i }
    },
    {
      n: 7, id: "improve", name: "Improve Alpha", action: "Fix what Alpha got wrong.",
      who: "Anyone Alpha fell short for: a language, a source, a wrong answer.",
      happens: "Right under the answer: flag the miss and it becomes a gap on the Map, write a test, or add a source.",
      back: "Credit for the fix: \"I made Alpha better in my language.\"",
      enters: ["alpha/feedback", "commons/map"], setup: "self", proposed: true, demo: "improve",
      surface: { site: "Alpha", what: "\"Make Alpha better\" under an answer that fell short" },
      match: { words: /\b(fell short|bug|wrong answer|missing language|feedback)\b/i }
    },
    {
      n: 8, id: "test", name: "Test or research it", action: "Run evals, red-team it, or publish research on a theme.",
      who: "Evaluators, red teamers and researchers.",
      happens: "Evals join a build's test suite. Red-team findings become gaps on the Map after responsible disclosure. Papers shape the Map.",
      back: "\"Tested by\" credit on everything their evals run against. Testing is the route to Reviewer on the trust ladder.",
      enters: ["commons/build", "commons/map"], setup: "self", proposed: true, demo: "ladder",
      surface: { site: "aipotluck.org", what: "A test suite on each build page" },
      match: { offers: ["Benchmarking / eval", "Safety tooling"], words: /\b(evals?|evaluation|benchmark\w*|red[- ]team\w*|research)\b/i }
    },
    {
      n: 9, id: "pitch", name: "Pitch a gap", action: "Ask for funding to fill a gap.",
      who: "Aligned teams that need money to build something the Map shows is missing.",
      happens: "Only approved projects become pitches: a one-page cover sheet led by the Map. Its \"Fund this\" button comes to Current AI, which sets up the grant and adds match.",
      back: "Match progress on the pitch, growing as backers join.",
      enters: ["commons/map", "funder/match"], setup: "us", demo: "pitch",
      surface: { site: "aipotluck.org", what: "A pitch cover sheet with \"Fund this\"" },
      match: { words: /\b(fund(ing)?|grant|budget|€|\$\s?\d)/i, onlyIfAsk: true }
    },
    {
      n: 10, id: "fund", name: "Fund or match a theme", action: "Back a theme, or match others' money.",
      who: "Funders and philanthropies.",
      happens: "Consultative. They bring a theme, we set it up with them and add match money.",
      back: "\"Matched by\" credit on every pitch they back.",
      enters: ["funder/match", "funder/codesign"], setup: "us", demo: "matched",
      surface: { site: "currentai.org", what: "A stewarded theme, and \"Matched by\" on the pitches they back" },
      match: { types: ["Funder"] }
    },
    {
      n: 11, id: "pledge", name: "Pledge compute", action: "Add capacity for builders and big builds.",
      who: "Compute donors: clouds, supercomputing centres, labs with spare GPU hours.",
      happens: "We route the capacity to builders and big builds, and report back on what ran on it.",
      back: "Verified use cases and stories from the deployments their capacity served.",
      enters: ["compute/pledge", "compute/prove", "commons/build"], setup: "us", demo: "pledge",
      surface: { site: "currentai.org", what: "A capacity report: what ran on the pledge" },
      match: { offers: ["Compute"], words: /supercomput|\bGPUs?\b|\bHPC\b|compute (credits|capacity|allocation|donation)|donat\w* compute/i }
    }
  ],

  // Who sets up what.
  setup: {
    self: { label: "Self-serve", about: "Builders and communities serve themselves. They get an answer from the site, not from a person." },
    us: { label: "Through us", about: "Funders and deployers always come through Current AI, because that is where we add value, and every match gets counted." }
  },

  // The trust ladder: each step earned by doing something, each unlocking what comes next.
  ladder: {
    title: "The trust ladder",
    about: "Two bars run the table. Scores decide which projects get featured. Trust decides what each person can do: new people suggest, trusted people publish. An agent checks most of the proof, so the load comes off the team.",
    rungs: [
      { name: "Guest", earn: "Joins the table.", unlock: "Bring a project, post a need, nominate a project." },
      { name: "Contributor", earn: "A project or a task is accepted.", unlock: "A badge, credit on what they helped build, a vote on needs." },
      { name: "Scout", earn: "Three nominations accepted.", unlock: "Put a project forward for a feature, including low-adoption picks." },
      { name: "Reviewer", earn: "A track record as a scout, or a verified project.", unlock: "Approve agent-drafted features and community builds." },
      { name: "Host", earn: "Runs a theme page that reaches review.", unlock: "Leads a theme and curates what is built in it." }
    ]
  },

  // How other open platforms list the people who build on them. Public sources.
  priorArt: {
    checked: "2026-12-10",
    rows: [
      { name: "Drupal Certified Partners", url: "https://www.drupal.org/drupal-certified-partners", what: "Ranks agencies by what they give back: contribution credits, verified case studies and a tier. Organizing a meetup earns credit too.", take: "Rank deployers by contribution, and count hosting a theme as a contribution." },
      { name: "WordPress VIP partners", url: "https://wpvip.com/partners/", what: "Splits the platform from the people who ship on it. VIP runs the platform; partners do the implementation.", take: "Alpha is the reference build. Deployers ship it to the people they serve." },
      { name: "Shopify Partner Directory", url: "https://www.shopify.com/partners/directory", what: "Sorts partners by the size of client they serve. Buyers check reviews and contact partners directly.", take: "Filters by size, region and language. Not a sales-based ranking, and not direct contact." },
      { name: "Webflow Certified Partners", url: "https://webflow.com/certified-partners", what: "Vets everyone listed: live sites, a portfolio and an exam. Buyers can browse or get matched.", take: "The matchmaking, routed through Current AI." }
    ]
  },

  open: [
    "How many supporters a theme page needs before review.",
    "What a pitch must show to qualify for match money.",
    "Whether a match pool sits behind every theme or only stewarded ones.",
    "For testers: a shared red-team sandbox, or testing on their own fork.",
    "What counts as proof at each rung of the ladder, and which an agent can confirm alone."
  ]
};
