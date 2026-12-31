#!/usr/bin/env node
// Read-only release preflight for an Expo app that builds with EAS.
//
//   node expo-preflight.mjs [project-dir] [--config resolved.json] [--strict]
//
// It reads files and asks git which ones are tracked. It never builds, submits,
// installs, or runs project code. When app.config.js/ts exists, resolve it first
// with `npx expo config --json --type public > resolved.json` and pass --config.
//
// Exit codes: 0 no errors, 1 errors (or warnings with --strict), 2 could not run.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const LOCKFILES = ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb'];
const SECRET_FILE = /(?:^|\/)(?:\.env(?:\.[^/]+)?\.local|credentials\.json|[^/]+\.(?:p8|p12|jks|keystore|mobileprovision))$/i;
const ENV_FILE = /(?:^|\/)\.env(?:\.[^/]+)?$/;
const ENV_EXAMPLE = /\.(?:example|sample|template)$/;
// Other packages that EAS uses precompiled on iOS.
const PREBUILT_ON_IOS = ['react-native-reanimated', 'react-native-worklets'];

/** Remove comments, leaving strings such as "https://example.com" alone. */
const stripComments = (text) => text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? ' ');

/** Read JSON the way Expo and EAS do, with comments and trailing commas allowed. */
function readJson(file) {
  const text = stripComments(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string) => string ?? '');
  try {
    return JSON.parse(text);
  } catch {
    // The parser's own message quotes the file, which could be a secret.
    throw new Error(`${file} is not valid JSON.`);
  }
}
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function git(root, args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1024 ** 3, stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0').filter(Boolean);
  } catch {
    return null; // Not a checkout, or git is missing.
  }
}

/** Plugin options, `{}` for a bare entry, or null when the plugin is absent. */
function pluginOptions(config, name) {
  const entry = (config.plugins ?? []).find((item) => (Array.isArray(item) ? item[0] : item) === name);
  if (!entry) return null;
  return Array.isArray(entry) && isObject(entry[1]) ? entry[1] : {};
}

/** Merge a build profile with the profiles it extends. Platform blocks merge too. */
export function resolveProfile(profiles, name, seen = []) {
  if (seen.includes(name)) throw new Error(`eas.json build profiles extend each other: ${[...seen, name].join(' -> ')}`);
  const profile = profiles[name];
  if (!isObject(profile)) throw new Error(`eas.json has no build profile named "${name}"`);
  const { extends: parent, ...own } = profile;
  if (!parent) return own;
  const base = resolveProfile(profiles, parent, [...seen, name]);
  const merged = { ...base, ...own };
  for (const platform of ['ios', 'android']) {
    if (base[platform] || own[platform]) merged[platform] = { ...base[platform], ...own[platform] };
  }
  return merged;
}

