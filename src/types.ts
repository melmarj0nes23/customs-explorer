export interface CustomsManifest {
  dataset: string;
  source_url: string;
  sha: string;
  last_modified: string;
  aggregated_at: string;
  total_rows: number;
  years: number[];
}

export interface YearlySummary {
  year: number;
  shipments: number;
  total_dutiable_php: number;
  total_fob_usd: number;
  total_duties_taxes_php: number;
  total_fines_php: number;
  unique_hs_codes: number;
  unique_countries: number;
}

export interface CountrySummary {
  country_origin: string;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
}

export interface CommoditySummary {
  hs_code: string;
  sample_description: string | null;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
  p05_unit_price: number | null;
  median_unit_price: number | null;
  p95_unit_price: number | null;
}

export interface PortSummary {
  port: string;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
  total_fines_php: number;
}
