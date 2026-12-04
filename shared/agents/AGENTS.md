# T3 Code window
All agents, including subagents and delegated agents, must keep the T3 Code application on the monitor and workspace where I put it. 
Never move T3 Code to a virtual monitor, private virtual display, or another monitor or workspace.

# Projects with worktrees
In a worktree, start your own dev servers on free ports, and seed a fresh db if there is a seed script. Don't use my dev servers or another agent's.
Set ports, URLs, and database names with terminal commands, such as `--port` flags and environment variables. Don't edit tracked files for this, so nothing gets committed by accident.
If a port is hardcoded and no flag or environment variable can change it, use an untracked override file, such as a temporary Vite config, and delete it when you finish.

# Runtime modes for delegated models
When you start a model in a delegated task or new thread, such as with `delegate_task`, `t3_thread_launch`, or `create_threads`, set its runtime mode by harness:
- Codex harness: use `auto`, the auto-review classifier.
- Claude harness: use `full-access`.
