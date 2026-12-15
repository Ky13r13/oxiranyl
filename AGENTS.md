# Project guidance

Read the README and relevant source before changing behavior.
Keep changes within the current task and preserve unrelated user work.
Use `.agentctl/REPO_MAP.md` as a navigation aid when it exists.
When resuming a task, read `.agentctl/HANDOFF.md` and confirm its claims against current files.
Read more detailed documents only when relevant. Report what was actually verified.
Follow applicable nested AGENTS.md instructions when editing their directories.

## Command candidates

Use the README module commands from the root. Check both fixtures twice in unused directories and compare archives and reports. Return evidence to Glass for automatic review after controller checks. Never dispatch the reviewer manually.

## ChemFlow Phase I

Run python -m unittest discover -s tests -v and inspect examples/synthetic.mol in a fresh output directory.
Keep fixtures synthetic and runtime offline. Require explicit approval before changing environments or running science workloads.
Lead owns code, integration and reproducibility. Chemistry reviews structural identity, controls and method limits.
Evidence tracks citations, access and distinct biological endpoints. The independent reviewer checks the final diff,
reruns tests and records findings for the lead to resolve before sign-off. Use existing Glass assignments only.

## Oxiranyl operating rules

Use [team instructions](agents/README.md) and [validation gates](docs/validation.md) for research-related decisions.
The lead coordinates and implements. Chemistry and evidence return findings. Only Glass can assign the independent
reviewer after controller checks. An incomplete or blocking review prevents scientific promotion.

Keep this OneDrive development tree public or synthetic. Never inspect private research, follow links to private
workspaces, submit structures to a provider or place private paths in prompts, logs, tests or commits.
Keep agents out of confidential execution. Git exclusions and role instructions are not security boundaries.

Separate observations, assumptions, predictions, hypotheses, planned work and completed commands in each handoff.
Preserve input hashes, environment versions, failures, controls and output locations. Stop on chemical ambiguity,
access failures or unsupported scope. Escalate to the lead and researcher instead of silently repairing inputs.

The approved Windows RDKit environment is separate. Only synthetic descriptor verification was authorized here.
Keep docking, BBB model installation and evaluation, coordinate downloads and production studies pending fresh
approval. Never treat format checks or synthetic descriptor checks as scientific validation.
