/**
 * Wilson-CI report runner. Produces a pass/fail audit summary.
 */
import { Storage } from "./storage.ts";
import { wilsonCI } from "./stats.ts";
import type { HandlabelConfig, LabelRecord } from "./schema.ts";

export interface ThresholdResult {
  name: string;
  field: string;
  target: string;
  rate: number;
  ci_lower: number;
  ci_upper: number;
  successes: number;
  n: number;
  min_ci_lower: number;
  pass: boolean;
}

export interface StratumResult {
  stratum: string;
  total: number;
  reviewed: number;
  decisions: Record<string, number>;
}

export interface ReportResult {
  total: number;
  reviewed: number;
  unreviewed: number;
  strata: StratumResult[];
  thresholds: ThresholdResult[];
  passed: boolean;
}

function readField(label: LabelRecord, fieldPath: string): unknown {
  if (fieldPath === "decision") return label.decision;
  if (fieldPath.startsWith("fields.")) {
    return label.fields[fieldPath.slice("fields.".length)];
  }
  // Allow bare field names (no "fields." prefix) as a convenience.
  if (label.fields && fieldPath in label.fields) return label.fields[fieldPath];
  return undefined;
}

export function generateReport(storage: Storage, config: HandlabelConfig): ReportResult {
  const ids = storage.listIds();
  let reviewedCount = 0;
  const labels: LabelRecord[] = [];
  const reviewedLabels: LabelRecord[] = [];
  const strataMap: Record<string, StratumResult> = {};

  for (const id of ids) {
    let stratum = "";
    try {
      stratum = storage.readItem(id).stratum;
    } catch {
      // Item file is missing — skip from totals.
      continue;
    }
    const label = storage.readLabel(id, stratum);
    labels.push(label);
    if (!strataMap[stratum]) {
      strataMap[stratum] = { stratum, total: 0, reviewed: 0, decisions: {} };
    }
    const bucket = strataMap[stratum];
    bucket.total += 1;
    if (label.decision !== null) {
      bucket.reviewed += 1;
      reviewedCount += 1;
      reviewedLabels.push(label);
      const key = String(label.decision);
      bucket.decisions[key] = (bucket.decisions[key] ?? 0) + 1;
    }
  }

  const thresholds: ThresholdResult[] = [];
  for (const t of config.thresholds ?? []) {
    let successes = 0;
    let n = 0;
    for (const label of reviewedLabels) {
      const val = readField(label, t.field);
      if (val === undefined || val === null || val === "") continue;
      n += 1;
      if (String(val) === t.target) successes += 1;
    }
    const ci = wilsonCI(successes, n);
    thresholds.push({
      name: t.name,
      field: t.field,
      target: t.target,
      rate: ci.rate,
      ci_lower: ci.lower,
      ci_upper: ci.upper,
      successes,
      n,
      min_ci_lower: t.min_ci_lower,
      pass: ci.lower >= t.min_ci_lower,
    });
  }

  const strata = Object.values(strataMap).sort((a, b) => a.stratum.localeCompare(b.stratum));

  return {
    total: labels.length,
    reviewed: reviewedCount,
    unreviewed: labels.length - reviewedCount,
    strata,
    thresholds,
    passed: thresholds.length > 0 && thresholds.every((t) => t.pass),
  };
}

export function formatReport(result: ReportResult): string {
  const lines: string[] = [];
  lines.push("# handlabel report");
  lines.push("");
  lines.push(`Reviewed: ${result.reviewed} / ${result.total}  (${result.unreviewed} unreviewed)`);
  lines.push("");
  lines.push("## Per-stratum");
  lines.push("");
  lines.push("| Stratum | Total | Reviewed | Decisions |");
  lines.push("|---|---|---|---|");
  for (const s of result.strata) {
    const decisions = Object.entries(s.decisions)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ") || "—";
    lines.push(`| ${s.stratum} | ${s.total} | ${s.reviewed} | ${decisions} |`);
  }
  lines.push("");
  if (result.thresholds.length > 0) {
    lines.push("## Thresholds (Wilson 95% CI)");
    lines.push("");
    lines.push("| Name | Field=target | Rate | 95% CI | n | Min lower | Pass |");
    lines.push("|---|---|---|---|---|---|---|");
    for (const t of result.thresholds) {
      const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
      lines.push(
        `| ${t.name} | ${t.field}=${t.target} | ${pct(t.rate)} | ${pct(t.ci_lower)}–${pct(t.ci_upper)} | ${t.successes}/${t.n} | ${pct(t.min_ci_lower)} | ${t.pass ? "✅ PASS" : "❌ FAIL"} |`,
      );
    }
    lines.push("");
    lines.push(result.passed ? "**Overall: PASS**" : "**Overall: FAIL**");
  } else {
    lines.push("_No thresholds defined in config — reporting decisions only._");
  }
  return lines.join("\n");
}
