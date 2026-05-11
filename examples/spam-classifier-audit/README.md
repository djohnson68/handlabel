# Example — spam classifier audit (CSV ingest)

A worked end-to-end example: you have a spam classifier with predictions on 25 messages and a claimed ground-truth label per message; you want to audit a stratified sample.

## What's here

- `data.csv` — 25 synthetic SMS-style messages with `id, text, predicted, actual, confidence` columns
- `ingest.ts` — reads the CSV, buckets rows by confusion-matrix cell (TP/FP/TN/FN), writes one `<id>.parsed.json` per row into `audit-data/`
- `audit-data/handlabel.config.json` — decision schema: two questions ("was the prediction correct?" + "is the actual label right?") with Wilson-CI 80% gates on each

## Run it

From the handlabel repo root:

```bash
# 1. Generate the parsed.json files (one-time, idempotent)
bun run examples/spam-classifier-audit/ingest.ts

# 2. Start the audit UI
bun run src/cli.ts serve --dir examples/spam-classifier-audit/audit-data

# 3. Open http://localhost:7723 — labels save to <id>.label.json as you click

# 4. After review, get the Wilson-CI report
bun run src/cli.ts report --dir examples/spam-classifier-audit/audit-data
```

## What it demonstrates

- **Stratified ingest:** rows are bucketed by confusion-matrix cell (`tp` / `fn` / `fp` / `tn`) so the reviewer can see classifier errors clearly grouped
- **TypeScript types:** the ingest script imports `ParsedItem` from handlabel and gets full autocomplete on the schema
- **URL annotation extraction:** the ingest pulls URLs out of message bodies into `annotations[]` with hostnames as tags
- **Multi-threshold audit:** the config defines two independent gates — classifier correctness AND label correctness. Both must pass for the audit to clear
- **Color-coded verdicts:** high-confidence spam predictions get a `danger` badge, low-confidence get `warn`, ham gets `muted`

## Adapting to your own data

1. Replace `data.csv` with your dataset (any format — CSV, JSONL, Parquet, SQLite). Update `ingest.ts` to parse it.
2. Edit the stratum logic in `ingest.ts:stratumFor()` to match your buckets (e.g. you might want a "random" stratum too)
3. Edit `audit-data/handlabel.config.json`:
   - Change the decision question + options to fit your domain
   - Adjust custom fields (`fields[]`) — `radio` / `text` / `textarea`
   - Set thresholds against the gate you care about
4. Run `bun run ingest.ts && bun run src/cli.ts serve --dir audit-data`

The whole loop — schema, ingest, UI, report — should take 30 minutes for a new dataset.
