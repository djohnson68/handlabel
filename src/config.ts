/**
 * Project configuration loader.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { HandlabelConfig } from "./schema.ts";

const CONFIG_FILENAMES = [
  "handlabel.config.json",
  ".handlabelrc.json",
  "handlabel.json",
];

export function findConfig(dir: string): string | null {
  for (const name of CONFIG_FILENAMES) {
    const path = resolve(dir, name);
    if (existsSync(path)) return path;
  }
  return null;
}

export function loadConfig(path: string): HandlabelConfig {
  const text = readFileSync(path, "utf-8");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`config: invalid JSON in ${path}: ${(e as Error).message}`);
  }
  return validate(raw, path);
}

function validate(raw: unknown, path: string): HandlabelConfig {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`config: ${path}: must be a JSON object`);
  }
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== "string" || !r.name) {
    throw new Error(`config: ${path}: missing required "name" string`);
  }
  if (typeof r.decision !== "object" || r.decision === null) {
    throw new Error(`config: ${path}: missing required "decision" object`);
  }
  const decision = r.decision as Record<string, unknown>;
  if (!Array.isArray(decision.options) || decision.options.length === 0) {
    throw new Error(`config: ${path}: decision.options must be a non-empty array`);
  }
  // Trust the shape from here; users get TypeScript autocompletion from the
  // schema, and runtime defaults are applied where reasonable.
  return raw as HandlabelConfig;
}

export const DEFAULT_CONFIG: HandlabelConfig = {
  name: "handlabel-audit",
  decision: {
    field: "decision",
    label: "Decision",
    options: [
      { key: "yes", value: true, label: "Yes", shortcut: "1", color: "danger" },
      { key: "no", value: false, label: "No", shortcut: "2", color: "good" },
      { key: "unclear", value: "unclear", label: "Unclear", shortcut: "3", color: "warn" },
    ],
  },
  fields: [
    { type: "textarea", name: "notes", label: "Notes", placeholder: "Optional notes..." },
  ],
  thresholds: [],
};

export function exampleConfig(): HandlabelConfig {
  return {
    name: "example-audit",
    description: "Sample handlabel project — replace this with your own.",
    decision: {
      field: "decision",
      label: "Is this item correctly labeled?",
      options: [
        { key: "yes", value: true, label: "Yes", shortcut: "1", color: "good" },
        { key: "no", value: false, label: "No", shortcut: "2", color: "danger" },
        { key: "unclear", value: "unclear", label: "Unclear", shortcut: "3", color: "warn" },
      ],
    },
    fields: [
      {
        type: "radio",
        name: "completeness",
        label: "Completeness",
        options: [
          { key: "full", shortcut: "F" },
          { key: "partial", shortcut: "P" },
          { key: "missing", shortcut: "M" },
        ],
      },
      { type: "text", name: "tag", label: "Tag (optional)" },
      { type: "textarea", name: "notes", label: "Notes" },
    ],
    rubric:
      "**Rubric:** Mark each item as correctly labeled (yes), mislabeled (no), or unclear. " +
      "Add a tag if there's a notable pattern; use the notes field for context.",
    thresholds: [
      { name: "correctly_labeled", field: "decision", target: "yes", min_ci_lower: 0.8 },
    ],
  };
}
