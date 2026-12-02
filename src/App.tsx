import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import {
  CommoditySparkline,
  CountriesAndPortsCharts,
  MiniRowSparkline,
  MultiLineTrendChart,
  PriceDispersionChart,
  QuarterlySeasonalityChart,
  RankedShareChart,
  YearlyTrendChart,
  type LineSeries,
} from './components/CustomsCharts';
import type {
  CommoditySummary,
  CountrySummary,
  CustomsManifest,
  HsChapterSummary,
  PortSummary,
  PreferenceCodeSummary,
  QuarterlySummary,
  YearlySummary,
} from './types';
import {
  downloadCsv,
  formatCompactPhp,
  formatNumber,
  formatUnitPrice,
  getHsChapterLabel,
} from './utils/customsMeta';

type TabId = 'trends' | 'chapters' | 'commodities' | 'countries' | 'notes';
type CommoditySort = 'value' | 'spread' | 'low_tax';

function readInitialUrlState(): { tab: TabId; year: number; q: string } {
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab') as TabId | null;
  const validTabs: TabId[] = ['trends', 'chapters', 'commodities', 'countries', 'notes'];
  const tab = rawTab && validTabs.includes(rawTab) ? rawTab : 'trends';
  const year = Number(params.get('year') || '0') || 0;
  const q = params.get('q') || '';
  return { tab, year, q };
}

