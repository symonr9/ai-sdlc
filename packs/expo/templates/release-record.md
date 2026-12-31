# Release record

Copy this file for each release candidate, and keep the open copy outside the checkout, such as in a release issue. A new file in the checkout stops a build that requires a clean commit. Leave a field as "not run" until there is evidence for it.

## Candidate

| Field | Value |
| --- | --- |
| Version and commit | |
| CI result for that exact commit | Link |
| Independent review of the integrated candidate | Link, reviewer, and open findings |
| Build IDs and native build numbers | iOS, Android |
| Build profile, EAS image, and Node version | |
| Change type | New binary, or over-the-air update with its channel, runtime version, and update group ID |
| Previous release to compare against | Version, commit, and build numbers |
| Who approved the build, the submission, and the rollout | |

## Device results

Use **passed**, **failed**, **blocked**, or **not run**. An empty cell means not run. Record iOS and Android separately, because a pass on one says nothing about the other. Keep each case ID stable so that old results stay readable.

| ID | Case | Expected result | iOS (device, OS, build) | Android (device, OS, build) |
| --- | --- | --- | --- | --- |
| INS-01 | Install clean, finish setup, force-quit, and reopen | The app opens and keeps every choice | not run | not run |
| INS-02 | Fill the last public release with data, then install the candidate over it | Migrations finish once and all data is still there, including photos and files | not run | not run |
| INS-03 | Send the app to the background during the first launch, then return | No crash and no stuck splash screen | not run | not run |
| PRM-01 | Allow, deny, and permanently block each permission the app asks for | A denied prompt can be retried, and a blocked one leads to system Settings | not run | not run |
| NOT-01 | Receive a notification, then tap it with the app closed, open, and locked | One notification arrives, and it opens the right screen | not run | not run |
| LNK-01 | Open deep links and launcher shortcuts from a cold and a warm start | Each opens its screen once and does not replay later | not run | not run |
| OFF-01 | Use the main workflow in airplane mode, then restart | Work is saved, or the app says clearly that it was not | not run | not run |
| BGD-01 | Leave background work pending, force-quit, and reopen | The app catches up in the foreground without duplicates | not run | not run |
| IAP-01 | Buy, cancel, restore, and refund with store test accounts | Access matches what the store says | not run | not run |
| REC-01 | Back up and restore, or sign in on a second device | All data returns, and a failed restore leaves the old data intact | not run | not run |
| A11Y-01 | Finish the main workflow with a screen reader and the largest text size | Every control is reachable and readable | not run | not run |

Remove the cases that do not apply, and add one for each native feature the app ships, such as widgets, a watch app, or the camera.

## Decision

| Field | Value |
| --- | --- |
| Gate decision | Passed, Failed, Pending, or Exception approved, as the [core](../../../core-workflows.md#gate-decisions-and-exceptions) defines them |
| Exceptions | For each failed, blocked, or not-run required case: approver, reason, accepted risk, evidence, follow-up owner, and expiry |
| Security and data checks on the release build | Permissions, entitlements, and stored data match what was reviewed |
| Release decision, person, and date | |
| Rollout stages and dates | |
| Signals that stop the rollout | Crash rate, startup failures, or support reports, with the threshold for each |
| Recovery | The exact action from the release workflow, and who takes it |
| Check of the public version | Installed or updated from the store, with device and result |
| Outcome | Fully released, halted, or replaced, with the date |
