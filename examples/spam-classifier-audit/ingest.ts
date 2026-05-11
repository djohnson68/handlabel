#!/usr/bin/env bun
/**
 * Spam classifier audit — ingest script.
 *
 * Reads `data.csv` (id, text, predicted, actual, confidence), buckets each row
 * into a confusion-matrix stratum (TP/FP/TN/FN), and writes one
 * <id>.parsed.json per row into `audit-data/` in handlabel's ParsedItem schema.
 *
 * Run:
 *   bun run examples/spam-classifier-audit/ingest.ts
 *
 * Then audit:
 *   bun run src/cli.ts serve --dir examples/spam-classifier-audit/audit-data
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { ParsedItem } from "../../src/index.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const CSV_PATH = resolve(HERE, "data.csv");
const OUT_DIR = resolve(HERE, "audit-data");

interface Row {
  id: string;
  text: string;
  predicted: "spam" | "ham";
  actual: "spam" | "ham";
  confidence: number;
}

function parseCsv(path: string): Row[] {
  const lines = readFileSync(path, "utf-8").split(/\r?\n/).filter((l) => l.length > 0);
  const [header, ...rows] = lines;
  const cols = header.split(",");
  return rows.map((line) => {
    // Naive but adequate for this example: respects double-quoted fields with commas.
    const fields: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        inQuotes = !inQuotes;
      } else if (c === "," && !inQuotes) {
        fields.push(cur);
        cur = "";
      } else {
        cur += c;
      }
    }
    fields.push(cur);
    const row: Record<string, string> = {};
    cols.forEach((c, i) => (row[c] = fields[i] ?? ""));
    return {
      id: row.id,
      text: row.text,
      predicted: row.predicted as "spam" | "ham",
      actual: row.actual as "spam" | "ham",
      confidence: parseFloat(row.confidence),
    };
  });
}

function stratumFor(row: Row): string {
  if (row.predicted === "spam" && row.actual === "spam") return "tp";
  if (row.predicted === "ham" && row.actual === "ham") return "tn";
  if (row.predicted === "spam" && row.actual === "ham") return "fp";
  return "fn"; // predicted=ham, actual=spam
}

function verdictColor(predicted: string, confidence: number): "danger" | "warn" | "muted" {
  if (predicted === "spam") return confidence >= 0.9 ? "danger" : "warn";
  return "muted";
}

function buildItem(row: Row): ParsedItem {
  const stratum = stratumFor(row);
  // Extract URLs as annotations for the reviewer's convenience
  const urlMatches = row.text.match(/https?:\/\/[^\s]+/g) ?? [];
  const annotations = urlMatches.map((u) => {
    let host = "";
    try {
      host = new URL(u).hostname;
    } catch {
      /* malformed URL */
    }
    return { label: "URL", value: u, tag: host };
  });

  return {
    id: row.id,
    stratum,
    title: row.text.slice(0, 80),
    meta: {
      "Predicted": row.predicted,
      "Actual (claimed label)": row.actual,
      "Confidence": row.confidence.toFixed(2),
    },
    body: row.text,
    annotations: annotations.length > 0 ? annotations : undefined,
    verdict: {
      label: row.predicted,
      score: Math.round(row.confidence * 100),
      color: verdictColor(row.predicted, row.confidence),
      signals: [
        {
          name: "ClassifierPrediction",
          weight: Math.round(row.confidence * 100),
          description: `Predicted "${row.predicted}" with confidence ${row.confidence.toFixed(2)}`,
        },
      ],
    },
  };
}

function main(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  const rows = parseCsv(CSV_PATH);
  console.log(`Read ${rows.length} rows from ${CSV_PATH}`);

  const counts: Record<string, number> = {};
  for (const row of rows) {
    const item = buildItem(row);
    counts[item.stratum] = (counts[item.stratum] ?? 0) + 1;
    writeFileSync(
      resolve(OUT_DIR, `${row.id}.parsed.json`),
      JSON.stringify(item, null, 2) + "\n",
    );
  }
  console.log(`\nWrote ${rows.length} parsed.json files to ${OUT_DIR}/`);
  console.log("Stratum counts:");
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}`);
  console.log("\nNext: bun run src/cli.ts serve --dir examples/spam-classifier-audit/audit-data");
}

main();