async function fetchOptionalJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    if (!res.ok) return fallback;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const initial = useMemo(() => readInitialUrlState(), []);

  const [manifest, setManifest] = useState<CustomsManifest | null>(null);
  const [yearly, setYearly] = useState<YearlySummary[]>([]);
  const [quarterly, setQuarterly] = useState<QuarterlySummary[]>([]);
  const [chapters, setChapters] = useState<HsChapterSummary[]>([]);
  const [preferences, setPreferences] = useState<PreferenceCodeSummary[]>([]);
  const [countries, setCountries] = useState<CountrySummary[]>([]);
  const [commodities, setCommodities] = useState<CommoditySummary[]>([]);
  const [ports, setPorts] = useState<PortSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>(initial.tab);
  const [selectedYear, setSelectedYear] = useState<number>(initial.year);
  const [commodityQuery, setCommodityQuery] = useState(initial.q);
  const [commoditySort, setCommoditySort] = useState<CommoditySort>('value');
  const [selectedCommodity, setSelectedCommodity] = useState<CommoditySummary | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeTab !== 'trends') params.set('tab', activeTab);
    if (selectedYear > 0) params.set('year', String(selectedYear));
    if (commodityQuery.trim()) params.set('q', commodityQuery.trim());
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [activeTab, selectedYear, commodityQuery]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedCommodity(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [mRes, yRes, coRes, cmRes, pRes, qData, chData, prefData] = await Promise.all([
          fetch('/data/manifest.json'),
          fetch('/data/yearly_summary.json'),
          fetch('/data/top_countries.json'),
          fetch('/data/top_commodities.json'),
          fetch('/data/top_ports.json'),
          fetchOptionalJson<QuarterlySummary[]>('/data/quarterly_summary.json', []),
          fetchOptionalJson<HsChapterSummary[]>('/data/hs_chapters.json', []),
          fetchOptionalJson<PreferenceCodeSummary[]>('/data/preference_codes.json', []),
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
          setQuarterly(qData);
          setChapters(chData);
          setPreferences(prefData);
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

  const allTotals = useMemo(() => {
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

  const activeHeadline = useMemo(() => {
    if (selectedYear === 0) {
      return { ...allTotals, yoyDutiablePct: null as number | null };
    }
    const idx = yearly.findIndex((y) => y.year === selectedYear);
    const cur = yearly[idx];
    if (!cur) return { ...allTotals, yoyDutiablePct: null as number | null };
    const prev = idx > 0 ? yearly[idx - 1] : null;
    const yoy =
      prev && prev.total_dutiable_php > 0
        ? ((cur.total_dutiable_php - prev.total_dutiable_php) / prev.total_dutiable_php) * 100
        : null;
    return {
      shipments: cur.shipments,
      dutiablePhp: cur.total_dutiable_php,
      dutiesTaxesPhp: cur.total_duties_taxes_php,
      finesPhp: cur.total_fines_php,
      yoyDutiablePct: yoy,
    };
  }, [selectedYear, yearly, allTotals]);

  const activeCountries = useMemo(() => {
    const hasYearRows = countries.some((c) => typeof c.year === 'number');
    if (!hasYearRows) return countries;
    return countries.filter((c) => (c.year ?? 0) === selectedYear);
  }, [countries, selectedYear]);

  const activePorts = useMemo(() => {
    const hasYearRows = ports.some((p) => typeof p.year === 'number');
    if (!hasYearRows) return ports;
    return ports.filter((p) => (p.year ?? 0) === selectedYear);
  }, [ports, selectedYear]);

  const activeChapters = useMemo(() => {
    if (chapters.length === 0) {
      // Fallback: derive chapters from top 120 commodities if v2 hs_chapters.json not yet synced
      const map = new Map<string, HsChapterSummary>();
      commodities.forEach((c) => {
        const ch = (c.hs_chapter || c.hs_code.slice(0, 2)).padStart(2, '0');
        const prev = map.get(ch) ?? {
          year: 0,
          hs_chapter: ch,
          shipments: 0,
          total_dutiable_php: 0,
          total_duties_taxes_php: 0,
        };
        prev.shipments += c.shipments;
        prev.total_dutiable_php += c.total_dutiable_php;
        prev.total_duties_taxes_php += c.total_duties_taxes_php;
        map.set(ch, prev);
      });
      return Array.from(map.values()).sort((a, b) => b.total_dutiable_php - a.total_dutiable_php);
    }
    const exact = chapters.filter((c) => c.year === selectedYear);
    return exact.length > 0 ? exact : chapters.filter((c) => c.year === 0);
  }, [chapters, commodities, selectedYear]);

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

    const unspecifiedPort = activePorts.find((p) => p.port === 'UNSPECIFIED');
    const unspecifiedPortPct =
      unspecifiedPort && activeHeadline.dutiablePhp > 0
        ? (unspecifiedPort.total_dutiable_php / activeHeadline.dutiablePhp) * 100
        : 0;

    const zeroFineYears = yearly.filter((y) => y.total_fines_php === 0).map((y) => y.year);

    return {
      highSpread,
      lowEffectiveTax,
      unspecifiedPortPct,
      zeroFineYears,
    };
  }, [commodities, activePorts, activeHeadline.dutiablePhp, yearly]);

  const allYearsList = useMemo(() => yearly.map((y) => y.year), [yearly]);

  const chapterLineSeries: LineSeries[] = useMemo(() => {
    const top5 = chapters.filter((c) => c.year === 0).slice(0, 5);
    return top5.map((ch) => {
      const valuesByYear: Record<number, number> = {};
      chapters
        .filter((r) => r.hs_chapter === ch.hs_chapter && r.year > 0)
        .forEach((r) => {
          valuesByYear[r.year] = r.total_dutiable_php;
        });
      return {
        id: ch.hs_chapter,
        label: `Ch. ${ch.hs_chapter}: ${getHsChapterLabel(ch.hs_chapter)}`,
        valuesByYear,
      };
    });
  }, [chapters]);

  const commodityLineSeries: LineSeries[] = useMemo(() => {
    return filteredCommodities
      .filter((c) => c.yearly_trend && c.yearly_trend.length > 0)
      .slice(0, 5)
      .map((c) => {
        const valuesByYear: Record<number, number> = {};
        (c.yearly_trend ?? []).forEach((pt) => {
          valuesByYear[pt.year] = pt.total_dutiable_php;
        });
        return {
          id: c.hs_code,
          label: `${c.hs_code}: ${(c.sample_description ?? '').slice(0, 24)}`,
          valuesByYear,
        };
      });
  }, [filteredCommodities]);

  const countryLineSeries: LineSeries[] = useMemo(() => {
    const top5 = countries.filter((c) => (c.year ?? 0) === 0).slice(0, 5);
    return top5.map((co) => {
      const valuesByYear: Record<number, number> = {};
      countries
        .filter((r) => r.country_origin === co.country_origin && (r.year ?? 0) > 0)
        .forEach((r) => {
          if (r.year) valuesByYear[r.year] = r.total_dutiable_php;
        });
      return {
        id: co.country_origin,
        label: co.country_origin,
        valuesByYear,
      };
    });
  }, [countries]);

  const finesLineSeries: LineSeries[] = useMemo(() => {
    if (yearly.length === 0) return [];
    const valuesByYear: Record<number, number> = {};
    yearly.forEach((y) => {
      valuesByYear[y.year] = y.total_fines_php;
    });
    return [{ id: 'fines', label: 'Recorded Fines & Penalties (PHP)', valuesByYear }];
  }, [yearly]);

  return (
    <div className="min-h-svh flex flex-col bg-ed-paper font-sans-ed text-ed-ink antialiased">
      {/* Global Masthead */}
      <header className="bg-ed-paper border-b-2 border-b-ed-ink">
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
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
                Philippine Bureau of Customs (e2m) · 2012–2025
              </p>
              <h1 className="mt-2 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] text-ed-ink max-md:text-[26px]">
                Open Customs Explorer
              </h1>
              <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
                Search and inspect Philippine import transactions, duties collected, HS chapters,
                unit-price spreads, origin countries, and ports of entry.
              </p>
            </div>

            {/* Global Year Selector */}
            {yearly.length > 0 && (
              <div className="shrink-0 max-sm:w-full">
                <label
                  htmlFor="global-year-select"
                  className="block font-mono-ed text-[10px] font-medium uppercase tracking-[0.14em] text-ed-ink-3 mb-1.5"
                >
                  Filter Period
                </label>
                <select
                  id="global-year-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="h-11 max-sm:w-full border border-ed-ink bg-white px-4 font-mono-ed text-xs font-medium text-ed-ink focus:outline-none focus:ring-2 focus:ring-ed-navy/20"
                >
                  <option value={0}>All Years (2012–2025)</option>
                  {[...yearly].reverse().map((y) => (
                    <option key={y.year} value={y.year}>
                      CY {y.year}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Headline Stats */}
          {!loading && !error && (
            <dl className="mt-8 grid grid-cols-4 border-y border-ed-ink bg-white divide-x divide-ed-rule max-lg:grid-cols-2 max-lg:divide-y max-sm:grid-cols-1 max-sm:divide-x-0">
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Import Transactions
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-ink max-md:text-[26px]">
                  {formatNumber(activeHeadline.shipments)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  {selectedYear > 0
                    ? `Calendar Year ${selectedYear}`
                    : `${yearly[0]?.year}–${yearly[yearly.length - 1]?.year} combined`}
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Total Dutiable Value
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-ink max-md:text-[26px]">
                  {formatCompactPhp(activeHeadline.dutiablePhp)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  {activeHeadline.yoyDutiablePct !== null ? (
                    <span
                      className={`font-mono-ed font-medium ${
                        activeHeadline.yoyDutiablePct >= 0 ? 'text-ed-navy' : 'text-ed-red-ink'
                      }`}
                    >
                      {activeHeadline.yoyDutiablePct >= 0 ? '+' : ''}
                      {activeHeadline.yoyDutiablePct.toFixed(1)}% YoY
                    </span>
                  ) : (
                    'Declared PHP customs value'
                  )}
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Duties &amp; Taxes
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-navy max-md:text-[26px]">
                  {formatCompactPhp(activeHeadline.dutiesTaxesPhp)}
                </dd>
                <dd className="mt-1.5 font-sans-ed text-xs text-ed-ink-3">
                  {activeHeadline.dutiablePhp > 0
                    ? `${((activeHeadline.dutiesTaxesPhp / activeHeadline.dutiablePhp) * 100).toFixed(1)}% effective rate`
                    : 'Duties, VAT, and excise'}
                </dd>
              </div>
              <div className="p-5">
                <dt className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  Fines &amp; Penalties
                </dt>
                <dd className="mt-2 font-serif-ed text-[32px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ed-red-ink max-md:text-[26px]">
                  {formatCompactPhp(activeHeadline.finesPhp)}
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
                className="flex flex-wrap border-b border-ed-ink max-sm:grid max-sm:grid-cols-2 max-sm:gap-1.5 max-sm:border-b-0"
              >
                {(
                  [
                    ['trends', 'Yearly Trends & Tax Mix'],
                    ['chapters', 'HS Chapters & Agreements'],
                    ['commodities', 'HS Codes & Price Spread'],
                    ['countries', 'Origin Countries & Ports'],
                    ['notes', 'Data Notes & Outliers'],
                  ] as [TabId, string][]
                ).map(([id, label], idx, arr) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === id}
                    onClick={() => setActiveTab(id)}
                    className={`cursor-pointer px-5 py-3 max-sm:px-3 max-sm:py-2.5 max-sm:text-xs font-serif-ed text-sm font-semibold transition-colors border-t border-x sm:-mb-px max-sm:border ${
                      idx === arr.length - 1 ? 'max-sm:col-span-2' : ''
                    } ${
                      activeTab === id
                        ? 'border-ed-ink bg-ed-navy text-white'
                        : 'border-transparent max-sm:border-ed-rule bg-transparent text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Yearly Trends & Tax Mix */}
              {activeTab === 'trends' && (
                <section aria-label="Yearly Import Trends" className="space-y-10">
                  <YearlyTrendChart data={yearly} />

                  <QuarterlySeasonalityChart data={quarterly} selectedYear={selectedYear} />

                  <div>
                    <div className="mb-5 flex flex-wrap items-center gap-4 max-md:mb-3">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Year-by-Year Breakdown
                      </h2>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            'boc-yearly-summary.csv',
                            yearly as unknown as Record<string, unknown>[]
                          )
                        }
                        className="ml-auto inline-flex items-center gap-1.5 border border-ed-navy px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] text-ed-navy hover:bg-ed-navy hover:text-white transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download CSV
                      </button>
                    </div>

                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">Year</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                            <th className="px-4 py-3 text-right">Duties &amp; Taxes</th>
                            <th className="px-4 py-3 text-right">Eff. Tax</th>
                            <th className="px-4 py-3 text-right">Fines</th>
                            <th className="px-4 py-3 text-right">HS Codes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {yearly.map((y) => {
                            const effTax =
                              y.total_dutiable_php > 0
                                ? (y.total_duties_taxes_php / y.total_dutiable_php) * 100
                                : 0;
                            return (
                              <tr
                                key={y.year}
                                onClick={() => setSelectedYear(y.year)}
                                className={`cursor-pointer hover:bg-ed-paper-2/60 transition-colors ${
                                  selectedYear === y.year ? 'bg-ed-navy-tint/50' : ''
                                }`}
                              >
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
                                <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                  {effTax.toFixed(1)}%
                                </td>
                                <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-red-ink">
                                  {formatCompactPhp(y.total_fines_php)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                  {formatNumber(y.unique_hs_codes)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}

              {/* Tab 2: HS Chapters & Trade Agreements */}
              {activeTab === 'chapters' && (
                <section aria-label="HS Chapters and Trade Agreements" className="space-y-10">
                  {chapterLineSeries.length > 0 && (
                    <MultiLineTrendChart
                      eyebrow="Yearly Trajectory"
                      title="Top 5 HS Chapters Over Time (2012–2025)"
                      subtitle="Dutiable Value (PHP)"
                      years={allYearsList}
                      series={chapterLineSeries}
                    />
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    <RankedShareChart
                      title={`Top 10 HS Chapters (${selectedYear > 0 ? `CY ${selectedYear}` : 'All Years'})`}
                      subtitle="2-Digit Commodity Groups"
                      totalReference={activeHeadline.dutiablePhp}
                      items={activeChapters.map((c) => ({
                        label: `Ch. ${c.hs_chapter}: ${getHsChapterLabel(c.hs_chapter)}`,
                        value: c.total_dutiable_php,
                      }))}
                    />

                    {preferences.length > 0 ? (
                      <RankedShareChart
                        title="Preferential Trade Agreements"
                        subtitle="By preference_code (2012–2025)"
                        totalReference={allTotals.dutiablePhp}
                        items={preferences.map((p) => ({
                          label: p.preference_code,
                          value: p.total_dutiable_php,
                        }))}
                      />
                    ) : (
                      <div className="border border-ed-rule bg-ed-paper-2 p-6 flex flex-col justify-center">
                        <p className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-ed-navy">
                          FTA Breakdown Pending Next Sync
                        </p>
                        <p className="mt-2 font-sans-ed text-sm text-ed-ink-2">
                          Preferential trade agreement totals (e.g., AFTA, ACFTA, JPEPA) populate
                          automatically on the next weekly DuckDB sync.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-5 flex flex-wrap items-center gap-4">
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        HS Chapter Summary ({selectedYear > 0 ? `CY ${selectedYear}` : '2012–2025'})
                      </h2>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            `boc-hs-chapters-${selectedYear || 'all'}.csv`,
                            activeChapters.map((c) => ({
                              chapter: c.hs_chapter,
                              name: getHsChapterLabel(c.hs_chapter),
                              shipments: c.shipments,
                              dutiable_php: c.total_dutiable_php,
                              duties_taxes_php: c.total_duties_taxes_php,
                            }))
                          )
                        }
                        className="ml-auto inline-flex items-center gap-1.5 border border-ed-navy px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] text-ed-navy hover:bg-ed-navy hover:text-white transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download CSV
                      </button>
                    </div>
                    <div className="overflow-x-auto border-y border-ed-ink">
                      <table className="w-full text-left font-sans-ed text-sm">
                        <thead className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3">
                          <tr>
                            <th className="px-4 py-3">Chapter</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3 text-right">Shipments</th>
                            <th className="px-4 py-3 text-right">Dutiable Value</th>
                            <th className="px-4 py-3 text-right">Duties &amp; Taxes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ed-rule">
                          {activeChapters.map((c) => (
                            <tr key={c.hs_chapter} className="hover:bg-ed-paper-2/60">
                              <td className="px-4 py-2.5 font-mono-ed text-xs font-medium text-ed-navy">
                                {c.hs_chapter}
                              </td>
                              <td className="px-4 py-2.5 text-xs font-medium text-ed-ink">
                                {getHsChapterLabel(c.hs_chapter)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                                {formatNumber(c.shipments)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs font-medium tabular-nums text-ed-ink">
                                {formatCompactPhp(c.total_dutiable_php)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-navy">
                                {formatCompactPhp(c.total_duties_taxes_php)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}

              {/* Tab 3: HS Codes & Price Dispersion */}
              {activeTab === 'commodities' && (
                <section aria-label="HS Codes and Price Dispersion" className="space-y-6">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                        Top 120 HS Codes &amp; Unit-Price Spread
                      </h2>
                      <p className="text-xs text-ed-ink-3 mt-0.5">
                        Showing {filteredCommodities.length} of {commodities.length} HS codes ·
                        Click any row to inspect details
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'boc-top-commodities.csv',
                          filteredCommodities.map((c) => ({
                            hs_code: c.hs_code,
                            description: c.sample_description ?? '',
                            shipments: c.shipments,
                            dutiable_php: c.total_dutiable_php,
                            duties_taxes_php: c.total_duties_taxes_php,
                            p05_unit_price: c.p05_unit_price,
                            median_unit_price: c.median_unit_price,
                            p95_unit_price: c.p95_unit_price,
                          }))
                        )
                      }
                      className="ml-auto inline-flex items-center gap-1.5 border border-ed-navy px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] text-ed-navy hover:bg-ed-navy hover:text-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download CSV
                    </button>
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

                    <div className="inline-flex border border-ed-ink shrink-0 max-sm:w-full">
                      <button
                        type="button"
                        onClick={() => setCommoditySort('value')}
                        className={`cursor-pointer h-11 px-3.5 max-sm:flex-1 max-sm:px-2 font-mono-ed text-[11px] uppercase tracking-[0.08em] transition-colors ${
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
                        className={`cursor-pointer h-11 px-3.5 max-sm:flex-1 max-sm:px-2 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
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
                        className={`cursor-pointer h-11 px-3.5 max-sm:flex-1 max-sm:px-2 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
                          commoditySort === 'low_tax'
                            ? 'bg-ed-navy text-white'
                            : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
                        }`}
                      >
                        Low Eff. Tax
                      </button>
                    </div>
                  </div>

                  {commodityLineSeries.length > 0 && (
                    <MultiLineTrendChart
                      eyebrow="Yearly Trajectory"
                      title="Top 5 Matching HS Codes Over Time (2012–2025)"
                      subtitle="Updates with search & sort"
                      years={allYearsList}
                      series={commodityLineSeries}
                    />
                  )}

                  {filteredCommodities.length > 0 && (
                    <PriceDispersionChart
                      commodities={filteredCommodities}
                      onSelect={(c) => setSelectedCommodity(c)}
                    />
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
                            <th className="px-4 py-3 text-center">2012–2025</th>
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
                              onClick={() => setSelectedCommodity(c)}
                              className="cursor-pointer hover:bg-ed-paper-2/80 transition-colors"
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
                              <td className="px-4 py-3 text-center">
                                <MiniRowSparkline points={c.yearly_trend} />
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

              {/* Tab 4: Origin Countries & Ports */}
              {activeTab === 'countries' && (
                <section aria-label="Origin Countries and Ports of Entry" className="space-y-10">
                  {countryLineSeries.length > 0 && (
                    <MultiLineTrendChart
                      eyebrow="Yearly Trajectory"
                      title="Top 5 Origin Countries Over Time (2012–2025)"
                      subtitle="Dutiable Value (PHP)"
                      years={allYearsList}
                      series={countryLineSeries}
                    />
                  )}
                  <CountriesAndPortsCharts
                    countries={activeCountries}
                    ports={activePorts}
                    totalDutiablePhp={activeHeadline.dutiablePhp}
                  />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    <div>
                      <div className="mb-5 flex flex-wrap items-center gap-3">
                        <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                          Origin Countries ({selectedYear > 0 ? `CY ${selectedYear}` : 'Top 30'})
                        </h2>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              `boc-countries-${selectedYear || 'all'}.csv`,
                              activeCountries as unknown as Record<string, unknown>[]
                            )
                          }
                          className="ml-auto inline-flex items-center gap-1.5 border border-ed-navy px-2.5 py-1 font-mono-ed text-[10px] uppercase tracking-[0.08em] text-ed-navy hover:bg-ed-navy hover:text-white transition-colors cursor-pointer"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          CSV
                        </button>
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
                            {activeCountries.map((co) => (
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
                      <div className="mb-5 flex flex-wrap items-center gap-3">
                        <h2 className="font-serif-ed text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ed-ink max-md:text-[19px]">
                          BOC Ports of Entry ({selectedYear > 0 ? `CY ${selectedYear}` : 'Top 25'})
                        </h2>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              `boc-ports-${selectedYear || 'all'}.csv`,
                              activePorts as unknown as Record<string, unknown>[]
                            )
                          }
                          className="ml-auto inline-flex items-center gap-1.5 border border-ed-navy px-2.5 py-1 font-mono-ed text-[10px] uppercase tracking-[0.08em] text-ed-navy hover:bg-ed-navy hover:text-white transition-colors cursor-pointer"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          CSV
                        </button>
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
                            {activePorts.map((p) => (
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

              {/* Tab 5: Data Notes & Outliers */}
              {activeTab === 'notes' && (
                <section aria-label="Data Notes and Statistical Outliers" className="space-y-10">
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

                  {/* Annual Fines Trend */}
                  {finesLineSeries.length > 0 && (
                    <MultiLineTrendChart
                      eyebrow="Reporting Pattern"
                      title="Annual Recorded Fines & Penalties (2012–2025)"
                      subtitle="Highlights 2014–2017 vs. ₱0 years"
                      years={allYearsList}
                      series={finesLineSeries}
                    />
                  )}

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
                          Share of dutiable value where the{' '}
                          <code className="font-mono-ed text-xs bg-ed-paper-2 px-1.5 py-0.5">
                            port
                          </code>{' '}
                          field is blank or unspecified in the selected period.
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
                              <tr
                                key={c.hs_code}
                                onClick={() => setSelectedCommodity(c)}
                                className="cursor-pointer hover:bg-ed-paper-2/60"
                              >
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
                              <tr
                                key={c.hs_code}
                                onClick={() => setSelectedCommodity(c)}
                                className="cursor-pointer hover:bg-ed-paper-2/60"
                              >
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

      {/* HS Code Detail Drawer */}
      {selectedCommodity && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ed-ink/40"
          onClick={() => setSelectedCommodity(null)}
        >
          <aside
            aria-label="HS Code Detail"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border-l-2 border-ed-ink h-full overflow-y-auto p-6 max-sm:p-4 flex flex-col gap-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-ed-ink pb-4">
              <div>
                <p className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-ed-navy">
                  HS Chapter {(selectedCommodity.hs_chapter || selectedCommodity.hs_code.slice(0, 2)).padStart(2, '0')} ·{' '}
                  {getHsChapterLabel(selectedCommodity.hs_chapter || selectedCommodity.hs_code.slice(0, 2))}
                </p>
                <h2 className="mt-1 font-mono-ed text-2xl font-bold text-ed-ink">
                  {selectedCommodity.hs_code}
                </h2>
                <p className="mt-1 font-sans-ed text-sm text-ed-ink-2">
                  {selectedCommodity.sample_description || 'No description available'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCommodity(null)}
                aria-label="Close detail drawer"
                className="cursor-pointer border border-ed-ink p-2 text-ed-ink hover:bg-ed-navy hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-4 border-y border-ed-rule py-4">
              <div>
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Shipments
                </dt>
                <dd className="mt-1 font-serif-ed text-xl font-bold tabular-nums text-ed-ink">
                  {formatNumber(selectedCommodity.shipments)}
                </dd>
              </div>
              <div>
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Dutiable Value
                </dt>
                <dd className="mt-1 font-serif-ed text-xl font-bold tabular-nums text-ed-ink">
                  {formatCompactPhp(selectedCommodity.total_dutiable_php)}
                </dd>
              </div>
              <div>
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Duties &amp; Taxes
                </dt>
                <dd className="mt-1 font-serif-ed text-xl font-bold tabular-nums text-ed-navy">
                  {formatCompactPhp(selectedCommodity.total_duties_taxes_php)}
                </dd>
              </div>
              <div>
                <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                  Effective Tax Rate
                </dt>
                <dd className="mt-1 font-serif-ed text-xl font-bold tabular-nums text-ed-ink">
                  {selectedCommodity.total_dutiable_php > 0
                    ? `${((selectedCommodity.total_duties_taxes_php / selectedCommodity.total_dutiable_php) * 100).toFixed(2)}%`
                    : '—'}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-ed-ink-3 mb-2">
                Unit-Price Distribution
              </h3>
              <div className="grid grid-cols-3 border border-ed-rule divide-x divide-ed-rule bg-ed-paper-2 text-center">
                <div className="p-3">
                  <span className="block font-mono-ed text-[10px] text-ed-ink-3">P05</span>
                  <span className="mt-1 block font-mono-ed text-xs font-semibold tabular-nums">
                    {formatUnitPrice(selectedCommodity.p05_unit_price)}
                  </span>
                </div>
                <div className="p-3">
                  <span className="block font-mono-ed text-[10px] text-ed-navy">MEDIAN</span>
                  <span className="mt-1 block font-mono-ed text-xs font-bold tabular-nums text-ed-navy">
                    {formatUnitPrice(selectedCommodity.median_unit_price)}
                  </span>
                </div>
                <div className="p-3">
                  <span className="block font-mono-ed text-[10px] text-ed-red-ink">P95</span>
                  <span className="mt-1 block font-mono-ed text-xs font-semibold tabular-nums text-ed-red-ink">
                    {formatUnitPrice(selectedCommodity.p95_unit_price)}
                  </span>
                </div>
              </div>
            </div>

            {selectedCommodity.yearly_trend && selectedCommodity.yearly_trend.length > 0 && (
              <div>
                <h3 className="font-mono-ed text-[11px] uppercase tracking-[0.14em] text-ed-ink-3 mb-2">
                  Annual Dutiable Value Trend
                </h3>
                <div className="border border-ed-rule p-3 bg-white">
                  <CommoditySparkline points={selectedCommodity.yearly_trend} />
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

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
