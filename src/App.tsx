import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Search,
} from 'lucide-react';
import {
  CountriesAndPortsCharts,
  PriceDispersionChart,
  YearlyTrendChart,
} from './components/CustomsCharts';
import type {
  CommoditySummary,
  CountrySummary,
  CustomsManifest,
  PortSummary,
  YearlySummary,
} from './types';

type TabId = 'trends' | 'commodities' | 'countries' | 'notes';
type CommoditySort = 'value' | 'spread' | 'low_tax';

function formatCompactPhp(val: number): string {
  if (val >= 1e12) return `₱${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `₱${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `₱${(val / 1e6).toFixed(1)}M`;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(val);
}

function formatNumber(val: number): string {
  return new Intl.NumberFormat('en-US').format(val);
}

function formatUnitPrice(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return val >= 100
    ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val)
    : val.toFixed(4);
}

export default function App() {
  const [manifest, setManifest] = useState<CustomsManifest | null>(null);
  const [yearly, setYearly] = useState<YearlySummary[]>([]);
  const [countries, setCountries] = useState<CountrySummary[]>([]);
  const [commodities, setCommodities] = useState<CommoditySummary[]>([]);
  const [ports, setPorts] = useState<PortSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('trends');
  const [commodityQuery, setCommodityQuery] = useState('');
  const [commoditySort, setCommoditySort] = useState<CommoditySort>('value');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [mRes, yRes, coRes, cmRes, pRes] = await Promise.all([
          fetch('/data/manifest.json'),
          fetch('/data/yearly_summary.json'),
          fetch('/data/top_countries.json'),
          fetch('/data/top_commodities.json'),
          fetch('/data/top_ports.json'),
        ]);
        if (!mRes.ok || !yRes.ok || !coRes.ok || !cmRes.ok || !pRes.ok) {
          throw new Error('Aggregated customs data files not found.');
        }
        const [mData, yData, coData, cmData, pData] = await Promise.all([
          mRes.json() as Promise<CustomsManifest>,
          yRes.json() as Promise<YearlySummary[]>,
          coRes.json() as Promise<CountrySummary[]>,
          cmRes.json() as Promise<CommoditySummary[]>,
          pRes.json() as Promise<PortSummary[]>,
        ]);
        if (!cancelled) {
          setManifest(mData);
          setYearly(yData);
          setCountries(coData);
          setCommodities(cmData);
          setPorts(pData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load customs data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const totals = useMemo(() => {
    return yearly.reduce(
      (acc, y) => ({
        shipments: acc.shipments + y.shipments,
        dutiablePhp: acc.dutiablePhp + y.total_dutiable_php,
        dutiesTaxesPhp: acc.dutiesTaxesPhp + y.total_duties_taxes_php,
        finesPhp: acc.finesPhp + y.total_fines_php,
      }),
      { shipments: 0, dutiablePhp: 0, dutiesTaxesPhp: 0, finesPhp: 0 }
    );
  }, [yearly]);

  const filteredCommodities = useMemo(() => {
    const q = commodityQuery.trim().toLowerCase();
    const list = q
      ? commodities.filter(
          (c) =>
            c.hs_code.toLowerCase().includes(q) ||
            (c.sample_description ?? '').toLowerCase().includes(q)
        )
      : [...commodities];

    if (commoditySort === 'spread') {
      list.sort((a, b) => {
        const ra =
          a.p95_unit_price && a.median_unit_price && a.median_unit_price > 0
            ? a.p95_unit_price / a.median_unit_price
            : 0;
        const rb =
          b.p95_unit_price && b.median_unit_price && b.median_unit_price > 0
            ? b.p95_unit_price / b.median_unit_price
            : 0;
        return rb - ra;
      });
    } else if (commoditySort === 'low_tax') {
      list.sort((a, b) => {
        const ta = a.total_dutiable_php > 0 ? a.total_duties_taxes_php / a.total_dutiable_php : 1;
        const tb = b.total_dutiable_php > 0 ? b.total_duties_taxes_php / b.total_dutiable_php : 1;
        return ta - tb;
      });
    }
    return list;
  }, [commodities, commodityQuery, commoditySort]);

  const dataInsights = useMemo(() => {
    const highSpread = [...commodities]
      .map((c) => ({
        ...c,
        spreadRatio:
          c.p95_unit_price && c.median_unit_price && c.median_unit_price > 0
            ? c.p95_unit_price / c.median_unit_price
            : 0,
      }))
      .filter((c) => c.spreadRatio >= 10)
      .sort((a, b) => b.spreadRatio - a.spreadRatio)
      .slice(0, 15);

    const lowEffectiveTax = [...commodities]
      .map((c) => ({
        ...c,
        effTaxPct:
          c.total_dutiable_php > 0
            ? (c.total_duties_taxes_php / c.total_dutiable_php) * 100
            : 0,
      }))
      .filter((c) => c.effTaxPct < 2)
      .sort((a, b) => b.total_dutiable_php - a.total_dutiable_php)
      .slice(0, 15);

    const unspecifiedPort = ports.find((p) => p.port === 'UNSPECIFIED');
    const unspecifiedPortPct =
      unspecifiedPort && totals.dutiablePhp > 0
        ? (unspecifiedPort.total_dutiable_php / totals.dutiablePhp) * 100
        : 0;

    const zeroFineYears = yearly.filter((y) => y.total_fines_php === 0).map((y) => y.year);

    return {
      highSpread,
      lowEffectiveTax,
      unspecifiedPortPct,
      zeroFineYears,
    };
  }, [commodities, ports, totals.dutiablePhp, yearly]);

  return (
    <div className="min-h-svh flex flex-col bg-ed-paper font-sans-ed text-ed-ink antialiased">
      {/* Global Masthead */}
      <header className="bg-ed-paper border-b-2 border-b-ed-ink">
        {/* Tier 1: PhaseBanner */}
        <div className="bg-ed-navy-2 text-white">
          <div className="mx-auto w-full max-w-page px-4 md:px-6 xl:px-8 py-2 text-[13px] max-md:text-[12px] flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center border border-white bg-white px-2 py-[2px] font-mono-ed text-[10px] font-semibold uppercase tracking-[0.14em] text-ed-navy-2 whitespace-nowrap">
              Open Data
            </span>
            <p className="text-white/95">
              Community-built civic data project for Philippine public transparency.
              <a
                href="https://about.bettergov.ph/projects"
                target="_blank"
                rel="noreferrer"
                className="ml-2 inline-block whitespace-nowrap bg-ed-navy-ink px-2 py-0.5 font-semibold text-white no-underline hover:underline"
              >
                BetterGov.ph Projects
              </a>
            </p>
          </div>
        </div>

        {/* Tier 2: Logo & Utility Row */}
        <div className="mx-auto w-full max-w-page px-4 md:px-6 xl:px-8 py-5 max-md:py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <a
              href="/"
              className="inline-flex items-center gap-3 font-serif-ed text-xl font-bold tracking-[-0.02em] text-ed-ink no-underline hover:text-ed-navy transition-colors"
            >
              <img
                src="/logo.png"
                alt="Open Customs Explorer logo"
                className="h-11 w-11 object-contain max-md:h-9 max-md:w-9"
              />
              <span>
                BETTERGOV<span className="text-ed-navy">.PH</span>
              </span>
            </a>
            <span className="hidden xl:block border-l border-ed-rule pl-6 font-mono-ed text-[10px] uppercase leading-tight tracking-[0.16em] text-ed-ink-3 max-w-[300px]">
              Open Customs Explorer · Bureau of Customs e2m Archive
            </span>
          </div>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-3">
            <a
              href="https://huggingface.co/datasets/bettergovph/open-customs-data"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 border border-ed-navy bg-transparent px-3.5 font-sans-ed text-xs font-medium text-ed-navy no-underline transition-colors hover:bg-ed-navy hover:text-white"
            >
              Hugging Face Dataset
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href="https://data.bettergov.ph/datasets/open-customs-data"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 border border-ed-navy bg-ed-navy px-3.5 font-sans-ed text-xs font-medium text-white no-underline transition-colors hover:bg-ed-navy-2 hover:border-ed-navy-2"
            >
              Open Data Portal
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </nav>
        </div>
      </header>

      {/* PageMasthead */}
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-12 max-md:py-7">
        <div className="mx-auto w-full max-w-page px-4 md:px-6 xl:px-8">
          <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
            Philippine Bureau of Customs (e2m) · 2012–2025
          </p>
          <h1 className="mt-2 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] text-ed-ink max-md:text-[26px]">
            Open Customs Explorer
          </h1>
          <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
            Search and inspect Philippine import transactions, duties collected, HS code
            unit-price spreads, origin countries, and ports of entry from BetterGov.ph&apos;s
            public customs dataset.
          </p>

          {/* Headline Stats */}
          {!loading && !error && (
            <dl className="mt-8 grid grid-cols-4 border-y border-ed-ink bg-white divide-x divide-ed-rule max-lg:grid-cols-2 max-lg:divide-y max-sm:grid-cols-1">
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Import Transactions
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-ink max-md:text-[26px]">
                  {formatNumber(totals.shipments)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  {yearly[0]?.year}–{yearly[yearly.length - 1]?.year} combined
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Total Dutiable Value
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-ink max-md:text-[26px]">
                  {formatCompactPhp(totals.dutiablePhp)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  Declared PHP customs value
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Duties &amp; Taxes
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-navy max-md:text-[26px]">
                  {formatCompactPhp(totals.dutiesTaxesPhp)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  Duties, VAT, and excise collected
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Fines &amp; Penalties
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-red-ink max-md:text-[26px]">
                  {formatCompactPhp(totals.finesPhp)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  Recorded customs penalties
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      <main className="grow bg-ed-paper py-10 max-md:py-6">
        <div className="mx-auto w-full max-w-page px-4 md:px-6 xl:px-8 space-y-10">
          {/* Notice Panel */}
          {manifest && (
            <div
              role="status"
              className="border-l-4 border-ed-navy bg-ed-paper-2 px-6 py-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
                  Dataset Sync Status
                </p>
                <p className="mt-1 font-sans-ed text-sm text-ed-ink-2">
                  Synced from <strong className="text-ed-ink">{manifest.dataset}</strong> ·{' '}
                  <span className="tabular-nums font-medium text-ed-ink">
                    {formatNumber(manifest.total_rows)}
                  </span>{' '}
                  transactions aggregated
                </p>
              </div>
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-3 tabular-nums">
                SHA {manifest.sha.slice(0, 8)} · Updated{' '}
                {new Date(manifest.aggregated_at).toLocaleDateString('en-PH')}
              </span>
            </div>
          )}

          {loading ? (
            <div className="border border-ed-rule bg-ed-paper-2 p-10 text-center font-sans-ed text-sm text-ed-ink-2">
              Loading Philippine customs records...
            </div>
          ) : error ? (
            <div className="border-l-4 border-ed-red bg-ed-paper-2 p-6 font-sans-ed text-sm text-ed-red-ink">
              {error}
            </div>
          ) : (
            <>
              {/* Square Segmented Navigation Tabs */}
              <div
                role="tablist"
                aria-label="Customs data views"
                className="flex flex-wrap border-b border-ed-ink"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'trends'}
                  onClick={() => setActiveTab('trends')}
                  className={`cursor-pointer px-5 py-3 font-serif-ed text-sm font-semibold transition-colors border-t border-x -mb-px ${
                    activeTab === 'trends'
                      ? 'border-ed-ink bg-ed-navy text-white'
                      : 'border-transparent bg-transparent text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                  }`}
                >
                  Yearly Trends (2012–2025)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'commodities'}
                  onClick={() => setActiveTab('commodities')}
                  className={`cursor-pointer px-5 py-3 font-serif-ed text-sm font-semibold transition-colors border-t border-x -mb-px ${
                    activeTab === 'commodities'
                      ? 'border-ed-ink bg-ed-navy text-white'
                      : 'border-transparent bg-transparent text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                  }`}
                >
                  HS Codes &amp; Price Dispersion
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'countries'}
                  onClick={() => setActiveTab('countries')}
                  className={`cursor-pointer px-5 py-3 font-serif-ed text-sm font-semibold transition-colors border-t border-x -mb-px ${
                    activeTab === 'countries'
                      ? 'border-ed-ink bg-ed-navy text-white'
                      : 'border-transparent bg-transparent text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                  }`}
                >
                  Origin Countries &amp; Ports
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'notes'}
                  onClick={() => setActiveTab('notes')}
                  className={`cursor-pointer px-5 py-3 font-serif-ed text-sm font-semibold transition-colors border-t border-x -mb-px ${
                    activeTab === 'notes'
                      ? 'border-ed-ink bg-ed-navy text-white'
                      : 'border-transparent bg-transparent text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                  }`}
                >
                  Data Notes &amp; Outliers
                </button>
              </div>

              {/* Tab 1: Yearly Trends */}
              {activeTab === 'trends' && (
                <section aria-label="Yearly Import Trends" className="space-y-10">
                  <YearlyTrendChart data={yearly} />

                  <div>
                    <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1 max-md:mb-3">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Year-by-Year Breakdown
                      </h2>
                      <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3 max-md:w-full max-md:text-xs">
                        Values in Philippine Pesos (PHP)
                      </span>
                    </div>

                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">Year</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                            <th className="px-4 py-3 text-right">Duties &amp; Taxes</th>
                            <th className="px-4 py-3 text-right">Fines</th>
                            <th className="px-4 py-3 text-right">HS Codes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {yearly.map((y) => (
                            <tr key={y.year} className="hover:bg-ed-paper-2/60 transition-colors">
                              <td className="px-4 py-3 font-mono-ed text-xs font-medium text-ed-ink tabular-nums">
                                {y.year}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(y.shipments)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatCompactPhp(y.total_dutiable_php)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-navy">
                                {formatCompactPhp(y.total_duties_taxes_php)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-red-ink">
                                {formatCompactPhp(y.total_fines_php)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(y.unique_hs_codes)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}

              {/* Tab 2: HS Codes & Price Dispersion */}
              {activeTab === 'commodities' && (
                <section aria-label="HS Codes and Price Dispersion" className="space-y-6">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                      Top 120 HS Codes &amp; Unit-Price Spread
                    </h2>
                    <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                      Showing {filteredCommodities.length} of {commodities.length} HS codes
                    </span>
                  </div>

                  {/* Square-cornered Search + Sort Bar */}
                  <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-ed-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={commodityQuery}
                        onChange={(e) => setCommodityQuery(e.target.value)}
                        placeholder="Try: RICE or 27090010000"
                        aria-label="Filter HS codes by code or goods description"
                        className="h-11 w-full border-[1.5px] border-ed-navy bg-white pl-10 pr-4 font-sans-ed text-sm text-ed-ink placeholder:italic placeholder:text-ed-ink-4 focus:outline-none focus:ring-2 focus:ring-ed-navy/20"
                      />
                    </div>

                    <div className="inline-flex border border-ed-ink shrink-0">
                      <button
                        type="button"
                        onClick={() => setCommoditySort('value')}
                        className={`cursor-pointer h-11 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] transition-colors ${
                          commoditySort === 'value'
                            ? 'bg-ed-navy text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
                        }`}
                      >
                        Top Value
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommoditySort('spread')}
                        className={`cursor-pointer h-11 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
                          commoditySort === 'spread'
                            ? 'bg-ed-navy text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
                        }`}
                      >
                        Price Spread
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommoditySort('low_tax')}
                        className={`cursor-pointer h-11 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
                          commoditySort === 'low_tax'
                            ? 'bg-ed-navy text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
                        }`}
                      >
                        Low Eff. Tax
                      </button>
                    </div>
                  </div>

                  {filteredCommodities.length > 0 && (
                    <PriceDispersionChart commodities={filteredCommodities} />
                  )}

                  {filteredCommodities.length === 0 ? (
                    <div className="border border-dashed border-ed-rule py-16 text-center font-sans-ed text-sm text-ed-ink-2">
                      No HS codes match &ldquo;{commodityQuery}&rdquo;.{' '}
                      <button
                        type="button"
                        onClick={() => setCommodityQuery('')}
                        className="cursor-pointer font-medium text-ed-navy underline underline-offset-2 hover:text-ed-red"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">HS Code</th>
                            <th className="px-4 py-3">Sample Description</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                            <th className="px-4 py-3 text-right">P05 Unit</th>
                            <th className="px-4 py-3 text-right">Median Unit</th>
                            <th className="px-4 py-3 text-right">P95 Unit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {filteredCommodities.map((c) => (
                            <tr
                              key={c.hs_code}
                              className="hover:bg-ed-paper-2/60 transition-colors"
                            >
                              <td className="px-4 py-3 font-mono-ed text-xs font-medium text-ed-navy">
                                {c.hs_code}
                              </td>
                              <td
                                className="px-4 py-3 max-w-xs truncate text-ed-ink-2"
                                title={c.sample_description ?? ''}
                              >
                                {c.sample_description || '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(c.shipments)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatCompactPhp(c.total_dutiable_php)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-3">
                                {formatUnitPrice(c.p05_unit_price)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatUnitPrice(c.median_unit_price)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-red-ink">
                                {formatUnitPrice(c.p95_unit_price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* Tab 3: Origin Countries & Ports */}
              {activeTab === 'countries' && (
                <section
                  aria-label="Origin Countries and Ports of Entry"
                  className="space-y-10"
                >
                  <CountriesAndPortsCharts
                    countries={countries}
                    ports={ports}
                    totalDutiablePhp={totals.dutiablePhp}
                  />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                  <div>
                    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Top 30 Origin Countries
                      </h2>
                      <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                        Ranked by dutiable value
                      </span>
                    </div>
                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">Country</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {countries.map((co) => (
                            <tr
                              key={co.country_origin}
                              className="hover:bg-ed-paper-2/60 transition-colors"
                            >
                              <td className="px-4 py-2.5 font-mono-ed text-xs font-medium text-ed-ink">
                                {co.country_origin}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(co.shipments)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatCompactPhp(co.total_dutiable_php)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Top 25 BOC Ports of Entry
                      </h2>
                      <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                        Ranked by dutiable value
                      </span>
                    </div>
                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">Port</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {ports.map((p) => (
                            <tr
                              key={p.port}
                              className="hover:bg-ed-paper-2/60 transition-colors"
                            >
                              <td className="px-4 py-2.5 font-sans-ed text-xs font-medium text-ed-ink">
                                {p.port}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(p.shipments)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatCompactPhp(p.total_dutiable_php)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  </div>
                </section>
              )}

              {/* Tab 4: Data Notes & Outliers */}
              {activeTab === 'notes' && (
                <section aria-label="Data Notes and Statistical Outliers" className="space-y-10">
                  {/* Methodology Notice */}
                  <div className="border-l-4 border-ed-navy bg-ed-paper-2 p-6 max-md:p-5">
                    <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
                      Methodology &amp; Interpretation
                    </p>
                    <h2 className="mt-1 font-serif-ed text-[22px] font-semibold text-ed-ink">
                      Statistical Outliers Are Signals for Review — Not Proof of Wrongdoing
                    </h2>
                    <p className="mt-2 font-sans-ed text-sm leading-relaxed text-ed-ink-2 max-w-3xl">
                      Wide unit-price spreads or low effective tax rates can occur for legitimate
                      reasons—such as broad HS categories grouping items of different sizes, mixed
                      units of measure (e.g., kilograms vs. pieces), or statutory tariff
                      exemptions. These views help researchers prioritize which records to inspect
                      more closely.
                    </p>
                  </div>

                  {/* Source Data Completeness */}
                  <div>
                    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Source Data Completeness Notes
                      </h2>
                      <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                        Observed directly in BOC e2m records
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="border border-ed-rule bg-white p-6">
                        <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                          Missing Port Metadata
                        </p>
                        <p className="mt-2 font-serif-ed text-[32px] font-bold tabular-nums text-ed-ink">
                          {dataInsights.unspecifiedPortPct.toFixed(1)}%
                        </p>
                        <p className="mt-1.5 font-sans-ed text-sm text-ed-ink-2">
                          Share of total dutiable value where the{' '}
                          <code className="font-mono-ed text-xs bg-ed-paper-2 px-1.5 py-0.5">
                            port
                          </code>{' '}
                          field is blank or unspecified in the source records.
                        </p>
                      </div>

                      <div className="border border-ed-rule bg-white p-6">
                        <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                          Years With ₱0 Recorded Fines
                        </p>
                        <p className="mt-2 font-serif-ed text-[32px] font-bold tabular-nums text-ed-ink">
                          {dataInsights.zeroFineYears.length} of {yearly.length} years
                        </p>
                        <p className="mt-1.5 font-sans-ed text-sm text-ed-ink-2">
                          Recorded penalties appear only in 2014–2017; years{' '}
                          <span className="font-mono-ed text-xs text-ed-ink">
                            {dataInsights.zeroFineYears.join(', ')}
                          </span>{' '}
                          report ₱0 in the public e2m extract.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Outlier Tables */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    <div>
                      <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                          Wide Unit-Price Spread (≥ 10×)
                        </h2>
                        <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                          Ranked by P95 / Median ratio
                        </span>
                      </div>
                      <div className="overflow-x-auto border-y border-ed-ink">
                        <table className="w-full text-left font-sans-ed text-sm">
                          <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                            <tr>
                              <th className="px-4 py-3">HS Code</th>
                              <th className="px-4 py-3">Description</th>
                              <th className="px-4 py-3 text-right">Median</th>
                              <th className="px-4 py-3 text-right">P95</th>
                              <th className="px-4 py-3 text-right">Spread</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ed-rule">
                            {dataInsights.highSpread.map((c) => (
                              <tr key={c.hs_code} className="hover:bg-ed-paper-2/60">
                                <td className="px-4 py-2.5 font-mono-ed text-xs font-medium text-ed-navy">
                                  {c.hs_code}
                                </td>
                                <td
                                  className="px-4 py-2.5 max-w-[180px] truncate text-xs text-ed-ink-2"
                                  title={c.sample_description ?? ''}
                                >
                                  {c.sample_description || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums">
                                  {formatUnitPrice(c.median_unit_price)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums">
                                  {formatUnitPrice(c.p95_unit_price)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-red-ink">
                                  {c.spreadRatio >= 100
                                    ? `${Math.round(c.spreadRatio).toLocaleString()}×`
                                    : `${c.spreadRatio.toFixed(1)}×`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                          Low Effective Tax Rate (&lt; 2%)
                        </h2>
                        <span className="md:ml-auto font-sans-ed text-[13px] text-ed-ink-3">
                          Duties &amp; Taxes / Dutiable Value
                        </span>
                      </div>
                      <div className="overflow-x-auto border-y border-ed-ink">
                        <table className="w-full text-left font-sans-ed text-sm">
                          <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                            <tr>
                              <th className="px-4 py-3">HS Code</th>
                              <th className="px-4 py-3">Description</th>
                              <th className="px-4 py-3 text-right">Dutiable</th>
                              <th className="px-4 py-3 text-right">Eff. Tax</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ed-rule">
                            {dataInsights.lowEffectiveTax.map((c) => (
                              <tr key={c.hs_code} className="hover:bg-ed-paper-2/60">
                                <td className="px-4 py-2.5 font-mono-ed text-xs font-medium text-ed-navy">
                                  {c.hs_code}
                                </td>
                                <td
                                  className="px-4 py-2.5 max-w-[180px] truncate text-xs text-ed-ink-2"
                                  title={c.sample_description ?? ''}
                                >
                                  {c.sample_description || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums">
                                  {formatCompactPhp(c.total_dutiable_php)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-navy">
                                  {c.effTaxPct.toFixed(2)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      {/* Editorial Navy-Ink Footer */}
      <footer className="mt-20 bg-ed-navy-ink pb-7 pt-[60px] font-sans-ed text-[13px] text-white/75 max-md:mt-12 max-md:pb-6 max-md:pt-10">
        <div className="mx-auto w-full max-w-page px-4 md:px-6 xl:px-8">
          <div className="grid grid-cols-[2fr_1fr_1fr] gap-10 border-b border-white/10 pb-12 max-md:grid-cols-1 max-md:gap-7 max-md:pb-8">
            <div>
              <p className="font-serif-ed text-xl font-bold tracking-[-0.02em] text-white">
                BETTERGOV.PH
              </p>
              <p className="mt-3 max-w-[360px] text-white/70 leading-relaxed">
                Open Customs Explorer is an independent civic-tech tool making Philippine Bureau
                of Customs import records searchable and understandable for citizens, journalists,
                and researchers.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center border border-white/25 px-2 py-[3px] font-mono-ed text-[10px] uppercase tracking-[0.14em] text-white/75">
                  Open Source
                </span>
                <span className="inline-flex items-center border border-white/25 px-2 py-[3px] font-mono-ed text-[10px] uppercase tracking-[0.14em] text-white/75">
                  2012–2025 Archive
                </span>
              </div>
            </div>

            <div>
              <h3 className="mb-[18px] font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-white">
                Data Sources
              </h3>
              <ul className="space-y-2.5">
                <li>
                  <a
                    href="https://huggingface.co/datasets/bettergovph/open-customs-data"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-white/80 no-underline hover:text-white hover:underline"
                  >
                    Hugging Face Dataset
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://data.bettergov.ph/datasets/open-customs-data"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-white/80 no-underline hover:text-white hover:underline"
                  >
                    BetterGov Open Data
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-[18px] font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-white">
                Ecosystem
              </h3>
              <ul className="space-y-2.5">
                <li>
                  <a
                    href="https://about.bettergov.ph/projects"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-white/80 no-underline hover:text-white hover:underline"
                  >
                    BetterGov Projects
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/melmarj0nes23/customs-explorer"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-white/80 no-underline hover:text-white hover:underline"
                  >
                    Source Repository
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 font-mono-ed text-[11px] uppercase tracking-[0.1em] text-white/70 max-md:text-[10px]">
            MIT · BetterGov.ph Community Contribution · Bureau of Customs e2m Public Data
          </div>
        </div>
      </footer>
    </div>
  );
}
