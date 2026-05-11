/**
 * handlabel HTTP server.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { findConfig, loadConfig } from "./config.ts";
import { Storage } from "./storage.ts";
import type { HandlabelConfig, StateResponse, SampleResponse, LabelRecord } from "./schema.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_HTML_PATH = resolve(__dirname, "ui", "index.html");

export interface ServeOptions {
  /** Directory containing handlabel.config.json + the data dir. */
  projectDir: string;
  port?: number;
  host?: string;
}

export interface ServerHandle {
  port: number;
  url: string;
  stop: () => void;
}

function jsonResponse(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function strataCounts(samples: ReturnType<Storage["listSummaries"]>) {
  const counts: Record<string, { total: number; reviewed: number }> = {};
  for (const s of samples) {
    if (!counts[s.stratum]) counts[s.stratum] = { total: 0, reviewed: 0 };
    counts[s.stratum].total += 1;
    if (s.reviewed) counts[s.stratum].reviewed += 1;
  }
  return counts;
}

export function startServer(opts: ServeOptions): ServerHandle {
  const projectDir = resolve(opts.projectDir);
  const configPath = findConfig(projectDir);
  if (!configPath) {
    throw new Error(
      `handlabel.config.json not found in ${projectDir}. Run \`handlabel init\` first.`,
    );
  }
  const config: HandlabelConfig = loadConfig(configPath);
  const dataDir = resolve(dirname(configPath), config.data_dir ?? ".");
  const storage = new Storage(dataDir);

  if (!existsSync(UI_HTML_PATH)) {
    throw new Error(`UI bundle not found: ${UI_HTML_PATH}`);
  }
  const indexHtml = readFileSync(UI_HTML_PATH, "utf-8");

  const port = opts.port ?? 7723;
  const host = opts.host ?? "localhost";

  const server = Bun.serve({
    port,
    hostname: host,
    fetch: async (req) => {
      const url = new URL(req.url);
      const path = url.pathname;

      if (path === "/" || path === "/index.html") {
        return new Response(indexHtml, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }

      if (path === "/api/state" && req.method === "GET") {
        const samples = storage.listSummaries(config);
        const reviewed = samples.filter((s) => s.reviewed).length;
        const body: StateResponse = {
          config,
          total: samples.length,
          reviewed,
          strata: strataCounts(samples),
          samples,
        };
        return jsonResponse(body);
      }

      const sampleMatch = path.match(/^\/api\/sample\/([^/]+)$/);
      if (sampleMatch) {
        const id = decodeURIComponent(sampleMatch[1]);
        if (req.method === "GET") {
          try {
            const item = storage.readItem(id);
            const label = storage.readLabel(id, item.stratum);
            const body: SampleResponse = { item, label };
            return jsonResponse(body);
          } catch (e) {
            return jsonResponse({ error: (e as Error).message }, 404);
          }
        }
        if (req.method === "POST") {
          let payload: Partial<LabelRecord>;
          try {
            payload = (await req.json()) as Partial<LabelRecord>;
          } catch {
            return jsonResponse({ error: "invalid JSON body" }, 400);
          }
          let stratumFallback = "";
          try {
            stratumFallback = storage.readItem(id).stratum;
          } catch {
            // item missing — let saveLabel use whatever the label already had
          }
          const saved = storage.saveLabel(id, payload, stratumFallback);
          return jsonResponse(saved);
        }
        return jsonResponse({ error: "method not allowed" }, 405);
      }

      return new Response("not found", { status: 404 });
    },
  });

  const boundPort = server.port ?? port;
  return {
    port: boundPort,
    url: `http://${host}:${boundPort}`,
    stop: () => server.stop(),
  };
}
