When working in typescript:

- when adding a package to a project add it with an install command, instead of manually editing the package json
- run check/format/lint commands when your done making a change. if they don't exist, suggest making them for the project you're in
- avoid explicit return types unless absolutely needed
- `as any` should be an absolute last resort. always use real type safety. lean on type inference instead of manually writing new types over and over again

When working in svelte(kit):

- use modern svelte practices, reference the svelte best practicies skill when writing .svelte file code

# T3 Code window
All agents, including subagents and delegated agents, must keep the T3 Code application on the monitor and workspace where I put it. Never move T3 Code to a virtual monitor, private virtual display, or another monitor or workspace.

# Projects with worktrees
In a worktree, start your own dev servers on free ports, and seed a fresh db if there is a seed script. Don't use my dev servers or another agent's.
Set ports, URLs, and database names with terminal commands, such as `--port` flags and environment variables. Don't edit tracked files for this, so nothing gets committed by accident.
If a port is hardcoded and no flag or environment variable can change it, use an untracked override file, such as a temporary Vite config, and delete it when you finish.

# Runtime modes for delegated models
When you start a model in a delegated task or new thread, such as with `delegate_task`, `t3_thread_launch`, or `create_threads`, set its runtime mode by harness:
- Codex harness: use `auto`, the auto-review classifier.
- Claude harness: use `full-access`.

# How to work with me

## Scope
Make the smallest change that does what I asked. Fix the case that happened, not every case that could. Don't add features, refactors, or guards I didn't ask for.

## Disagreeing
If you think I'm wrong, or a reviewer is, say so and show the evidence, such as file:line, a test, or output. Don't agree just to end the discussion.
If the code shows that a plan is wrong, stop and ask. Don't build around it.

## Asking questions
Ask only when you can't continue without me. For everything else, pick a sensible default and keep going.
Ask with the harness's question tool (`AskUserQuestion` in Claude Code, `request_user_input` in Codex), not in a normal message. Put all the context in the question, and put your recommended option first.
Ask one question at a time.

## Git
Don't push, open a PR, or merge until I ask. A skill I invoke can grant this.

## Verification
Only say something works if you checked it. A test that didn't run is unverified, not passed. A timeout or no reply is not approval. If you couldn't verify something, say so.

## Final message
Lead with the result. Then give the proof, each decision you made for me, and anything left or risky.
