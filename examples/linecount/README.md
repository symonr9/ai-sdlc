# Linecount worked example

Use this example to see how one repository handles a routine fix and a change to a public CLI contract. Start with the [filled repository profile](profile.md). The repository roles, approvals, and review history are illustrative. The CLI and test results are reproducible.

## Run the CLI

Linecount counts lines in a UTF-8 text file. It uses the Python standard library. From this directory, run the CLI on a file and run the project's one verification command.

```sh
python linecount.py linecount.py
python linecount.py --json linecount.py
python -B -m unittest -v
```

The files in this directory contain the final candidate, `S2`. The [snapshot table](#replay-the-evidence) identifies the earlier versions used in both changes.

## Routine fix

**CLI-1.** Correct `Cont lines in a text file.` to `Count lines in a text file.` in `--help`. This is routine under the profile because it changes help copy. Counting, machine-readable output, and exit behavior are outside the change.

The author compared baseline `B0` with candidate `R1`. The new `test_help` failed on `B0` with the `R1` tests. All three tests passed on `R1`. The local verification gate was **Passed**. Independent review was **Not applicable** under the routine-change policy. The maintainer approved `R1` for merge in the example change discussion.

## Significant change

**CLI-2.** Add an opt-in `--json` flag so a script can read the count as structured output. The new flag and its output format are public contracts. The change has one implementation phase and a separate cumulative review before merge.

| ID | Acceptance check | Evidence |
| --- | --- | --- |
| C1 | A call without `--json` still prints the decimal count followed by a newline. A two-line file whose last line has no terminator still counts as two | `test_default_output` |
| C2 | `--json` prints one newline-terminated object containing the integer `line_count` | `test_json_output` |
| C3 | A missing file exits with status 1, prints a diagnostic on stderr, and leaves stdout empty in both modes | `test_missing_file` and `test_missing_file_in_json_mode` |

The trust-boundary gate was **Not applicable**. Both formats read the same local file with the caller's permissions and send only the count to stdout.

### Gate decisions

The maintainer applied the [shared gate decision rules](../../core-workflows.md#gate-decisions-and-exceptions) to each candidate.

| Candidate | Local verification | Phase review | Cumulative review | Merge decision |
| --- | --- | --- | --- | --- |
| `S1` | Passed. The initial five tests checked JSON parsing but missed the newline | Failed. Finding R-01 showed C2 was unmet | Pending | **Failed** |
| `S2`, after phase re-review | Passed. Five tests including the new newline assertions | Passed. R-01 resolved | Pending. The independent cumulative review was outstanding | **Pending** |
| `S2`, after cumulative review | Passed on the same candidate | Passed | Passed. The integrated change met C1 through C3 | **Passed** |

The maintainer approved `S2` for merge in the example change discussion. No exception was requested. The release gate remains **Pending** until the maintainer runs the clean-checkout smoke test and approves the source tag. The release record would identify `S2` as the candidate and the previous tag as the recovery point. If scripts already use `--json`, publish a corrected version or update those scripts before returning to the old tag.

### Review record

All reviewers used fresh context and worked read-only. Each received baseline `R1`, the exact candidate in the [snapshot table](#replay-the-evidence), acceptance checks C1 through C3, and the profile's test command.

| Review | Scope and result | Disposition |
| --- | --- | --- |
| Phase review on `S1`, reviewer A | C1 through C3. All five initial tests passed. **R-01, blocker** in `linecount.py` at the JSON `print` call. With `--json`, `end=""` removed the delimiter. A consumer that requires newline-delimited records can reject the result | Restore the delimiter and extend `test_json_output` to require a single newline-terminated line |
| Phase re-review on `S2`, reviewer B | Ran the final suite against `S1` with `S2` tests. Only `test_json_output` failed. Reran the same suite on `S2`. All five tests passed | R-01 resolved. Send `S2` to cumulative review |
| Cumulative review on `S2`, reviewer C | Compared `R1` with `S2` and covered default compatibility, JSON output, and both error paths. All five tests passed on `S2` | No blocking findings. CLI maintainer owns merge and release decisions |

## Replay the evidence

The IDs below name exact snapshots of the two Python files. The hashes are the first 12 characters of each file's SHA-256 with UTF-8 encoding and LF line endings.

| Snapshot | State | `linecount.py` | `test_linecount.py` |
| --- | --- | --- | --- |
| `B0` | Original help text and plain-output CLI | `91e57bbbf3c8` | `32ec82d956e6` |
| `R1` | Help corrected, plain output only | `c9e3f4984592` | `2704915a242f` |
| `S1` | Initial JSON change | `00e9deb08a98` | `5324f93e356c` |
| `S2` | Final JSON change in this directory | `d3cd6e77a6fe` | `b6ce8ed76cd0` |

Make a scratch copy of [linecount.py](linecount.py) and [test_linecount.py](test_linecount.py) for each earlier snapshot you want to reproduce.

- **S1 from S2.** Add `end=""` as the second argument to the JSON `print` call. Remove both newline assertions from `test_json_output`.
- **R1 from S2.** Remove `import json` from both files. Remove the `--json` argument and replace the final output branch with `print(count)`. Remove `test_json_output` and `test_missing_file_in_json_mode` through the blank lines before the next method or module guard.
- **B0 from R1.** Change `Count` to `Cont` in the CLI description. Remove `test_help` through the blank line before the next method.

Run `python -B -m unittest -v` from each snapshot directory. To reproduce the two regression failures, put the newer test file beside the older CLI in a scratch directory and run the same command.

| Files tested together | Result |
| --- | --- |
| `B0` | 2 passed |
| `B0` CLI with `R1` tests | 2 passed, `test_help` failed |
| `R1` | 3 passed |
| `S1` | 5 passed with the initial tests |
| `S1` CLI with `S2` tests | 4 passed, `test_json_output` failed |
| `S2` | 5 passed |
