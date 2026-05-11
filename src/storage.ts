/**
 * Filesystem storage layer: list / load / save items and labels.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type {
  HandlabelConfig,
  LabelRecord,
  ParsedItem,
  SampleSummary,
} from "./schema.ts";

const PARSED_SUFFIX = ".parsed.json";
const LABEL_SUFFIX = ".label.json";

export class Storage {
  constructor(public readonly dir: string) {}

  /** Read parsed item by id; throws if missing. */
  readItem(id: string): ParsedItem {
    const path = join(this.dir, `${id}${PARSED_SUFFIX}`);
    if (!existsSync(path)) {
      throw new Error(`item not found: ${path}`);
    }
    return JSON.parse(readFileSync(path, "utf-8")) as ParsedItem;
  }

  /** Read or initialize a label record for `id`. */
  readLabel(id: string, stratumFallback = ""): LabelRecord {
    const path = join(this.dir, `${id}${LABEL_SUFFIX}`);
    if (existsSync(path)) {
      const parsed = JSON.parse(readFileSync(path, "utf-8")) as Partial<LabelRecord>;
      return {
        id: parsed.id ?? id,
        stratum: parsed.stratum ?? stratumFallback,
        decision: parsed.decision ?? null,
        fields: parsed.fields ?? {},
        reviewer: parsed.reviewer ?? null,
        reviewed_at: parsed.reviewed_at ?? null,
      };
    }
    return {
      id,
      stratum: stratumFallback,
      decision: null,
      fields: {},
      reviewer: null,
      reviewed_at: null,
    };
  }

  /** Merge updates into an existing (or new) label and persist. */
  saveLabel(id: string, update: Partial<LabelRecord>, defaultStratum = ""): LabelRecord {
    const current = this.readLabel(id, defaultStratum);
    const merged: LabelRecord = {
      ...current,
      ...update,
      id,
      // Preserve stratum if not provided in update
      stratum: update.stratum ?? current.stratum ?? defaultStratum,
      fields: { ...current.fields, ...(update.fields ?? {}) },
    };
    // Auto-fill reviewer/reviewed_at when a decision is set
    if (merged.decision !== null && merged.decision !== undefined && !merged.reviewed_at) {
      merged.reviewed_at = new Date().toISOString();
      merged.reviewer = merged.reviewer || process.env.USER || "anonymous";
    }
    if (update.decision !== undefined && update.decision !== null) {
      merged.reviewed_at = new Date().toISOString();
      merged.reviewer = merged.reviewer || process.env.USER || "anonymous";
    }
    const path = join(this.dir, `${id}${LABEL_SUFFIX}`);
    writeFileSync(path, JSON.stringify(merged, null, 2) + "\n");
    return merged;
  }

  /** Find all item ids in the directory (from .parsed.json filenames). */
  listIds(): string[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((f) => f.endsWith(PARSED_SUFFIX))
      .map((f) => f.slice(0, -PARSED_SUFFIX.length))
      .sort();
  }

  /** Lightweight summary for the sample list sidebar. */
  listSummaries(config: HandlabelConfig): SampleSummary[] {
    const ids = this.listIds();
    const out: SampleSummary[] = [];
    for (const id of ids) {
      let item: ParsedItem | null = null;
      try {
        item = this.readItem(id);
      } catch {
        continue;
      }
      const label = this.readLabel(id, item.stratum);
      out.push({
        id,
        stratum: item.stratum,
        title: item.title ?? "",
        reviewed: label.decision !== null,
        decision: label.decision,
        verdict_label: item.verdict?.label ?? "",
      });
    }
    return out;
  }
}

export { PARSED_SUFFIX, LABEL_SUFFIX };
