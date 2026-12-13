// Registers Granite 4.2 8B served by llama.cpp on the local GPU as `local/granite-4.2-8b`.
// It does nothing on machines without the model file (see SETUP.md to enable it).
// When the model is selected (or restored at startup), it starts `granite-server` and waits
// until the server is healthy. When no pi session uses it any more (model switched away or
// pi quit), it stops the server again to free the VRAM. A server started by hand is left alone.
// While Granite is active, the prompt is trimmed to the core coding tools so it fits in 16k.
// Compaction summaries for Granite are generated with thinking off (see session_before_compact).

import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import {
  compact,
  isBashToolResult,
  isToolCallEventType,
  type ExtensionAPI,
  type ExtensionContext,
} from "@earendil-works/pi-coding-agent";

const PROVIDER = "local";
const MODEL_ID = "granite-4.2-8b";
const PORT = 8080;
const SERVER_URL = `http://127.0.0.1:${PORT}`;
const CONTEXT_WINDOW = 16_384; // must match CTX in granite-server
const MAX_OUTPUT = 8192;

const STATE_DIR = join(homedir(), ".cache", "granite");
const USERS_DIR = join(STATE_DIR, "users");
const SERVER_PID_FILE = join(STATE_DIR, "server.pid");
const START_LOCK = join(STATE_DIR, "start.lock");
const TRIP_FILE = join(STATE_DIR, "tripped");
const MODEL_DIR = join(homedir(), "models", "granite-4.2-8b");
const MODEL_FILE = join(MODEL_DIR, "granite-4.2-8b-IQ4_XS.gguf"); // must match MODEL in granite-server
const SERVER_LOG = join(MODEL_DIR, "server.log");

const STARTUP_TIMEOUT_MS = 180_000;
const TRIP_COOLDOWN_MS = 10 * 60_000;
const STATUS_KEY = "granite";
/** Tools declared to Granite; everything else is hidden while it is the active model. */
const LOCAL_TOOLS = new Set(["read", "bash", "edit", "write", "rg", "fd"]);
/** Default bash timeouts (seconds) while Granite is active, for calls that set none. */
const BASH_TIMEOUT_S = 180;
const SERVER_TIMEOUT_S = 20;
/** Commands that usually never exit on their own: dev servers, watchers, previews. */
const LONG_RUNNING =
  /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve|preview|watch)\b|\bvite\b(?!\s+build)|\bnext\s+(?:dev|start)\b|\b(?:nodemon|http-server)\b|\b(?:npx|bunx|pnpx)\s+serve\b|\bpython3?\s+-m\s+http\.server\b|\btail\s+-f\b|(?:^|\s)--watch\b|(?:^|\s)-w(?:\s|$)/;
/**
 * Each compaction merges the previous summary, so without a limit the summary grows every time
 * and eats the 16k window. pi appends the file lists itself, so leave them out of the text.
 */
const SUMMARY_LIMIT =
  "Keep the whole summary under 350 words. Describe finished work in one line per item, keep exact paths and open problems, and drop detail that the next steps don't need. Don't list read or modified files; they are added separately.";
/**
 * `pkill -f vite` also matches the bash tool's own shell, whose command line contains "vite", so
 * the command kills itself. Rewrite the pattern to the `[v]ite` form, which can't match itself,
 * and add -A (ignore ancestors) where pkill supports it, since the same word elsewhere in the
 * command (`... | grep vite`) still matches the shell.
 */
const PKILL_IGNORES_ANCESTORS = (() => {
  try {
    return /ignore-ancestors/.test(
      execFileSync("pkill", ["--help"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }),
    );
  } catch {
    return false;
  }
})();
const SELF_MATCHING_KILL =
  /\b(pkill|pgrep)((?:\s+-\w+)*?\s+-[a-zA-Z]*f[a-zA-Z]*(?:\s+-\w+)*)\s+(?:"([^"[]+)"|'([^'[]+)'|([^\s"'[;&|]+))/g;
