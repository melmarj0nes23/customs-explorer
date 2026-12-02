import { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  BarChart3,
  Database,
  ExternalLink,
  Globe2,
  PackageSearch,
  RefreshCw,
  Search,
  TrendingUp,
} from 'lucide-react';
import type {
  CommoditySummary,
  CountrySummary,
  CustomsManifest,
  PortSummary,
  YearlySummary,
} from './types';

type TabId = 'trends' | 'commodities' | 'countries';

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
          throw new Error('Aggregated customs data files not found yet.');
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

  const maxYearlyDutiable = useMemo(
    () => Math.max(1, ...yearly.map((y) => y.total_dutiable_php)),
    [yearly]
  );

  const filteredCommodities = useMemo(() => {
    const q = commodityQuery.trim().toLowerCase();
    if (!q) return commodities;
    return commodities.filter(
      (c) =>
        c.hs_code.toLowerCase().includes(q) ||
        (c.sample_description ?? '').toLowerCase().includes(q)
    );
  }, [commodities, commodityQuery]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <span>BetterGov.ph Open Data Explorer</span>
              <span aria-hidden="true">•</span>
              <span>Bureau of Customs (e2m)</span>
            </div>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Anchor className="w-7 h-7 text-sky-400 shrink-0" aria-hidden="true" />
              Open Customs Explorer
            </h1>
            <p className="mt-1 text-sm text-slate-300 max-w-2xl">
              Explore Philippine Bureau of Customs import transactions (2012–2025): trade value,
              duties &amp; taxes, HS code price dispersion, origin countries, and ports of entry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href="https://huggingface.co/datasets/bettergovph/open-customs-data"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium transition"
            >
              Hugging Face Dataset
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href="https://data.bettergov.ph/datasets/open-customs-data"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium transition"
            >
              BetterGov Open Data
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {manifest && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                Live dataset synced from <strong>{manifest.dataset}</strong> •{' '}
                <strong>{formatNumber(manifest.total_rows)}</strong> total transactions aggregated
              </span>
            </span>
            <span className="font-mono text-emerald-800">
              SHA: {manifest.sha.slice(0, 8)} • Updated:{' '}
              {new Date(manifest.aggregated_at).toLocaleDateString()}
            </span>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading aggregated Philippine customs data...
          </div>
        ) : error ? (
          <div className="bg-rose-50 rounded-xl border border-rose-200 p-5 text-sm text-rose-800">
            {error}
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <section aria-label="Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Import Transactions
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {formatNumber(totals.shipments)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {yearly[0]?.year}–{yearly[yearly.length - 1]?.year} combined
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Dutiable Value
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {formatCompactPhp(totals.dutiablePhp)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Declared PHP customs value</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Duties &amp; Taxes
                </p>
                <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                  {formatCompactPhp(totals.dutiesTaxesPhp)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Total duties, VAT &amp; excise</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Fines &amp; Penalties
                </p>
                <p className="mt-1.5 text-2xl font-bold text-amber-700">
                  {formatCompactPhp(totals.finesPhp)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Recorded customs penalties</p>
              </div>
            </section>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab('trends')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'trends'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
                Yearly Trends (2012–2025)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('commodities')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'commodities'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <PackageSearch className="w-4 h-4" aria-hidden="true" />
                HS Codes &amp; Price Dispersion
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('countries')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'countries'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Globe2 className="w-4 h-4" aria-hidden="true" />
                Origin Countries &amp; Ports
              </button>
            </div>

            {/* Tab 1: Yearly Trends */}
            {activeTab === 'trends' && (
              <section className="space-y-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-sky-600" aria-hidden="true" />
                    Annual Dutiable Import Value (PHP)
                  </h2>
                  <div className="mt-4 space-y-2.5">
                    {yearly.map((y) => {
                      const pct = Math.max(2, (y.total_dutiable_php / maxYearlyDutiable) * 100);
                      return (
                        <div key={y.year} className="grid grid-cols-12 items-center gap-3 text-xs">
                          <span className="col-span-2 sm:col-span-1 font-bold text-slate-700">
                            {y.year}
                          </span>
                          <div className="col-span-6 sm:col-span-8 bg-slate-100 rounded-full h-3.5 overflow-hidden">
                            <div
                              className="bg-sky-600 h-full rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="col-span-4 sm:col-span-3 text-right font-semibold text-slate-800">
                            {formatCompactPhp(y.total_dutiable_php)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3">Year</th>
                          <th className="px-4 py-3 text-right">Shipments</th>
                          <th className="px-4 py-3 text-right">Dutiable Value (PHP)</th>
                          <th className="px-4 py-3 text-right">Duties &amp; Taxes (PHP)</th>
                          <th className="px-4 py-3 text-right">Fines (PHP)</th>
                          <th className="px-4 py-3 text-right">HS Codes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {yearly.map((y) => (
                          <tr key={y.year} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-bold text-slate-900">{y.year}</td>
                            <td className="px-4 py-2.5 text-right">{formatNumber(y.shipments)}</td>
                            <td className="px-4 py-2.5 text-right font-medium">
                              {formatCompactPhp(y.total_dutiable_php)}
                            </td>
                            <td className="px-4 py-2.5 text-right text-emerald-700 font-medium">
                              {formatCompactPhp(y.total_duties_taxes_php)}
                            </td>
                            <td className="px-4 py-2.5 text-right text-amber-700">
                              {formatCompactPhp(y.total_fines_php)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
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

            {/* Tab 2: HS Codes & Unit Price Dispersion */}
            {activeTab === 'commodities' && (
              <section className="space-y-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={commodityQuery}
                      onChange={(e) => setCommodityQuery(e.target.value)}
                      placeholder="Filter top 120 HS codes by code or goods description (e.g. PETROLEUM, RICE, MOTOR)..."
                      aria-label="Filter commodities"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  <span className="text-xs text-slate-500">
                    Showing <strong>{filteredCommodities.length}</strong> of {commodities.length}{' '}
                    top HS codes
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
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
                      <tbody className="divide-y divide-slate-100">
                        {filteredCommodities.map((c) => (
                          <tr key={c.hs_code} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-mono font-semibold text-sky-800">
                              {c.hs_code}
                            </td>
                            <td className="px-4 py-2.5 max-w-xs truncate" title={c.sample_description ?? ''}>
                              {c.sample_description || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right">{formatNumber(c.shipments)}</td>
                            <td className="px-4 py-2.5 text-right font-semibold">
                              {formatCompactPhp(c.total_dutiable_php)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                              {formatUnitPrice(c.p05_unit_price)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold">
                              {formatUnitPrice(c.median_unit_price)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                              {formatUnitPrice(c.p95_unit_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* Tab 3: Origin Countries & Ports */}
            {activeTab === 'countries' && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                    <Globe2 className="w-4 h-4 text-sky-700" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-slate-900">Top 30 Origin Countries</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Country</th>
                          <th className="px-4 py-2.5 text-right">Shipments</th>
                          <th className="px-4 py-2.5 text-right">Dutiable Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {countries.map((co) => (
                          <tr key={co.country_origin} className="hover:bg-slate-50">
                            <td className="px-4 py-2 font-semibold">{co.country_origin}</td>
                            <td className="px-4 py-2 text-right">{formatNumber(co.shipments)}</td>
                            <td className="px-4 py-2 text-right font-medium">
                              {formatCompactPhp(co.total_dutiable_php)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                    <Database className="w-4 h-4 text-sky-700" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-slate-900">Top 25 BOC Ports of Entry</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Port</th>
                          <th className="px-4 py-2.5 text-right">Shipments</th>
                          <th className="px-4 py-2.5 text-right">Dutiable Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ports.map((p) => (
                          <tr key={p.port} className="hover:bg-slate-50">
                            <td className="px-4 py-2 font-semibold">{p.port}</td>
                            <td className="px-4 py-2 text-right">{formatNumber(p.shipments)}</td>
                            <td className="px-4 py-2 text-right font-medium">
                              {formatCompactPhp(p.total_dutiable_php)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p>
            Built for <strong>BetterGov.ph</strong> • Hosted on Cloudflare Pages ($0) • Automated
            via GitHub Actions + DuckDB
          </p>
          <p>Source: bettergovph/open-customs-data (Philippine Bureau of Customs e2m)</p>
        </div>
      </footer>
    </div>
  );
}
