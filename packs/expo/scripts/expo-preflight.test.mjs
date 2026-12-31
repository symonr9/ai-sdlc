import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { runPreflight } from './expo-preflight.mjs';

const script = fileURLToPath(new URL('./expo-preflight.mjs', import.meta.url));

/** A releasable app. Each test breaks one thing in it. */
function healthyApp() {
  return {
    'package.json': { dependencies: { expo: '~58.0.0' }, devDependencies: { 'babel-preset-expo': '~58.0.0' } },
    'package-lock.json': { packages: { 'node_modules/expo': { version: '58.0.1' } } },
    'node_modules/expo/package.json': { version: '58.0.1' },
    '.gitignore': 'node_modules/\n',
    '.nvmrc': '24.22.0\n',
    'babel.config.js': "module.exports = { presets: ['babel-preset-expo'] };\n",
    'app.json': {
      expo: {
        name: 'Sample', slug: 'sample', version: '1.0.0', plugins: [],
        ios: { bundleIdentifier: 'com.example.sample', infoPlist: { ITSAppUsesNonExemptEncryption: false } },
        android: { package: 'com.example.sample' },
      },
    },
    'eas.json': {
      cli: { appVersionSource: 'remote', requireCommit: true },
      build: { base: { node: '24.22.0' }, production: { extends: 'base', autoIncrement: true } },
    },
  };
}

function project(t, change = () => {}) {
  const files = healthyApp();
  change(files);
  const root = mkdtempSync(path.join(tmpdir(), 'expo-preflight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'ignore' });
  git('init');
  git('add', '-A');
  git('commit', '-m', 'fixture');
  return root;
}

test('a releasable app has no findings', (t) => {
  assert.deepEqual(runPreflight(project(t)), []);
});

const expo = (files) => files['app.json'].expo;
const production = (files) => files['eas.json'].build.production;
const cases = [
  ['a production development client', 'error production-profile', (f) => { production(f).developmentClient = true; }],
  ['internal distribution inherited through extends', 'error production-profile', (f) => { f['eas.json'].build.base.distribution = 'internal'; }],
  ['a production APK', 'error production-profile', (f) => { production(f).android = { buildType: 'apk' }; }],
  ['no version source', 'error version-source', (f) => { delete f['eas.json'].cli.appVersionSource; }],
  ['a build number that never moves', 'warn build-number', (f) => { delete production(f).autoIncrement; }],
  ['a remote version source asked to bump the version', 'error build-number', (f) => { production(f).autoIncrement = 'version'; }],
  ['a different Node on the builder', 'error node-version', (f) => { f['.nvmrc'] = 'v24.23.0\n'; }],
  ['a hoisted Babel preset', 'error babel-direct-dependency', (f) => { delete f['package.json'].devDependencies; }],
  ['installed modules that differ from the lockfile', 'error install-drift', (f) => { f['node_modules/expo/package.json'].version = '57.0.0'; }],
  ['two lockfiles', 'error lockfile', (f) => { f['yarn.lock'] = ''; }],
  ['a default push entitlement', 'warn push-entitlement', (f) => { expo(f).plugins = ['expo-notifications']; }],
  ['Apple strings shared with Android', 'error locale-platform', (f) => {
    expo(f).locales = { en: './en.json' };
    f['en.json'] = { NSCameraUsageDescription: 'Take photos.' };
  }],
  ['updates without a runtime version', 'error runtime-version', (f) => {
    f['package.json'].dependencies['expo-updates'] = '~58.0.0';
    production(f).channel = 'production';
  }],
  ['updates without a channel', 'error update-channel', (f) => {
    f['package.json'].dependencies['expo-updates'] = '~58.0.0';
    expo(f).runtimeVersion = { policy: 'fingerprint' };
  }],
  ['a patch that a precompiled module ignores', 'warn patched-prebuilt', (f) => {
    f['patches/expo-widgets+58.0.1.patch'] = 'diff --git a/node_modules/expo-widgets/ios/Widget.swift b/node_modules/expo-widgets/ios/Widget.swift\n';
  }],
  ['a tracked signing key', 'error tracked-secret', (f) => { f['certs/AuthKey.p8'] = 'synthetic'; }],
  ['a tracked environment file', 'error tracked-secret', (f) => { f['.env.production'] = 'synthetic'; }],
  ['a tracked native folder', 'warn native-folders', (f) => { f['ios/Podfile'] = ''; }],
  ['an unresolved dynamic config', 'warn dynamic-config', (f) => { f['app.config.js'] = ''; }],
];
for (const [name, expected, change] of cases) {
  test(`reports ${name}`, (t) => {
    assert.deepEqual(runPreflight(project(t, change)).map((item) => `${item.level} ${item.id}`), [expected]);
  });
}

test('accepts the settings that resolve a finding', (t) => {
  const root = project(t, (f) => {
    expo(f).plugins = [['expo-notifications', { enableRemoteNotifications: false }]];
    expo(f).locales = { en: './en.json' };
    f['en.json'] = { ios: { NSCameraUsageDescription: 'Take photos.' } };
    f['package.json'].expo = { autolinking: { buildFromSource: ['expo-widgets'] } };
    f['patches/expo-widgets+58.0.1.patch'] = 'a/node_modules/expo-widgets/ios/Widget.swift\n';
    f['.env.example'] = 'API_URL=\n';
  });
  assert.deepEqual(runPreflight(root), []);
});

test('a platform buildFromSource list replaces the shared one', (t) => {
  const root = project(t, (f) => {
    f['package.json'].expo = { autolinking: { buildFromSource: ['expo-widgets'], android: { buildFromSource: ['expo-image'] } } };
    f['patches/expo-widgets+58.0.1.patch'] = 'a/node_modules/expo-widgets/android/Widget.kt\n';
  });
  assert.deepEqual(runPreflight(root).map((item) => item.id), ['patched-prebuilt']);
});

test('exit codes separate findings from a check that could not run', (t) => {
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const clean = project(t);
  const warned = project(t, (f) => { delete f['eas.json'].cli.requireCommit; });
  const broken = project(t, (f) => { f['eas.json'] = '{'; });
  assert.equal(run(clean, '--strict').status, 0);
  assert.equal(run(warned).status, 0);
  assert.equal(run(warned, '--strict').status, 1);
  assert.equal(run(project(t, (f) => { delete expo(f).version; })).status, 1);
  assert.equal(run(broken).status, 2);
  assert.equal(run(clean, '--unknown').status, 2);
});

test('a resolved config replaces app.json', (t) => {
  const root = project(t, (f) => { f['app.config.js'] = ''; });
  const resolved = path.join(root, 'node_modules', 'resolved.json');
  writeFileSync(resolved, JSON.stringify({ ...healthyApp()['app.json'].expo, version: undefined }));
  assert.deepEqual(runPreflight(root, { configPath: resolved }).map((item) => item.id), ['app-version']);
});
