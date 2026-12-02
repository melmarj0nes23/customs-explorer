import { useState } from 'react';
import type {
  CommoditySummary,
  CommodityTrendPoint,
  CountrySummary,
  PortSummary,
  QuarterlySummary,
  YearlySummary,
} from '../types';
import {
  formatCompactCount,
  formatCompactPhp,
  formatUnitPrice,
} from '../utils/customsMeta';

interface YearlyTrendChartProps {
  data: YearlySummary[];
}

export function YearlyTrendChart({ data }: YearlyTrendChartProps) {
  const [metric, setMetric] = useState<'value' | 'tax_mix' | 'shipments'>('value');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) return null;

  const hasTaxMix = data.some(
    (d) =>
      (d.total_duty_php ?? 0) > 0 ||
      (d.total_vat_php ?? 0) > 0 ||
      (d.total_excise_php ?? 0) > 0
  );

  const width = 920;
  const height = 300;
  const pad = { top: 24, right: 20, bottom: 38, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1,
    ...data.map((d) => {
      if (metric === 'shipments') return d.shipments;
      if (metric === 'tax_mix') {
        return (
          (d.total_duty_php ?? 0) +
          (d.total_vat_php ?? 0) +
          (d.total_excise_php ?? 0) || d.total_duties_taxes_php
        );
      }
      return d.total_dutiable_php;
    })
  );

  const step = plotW / data.length;
  const barW = Math.max(12, Math.min(34, step * 0.54));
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
            {metric === 'value' && 'Dutiable Import Value vs. Duties & Taxes (2012–2025)'}
            {metric === 'tax_mix' && 'Customs Revenue Mix: Duty, VAT & Excise (2012–2025)'}
            {metric === 'shipments' && 'Annual Import Shipment Volume (2012–2025)'}
          </h3>
        </div>

        <div className="inline-flex border border-ed-ink">
          <button
            type="button"
            onClick={() => setMetric('value')}
            className={`cursor-pointer px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] transition-colors ${
              metric === 'value'
                ? 'bg-ed-navy text-white'
                : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
            }`}
          >
            PHP Value
          </button>
          {hasTaxMix && (
            <button
              type="button"
              onClick={() => setMetric('tax_mix')}
              className={`cursor-pointer px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
                metric === 'tax_mix'
                  ? 'bg-ed-navy text-white'
                  : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint'
              }`}
            >
              Tax Mix
            </button>
          )}
          <button
            type="button"
            onClick={() => setMetric('shipments')}
            className={`cursor-pointer px-3 py-1.5 font-mono-ed text-[11px] uppercase tracking-[0.08em] border-l border-ed-ink transition-colors ${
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
          {metric === 'value' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-navy" />
                Dutiable Value
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-ink" />
                Duties &amp; Taxes
              </span>
            </>
          )}
          {metric === 'tax_mix' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-navy" />
                Import Duty
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-navy-ink" />
                VAT
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 bg-ed-gold" />
                Excise
              </span>
            </>
          )}
          {metric === 'shipments' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 bg-ed-navy" />
              Total Import Entries
            </span>
          )}
        </div>

        {hovered ? (
          <div className="font-mono-ed text-[11px] text-ed-ink bg-ed-paper-2 border border-ed-rule px-2.5 py-1 tabular-nums">
            <strong>{hovered.year}</strong> · Dutiable:{' '}
            {formatCompactPhp(hovered.total_dutiable_php)} · Taxes:{' '}
            {formatCompactPhp(hovered.total_duties_taxes_php)} (
            {hovered.total_dutiable_php > 0
              ? ((hovered.total_duties_taxes_php / hovered.total_dutiable_php) * 100).toFixed(1)
              : '0.0'}
            % eff.) · {formatCompactCount(hovered.shipments)} shipments
          </div>
        ) : (
          <span className="font-mono-ed text-[11px] text-ed-ink-3">
            Hover a bar to inspect yearly figures
          </span>
        )}
      </div>

      <div className="mt-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label="Annual Philippine Customs import trends from 2012 to 2025"
        >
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
                  {metric === 'shipments'
                    ? formatCompactCount(tickVal)
                    : formatCompactPhp(tickVal)}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const xCenter = pad.left + step * idx + step / 2;
            const isHovered = hoveredIdx === idx;

            if (metric === 'tax_mix') {
              const duty = d.total_duty_php ?? 0;
              const vat = d.total_vat_php ?? 0;
              const excise = d.total_excise_php ?? 0;
              const dutyH = (duty / maxVal) * plotH;
              const vatH = (vat / maxVal) * plotH;
              const exciseH = (excise / maxVal) * plotH;
              const yBase = pad.top + plotH;

              return (
                <g
                  key={d.year}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={pad.left + step * idx}
                    y={pad.top}
                    width={step}
                    height={plotH}
                    fill={isHovered ? '#e8efff' : 'transparent'}
                  />
                  <rect
                    x={xCenter - barW / 2}
                    y={yBase - dutyH}
                    width={barW}
                    height={Math.max(0, dutyH)}
                    fill="#0b4fd9"
                  />
                  <rect
                    x={xCenter - barW / 2}
                    y={yBase - dutyH - vatH}
                    width={barW}
                    height={Math.max(0, vatH)}
                    fill="#08286e"
                  />
                  <rect
                    x={xCenter - barW / 2}
                    y={yBase - dutyH - vatH - exciseH}
                    width={barW}
                    height={Math.max(0, exciseH)}
                    fill="#b8893a"
                  />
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
            }

            const primaryVal =
              metric === 'value' ? d.total_dutiable_php : d.shipments;
            const primaryH = (primaryVal / maxVal) * plotH;
            const primaryY = pad.top + plotH - primaryH;
            const dutyH =
              metric === 'value'
                ? (d.total_duties_taxes_php / maxVal) * plotH
                : 0;
            const dutyY = pad.top + plotH - dutyH;

            return (
              <g
                key={d.year}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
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

export function QuarterlySeasonalityChart({
  data,
  selectedYear,
}: {
  data: QuarterlySummary[];
  selectedYear: number;
}) {
  if (data.length === 0) return null;

  const filtered =
    selectedYear > 0 ? data.filter((q) => q.year === selectedYear) : data;

  const quarters = [1, 2, 3, 4].map((q) => {
    const rows = filtered.filter((r) => r.quarter === q);
    return {
      quarter: q,
      dutiablePhp: rows.reduce((s, r) => s + r.total_dutiable_php, 0),
      shipments: rows.reduce((s, r) => s + r.shipments, 0),
    };
  });

  const maxVal = Math.max(1, ...quarters.map((q) => q.dutiablePhp));

  return (
    <div className="border border-ed-ink bg-white p-5">
      <div className="pb-3 border-b border-ed-rule flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
            Quarterly Seasonality
          </p>
          <h3 className="mt-0.5 font-serif-ed text-lg font-semibold text-ed-ink">
            {selectedYear > 0 ? `CY ${selectedYear} by Quarter` : '2012–2025 Combined by Quarter'}
          </h3>
        </div>
        <span className="font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-3">
          Dutiable Value (PHP)
        </span>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-4 max-sm:grid-cols-2">
        {quarters.map((q) => {
          const pct = Math.max(4, (q.dutiablePhp / maxVal) * 100);
          return (
            <div key={q.quarter} className="border border-ed-rule p-3 bg-ed-paper-2">
              <div className="flex items-baseline justify-between">
                <span className="font-mono-ed text-xs font-medium text-ed-ink">
                  Q{q.quarter}
                </span>
                <span className="font-mono-ed text-[11px] text-ed-ink-3 tabular-nums">
                  {formatCompactCount(q.shipments)}
                </span>
              </div>
              <p className="mt-1.5 font-serif-ed text-xl font-bold tabular-nums text-ed-ink">
                {formatCompactPhp(q.dutiablePhp)}
              </p>
              <div className="mt-2 h-2 bg-ed-paper-3">
                <div className="h-full bg-ed-navy" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface PriceDispersionChartProps {
  commodities: CommoditySummary[];
  onSelect?: (c: CommoditySummary) => void;
}

export function PriceDispersionChart({ commodities, onSelect }: PriceDispersionChartProps) {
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

  const minLog = Math.log10(Math.min(...valid.map((c) => c.p05_unit_price as number)));
  const maxLog = Math.log10(Math.max(...valid.map((c) => c.p95_unit_price as number)));
  const span = Math.max(1, maxLog - minLog);
  const toPct = (val: number) => ((Math.log10(val) - minLog) / span) * 100;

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
              onClick={() => onSelect?.(c)}
              onMouseEnter={() => setHoveredCode(c.hs_code)}
              onMouseLeave={() => setHoveredCode(null)}
              className={`py-2.5 px-2 grid grid-cols-[140px_1fr_100px] items-center gap-4 text-xs max-sm:grid-cols-[100px_1fr] transition-colors ${
                onSelect ? 'cursor-pointer' : ''
              } ${isHovered ? 'bg-ed-paper-2' : ''}`}
            >
              <div className="min-w-0">
                <p className="font-mono-ed font-medium text-ed-navy truncate">{c.hs_code}</p>
                <p className="text-[11px] text-ed-ink-3 truncate" title={c.sample_description ?? ''}>
                  {c.sample_description || '—'}
                </p>
              </div>

              <div className="relative h-5 flex items-center">
                <div className="w-full h-[2px] bg-ed-paper-3" />
                <div
                  className="absolute h-[3px] bg-ed-navy-tint border-y border-ed-navy"
                  style={{ left: `${p05}%`, width: `${Math.max(1, p95 - p05)}%` }}
                />
                <div
                  className="absolute w-1.5 h-3 bg-ed-ink -translate-x-1/2"
                  style={{ left: `${p05}%` }}
                  title={`P05: ${formatUnitPrice(c.p05_unit_price)}`}
                />
                <div
                  className="absolute w-2.5 h-4 bg-ed-navy -translate-x-1/2"
                  style={{ left: `${med}%` }}
                  title={`Median: ${formatUnitPrice(c.median_unit_price)}`}
                />
                <div
                  className="absolute w-1.5 h-3 bg-ed-red -translate-x-1/2"
                  style={{ left: `${p95}%` }}
                  title={`P95: ${formatUnitPrice(c.p95_unit_price)}`}
                />
              </div>

              <div className="text-right font-mono-ed text-[11px] tabular-nums max-sm:hidden">
                <span className="text-ed-ink font-medium">
                  {spreadRatio >= 10 ? `${spreadRatio.toFixed(0)}×` : `${spreadRatio.toFixed(1)}×`}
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

export function RankedShareChart({
  title,
  subtitle,
  items,
  totalReference,
}: {
  title: string;
  subtitle: string;
  items: { label: string; value: number }[];
  totalReference: number;
}) {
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
              className="py-2.5 grid grid-cols-[minmax(95px,150px)_1fr_84px_48px] items-center gap-3 text-xs max-sm:grid-cols-[1fr_auto_auto] max-sm:gap-2"
            >
              <span
                className="font-mono-ed font-medium text-ed-ink truncate max-sm:col-span-3"
                title={item.label}
              >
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
        subtitle="Share of Dutiable Value"
        totalReference={totalDutiablePhp}
        items={countries.map((c) => ({
          label: c.country_origin,
          value: c.total_dutiable_php,
        }))}
      />
      <RankedShareChart
        title="Top 10 BOC Ports of Entry"
        subtitle="Share of Dutiable Value"
        totalReference={totalDutiablePhp}
        items={ports.map((p) => ({
          label: p.port,
          value: p.total_dutiable_php,
        }))}
      />
    </div>
  );
}

export function CommoditySparkline({ points }: { points: CommodityTrendPoint[] }) {
  if (points.length === 0) return null;
  const maxVal = Math.max(1, ...points.map((p) => p.total_dutiable_php));
  const width = 420;
  const height = 110;
  const pad = { top: 10, right: 10, bottom: 24, left: 10 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const step = plotW / Math.max(1, points.length);
  const barW = Math.max(8, Math.min(22, step * 0.6));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Yearly value trend">
      <line x1={pad.left} y1={pad.top + plotH} x2={width - pad.right} y2={pad.top + plotH} stroke="#0c1b33" strokeWidth={1} />
      {points.map((pt, idx) => {
        const h = (pt.total_dutiable_php / maxVal) * plotH;
        const x = pad.left + step * idx + step / 2 - barW / 2;
        return (
          <g key={pt.year}>
            <rect x={x} y={pad.top + plotH - h} width={barW} height={Math.max(1, h)} fill="#0b4fd9">
              <title>{`${pt.year}: ${formatCompactPhp(pt.total_dutiable_php)} (${pt.shipments.toLocaleString()} shipments)`}</title>
            </rect>
            {(idx === 0 || idx === points.length - 1 || points.length <= 8) && (
              <text
                x={x + barW / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-[#252629] font-mono-ed text-[9px]"
              >
                {String(pt.year).slice(-2)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const SERIES_COLORS = ['#0b4fd9', '#c8102e', '#08286e', '#4a6b5a', '#b8893a'];

export interface LineSeries {
  id: string;
  label: string;
  valuesByYear: Record<number, number>;
}

interface MultiLineTrendChartProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  years: number[];
  series: LineSeries[];
  valueFormatter?: (val: number) => string;
}

export function MultiLineTrendChart({
  eyebrow,
  title,
  subtitle,
  years,
  series,
  valueFormatter = formatCompactPhp,
}: MultiLineTrendChartProps) {
  const [hoveredYearIdx, setHoveredYearIdx] = useState<number | null>(null);

  if (years.length === 0 || series.length === 0) return null;

  const width = 920;
  const height = 270;
  const pad = { top: 20, right: 24, bottom: 34, left: 70 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = series.flatMap((s) => years.map((y) => s.valuesByYear[y] ?? 0));
  const maxVal = Math.max(1, ...allValues);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const xAt = (idx: number) =>
    years.length === 1
      ? pad.left + plotW / 2
      : pad.left + (idx / (years.length - 1)) * plotW;
  const yAt = (val: number) => pad.top + plotH * (1 - val / maxVal);

  const hoveredYear = hoveredYearIdx !== null ? years[hoveredYearIdx] : null;

  return (
    <div className="border border-ed-ink bg-white p-6 max-md:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-ed-rule">
        <div>
          <p className="font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-navy">
            {eyebrow}
          </p>
          <h3 className="mt-1 font-serif-ed text-lg font-semibold text-ed-ink">{title}</h3>
        </div>
        <span className="font-mono-ed text-[11px] uppercase tracking-[0.1em] text-ed-ink-3">
          {subtitle}
        </span>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono-ed text-[11px] text-ed-ink-2">
        {series.map((s, idx) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-[3px]"
              style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
            />
            <span className="truncate max-w-[220px]" title={s.label}>
              {s.label}
            </span>
          </span>
        ))}
      </div>

      {/* Hover Readout */}
      <div className="mt-2 min-h-[26px] font-mono-ed text-[11px] text-ed-ink">
        {hoveredYear !== null ? (
          <div className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 bg-ed-paper-2 border border-ed-rule px-2.5 py-1 tabular-nums">
            <strong>CY {hoveredYear}</strong>
            {series.map((s, idx) => (
              <span key={s.id} className="inline-flex items-center gap-1">
                <span
                  className="inline-block w-2 h-2"
                  style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                />
                {s.label.split(':')[0].slice(0, 18)}: {valueFormatter(s.valuesByYear[hoveredYear] ?? 0)}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-ed-ink-3">Hover any year to compare values across series</span>
        )}
      </div>

      <div className="mt-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={title}
        >
          {ticks.map((t) => {
            const yPos = pad.top + plotH * (1 - t);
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
                  {valueFormatter(maxVal * t)}
                </text>
              </g>
            );
          })}

          {/* Hover vertical crosshair */}
          {hoveredYearIdx !== null && (
            <line
              x1={xAt(hoveredYearIdx)}
              y1={pad.top}
              x2={xAt(hoveredYearIdx)}
              y2={pad.top + plotH}
              stroke="#9fb2cc"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {/* Lines */}
          {series.map((s, sIdx) => {
            const color = SERIES_COLORS[sIdx % SERIES_COLORS.length];
            const pathD = years
              .map((y, yIdx) => `${yIdx === 0 ? 'M' : 'L'} ${xAt(yIdx)} ${yAt(s.valuesByYear[y] ?? 0)}`)
              .join(' ');
            return (
              <g key={s.id}>
                <path d={pathD} fill="none" stroke={color} strokeWidth={2.2} />
                {years.map((y, yIdx) => (
                  <circle
                    key={y}
                    cx={xAt(yIdx)}
                    cy={yAt(s.valuesByYear[y] ?? 0)}
                    r={hoveredYearIdx === yIdx ? 4 : 2.5}
                    fill={color}
                  />
                ))}
              </g>
            );
          })}

          {/* X-axis labels & invisible hover columns */}
          {years.map((y, yIdx) => {
            const colW = years.length > 1 ? plotW / (years.length - 1) : plotW;
            return (
              <g key={y}>
                <text
                  x={xAt(yIdx)}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#0c1b33] font-mono-ed text-[10px] font-medium"
                >
                  {y}
                </text>
                <rect
                  x={xAt(yIdx) - colW / 2}
                  y={pad.top}
                  width={colW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredYearIdx(yIdx)}
                  onMouseLeave={() => setHoveredYearIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function MiniRowSparkline({ points }: { points?: CommodityTrendPoint[] }) {
  if (!points || points.length < 2) {
    return <span className="font-mono-ed text-[10px] text-ed-ink-4">—</span>;
  }
  const w = 84;
  const h = 22;
  const maxVal = Math.max(1, ...points.map((p) => p.total_dutiable_php));
  const d = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * (w - 4) + 2;
      const y = h - 2 - (p.total_dutiable_php / maxVal) * (h - 4);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="inline-block align-middle">
      <path d={d} fill="none" stroke="#0b4fd9" strokeWidth={1.6} />
    </svg>
  );
}

