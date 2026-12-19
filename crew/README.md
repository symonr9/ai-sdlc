# Optional agent crew

Install the same ten read-only roles across projects. Review the [contract](.agents/crew/README.md) and [catalog](.agents/crew/roles.json). Use a trusted repository. No account is needed for the static checks.

1. From this directory copy `.agents/crew/`, `.codex/agents/`, `.claude/agents/` and `tests/test_crew.py` into matching paths at the receiving repository root. Review collisions and merge only the listed role entries. Preserve existing files. Add `/.agents/local/` to the root `.gitignore`. Keep the private directory out of toolkit updates.
2. Add the following paragraph to the receiving project's shared instructions. Have Claude import them through `@AGENTS.md` in its root `CLAUDE.md`. Keep the project's approval and independence rules.
   > For delegated work apply the crew contract in `.agents/crew/README.md`. Use the role catalog in that folder. Relay each participant's brief in private chat and use neutral evidence for shared output. Offer optional local setup on request.
3. Run `python -B -m unittest discover -s tests -p test_crew.py` at the receiving root. In fresh trusted Codex and Claude sessions ask for a reliability-reviewer inspection of the contract example. Confirm role discovery, a brief, neutral evidence and unchanged files. Use the documented fallback if native discovery fails.
4. Optionally [create a local crew](.agents/crew/setup.md) after the privacy checks pass. Try switching back to neutral before sharing any result. No personal configuration belongs in this package.

For upgrades compare role IDs and descriptions with both provider entries, rerun the checks and review permission changes. Remove installed entries and routing text to uninstall. Retain the ignore rule while local settings exist.
