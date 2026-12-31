#!/usr/bin/env node
// PreToolUse hook: stop a coding agent from starting an EAS build, store
// submission, or over-the-air update. It reads the hook payload on stdin and
// answers with a deny decision, or prints nothing to allow the command.
//
// This catches ordinary commands and package script aliases. It is a reminder,
// not a security boundary: a shell can hide a command in ways this cannot see,
// and an unreadable payload is allowed. Keep EXPO_TOKEN, store keys, and an EAS
// login out of the agent's environment.

import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Everything else `eas` can do is refused, so a new command starts out blocked.
// `eas config` is left out because it can print environment values.
const READ_ONLY_EAS = /^(?:(?:build|submit|update|branch|channel|deploy|device|workflow|project|runtimeversion):(?:list|view|info|insights|runs|status|logs|validate)|build:version:get|fingerprint:(?:compare|generate)|metadata:lint|diagnostics|whoami|help)$/;

const SHELLS = ['bash', 'sh', 'zsh', 'pwsh', 'powershell', 'cmd'];
const KEYWORDS = ['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{'];
// Programs that run the command after them, with their options that take a value.
const WRAPPERS = {
  env: ['-u', '--unset', '-C', '--chdir'], sudo: ['-u', '--user', '-g', '--group'], timeout: ['-s', '--signal', '-k', '--kill-after'],
  nice: ['-n'], time: ['-f', '-o'], exec: ['-a'], command: [], nohup: [], 'cross-env': [], 'cross-env-shell': [], dotenv: ['-e', '-f', '-v'],
};
const PACKAGE_DIR = ['--prefix', '--cwd', '-C', '--dir'];
const PACKAGE_OPTIONS = [...PACKAGE_DIR, '-p', '--package', '--filter', '-F', '-w', '--workspace'];

const programName = (token = '') => token.split(/[\\/]/).at(-1)
  .replace(/\.(?:cmd|exe|ps1|bat)$/i, '').replace(/(.)@[^@]*$/, '$1').toLowerCase();

