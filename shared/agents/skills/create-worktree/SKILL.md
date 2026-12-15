---
name: create-worktree
description: Use whenever you create a Git worktree on Troy's machine, including for a PR, a Linear ticket, a review, or a delegated task. Names the worktree directory with only the Linear ticket number and the PR number so Troy can search for it.
---

# Create worktree

Name each worktree directory with only the Linear ticket number and the PR number.
Troy searches for worktrees by these numbers, so keep other words out of the name.

## Name the directory

- Use `<ticket-number>-<pr-number>`, with the ticket number first. Use digits
  only, without the team prefix. For Linear ticket `LEG-1883` and PR `#2041`, use
  `1883-2041`.
- If the work has no PR yet, use only the ticket number, such as `1883`. When the
  PR exists, rename the directory with `git worktree move` if no process is using
  it.
- If the work has a PR but no Linear ticket, use only the PR number, such as `2041`.
- If you cannot find either number, ask Troy before you create the worktree.
- If the directory already exists for different work, report the conflict and ask
  Troy. Do not reuse or delete it.

Find the ticket number in the branch name, the PR title or body, or the
conversation. Find the PR number with `gh pr view` or the conversation.

## Create the worktree

- Put the directory next to the project's other worktrees. For T3 Code projects,
  this is `~/.t3/worktrees/<repo>/`. Do not create it inside another checkout.
- The directory name does not set the branch name. Name the branch by the repo's
  rules or by the skill you are following.
- Do not change branches in Troy's checkout or move its local changes.
- After you create it, follow the global worktree rules for dev servers, ports,
  and databases, and any repo setup steps.
- If T3 Code or another harness creates the worktree for you, keep its name. Do
  not rename a worktree that a thread or process uses.