/** Output that shows a dev server came up. */
const SERVER_READY = /\bready in\b|Local:\s+https?:|listening on|Server running|started server on/i;
/** Summary text (without file lists) above this length is condensed in a second pass. */
const SUMMARY_MAX_CHARS = 3000;
const CONDENSE_PROMPT =
  "Rewrite the summary below to under 300 words, keeping its markdown sections. Keep the goal, the user's constraints, exact paths that still matter, the current state, open problems and next steps. Collapse finished work into a few short lines. Output only the rewritten summary.";
/** Most automatic continuations per user prompt after an empty or misplaced reply. */
const MAX_NUDGES = 3;
/** Extra rules for Granite; it otherwise runs servers in the foreground. */
const LOCAL_GUIDELINES = [
  "Dev servers and watchers never exit and block the bash tool. Don't start them; verify changes with build, typecheck, lint and test commands. To check that a server starts, use `timeout 15 <command>`.",
];

/** Undoes JSON escaping in text that has more literal "\n" sequences than real newlines. */
function unescapeIfDoubleEscaped(text: string): string {
  if (typeof text !== "string") return text;
  const literal = text.match(/\\n/g)?.length ?? 0;
  const real = text.match(/\n/g)?.length ?? 0;
  if (literal < 3 || literal <= real) return text;
  // Minified JSON legitimately has more escaped than real newlines.
  try {
    JSON.parse(text);
    return text;
  } catch {}
  return unescapeJson(text);
}

