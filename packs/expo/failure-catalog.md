# Expo release failure catalog

These failures get past lint, type checks, and tests, then appear in a cloud build, a store, or on a device. The **Check** column says what catches it earlier. **Preflight** means that the [preflight checker](scripts/expo-preflight.mjs) reports it.

Most entries happened in one production app on Expo SDK 56 through 58. Confirm version-specific details against the installed packages. Entries marked † come from the platform's documentation instead.

## Dependencies and toolchain

| Symptom | Cause | Rule | Check |
| --- | --- | --- | --- |
| An iOS build fails inside an Expo package's own Swift, with a symbol not found | One `expo-*` package was added or raised while `expo` stayed on an older patch | Change Expo packages together with `npx expo install --fix` | `npx expo install --check` in CI. It needs the network |
| Checks fail, or pass wrongly, after an abandoned SDK upgrade | Restoring tracked files does not restore `node_modules` | Run `npm ci` after changing or reverting dependencies | Preflight, `install-drift` |
| `npm ci` fails on EAS but passes locally, saying that the lockfile is out of sync | A different npm major version wrote the lockfile. Versions resolve optional peers differently | Use the same Node and npm locally, in CI, and on EAS. Pin `node` in `eas.json` | Preflight, `node-version` |
| Tests fail at random with only "test failed" | The Node version had a crash bug in its test runner | Read the exit code before rerunning. Set a minimum Node version for the project | `devEngines` in `package.json`, and preflight, `node-version` |
| Every Metro request fails with an undefined `transformFile` | `babel.config.js` named a preset that was only a nested dependency, and an upgrade moved it | List every Babel preset and plugin in `package.json` | Preflight, `babel-direct-dependency` |
| A patched native module behaves as if unpatched | Expo used the precompiled copy instead of the patched source | List patched modules in `expo.autolinking` `buildFromSource`. A list for one platform replaces the shared list. [Precompiled modules](https://docs.expo.dev/guides/prebuilt-expo-modules/) | Preflight, `patched-prebuilt`, for `patches/` files that change Expo packages, Reanimated, or Worklets. Test other patches and custom patch scripts yourself |
| A patch silently stops applying after an upgrade | The script did not find its target text | A patch script must be safe to repeat, and must fail when its target is missing | A test that asserts on the patched source |

## Native configuration

| Symptom | Cause | Rule | Check |
| --- | --- | --- | --- |
| iOS signing fails because the profile lacks Push Notifications, in an app with only local reminders | The `expo-notifications` plugin turns on remote notifications by default | Set `enableRemoteNotifications` explicitly | Preflight, `push-entitlement` |
| The Android production build fails release lint with `ExtraTranslation`, although development builds work | Apple keys sat at the top level of a locale file and were copied to Android | Put Apple keys under `ios` in each locale file | Preflight, `locale-platform` |
| A permission stops working after an unrelated plugin changes | One plugin was given `false` for a permission that another plugin needs. That can remove it for the whole app | Give every plugin that shares a permission the same text | Assert on the generated config, not on `app.json` |
| "Cannot find native module" on a phone, while the bundle compiles | The installed development build is older than the native change | Make a new development build after any native change, and remove the old one | Release type decision in the [workflow](release-workflow.md#1-choose-the-release-type) |
| `pod install` fails because a build file has two parents, or an embedded app is missing | A config plugin shared Xcode build files between targets, or left out a target dependency | Give each target its own build-file objects and explicit dependencies. Make plugins safe to run twice | Run the real config mod in a test, twice, and inspect the project it produces |
| Android fails while configuring or resolving a local native module after an SDK upgrade | The module pinned an older library version than Expo now requires, or used an API that the new Gradle plugin rejects | Recheck each local module's Gradle file during an SDK upgrade | A test that compares its versions with the installed Expo package |
| Swift or Kotlin in a local module does not match the Expo Modules API | The syntax was remembered or copied from the other platform | Read the installed version's signature before editing | Only a native build proves it. Budget one for every native change |
| App Store Connect asks about encryption for each build † | The app config does not answer the export compliance question | Decide the correct answer once and record it in the config | Preflight, `export-compliance` |

## Startup, upgrade, and data

| Symptom | Cause | Rule | Check |
| --- | --- | --- | --- |
| The released app stops at a database error on launch | A migration contained an empty statement. Tests ran the SQL in bulk, but the app's driver prepares one statement at a time | Test migrations through the same driver path that the app uses, on a fresh database and on a filled older one | Migration test, and device case INS-02 |
| A generated migration fails, or drops a delete rule | Adding a column and a constraint on it together made the generator copy a column that did not exist yet | Read generated SQL before committing it. Never edit a migration that has shipped | A test that applies every migration in order |
| Older photos disappear after an app update | The app stored absolute file paths, and the OS moved its container | Store paths relative to app storage and resolve them when reading | Device case INS-02, with photos |
| Android 13 crashes at launch with a null surface | A custom splash exit animation ran during the system handoff. Expo describes it in [this pull request](https://github.com/expo/expo/pull/44243), which a later one replaced | Check whether the installed `expo-splash-screen` has a fix before adding a custom exit | Device case INS-03, on Android 13 |
| The app loops or flickers between loading screens | Each startup step showed its own splash, or an effect depended on the state it changed | Keep one splash mounted until every startup step settles | Cold launches on a release build |
| A launcher shortcut or notification opens the wrong screen, or opens again later | The startup action was read more than once, or before the app was ready | Consume a startup action once, after the app is unlocked and can navigate | Device cases NOT-01 and LNK-01 |
| Android returns from the camera without the photo | Android ended the app while the camera was open | Recover the pending picker result when the screen opens | Device test with "Don't keep activities" turned on |

## Process

| Symptom | Cause | Rule | Check |
| --- | --- | --- | --- |
| Nobody can say what a build contains | It was made from uncommitted files, or its commit was not tagged | Require a clean commit, and tag each release | Preflight, `require-commit` and `dirty-tree` |
| A release commit has failing CI | Local checks passed on one machine, and nobody waited for CI | CI on the exact commit decides | Required status check, and the release record |
| A fix "passed QA" that nobody ran on a device | A unit test was reported as device evidence | Record not-run cases as not run | Release record |
| An agent starts a cloud build or a submission | Nothing marked where its work ends | A person starts builds, submissions, and updates | [Release guard](scripts/release-guard.mjs), and no store credentials in the agent's environment |

## Add an entry

In your own repository, keep new failures in its notes. Contribute one to this catalog when it reached a build, a store, or a device, and could happen in another app. Name the symptom as someone would search for it, then the cause, the rule, and a check. If no check can catch it before a build, say so. Follow [Turn bug fixes into lasting safeguards](../../testing-and-regressions.md#turn-bug-fixes-into-lasting-safeguards), and keep private app details in the app's own repository.
