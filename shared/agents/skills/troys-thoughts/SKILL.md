---
name: troys-thoughts
description: Use when Troy asks for "Troy's thoughts" on a pull request he is reviewing, or asks you to put his review fixes in a PR instead of review comments. Use this skill.
---

# Troy's thoughts

Like `draft-review`, but instead of leaving review comments, make the fixes. Put
every fix in one PR that targets the branch of the PR Troy is reviewing.

## Collect the fixes

- Include each finding Troy has agreed to fix. If he has not agreed to a list yet,
  show him the findings and ask which to include before you change any code.
- Put all of the agreed fixes in the one PR. Do not split them across PRs or leave
  any of them as review comments.

## Make the fixes

1. Read the reviewed PR. Record its repo, head branch, head SHA, and base branch.
2. Fetch the latest head branch. Create a new branch from it named
   `<head-branch>-troys-thoughts`. Work in a separate worktree so Troy's checkout
   and its local changes stay untouched. Create it with the `create-worktree` skill.
3. Make each fix with the smallest change that solves it. Follow the repo's
   conventions and instructions. Use one commit for each fix so the author can
   take or drop fixes one at a time.
4. Have a sol agent test the changes in the browser.
5. Run the checks the repo's CI runs, such as typecheck, lint, and tests. Add or
   update tests when a fix changes behavior and the repo has a test setup. If a
   fix cannot be verified, say so in the PR description and the report.

## Open the draft PR

1. Push the new branch to the repo that holds the reviewed PR's head branch. If
   Troy cannot push there, such as when the head branch is in a fork he cannot
   write to, report the blocker and ask him what to do.
2. Open a draft PR with the reviewed PR's head branch as its base. Never target
   the default branch.
3. Write the description in Troy's voice; use the `write-as-troy` skill. Keep it
   direct and concise:
   - One line that links the reviewed PR and says this PR holds Troy's fixes for it.
   - A numbered list with one item for each fix. State the problem and the fix,
     and name the main file. Omit how you found the issue.
   - One short line that says how you verified the fixes.
4. Link the new PR in the harness. In T3 Code, use `link_pull_request`.

## Limits

- Never push to the reviewed PR's branch or any branch other than the new one.
- Never mark the new PR ready for review, merge it, or request reviewers. Troy
  reviews the draft and shares it himself.
- Do not comment on the reviewed PR unless Troy asks.

## Report

Give Troy the draft PR link, the list of fixes, the checks you ran and their
results, and any finding you could not fix or verify.
