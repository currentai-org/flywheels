/*
 * The rows of the weave (weave.html): layers of the open stack, from the ground up.
 * Each roadmap item belongs to one layer. A partner sits in the layer of its first
 * roadmap item; partners with no item sit at the bottom, "Around the table".
 * Edit freely: items not listed here land in "Elsewhere in the stack".
 */
window.POTLUCK_LAYERS = [
  { id: "apps", label: "Apps and agents", items: [
    "chat", "agent-service", "coding-agent", "community-agent", "interviewer", "voice-input", "voice-output",
    "computer-use-agent", "cowork-agent", "customer-support", "technical-blog-agent", "multi-agent-delegation",
    "multiplayer-agent", "conversation-mode", "browser-extension", "desktop-app", "mobile-app", "cli", "projects",
    "memory", "persona-adapter", "skills-framework", "agent-sdk", "agent-identity", "agent-payments",
    "slack-integration", "web-search", "cooking", "folkways", "copy-ninja", "design-product", "local-advertising",
  ] },
  { id: "retrieval", label: "Retrieval and tools", items: [
    "rag", "federated-rag", "integrations-suite", "data-portability", "session-state-sync", "user-database", "org-workspaces",
  ] },
  { id: "safety", label: "Evals, safety and provenance", items: [
    "trust-and-safety", "local-benchmarks", "benchmark-evaluation-datasets", "stack-provenance", "stack-security-privacy",
    "stack-testing-suite", "rl-gyms",
  ] },
  { id: "models", label: "Models", items: [
    "foundation-model", "foundation-model-2", "fine-tuning", "model-fusion", "model-router", "auto-router",
    "auto-router-language", "query-router",
  ] },
  { id: "data", label: "Data", items: ["pretraining-datasets", "trace-datasets", "trace-data-tool"] },
  { id: "compute", label: "Compute and serving", items: [
    "inference-platform", "inference-engine", "public-compute-router", "compute-router", "sovereign-compute",
    "compute-supply-chain", "edge", "seamless-compute-local", "self-host", "api-management", "billing",
  ] },
  { id: "map", label: "Map and coordination", items: [
    "stack-map", "stack-control-plane", "stack-documentation", "stack-issue-tracking", "stack-telemetry",
    "stack-supply-chain-management",
  ] },
];
