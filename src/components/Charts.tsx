import { useState } from 'react';
import { formatCompactCurrency } from '../utils/fleetMetrics';

export interface BarSeriesItem {
  label: string;
  primary: number;
  secondary?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
}

export function InteractiveBarChart({
  data,
  primaryName = 'Fuel',
  secondaryName = 'Maintenance',
  primaryColor = '#06B6D4',
  secondaryColor = '#334155',
  height = 220,
  valuePrefix = '₹',
}: {
  data: BarSeriesItem[];
  primaryName?: string;
  secondaryName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  height?: number;
  valuePrefix?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    10,
    ...data.map((d) => Math.max(d.primary, d.secondary || 0))
  );

  const chartW = 560;
  const chartH = height;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const groupW = plotW / Math.max(1, data.length);
  const hasSecondary = data.some((d) => d.secondary !== undefined);

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`${primaryName} bar chart`}
      >
        {ticks.map((t) => {
          const y = padT + plotH * (1 - t);
          const val = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={chartW - padR}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {valuePrefix === '₹' ? formatCompactCurrency(val) : `${val}`}
              </text>
            </g>
          );
        })}

        {data.map((item, i) => {
          const cx = padL + groupW * i + groupW / 2;
          const barW = hasSecondary ? Math.min(20, groupW * 0.28) : Math.min(32, groupW * 0.45);
          const h1 = (item.primary / maxVal) * plotH;
          const y1 = padT + plotH - h1;
          const h2 = item.secondary !== undefined ? (item.secondary / maxVal) * plotH : 0;
          const y2 = padT + plotH - h2;
          const isHovered = hoverIdx === i;

          return (
            <g
              key={item.label}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={padL + groupW * i + 2}
                y={padT}
                width={groupW - 4}
                height={plotH}
                rx={6}
                className={isHovered ? 'fill-slate-100 dark:fill-slate-800/70' : 'fill-transparent'}
              />
              <rect
                x={hasSecondary ? cx - barW - 2 : cx - barW / 2}
                y={y1}
                width={barW}
                height={Math.max(2, h1)}
                rx={4}
                fill={primaryColor}
                opacity={hoverIdx === null || isHovered ? 1 : 0.65}
              />
              {hasSecondary && (
                <rect
                  x={cx + 2}
                  y={y2}
                  width={barW}
                  height={Math.max(2, h2)}
                  rx={4}
                  fill={secondaryColor}
                  opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                />
              )}
              <text
                x={cx}
                y={chartH - 10}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-400 text-[11px] font-medium"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && data[hoverIdx] && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200">
          <span className="font-semibold text-slate-900 dark:text-white">{data[hoverIdx].label}</span>
          <div className="flex items-center gap-4 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: primaryColor }} />
              {primaryName}: {valuePrefix}
              {data[hoverIdx].primary.toLocaleString()}
            </span>
            {data[hoverIdx].secondary !== undefined && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: secondaryColor }} />
                {secondaryName}: {valuePrefix}
                {data[hoverIdx].secondary!.toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function InteractiveLineChart({
  points,
  color = '#06B6D4',
  height = 200,
  unitPrefix = '₹',
}: {
  points: Array<{ label: string; value: number }>;
  color?: string;
  height?: number;
  unitPrefix?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = Math.max(10, ...points.map((p) => p.value));
  const chartW = 540;
  const chartH = height;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 32;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const coords = points.map((p, i) => {
    const x = padL + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (p.value / maxVal) * plotH;
    return { ...p, x, y };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
      : '';

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto overflow-visible">
        <defs>
          <linearGradient id="svmsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.26" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={chartW - padR}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {unitPrefix === '₹' ? formatCompactCurrency(Math.round(maxVal * t)) : `${unitPrefix}${Math.round(maxVal * t)}`}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#svmsAreaGrad)" />}
        {linePath && <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}

        {coords.map((c, idx) => (
          <g
            key={c.label}
            onMouseEnter={() => setActiveIdx(idx)}
            onMouseLeave={() => setActiveIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={c.x} cy={c.y} r={12} fill="transparent" />
            <circle
              cx={c.x}
              cy={c.y}
              r={activeIdx === idx ? 5.5 : 3.8}
              className="fill-white dark:fill-slate-900"
              stroke={color}
              strokeWidth="2.4"
            />
            <text
              x={c.x}
              y={chartH - 8}
              textAnchor="middle"
              className="fill-slate-600 dark:fill-slate-400 text-[11px] font-medium"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          {activeIdx !== null && coords[activeIdx]
            ? `${coords[activeIdx].label}: ${unitPrefix}${coords[activeIdx].value.toLocaleString()}`
            : 'Hover data points to inspect period totals'}
        </span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          Peak: {unitPrefix}
          {Math.max(0, ...points.map((p) => p.value)).toLocaleString()}
        </span>
      </div>
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutBreakdownChart({
  slices,
  centerLabel,
  centerValue,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = Math.max(1, slices.reduce((sum, s) => sum + s.value, 0));
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            className="stroke-slate-100 dark:stroke-slate-800"
            strokeWidth="18"
          />
          {slices.map((slice) => {
            const pct = slice.value / total;
            const dash = pct * circumference;
            const dashOffset = -offsetAcc;
            offsetAcc += dash;
            if (slice.value <= 0) return null;
            return (
              <circle
                key={slice.label}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {centerLabel}
          </span>
          <span className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {centerValue}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {slices.map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          return (
            <div key={slice.label} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: slice.color }} />
                <span className="text-slate-700 dark:text-slate-300 truncate">{slice.label}</span>
              </div>
              <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                {slice.value.toLocaleString()} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
