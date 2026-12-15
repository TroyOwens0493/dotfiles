# Install the dotfiles with an agent

Follow this guide to install these dotfiles on a fresh macOS or Omarchy machine.
Do the work on the target machine. Do not only print a list of commands.
Use the files in this checkout as the source for packages and settings.
Apply the steps directly. This guide is the installation procedure; there is no
install script. Use `scripts/restore-nvim.lua` to restore pinned Neovim plugins.

## 1. Check the machine and the requested scope

- Use the normal user account. Use administrator access only for package commands
  that need it.
- Use the actual, absolute checkout path as `REPO_DIR`. Use `~/.config` as
  `CONFIG_DIR`. If `XDG_CONFIG_HOME` points elsewhere, stop and report the conflict.
- Do not create backup copies unless the user requests them. If a temporary Git
  stash is needed for an update, restore it and drop it after verification.
- Check `git status --short`. Preserve all existing edits. Do not pull, reset,
  commit, or push unless the user asks for that operation.
- Detect the operating system and whether the target is Mac hardware. On Linux,
  check the system vendor and product in `/sys/class/dmi/id/` or the device-tree
  model. If the hardware type is unclear, ask the user whether this is a Mac.
- On macOS, use `shared/` and `macos/`.
- On Linux, use `shared/` and `omarchy/` only if Omarchy is installed and
  `/usr/share/omarchy/default/hypr/bootstrap.lua` exists. This repo requires the
  Lua Hyprland config format. Do not install a desktop or convert another Linux
  system to Omarchy as part of this guide.
- For a new checkout, use `~/dotfiles`, outside `~/.config`. Keep the checkout at
  that path after setup because the config links use absolute paths.

Use the scope requested by the user:

| Scope | Work to do |
| --- | --- |
| Full setup (default) | Install packages, link configs, install config dependencies, and check the result. |
| Configs only | Link configs and check links. Do not install packages or download dependencies. |
| Skip packages | Link configs and install config dependencies with the tools already installed. |
| Preview / dry run | Inspect the machine and report planned changes. Do not create links, files, or downloads. |

Check Pi state before any change. If `~/.pi/agent` and `~/.config/pi` are both
directories and refer to different directories, stop. Report that their local
state must be combined first. Do not choose one and hide the other.

## 2. Prepare config paths

This guide is for a fresh install. Replace the default configs at the listed
destinations with the repo links. Leave correct links alone. Create parent
directories as needed.

Do not write through a directory link into another checkout. If a destination
parent is such a link, copy its contents to a real local directory first. When
editing a linked profile or Git config, make a local copy of its resolved
contents before editing it.

Keep credentials, sessions, SSH files, Git identity, monitor settings, private
extensions, and local overrides. Do not copy their contents into the repo or
print secret values. Keep these optional local override paths:

- Mac shell: `~/.zshrc.local`
- Shell and tmux colors: `~/.config/shell/colors.local.sh`
- Omarchy shell: `~/.bashrc.local`
- Omarchy desktop: `~/.config/hypr/local.lua`
- Ghostty: `~/.config/ghostty/local.conf`

## 3. Install platform packages

Skip this section for configs-only, skip-packages, and preview requests.

### macOS

1. Check that Apple's command line tools and Git are available. If the tools are
   missing, start `xcode-select --install` and report any user action needed.
2. Install Homebrew if needed with its official installer. Load its environment
   from `/opt/homebrew/bin/brew shellenv` on Apple Silicon or
   `/usr/local/bin/brew shellenv` on Intel.
3. If Ghostty, Helium, or cmux already exists in `/Applications` but is not
   managed by Homebrew, use `brew install --cask --adopt` with `ghostty`,
   `helium-browser`, or `cmux`, as applicable.
4. If `brew list --formula opencode` succeeds, remove that old formula with
   `brew uninstall opencode`. The Brewfile installs OpenCode 2, which supplies
   the same command.
5. Run `brew bundle --file="$REPO_DIR/macos/Brewfile"`.
   On an existing machine, add `--no-upgrade` unless package upgrades were
   requested.
