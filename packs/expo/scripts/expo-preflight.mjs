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
const SECRET_FILE = /(?:^|\/)(?:\.env(?:\.(?!example$|sample$|template$)[^/]+)?|credentials\.json|[^/]+\.(?:p8|p12|jks|keystore|mobileprovision))$/i;

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function git(root, args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter(Boolean);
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

  let config;
  if (configPath) config = readJson(configPath);
  else if (existsSync(at('app.json'))) config = readJson(at('app.json'));
  else throw new Error('No app.json. Resolve the config with `npx expo config --json --type public` and pass it with --config.');
  config = config.expo ?? config;
  if (dynamicConfig && !configPath) {
    add('warn', 'dynamic-config', `${dynamicConfig} can change these values. Pass --config with the resolved config to check what the build will use.`);
  }

  const platforms = config.platforms ?? ['ios', 'android'];
  const ios = platforms.includes('ios');
  const android = platforms.includes('android');

  // Identity. The stores tie an app to these values permanently.
  if (!config.version) add('error', 'app-version', 'The app config has no `version`, which is the version users see in the stores.');
  if (ios && !config.ios?.bundleIdentifier) add('error', 'app-identity', 'ios.bundleIdentifier is missing.');
  if (android && !config.android?.package) add('error', 'app-identity', 'android.package is missing.');
  if (ios && config.ios?.infoPlist?.ITSAppUsesNonExemptEncryption === undefined && config.ios?.config?.usesNonExemptEncryption === undefined) {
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
    const names = readFileSync(at(file), 'utf8').matchAll(/['"](babel-(?:preset|plugin)-[\w.-]+)(?:\/[^'"]*)?['"]/g);
    for (const name of new Set([...names].map((match) => match[1]))) {
      if (!dependencies[name]) add('error', 'babel-direct-dependency', `${file} uses ${name}, which package.json does not list. It resolves only while the package manager hoists it.`);
    }
  }
  if (existsSync(at('patches'))) {
    const autolinking = pkg.expo?.autolinking ?? {};
    for (const file of readdirSync(at('patches'))) {
      // patch-package writes `expo-foo+1.2.3.patch` and `@expo+ui+1.2.3.patch`.
      const name = /^((?:@[^+]+\+)?[^+]+)\+.*\.patch$/.exec(file)?.[1].replace('+', '/');
      if (!name || !(name.startsWith('expo-') || name.startsWith('@expo/'))) continue;
      const patch = readFileSync(at('patches', file), 'utf8');
      for (const [platform, enabled] of [['ios', ios], ['android', android]]) {
        if (!enabled || !patch.includes(`/${platform}/`)) continue;
        // Platform lists replace the shared list instead of adding to it.
        const fromSource = autolinking[platform]?.buildFromSource ?? autolinking.buildFromSource ?? [];
        if (!fromSource.includes(name) && !fromSource.includes('.*')) {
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
    if (!source) add('error', 'version-source', 'eas.json does not set cli.appVersionSource. Choose "remote" or "local" so build numbers have one owner.');
    if (eas.cli?.requireCommit !== true) add('warn', 'require-commit', 'cli.requireCommit is not true, so a build can include edits that no commit records.');

    if (!isObject(eas.build?.production)) {
      add('error', 'production-profile', 'eas.json has no build profile named "production".');
    } else {
      const production = resolveProfile(eas.build, 'production');
      if (production.developmentClient) add('error', 'production-profile', 'The production profile builds a development client.');
      if (production.distribution === 'internal') add('error', 'production-profile', 'The production profile uses internal distribution, which the stores do not accept.');
      if (android && production.android?.buildType === 'apk') add('error', 'production-profile', 'The production profile builds an APK. Google Play needs an app bundle.');

      const increments = [production.autoIncrement, production.ios?.autoIncrement, production.android?.autoIncrement].filter(Boolean);
      if (increments.length === 0) add('warn', 'build-number', 'The production profile does not set autoIncrement. The stores reject a build number they have already seen.');
      if (source === 'remote' && increments.includes('version')) add('error', 'build-number', 'autoIncrement: "version" does not work with the remote version source.');

      if (existsSync(at('.nvmrc'))) {
        const local = readFileSync(at('.nvmrc'), 'utf8').trim().replace(/^v/, '');
        const nodes = [production.node, production.ios?.node, production.android?.node].filter(Boolean);
        if (nodes.length === 0) add('warn', 'node-version', `.nvmrc pins Node ${local}, but the production profile uses whatever Node ships in the EAS image.`);
        for (const node of new Set(nodes)) {
          if (node.replace(/^v/, '') !== local) add('error', 'node-version', `The production profile builds on Node ${node}, but .nvmrc pins ${local}.`);
        }
      }

      if (dependencies['expo-updates']) {
        const runtimes = [config.runtimeVersion, config.ios?.runtimeVersion, config.android?.runtimeVersion].filter(Boolean);
        if (runtimes.length === 0) add('error', 'runtime-version', 'expo-updates is installed without a runtimeVersion, so nothing ties an update to the native code it needs.');
        if (source === 'remote' && runtimes.some((runtime) => runtime.policy === 'nativeVersion')) add('error', 'runtime-version', 'The nativeVersion runtime policy does not work with the remote version source.');
        if (!production.channel && !(production.ios?.channel && production.android?.channel)) add('error', 'update-channel', 'expo-updates is installed, but the production profile has no channel to receive updates from.');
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
      const strings = file ? readJson(file) : value;
      const apple = Object.keys(strings).filter((key) => /^(?:CFBundle|NS[A-Z])/.test(key));
      if (apple.length) add('error', 'locale-platform', `The ${locale} locale has Apple keys at the top level (${apple.join(', ')}). They reach Android and can fail its release lint. Move them under "ios".`);
    }
  }

  // The checkout.
  const tracked = git(root, ['ls-files']);
  if (tracked === null) {
    add('warn', 'git', 'Could not read git, so tracked secrets, native folders, and uncommitted edits were not checked.');
  } else {
    // React Native templates commit a well-known debug keystore on purpose.
    const secrets = tracked.filter((file) => SECRET_FILE.test(file) && !file.endsWith('debug.keystore'));
    if (secrets.length) add('error', 'tracked-secret', `Git tracks files that usually hold secrets: ${secrets.join(', ')}. Remove them and rotate what they held.`);
    const native = ['ios', 'android'].filter((folder) => tracked.some((file) => file.startsWith(`${folder}/`)));
    if (native.length) add('warn', 'native-folders', `Git tracks ${native.join(' and ')}. EAS then builds those folders as they are and does not apply app config or plugin changes to them.`);
    if (git(root, ['status', '--porcelain'])?.length) add('warn', 'dirty-tree', 'The checkout has uncommitted or untracked files. Commit first so that the build matches a revision.');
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
