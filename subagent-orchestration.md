# Subagent orchestration

Start every task in one agent thread. Add subagents only when one of the five patterns below fits the task, because each pattern helps under a specific condition and costs more runs, context, and integration work everywhere else. The patterns follow Google Cloud's summary of agent orchestration research [[1]](#references). Each row cites the studies behind it. Combine patterns where their conditions overlap, and record the ones a repository allows in its [profile](profile-template.md#coding-agent-permissions).

## Choose a pattern

| Pattern | Use it when | Skip it when | Evidence |
| --- | --- | --- | --- |
| **Separate builder and verifier** | A change is significant under the [core gates](core-workflows.md#gate-decisions-and-exceptions). One agent implements the phase. A fresh, read-only agent checks the exact candidate against the acceptance checks | The change is small, or a focused test already gives the builder direct feedback | Models rarely fix their own reasoning without outside feedback [[2]](#references), and model judges favor their own output [[3]](#references) |
| **Split work into lanes** | The task divides into parts that touch disjoint paths, such as `app/`, `server/`, and `docs/`. Give each lane its own agent and write scope, then have one integrator check the parts together | The parts share files or interfaces, each step depends on the last, or the task is a small bug fix | Two agents building features in the same code succeeded about 30% less often than one agent doing both [[4]](#references). Coordinated agents scored about 81% higher than one agent on a divisible finance task, but every multi-agent setup scored 39% to 70% lower on a sequential planning task [[5]](#references). Orchestration mattered more on long tasks than on short ones [[6]](#references) |
| **Best of N** | An automatic check can rank the attempts, such as a test suite, a benchmark, or an eval. Run N attempts in separate worktrees and keep the one that scores best on the same check | No automatic check exists. Choosing by vote or by a model's preference stops improving as N grows | Generating many programs and filtering them by execution made contest-level code generation work [[7]](#references). With an automatic check, solved GitHub issues rose from 15.9% with one attempt to 56% with 250 attempts, while voting and reward models plateaued [[8]](#references) |
| **Council of models** | The choice has no objective test, such as an architecture, an API shape, or a visual design. Ask several different models for independent proposals, have fresh judges score them with the model names hidden, then merge the strongest ideas | One model family is available, or a test could decide the question instead | Layering answers from several models beat a single frontier model on a chat benchmark [[9]](#references). A panel of diverse model judges tracked human ratings better than one large judge, at lower cost [[10]](#references) |
| **Team of reviewers** | A large or high-risk candidate is ready for cumulative review. Run read-only reviewers in parallel, each with one focus, such as correctness, edge cases, simplicity, user experience, or STRIDE | The phase has one clear risk that a single verifier covers | Human inspectors who each hunted one class of defect found about 35% more defects than teams sharing a general checklist [[11]](#references). Judge panels with distinct roles agreed with people more often than panels that shared one role [[12]](#references) |

### Selection order

1. Use a single thread for routine changes.
2. For a significant change, add a builder and verifier.
3. If the work splits into disjoint paths, run lanes with one integrator.
4. If an automatic check can rank attempts, use best of N. If the choice has no such check, use a council of models.
5. Before merging a large or high-risk change, run a team of reviewers on the integrated candidate.

Set caps in the profile for parallel agents, attempts, and review rounds. Stop a review loop when a round finds no blocker, and send repeat blockers to the decision owner instead of starting another round.

## Brief every subagent

Each subagent starts from a fresh context and knows only its brief. Use the [smallest useful context handoff](core-workflows.md#smallest-useful-context-handoff), then add the lines for its pattern.

```text
Role and pattern: builder, verifier, lane, attempt, proposer, judge, or reviewer
Write scope: paths it may change, or read-only
Baseline and exact candidate, or the worktree it owns
Acceptance checks and the commands that decide them
Focus: the one risk, lane, or question it answers
Report: each finding's trigger, impact, location, and evidence, plus any check it could not run
```

| Pattern | Extra rules |
| --- | --- |
| **Builder and verifier** | The verifier is read-only and never sees the builder's reasoning, only the request, the candidate, and the checks. The builder fixes blockers, and a fresh verifier rechecks the new candidate |
| **Lanes** | Lanes never write the same path. Agree on any shared interface before the lanes start. The integrator runs the full suite on the combined candidate |
| **Best of N** | Every attempt gets the same brief, baseline, and check. Record each score and keep only the winner's diff |
| **Council** | Proposers work independently. Judges see anonymized proposals and score them against the same criteria before anyone merges ideas |
| **Team of reviewers** | Reviewers are read-only and each owns one focus. Deduplicate findings, fix blockers, and rerun only the reviewers whose focus the fix touched |

Keep subagent permissions at or below the [coding-agent permissions](core-workflows.md#coding-agent-permissions) for their role. Reviewers, verifiers, and judges stay read-only. Treat a subagent's report as evidence to verify, not as authority to act. Record which pattern ran, the candidate each subagent saw, and its result in the phase or cumulative review record.

## References

1. Google Cloud. "5 agent orchestration patterns backed by research." Post on X, 19 November 2026. [x.com/googlecloud/status/2123428849262248255](https://x.com/googlecloud/status/2123428849262248255). Republished by Google Cloud at [dev.to/googlecloud](https://dev.to/googlecloud/5-agent-orchestration-patterns-backed-by-research-2l43).
2. Huang, J., Chen, X., Mishra, S., Zheng, H. S., Yu, A. W., Song, X., and Zhou, D. "Large Language Models Cannot Self-Correct Reasoning Yet." 2023. [arXiv:2310.01798](https://arxiv.org/abs/2310.01798).
3. Panickssery, A., Bowman, S. R., and Feng, S. "LLM Evaluators Recognize and Favor Their Own Generations." 2024. [arXiv:2404.13076](https://arxiv.org/abs/2404.13076).
4. Khatua, A., Zhu, H., Tran, P., et al. "CooperBench: Why Coding Agents Cannot be Your Teammates Yet." 2026. [arXiv:2601.13295](https://arxiv.org/abs/2601.13295).
5. Kim, Y., Gu, K., Park, C., et al. "Towards a Science of Scaling Agent Systems." 2025, revised 2026. [arXiv:2512.08296](https://arxiv.org/abs/2512.08296). Journal version: [doi:10.1038/s42256-026-01268-y](https://doi.org/10.1038/s42256-026-01268-y). Summary: Google Research, ["Towards a science of scaling agent systems"](https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/), January 2026.
6. Li, H., Li, H., Jiang, Z., and Lou, Y. "When Sub-Agents Work in Parallel: The Promises and Pitfalls of Dynamic Concurrency in Long-Horizon Coding Tasks." 2026. [arXiv:2610.10263](https://arxiv.org/abs/2610.10263).
7. Li, Y., Choi, D., Chung, J., et al. "Competition-Level Code Generation with AlphaCode." 2022. [arXiv:2203.07814](https://arxiv.org/abs/2203.07814).
8. Brown, B., Juravsky, J., Ehrlich, R., Clark, R., Le, Q. V., Ré, C., and Mirhoseini, A. "Large Language Monkeys: Scaling Inference Compute with Repeated Sampling." 2024. [arXiv:2407.21787](https://arxiv.org/abs/2407.21787).
9. Wang, J., Wang, J., Athiwaratkun, B., Zhang, C., and Zou, J. "Mixture-of-Agents Enhances Large Language Model Capabilities." 2024. [arXiv:2406.04692](https://arxiv.org/abs/2406.04692).
10. Verga, P., Hofstätter, S., Althammer, S., et al. "Replacing Judges with Juries: Evaluating LLM Generations with a Panel of Diverse Models." 2024. [arXiv:2404.18796](https://arxiv.org/abs/2404.18796).
11. Porter, A. A., Votta, L. G., and Basili, V. R. "Comparing Detection Methods for Software Requirements Inspections: A Replicated Experiment." IEEE Transactions on Software Engineering 21(6), 1995. [doi:10.1109/32.391380](https://doi.org/10.1109/32.391380).
12. Chan, C.-M., Chen, W., Su, Y., et al. "ChatEval: Towards Better LLM-based Evaluators through Multi-Agent Debate." 2023. [arXiv:2308.07201](https://arxiv.org/abs/2308.07201).
