# Importing and updating the toolkit

Start by copying this Markdown directory into the consuming repo and recording its source revision in the [repository profile](profile-template.md). Copy approved skill folders separately if you adopt them. Local copies make onboarding and upgrades visible as ordinary diffs and keep core guidance available offline. Reuse executable workflows remotely when the benefit is clear and the consumer can pin and test the dependency.

## Distribution choices

| Method | Good for | Tradeoff and adoption order |
| --- | --- | --- |
| **Versioned local copy** | Core workflow docs, context fragments, standalone skills, starter checks and templates | Easy to inspect and use offline. The consumer needs an explicit update and local edits can create drift. Use this first |
| **Pinned reusable CI workflow** | Shared jobs that run the same way across repos, such as a selected runtime's install and test steps | Central maintenance adds a remote execution dependency. Keep local triggers, named inputs, permissions and status aggregation. Pin the trusted revision before reuse. [GitHub reusable workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) |
| **Installable agent plugin** | A stable set of skills or connectors that people repeatedly install across projects | Convenient discovery, with host support and trust differences to verify. Bundle only what the plugin needs. Keep product instructions and deployment config in the consumer. Start with skills and add hook distribution only if useful. [Plugin packaging](https://developers.openai.com/plugins/build/plugins) · [Hook trust](https://learn.chatgpt.com/docs/hooks) |
| **Starter repository template** | Creating a new repo with a common baseline | Fast for greenfield projects. Each generated repo needs its own update path, and the template can overfit a single stack. Consider it once two different consumers prove the layout |

## Import procedure

1. **Choose the layer and version.** Pick the core, technology packs, and tool adapters needed for the project. Use the runtime version and feature scope the repo actually has. Review the relevant licenses and the exact source for upstream skills or scripts. Record their provenance and use the upstream package or install reference where copying and redistributing would require additional licensing decisions.
2. **Keep the local rules explicit.** Compose the required contract and key checks into the native `AGENTS.md` or the consumer's equivalent. Record [coding-agent permissions](core-workflows.md#coding-agent-permissions) and approval owners in the local profile. Link optional references and write scoped instructions for technology-specific areas. Markdown links supply pointers for an agent to read. They do not splice remote files into the instruction chain. Use a supported skill location for any chosen `SKILL.md`. [Codex project instruction discovery](https://learn.chatgpt.com/docs/agent-configuration/agents-md) · [Skill locations](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills)
3. **Wire the actual checks.** Map reusable gate names to checked-in commands and fixtures. Give each check one owner, especially if several packs propose similar checks. In CI, use fixed checked-in entry points or constrained inputs, and explicitly pass only the secrets a trusted job needs. Keep production credentials, release approvals, schedules, and permissions in the consuming project or deployment system.
4. **Enable executable integrations as separate changes.** Treat hook handlers, CI definitions, installers and MCP configurations as executable changes with permissions. Start with an advisory local hook if it helps. Verify trust and runtime behavior rather than assuming a copied config has fired. Keep a stable required check in CI and preserve the same essential verification path for contributors who use different editors.
5. **Verify the assembled profile.** From a clean checkout, confirm the right instruction files and skill triggers, run a routine task and a significant phase, exercise a relevant positive and negative check, and record the assembled versions. Confirm optional missing tools produce a clear skip or fallback for development. Missing required evidence remains visible at the relevant gate.

### What to record in the consuming repo

The [profile template](profile-template.md) provides a place to record the initial import. Add fields as needed to track more layers or integrations.

| Field | Example or rule |
| --- | --- |
| Layer ID and version | `core`, `web-platform`, `postgres`, `codex`, or another selected pack or adapter, with a version and exact source revision |
| Source and destination | Source repository and path. Local installed path or remote workflow ref. Keep each copied skill folder together with its references |
| Runtime range and trigger | Supported framework, database, OS, CLI, or CI versions and the conditions that make this optional or required |
| Local check binding | Which existing script or check ID the layer calls, its fixture scope, and the result used as evidence |
| Local override and ownership | What differs from the upstream default, the reason, owning maintainer, and how to verify the override |
| Last verified import | Consumer revision, verified surfaces, and any known disabled or deferred hooks and checks. Store references to credentials only, such as approved secret names |

The documented composition rule is core defaults, then selected pack guidance, then project decisions within the project's scope. Resolve contradictions in the assembled files before adoption. Native instruction precedence, sandbox limits, and organization policy still apply. Keep the core independent of runtimes and providers. Packs can rely on the core and their declared prerequisites. Avoid dependencies on a specific consumer app.

## Updating and handling edge cases

| Situation | Expected behavior |
| --- | --- |
| New pack version changes a command, path, hook, or output contract | Review a version update in a consumer PR. Preserve project overrides or flag conflicts, run the affected checks, and record the new pin. Roll back by restoring the prior pin and consumer-side changes |
| Two packs want to format the same files or hooks run at overlapping scopes | Name one formatter or handler owner for the relevant paths. Test a single event and confirm it produces one actionable result. Use scoped guidance for genuinely distinct packages |
| A local hook is untrusted, missing a runtime, or unavailable in another client | Provide a clear local fallback. CI and review still surface the shared evidence needed for the gate. Avoid presenting a hook skip as a successful check |
| A referenced skill moves upstream or conflicts with the locally selected version | Use reviewed pins, update one dependency at a time, and verify command, files, and guidance in the consuming repo. Keep the project's essential policy in its own instructions |
| A PR changes workflow code, or a scheduled agent proposes an operational change | Run fork PR jobs with constrained permissions. Keep the ordinary digest read-only. Use an explicitly authorized path in the consumer for deployments, messages, data mutations, or other external actions. [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use) |
| Git hooks or pull request checks skip a path, a schedule misses a run, or a job is cancelled | A stable required check distinguishes intentional skips from failures or missing evidence. Scheduled jobs report their last success and have a way to catch up or trigger a reviewed manual run |

## Verify the import

1. Follow the [quick start](README.md#quick-start) in a clean checkout. Confirm that the root instructions lead to the shared core and the local profile, and that links within the toolkit resolve from its installed location.
2. Try a routine change using an existing check command. For a significant change, confirm the review record identifies the baseline, candidate, result, and any missing evidence.
3. If the project uses packs or adapters, check that their trigger activates the intended local checks. Record an unavailable optional integration as skipped. For missing required evidence, verify the outcome against the [gate decision rules](core-workflows.md#gate-decisions-and-exceptions). If the project enables coding-agent tools, verify allowed and restricted actions with a fixture or sandbox.
4. During an update, verify that the local profile and documented overrides still align with the new core. Test the import in repositories with different stacks before distributing executable CI workflows or plugin bundles.