6. In a new interactive shell, check `command -v shopify opencode`. If an npm
   copy takes precedence, verify the Homebrew command first, preserve any local
   package changes, then remove only that npm package. Keep credentials and
   application settings. The Brewfile uses Claude Code's `latest` channel;
   preserve that channel on machines where it is already installed.

Use the Brewfile as the package list. Do not maintain another copy in this guide.

### Omarchy

1. On a new machine, run `omarchy update -y` before adding packages. The offline
   ISO needs the online package databases.
2. Read `omarchy/packages.txt`. Ignore empty lines and comment lines. Pass the
   remaining package names to `omarchy pkg add`. On ARM machines where
   `dotnet-sdk` is unavailable, use `dotnet-sdk-bin` instead; it provides the
   same SDK through the Omarchy package repository.
3. Check that `mise` is available. Trust the repo config and install its tools
   before replacing the user's global config link:

   ```sh
   mise trust "$REPO_DIR/omarchy/mise/config.toml"
   (cd "$HOME" && MISE_GLOBAL_CONFIG_FILE="$REPO_DIR/omarchy/mise/config.toml" mise install)
   export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"
   ```

Do not replace the user's other mise settings just to install the tools.

4. Install Hex with its official Linux installer as the normal user:

   ```sh
   curl -fsSL https://anoma.ly/hex/files/install-linux.sh | sh
   ```

   The runtime dependencies are in `omarchy/packages.txt`. Hex also needs a
   working Vulkan driver for the machine's GPU. Check the
   [Linux installation guide](https://github.com/anomalyco/hex/blob/dev/docs/linux.md)
   if installation fails. Do not install Arch's `hex` package; it is a different
   program.

## 4. Link shared configs

Create absolute symbolic links using the path rules above. Paths in the source
column are relative to `REPO_DIR`, unless they start with `~`.

| Source | Destination |
| --- | --- |
| `shared/agents/AGENTS.md` | `~/.codex/AGENTS.md` |
| `shared/agents/AGENTS.md` | `~/.claude/CLAUDE.md` |
| Each skill directory under `shared/agents/skills/` | Same name under each skills directory listed in Custom skills below |
| `shared/nvim` | `~/.config/nvim` (whole directory) |
| `shared/shell/colors.sh` | `~/.config/shell/colors.sh` |
| `shared/shell/functions.sh` | `~/.config/shell/functions.sh` |
| `shared/tmux/tmux.conf` | `~/.config/tmux/tmux.conf` |
| `shared/tmux/colors.sh` | `~/.config/tmux/colors.sh` |
| `~/.config/tmux/tmux.conf` | `~/.tmux.conf` |
| `shared/git/ignore` | `~/.config/git/ignore` |
| `shared/ghostty/common.conf` | `~/.config/ghostty/common.conf` |
| Files under `shared/opencode/` | Matching paths under `~/.config/opencode/` |
| Files under `shared/NuGet/` | Matching paths under `~/.config/NuGet/` |
| `~/.config/NuGet/NuGet.Config` | `~/.nuget/NuGet/NuGet.Config` |
| Files under `shared/shopify/` | Matching paths under `~/.config/shopify/` |
| Each launcher in `shared/bin/` | Same name under `~/.local/bin/` |

For a file tree, create real destination directories and link its reviewed files
one by one. Include reviewed hidden files. Keep unrelated destination files.
Exclude `.git`, `.gitignore`, `node_modules`, `__pycache__`, `sessions`,
`auth.json`, `credentials.json`, `trust.json`, `.env`, `.env.*`, logs, and backups.
Only use reviewed repo sources; do not install local generated files.

Set only the global Git exclusion path:

```sh
git config --global core.excludesFile "$HOME/.config/git/ignore"
```

Respect `GIT_CONFIG_GLOBAL` when set; otherwise check `~/.gitconfig` and
`~/.config/git/config`. Preserve all other Git settings.

### Global agent instructions

`shared/agents/AGENTS.md` holds the short global rules for all agents. Keep it
small: rules that apply to every task. Put task-specific instructions in a
custom skill instead.

Codex and Claude Code link to this file. OpenCode and Pi keep their own
instruction files, which end with a copy of the same rules. When you change
`shared/agents/AGENTS.md`, make the same change at the end of
`shared/opencode/AGENTS.md` and `shared/pi/AGENTS.md`.

Keep `~/.codex`, `~/.codex/skills`, `~/.claude`, and `~/.claude/skills` as real
directories. Keep credentials, sessions, bundled `.system` skills, plugins, and
other local settings in place.

On an existing machine, compare `~/.codex/AGENTS.md` and `~/.claude/CLAUDE.md`
with the shared file and preserve any machine-specific instructions before
replacing them with the links. Older setups link `~/.codex/AGENTS.md` to
`shared/codex/AGENTS.md`, which no longer exists; replace that link. Later pulls
update the instructions through the links.

### Claude Code memory

Keep Claude Code auto memory off. In `~/.claude/settings.json`, set
`"autoMemoryEnabled": false` at the top level. Create the file with only that
key if it does not exist. Keep all other keys in the file, including `env`
entries and tokens. This file stays local; do not link it to the repo.

Delete each `memory` directory under `~/.claude/projects/*/`. Do not delete the
other files in the project directories; they hold session history.

### Custom skills

Store portable custom skills in `shared/agents/skills/`. Keep one source directory
per skill, with standard Agent Skills `name` and `description` frontmatter in
`SKILL.md`. Keep supporting files, source metadata, and licenses with that file.
Both `pr-checklist` and the locally modified `code-review` use this shared source.

For each skill in `shared/agents/skills/`, create a same-name directory link in
each of these locations, pointing to the absolute repo source directory:

| Skills directory | Harness |
| --- | --- |
| `~/.agents/skills/` | Agent Skills discovery, including current Codex |
| `~/.codex/skills/` | Codex compatibility |
| `~/.claude/skills/` | Claude Code |
| `~/.config/opencode/skills/` | OpenCode |
| `~/.config/pi/skills/` | Pi, including runtimes without `.agents` discovery |

Keep these skills roots as real directories. Do not replace a whole skills root:
package-managed, plugin, and system skills must stay separate from custom skills.
Before replacing an existing custom skill directory, compare it with the repo
copy and preserve local edits. Leave correct links alone. For a new portable
custom skill, create its source directory in `shared/agents/skills/` first, then
link it in all locations above. For another harness that supports Agent Skills,
link each source skill into its documented user skills directory if it does not
discover `~/.agents/skills/`.

Only the `full-send`, `full-stop`, and `sol-loop` tstack skills are included.
They use the same links. Preserve their `SOURCE.md`, MIT `LICENSE`, `agents/`
files, and local changes when copying or updating them. Check that
`gh auth status` succeeds. `sol-loop`, and `full-send` through it, also need
access to GPT Sol (and Claude Opus for OpenAI parents) through T3 Code or another
harness that supports those models; installation does not configure provider
accounts. On an existing machine, remove links to the retired tstack skills
(`council`, `file-pr`, `takeover`, `babysit-pr`, `modernize`, and
`leaving-pr-comments`) from all five skills directories above. Remove only
links that point to this repo's retired skill directories; preserve other files.
Also remove `explain` and `estimate-work` links from all five directories if
they point to this repo's retired `shared/agents/skills/explain` or
`shared/agents/skills/estimate-work` directories.
The `leave-review` skill is now `draft-review`. On an existing machine, remove
`leave-review` links that point to this repo and link `draft-review` instead.

Keep tool-specific skills with their harness. `shared/pi/skills/background-terminals`
and `shared/pi/skills/subagents` require the corresponding Pi extensions and stay
Pi-only. A shared skill must use available tools or state its dependencies; links
do not add missing tools. Optional `agents/openai.yaml` files contain Codex UI
metadata; the shared workflow belongs in `SKILL.md`.

### Pi

Keep `~/.config/pi` as a real directory for local state. If only `~/.pi/agent`
exists, copy its contents, including hidden files, into `~/.config/pi` before
replacing its old path with a link. Preserve credentials and sessions.

Link these files from `shared/pi/` into `~/.config/pi/`:

```text
AGENTS.md  README.md  SETUP.md  .env.example  settings.json  models.json
mcp.json  package.json  package-lock.json  tsconfig.json
```

Also link reviewed files under `shared/pi/extensions/` one by one. Link
`shared/pi/assets` as a directory. Link each immediate entry in
`shared/pi/skills/` and `shared/pi/themes/` to its matching destination. Keep
stock resources and private extensions that have other names.

Set up dependency access for the linked extensions:

- If `shared/pi/node_modules` is absent, link that repo path to
  `~/.config/pi/node_modules`. Keep the link untracked.
- If it already links to that local dependency directory, leave it alone.
- If it is an existing dependency directory, preserve it and link
  `~/.config/pi/node_modules` to it.
  For another layout, inspect and resolve it without losing local data or
  creating a link cycle.

Finally, link `~/.pi/agent` to `~/.config/pi`, unless both paths already refer to
the same directory.

## 5. Link configs for the selected platform

Use the same file-tree and link rules as in section 4.

### macOS

| Source | Destination |
| --- | --- |
| Files under `macos/aerospace/` | Matching paths under `~/.config/aerospace/` |
| Files under `macos/cmux/` | Matching paths under `~/.config/cmux/` |
| `macos/ghostty/config` | `~/.config/ghostty/config` |
| `macos/zsh/.zshrc` | `~/.zshrc` |
| Files under `macos/omarchy-sync/` | Matching paths under `~/.config/omarchy-sync/` |
| `macos/shell/profile.sh` | `~/.config/shell/macos-profile.sh` |

Remove `~/.aerospace.toml` and `~/.config/ghostty/config.ghostty` if present,
including broken links. They conflict with the selected config paths.

Preserve `~/.zprofile`. Append this exact line once if it is absent:

```sh
[[ ! -r "$HOME/.config/shell/macos-profile.sh" ]] || source "$HOME/.config/shell/macos-profile.sh"
```

### Omarchy

| Source | Destination |
| --- | --- |
| Files under `omarchy/bash/` | Matching paths under `~/.config/shell/omarchy/`, including hidden files |
| `omarchy/bash/.bashrc` | `~/.bashrc` |
| `omarchy/starship.toml` | `~/.config/starship.toml` |
| Files under `omarchy/hypr/` | Matching paths under `~/.config/hypr/` |
| Files under `omarchy/omarchy/`, except `plugins/` | Matching paths under `~/.config/omarchy/` |
| `omarchy/ghostty/config` | `~/.config/ghostty/config` |
| `omarchy/mise/config.toml` | `~/.config/mise/config.toml` |

Remove `~/.config/ghostty/config.ghostty` if present.
Keep the machine's `monitors.lua` and `local.lua`. Keep Omarchy's packaged
defaults under `/usr/share/omarchy`; the repo configs load those defaults.

Use Omarchy's split Hyprland configuration: `input.lua`, `bindings.lua`,
`looknfeel.lua`, and `autostart.lua`, with the additional AeroSpace and Mac-key
modules. `hyprland.lua` loads these after the packaged defaults and local
monitors, followed by saved toggles/workspace layouts and finally `local.lua`.

Set the Alt/Super swap in `~/.config/hypr/input.lua` for the target hardware:

- On a Mac running Omarchy, comment out the `kb_options` line that contains
  `altwin:swap_alt_win` and uncomment the line without it.
- On other hardware, uncomment the line that contains `altwin:swap_alt_win`
  and comment out the line without it.
- Keep exactly one of these two lines active. Preserve the Caps Lock / Control
  swap and all other keyboard options.

Set the system status widget in `~/.config/omarchy/shell.json` for the same
hardware. The tracked file is for desktop hardware: the `lucas.system-pulse`
entry in `bar.layout.right` shows CPU, memory, GPU, and temperature.

- On a Mac running Omarchy, remove the `lucas.system-pulse` entry from the bar.
  The plugin always keeps one metric on, so removing the entry is the only way
  to turn it off. Keep the plugin installed and keep all other bar entries.
  Run this command:

  ```sh
  f="$HOME/.config/omarchy/shell.json"
  jq '.bar.layout.right |= map(select(.id != "lucas.system-pulse"))' "$f" > "$f.tmp" &&
    cat "$f.tmp" > "$f" && rm "$f.tmp"
  ```

  The command writes through the link, so the Mac checkout keeps a local
  change to `shell.json`, as it does for `input.lua`. Do not commit it.
- On other hardware, keep the tracked entry.

This step applies to Omarchy only. A macOS install does not use the Hyprland
config. After the change, run `hyprctl reload` and `hyprctl configerrors` in the
running Hyprland session. Fix any reported config errors.

Shell plugins are separate Git repositories managed by `omarchy plugin add`
and `omarchy plugin update`, as described in section 6. Do not create symlinks
inside plugin folders or copy plugin sources from this dotfiles checkout.

## 6. Install config dependencies

Skip this section for configs-only and preview requests. Report missing required
tools if packages were skipped. Do not silently mark an incomplete setup as done.

### browse

Install [Anomaly's browse](https://github.com/anomalyco/browse) on both macOS and
Omarchy. It lets agents use a Chromium browser through its extension.
If `~/.local/bin/browse` is missing, use the official stable binary installer:

```sh
curl -fsSL https://opencode.ai/browse/install | bash -s -- --no-setup
```

Ensure `~/.local/bin` is on `PATH`. The linked OpenCode and Pi configs already
run `browse mcp` from that path. Keep these entries portable; do not replace
them with absolute paths or run the browse config installer against these
linked files.

Configure the other AI CLIs installed by this guide:

```sh
browse install --agent codex claude gemini copilot --no-open --no-wait
```

This adds browse to each client's local config and preserves unrelated servers.
If an existing `browse` entry conflicts, inspect it and preserve local changes.
Start a new agent session to load the added server.
Keep the generated client paths and all browse settings, pairing keys, browser
profiles, sessions, and credentials outside the repo.

In the browser used on this machine, install or enable the
[browse extension](https://chromewebstore.google.com/detail/mfnicocicmmlkpjnaffgihfjhdgjkdjg).
Run the same `browse install` command without `--no-open --no-wait` to complete
pairing. Keep the relay on its default loopback address. A remote shell alone
does not require `--remote`; use the browser on the target machine.

Check `browse --version`, `browse status`, and `browse doctor`. If the browser
is closed or pairing needs a user action, report that separately from the CLI
and agent config installation. Browse checks for updates automatically;
`browse update` updates it manually.

### Executor

Install the [Executor](https://executor.sh/docs/run/cli) v2 CLI on both
platforms. Agents call Executor apps from the shell with `executor`, through
the shared `executor` skill. Do not configure Executor as an MCP server in any
harness.

- macOS: the Brewfile installs `usefulsoftwareco/tap/executor-beta`.
- Omarchy: if `~/.local/bin/executor` is missing, use the official installer.
  It installs the runtime under `~/.executor/v2` and links that path:

  ```sh
  curl -fsSL https://executor.sh/docs/install.sh | sh
  ```

Do not install the npm `executor` package with `latest`; that tag is the
retired v1 CLI. If `executor --version` reports v1, find the old copy with
`type -a executor`, remove only that copy, and check again.

Remove old Executor MCP entries from each AI CLI, and preserve other servers:

```sh
env -u CLAUDE_CONFIG_DIR claude mcp remove executor --scope user
CLAUDE_CONFIG_DIR="$HOME/.claude" claude mcp remove executor --scope user
```

Claude Code keeps user servers in `~/.claude.json`, or in
`~/.claude/.claude.json` when `CLAUDE_CONFIG_DIR` is set, as T3 Code does.
Check both files. A "not found" result for one file is fine. Also check
project entries in those files, `~/.codex/config.toml`,
`~/.gemini/settings.json`, `~/.copilot/mcp-config.json`, and the OpenCode and
Pi MCP configs for an `executor` server. Remove only that entry.

Codex can also get Executor's MCP server from the remote Executor plugin, which
does not appear in `config.toml` or `codex mcp list`. If
`codex plugin list | grep '^executor@'` shows it installed, remove it:

```sh
codex plugin remove executor@openai-curated-remote
```

Also check `claude plugin list`, with and without `CLAUDE_CONFIG_DIR`, for an
Executor plugin. Start a new agent session to drop the removed tools.

Sign in to hosted Executor with `executor login`. It prints a link and code
and waits; from an agent, run it in the background and show both to the user.
The user must open the link, approve the sign-in, and choose its apps and
approval mode. The sign-in stays in the OS credential store or under
`~/.local/state/executor/auth`; keep it out of the repo. Do not run `executor`
without arguments for setup; that starts a local server and opens its dashboard.

Check `executor --version` (v2), `executor whoami`, and
`executor search "email" --limit 1`.

### Pi runtime

Use npm and the checked-in lockfile. Run the following if the local Pi executable
is missing, or if the saved lock marker is absent or differs from the repo lock:

```sh
npm ci --prefix "$HOME/.config/pi" --no-audit --no-fund
cp "$REPO_DIR/shared/pi/package-lock.json" "$HOME/.config/pi/.dotfiles-package-lock"
```

Check `~/.config/pi/node_modules/.bin/pi` and compare the marker with
`shared/pi/package-lock.json`. Copy the marker only after npm succeeds.
Do not install a different global Pi version.

### tmux and Git LFS

Clone `https://github.com/tmux-plugins/tpm.git` to
`~/.config/tmux/plugins/tpm` if it is not already a Git checkout.
Run TPM with a separate tmux server so existing sessions stay active:

```sh
(
  set -e
  label="dotfiles-setup-$$"
  trap 'tmux -L "$label" kill-server 2>/dev/null || true' EXIT
  tmux -L "$label" -f "$HOME/.config/tmux/tmux.conf" new-session -d -s setup
  export TMUX
  TMUX="$(tmux -L "$label" display-message -p '#{socket_path},#{pid},0')"
  "$HOME/.config/tmux/plugins/tpm/bin/install_plugins"
)
git lfs install
```

### Neovim

Restore the commits in `shared/nvim/lazy-lock.json`. Do not use a plugin update
command or let startup replace the input pins. Use the retained Lua restore
helper with a snapshot and a disposable working lock:

```sh
(
  set -e
  staging=$(mktemp -d "${TMPDIR:-/tmp}/dotfiles-nvim-lock.XXXXXX")
  trap 'rm -rf "$staging"' EXIT
  cp "$REPO_DIR/shared/nvim/lazy-lock.json" "$staging/input.json"
  cp "$staging/input.json" "$staging/working.json"
  DOTFILES_NVIM_LOCK_SNAPSHOT="$staging/input.json" \
    DOTFILES_NVIM_LOCKFILE="$staging/working.json" \
    DOTFILES_NVIM_RESTORE_SCRIPT="$REPO_DIR/scripts/restore-nvim.lua" \
    nvim --headless '+lua local ok, err = pcall(dofile, vim.env.DOTFILES_NVIM_RESTORE_SCRIPT); if not ok then vim.api.nvim_err_writeln(err); vim.cmd("cquit 1") end' +qa
)
```

The helper fetches missing pinned commits from shallow caches and checks the
installed commits. If it fails, report the failure and keep the tracked lockfile.

### Omarchy shell plugins

Install both plugins through Omarchy on Linux only. My Workspaces lives in a
private repository, so check GitHub SSH access before installing it. Report
missing access without removing an existing working plugin.

If either plugin is an old copied or symlinked directory rather than a Git
checkout, compare it with its source and preserve local changes first. Back
it up outside `~/.config/omarchy/plugins/`, then install it using the commands
below. Leave existing Git-managed installs alone.

```sh
if [[ ! -f "$HOME/.config/omarchy/plugins/troyowens.workspaces/manifest.json" ]]; then
  omarchy plugin add git@github.com:TroyOwens0493/omarchy-workspaces.git --yes
fi
if [[ ! -f "$HOME/.config/omarchy/plugins/lucas.system-pulse/manifest.json" ]]; then
  omarchy plugin add https://github.com/lucaslus/omarchy-statusline.git --yes
fi
```

Then run:

```sh
omarchy plugin validate "$HOME/.config/omarchy/plugins/troyowens.workspaces"
omarchy plugin validate "$HOME/.config/omarchy/plugins/lucas.system-pulse"
```

Do not pass `--enable`. The tracked `shell.json` already places and enables the
widgets. That option would change the tracked settings through their link.

For later updates, use:

```sh
omarchy plugin update troyowens.workspaces --yes
omarchy plugin update lucas.system-pulse --yes
```

Make workspace-widget changes in a separate checkout of
`TroyOwens0493/omarchy-workspaces`, validate, commit, and push them there, then
run its plugin update command. Keep installed checkouts clean for updates.

## 7. Check the result and report

- Check that the selected links resolve to this checkout and that no required
  link is broken. Check that both Omarchy plugins are Git-managed checkouts of
  the expected repositories, enabled, and pass validation. Do not install the
  other platform's settings.
- Check that local state and override files are still available. Do not print
  credential contents.
- For dependency setup, check `pi --version`, `tmux -V`, `nvim --version`,
  `git lfs version`, `fzf --version`, `browse --version`, and
  `executor --version`. Check that no harness has an `executor` MCP entry or Executor
  plugin, including `codex plugin list`, and that `executor whoami` reports the
  hosted sign-in. Check browse's
  agent entries and report its browser connection state. Check that Neovim
  restoration and plugin validation passed.
  Use `~/.local/bin/pi` if the current shell does not yet include that path.
- In a new interactive shell, check `command -v nwt`. The shared function must
  be available in Bash on Omarchy and Zsh on macOS.
- Check `git status --short` again. Setup must not change tracked source files
  or overwrite the user's existing edits.
- Report what was installed, failures, and remaining user steps.
  Do not restart the desktop, terminal, or active sessions without a request.

For Hex, check `/Applications/Hex.app` on macOS or `~/.local/bin/hex` on
Omarchy after package installation. Ask the user to open Hex and complete speech
model setup. On macOS, grant Microphone and Accessibility access. On Omarchy,
follow the [Hex shortcut instructions](https://github.com/anomalyco/hex/blob/dev/docs/linux.md#shortcuts)
to set a local Hyprland shortcut.

On macOS, tell the user to open a new terminal and grant AeroSpace Accessibility
permission if needed. Git identity, SSH access, and app sign-ins require local
setup. For remote sessions, configure the `omarchy` SSH host in `~/.ssh/config`
and authorize its key on the Linux machine.

The Mac shell's `omarchy` command opens the remote `nomp` tmux session over SSH.
It does not forward ports or sync projects.

Review `macos/omarchy-sync/settings.json` for the project paths to sync. Run
`omarchy-sync` to copy committed project changes from Omarchy to the Mac. This
includes T3 Code worktrees under `~/.t3/worktrees`, using the same paths on the
Mac. New Nomp worktrees use Firebase staging. Uncommitted changes are not copied;
dirty local checkouts, conflicting local commits, and remote detached HEADs are
skipped. Add `--dry-run` to inspect without changing checkouts. Both machines need
Git and Python 3; Omarchy also needs tmux. Each configured root must exist on
Omarchy.

On Omarchy, tell the user to open a new terminal and restart apps as needed.
When the user is ready to reload the desktop, use `hyprctl reload`, then
`hyprctl configerrors`. Keep monitor settings local.
