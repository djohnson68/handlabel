import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { Storage } from "../src/storage.ts";

let dir = "";
let storage: Storage;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "handlabel-test-"));
  storage = new Storage(dir);
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function writeItem(id: string, stratum: string, body: Record<string, unknown> = {}) {
  writeFileSync(
    join(dir, `${id}.parsed.json`),
    JSON.stringify({ id, stratum, title: `item ${id}`, ...body }, null, 2),
  );
}

describe("Storage", () => {
  test("listIds returns sorted parsed.json basenames", () => {
    writeItem("b002", "tp");
    writeItem("a001", "fn");
    writeItem("c003", "random");
    expect(storage.listIds()).toEqual(["a001", "b002", "c003"]);
  });

  test("readItem parses and returns the item", () => {
    writeItem("a", "tp", { body: "hello" });
    const item = storage.readItem("a");
    expect(item.id).toBe("a");
    expect(item.stratum).toBe("tp");
    expect(item.body).toBe("hello");
  });

  test("readItem throws when missing", () => {
    expect(() => storage.readItem("missing")).toThrow(/item not found/);
  });

  test("readLabel returns null defaults when missing", () => {
    writeItem("a", "tp");
    const label = storage.readLabel("a", "tp");
    expect(label.decision).toBeNull();
    expect(label.reviewed_at).toBeNull();
    expect(label.fields).toEqual({});
    expect(label.stratum).toBe("tp");
  });

  test("saveLabel persists decision and auto-fills reviewer/timestamp", () => {
    writeItem("a", "tp");
    const saved = storage.saveLabel("a", { decision: "yes" }, "tp");
    expect(saved.decision).toBe("yes");
    expect(saved.reviewer).toBeTruthy();
    expect(saved.reviewed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(existsSync(join(dir, "a.label.json"))).toBe(true);
  });

  test("saveLabel merges fields without dropping prior values", () => {
    writeItem("a", "tp");
    storage.saveLabel("a", { fields: { notes: "first" } }, "tp");
    const saved = storage.saveLabel("a", { fields: { tag: "second" } }, "tp");
    expect(saved.fields.notes).toBe("first");
    expect(saved.fields.tag).toBe("second");
  });

  test("listSummaries reflects review state", () => {
    writeItem("a", "tp");
    writeItem("b", "fn");
    storage.saveLabel("a", { decision: "yes" }, "tp");
    const summaries = storage.listSummaries({
      name: "t",
      decision: { label: "x", options: [{ key: "yes" }] },
    });
    const byId = Object.fromEntries(summaries.map((s) => [s.id, s]));
    expect(byId.a.reviewed).toBe(true);
    expect(byId.a.decision).toBe("yes");
    expect(byId.b.reviewed).toBe(false);
  });
});
