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
  ['no version source', 'warn version-source', (f) => { delete f['eas.json'].cli.appVersionSource; }],
  ['a build number that never moves', 'warn build-number', (f) => { production(f).ios = { autoIncrement: false }; }],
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
  ['updates without a channel on one platform', 'error update-channel', (f) => {
    production(f).ios = { channel: 'production' };
    f['package.json'].dependencies['expo-updates'] = '~58.0.0';
    expo(f).runtimeVersion = { policy: 'fingerprint' };
  }],
  ['a patch that a precompiled module ignores', 'warn patched-prebuilt', (f) => {
    f['patches/expo-widgets+58.0.1.patch'] = 'diff --git a/node_modules/expo-widgets/ios/Widget.swift b/node_modules/expo-widgets/ios/Widget.swift\n';
  }],
  ['a tracked signing key', 'error tracked-secret', (f) => { f['certs/AuthKey.p8'] = 'synthetic'; }],
  ['a tracked local environment file', 'error tracked-secret', (f) => { f['.env.production.local'] = 'KEY=synthetic'; }],
  ['a tracked key with a non-ASCII name', 'error tracked-secret', (f) => { f['clé.p12'] = 'synthetic'; }],
  ['a tracked store key that eas.json names', 'error tracked-secret', (f) => {
    f['eas.json'].submit = { production: { android: { serviceAccountKeyPath: './play.json' } } };
    f['play.json'] = {};
  }],
  ['a tracked private key', 'error tracked-secret', (f) => { f['key.pem'] = '-----BEGIN PRIVATE KEY-----'; }],
  ['a tracked environment file with private names', 'warn tracked-env', (f) => { f['.env'] = 'EXPO_PUBLIC_URL=a\nAPI_SECRET=synthetic\n'; }],
  ['a development client on one platform', 'error production-profile', (f) => { production(f).ios = { developmentClient: true }; }],
  ['no production profile', 'error production-profile', (f) => { f['eas.json'].build = {}; }],
  ['no eas.json', 'error eas-config', (f) => { delete f['eas.json']; }],
  ['no iOS identity', 'error app-identity', (f) => { delete expo(f).ios.bundleIdentifier; }],
  ['no Android identity', 'error app-identity', (f) => { delete expo(f).android.package; }],
  ['no export compliance answer', 'warn export-compliance', (f) => { delete expo(f).ios.infoPlist; }],
  ['no lockfile', 'warn lockfile', (f) => { delete f['package-lock.json']; }],
  ['no Node pin', 'warn node-version', (f) => { delete f['.nvmrc']; }],
  ['no Node on the builder', 'warn node-version', (f) => { delete f['eas.json'].build.base.node; }],
  ['a Node alias', 'warn node-version', (f) => { f['.nvmrc'] = 'lts/*'; }],
  ['a missing locale file', 'error locale-file', (f) => { expo(f).locales = { en: './en.json' }; }],
  ['a native version policy with remote build numbers', 'error runtime-version', (f) => {
    f['package.json'].dependencies['expo-updates'] = '~58.0.0';
    production(f).channel = 'production';
    expo(f).runtimeVersion = { policy: 'nativeVersion' };
  }],
  ['a patch to a scoped package', 'warn patched-prebuilt', (f) => { f['patches/@expo+ui+58.0.1.patch'] = 'a/node_modules/@expo/ui/ios/View.swift\n'; }],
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

test('accepts valid setups that only look unusual', (t) => {
  const accepted = {
    'comments, trailing commas, and a BOM': (f) => {
      f['eas.json'] = `\uFEFF{ // "note"\n ${JSON.stringify(f['eas.json']).slice(1, -1)}, /* end */ }`;
    },
    'a partial Node version': (f) => { f['.nvmrc'] = 'v24'; },
    'public environment values and a public certificate': (f) => {
      f['.env'] = '# public\nEXPO_PUBLIC_API=https://example.com\n';
      f['certificate.pem'] = '-----BEGIN CERTIFICATE-----';
    },
    'an iOS-only app': (f) => {
      expo(f).platforms = ['ios'];
      delete expo(f).android;
      production(f).autoIncrement = false;
      production(f).ios = { autoIncrement: true, channel: 'production' };
      f['package.json'].dependencies['expo-updates'] = '~58.0.0';
      expo(f).runtimeVersion = '1.0.0';
    },
    'updates that are turned off': (f) => {
      f['package.json'].dependencies['expo-updates'] = '~58.0.0';
      expo(f).updates = { enabled: false };
    },
    'source builds listed as a pattern under apple': (f) => {
      f['package.json'].expo = { autolinking: { apple: { buildFromSource: ['expo-.*'] } } };
      f['patches/expo-widgets+58.0.1.patch'] = 'a/node_modules/expo-widgets/ios/Widget.swift\n';
    },
    'a Babel plugin named in a comment': (f) => { f['babel.config.js'] += "// 'babel-plugin-old' was removed\n"; },
    'a debug keystore': (f) => { f['keys/debug.keystore'] = ''; },
  };
  for (const [name, change] of Object.entries(accepted)) assert.deepEqual(runPreflight(project(t, change)), [], name);
});

test('a tracked native folder owns the app identity', (t) => {
  const root = project(t, (f) => {
    f['ios/Podfile'] = '';
    delete expo(f).ios.bundleIdentifier;
  });
  assert.deepEqual(runPreflight(root).map((item) => item.id), ['native-folders']);
});

test('reports uncommitted edits and a missing checkout', (t) => {
  const root = project(t);
  writeFileSync(path.join(root, 'new.txt'), '');
  assert.deepEqual(runPreflight(root).map((item) => item.id), ['dirty-tree']);
  rmSync(path.join(root, '.git'), { recursive: true });
  assert.deepEqual(runPreflight(root).map((item) => item.id), ['git']);
});

test('a resolved config keeps what only app.json shows', (t) => {
  const root = project(t, (f) => {
    delete expo(f).ios.infoPlist;
    expo(f).ios.config = { usesNonExemptEncryption: false };
    delete expo(f).version;
  });
  // `expo config --type public` drops ios.config and fills in a version.
  const resolved = path.join(root, 'node_modules', 'resolved.json');
  writeFileSync(resolved, JSON.stringify({ version: '9.9.9', ios: { bundleIdentifier: 'a.b' }, android: { package: 'a.b' } }));
  assert.deepEqual(runPreflight(root, { configPath: resolved }).map((item) => item.id), ['app-version']);
});

test('an unreadable file is named without quoting its contents', (t) => {
  const root = project(t, (f) => { f['eas.json'] = 'sk_live_synthetic'; });
  assert.throws(() => runPreflight(root), (error) => error.message.includes('eas.json') && !error.message.includes('sk_live'));
});

test('build profiles that extend each other are refused', (t) => {
  const root = project(t, (f) => { f['eas.json'].build.base.extends = 'production'; });
  assert.throws(() => runPreflight(root), /extend each other/);
});

test('a large checkout is still searched for secrets', (t) => {
  const root = project(t, (f) => { f['z.p8'] = 'synthetic'; });
  // Add 9,000 long names to the index only, which is over Node's 1 MB default.
  const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: root, input: '', encoding: 'utf8' }).trim();
  const input = Array.from({ length: 9000 }, (_, index) => `100644 ${blob}\tfiles/${'a'.repeat(120)}${index}\n`).join('');
  execFileSync('git', ['update-index', '--index-info'], { cwd: root, input });
  assert.deepEqual(runPreflight(root).map((item) => item.id), ['tracked-secret', 'dirty-tree']);
});
