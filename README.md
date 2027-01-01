# Reusable AI SDLC toolkit

Copy this directory into a repository to adopt a shared workflow for planning, implementing, reviewing, testing, and releasing changes. The core works with the repository's existing tools and checks. Select technology packs and tool adapters as needed.

## Optional LLM wiki skill

Copy the complete [sdlc-wiki skill](skills/sdlc-wiki/SKILL.md) to a supported project skill directory such as `.agents/skills/sdlc-wiki/`. Record the reviewed revision, destination and brief policy in the [profile](profile-template.md). Context rechecks a recurring answer and Lint reports drift. Both are read-only. Learn updates verified answers on request or under standing permission. Every use ends with a one-line change summary or a brief reason for no change.

To enable automatic upkeep, adapt this instruction in the consuming repository's shared agent instructions.

> Before finishing edits that change a decision, workflow, regression lesson or cited evidence, use sdlc-wiki to check and update affected briefs in the approved wiki directory. Apply the privacy checklist before writing public text and review the final diff before publication. Skip uncertain claims and unchanged answers. Respect read-only tasks. Report the wiki outcome in one short line. This authorizes local edits only.

The skill also works directly from source documents without a wiki.

Before adopting it, run the disposable example in the skill. Check whether a fresh lookup with the brief saves effort over reading the same sources directly. Keep project facts, private material and authorization rules in the consuming repository.

## Quick start

1. Copy this entire directory, including its [license](LICENSE), to `docs/ai-sdlc/` at a reviewed source revision. The toolkit's relative links also work if you choose another location.
2. Copy [the profile template](profile-template.md) to `docs/ai-sdlc-profile.md` and fill in the repository's owners, check commands, and policy links. Select only the packs and adapters you use, such as the [Expo release pack](packs/expo/README.md) for a mobile app. A core-only project can leave both lists empty.
3. Add the following to your existing agent instructions, such as a root `AGENTS.md`. Adjust the paths if you chose a different location. Keep essential local rules in those instructions.

   ```markdown
   ## Development workflow

   Read [the AI SDLC core](docs/ai-sdlc/core-workflows.md) and
   [the repository profile](docs/ai-sdlc-profile.md) before planning a change.
   Use the profile's check commands and load the pack or adapter guidance
   when its trigger applies.
   ```

4. From a clean checkout, confirm the agent reads the instructions and run a real check from the profile. See the [import and update procedure](composition-and-distribution.md) for checks that apply when you add integrations.

## Shipping an Expo app

The [Expo release pack](packs/expo/README.md) is for teams that build an Expo app with EAS and release it through the App Store or Google Play. It includes a release workflow, a catalog of failures that tests miss, a checker for release settings, and a hook that reminds a coding agent to leave builds and store submissions to a person. A person still starts each release and tests it on real devices.

Complete the quick start above, then run the checker from the app's root. It needs Node 22 or later, only reads files, and prints what to fix.

```sh
npx expo config --json --type public > /tmp/expo-config.json
node docs/ai-sdlc/packs/expo/scripts/expo-preflight.mjs --config /tmp/expo-config.json
```

Then follow [Set it up](packs/expo/README.md#set-it-up) to add the CI workflow, the agent hook, and the release record.

## Toolkit contents

| Layer | Owns | Example |
| --- | --- | --- |
| [Portable core](core-workflows.md) | How to plan, implement, review, threat-model, verify, release, and recover | A fresh reviewer checks every significant phase, against the exact candidate and acceptance criteria |
| [Subagent orchestration](subagent-orchestration.md) | When to add subagents and how to brief them, using five research-backed patterns | A read-only verifier in a fresh context checks the builder's candidate, and parallel lanes never write the same path |
| [Test-driven development and regressions](testing-and-regressions.md) | How to prove changed behavior, keep tests focused, and prevent repeat bugs | Extend a nearby regression test and show it fails on the baseline and passes with the fix |
| [Technology packs](packs-and-adapters.md#technology-packs) | Guidance for validating a stack or capability | A Postgres pack covers actual runtime roles, upgrade migrations, and restore verification |
| [Expo release pack](packs/expo/README.md) | How to check, build, test, release, and recover an Expo app that uses EAS | Run the preflight checker before a cloud build, and record device results before a rollout |
| [Tool adapters](packs-and-adapters.md#tool-adapters) | How to connect the workflow to a specific tool | Codex instruction files, independent reviewer roles, or a required CI check |
| [Repository profile template](profile-template.md) | A place to map the shared workflow to local rules, checks, owners, and tools | Name the test command and who owns its result |
| [Import and update procedure](composition-and-distribution.md) | How to copy, pin, override, update, and verify the toolkit | Review an update in a PR and run the affected local checks |
| [Worked CLI example](examples/linecount/README.md) | A runnable example with a filled profile, a routine fix, and a significant change | Follow the review and gate decisions for a new output format |

The core covers [gate decisions and exceptions](core-workflows.md#gate-decisions-and-exceptions), [coding-agent permissions](core-workflows.md#coding-agent-permissions), and [dependency and vulnerability maintenance](core-workflows.md#dependency-maintenance-and-vulnerability-response).

The toolkit includes Markdown guidance, a standalone Python example, and an Expo release pack with Node scripts that need no packages. The other packs and adapters describe optional integrations that each repository can configure using its own tooling.

### Quick placement rule

- **Core** if it applies to a CLI, a web app, and a service. Example of a shared requirement is recording which exact version a reviewer inspected.
- **Pack** if it applies only after you choose a technology or capability. For example, compare an approved browser capability to Baseline and test the fallback.
- **Adapter** if it depends on a tool's file format, event names, or permissions. For example, map a local end-of-turn hint to Codex `Stop`.
- **Repository profile** if it names a business rule, actual check command, environment, provider account, service limit, legal obligation, or release decision. Keep the filled profile beside the project documentation, outside the copied toolkit.
