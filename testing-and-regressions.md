# Test-driven development and regression prevention

Start with the smallest test that can prove the changed behavior. Prefer extending a useful existing test to creating another one. Keep tests that catch distinct failures readers, callers, or operators would care about.

## Develop one behavior at a time

1. **Name the outcome.** Describe the caller, the input or failure condition, and the visible or stored result. For a fix, reproduce the reported symptom with a small safe fixture. Check nearby tests and known pitfalls before adding coverage.
2. **See the right failure.** Add a case or strengthen an existing assertion and run the focused check against the behavior before the fix. Confirm the expected assertion fails because the behavior is missing or wrong. A broken fixture, import error, or unrelated test failure is missing evidence. If implementation already started, use the same check on the baseline where feasible.
3. **Make the smallest coherent change.** Work through the normal entry point and reuse existing validation, state handling, and fixtures where they fit. Change enough to enforce the rule for all affected callers. Introduce a new helper or abstraction when it removes proven duplication or gives an existing boundary a clearer owner.
4. **Run the same check again.** Confirm it passes with the fix. Run neighboring checks for affected callers, old data, and relevant failure paths. Refactor after the checks pass, then rerun the affected suite using the same assertions.

For a pure refactor or copy edit with stable behavior, use applicable existing checks. Some faults need an isolated rehearsal, device check, or controlled trace before a faithful automated reproduction is possible. Capture the best before-and-after evidence available, link the remaining gap, and assign an owner for follow-up when the risk warrants it. Apply the repository's normal gate rules to missing required evidence. [Gate decisions](core-workflows.md#gate-decisions-and-exceptions)

## Decide whether a test earns its place

| Situation | Default choice |
| --- | --- |
| An existing test already fails for the right reason | Fix the behavior and keep that test. Verify the failure on the baseline and the pass on the candidate. |
| A nearby test covers the same rule but misses the reported input or result | Add a named input row or strengthen a single assertion. Use a separate test when the failure needs different setup, timing, or cleanup. |
| A distinct failure can slip through the existing suite | Add one focused check at the lowest layer that still reproduces it. Use a unit test for a pure rule, integration for permissions or transactions, and a browser or system test when the lifecycle or wiring is part of the failure. |
| A fast test and a higher-level test overlap | Keep both when they protect different guarantees. For example, a unit test proves a merge rule while a browser test proves a saved draft survives an offline reload. Give each its own reason to fail. |
| A requirement is open, subjective, or tied to a live environment | Use a fixed fixture for the decided contract. Record the remaining judgment or live rehearsal with its own evidence and owner. Confirm the policy or threshold before asserting it as required behavior. |

Use fixed inputs, controlled clocks and provider replies, and explicit ordering for concurrent actions. Assert outcomes the caller or operator can observe. Choose a representative value for each distinct rule or boundary. Add a limit or error variant when behavior changes there. Keep fixture setup small enough to explain why the assertion matters. Compare the risk a test covers with its maintenance, runtime, and flake cost. Coverage percentages can point to gaps for review.

Put fast regression checks in the existing routine suite for the affected area. Run slower boundary checks when that boundary changes and at the relevant release gate. Use existing runner commands and CI jobs where they fit. A rare test can still be important when it is the only check that exercises a serious failure.

When changing a suite, remove or consolidate a check if its contract moved, equivalent coverage survives, or it no longer protects supported behavior. Explain which check still owns the behavior and run it after the change. Preserve separate access, durability, compatibility, and recovery evidence when those guarantees can fail independently. If a flaky check covers an important guarantee, control its source of nondeterminism or record a bounded repair plan under local policy.

## Turn bug fixes into lasting safeguards

For each bug fix, leave a short record in the issue or change description. Use links and a few lines of evidence.

```text
Symptom and smallest safe reproduction
Violated rule and why the previous check missed it
Test ID or existing test changed, with baseline and fixed result
Prevention and durable documentation link, if needed
```

If an existing test already catches the bug, link it. If the old behavior cannot be reproduced in code, record the verified manual result and what would make automation possible. Keep sensitive inputs out of shared evidence.

When a mistake repeats, can affect other workflows, or has a high impact, turn the lesson into a rule beside the contract, existing pitfalls, or coding conventions. State the trigger, the behavior to preserve, and the check that catches it. Point to the test and issue so future work can reuse the fixture and evidence. Add a short agent instruction only when the rule needs to apply across tasks. When the same invalid state can enter through several paths, prefer enforcing the rule at a shared boundary and testing that boundary through a real caller.

For example, if a response for an older save discarded newer typing, hold that response in the existing sync fixture, type a distinct edit, and assert the newer edit survives. Record the rule that an acknowledgment may advance only the operation it acknowledges. Add another layer only if it protects an independent guarantee such as recovery after a browser restart.

## Review the change

- Can the reviewer name the user-visible outcome and the regression this test would catch? Does baseline evidence show the right assertion failed?
- Was the nearest useful test extended where possible? Do any new cases protect distinct rules, states, or boundaries?
- Is the production diff small enough to explain, with shared rules enforced in one place and unrelated cleanup left to its own change?
- Are the before-and-after result, known pitfalls, and remaining evidence gaps easy to find?

[Portable core](core-workflows.md) · [Runnable regression example](examples/linecount/README.md)
