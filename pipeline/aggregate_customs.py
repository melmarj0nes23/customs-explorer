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
        if (
            existing.get("sha") == sha
            and sha
            and not existing.get("is_partial")
            and existing.get("schema_version") == 2
        ):
            print(f"Dataset unchanged (sha={sha}, v2). Skipping aggregation.")
            return

    print(f"Aggregating {PARQUET_URL} (sha={sha}, max_rows={max_rows or 'ALL'})...", flush=True)
    resolved_url = requests.head(PARQUET_URL, allow_redirects=True, timeout=30).url
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")
    con.execute("SET enable_http_metadata_cache = true;")
    con.execute("SET allow_asterisks_in_http_paths = true;")

    limit_clause = f"LIMIT {max_rows}" if max_rows > 0 else ""
    print("Streaming 16 needed columns from Hugging Face Parquet CDN...", flush=True)
    con.execute(
        f"""
        CREATE TABLE customs AS
        SELECT
            year,
            quarter,
            hs_code,
            goods_description,
            country_origin,
            dutiable_value_php,
            fob_value,
            duty,
            vat,
            excise_ad_valorem,
            duties_taxes_total,
            fines_penalties,
            unit_price,
            preference_code,
            port
        FROM read_parquet('{resolved_url}')
        {limit_clause}
        """
    )

    # 1. Yearly summary with Duty / VAT / Excise breakdown
    print("Querying yearly summary & tax composition...", flush=True)
    yearly_summary = rows_to_dicts(
        con.execute(
            """
            SELECT
                year,
                COUNT(*)::BIGINT AS shipments,
                ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                ROUND(COALESCE(SUM(fob_value), 0), 2) AS total_fob_usd,
                ROUND(COALESCE(SUM(duty), 0), 2) AS total_duty_php,
                ROUND(COALESCE(SUM(vat), 0), 2) AS total_vat_php,
                ROUND(COALESCE(SUM(excise_ad_valorem), 0), 2) AS total_excise_php,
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
    )

    # 2. Quarterly seasonality
    print("Querying quarterly seasonality...", flush=True)
    quarterly_summary = rows_to_dicts(
        con.execute(
            """
            SELECT
                year,
                quarter,
                COUNT(*)::BIGINT AS shipments,
                ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php
            FROM customs
            WHERE year IS NOT NULL AND quarter BETWEEN 1 AND 4
            GROUP BY year, quarter
            ORDER BY year ASC, quarter ASC
            """
        )
    )

    # 3. HS Chapters (year=0 for all-years top 30, plus per-year top 20)
    print("Querying 2-digit HS chapters...", flush=True)
    hs_chapters = rows_to_dicts(
        con.execute(
            """
            WITH base AS (
                SELECT
                    year,
                    SUBSTR(REGEXP_REPLACE(TRIM(hs_code), '[^0-9]', '', 'g'), 1, 2) AS hs_chapter,
                    dutiable_value_php,
                    duties_taxes_total
                FROM customs
                WHERE hs_code IS NOT NULL AND LENGTH(TRIM(hs_code)) >= 2
            ),
            all_years AS (
                SELECT
                    0 AS year,
                    hs_chapter,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php
                FROM base
                WHERE LENGTH(hs_chapter) = 2
                GROUP BY hs_chapter
                ORDER BY total_dutiable_php DESC
                LIMIT 30
            ),
            per_year_ranked AS (
                SELECT
                    year,
                    hs_chapter,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
                    ROW_NUMBER() OVER (PARTITION BY year ORDER BY SUM(dutiable_value_php) DESC) AS rn
                FROM base
                WHERE year IS NOT NULL AND LENGTH(hs_chapter) = 2
                GROUP BY year, hs_chapter
            )
            SELECT * FROM all_years
            UNION ALL
            SELECT year, hs_chapter, shipments, total_dutiable_php, total_duties_taxes_php
            FROM per_year_ranked
            WHERE rn <= 20
            ORDER BY year ASC, total_dutiable_php DESC
            """
        )
    )

    # 4. Preferential Trade Agreements (preference_code)
    print("Querying FTA preference codes...", flush=True)
    preference_codes = rows_to_dicts(
        con.execute(
            """
            SELECT
                COALESCE(NULLIF(UPPER(TRIM(preference_code)), ''), 'NONE / MFN') AS preference_code,
                COUNT(*)::BIGINT AS shipments,
                ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                ROUND(COALESCE(SUM(duty), 0), 2) AS total_duty_php,
                ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php
            FROM customs
            GROUP BY 1
            ORDER BY total_dutiable_php DESC
            LIMIT 20
            """
        )
    )

    # 5. Origin countries (year=0 top 30 + per-year top 15)
    print("Querying origin countries (all years + per year)...", flush=True)
    top_countries = rows_to_dicts(
        con.execute(
            """
            WITH all_years AS (
                SELECT
                    0 AS year,
                    COALESCE(NULLIF(TRIM(country_origin), ''), 'UNKNOWN') AS country_origin,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php
                FROM customs
                GROUP BY 2
                ORDER BY total_dutiable_php DESC
                LIMIT 30
            ),
            per_year_ranked AS (
                SELECT
                    year,
                    COALESCE(NULLIF(TRIM(country_origin), ''), 'UNKNOWN') AS country_origin,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
                    ROW_NUMBER() OVER (PARTITION BY year ORDER BY SUM(dutiable_value_php) DESC) AS rn
                FROM customs
                WHERE year IS NOT NULL
                GROUP BY year, 2
            )
            SELECT * FROM all_years
            UNION ALL
            SELECT year, country_origin, shipments, total_dutiable_php, total_duties_taxes_php
            FROM per_year_ranked
            WHERE rn <= 15
            ORDER BY year ASC, total_dutiable_php DESC
            """
        )
    )

    # 6. Top 120 HS codes + yearly sparkline series
    print("Querying top 120 HS codes & sparklines...", flush=True)
    top_commodities = rows_to_dicts(
        con.execute(
            """
            SELECT
                hs_code,
                SUBSTR(REGEXP_REPLACE(TRIM(hs_code), '[^0-9]', '', 'g'), 1, 2) AS hs_chapter,
                ANY_VALUE(goods_description) AS sample_description,
                COUNT(*)::BIGINT AS shipments,
                ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                ROUND(COALESCE(SUM(duty), 0), 2) AS total_duty_php,
                ROUND(COALESCE(SUM(vat), 0), 2) AS total_vat_php,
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
    )

    top_hs_list = [c["hs_code"] for c in top_commodities]
    if top_hs_list:
        placeholders = ", ".join(f"'{code.replace(chr(39), '')}'" for code in top_hs_list)
        trend_rows = rows_to_dicts(
            con.execute(
                f"""
                SELECT
                    hs_code,
                    year,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php
                FROM customs
                WHERE year IS NOT NULL AND hs_code IN ({placeholders})
                GROUP BY hs_code, year
                ORDER BY hs_code, year ASC
                """
            )
        )
        trends_by_hs: dict[str, list[dict]] = {}
        for row in trend_rows:
            trends_by_hs.setdefault(row["hs_code"], []).append(
                {
                    "year": row["year"],
                    "shipments": row["shipments"],
                    "total_dutiable_php": row["total_dutiable_php"],
                }
            )
        for item in top_commodities:
            item["yearly_trend"] = trends_by_hs.get(item["hs_code"], [])

    # 7. Ports of entry (year=0 top 25 + per-year top 15)
    print("Querying ports of entry (all years + per year)...", flush=True)
    top_ports = rows_to_dicts(
        con.execute(
            """
            WITH all_years AS (
                SELECT
                    0 AS year,
                    COALESCE(NULLIF(TRIM(port), ''), 'UNSPECIFIED') AS port,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
                    ROUND(COALESCE(SUM(fines_penalties), 0), 2) AS total_fines_php
                FROM customs
                GROUP BY 2
                ORDER BY total_dutiable_php DESC
                LIMIT 25
            ),
            per_year_ranked AS (
                SELECT
                    year,
                    COALESCE(NULLIF(TRIM(port), ''), 'UNSPECIFIED') AS port,
                    COUNT(*)::BIGINT AS shipments,
                    ROUND(COALESCE(SUM(dutiable_value_php), 0), 2) AS total_dutiable_php,
                    ROUND(COALESCE(SUM(duties_taxes_total), 0), 2) AS total_duties_taxes_php,
                    ROUND(COALESCE(SUM(fines_penalties), 0), 2) AS total_fines_php,
                    ROW_NUMBER() OVER (PARTITION BY year ORDER BY SUM(dutiable_value_php) DESC) AS rn
                FROM customs
                WHERE year IS NOT NULL
                GROUP BY year, 2
            )
            SELECT * FROM all_years
            UNION ALL
            SELECT year, port, shipments, total_dutiable_php, total_duties_taxes_php, total_fines_php
            FROM per_year_ranked
            WHERE rn <= 15
            ORDER BY year ASC, total_dutiable_php DESC
            """
        )
    )

    total_rows = sum(int(r["shipments"]) for r in yearly_summary)
    save_json(output_dir / "yearly_summary.json", yearly_summary)
    save_json(output_dir / "quarterly_summary.json", quarterly_summary)
    save_json(output_dir / "hs_chapters.json", hs_chapters)
    save_json(output_dir / "preference_codes.json", preference_codes)
    save_json(output_dir / "top_countries.json", top_countries)
    save_json(output_dir / "top_commodities.json", top_commodities)
    save_json(output_dir / "top_ports.json", top_ports)
    save_json(
        manifest_path,
        {
            "dataset": "bettergovph/open-customs-data",
            "source_url": "https://huggingface.co/datasets/bettergovph/open-customs-data",
            "schema_version": 2,
            "sha": sha,
            "last_modified": last_modified,
            "aggregated_at": datetime.now(timezone.utc).isoformat(),
            "total_rows": total_rows,
            "is_partial": max_rows > 0,
            "years": [r["year"] for r in yearly_summary],
        },
    )
    print(f"Done! Aggregated {total_rows:,} total BOC import transactions (schema v2).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Aggregate BetterGov Open Customs Data")
    parser.add_argument("--output-dir", type=Path, default=Path("public/data"))
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--max-rows", type=int, default=0, help="0 = full dataset")
    args = parser.parse_args()
    run_aggregation(args.output_dir, force=args.force, max_rows=args.max_rows)


if __name__ == "__main__":
    main()
