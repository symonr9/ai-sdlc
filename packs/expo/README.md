# Expo release pack

This pack takes an Expo app from a finished change to a store release, and gives a coding agent a clear stopping point along the way. It comes from shipping a production iOS and Android app with coding agents on Expo SDK 56 through 58. The rules cover what broke there after lint, type checks, and tests had passed.

| Field | Value |
| --- | --- |
| **Scope** | Expo apps built with EAS and released through the App Store and Google Play |
| **Supported versions** | Checked with Expo SDK 58. The failures come from SDK 56 through 58 |
| **Trigger** | A release, or a change to dependencies, app config, config plugins, native modules, build profiles, or on-device data migrations |
| **Prerequisites** | Node 22 or later for the scripts, Git, an app config, and an app linked to EAS with `eas init`. Submitting also needs an Apple Developer and a Google Play account, with store credentials set up as in Expo's [submission guide](https://docs.expo.dev/deploy/submit-to-app-stores/). The CI template assumes npm and GitHub Actions |
| **Skill sources** | None needed |
| **Expected evidence** | Preflight and CI results for the exact commit, and a completed release record for the exact builds |
| **Last checked** | December 31, 2026, against Expo SDK 58 and its current documentation. Check the [Expo docs](https://docs.expo.dev/) for your SDK before relying on a version-specific detail |
| **Out of scope** | App architecture, store listing copy, web hosting, and apps that build native projects without EAS |

## What is in the pack

| File | Use it to |
| --- | --- |
| [Release workflow](release-workflow.md) | Move a candidate through checks, build, device testing, submission, rollout, and recovery |
| [Failure catalog](failure-catalog.md) | Look up a failure that automated checks miss, with its rule and the check that catches it |
| [Preflight checker](scripts/expo-preflight.mjs) | Find release configuration mistakes in seconds, before a cloud build spends 20 minutes finding them |
| [Release guard](scripts/release-guard.mjs) | Stop a coding agent from starting a build, submission, or published update |
| [EAS config](templates/eas.json), [CI workflow](templates/verify.yml), and [agent hook](templates/claude-settings.json) | Start from working configuration |
| [Release record](templates/release-record.md) | Record the exact candidate, device results, and the release decision |

## Set it up

Complete the toolkit [quick start](../../README.md#quick-start) first. These steps assume that the toolkit is at `docs/ai-sdlc/` in the app's own folder. In a monorepo, adjust the paths, and set `working-directory` in the CI workflow. Merge each template into an existing file instead of replacing it.

1. Resolve the app config, then run the preflight checker from the app's root. It only reads files and prints what to fix.

   ```sh
   npx expo config --json --type public > /tmp/expo-config.json
   node docs/ai-sdlc/packs/expo/scripts/expo-preflight.mjs --config /tmp/expo-config.json
   ```

2. Compare `eas.json` with the [EAS template](templates/eas.json). Put one exact Node version, such as `24.22.0`, in `.nvmrc`, and use the same value for `node`. If the app uses `expo-updates`, also set `runtimeVersion` in the app config, and add a `channel` named `preview` and one named `production` to those two profiles. If the app is already in a store, a person runs `eas build:version:set --platform ios`, then the same for `android`, before the next build. They accept the switch to the remote version source if asked, and enter the last build number that the store accepted.
3. Add the [CI workflow](templates/verify.yml) and make it a required check. Replace its last steps with the checks your profile names.
4. Merge the [agent hook](templates/claude-settings.json) into `.claude/settings.json`. For another agent, connect the same script to its event that runs before a shell command. Then check that it works, because a wrong path does not block anything. This should print a `deny` decision, and the agent should list the hook, which Claude Code does under `/hooks`.

   ```sh
   echo '{"tool_input":{"command":"eas build"}}' | node docs/ai-sdlc/packs/expo/scripts/release-guard.mjs
   ```

5. In your filled profile at `docs/ai-sdlc-profile.md`, list this pack under **Optional packs and adapters** with its trigger and required checks. Add a **Mobile release** section with the rows below, and add this to the agent instructions.

   ```markdown
   Before changing dependencies, app config, config plugins, native modules, or
   build profiles, read the Expo release pack at docs/ai-sdlc/packs/expo/.
   A person starts every build, store submission, and published update. Prepare
   the change, run the checks, and give the person the exact command.
   Never report native behavior as verified from unit tests, a simulator, or web.
   ```

### Rows for the repository profile

| Field | Local value |
| --- | --- |
| App identity | Bundle identifier, Android package, EAS project, and who owns each store account |
| Release owner | Who may approve a build, a submission, a rollout step, and an over-the-air update |
| Update policy | Store releases only, or over-the-air updates with the runtime version policy and channels |
| Supported versions | Oldest iOS and Android versions, tablets, and companion apps |
| Test devices | At least one physical iPhone and one physical Android phone, with their OS versions |
| Rollout | Starting percentage, time between steps, and the signals that stop it |
| Release records | Where completed records are kept |

## What the scripts can and cannot tell you

The preflight checker reports errors and warnings. An error is a setting that breaks a release or a tracked file that holds a secret. A warning needs a decision, and `--strict` makes warnings fail too. It looks for secrets only by file name and in the app's own folder, so keep a separate secret scanner. It does not run Expo Doctor, compile native code, or contact EAS, so a clean result means only that these known mistakes are absent.

The release guard reads ordinary commands and follows `package.json` scripts, including after `cd` or `--prefix`. It allows common read-only EAS commands and blocks the rest, including credential and environment commands. Treat it as a reminder, and know its limits.

- It blocks every Fastlane lane, because it cannot tell which ones release. Edit the script if an agent needs a test lane.
- It does not follow shell script files, `make`, wrapper programs it does not know, other task runners, wildcard script names, or a script chosen by workspace name.
- It cannot see a release that starts when someone pushes a commit or tag, or runs a CI workflow.
- It fails open. If the path is wrong, Node is missing, the hook times out, or the input is unreadable, the command runs.

The real limit is access. Keep `EXPO_TOKEN`, store keys, and a signed-in EAS session out of the agent's environment. The guard leaves `expo run:ios`, `expo run:android`, and `expo export` alone because they publish nothing. Add them if local builds are also a person's job in your project.

Run the tests from this directory after changing either script.

```sh
node --test scripts/*.check.mjs
```

The test files end in `.check.mjs` so that Jest and Vitest do not pick them up in your app.

[Technology packs](../../packs-and-adapters.md#technology-packs) · [Portable core](../../core-workflows.md) · [Testing and regressions](../../testing-and-regressions.md)
