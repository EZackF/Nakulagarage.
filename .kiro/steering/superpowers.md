# Superpowers Workflow for Kiro

Use this workflow for software-development tasks in this workspace. It adapts the project practices from [obra/superpowers](https://github.com/obra/superpowers) to Kiro steering. This is a local adaptation, not the official Superpowers plugin.

## Before Changing Code

- For a new feature, behavior change, or non-trivial task, first clarify the intended outcome, scope, constraints, and success criteria.
- Inspect the relevant existing code, tests, configuration, and recent changes before proposing edits.
- For work with meaningful design choices, present the viable approaches and their trade-offs, recommend one, and get approval before implementation.
- For a small, unambiguous change, state the implementation choice briefly and proceed without unnecessary ceremony.
- Do not expand scope with unrelated refactors or features.

## Plan Before Multi-Step Work

- For multi-step work, write a concise design or implementation plan before editing product code.
- Name the files to create or modify, the interfaces involved, and the verification command for each task.
- Break work into small, independently verifiable steps.
- Keep the plan aligned with the existing stack and conventions.

## Test-Driven Development

- For new behavior and bug fixes, write a focused failing test before production code whenever the project has a suitable test setup.
- Run the test and confirm it fails for the expected reason.
- Implement the smallest change that makes it pass.
- Run the focused test, then the relevant full test suite.
- Refactor only after the tests pass. Avoid adding behavior not required by the task.
- If a test-first workflow is impractical because the repository has no suitable test setup, state that limitation and use the strongest available verification instead.

## Debugging

- Do not guess at fixes. Read the complete error, reproduce the issue, inspect recent changes, and trace the data flow to the root cause first.
- Compare the failing path with a working example in the same codebase.
- Form one specific hypothesis, test it with the smallest change, and reassess if it fails.
- Add a regression test before applying a bug fix when practical.
- Do not bundle unrelated fixes or refactors with a bug fix.

## Safe Repository Changes

- Preserve existing user changes. Do not reset, overwrite, or delete unrelated work.
- Use the repository's existing package manager, scripts, naming, and formatting conventions.
- Keep secrets out of source code and logs. Validate input at trust boundaries.
- Use isolated branches or worktrees for risky or parallel work when appropriate, but do not create them without a reason.
- Do not commit, push, deploy, change permissions, or remove data unless the user explicitly asks.

## Completion Verification

Before claiming work is complete:

1. Identify the command that proves the claim.
2. Run the complete relevant verification command freshly.
3. Read the output and check the exit code.
4. Report the actual result, including failures or unverified areas.

Do not claim that code is fixed, tests pass, or a build succeeds based only on inspection or an agent report.

## Communication

- State assumptions and unknowns plainly.
- Prefer evidence, exact file paths, commands, and error messages over vague status.
- Stop when the requested scope is complete. Recommend follow-up work separately rather than doing it automatically.
