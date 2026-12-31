#!/usr/bin/env node
// PreToolUse hook: stop a coding agent from starting an EAS build, store
// submission, or over-the-air update. It reads the hook payload on stdin and
// answers with a deny decision, or prints nothing to allow the command.
//
// This catches ordinary commands and package script aliases. It is a reminder,
// not a security boundary: a shell can hide a command in ways this cannot see.
// Keep EXPO_TOKEN, store keys, and an EAS login out of the agent's environment.

import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Everything else `eas` can do is refused, so a new command starts out blocked.
const READ_ONLY_EAS = /^(?:(?:build|submit|update|branch|channel|deploy|workflow|project|runtimeversion):(?:list|view|info|insights|runs|status|logs|validate)|build:version:get|fingerprint:(?:compare|generate)|config|diagnostics|whoami|help)$/;

const programName = (token = '') => token.split(/[\\/]/).at(-1)
  .replace(/\.(?:cmd|exe|ps1|bat)$/i, '').replace(/(.)@[^@]*$/, '$1').toLowerCase();

/** Split a command line into commands, each a list of unquoted tokens. */
function commands(line) {
  const result = [[]];
  const text = line.replace(/\\\r?\n/g, ' ');
  for (const [token] of text.matchAll(/(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s;&|(){}`"'])+|[;&|(){}`\n]/g)) {
    if (/^[;&|(){}`\n]$/.test(token)) result.push([]);
    else result.at(-1).push(token.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'/g, (_, double, single) => double ?? single));
  }
  return result.filter((command) => command.length);
}

/** Drop leading options, and the value of the ones that take a value. */
function skipOptions(args) {
  let index = 0;
  while (args[index]?.startsWith('-')) {
    const option = args[index++];
    if (option === '--') break;
    if (['-p', '--package', '--prefix', '--cwd', '-C', '--filter', '-F', '-w', '--workspace', '--dir'].includes(option)) index++;
  }
  return args.slice(index);
}

function packageScripts(cwd) {
  try {
    return JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8')).scripts ?? {};
  } catch {
    return {};
  }
}

/** True when the command would start a build, submission, or published update. */
export function isReleaseCommand(line, cwd = process.cwd(), seen = new Set()) {
  const inspect = (tokens) => check(tokens);
  const script = (name) => {
    if (!name || seen.has(name)) return false;
    seen.add(name);
    const scripts = packageScripts(cwd);
    return [`pre${name}`, name, `post${name}`].some((key) => typeof scripts[key] === 'string' && isReleaseCommand(scripts[key], cwd, seen));
  };

  function check(tokens) {
    let rest = [...tokens];
    // Assignments and wrappers in front of the real program.
    while (rest.length && (/^\w+=/.test(rest[0]) || ['env', 'sudo', 'command', 'exec', 'time', 'nohup', 'then', 'do', 'else', '!'].includes(rest[0]))) {
      rest = /^\w+=/.test(rest[0]) ? rest.slice(1) : skipOptions(rest.slice(1));
    }
    const program = programName(rest[0]);
    const args = rest.slice(1);

    if (program === 'eas' || program === 'eas-cli') {
      if (args.some((arg) => ['--help', '-h', '--version', '-v'].includes(arg))) return false;
      const command = skipOptions(args)[0]?.toLowerCase();
      return command !== undefined && !READ_ONLY_EAS.test(command);
    }
    if (program === 'testflight') return true; // `npx testflight` builds and submits.
    if (program === 'fastlane') return args.length > 0 && !['--version', 'lanes', 'help'].includes(args[0]);
    if (['bash', 'sh', 'zsh', 'pwsh', 'powershell', 'cmd'].includes(program)) {
      const flag = args.findIndex((arg) => /^(?:-[a-z]*c|-command|\/c)$/i.test(arg));
      return flag >= 0 && isReleaseCommand(args.slice(flag + 1).join(' '), cwd, seen);
    }
    if (program === 'npx' || program === 'bunx') return inspect(skipOptions(args));
    if (['npm', 'pnpm', 'yarn', 'bun'].includes(program)) {
      const [command, ...after] = skipOptions(args);
      if (['exec', 'dlx', 'x'].includes(command)) return inspect(skipOptions(after));
      if (['run', 'run-script'].includes(command)) return script(skipOptions(after)[0]);
      if (['eas', 'eas-cli', 'testflight', 'fastlane'].includes(programName(command))) return inspect([command, ...after]);
      return script(command);
    }
    if (program === 'node' && /(?:^|[\\/])eas-cli[\\/]bin[\\/]run(?:\.js)?$/.test(args[0] ?? '')) return inspect(['eas', ...args.slice(1)]);
    return false;
  }

  return commands(line).some(check);
}

function commandOf(payload) {
  const command = payload?.tool_input?.command ?? payload?.tool_input?.cmd;
  return Array.isArray(command) ? command.join(' ') : command;
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    console.error('release-guard: could not read the hook payload, so this command was not checked.');
    return;
  }
  const command = commandOf(payload);
  if (typeof command !== 'string') return;
  if (!isReleaseCommand(command, payload.tool_input?.workdir ?? payload.cwd ?? process.cwd())) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: 'Builds, store submissions, and published updates are started by a person in this repository. Finish the checks, then give the person the exact command to run. Do not look for another way to run it.',
    },
  }));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
