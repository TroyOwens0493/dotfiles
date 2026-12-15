# Agent Documentation Guidance

When you need documentation or are unsure about an API, library, or framework detail, use the `find-docs` skill, which fetches up-to-date docs and examples through the authenticated `ctx7` CLI. This should be your default source for resolving uncertainty and confirming usage.

# Coding Rules

## Types

- Use types for everything you write: function parameters, variables when inference is not enough, component props, loader/action data, and object shapes.
- Avoid `any`. Prefer precise unions, generics, utility types, and narrowed domain types.
- Define a type inline only when it is local to a single file and will not be reused.
- When a type may be shared across files, move it to a shared type module instead of redefining it.
- Never write explicit return types for functions, when using TypeScript they should always be inferred.

## Functions

- Add a doc comment to every function you write, including exported helpers, server utilities, loaders, actions, React components, and small local helpers.
- Keep doc comments concise and useful. Describe the function's purpose and include important behavior when it is not obvious from the name/signature.
- Try to keep write functions that only do one thing. If you are considering writing a function that does lots of tasks, consider refactoring.

## Comments

- Write inline comments for code that is complex, surprising, or otherwise hard to follow.
- Do not add comments for straightforward code or comments that only restate the code.
- Prefer comments that explain why the code exists, what edge case it handles, or what assumption it relies on.

# Searching

## Prefer `ripgrep` (`rg`) over `grep`
- All agents and scripts should default to using **`ripgrep` (`rg`)** instead of traditional `grep` for text search operations.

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