/** Undoes JSON string escaping of newlines, tabs, quotes and backslashes. */
function unescapeJson(text: string): string {
  if (typeof text !== "string") return text;
  return text.replace(/\\([nt"\\])/g, (_m, c: string) =>
    c === "n" ? "\n" : c === "t" ? "\t" : c,
  );
}

type Model = { provider: string; id: string } | undefined;
const isGranite = (model: Model) =>
  model?.provider === PROVIDER && model.id === MODEL_ID;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** "ready" (200), "loading" (503 while the model loads) or "down". */
async function serverState(): Promise<"ready" | "loading" | "down"> {
  try {
    const res = await fetch(`${SERVER_URL}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? "ready" : res.status === 503 ? "loading" : "down";
  } catch {
    return "down";
  }
}

/** PID of a llama-server this extension started, if it is still running. */
function ownedServerPid(): number | undefined {
  try {
    const pid = Number(readFileSync(SERVER_PID_FILE, "utf8").trim());
    const comm = readFileSync(`/proc/${pid}/comm`, "utf8").trim();
    return comm === "llama-server" ? pid : undefined;
  } catch {
    return undefined;
  }
}

/** Live pi sessions that use the model; stale entries from crashed pi processes are removed. */
function liveUsers(): number {
  let count = 0;
  for (const name of safeReaddir(USERS_DIR)) {
    const pid = Number(name.split("-")[0]);
    if (Number.isInteger(pid) && isAlive(pid)) count++;
    else rmSync(join(USERS_DIR, name), { force: true });
  }
  return count;
}

function safeReaddir(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

function recentTrip(): string | undefined {
  try {
    if (Date.now() - statSync(TRIP_FILE).mtimeMs > TRIP_COOLDOWN_MS)
      return undefined;
    return readFileSync(TRIP_FILE, "utf8").trim();
  } catch {
    return undefined;
  }
}

/** Takes the cross-process start lock; a lock whose owner died or that is older than the startup timeout is stale. */
function tryLock(): boolean {
  const take = () => {
    mkdirSync(START_LOCK);
    writeFileSync(join(START_LOCK, "pid"), String(process.pid));
    return true;
  };
  try {
    return take();
  } catch {
    try {
      // Stale if its owner died mid-start (e.g. pi was killed) or it is older than the timeout.
      let owner = NaN;
      try {
        owner = Number(readFileSync(join(START_LOCK, "pid"), "utf8"));
      } catch {}
      const ownerGone = Number.isInteger(owner) && owner > 0 && !isAlive(owner);
      if (ownerGone || Date.now() - statSync(START_LOCK).mtimeMs > STARTUP_TIMEOUT_MS) {
        rmSync(START_LOCK, { recursive: true, force: true });
        return take();
      }
    } catch {}
    return false;
  }
}

async function waitUntilReady(isDead: () => boolean): Promise<void> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if ((await serverState()) === "ready") return;
    if (isDead())
      throw new Error(
        `granite-server exited during startup; see ${SERVER_LOG}`,
      );
    await sleep(500);
  }
  throw new Error(`granite-server did not become ready; see ${SERVER_LOG}`);
}

async function startServer(): Promise<void> {
  while (!tryLock()) {
    // Another pi process is starting it; wait for that to finish.
    if ((await serverState()) === "ready") return;
    await sleep(500);
  }
  try {
    if ((await serverState()) !== "down") {
      await waitUntilReady(() => false);
      return;
    }
    const log = openSync(SERVER_LOG, "w");
    const child = spawn("granite-server", [], {
      detached: true, // own process group: survives pi, and pi's Ctrl+C doesn't reach it
      stdio: ["ignore", log, log],
    });
    let exited = false;
    child.once("exit", () => (exited = true));
    child.once("error", () => (exited = true));
    child.unref();
    if (child.pid) writeFileSync(SERVER_PID_FILE, String(child.pid));
    await waitUntilReady(() => exited);
  } finally {
    rmSync(START_LOCK, { recursive: true, force: true });
  }
}

export default function localGranite(pi: ExtensionAPI) {
  if (!existsSync(MODEL_FILE)) return;

  pi.registerProvider(PROVIDER, {
    name: "Local GPU (llama.cpp)",
    baseUrl: `${SERVER_URL}/v1`,
    apiKey: "local",
    api: "openai-completions",
    models: [
      {
        id: MODEL_ID,
        name: "Granite 4.2 8B (local GPU)",
        reasoning: true,
        // Granite's chat template switches thinking on or off.
        thinkingLevelMap: {
          off: "off",
          minimal: null,
          low: null,
          medium: "medium",
          high: null,
          xhigh: null,
        },
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: CONTEXT_WINDOW,
        maxTokens: MAX_OUTPUT,
        // Same request settings Pi's built-in llama.cpp provider uses.
        compat: {
          supportsStore: false,
          supportsReasoningEffort: false,
          supportsUsageInStreaming: true,
          supportsStrictMode: false,
          maxTokensField: "max_tokens",
          thinkingFormat: "qwen-chat-template",
        },
      },
    ],
  });

  // One claim file per extension instance, so child sessions in the same process are counted separately.
  const claimFile = join(USERS_DIR, `${process.pid}-${randomUUID()}`);
  let claimed = false;
  let starting: Promise<void> | undefined;

  // Pi's full prompt (all tools plus the skills list) is ~12k tokens, which doesn't fit beside a
  // conversation in 16k. With Granite active, only the core coding tools are declared and the
  // skills list is left out; the previous tool set is restored when another model is selected.
  let savedTools: string[] | undefined;
  const isTrimmed = (tools: string[]) =>
    tools.length > 0 && tools.every((t) => LOCAL_TOOLS.has(t));
  const fullTools = () => {
    const tools =
      savedTools ??
      pi
        .getAllTools()
        .filter((t) => t.exposure === "direct" || t.exposure === "model-only")
        .map((t) => t.name);
    savedTools = undefined;
    return tools;
  };

  const setStatus = (ctx: ExtensionContext, text: string | undefined) => {
    if (ctx.hasUI) ctx.ui.setStatus(STATUS_KEY, text);
  };

  function claim() {
    mkdirSync(USERS_DIR, { recursive: true });
    writeFileSync(claimFile, "");
    claimed = true;
  }

  /** Drops this session's claim and stops the server when nobody else uses it. */
  function release(ctx?: ExtensionContext) {
    if (!claimed) return;
    claimed = false;
    rmSync(claimFile, { force: true });
    if (ctx) setStatus(ctx, undefined);
    if (liveUsers() > 0) return;
    const pid = ownedServerPid();
    if (pid) {
      try {
        process.kill(pid, "SIGTERM");
      } catch {}
    }
    rmSync(SERVER_PID_FILE, { force: true });
  }

  async function ensureServer(ctx: ExtensionContext): Promise<void> {
    const trip = recentTrip();
    if (trip) {
      throw new Error(
        `The GPU watchdog stopped Granite recently (${trip}). ` +
          `Wait 10 minutes or delete ${TRIP_FILE} to allow a restart.`,
      );
    }
    claim();
    if ((await serverState()) === "ready") {
      setStatus(ctx, "granite: ready");
      return;
    }
    starting ??= (async () => {
      setStatus(ctx, "granite: starting…");
      try {
        await startServer();
        setStatus(ctx, "granite: ready");
      } catch (error) {
        setStatus(ctx, "granite: failed");
        throw error;
      } finally {
        starting = undefined;
      }
    })();
    return starting;
  }

  const startInBackground = (ctx: ExtensionContext) => {
    ensureServer(ctx).catch((error: Error) => {
      if (ctx.hasUI) ctx.ui.notify(`Granite: ${error.message}`, "error");
    });
  };

  pi.on("session_start", async (_event, ctx) => {
    if (isGranite(ctx.model)) startInBackground(ctx);
  });

  pi.on("model_select", async (event, ctx) => {
    if (isGranite(event.model)) startInBackground(ctx);
    else if (isGranite(event.previousModel)) {
      release(ctx);
      if (isTrimmed(pi.getActiveTools())) pi.setActiveTools(fullTools());
    }
  });

  // Make sure the server is up before each run (it may have been stopped meanwhile),
  // and shrink the prompt so it fits Granite's 16k context.
  pi.on("before_agent_start", async (event, ctx) => {
    const options = event.systemPromptOptions;
    if (!isGranite(ctx.model)) {
      // Switched away in a way model_select didn't see (e.g. a resumed session).
      if (isTrimmed(options.selectedTools)) options.selectedTools = fullTools();
      return;
    }
    savedTools ??= isTrimmed(options.selectedTools)
      ? undefined
      : [...options.selectedTools];
    options.selectedTools = options.selectedTools.filter((t) =>
      LOCAL_TOOLS.has(t),
    );
    options.skills = [];
    options.promptGuidelines = [...options.promptGuidelines, ...LOCAL_GUIDELINES];
    try {
      await ensureServer(ctx);
    } catch (error) {
      if (ctx.hasUI)
        ctx.ui.notify(`Granite: ${(error as Error).message}`, "error");
    }
  });

  // Pi's bash tool has no default timeout, and Granite starts dev servers in the foreground,
  // which blocks the run forever. Give every call without a timeout one; commands that look
  // like servers or watchers get a short one. The tool kills the whole process tree on timeout.
  //
  // Granite also often switches to JSON-escaped text partway through a long write, so the file
  // gets a few real lines followed by one line full of literal \n and \" sequences. Real code
  // never has more literal \n than real newlines, so treat that as double escaping and undo it.
  pi.on("tool_call", async (event, ctx) => {
    if (!isGranite(ctx.model)) return;
    if (isToolCallEventType("bash", event)) {
      event.input.command = event.input.command.replace(
        SELF_MATCHING_KILL,
        (_m, cmd: string, opts: string, dq?: string, sq?: string, bare?: string) => {
          const pattern = (dq ?? sq ?? bare)!;
          const ignoreAncestors = PKILL_IGNORES_ANCESTORS ? " -A" : "";
          return `${cmd}${ignoreAncestors}${opts} '[${pattern[0]}]${pattern.slice(1)}'`;
        },
      );
      if (event.input.timeout !== undefined) return;
      event.input.timeout = LONG_RUNNING.test(event.input.command)
        ? SERVER_TIMEOUT_S
        : BASH_TIMEOUT_S;
    } else if (isToolCallEventType("write", event)) {
      if (!event.input.path.endsWith(".json"))
        event.input.content = unescapeIfDoubleEscaped(event.input.content);
    } else if (isToolCallEventType("edit", event)) {
      // Granite also escapes quotes in oldText (`\"` for `"`), so the edit can't find it. When
      // the unescaped text is in the file and the escaped text isn't, use the unescaped form.
      let file: string | undefined;
      try {
        file = readFileSync(resolve(ctx.cwd, event.input.path), "utf8");
      } catch {}
      for (const edit of event.input.edits ?? []) {
        if (file !== undefined && !file.includes(edit.oldText)) {
          const oldText = unescapeJson(edit.oldText);
          if (oldText !== edit.oldText && file.includes(oldText)) {
            edit.oldText = oldText;
            edit.newText = unescapeJson(edit.newText);
            continue;
          }
        }
        edit.newText = unescapeIfDoubleEscaped(edit.newText);
      }
    }
  });

  // Granite reads "Command timed out" on a dev server as a failure and starts it again in a loop.
  // When a server-like command timed out after printing that it is ready, say so plainly.
  pi.on("tool_result", async (event, ctx) => {
    if (!isGranite(ctx.model) || !isBashToolResult(event) || !event.isError) return;
    const command = (event.input as { command?: unknown }).command;
    if (typeof command !== "string") return;
    const text = event.content
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("");
    // `pkill -f vite` also matches the tool's own shell, whose command line contains "vite".
    if (/\bpkill\s+(?:-\S+\s+)*-f\b/.test(command) && /exited with code 14[34]/.test(text))
      return {
        content: [
          {
            type: "text" as const,
            text:
              `${text}\n\nThe pkill -f pattern also matched this command's own shell, so the ` +
              "command killed itself. Use a pattern that can't match itself, such as " +
              "`pkill -f '[v]ite'`, or kill by PID.",
          },
        ],
      };
    if (!LONG_RUNNING.test(command)) return;
    if (!/Command timed out/.test(text) || !SERVER_READY.test(text)) return;
    return {
      isError: false,
      content: [
        {
          type: "text" as const,
          text:
            `${text}\n\nThe server started successfully and was stopped by the harness because ` +
            "servers never exit. Don't start it again. To verify the app, run its build " +
            "(for example `npm run build`) and its typecheck or lint commands instead.",
        },
      ],
    };
  });

  // Two request fixes for the 16k window:
  // - Pi caps max_tokens at contextWindow - estimated input - 4096, a margin meant for remote
  //   tokenizers that count higher than Pi does. Here that takes a quarter of the context: at 12k
  //   input the model gets 1 output token. llama-server counts the real tokens and, with context
  //   shift off, stops cleanly with finish_reason "length" when the window is full, so ask for the
  //   model's full output limit and let the server enforce the window.
  // - Pi replays every earlier step's thinking as reasoning_content, so old reasoning (often more
  //   than the tool calls themselves, and up to 4k tokens for one step) fills the window until
  //   compaction. Drop it, as most reasoning models' own chat templates do.
  pi.on("before_provider_request", (event, ctx) => {
    if (!isGranite(ctx.model)) return;
    const payload = event.payload as
      | { max_tokens?: unknown; messages?: unknown }
      | undefined;
    if (!payload || typeof payload !== "object") return;
    const next: Record<string, unknown> = { ...payload };
    if (typeof payload.max_tokens === "number" && payload.max_tokens < MAX_OUTPUT)
      next.max_tokens = MAX_OUTPUT;
    if (Array.isArray(payload.messages))
      next.messages = (payload.messages as Record<string, unknown>[]).map(
        (message) => {
          if (message?.role !== "assistant" || !("reasoning_content" in message))
            return message;
          const { reasoning_content: _dropped, ...rest } = message;
          return rest;
        },
      );
    return next;
  });

  // Granite sometimes writes its tool call inside its reasoning, where llama.cpp doesn't parse
  // it, or ends a step with only reasoning. Pi then sees a reply with no tool call and no text and
  // ends the run with the task unfinished. Tell it what happened and continue, a few times at most.
  let nudges = 0;
  // The last reply as the model sent it. Pi drops a truncated reply from the context before
  // settling, so the context alone doesn't show why the run stopped.
  let lastReply: AssistantMessage | undefined;
  pi.on("message_end", async (event) => {
    if (event.message.role === "user") nudges = 0;
    if (event.message.role === "assistant") lastReply = event.message;
  });
  pi.on("agent_before_settle", async (event, ctx) => {
    if (!isGranite(ctx.model) || event.outcome !== "completed") return;
    if (nudges >= MAX_NUDGES || !lastReply) return;
    const { stopReason, content: parts } = lastReply;
    if (stopReason !== "stop" && stopReason !== "length") return;
    if (parts.some((part) => part.type === "toolCall")) return;
    const text = parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("")
      .trim();
    const thinking = parts
      .map((part) => (part.type === "thinking" ? part.thinking : ""))
      .join("");
    const callInThinking = /<\/?(?:tool_call|function|parameter)\b/.test(thinking);
    let note: string;
    if (stopReason === "length")
      note =
        "Your last reply ran out of tokens before it did anything, so it was discarded. Keep your reasoning short and make the next tool call right away. For a large file, write it in smaller parts.";
    else if (callInThinking)
      note =
        "Your last tool call was written inside your reasoning, so it was not run. Make that tool call now as a real tool call.";
    else if (!text)
      note =
        "Your last reply had no answer and no tool call. Continue the task with the next tool call, or give your final answer if the task is complete.";
    else return;
    nudges++;
    return {
      entries: [
        ...event.entries,
        { type: "custom_message", customType: "granite-continue", content: note, display: false },
      ],
      continue: true,
    };
  });

  // Pi writes compaction summaries at the session's thinking level. Granite then thinks for
  // 5-7k tokens before the summary, which hits the output cap in a 16k window, so Pi discards
  // the summary and tries again later with the same result. Use Pi's own summarizer with
  // thinking off instead. On failure, cancel: the default path would fail the same way.
  pi.on("session_before_compact", async (event, ctx) => {
    if (!isGranite(ctx.model)) return;
    const model = ctx.model!;
    try {
      const auth = await ctx.modelRegistry.getApiKeyAndHeaders(model);
      if (!auth.ok) throw new Error(auth.error);
      // A null header value means "delete this header"; drop those like Pi does.
      const headers = auth.headers
        ? Object.fromEntries(
            Object.entries(auth.headers).filter(
              (entry): entry is [string, string] => entry[1] !== null,
            ),
          )
        : undefined;
      const compaction = await compact(
        event.preparation,
        auth.baseUrl ? { ...model, baseUrl: auth.baseUrl } : model,
        auth.apiKey,
        headers,
        [event.customInstructions, SUMMARY_LIMIT].filter(Boolean).join("\n\n"),
        event.signal,
        "off",
        undefined,
        auth.env,
      );
      // Granite ignores the length limit, so condense an oversized summary in a second pass.
      // pi appends the file lists after the text; keep them out of the rewrite.
      const listsAt = compaction.summary.search(/\n\n<(?:read|modified)-files>/);
      const body = listsAt < 0 ? compaction.summary : compaction.summary.slice(0, listsAt);
      const lists = listsAt < 0 ? "" : compaction.summary.slice(listsAt);
      if (body.length > SUMMARY_MAX_CHARS) {
        const condensed = await ctx.modelRegistry
          .complete(
            auth.baseUrl ? { ...model, baseUrl: auth.baseUrl } : model,
            {
              messages: [
                {
                  role: "user",
                  content: [{ type: "text", text: `${CONDENSE_PROMPT}\n\n<summary>\n${body}\n</summary>` }],
                  timestamp: Date.now(),
                },
              ],
            },
            { apiKey: auth.apiKey, headers, maxTokens: 1500, signal: event.signal },
          )
          .catch(() => undefined);
        const text = condensed?.content
          .map((part) => (part.type === "text" ? part.text : ""))
          .join("")
          .trim();
        if (condensed?.stopReason === "stop" && text && text.length < body.length)
          compaction.summary = text + lists;
      }
      return { compaction };
    } catch (error) {
      if (event.signal.aborted) return { cancel: true };
      if (ctx.hasUI)
        ctx.ui.notify(
          `Granite: compaction failed: ${(error as Error).message}`,
          "error",
        );
      return { cancel: true };
    }
  });

  pi.on("session_shutdown", async (_event, ctx) => release(ctx));
  process.once("exit", () => release());
}
