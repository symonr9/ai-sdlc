# Linecount repository profile

This is a filled profile for the illustrative repository in the [Linecount walkthrough](README.md). The roles and local policy are examples.

## Baseline

| Field | Local value |
| --- | --- |
| Maintainer and decision owner | The CLI maintainer owns conventions, merge decisions, and release approval. The backup maintainer handles escalations |
| Toolkit import | [Bundled toolkit](../../README.md), installed at `docs/ai-sdlc/` in the example repository. The imported [core](../../core-workflows.md) has SHA-256 `dab854542f1b90ad693c5a8f61442157fe62a9404aef3ef84eb8628222e7d87c` with LF line endings. Last verified December 14, 2026. See the [replay results](README.md#replay-the-evidence) |
| Agent instructions | The example repository's root `AGENTS.md` points to the shared core and `docs/ai-sdlc-profile.md`. The two Python files sit at the repository root |
| Project policy | Use Python 3.12 and the standard library. Treat machine-readable output and exit codes as public contracts. Test behavior by invoking the CLI with synthetic files |

## Verification and review

Run `python -B -m unittest -v` from the directory containing `linecount.py`. The tests create their own temporary files.

| Gate | When it applies | Required evidence | Owner |
| --- | --- | --- | --- |
| Local verification | Every code change, including help copy | Test result tied to the candidate | Author |
| Independent review | New flags or changes to output, exit status, data access, or release behavior | Fresh, read-only phase and cumulative reviews. An independent human may review when an agent reviewer is unavailable | Reviewer and CLI maintainer |
| Trust boundary | Changes to file access authority or where data goes | Document the changed flow and test allowed and denied behavior | CLI maintainer |
| Release and recovery | Publishing a source tag | Test and smoke-check the tagged candidate in a clean checkout. Record the prior version, recovery plan, and human approval | CLI maintainer |

Record gate decisions and reviews in the change discussion. For a suspected pre-existing failure, attach results from the same check on the baseline and candidate. A maintainer other than the author can approve a scoped exception for an unrelated pre-existing failure with an expiry date and a follow-up owner. Cumulative review and compatibility checks for public behavior are required and cannot be waived in this example.

## Coding-agent permissions

| Field | Local value |
| --- | --- |
| Allowed tools and environments | Implementation agents may read and edit the local checkout and run tests. Reviewers may read the candidate and run tests that write temporary fixtures. Agents run without network access |
| Data and credentials | Use synthetic input files. The example uses no account credentials or production data |
| Actions requiring human approval | The CLI maintainer approves and performs merges and pushes release tags. Record approval against the exact candidate in the change discussion |

## Dependency and vulnerability maintenance

| Field | Local value |
| --- | --- |
| Dependency additions and updates | The CLI maintainer tracks the Python runtime and reviews its security advisories before tagging releases. Review any proposed third-party dependency in the change discussion and run the local test suite |
| Vulnerability response | The sample `SECURITY.md` directs reports to the private maintainer inbox at `security@linecount.example`. The CLI maintainer triages reports in the private tracker. The backup maintainer handles urgent reports if the owner is unavailable |
| Fix or mitigation verification | Attach a focused check or other evidence of effectiveness. For a fix, record the version containing it and confirm that version is available to users. For a mitigation, verify it is active and effective where needed |

## Optional packs and adapters

None. The example uses the portable core and runs its checks locally.

## Local overrides

None. The gate requirements above apply the core to this CLI.