export function runPreflight(root, { configPath } = {}) {
  const findings = [];
  const add = (level, id, message) => findings.push({ level, id, message });
  const at = (...parts) => path.join(root, ...parts);

  const pkg = readJson(at('package.json'));
  const dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
  const dynamicConfig = ['app.config.js', 'app.config.ts', 'app.config.cjs', 'app.config.mjs'].find((file) => existsSync(at(file)));

  let staticFile = ['app.config.json', 'app.json'].find((file) => existsSync(at(file)));
  let staticJson = {};
  try {
    if (staticFile) staticJson = readJson(at(staticFile));
  } catch (error) {
    if (!configPath) throw error;
    staticFile = undefined; // Expo resolved it, so the resolved config is enough.
  }
  const staticConfig = staticJson.expo ?? staticJson;
  let config;
  if (configPath) config = readJson(configPath);
  else if (staticFile) config = staticConfig;
  else throw new Error('No app.json. Resolve the config with `npx expo config --json --type public` and pass it with --config.');
  config = config.expo ?? config;
  if (dynamicConfig && !configPath) {
    add('warn', 'dynamic-config', `${dynamicConfig} can change these values. Pass --config with the resolved config to check what the build will use.`);
  }

  const platforms = config.platforms ?? ['ios', 'android'];
  const ios = platforms.includes('ios');
  const android = platforms.includes('android');

  const tracked = git(root, ['ls-files', '-z']);
  const nativeFolders = ['ios', 'android'].filter((folder) => tracked?.some((file) => file.startsWith(`${folder}/`)));

  // Identity. The stores tie an app to these values permanently. EAS reads them
  // from a native folder instead when Git tracks one. A resolved config always
  // has a version, because Expo falls back to package.json.
  if (!config.version || (staticFile && !dynamicConfig && !staticConfig.version)) add('error', 'app-version', 'The app config has no `version`, so users would see the package.json version in the stores.');
  if (ios && !nativeFolders.includes('ios') && !config.ios?.bundleIdentifier) add('error', 'app-identity', 'ios.bundleIdentifier is missing.');
  if (android && !nativeFolders.includes('android') && !config.android?.package) add('error', 'app-identity', 'android.package is missing.');
  if (ios && config.ios?.infoPlist?.ITSAppUsesNonExemptEncryption === undefined && (config.ios?.config ?? staticConfig.ios?.config)?.usesNonExemptEncryption === undefined) {
    add('warn', 'export-compliance', 'No export compliance answer in the iOS config, so App Store Connect asks about encryption for each build. Set ios.infoPlist.ITSAppUsesNonExemptEncryption once you know the correct answer.');
  }

  // Dependencies.
  const lockfiles = LOCKFILES.filter((file) => existsSync(at(file)));
  if (lockfiles.length === 0) add('warn', 'lockfile', 'No lockfile beside package.json. In a monorepo, confirm that the workspace root has one. Otherwise each build resolves its own dependency tree.');
  if (lockfiles.length > 1) add('error', 'lockfile', `More than one lockfile: ${lockfiles.join(', ')}. EAS picks the package manager from the lockfile, so keep one.`);
  if (existsSync(at('package-lock.json')) && existsSync(at('node_modules'))) {
    const locked = readJson(at('package-lock.json')).packages ?? {};
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      if (name !== 'expo' && !name.startsWith('expo-') && !name.startsWith('@expo/')) continue;
      const wanted = locked[`node_modules/${name}`];
      const manifest = at('node_modules', name, 'package.json');
      if (!wanted?.version || wanted.link || !existsSync(manifest)) continue;
      const installed = readJson(manifest).version;
      if (installed !== wanted.version) {
        add('error', 'install-drift', `${name} is ${installed} in node_modules but ${wanted.version} in the lockfile. Reinstall from the lockfile before trusting local checks.`);
      }
    }
  }
  for (const file of ['babel.config.js', 'babel.config.cjs', '.babelrc', '.babelrc.js']) {
    if (!existsSync(at(file))) continue;
    const names = stripComments(readFileSync(at(file), 'utf8')).matchAll(/['"](babel-(?:preset|plugin)-[\w.-]+)(?:\/[^'"]*)?['"]/g);
    for (const name of new Set([...names].map((match) => match[1]))) {
      if (!dependencies[name]) add('error', 'babel-direct-dependency', `${file} uses ${name}, which package.json does not list. It resolves only while the package manager hoists it.`);
    }
  }
  if (existsSync(at('patches'))) {
    const autolinking = pkg.expo?.autolinking ?? {};
    for (const file of readdirSync(at('patches'))) {
      // patch-package writes `expo-foo+1.2.3.patch` and `@expo+ui+1.2.3.patch`.
      const name = /^((?:@[^+]+\+)?[^+]+)\+.*\.patch$/.exec(file)?.[1].replace('+', '/');
      const isExpo = name?.startsWith('expo-') || name?.startsWith('@expo/');
      if (!isExpo && !PREBUILT_ON_IOS.includes(name)) continue;
      const patch = readFileSync(at('patches', file), 'utf8');
      for (const [platform, enabled] of [['ios', ios], ['android', android]]) {
        if (!enabled || (platform === 'android' && !isExpo) || !patch.includes(`/${platform}/`)) continue;
        // Platform lists replace the shared list instead of adding to it.
        const own = platform === 'ios' ? autolinking.apple ?? autolinking.ios : autolinking.android;
        const fromSource = own?.buildFromSource ?? autolinking.buildFromSource ?? [];
        if (!Array.isArray(fromSource)) throw new Error('expo.autolinking buildFromSource in package.json must be a list.');
        const matches = (entry) => {
          try {
            return new RegExp(`^(?:${entry})$`).test(name);
          } catch {
            throw new Error(`expo.autolinking buildFromSource in package.json has an invalid pattern: ${entry}`);
          }
        };
        if (!fromSource.some(matches)) {
          add('warn', 'patched-prebuilt', `patches/${file} changes ${platform} code, but ${name} is not in expo.autolinking buildFromSource for ${platform}. A precompiled copy would ignore the patch.`);
        }
      }
    }
  }

  // Build profiles.
  if (!existsSync(at('eas.json'))) {
    add('error', 'eas-config', 'No eas.json, so there is no reviewed build profile.');
  } else {
    const eas = readJson(at('eas.json'));
    const source = eas.cli?.appVersionSource;
    if (!source) add('warn', 'version-source', 'eas.json does not set cli.appVersionSource. Choose "remote" or "local" so build numbers have one owner.');
    if (eas.cli?.requireCommit !== true) add('warn', 'require-commit', 'cli.requireCommit is not true, so a build can include edits that no commit records.');

    if (!isObject(eas.build?.production)) {
      add('error', 'production-profile', 'eas.json has no build profile named "production".');
    } else {
      const common = resolveProfile(eas.build, 'production');
      const pinned = existsSync(at('.nvmrc')) ? readFileSync(at('.nvmrc'), 'utf8').trim().replace(/^v/, '') : null;
      const seen = new Set();
      const addOnce = (level, id, message) => {
        if (!seen.has(message)) add(level, id, message);
        seen.add(message);
      };
      for (const [platform, enabled] of [['ios', ios], ['android', android]]) {
        if (!enabled) continue;
        const profile = { ...common, ...common[platform] };
        if (profile.developmentClient) addOnce('error', 'production-profile', 'The production profile builds a development client.');
        if (profile.distribution === 'internal') addOnce('error', 'production-profile', 'The production profile uses internal distribution, which the stores do not accept.');
        if (platform === 'android' && profile.buildType === 'apk') add('error', 'production-profile', 'The production profile builds an APK. Google Play needs an app bundle.');
        if (!profile.autoIncrement) add('warn', 'build-number', `The production profile does not set autoIncrement for ${platform}. The stores reject a build number they have already seen.`);
        if (source === 'remote' && profile.autoIncrement === 'version') addOnce('error', 'build-number', 'autoIncrement: "version" does not work with the remote version source.');

        if (!pinned) addOnce('warn', 'node-version', 'There is no .nvmrc, so local, CI, and EAS builds can use different Node versions.');
        else if (!profile.node) addOnce('warn', 'node-version', `.nvmrc pins Node ${pinned}, but the production profile uses whatever Node ships in the EAS image.`);
        else if (!/^\d+(?:\.\d+){0,2}$/.test(pinned)) addOnce('warn', 'node-version', `.nvmrc holds "${pinned}", which cannot be compared with Node ${profile.node} in the production profile. Pin an exact version.`);
        else if (!`${profile.node.replace(/^v/, '')}.`.startsWith(`${pinned}.`)) addOnce('error', 'node-version', `The production profile builds on Node ${profile.node}, but .nvmrc pins ${pinned}.`);

        // An app can turn updates off, or serve them without EAS channels.
        const selfHosted = config.updates?.url && !config.updates.url.startsWith('https://u.expo.dev/');
        if (dependencies['expo-updates'] && config.updates?.enabled !== false && !selfHosted && !profile.channel) {
          add('error', 'update-channel', `expo-updates is installed, but the production profile has no channel for ${platform} to receive updates from.`);
        }
      }

      if (dependencies['expo-updates'] && config.updates?.enabled !== false) {
        const runtimes = [config.runtimeVersion, config.ios?.runtimeVersion, config.android?.runtimeVersion].filter(Boolean);
        if (runtimes.length === 0) add('error', 'runtime-version', 'expo-updates is installed without a runtimeVersion, so nothing ties an update to the native code it needs.');
        if (source === 'remote' && runtimes.some((runtime) => runtime.policy === 'nativeVersion')) add('error', 'runtime-version', 'The nativeVersion runtime policy does not work with the remote version source.');
      }
    }
  }

  // Native configuration that a development build does not catch.
  const notifications = pluginOptions(config, 'expo-notifications');
  if (ios && notifications && typeof notifications.enableRemoteNotifications !== 'boolean') {
    add('warn', 'push-entitlement', 'The expo-notifications plugin does not set enableRemoteNotifications. It defaults to true and adds a push entitlement that signing must satisfy. Set false for an app with only local notifications.');
  }
  if (android) {
    for (const [locale, value] of Object.entries(config.locales ?? {})) {
      const file = typeof value === 'string' ? path.resolve(root, value) : null;
      if (file && !existsSync(file)) {
        add('error', 'locale-file', `The ${locale} locale points to a missing file: ${value}.`);
        continue;
      }
      let strings = value;
      try {
        if (file) strings = readJson(file);
      } catch (error) {
        add('error', 'locale-file', error.message);
        continue;
      }
      const apple = Object.keys(strings ?? {}).filter((key) => /^(?:CFBundle|NS[A-Z])/.test(key));
      if (apple.length) add('error', 'locale-platform', `The ${locale} locale has Apple keys at the top level (${apple.join(', ')}). They reach Android and can fail its release lint. Move them under "ios".`);
    }
  }

  // The checkout.
  if (tracked === null) {
    add('warn', 'git', 'Could not read git, so tracked secrets, native folders, and uncommitted edits were not checked.');
  } else {
    // Store keys can have any name, so also look for the ones eas.json points to.
    const submit = existsSync(at('eas.json')) ? Object.values(readJson(at('eas.json')).submit ?? {}) : [];
    const keys = submit.flatMap((profile) => [profile?.android?.serviceAccountKeyPath, profile?.ios?.ascApiKeyPath])
      .filter(Boolean).map((file) => path.normalize(file).split(path.sep).join('/'));
    const contents = (file) => (existsSync(at(file)) ? readFileSync(at(file), 'utf8') : '');
    const secrets = tracked.filter((file) => keys.includes(file)
      // React Native templates commit a well-known debug keystore on purpose.
      || (SECRET_FILE.test(file) && !file.endsWith('debug.keystore'))
      // A .pem can be a public certificate, such as the one that verifies updates.
      || (file.endsWith('.pem') && contents(file).includes('PRIVATE KEY')));
    if (secrets.length) add('error', 'tracked-secret', `Git tracks files that hold secrets: ${secrets.join(', ')}. Remove them and rotate what they held.`);
    // Expo allows committed .env files for values that ship inside the app anyway.
    const env = tracked.filter((file) => ENV_FILE.test(file) && !SECRET_FILE.test(file) && !ENV_EXAMPLE.test(file)
      && contents(file).split(/\r?\n/).some((line) => /^\s*(?:export\s+)?(?!EXPO_PUBLIC_)[A-Za-z_]\w*\s*=/.test(line)));
    if (env.length) add('warn', 'tracked-env', `Git tracks environment files with values that are not EXPO_PUBLIC_: ${env.join(', ')}. If any is a secret, remove it and rotate it.`);
    if (nativeFolders.length) add('warn', 'native-folders', `Git tracks ${nativeFolders.join(' and ')}. EAS then builds those folders as they are and does not apply app config or plugin changes to them.`);
    if (git(root, ['status', '--porcelain', '-z'])?.length) add('warn', 'dirty-tree', 'The checkout has uncommitted or untracked files. Commit first so that the build matches a revision.');
  }

  return findings;
}

function main(argv) {
  const args = [...argv];
  let configPath;
  const at = args.indexOf('--config');
  if (at >= 0) {
    [, configPath] = args.splice(at, 2);
    if (!configPath) throw new Error('--config needs a file.');
  }
  const strict = args.includes('--strict');
  const rest = args.filter((arg) => arg !== '--strict');
  if (rest.length > 1 || rest[0]?.startsWith('-')) throw new Error('Usage: expo-preflight.mjs [project-dir] [--config resolved.json] [--strict]');

  const findings = runPreflight(path.resolve(rest[0] ?? '.'), { configPath });
  for (const level of ['error', 'warn']) {
    for (const item of findings.filter((finding) => finding.level === level)) console.log(`${level.toUpperCase().padEnd(5)} ${item.id}: ${item.message}`);
  }
  const errors = findings.filter((item) => item.level === 'error').length;
  const warnings = findings.length - errors;
  console.log(`${findings.length ? '\n' : ''}Expo preflight: ${errors} error(s), ${warnings} warning(s). This does not compile native code or replace device QA.`);
  return errors || (strict && warnings) ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`Expo preflight could not run: ${error.message}`);
    process.exitCode = 2;
  }
}
