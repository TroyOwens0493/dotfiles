// Registers Granite 4.2 8B served by llama.cpp on the local GPU as `local/granite-4.2-8b`.
// It does nothing on machines without the model file (see SETUP.md to enable it).
// When the model is selected (or restored at startup), it starts `granite-server` and waits
// until the server is healthy. When no pi session uses it any more (model switched away or
// pi quit), it stops the server again to free the VRAM. A server started by hand is left alone.
// While Granite is active, the prompt is trimmed to the core coding tools so it fits in 16k.

import { spawn } from "node:child_process";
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
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type {
  ExtensionAPI,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";

const PROVIDER = "local";
const MODEL_ID = "granite-4.2-8b";
const PORT = 8080;
const SERVER_URL = `http://127.0.0.1:${PORT}`;
const CONTEXT_WINDOW = 16_384; // must match CTX in granite-server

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

/** Takes the cross-process start lock; a lock older than the startup timeout is stale. */
function tryLock(): boolean {
  try {
    mkdirSync(START_LOCK);
    return true;
  } catch {
    try {
      if (Date.now() - statSync(START_LOCK).mtimeMs > STARTUP_TIMEOUT_MS) {
        rmSync(START_LOCK, { recursive: true, force: true });
        mkdirSync(START_LOCK);
        return true;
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
        maxTokens: 8192,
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
    try {
      await ensureServer(ctx);
    } catch (error) {
      if (ctx.hasUI)
        ctx.ui.notify(`Granite: ${(error as Error).message}`, "error");
    }
  });

  pi.on("session_shutdown", async (_event, ctx) => release(ctx));
  process.once("exit", () => release());
}
