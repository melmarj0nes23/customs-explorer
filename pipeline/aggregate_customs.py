"""Pre-aggregate BetterGov.ph Open Customs Data (65M+ BOC rows) via DuckDB."""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import duckdb
import requests

HF_API_URL = "https://huggingface.co/api/datasets/bettergovph/open-customs-data"
PARQUET_URL = "https://huggingface.co/datasets/bettergovph/open-customs-data/resolve/main/combined.parquet"


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def fetch_hf_metadata() -> tuple[str, str]:
    resp = requests.get(HF_API_URL, timeout=30)
    resp.raise_for_status()
    payload = resp.json()
    return payload.get("sha", ""), payload.get("lastModified", "")


def rows_to_dicts(cursor: duckdb.DuckDBPyConnection) -> list[dict]:
    cols = [desc[0] for desc in cursor.description]
    return [dict(zip(cols, row)) for row in cursor.fetchall()]


def run_aggregation(output_dir: Path, force: bool = False, max_rows: int = 0) -> None:
    manifest_path = output_dir / "manifest.json"
    sha, last_modified = fetch_hf_metadata()

    if not force and manifest_path.exists():
        existing = json.loads(manifest_path.read_text(encoding="utf-8"))
        if existing.get("sha") == sha and sha and not existing.get("is_partial"):
            print(f"Dataset unchanged (sha={sha}). Skipping aggregation.")
            return

    print(f"Aggregating {PARQUET_URL} (sha={sha}, max_rows={max_rows or 'ALL'})...", flush=True)
    resolved_url = requests.head(PARQUET_URL, allow_redirects=True, timeout=30).url
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")
    con.execute("SET enable_http_metadata_cache = true;")
    con.execute("SET allow_asterisks_in_http_paths = true;")

    limit_clause = f"LIMIT {max_rows}" if max_rows > 0 else ""
    print("Streaming needed columns from Hugging Face Parquet CDN...", flush=True)
    con.execute(
        f"""
        CREATE TABLE customs AS
        SELECT
            year,
            hs_code,
            goods_description,
            country_origin,
            dutiable_value_php,
            fob_value,
            duties_taxes_total,
            fines_penalties,
            unit_price,
            port
        FROM read_parquet('{resolved_url}')
        {limit_clause}
        """
    )

    # 1. Yearly summary (2012-2025)
    print("Querying yearly summary...", flush=True)
    yearly_cur = con.execute(
        """
        SELECT
            year,
            COUNT(*)::BIGINT AS shipments,
            ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
            ROUND(COALESCE(SUM(fob_value), 0), 2) AS total_fob_usd,
            ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
            ROUND(COALESCE(SUM(fines_penalties), 0), 2) AS total_fines_php,
            COUNT(DISTINCT hs_code)::BIGINT AS unique_hs_codes,
            COUNT(DISTINCT country_origin)::BIGINT AS unique_countries
        FROM customs
        WHERE year IS NOT NULL
        GROUP BY year
        ORDER BY year ASC
        """
    )
    yearly_summary = rows_to_dicts(yearly_cur)

    # 2. Top origin countries (overall top 30)
    print("Querying top origin countries...", flush=True)
    countries_cur = con.execute(
        """
        SELECT
            COALESCE(NULLIF(TRIM(country_origin), ''), 'UNKNOWN') AS country_origin,
            COUNT(*)::BIGINT AS shipments,
            ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
            ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php
        FROM customs
        GROUP BY 1
        ORDER BY total_dutiable_php DESC
        LIMIT 30
        """
    )
    top_countries = rows_to_dicts(countries_cur)

    # 3. Top 120 HS codes with unit-price dispersion (p05 / median / p95)
    print("Querying top HS codes and unit price dispersion...", flush=True)
    commodities_cur = con.execute(
        """
        SELECT
            hs_code,
            ANY_VALUE(goods_description) AS sample_description,
            COUNT(*)::BIGINT AS shipments,
            ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
            ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
            ROUND(QUANTILE_CONT(unit_price, 0.05) FILTER (WHERE unit_price > 0), 4) AS p05_unit_price,
            ROUND(MEDIAN(unit_price) FILTER (WHERE unit_price > 0), 4) AS median_unit_price,
            ROUND(QUANTILE_CONT(unit_price, 0.95) FILTER (WHERE unit_price > 0), 4) AS p95_unit_price
        FROM customs
        WHERE hs_code IS NOT NULL AND TRIM(hs_code) <> ''
        GROUP BY hs_code
        ORDER BY total_dutiable_php DESC
        LIMIT 120
        """
    )
    top_commodities = rows_to_dicts(commodities_cur)

    # 4. Top ports of entry
    print("Querying top ports of entry...", flush=True)
    ports_cur = con.execute(
        """
        SELECT
            COALESCE(NULLIF(TRIM(port), ''), 'UNSPECIFIED') AS port,
            COUNT(*)::BIGINT AS shipments,
            ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
            ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
            ROUND(COALESCE(SUM(fines_penalties), 0), 2) AS total_fines_php
        FROM customs
        GROUP BY 1
        ORDER BY total_dutiable_php DESC
        LIMIT 25
        """
    )
    top_ports = rows_to_dicts(ports_cur)

    total_rows = sum(int(r["shipments"]) for r in yearly_summary)
    save_json(output_dir / "yearly_summary.json", yearly_summary)
    save_json(output_dir / "top_countries.json", top_countries)
    save_json(output_dir / "top_commodities.json", top_commodities)
    save_json(output_dir / "top_ports.json", top_ports)
    save_json(
        manifest_path,
        {
            "dataset": "bettergovph/open-customs-data",
            "source_url": "https://huggingface.co/datasets/bettergovph/open-customs-data",
            "sha": sha,
            "last_modified": last_modified,
            "aggregated_at": datetime.now(timezone.utc).isoformat(),
            "total_rows": total_rows,
            "is_partial": max_rows > 0,
            "years": [r["year"] for r in yearly_summary],
        },
    )
    print(f"Done! Aggregated {total_rows:,} total BOC import transactions.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Aggregate BetterGov Open Customs Data")
    parser.add_argument("--output-dir", type=Path, default=Path("public/data"))
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--max-rows", type=int, default=0, help="0 = full dataset")
    args = parser.parse_args()
    run_aggregation(args.output_dir, force=args.force, max_rows=args.max_rows)


if __name__ == "__main__":
    main()
