# Expo release workflow

A release is ready when one exact commit has passing CI and an independent review, one exact build of it has device results, and the release owner has approved an exception for any required result that is missing. This workflow applies the [core gates](../../core-workflows.md#gate-decisions-and-exceptions) to an Expo app.

| Stage | Who | Done when |
| --- | --- | --- |
| [1. Choose the release type](#1-choose-the-release-type) | Agent proposes, person decides | The change is classed as a new binary or an over-the-air update |
| [2. Prepare the candidate](#2-prepare-the-candidate) | Agent prepares, person approves the merge and tag | CI passes on the exact commit and preflight has no errors |
| [3. Build](#3-build) | Person | Build IDs are in the release record |
| [4. Upload and test on devices](#4-upload-and-test-on-devices) | Person, with a script from the agent | Every applicable case has a result for each platform |
| [5. Release and roll out](#5-release-and-roll-out) | Person | The tested build is live to a small share of users |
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

1. Align dependencies with `npx expo install --check`, then run `npx expo-doctor`. Repeat this before every build, because the compatible versions move after a lockfile is written.
2. Raise `version` in the app config. Leave build numbers to EAS with the remote version source and `autoIncrement`. Expo uses the `version` in `package.json` only when the app config has none, so always set it in the app config. [App versions](https://docs.expo.dev/build-reference/app-versions/)
3. Run the repository's full checks and the [preflight checker](scripts/expo-preflight.mjs) with the resolved config.
4. Review the generated native configuration when app config or plugins changed. Compare the output of `npx expo config --type introspect` before and after, and look for permissions, entitlements, and background modes that nobody asked for.
5. Get the [independent review](../../core-workflows.md#independent-review) that the core requires, and resolve its blocking findings.
6. After a person approves the merge, wait for CI on the merged commit. A local pass does not count, and neither does a pass on an earlier commit. Do not build while CI on the default branch is failing.
7. Tag the commit and start a [release record](templates/release-record.md) outside the checkout. A tag lets the next release list exactly what changed. If a push or a tag starts a build in your CI or EAS Workflows, then pushing it is the release, and a person does it.

The agent stops here. It reports the commit, the CI link, the checks it ran, anything it could not check, and the build command.

## 3. Build

A person runs the production profile from the clean, tagged commit.

```sh
eas build --platform all --profile production
```

Record both build IDs and native build numbers. Avoid `--auto-submit` until the team trusts this workflow, because it sends the build to the stores as soon as it compiles. By default it reaches TestFlight and Google Play's internal track, not the public. [Automated submissions](https://docs.expo.dev/build/automate-submissions/)

If the build fails, find the first real error in the log and check the [failure catalog](failure-catalog.md). Later lines are often side effects. Reproduce the failure with a local check where possible, and add that check, because each failed cloud build costs a full cycle.

## 4. Upload and test on devices

A person uploads the exact builds from the release record to TestFlight and Google Play's internal track. This does not release them to the public. Use the build ID, because `--latest` can pick up a different build.

```sh
eas submit --platform ios --profile production --id <ios-build-id>
eas submit --platform android --profile production --id <android-build-id>
```

Unit tests, simulators, and web cannot show how the operating system treats permissions, notifications, background work, purchases, or signing. Test the production build itself. A development build skips release-only steps such as Android release lint and code shrinking.

- Start with an in-place upgrade over the last public release, using realistic data. This finds the failures that hurt existing users, and a clean install cannot.
- Pick the cases that the change can affect, plus install, upgrade, and first launch every time.
- Record the device, OS version, and build number with each result. Mark untested cases as **not run**. An agent never turns a passing unit test into a device pass.
- Retest a fix on the new build. A result belongs to one build.

## 5. Release and roll out

Release the build that was tested. It is already in both stores, so do not upload it again.

| Store | How the rollout works |
| --- | --- |
| **App Store** | A person submits the tested TestFlight build for App Review. Turn on phased release for an update. It reaches 1%, 2%, 5%, 10%, 20%, 50%, and 100% of users with automatic updates over seven days, and can be paused for up to 30 days in total. Anyone can still update by hand. [Phased release](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/) |
| **Google Play** | Promote the tested build from the internal track to a staged production rollout, and raise the percentage by hand. Staged rollouts work for updates, not for an app's first release. [Staged rollouts](https://support.google.com/googleplay/android-developer/answer/6346149?hl=en) |

An app's first release therefore goes to everyone at once, so spend longer in testing tracks before it. Google also requires new personal developer accounts to run a closed test, with at least 12 testers for 14 days in a row, before production opens. Plan for that early. [Testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

For an over-the-air update, publish to the preview channel first and test it on a build that listens to that channel and has the same runtime version as production. Then start small with `eas update --channel production --environment production --rollout-percentage 10` and raise it with `eas update:edit`. [Update rollouts](https://docs.expo.dev/eas-update/rollouts/)

## 6. Watch and recover

Agree on the stop signals before the rollout starts. Startup crashes matter most, because a user who cannot open the app cannot receive an over-the-air fix. Watch App Store Connect and Android vitals by version, along with support messages.

| Problem | Action |
| --- | --- |
| A bad store release, still rolling out | Pause the phased release or halt the staged rollout. Users who already have it keep it |
| A bad store release, fully out | On Google Play, halt it first, so that new installs get the previous release. This does not work for a track's first release. Then ship a fixed version with a higher build number to both stores. Neither store can move users who already updated back. [Halting a full rollout](https://support.google.com/googleplay/android-developer/answer/16285429?hl=en) |
| A bad over-the-air update, still rolling out | `eas update:revert-update-rollout` |
| A bad over-the-air update, fully out | Republish the last good update, or run `eas update:roll-back-to-embedded` |
| Any release that migrated on-device data | Fix forward. Older code may not read the new data, so a rollback can break the users you are trying to help |

Never tell users to reinstall as a fix when their data lives only on the device.

After the release, check the public version on a device and finish the release record. Record what each failure taught in your repository's own notes, with the check that now catches it. Edits to your copy of the [failure catalog](failure-catalog.md) would conflict with later toolkit updates.
