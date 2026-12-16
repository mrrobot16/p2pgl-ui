import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/**
 * Starts a real gl-node for the end-to-end tests: loopback only, a fresh
 * temporary data folder, a generated operator key, P2P off, and CORS open
 * to the app's origin; with Plaid's sandbox credentials, the node can hold
 * bank connections for the companies that turn Plaid on. This repo never
 * builds gl-node: it runs the binary
 * at GL_NODE_BINARY, by default openledger-v2's release build beside this
 * repo (`cargo build --release` there).
 */

export type RunningGlNode = {
  url: string;
  operatorKey: string;
  dataDirectory: string;
  /**
   * Stops the node, runs `whileStopped` (hand-written entries go into a
   * ledger's `.bean` here), and starts it again on the same folder and
   * port; it adopts and signs those entries at boot.
   */
  restart: (whileStopped: () => Promise<void>) => Promise<void>;
  /** Stops the node and deletes its folder. */
  stop: () => Promise<void>;
};

const DEFAULT_BINARY = resolve(process.cwd(), "../openledger-v2/target/release/gl-node");
const STARTUP_TIMEOUT_MILLISECONDS = 30_000;

export function glNodeBinaryPath(): string {
  return process.env.GL_NODE_BINARY ?? DEFAULT_BINARY;
}

async function freeLoopbackPort(): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const server = createServer();
    server.unref();
    server.on("error", rejectPort);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close();
        rejectPort(new Error("No port was assigned."));
        return;
      }
      const { port } = address;
      server.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(url: string, child: ChildProcess, output: () => string): Promise<void> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MILLISECONDS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`gl-node exited with code ${child.exitCode} before it was ready.\n${output()}`);
    }
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
  }
  throw new Error(`gl-node was not ready within ${STARTUP_TIMEOUT_MILLISECONDS} ms.\n${output()}`);
}

/** Plaid's sandbox credentials, for a node whose companies may turn Plaid on (`tests/e2e/bank-companies.ts`). */
export type PlaidSandboxCredentials = { clientId: string; secret: string };

/** The node's own variables for Plaid: never inherited from the caller's shell, set only from `options.plaid`. */
const PLAID_VARIABLES = ["GL_NODE_PLAID_CLIENT_ID", "GL_NODE_PLAID_SECRET", "GL_NODE_SECRETS_KEY"] as const;

export async function startGlNode(options: { allowedOrigins: string[]; plaid?: PlaidSandboxCredentials | null }): Promise<RunningGlNode> {
  const binary = glNodeBinaryPath();
  if (!existsSync(binary)) {
    throw new Error(`No gl-node binary at ${binary}. Build it in openledger-v2 (cargo build --release) or set GL_NODE_BINARY.`);
  }

  const dataDirectory = await mkdtemp(join(tmpdir(), "openledger-ui-e2e-"));
  const port = await freeLoopbackPort();
  const operatorKey = randomBytes(32).toString("hex");
  // The key the node encrypts its companies' bank tokens under: a new one each run, as the folder is.
  const secretsKey = randomBytes(32).toString("hex");
  const configuration = {
    ledgerPath: "./default.bean",
    ledgersDir: "./ledgers",
    bindAddress: "127.0.0.1",
    port,
    graphiql: false,
    cors: { allowedOrigins: options.allowedOrigins },
    auth: { enabled: true, apiKey: operatorKey },
    p2p: { enabled: false },
    // Every test's browser reaches this node from 127.0.0.1. With gl-node's
    // 64 connections per address, idle keep-alive connections (held up to
    // 30 s) filled the cap in a full run, and a new request waited about 6 s
    // before gl-node took it (2026-12-02). One address here is many people.
    // The same of the requests a key may make in a minute: every test makes
    // and removes its company with the one operator key, two requests each
    // on the node endpoint, and by 290 tests a full run went past gl-node's
    // 120 a minute in some minutes and failed whichever tests fell in them
    // (2026-12-16). 6,000 is the most gl-node takes.
    http: { maxConnectionsPerIp: 1024, rateLimit: { perKey: 6000 } }
  };
  const configurationPath = join(dataDirectory, "gl-node.config.json");
  await writeFile(configurationPath, JSON.stringify(configuration, null, 2));

  const url = `http://127.0.0.1:${port}`;
  let child: ChildProcess | null = null;
  let collectedOutput = "";

  async function launch(): Promise<void> {
    // The key comes from the config file only: an operator key in the
    // caller's environment would override it.
    const environment: NodeJS.ProcessEnv = { ...process.env, GL_NODE_CONFIG: configurationPath };
    delete environment.GL_NODE_API_KEY;
    for (const variable of PLAID_VARIABLES) delete environment[variable];
    delete environment.E2E_PLAID_CLIENT_ID;
    delete environment.E2E_PLAID_SECRET;
    if (options.plaid) {
      environment.GL_NODE_PLAID_CLIENT_ID = options.plaid.clientId;
      environment.GL_NODE_PLAID_SECRET = options.plaid.secret;
      environment.GL_NODE_SECRETS_KEY = secretsKey;
    }
    collectedOutput = "";
    const started = spawn(binary, [], { cwd: dataDirectory, env: environment, stdio: ["ignore", "pipe", "pipe"] });
    started.stdout?.on("data", (chunk: Buffer) => {
      collectedOutput += chunk.toString();
    });
    started.stderr?.on("data", (chunk: Buffer) => {
      collectedOutput += chunk.toString();
    });
    child = started;
    await waitForHealth(url, started, () => collectedOutput);
  }

  async function stopProcess(): Promise<void> {
    const running = child;
    if (running === null || running.exitCode !== null) return;
    const exited = new Promise<void>((resolveExit) => running.once("exit", () => resolveExit()));
    running.kill("SIGTERM");
    const forced = setTimeout(() => running.kill("SIGKILL"), 10_000);
    await exited;
    clearTimeout(forced);
  }

  async function stop(): Promise<void> {
    await stopProcess();
    await rm(dataDirectory, { recursive: true, force: true });
  }

  async function restart(whileStopped: () => Promise<void>): Promise<void> {
    await stopProcess();
    await whileStopped();
    try {
      await launch();
    } catch (error) {
      await stop();
      throw error;
    }
  }

  try {
    await launch();
  } catch (error) {
    await stop();
    throw error;
  }

  return { url, operatorKey, dataDirectory, restart, stop };
}
