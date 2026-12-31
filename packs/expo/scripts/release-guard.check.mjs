import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    'timeout 600 eas build', 'nice -n 5 eas build', 'sudo -u me eas build', 'env -u FOO eas build', 'if ! eas build; then exit 1; fi',
    'cross-env APP_VARIANT=production eas build', 'dotenv -e .env -- eas submit', 'bundle exec fastlane release',
    'npx -c "eas build"', 'OUT="$(eas build --json)"', 'yarn workspace mobile eas build', '{ eas build; }',
    "# don't build yet\neas build\necho 'done'", "bash <<'EOF'\neas build\nEOF", 'npm test 2>&1 | tail; eas build',
    'grep -q x <<< "$OUT" && echo y\neas build', 'cat <<\\EOF\nhi\nEOF\neas build',
    'eas config', 'eas env:list', 'C:\\tools\\eas.cmd build',
  ]) assert.equal(isReleaseCommand(command), true, command);
});

test('checks, read-only queries, and quoted text stay available', () => {
  for (const command of [
    'echo "npx eas build"', "git commit -m 'Document eas submit; eas build'", 'npx expo install --check', 'npx expo-doctor',
    'npx expo config --type public --json', 'eas build:list', 'eas build:view abc --json', 'eas update:list',
    'eas whoami', 'eas --version', 'eas build --help', 'grep -rn "eas build" docs', 'npm ci', 'npx tsc --noEmit',
    "cat > notes.md <<'EOF'\nRun this:\neas build --platform ios\nEOF", 'git commit -F - <<EOF\neas submit removed\nEOF',
    'git commit -m "$(cat <<\'EOF\'\nDon"t run\neas build\nEOF\n)"', 'ls # then; eas build', 'command -v eas', 'eas device:list',
    'fastlane lanes', 'eas --version 2>&1',
  ]) assert.equal(isReleaseCommand(command), false, command);
});

test('package scripts are followed, including lifecycle hooks and cycles', (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'release-guard-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ scripts: {
    release: 'npm run upload', upload: 'eas submit --latest',
    check: 'node --version', postcheck: 'eas build', pack: 'node --version', prepack: 'eas build', loop: 'npm run loop', lint: 'expo lint',
  } }));
  for (const [command, expected] of [['npm run release', true], ['yarn release', true], ['pnpm run check', true], ['npm run pack', true], ['node --run release', true], ['npm-run-all lint release', true], ['npm run loop', false], ['npm run lint', false]]) {
    assert.equal(isReleaseCommand(command, cwd), expected, command);
  }
});

test('scripts are read from the directory the command uses', (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'release-guard-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(path.join(cwd, 'apps/mobile'), { recursive: true });
  writeFileSync(path.join(cwd, 'apps/mobile/package.json'), JSON.stringify({ scripts: { ship: 'eas build' } }));
  for (const command of ['cd apps/mobile && npm run ship', 'npm --prefix apps/mobile run ship', 'npm run ship --prefix=apps/mobile', 'yarn --cwd apps/mobile ship', 'pnpm -C apps/mobile ship']) {
    assert.equal(isReleaseCommand(command, cwd), true, command);
  }
  assert.equal(isReleaseCommand('npm run ship', cwd), false);
  const payload = { cwd: path.join(cwd, 'apps/mobile'), tool_input: { command: ['npm', 'run', 'ship'] } };
  assert.match(spawnSync(process.execPath, [script], { input: JSON.stringify(payload), encoding: 'utf8' }).stdout, /"deny"/);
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
