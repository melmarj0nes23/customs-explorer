# Open Customs Explorer

Interactive, \$0-cost civic transparency explorer for **65M+ Philippine Bureau of Customs (BOC) import transactions (2012–2025)** from [BetterGov.ph Open Customs Data](https://huggingface.co/datasets/bettergovph/open-customs-data).

## Features
- **Yearly Import Trends (2012–2025):** Shipments, dutiable value (PHP), FOB value (USD), duties & taxes collected, and fines/penalties.
- **HS Code & Unit-Price Dispersion Tracker:** Search top imported commodities and compare `P05 / Median / P95` declared unit prices to spot valuation spread.
- **Top Origin Countries & BOC Ports of Entry:** Breakdown of import value and duties collected by trading partner and port.

## Zero-Touch Automation (\$0 on Cloudflare Pages)
1. **GitHub Actions (`.github/workflows/sync-customs-data.yml`)** checks the Hugging Face Hub API weekly for dataset SHA changes.
2. When updated, **DuckDB (`pipeline/aggregate_customs.py`)** queries `combined.parquet` over HTTP and writes compact JSON summaries to `public/data/`.
3. **Cloudflare Pages** automatically rebuilds and deploys `dist/` on every data commit.
