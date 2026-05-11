#!/usr/bin/env bun
/**
 * handlabel CLI.
 *
 * Commands:
 *   handlabel init [dir]            scaffold a project
 *   handlabel serve [--dir DIR] [--port N]
 *   handlabel report [--dir DIR]
 *
 * Designed to be invoked via `bun run handlabel` or `bunx handlabel` once published.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { exampleConfig, findConfig, loadConfig } from "./config.ts";
import { startServer } from "./server.ts";
import { Storage } from "./storage.ts";
import { formatReport, generateReport } from "./report.ts";
import type { HandlabelConfig, ParsedItem } from "./schema.ts";

const USAGE = `Usage:
  handlabel init [DIR]               Create handlabel.config.json + example item in DIR
  handlabel serve [--dir DIR] [--port N] [--host HOST]
                                     Start the review web UI
  handlabel report [--dir DIR] [--json PATH]
                                     Print Wilson-CI pass/fail report
  handlabel --help                   Show this message
`;

function die(msg: string, code = 1): never {
  console.error(msg);
  process.exit(code);
}

function parseFlags(argv: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[key] = "true";
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return flags;
}

function cmdInit(rest: string[]): void {
  const dir = resolve(rest[0] ?? ".");
  mkdirSync(dir, { recursive: true });

  const configPath = resolve(dir, "handlabel.config.json");
  if (existsSync(configPath)) {
    die(`refusing to overwrite existing ${configPath}`);
  }
  const config: HandlabelConfig = exampleConfig();
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
  console.log(`✓ wrote ${configPath}`);

  // Drop one example item so `serve` has something to render immediately.
  const exampleItem: ParsedItem = {
    id: "example_001",
    stratum: "demo",
    title: "Example item — replace with your own data",
    meta: {
      Source: "handlabel example",
      Author: "(none)",
      Date: new Date().toISOString().slice(0, 10),
    },
    body:
      "This is an example item. Generate real items by writing a small script that produces\n" +
      "<id>.parsed.json files in this directory (see README for the schema).\n\n" +
      "Use the keyboard shortcuts to make a decision, then advance with N or → .",
    annotations: [
      { label: "URL", value: "https://example.com/path", tag: "example.com" },
    ],
    verdict: {
      label: "Info",
      score: 5,
      color: "muted",
      signals: [
        { name: "ExampleSignal", weight: 5, description: "Placeholder signal from the example item." },
      ],
    },
  };
  const itemPath = resolve(dir, "example_001.parsed.json");
  writeFileSync(itemPath, JSON.stringify(exampleItem, null, 2) + "\n");
  console.log(`✓ wrote ${itemPath}`);

  console.log("");
  console.log("Next:");
  console.log(`  bun run handlabel serve --dir ${dir}`);
}

function cmdServe(rest: string[]): void {
  const flags = parseFlags(rest);
  const dir = resolve(flags.dir ?? ".");
  const port = flags.port ? parseInt(flags.port, 10) : 7723;
  const host = flags.host ?? "localhost";

  const handle = startServer({ projectDir: dir, port, host });
  console.log(`handlabel: serving on ${handle.url}`);
  console.log(`           project: ${dir}`);
  console.log(`           (Ctrl-C to stop)`);
  // Keep the process alive
  process.on("SIGINT", () => {
    handle.stop();
    process.exit(0);
  });
}

function cmdReport(rest: string[]): void {
  const flags = parseFlags(rest);
  const dir = resolve(flags.dir ?? ".");
  const configPath = findConfig(dir);
  if (!configPath) die(`handlabel.config.json not found in ${dir}. Run \`handlabel init\` first.`);
  const config = loadConfig(configPath);

  const dataDir = resolve(dir, config.data_dir ?? ".");
  const storage = new Storage(dataDir);
  const result = generateReport(storage, config);

  if (flags.json) {
    writeFileSync(resolve(flags.json), JSON.stringify(result, null, 2) + "\n");
    console.error(`wrote ${flags.json}`);
  }
  console.log(formatReport(result));
  process.exit(result.passed || (config.thresholds ?? []).length === 0 ? 0 : 1);
}

function main(): void {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    console.log(USAGE);
    process.exit(cmd ? 0 : 1);
  }
  switch (cmd) {
    case "init":
      cmdInit(rest);
      break;
    case "serve":
      cmdServe(rest);
      break;
    case "report":
      cmdReport(rest);
      break;
    default:
      console.error(`unknown command: ${cmd}\n`);
      console.error(USAGE);
      process.exit(1);
  }
}

main();
