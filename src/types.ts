export interface CustomsManifest {
  dataset: string;
  source_url: string;
  schema_version?: number;
  sha: string;
  last_modified: string;
  aggregated_at: string;
  total_rows: number;
  is_partial?: boolean;
  years: number[];
}

export interface YearlySummary {
  year: number;
  shipments: number;
  total_dutiable_php: number;
  total_fob_usd: number;
  total_duty_php?: number;
  total_vat_php?: number;
  total_excise_php?: number;
  total_duties_taxes_php: number;
  total_fines_php: number;
  unique_hs_codes: number;
  unique_countries: number;
}

export interface QuarterlySummary {
  year: number;
  quarter: number;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
}

export interface HsChapterSummary {
  year: number;
  hs_chapter: string;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
}

export interface PreferenceCodeSummary {
  preference_code: string;
  shipments: number;
  total_dutiable_php: number;
  total_duty_php: number;
  total_duties_taxes_php: number;
}

export interface CountrySummary {
  year?: number;
  country_origin: string;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
}

export interface CommodityTrendPoint {
  year: number;
  shipments: number;
  total_dutiable_php: number;
}

export interface CommoditySummary {
  hs_code: string;
  hs_chapter?: string;
  sample_description: string | null;
  shipments: number;
  total_dutiable_php: number;
  total_duty_php?: number;
  total_vat_php?: number;
  total_duties_taxes_php: number;
  p05_unit_price: number | null;
  median_unit_price: number | null;
  p95_unit_price: number | null;
  yearly_trend?: CommodityTrendPoint[];
}

export interface PortSummary {
  year?: number;
  port: string;
  shipments: number;
  total_dutiable_php: number;
  total_duties_taxes_php: number;
  total_fines_php: number;
}
