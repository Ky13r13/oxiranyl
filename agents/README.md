# Team and handoffs

The existing four Glass functions cover the six requested responsibilities. One person or agent must never both develop and independently approve a method. The lead handles direction and engineering in the parent session. The project profiles in [.codex/agents](../.codex/agents) describe the other three roles. They do not schedule work.

| Assignment | Allowed work | Boundary |
|---|---|---|
| Lead | Plan, prioritize, integrate source, run approved synthetic checks, log decisions and fix findings | No self-approval or delegation outside the Glass assignments |
| Chemistry | Structural biology, identity, receptor composition, physical chemistry and method controls | Read public materials only, return discrepancies to lead |
| Evidence | Literature, medicinal chemistry, assay provenance and applicability | Read published sources, label access limits and conflicts, no external uploads |
| Reviewer | Independently reproduce checks and judge the frozen revision against prior criteria | Automatic Glass assignment only. No implementation edits. May block release |

Use one writer. Request just the relevant specialist findings through existing assignments. Parallel work is appropriate only for independent read-only questions. In clients without profile selection, use the corresponding TOML instructions as the written brief for the existing assignee. An unavailable specialist leaves a pending decision. The lead cannot fill in an independent sign-off.

### Assignment and result format

Copy [the template](handoff.json) for a public or synthetic job. Give the assignee the exact question, approved inputs and hashes, budget, scope, gates and expected output. Include only the relevant context. The result must identify who ran what, when, on which version, and which checks failed or remain unknown. Cite source identifiers and access date for claims. Report a blocked input without echoing its contents.

### Review cycle

1. Lead freezes a candidate revision and records the accepted scope, negative controls and thresholds before any run.
2. Specialists return findings to the lead. Document conflicts, keep both interpretations and request researcher adjudication when evidence cannot resolve them.
3. Lead records local exit codes, artifacts and comparisons. Glass must run its own checks from a writable controller and retain a job ID, outer exit code, directory and log. Never relabel a worker run as controller evidence.
4. Automatic review examines the exact revision, scientific controls, logs, negative tests and independent reproduction. A read-only reviewer without permitted scratch returns INCOMPLETE for blocked reruns. Report BLOCK for failed criteria or unsupported claims. Only PASS for the stated scope permits promotion after researcher approval.
5. Resolve findings in a new revision and repeat affected gates. A changed method, environment, data split or benchmark invalidates prior sign-off for that scope.

### Client behavior

The [Codex subagent manual](https://learn.chatgpt.com/docs/agent-configuration/subagents) documents project role files, inherited permissions and concurrent threads. [AGENTS.md guidance](https://developers.openai.com/codex/guides/agents-md/) covers directory scope. The December 15 manual documents `agents.max_concurrent_threads_per_session` and the legacy alias `agents.max_threads`. No account settings were changed. Role text requests read-only behavior. Actual permissions must come from the host. Do not mount confidential directories in an agent workspace.

This session exposes delegation tools and four total slots. The local CLI reported 0.178.0-alpha.5, deprecated multi_agent enabled and stable multi_agent_v2 disabled. These are separate observations. Project role files use only name, description and developer_instructions. Native profile loading in a new trusted session and Glass routing remain unverified. No reviewer was dispatched.
