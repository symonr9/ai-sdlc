import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { isReleaseCommand } from './release-guard.mjs';

const script = fileURLToPath(new URL('./release-guard.mjs', import.meta.url));

test('release commands are caught from ordinary shell entry points', () => {
  for (const command of [
    'eas build --platform all', 'npx eas-cli@latest build --profile production', 'npx --yes eas-cli submit --latest',
    'npm exec -- eas submit -p ios', 'pnpm dlx eas-cli@latest build', 'yarn eas build', 'bunx eas-cli build',
    'eas update --channel production', 'eas update:roll-back-to-embedded', 'eas channel:rollout', 'eas workflow:run release.yml',
    'eas credentials', 'npx testflight', 'fastlane release',
    'npm test && eas build', 'git status\neas build', 'eas \\\n  build', '(eas build)', 'echo $(eas build)',
    'EXPO_TOKEN=x eas build', 'env CI=1 eas submit', 'if true; then eas build; fi',
    'bash -lc "npx eas submit --latest"', 'cmd /c "npx eas-cli build"', '"C:\\tools\\eas.cmd" submit',
    'node ./node_modules/eas-cli/bin/run build',
  ]) assert.equal(isReleaseCommand(command), true, command);
});

test('checks, read-only queries, and quoted text stay available', () => {
  for (const command of [
    'echo "npx eas build"', "git commit -m 'Document eas submit; eas build'", 'npx expo install --check', 'npx expo-doctor',
    'npx expo config --type public --json', 'eas build:list', 'eas build:view abc --json', 'eas update:list',
    'eas whoami', 'eas --version', 'eas build --help', 'grep -rn "eas build" docs', 'npm ci', 'npx tsc --noEmit',
  ]) assert.equal(isReleaseCommand(command), false, command);
});

test('package scripts are followed, including lifecycle hooks and cycles', (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'release-guard-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ scripts: {
    release: 'npm run upload', upload: 'eas submit --latest',
    check: 'node --version', postcheck: 'eas build', loop: 'npm run loop', lint: 'expo lint',
  } }));
  for (const [command, expected] of [['npm run release', true], ['yarn release', true], ['pnpm run check', true], ['npm run loop', false], ['npm run lint', false]]) {
    assert.equal(isReleaseCommand(command, cwd), expected, command);
  }
});

test('the hook denies with a reason and stays silent otherwise', () => {
  const run = (input) => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
  const denied = run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'eas build' } }));
  assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, 'deny');
  const allowed = run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'npm test' } }));
  assert.deepEqual([allowed.status, allowed.stdout, allowed.stderr], [0, '', '']);
  const unreadable = run('not json');
  assert.deepEqual([unreadable.status, unreadable.stdout], [0, '']);
  assert.match(unreadable.stderr, /was not checked/);
});
