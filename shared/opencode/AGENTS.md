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