/** Split shell text into commands, each `{ tokens, input }` with any heredoc body as input. */
export function parseCommands(text) {
  const commands = [];
  let index = 0;

  function parse(until) {
    let current = { tokens: [], input: '' };
    let word = null;
    let pending = []; // Heredocs whose bodies start after the next newline.
    const endWord = () => {
      if (word !== null) current.tokens.push(word);
      word = null;
    };
    const endCommand = () => {
      endWord();
      if (current.tokens.length) commands.push(current);
      current = { tokens: [], input: '' };
    };
    const add = (value) => { word = (word ?? '') + value; };

    while (index < text.length) {
      const char = text[index];
      if (char === until) break;
      if (char === '\\') {
        const next = text[index + 1] ?? '';
        index += 2;
        if (next === '\r' && text[index] === '\n') index++;
        else if (next !== '\n' && next !== '\r') add(/\w/.test(next) ? `\\${next}` : next); // Keep Windows paths whole.
      } else if (char === "'") {
        const end = text.indexOf("'", index + 1);
        add(text.slice(index + 1, end < 0 ? undefined : end));
        index = end < 0 ? text.length : end + 1;
      } else if (char === '"') {
        index++;
        add('');
        while (index < text.length && text[index] !== '"') {
          if (text[index] === '\\' && /["\\$`]/.test(text[index + 1] ?? '')) {
            add(text[index + 1]);
            index += 2;
          } else if (text.startsWith('$(', index)) {
            index += 2;
            parse(')');
            index++;
          } else add(text[index++]);
        }
        index++;
      } else if (text.startsWith('$(', index)) {
        add('');
        index += 2;
        parse(')');
        index++;
      } else if (char === '#' && word === null) {
        while (index < text.length && text[index] !== '\n') index++;
      } else if (text.startsWith('<<<', index)) {
        endWord();
        add('<<<');
        endWord();
        index += 3;
      } else if (text.startsWith('<<', index)) {
        const [match, dash, , delimiter] = /^<<(-?)[ \t]*\\?(['"]?)([^\s'";&|()<>]+)\2/.exec(text.slice(index, index + 200)) ?? ['<<'];
        endWord();
        if (delimiter) pending.push({ owner: current, delimiter, dash });
        index += match.length;
      } else if (char === '\n') {
        endCommand();
        index++;
        for (const { owner, delimiter, dash } of pending) {
          while (index < text.length) {
            const end = text.indexOf('\n', index);
            const line = text.slice(index, end < 0 ? undefined : end).replace(/\r$/, '');
            index = end < 0 ? text.length : end + 1;
            if ((dash ? line.replace(/^\t+/, '') : line) === delimiter) break;
            owner.input += `${line}\n`;
          }
        }
        pending = [];
      } else if (/\s/.test(char)) {
        endWord();
        index++;
      } else if (char === '&' && text[index - 1] === '>') {
        add(char);
        index++;
      } else if (/[;&|()`]/.test(char)) {
        endCommand();
        index++;
      } else {
        add(char);
        index++;
      }
    }
    endCommand();
  }

  // An unmatched `)` ends nothing at the top level, so keep going to the end.
  parse(undefined);
  return commands;
}

/** Drop leading options, and the value of the ones that take a value. */
function skipOptions(args, withValue = []) {
  let index = 0;
  while (args[index]?.startsWith('-')) {
    const option = args[index++];
    if (option === '--') break;
    if (withValue.includes(option)) index++;
  }
  return args.slice(index);
}

function optionValue(args, names) {
  for (const [index, arg] of args.entries()) {
    if (arg === '--') return undefined;
    if (names.includes(arg)) return args[index + 1];
    const name = names.find((item) => item.startsWith('--') && arg.startsWith(`${item}=`));
    if (name) return arg.slice(name.length + 1);
  }
  return undefined;
}

/** True when the command would start a build, submission, or published update. */
export function isReleaseCommand(line, cwd = process.cwd(), seen = new Set()) {
  let directory = cwd;
  const inspectText = (text, where = directory) => isReleaseCommand(text, where, seen);

  function script(name, where = directory) {
    const key = `${where}\n${name}`;
    if (!name || seen.has(key)) return false;
    seen.add(key);
    let scripts;
    try {
      scripts = JSON.parse(readFileSync(path.join(where, 'package.json'), 'utf8')).scripts ?? {};
    } catch {
      return false;
    }
    return [`pre${name}`, name, `post${name}`].some((item) => typeof scripts[item] === 'string' && inspectText(scripts[item], where));
  }

  function check(tokens, input = '') {
    // Drop redirections such as `2>&1` and `> file`.
    let rest = tokens.filter((token, index) => !/^\d*[<>]/.test(token) && !/^\d*[<>]+$/.test(tokens[index - 1] ?? ''));
    for (;;) {
      const name = programName(rest[0]);
      if (/^\w+=/.test(rest[0] ?? '') || KEYWORDS.includes(rest[0])) rest = rest.slice(1);
      else if (name === 'bundle' && rest[1] === 'exec') rest = rest.slice(2);
      else if (Object.hasOwn(WRAPPERS, name)) {
        rest = skipOptions(rest.slice(1), WRAPPERS[name]);
        if (name === 'timeout') rest = rest.slice(1);
        if (name === 'cross-env-shell') return inspectText(rest.join(' '));
      } else break;
    }
    const program = programName(rest[0]);
    const args = rest.slice(1);

    if (program === 'cd' || program === 'pushd') {
      if (args[0]) directory = path.resolve(directory, args[0]);
      return false;
    }
    if (program === 'eas' || program === 'eas-cli') {
      if (args.some((arg) => arg === '--help' || arg === '-h')) return false;
      const command = skipOptions(args)[0]?.toLowerCase();
      return command !== undefined && !READ_ONLY_EAS.test(command);
    }
    if (program === 'testflight') return true; // `npx testflight` builds and submits.
    if (program === 'fastlane') return args.length > 0 && !['--version', '-v', 'lanes', 'help'].includes(args[0]);
    if (SHELLS.includes(program)) {
      const flag = args.findIndex((arg) => /^(?:-[a-z]*c|-command|\/c)$/i.test(arg));
      return inspectText(flag >= 0 ? args.slice(flag + 1).join(' ') : input);
    }
    if (program === 'npx' || program === 'bunx') {
      const call = optionValue(args, ['-c', '--call']);
      return call ? inspectText(call) : check(skipOptions(args, PACKAGE_OPTIONS));
    }
    if (['npm', 'pnpm', 'yarn', 'bun'].includes(program)) {
      const where = path.resolve(directory, optionValue(args, PACKAGE_DIR) ?? '.');
      let [command, ...after] = skipOptions(args, PACKAGE_OPTIONS);
      if (program === 'yarn' && command === 'workspace') [, command, ...after] = after;
      if (['exec', 'dlx', 'x'].includes(command)) return check(skipOptions(after, PACKAGE_OPTIONS));
      if (['run', 'run-script'].includes(command)) return script(skipOptions(after, PACKAGE_OPTIONS)[0], where);
      if (['eas', 'eas-cli', 'testflight', 'fastlane'].includes(programName(command))) return check([command, ...after]);
      return script(command, where);
    }
    if (['npm-run-all', 'run-s', 'run-p'].includes(program)) return args.some((name) => script(name));
    if (program === 'node') {
      if (args[0] === '--run') return script(args[1]);
      if (/(?:^|[\\/])eas-cli[\\/]bin[\\/]run(?:\.js)?$/.test(args[0] ?? '')) return check(['eas', ...args.slice(1)]);
    }
    return false;
  }

  return parseCommands(line).some(({ tokens, input }) => check(tokens, input));
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    console.error('release-guard: could not read the hook payload, so this command was not checked.');
    return;
  }
  const value = payload?.tool_input?.command ?? payload?.tool_input?.cmd;
  const command = Array.isArray(value) ? value.join(' ') : value;
  if (typeof command !== 'string') return;
  if (!isReleaseCommand(command, payload.tool_input.workdir ?? payload.cwd ?? process.cwd())) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: 'A person runs builds, store submissions, published updates, and EAS account, credential, or environment commands in this repository. Finish the checks, then give the person the exact command to run. Do not look for another way to run it.',
    },
  }));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
