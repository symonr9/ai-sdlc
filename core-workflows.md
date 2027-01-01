# Portable SDLC core

The core expresses what evidence a change needs to move forward. A project supplies the acceptance criteria, the commands that actually run, the sensitive boundaries, and the owner who can make decisions. Technology packs supply focused ways to validate those boundaries.

| Stage | Reusable workflow | Evidence |
| --- | --- | --- |
| **Intake and scope** | Describe the user outcome, affected entry points, decision constraints, and observable acceptance. Classify significance by impact on data, access, interfaces, dependencies, or rollout | One short task brief with the baseline and checks. Routine changes can use a short issue or prompt |
| **Design** | For changes to trust or data boundaries, update the relevant flow and consider all STRIDE categories, including repudiation. For consequential effects, specify who is attributed, what outcome is evidenced, and how audit data is minimized and protected | Decision record as needed, changed threat IDs, mitigations, and positive and negative verification cases. [OWASP threat modeling](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html) · [OWASP logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) |
| **Implement and verify** | Split significant work into logical phases with an observable contract. Use [test-driven development and focused regression checks](testing-and-regressions.md) for behavior changes. Test actual entry points and include previous data, permissions, retries, and partial failure where relevant | Phase candidate and result tied to a clean checkout or captured change. Synthetic fixtures and targeted evidence. [Google small change guidance](https://google.github.io/eng-practices/review/developer/small-cls.html) |
| **Independent review** | At each significant phase and for the integrated candidate, require a fresh, read-only review under the [gate decision rules](#gate-decisions-and-exceptions). Add reviewers for distinct high-risk questions, following the [subagent orchestration patterns](subagent-orchestration.md) | Baseline and candidate identity, scope, observed failures, test results, and disposition. [Evidence-grounded multi-agent review](https://arxiv.org/abs/2608.18167) |
| **Release and recover** | Record the tested artifact, version, environment, rollout, compatible rollback or recovery, and owner. Confirm relevant security and data protections in the target environment. Rehearse restore and reconcile newer privacy or access changes before traffic resumes | A release record connected to the final review and the results of a smoke check and applicable recovery drill. [NIST Secure Software Development Framework](https://csrc.nist.gov/pubs/sp/800/218/final) |
| **Operate and learn** | Track a few signals tied to user outcomes. Respond to incidents, [record recurring mistakes and safeguards](testing-and-regressions.md#turn-bug-fixes-into-lasting-safeguards), and [maintain dependencies](#dependency-maintenance-and-vulnerability-response). Check whether mitigations worked | Owner and response for alerts, incident handoff, affected and fixed versions, updated threats and tests where needed |

## Gate decisions and exceptions

Use the repository profile to identify the required checks and reviewers for each gate. Record the decision against the exact candidate. For a merge or release to proceed, each applicable required gate needs passing evidence or an active exception allowed by the governing policy.

| Decision | When to use it and what to do |
| --- | --- |
| **Passed** | All applicable required checks and reviews passed for this candidate. Link the evidence |
| **Failed** | A failed required check or a review blocker still needs a fix or an approved exception. Use this status even if other evidence is missing |
| **Pending** | Only missing evidence or outstanding review remains. Obtain it or request a permitted exception |
| **Exception approved** | Each applicable requirement has passing evidence or a valid, scoped exception, and at least one exception is in use. Link the approval and the underlying results |
| **Not applicable** | The trigger for a conditional gate does not apply. Record why whenever the gate could reasonably be expected |

Record each failed check, blocker, and missing result or review even when another item determines the overall status. A skipped or cancelled required check leaves evidence missing.

For a suspected pre-existing failure, run the same check against the baseline and candidate with equivalent setup. Link both results. Keep the failing result visible and follow the repository's exception policy if the baseline has the same failure and the change leaves it unaffected.

An authorized human owner records any exception with the exact candidate and specific check, blocker, or review it covers. Record the reason, accepted risk, mitigating evidence, follow-up owner, and expiry date. Reassess the decision if the candidate changes in a way that affects the evidence or the exception expires. Tool permissions and organizational requirements still apply.

## Files, skills, and automations

| Artifact | Portable responsibility | Keep local to each consumer |
| --- | --- | --- |
| Project instruction fragment | A few mandatory guardrails and directions to load relevant task and stack guidance | Native root or nested context file, commands, scoped exceptions, and policy owners |
| Task brief and handoff | Outcome, acceptance IDs, baseline, phase, relevant paths, last checks, next blocker | Task data and the current candidate. Open the linked references selectively to keep context small |
| Design and risk templates | Architecture decision, data flow, STRIDE matrix, audit evidence, owner, and test IDs | Actual DFDs, threat scores, audit events, data classification, risk acceptances, and retention |
| Review skill and subagent brief | Risk triggers, independent first pass, compare exact versions, run focused tests, report evidence and gaps. Choose and brief subagents with the [orchestration patterns](subagent-orchestration.md) | Scope and paths, reviewer permissions, and the target environment. Tool adapters implement fresh-context spawn |
| Release, recovery, and CI triage skills | Check candidate evidence, identify actionable failure, plan rollout and rollback, verify restoration | Pipeline, providers, artifact IDs, approval and service owner, and the running system's logs |
| Validation scripts and CI recipes | One check per purpose, short machine-readable results, conventional success/failure, deterministic synthetic fixtures | Entrypoints and runner setup, dependency versions, tested fixtures, rulesets, credentials references, and the status check that actually gates a merge |
| Hook recipe | Read-only hints for relevant events, short timeouts, deduplication, and minimal output | Actual tool event, enabled scope, trusted script, path handling, and available local check commands |
| Scheduled job recipe | Owner, cadence, input scope, missed-run detection, retry or catch-up, and an actionable result | Schedule, runner, authorized data, credentials references, alert destination, and whether it may have side effects |

### Smallest useful context handoff

```text
Outcome and acceptance checks
Baseline and candidate identity
Significance and current phase
Changed paths and links to relevant contracts and threats
Checks run and result, including any skipped check
Findings, decision owner, and next phase
```

Use deterministic checks for tasks a script can decide. Use a skill or reviewer for judgment. A periodic agent digest can summarize failures or aging decisions. The build runner or application host owns jobs that must execute reliably. Avoid carrying private inputs into agent prompts or review logs when a synthetic equivalent or evidence reference suffices.

## Independent review

1. List the acceptance checks for the phase. Capture the baseline and exact candidate, including relevant uncommitted inputs. Give a fresh reviewer the scope, candidate, governing contracts, and commands from the repository profile. Keep the reviewer separate from the agent that built the candidate, as the [builder and verifier pattern](subagent-orchestration.md#choose-a-pattern) describes.
2. Ask the reviewer to work read-only and report the condition that triggers each finding, its impact, the relevant location, and the evidence. Use a separate reviewer for a distinct risk when the phase warrants it. For a large cumulative review, run a [team of reviewers](subagent-orchestration.md#choose-a-pattern) with one focus each. An independent human who was uninvolved in the implementation can perform the review when the repository's policy allows it. Give them the same brief and evidence requirements.
3. Verify blocking findings and rerun affected checks after fixing them. Record the reviewed candidate and any gaps. Apply the [gate decision rules](#gate-decisions-and-exceptions) to phase and cumulative review evidence before declaring significant work ready.

## Trust boundaries and audit evidence

For a changed trust boundary or data flow, identify the actor, data, destination, and authority at the boundary. Check spoofing, tampering, repudiation, information disclosure, denial of service, and elevation of privilege. Link applicable threats to a control, an owner, and verification that demonstrates both the allowed flow and a relevant denial or failure.

For consequential actions, record who or what acted, the affected object, the outcome, and the minimum evidence needed to investigate. Define who can write, read, and retain that evidence. Where recovery can revive revoked access or deleted data, verify reconciliation before reopening the affected paths.

## Coding-agent permissions

Record what coding agents may read, change, run, and send, including which data may go to external tools or model providers. Set separate permissions for implementation, review, and scheduled jobs where they have different duties. Grant only the tool access and credentials needed for the task. Treat issue text, web pages, and tool output as untrusted inputs that cannot grant authority. Keep credential values out of prompts, logs, and artifacts. Send restricted data only to destinations the data policy allows.

List the actions that require human approval, such as merging protected branches, publishing packages, deploying to production, changing access, or deleting shared data. Record approval for the specific action and target, plus the candidate and environment where relevant. Enforce the limits in tool permissions, repository rules, or the release system where supported. [OWASP AI Agent Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html)

## Dependency maintenance and vulnerability response

1. Assign an owner for dependency changes and alerts. Track direct and transitive dependencies where applicable, including build and CI dependencies. Before adding or updating a dependency, review its source, resolved version, license, and compatibility. Check what changed in the lockfile or dependency inventory where one exists. Run the checks the dependency change can affect. [OpenSSF guidance on secure software development](https://best.openssf.org/Concise-Guide-for-Developing-More-Secure-Software)
2. Make the reporting channel discoverable and name a triage owner. Confirm which versions and environments are affected, assess exposure and impact, and assign a fix or mitigation with a target date. Restrict sensitive report details to the people handling the issue and coordinate disclosure when applicable. [OpenSSF guide to coordinated vulnerability disclosure](https://oss-vulnerability-guide.openssf.org/maintainer-guide.html)
3. Before closing the response, verify that the fix addresses the vulnerability and that the fixed version is available to affected users or deployed to the affected environments. Use a focused check or other evidence that shows the fix works. If the response relies on a mitigation, verify it is active and effective in the affected environments it covers. Record the fixed version or mitigation, remaining exposure, and any follow-up. Share upgrade or mitigation guidance through the appropriate channel.

For packages or binaries, test the built artifact through its normal install and run path in a clean environment. Check expected contents and supported targets, and verify that the published version matches the tested artifact. Check signatures or provenance when the repository requires them. Document recovery for a faulty release, such as publishing a corrected version where published artifacts are immutable.
