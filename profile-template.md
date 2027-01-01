# Repository AI SDLC profile

Copy this template outside the shared toolkit. Replace the prompts with local paths, commands, owners, and risk decisions. Omit sections that do not apply. For a small repository, start with the baseline information and one verification command.

## Baseline

| Field | Local value |
| --- | --- |
| Maintainer and decision owner | Team or role responsible for policy and exceptions |
| Optional SDLC wiki | Skill source and revision, installed path, approved brief location, visibility, on-request or standing permission, editing triggers, privacy checklist, stale-source check and one-line outcome |
| Toolkit import | Source URL and exact revision, installed path, and last verification date |
| Agent instructions | Path to the root instruction file and any scoped instructions |
| Project policy | Links to conventions, acceptance criteria, or other rules that govern changes |

## Verification and review

| Gate | When it applies | Command or evidence | Owner |
| --- | --- | --- | --- |
| Routine change | Changes to the main package | Existing test command, working directory, and fixture or setup requirements | Owning team |
| Significant change | Changes that affect a public contract, durable data, access, or rollout | Local review location, exact candidate, required checks, and finding dispositions | Reviewer and decision owner |
| Trust boundary | Changes to access or data flow | Threat model or risk record, and tests for allowed and denied behavior | Boundary owner |
| Release and recovery | Where a release or deployment applies | Tested artifact, verification, approval, and rollback or recovery procedure | Release owner |

Record which gates are required and when. Link the policy for pre-existing failures, the independent human review path if allowed, and the place to record gate decisions and exceptions. Name who can approve an exception and which requirements cannot be waived.

For [test-driven development and regression fixes](testing-and-regressions.md), link the existing suites and their focused commands. Name where maintainers record common pitfalls and link back to the check that prevents each one.

## Coding-agent permissions

| Field | Local value |
| --- | --- |
| Allowed tools and environments | Repositories, paths, services, and operations agents may access for implementation, review, or scheduled jobs |
| Data and credentials | Allowed data and destinations, fixture rules, and approved credential references. Keep credential values out of this profile |
| Subagent orchestration | Allowed [patterns](subagent-orchestration.md), caps on parallel agents, attempts and review rounds, write scope for each lane, and models available for a council |
| Actions requiring human approval | Protected actions, who can approve each one, and where authorization is checked and recorded |

## Dependency and vulnerability maintenance

| Field | Local value |
| --- | --- |
| Dependency additions and updates | Inventory or lockfiles, advisory sources, review owner and cadence, and commands for affected checks |
| Vulnerability response | Reporting channel, triage owner and backup, escalation policy, and where fixes or mitigations are tracked |
| Fix or mitigation verification | Evidence that the fix works and the fixed version is available or deployed, or that the mitigation is active and effective. For packages or binaries, record install checks, distribution targets, artifact verification, and recovery options |

## Optional packs and adapters

List only the items you use from the toolkit's pack and adapter catalog. Record each external dependency's version or source revision, and reference any required environment setup without storing credential values.

| Pack or adapter | Scope and trigger | Local instructions or check binding | Required or optional |
| --- | --- | --- | --- |
| Name | Affected paths or workflows | Command, instructions, or integration path | Required gate or local fallback |

## Local overrides

For each override, record the shared guidance it changes, the reason, the owner, and how to verify it after a toolkit update.
