import { useState } from 'react';
import type {
  CommoditySummary,
  CountrySummary,
  PortSummary,
  YearlySummary,
} from '../types';

function formatCompactPhp(val: number): string {
  if (val >= 1e12) return `₱${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `₱${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `₱${(val / 1e6).toFixed(1)}M`;
  return `₱${Math.round(val).toLocaleString('en-PH')}`;
}

function formatCompactCount(val: number): string {
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toLocaleString('en-US');
}

function formatUnitPrice(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return val >= 100
    ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val)
    : val.toFixed(4);
}

interface YearlyTrendChartProps {
  data: YearlySummary[];
}

export function YearlyTrendChart({ data }: YearlyTrendChartProps) {
  const [metric, setMetric] = useState<'value' | 'shipments'>('value');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) return null;

  const width = 920;
  const height = 300;
  const pad = { top: 24, right: 20, bottom: 38, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1,
    ...data.map((d) => (metric === 'value' ? d.total_dutiable_php : d.shipments))
  );

  const step = plotW / data.length;
  const barW = Math.max(12, Math.min(34, step * 0.52));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="border border-ed-ink bg-white p-6 max-md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ed-rule">
        <div>
          <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
            Interactive Time Series
          </p>
          <h3 className="mt-1 font-serif-ed text-lg font-semibold text-ed-ink">
            {metric === 'value'
              ? 'Dutiable Import Value vs. Duties & Taxes (2012–2025)'
              : 'Annual Import Shipment Volume (2012–2025)'}
          </h3>
        </div>

        <div className="inline-flex border border-ed-ink">
          <button
            type="button"
            onClick={() => setMetric('value')}
            className={`cursor-pointer px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em] transition-colors ${
              metric === 'value'
                ? 'bg-ed-navy text-white'
                : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
            }`}
          >
            PHP Value
          </button>
          <button
            type="button"
            onClick={() => setMetric('shipments')}
            className={`cursor-pointer px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.1em] border-l border-ed-ink transition-colors ${
              metric === 'shipments'
                ? 'bg-ed-navy text-white'
                : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
            }`}
          >
            Shipments
          </button>
        </div>
      </div>

      {/* Legend + Hover Readout */}
      <div className="mt-3 min-h-[28px] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4 font-mono-ed text-[11px] text-ed-ink-3">
          {metric === 'value' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-navy" />
                Dutiable Value (PHP)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-ink" />
                Duties &amp; Taxes (PHP)
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 bg-ed-navy" />
              Total Import Entries
            </span>
          )}
        </div>

        {hovered ? (
          <div className="font-mono-ed text-[11px] text-ed-ink bg-ed-paper-2 border border-ed-rule px-2.5 py-1 tabular-nums">
            <strong>{hovered.year}</strong> · Dutiable:{' '}
            {formatCompactPhp(hovered.total_dutiable_php)} · Duties:{' '}
            {formatCompactPhp(hovered.total_duties_taxes_php)} ·{' '}
            {formatCompactCount(hovered.shipments)} shipments
          </div>
        ) : (
          <span className="font-mono-ed text-[11px] text-ed-ink-3">
            Hover a bar to inspect yearly figures
          </span>
        )}
      </div>

      <div className="mt-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[600px] h-auto select-none"
          role="img"
          aria-label="Annual Philippine Customs import trends from 2012 to 2025"
        >
          {/* Horizontal Gridlines & Y-Axis Labels */}
          {ticks.map((t) => {
            const yPos = pad.top + plotH * (1 - t);
            const tickVal = maxVal * t;
            return (
              <g key={t}>
                <line
                  x1={pad.left}
                  y1={yPos}
                  x2={width - pad.right}
                  y2={yPos}
                  stroke={t === 0 ? '#0c1b33' : '#dbe3ef'}
                  strokeWidth={t === 0 ? 1.5 : 1}
                />
                <text
                  x={pad.left - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  className="fill-[#252629] font-mono-ed text-[10px]"
                >
                  {metric === 'value'
                    ? formatCompactPhp(tickVal)
                    : formatCompactCount(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, idx) => {
            const xCenter = pad.left + step * idx + step / 2;
            const primaryVal =
              metric === 'value' ? d.total_dutiable_php : d.shipments;
            const primaryH = (primaryVal / maxVal) * plotH;
            const primaryY = pad.top + plotH - primaryH;

            const dutyH =
              metric === 'value'
                ? (d.total_duties_taxes_php / maxVal) * plotH
                : 0;
            const dutyY = pad.top + plotH - dutyH;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={d.year}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* Hover highlight column */}
                <rect
                  x={pad.left + step * idx}
                  y={pad.top}
                  width={step}
                  height={plotH}
                  fill={isHovered ? '#e8efff' : 'transparent'}
                />

                {metric === 'value' ? (
                  <>
                    <rect
                      x={xCenter - barW / 2}
                      y={primaryY}
                      width={barW * 0.62}
                      height={Math.max(1, primaryH)}
                      fill={isHovered ? '#0a44bd' : '#0b4fd9'}
                    />
                    <rect
                      x={xCenter - barW / 2 + barW * 0.62}
                      y={dutyY}
                      width={barW * 0.38}
                      height={Math.max(1, dutyH)}
                      fill="#0c1b33"
                    />
                  </>
                ) : (
                  <rect
                    x={xCenter - barW / 2}
                    y={primaryY}
                    width={barW}
                    height={Math.max(1, primaryH)}
                    fill={isHovered ? '#0a44bd' : '#0b4fd9'}
                  />
                )}

                <text
                  x={xCenter}
                  y={height - 14}
                  textAnchor="middle"
                  className="fill-[#0c1b33] font-mono-ed text-[10px] font-medium"
                >
                  {d.year}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface PriceDispersionChartProps {
  commodities: CommoditySummary[];
}

export function PriceDispersionChart({ commodities }: PriceDispersionChartProps) {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const valid = commodities
    .filter(
      (c) =>
        c.p05_unit_price !== null &&
        c.median_unit_price !== null &&
        c.p95_unit_price !== null &&
        c.p05_unit_price > 0 &&
        c.p95_unit_price > 0
    )
    .slice(0, 12);

  if (valid.length === 0) return null;

  const minLog = Math.log10(
    Math.min(...valid.map((c) => c.p05_unit_price as number))
  );
  const maxLog = Math.log10(
    Math.max(...valid.map((c) => c.p95_unit_price as number))
  );
  const span = Math.max(1, maxLog - minLog);

  const toPct = (val: number) =>
    ((Math.log10(val) - minLog) / span) * 100;

  return (
    <div className="border border-ed-ink bg-white p-6 max-md:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-ed-rule">
        <div>
          <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
            Valuation Spread (Log Scale)
          </p>
          <h3 className="mt-1 font-serif-ed text-lg font-semibold text-ed-ink">
            Unit-Price Range: P05 to P95 (Top 12 Matching HS Codes)
          </h3>
        </div>
        <div className="flex items-center gap-4 font-mono-ed text-[11px] text-ed-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-ed-ink" />
            P05
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-ed-navy" />
            Median
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-ed-red" />
            P95
          </span>
        </div>
      </div>

      <div className="mt-4 divide-y divide-ed-rule">
        {valid.map((c) => {
          const p05 = toPct(c.p05_unit_price as number);
          const med = toPct(c.median_unit_price as number);
          const p95 = toPct(c.p95_unit_price as number);
          const spreadRatio =
            (c.p95_unit_price as number) /
            Math.max(0.0001, c.median_unit_price as number);
          const isHovered = hoveredCode === c.hs_code;

          return (
            <div
              key={c.hs_code}
              onMouseEnter={() => setHoveredCode(c.hs_code)}
              onMouseLeave={() => setHoveredCode(null)}
              className={`py-2.5 px-2 grid grid-cols-[130px_1fr_110px] items-center gap-4 text-xs max-sm:grid-cols-[100px_1fr] transition-colors ${
                isHovered ? 'bg-ed-paper-2' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="font-mono-ed font-medium text-ed-navy truncate">
                  {c.hs_code}
                </p>
                <p
                  className="text-[11px] text-ed-ink-3 truncate"
                  title={c.sample_description ?? ''}
                >
                  {c.sample_description || '—'}
                </p>
              </div>

              <div className="relative h-5 flex items-center">
                <div className="w-full h-[2px] bg-ed-paper-3" />
                {/* Whisker Range P05 -> P95 */}
                <div
                  className="absolute h-[3px] bg-ed-navy-tint border-y border-ed-navy"
                  style={{
                    left: `${p05}%`,
                    width: `${Math.max(1, p95 - p05)}%`,
                  }}
                />
                {/* P05 tick */}
                <div
                  className="absolute w-1.5 h-3 bg-ed-ink -translate-x-1/2"
                  style={{ left: `${p05}%` }}
                  title={`P05: ${formatUnitPrice(c.p05_unit_price)}`}
                />
                {/* Median marker */}
                <div
                  className="absolute w-2.5 h-4 bg-ed-navy -translate-x-1/2"
                  style={{ left: `${med}%` }}
                  title={`Median: ${formatUnitPrice(c.median_unit_price)}`}
                />
                {/* P95 tick */}
                <div
                  className="absolute w-1.5 h-3 bg-ed-red -translate-x-1/2"
                  style={{ left: `${p95}%` }}
                  title={`P95: ${formatUnitPrice(c.p95_unit_price)}`}
                />
              </div>

              <div className="text-right font-mono-ed text-[11px] tabular-nums max-sm:hidden">
                <span className="text-ed-ink font-medium">
                  {spreadRatio >= 10
                    ? `${spreadRatio.toFixed(0)}x`
                    : `${spreadRatio.toFixed(1)}x`}
                </span>
                <span className="block text-[10px] text-ed-ink-3">P95/Med</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface RankedBarsProps {
  title: string;
  subtitle: string;
  items: { label: string; value: number; secondary: string }[];
  totalReference: number;
}

export function RankedShareChart({
  title,
  subtitle,
  items,
  totalReference,
}: RankedBarsProps) {
  const top = items.slice(0, 10);
  const maxVal = Math.max(1, ...top.map((i) => i.value));

  return (
    <div className="border border-ed-ink bg-white p-5">
      <div className="pb-3 border-b border-ed-rule flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif-ed text-lg font-semibold text-ed-ink">{title}</h3>
        <span className="font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-3">
          {subtitle}
        </span>
      </div>
      <div className="mt-3 divide-y divide-ed-rule">
        {top.map((item) => {
          const widthPct = Math.max(2, (item.value / maxVal) * 100);
          const sharePct =
            totalReference > 0 ? ((item.value / totalReference) * 100).toFixed(1) : '0.0';
          return (
            <div
              key={item.label}
              className="py-2.5 grid grid-cols-[minmax(95px,150px)_1fr_84px_48px] items-center gap-3 text-xs"
            >
              <span className="font-mono-ed font-medium text-ed-ink truncate" title={item.label}>
                {item.label}
              </span>
              <div className="h-2 bg-ed-paper-3 overflow-hidden">
                <div className="h-full bg-ed-navy" style={{ width: `${widthPct}%` }} />
              </div>
              <span className="text-right font-mono-ed font-medium text-ed-ink tabular-nums">
                {formatCompactPhp(item.value)}
              </span>
              <span className="text-right font-mono-ed text-ed-ink-3 tabular-nums">
                {sharePct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CountriesAndPortsCharts({
  countries,
  ports,
  totalDutiablePhp,
}: {
  countries: CountrySummary[];
  ports: PortSummary[];
  totalDutiablePhp: number;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
      <RankedShareChart
        title="Top 10 Origin Countries"
        subtitle="Share of Total Dutiable Value"
        totalReference={totalDutiablePhp}
        items={countries.map((c) => ({
          label: c.country_origin,
          value: c.total_dutiable_php,
          secondary: `${formatCompactCount(c.shipments)} shipments`,
        }))}
      />
      <RankedShareChart
        title="Top 10 BOC Ports of Entry"
        subtitle="Share of Total Dutiable Value"
        totalReference={totalDutiablePhp}
        items={ports.map((p) => ({
          label: p.port,
          value: p.total_dutiable_php,
          secondary: `${formatCompactCount(p.shipments)} shipments`,
        }))}
      />
    </div>
  );
}
