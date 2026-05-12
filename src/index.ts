/**
 * handlabel public API.
 *
 * Ingest scripts import types from this entry point:
 *
 *   import type { ParsedItem, HandlabelConfig } from "handlabel";
 */

export type {
  // Item schema (read-only, you write these)
  ParsedItem,
  ItemSignal,
  ItemVerdict,
  ItemAnnotation,
  // Label schema (writable, handlabel owns)
  LabelRecord,
  // Config schema
  HandlabelConfig,
  DecisionConfig,
  DecisionOption,
  FieldConfig,
  RadioFieldConfig,
  TextFieldConfig,
  ThresholdConfig,
  // API responses
  StateResponse,
  SampleResponse,
  SampleSummary,
} from "./schema.ts";

// Re-export the storage + stats utilities for advanced consumers (e.g. building
// custom reports). The CLI is the primary surface; these are escape hatches.
export { Storage } from "./storage.ts";
export { wilsonCI, wilsonLower, wilsonUpper } from "./stats.ts";
export type { CI } from "./stats.ts";
export { startServer } from "./server.ts";
export type { ServeOptions, ServerHandle } from "./server.ts";
