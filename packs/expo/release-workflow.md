# Expo release workflow

A release is ready when one exact commit has passing CI, one exact build of it has device results, and a person has accepted what remains. This workflow applies the [core gates](../../core-workflows.md#gate-decisions-and-exceptions) to an Expo app.

| Stage | Who | Done when |
| --- | --- | --- |
| [1. Choose the release type](#1-choose-the-release-type) | Agent proposes, person decides | The change is classed as a new binary or an over-the-air update |
| [2. Prepare the candidate](#2-prepare-the-candidate) | Agent | CI passes on the exact commit and preflight has no errors |
| [3. Build](#3-build) | Person | Build IDs are in the release record |
| [4. Test on devices](#4-test-on-devices) | Person, with a script from the agent | Every applicable case has a result for each platform |
| [5. Submit and roll out](#5-submit-and-roll-out) | Person | The tested build is live to a small share of users |
| [6. Watch and recover](#6-watch-and-recover) | Person, with analysis from the agent | The rollout reaches everyone, or is stopped and replaced |

## 1. Choose the release type

An installed app contains native code that JavaScript cannot change. Deciding this first prevents an update that crashes on the binary it lands on.

| Change | Needs |
| --- | --- |
| Expo SDK or React Native version, a package with native code, a config plugin, a permission, an entitlement, an icon, a splash screen, or a native module | A new binary through the stores, and a new development build for the team |
| JavaScript, styles, or bundled images only, in an app with `expo-updates` | An over-the-air update can work, if the runtime version matches |
| JavaScript only, in an app without `expo-updates` | A new binary. Plan for store review time on every fix |
| An on-device database migration | Either type, but see [recovery](#6-watch-and-recover) before choosing an update |

If the app uses over-the-air updates, let the runtime version enforce this. The `fingerprint` policy changes it whenever something that may affect native code changes, at the cost of more frequent builds. The `appVersion` policy depends on someone raising `version` after each native change. [Expo runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)

## 2. Prepare the candidate

1. Align dependencies with `npx expo install --check`, then run `npx expo-doctor@latest`. Repeat this before every build, because the compatible versions move after a lockfile is written.
2. Raise `version` in the app config. Leave build numbers to EAS with the remote version source and `autoIncrement`. The `version` in `package.json` does not reach the stores. [App versions](https://docs.expo.dev/build-reference/app-versions/)
3. Run the repository's full checks and the [preflight checker](scripts/expo-preflight.mjs) with the resolved config.
4. Review the generated native configuration when app config or plugins changed. Compare the output of `npx expo config --type introspect` before and after, and look for permissions, entitlements, and background modes that nobody asked for.
5. Merge, then wait for CI on the merged commit. A local pass does not count, and neither does a pass on an earlier commit. Do not build while CI on the default branch is failing.
6. Tag the commit and start a [release record](templates/release-record.md). A tag lets the next release list exactly what changed.

The agent stops here. It reports the commit, the CI link, the checks it ran, anything it could not check, and the build command.

## 3. Build

A person runs the production profile from the clean, tagged commit.

```sh
eas build --platform all --profile production
```

Record both build IDs and native build numbers. Avoid `--auto-submit` until the team trusts this workflow, because it sends the build to the stores as soon as it compiles. By default it reaches TestFlight and Google Play's internal track, not the public. [Automated submissions](https://docs.expo.dev/build/automate-submissions/)

If the build fails, find the first real error in the log and check the [failure catalog](failure-catalog.md). Later lines are often side effects. Reproduce the failure with a local check where possible, and add that check, because each failed cloud build costs a full cycle.

## 4. Test on devices

Unit tests, simulators, and web cannot show how the operating system treats permissions, notifications, background work, purchases, or signing. Test the production build itself through TestFlight and Google Play's internal track. A development build skips release-only steps such as Android release lint and code shrinking.

- Start with an in-place upgrade over the last public release, using realistic data. This finds the failures that hurt existing users, and a clean install cannot.
- Pick the cases that the change can affect, plus install, upgrade, and first launch every time.
- Record the device, OS version, and build number with each result. Mark untested cases as **not run**. An agent never turns a passing unit test into a device pass.
- Retest a fix on the new build. A result belongs to one build.

## 5. Submit and roll out

Submit the build that was tested, by its ID. `--latest` can pick up a newer build that nobody tested.

```sh
eas submit --platform ios --profile production --id <ios-build-id>
eas submit --platform android --profile production --id <android-build-id>
```

| Store | How the rollout works |
| --- | --- |
| **App Store** | The build arrives in TestFlight, and a person submits it for review. Turn on phased release for an update. It reaches 1%, 2%, 5%, 10%, 20%, 50%, and 100% of users with automatic updates over seven days, and can be paused for up to 30 days in total. Anyone can still update by hand. [Phased release](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/) |
| **Google Play** | Promote the tested build from the internal track to a staged production rollout, and raise the percentage by hand. Staged rollouts work for updates, not for an app's first release. [Staged rollouts](https://support.google.com/googleplay/android-developer/answer/6346149?hl=en) |

An app's first release therefore goes to everyone at once, so spend longer in testing tracks before it.

For an over-the-air update, publish to a preview channel first and test it on the production binary's runtime version. Then start small with `eas update --channel production --environment production --rollout-percentage 10` and raise it with `eas update:edit`. [Update rollouts](https://docs.expo.dev/eas-update/rollouts/)

## 6. Watch and recover

Agree on the stop signals before the rollout starts. Startup crashes matter most, because a user who cannot open the app cannot receive an over-the-air fix. Watch App Store Connect and Android vitals by version, along with support messages.

| Problem | Action |
| --- | --- |
| A bad store release, still rolling out | Pause the phased release or halt the staged rollout. Users who already have it keep it |
| A bad store release, fully out | Ship a fixed version with a higher build number. Neither store can move users back to an old binary |
| A bad over-the-air update, still rolling out | `eas update:revert-update-rollout` |
| A bad over-the-air update, fully out | Republish the last good update, or run `eas update:roll-back-to-embedded` |
| Any release that migrated on-device data | Fix forward. Older code may not read the new data, so a rollback can break the users you are trying to help |

Never tell users to reinstall as a fix when their data lives only on the device.

After the release, record what each failure taught in the [failure catalog](failure-catalog.md) or the repository's own notes, with the check that now catches it.
