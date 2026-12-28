import { useMemo, useState } from 'react';

/**
 * Interactive, zero-dependency SVG analytics suite for BNA Admin, Teacher & Student Portals.
 * Supports hover/touch tooltips, clickable legend filters, active slice inspection,
 * target benchmark lines, tabular numerals, and light + warm-charcoal dark themes.
 */

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function niceCeil(val) {
  if (val <= 4) return 4;
  if (val <= 10) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(val)));
  const norm = val / pow;
  if (norm <= 1.5) return 1.5 * pow;
  if (norm <= 2) return 2 * pow;
  if (norm <= 3) return 3 * pow;
  if (norm <= 5) return 5 * pow;
  if (norm <= 7.5) return 7.5 * pow;
  return 10 * pow;
}

export function TrendLineChart({
  data = [],
  valueKey = 'value',
  labelKey = 'label',
  strokeColor = '#0b41a1',
  targetValue = null,
  targetLabel = 'Target',
  ariaLabel = 'Score trend chart',
  height = 232,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return <p className="bna-p-empty-inline">No data points available yet.</p>;
  }

  const width = 560;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = data.map((d, idx) => {
    const val = clamp(Number(d[valueKey]) || 0, 0, 100);
    const x =
      data.length === 1 ? padLeft + plotW / 2 : padLeft + (idx * plotW) / (data.length - 1);
    const y = padTop + plotH - (val / 100) * plotH;
    return { x, y, val, label: d[labelKey], meta: d.meta || '' };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : '';

  const gradId = `bna-area-${String(strokeColor).replace(/[^a-zA-Z0-9]/g, '')}`;
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const targetY =
    targetValue !== null ? padTop + plotH - (clamp(targetValue, 0, 100) / 100) * plotH : null;

  return (
    <div className="bna-chart-shell bna-chart-interactive" onMouseLeave={() => setHoverIdx(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bna-svg-chart"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padTop + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="bna-chart-gridline"
                strokeDasharray={tick === 0 ? undefined : '4 4'}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="bna-chart-axis">
                {tick}%
              </text>
            </g>
          );
        })}

        {targetY !== null && (
          <g>
            <line
              x1={padLeft}
              y1={targetY}
              x2={width - padRight}
              y2={targetY}
              className="bna-chart-target-line"
              strokeDasharray="6 4"
            />
            <text x={width - padRight} y={targetY - 5} textAnchor="end" className="bna-chart-target-label">
              {targetLabel} {targetValue}%
            </text>
          </g>
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padTop}
            x2={activePoint.x}
            y2={padTop + plotH}
            className="bna-chart-crosshair"
          />
        )}

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} className="bna-chart-area-anim" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          return (
            <g
              key={`${p.label}-${idx}`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(isHovered ? null : idx)}
            >
              <rect
                x={p.x - Math.max(18, plotW / Math.max(points.length * 2, 2))}
                y={padTop}
                width={Math.max(36, plotW / Math.max(points.length, 1))}
                height={plotH + 24}
                fill="transparent"
              />
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 7.5 : 4.8}
                className="bna-chart-dot"
                stroke={strokeColor}
                strokeWidth={isHovered ? 3 : 2.3}
              />
              {(isHovered || points.length <= 7) && (
                <text x={p.x} y={p.y - 11} textAnchor="middle" className="bna-chart-value">
                  {p.val}%
                </text>
              )}
              {(points.length <= 8 || idx % Math.ceil(points.length / 7) === 0 || idx === points.length - 1) && (
                <text x={p.x} y={height - 13} textAnchor="middle" className="bna-chart-label">
                  {String(p.label).length > 11 ? `${String(p.label).slice(0, 10)}…` : p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="bna-chart-tooltip"
          style={{
            left: `${clamp((activePoint.x / width) * 100, 12, 88)}%`,
            top: `${Math.max(8, (activePoint.y / height) * 100 - 10)}%`,
          }}
        >
          <strong>{activePoint.label}</strong>
          <span className="bna-mono">{activePoint.val}%</span>
          {activePoint.meta && <small>{activePoint.meta}</small>}
        </div>
      )}
    </div>
  );
}

/**
 * Dual / multi-series interactive trend line chart (used for Academy Growth,
 * Teacher Class vs Attendance trends, and Student multi-metric analytics).
 */
export function MultiSeriesLineChart({
  data = [],
  series = [],
  labelKey = 'label',
  unit = '',
  maxOverride = null,
  targetValue = null,
  targetLabel = 'Target',
  ariaLabel = 'Multi-series trend chart',
  height = 246,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [hiddenKeys, setHiddenKeys] = useState(() => new Set());

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys.has(s.key)),
    [series, hiddenKeys]
  );

  if (!data || data.length === 0 || series.length === 0) {
    return <p className="bna-p-empty-inline">No trend records available yet.</p>;
  }

  const toggleSeries = (key) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (series.length - next.size > 1) {
        next.add(key);
      }
      return next;
    });
  };

  const width = 620;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(
    targetValue || 0,
    ...data.flatMap((d) => visibleSeries.map((s) => Number(d[s.key]) || 0))
  );
  const safeMax = maxOverride !== null ? maxOverride : niceCeil(Math.max(1, rawMax));

  const getX = (idx) =>
    data.length === 1 ? padLeft + plotW / 2 : padLeft + (idx * plotW) / (data.length - 1);
  const getY = (val) => padTop + plotH - (clamp(Number(val) || 0, 0, safeMax) / safeMax) * plotH;

  const activeDatum = hoverIdx !== null ? data[hoverIdx] : null;
  const activeX = hoverIdx !== null ? getX(hoverIdx) : 0;
  const slotW = plotW / Math.max(1, data.length);
  const labelEvery = data.length > 8 ? Math.ceil(data.length / 7) : 1;

  return (
    <div className="bna-chart-shell bna-chart-interactive" onMouseLeave={() => setHoverIdx(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bna-svg-chart"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          {visibleSeries.map((s) => {
            const gid = `bna-ms-${s.key}`;
            return (
              <linearGradient key={gid} id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.2" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
              </linearGradient>
            );
          })}
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((r) => {
          const tickVal = Math.round(safeMax * r);
          const y = padTop + plotH - r * plotH;
          return (
            <g key={r}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="bna-chart-gridline"
                strokeDasharray={r === 0 ? undefined : '4 4'}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="bna-chart-axis">
                {tickVal}
                {unit}
              </text>
            </g>
          );
        })}

        {targetValue !== null && (
          <g>
            <line
              x1={padLeft}
              y1={getY(targetValue)}
              x2={width - padRight}
              y2={getY(targetValue)}
              className="bna-chart-target-line"
              strokeDasharray="6 4"
            />
            <text x={width - padRight} y={getY(targetValue) - 6} textAnchor="end" className="bna-chart-target-label">
              {targetLabel} {targetValue}
              {unit}
            </text>
          </g>
        )}

        {activeDatum && (
          <line x1={activeX} y1={padTop} x2={activeX} y2={padTop + plotH} className="bna-chart-crosshair" />
        )}

        {visibleSeries.map((s) => {
          const pts = data.map((d, idx) => ({ x: getX(idx), y: getY(d[s.key]) }));
          const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          const areaPath =
            pts.length > 1
              ? `${linePath} L ${pts[pts.length - 1].x} ${padTop + plotH} L ${pts[0].x} ${padTop + plotH} Z`
              : '';
          return (
            <g key={s.key}>
              {areaPath && <path d={areaPath} fill={`url(#bna-ms-${s.key})`} />}
              {pts.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {pts.map((p, idx) => (
                <circle
                  key={`${s.key}-${idx}`}
                  cx={p.x}
                  cy={p.y}
                  r={hoverIdx === idx ? 6 : 3.6}
                  className="bna-chart-dot"
                  stroke={s.color}
                  strokeWidth={hoverIdx === idx ? 2.8 : 2}
                />
              ))}
            </g>
          );
        })}

        {data.map((d, idx) => {
          const x = getX(idx);
          const showLbl = idx % labelEvery === 0 || idx === data.length - 1;
          return (
            <g
              key={`hit-${idx}`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
            >
              <rect
                x={x - slotW / 2}
                y={padTop}
                width={Math.max(22, slotW)}
                height={plotH + 26}
                fill="transparent"
              />
              {showLbl && (
                <text x={x} y={height - 12} textAnchor="middle" className="bna-chart-label">
                  {String(d[labelKey]).length > 11 ? `${String(d[labelKey]).slice(0, 10)}…` : d[labelKey]}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {activeDatum && (
        <div
          className="bna-chart-tooltip"
          style={{
            left: `${clamp((activeX / width) * 100, 14, 86)}%`,
            top: '8px',
          }}
        >
          <strong>{activeDatum.fullLabel || activeDatum[labelKey]}</strong>
          {visibleSeries.map((s) => (
            <div key={s.key} className="bna-chart-tooltip-row">
              <span className="bna-chart-tooltip-dot" style={{ backgroundColor: s.color }} />
              <span>{s.label}</span>
              <b className="bna-mono">
                {Number(activeDatum[s.key]) || 0}
                {unit}
              </b>
            </div>
          ))}
        </div>
      )}

      <div className="bna-chart-legend-interactive" role="group" aria-label="Toggle chart series">
        {series.map((s) => {
          const isHidden = hiddenKeys.has(s.key);
          return (
            <button
              key={s.key}
              type="button"
              className={`bna-chart-legend-btn ${isHidden ? 'is-hidden' : ''}`}
              onClick={() => toggleSeries(s.key)}
              aria-pressed={!isHidden}
            >
              <span className="bna-chart-tooltip-dot" style={{ backgroundColor: s.color }} aria-hidden="true" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BarColumnChart({
  data = [],
  valueKey = 'value',
  labelKey = 'label',
  maxValue = 100,
  unit = '%',
  targetValue = null,
  ariaLabel = 'Bar chart',
  height = 228,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return <p className="bna-p-empty-inline">No records to display yet.</p>;
  }

  const width = 560;
  const padLeft = 42;
  const padRight = 20;
  const padTop = 28;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const safeMax = Math.max(1, maxValue);
  const slotW = plotW / data.length;
  const barW = Math.min(48, Math.max(16, slotW * 0.56));
  const active = hoverIdx !== null ? data[hoverIdx] : null;
  const activeCx = hoverIdx !== null ? padLeft + slotW * hoverIdx + slotW / 2 : 0;

  return (
    <div className="bna-chart-shell bna-chart-interactive" onMouseLeave={() => setHoverIdx(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bna-svg-chart"
        role="img"
        aria-label={ariaLabel}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const tickVal = Math.round(safeMax * ratio);
          const y = padTop + plotH - ratio * plotH;
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="bna-chart-gridline"
                strokeDasharray={ratio === 0 ? undefined : '4 4'}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="bna-chart-axis">
                {tickVal}
                {unit}
              </text>
            </g>
          );
        })}

        {targetValue !== null && (
          <line
            x1={padLeft}
            y1={padTop + plotH - (clamp(targetValue, 0, safeMax) / safeMax) * plotH}
            x2={width - padRight}
            y2={padTop + plotH - (clamp(targetValue, 0, safeMax) / safeMax) * plotH}
            className="bna-chart-target-line"
            strokeDasharray="6 4"
          />
        )}

        {data.map((d, idx) => {
          const rawVal = Math.max(0, Number(d[valueKey]) || 0);
          const clamped = Math.min(safeMax, rawVal);
          const barH = Math.max(3, (clamped / safeMax) * plotH);
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const y = padTop + plotH - barH;
          const fill = d.color || (clamped >= 80 ? '#15803d' : clamped >= 65 ? '#c99a1e' : '#b91c1c');
          const isHovered = hoverIdx === idx;
          return (
            <g
              key={`${d[labelKey]}-${idx}`}
              style={{ cursor: 'pointer', opacity: hoverIdx === null || isHovered ? 1 : 0.45, transition: 'opacity 0.16s ease' }}
              onMouseEnter={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(isHovered ? null : idx)}
            >
              <rect x={x} y={y} width={barW} height={barH} rx="6" fill={fill} />
              <text x={cx} y={y - 7} textAnchor="middle" className="bna-chart-value">
                {rawVal}
                {unit}
              </text>
              <text x={cx} y={height - 16} textAnchor="middle" className="bna-chart-label">
                {String(d[labelKey]).length > 11 ? `${String(d[labelKey]).slice(0, 10)}…` : d[labelKey]}
              </text>
            </g>
          );
        })}
      </svg>

      {active && (
        <div
          className="bna-chart-tooltip"
          style={{ left: `${clamp((activeCx / width) * 100, 14, 86)}%`, top: '6px' }}
        >
          <strong>{active[labelKey]}</strong>
          <span className="bna-mono">
            {active[valueKey]}
            {unit}
          </span>
          {active.meta && <small>{active.meta}</small>}
        </div>
      )}
    </div>
  );
}

/**
 * Interactive horizontal comparison bar chart with optional benchmark line (e.g. 80% Target).
 */
export function HorizontalBarChart({
  data = [],
  maxValue = 100,
  unit = '%',
  targetValue = 80,
  targetLabel = 'Target',
  emptyText = 'No comparison data yet.',
  onItemClick = null,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return <p className="bna-p-empty-inline">{emptyText}</p>;
  }

  const safeMax = Math.max(1, maxValue);
  const targetPct = targetValue !== null ? clamp((targetValue / safeMax) * 100, 0, 100) : null;

  return (
    <div className="bna-hbar-list">
      {data.map((item, idx) => {
        const val = clamp(Number(item.value) || 0, 0, safeMax);
        const widthPct = (val / safeMax) * 100;
        const meetsTarget = targetValue === null ? true : val >= targetValue;
        const barColor = item.color || (meetsTarget ? 'var(--p-green)' : val >= targetValue - 15 ? 'var(--p-amber)' : 'var(--p-red)');
        const isHovered = hoverIdx === idx;
        return (
          <div
            key={`${item.label}-${idx}`}
            className={`bna-hbar-row ${onItemClick ? 'is-clickable' : ''} ${isHovered ? 'is-hovered' : ''}`}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={() => onItemClick?.(item)}
            role={onItemClick ? 'button' : undefined}
            tabIndex={onItemClick ? 0 : undefined}
            onKeyDown={
              onItemClick
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') onItemClick(item);
                  }
                : undefined
            }
          >
            <div className="bna-hbar-top">
              <div className="bna-hbar-label-wrap">
                <span className="bna-hbar-label">{item.label}</span>
                {item.sub && <span className="bna-hbar-sub">{item.sub}</span>}
              </div>
              <div className="bna-hbar-val-wrap">
                <strong className="bna-mono" style={{ color: meetsTarget ? 'var(--p-text)' : 'var(--p-red)' }}>
                  {item.value}
                  {unit}
                </strong>
                {targetValue !== null && (
                  <span className={`bna-status-text ${meetsTarget ? 'is-green' : 'is-red'}`} style={{ fontSize: '0.7rem' }}>
                    {meetsTarget ? 'On Track' : 'Below Target'}
                  </span>
                )}
              </div>
            </div>
            <div className="bna-hbar-track">
              <div
                className="bna-hbar-fill"
                style={{ width: `${widthPct}%`, background: barColor }}
              />
              {targetPct !== null && (
                <span
                  className="bna-hbar-target"
                  style={{ left: `${targetPct}%` }}
                  title={`${targetLabel}: ${targetValue}${unit}`}
                />
              )}
            </div>
          </div>
        );
      })}
      {targetPct !== null && (
        <div className="bna-hbar-foot">
          <span className="bna-hbar-target-legend" />
          <span>
            Dashed line indicates academy benchmark ({targetValue}
            {unit} {targetLabel.toLowerCase()})
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Interactive Donut Ring Chart: hovering a slice or legend item updates center readout & highlights it.
 */
export function DonutRingChart({
  segments = [],
  centerLabel = '',
  centerValue = '',
  size = 160,
}) {
  const [activeIdx, setActiveIdx] = useState(null);
  const total = segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0);
  const strokeW = 17;
  const r = (size - strokeW - 6) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const activeSeg = activeIdx !== null ? segments[activeIdx] : null;
  const displayVal = activeSeg ? activeSeg.value : centerValue;
  const displayLbl = activeSeg
    ? `${activeSeg.label} (${total > 0 ? Math.round((activeSeg.value / total) * 100) : 0}%)`
    : centerLabel;

  return (
    <div className="bna-donut-wrap" onMouseLeave={() => setActiveIdx(null)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={centerLabel || 'Distribution chart'}
        style={{ flexShrink: 0 }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="bna-donut-track"
          strokeWidth={strokeW}
        />
        {total > 0 &&
          segments.map((seg, i) => {
            const val = Math.max(0, Number(seg.value) || 0);
            if (val === 0) return null;
            const dash = (val / total) * circ;
            const currentOffset = offset;
            offset += dash;
            const isHovered = activeIdx === i;
            return (
              <circle
                key={`${seg.label}-${i}`}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? strokeW + 4 : strokeW}
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-currentOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{
                  cursor: 'pointer',
                  opacity: activeIdx === null || isHovered ? 1 : 0.38,
                  transition: 'stroke-width 0.18s ease, opacity 0.18s ease',
                }}
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(isHovered ? null : i)}
              />
            );
          })}
        <text x="50%" y="48%" textAnchor="middle" className="bna-donut-center-val">
          {displayVal}
        </text>
        <text x="50%" y="63%" textAnchor="middle" className="bna-donut-center-lbl">
          {String(displayLbl).length > 16 ? `${String(displayLbl).slice(0, 15)}…` : displayLbl}
        </text>
      </svg>

      <div className="bna-donut-legend">
        {segments.map((seg, i) => {
          const isHovered = activeIdx === i;
          const pct = total > 0 ? Math.round((Math.max(0, Number(seg.value) || 0) / total) * 100) : 0;
          return (
            <button
              key={`${seg.label}-leg-${i}`}
              type="button"
              className={`bna-donut-legend-btn ${isHovered ? 'is-active' : ''}`}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => setActiveIdx(isHovered ? null : i)}
            >
              <span className="bna-donut-swatch" style={{ backgroundColor: seg.color }} aria-hidden="true" />
              <span className="bna-donut-legend-name">{seg.label}</span>
              <span className="bna-donut-legend-pct">{pct}%</span>
              <strong className="bna-donut-legend-num">{seg.value}</strong>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact semicircular SVG target gauge (e.g., Score vs 80%, Attendance vs 75%).
 */
export function RadialGaugeCard({
  label,
  value = 0,
  target = 80,
  subtitle = '',
  unit = '%',
  hasData = true,
}) {
  const clamped = clamp(Number(value) || 0, 0, 100);
  const onTrack = hasData && clamped >= target;
  const strokeColor = !hasData ? 'var(--p-border-strong)' : onTrack ? 'var(--p-green)' : 'var(--p-red)';

  const w = 200;
  const h = 118;
  const cx = 100;
  const cy = 98;
  const r = 74;
  const semiCirc = Math.PI * r;
  const dash = hasData ? (clamped / 100) * semiCirc : 0;
  const targetAngle = Math.PI - (clamp(target, 0, 100) / 100) * Math.PI;
  const tx1 = cx + (r - 11) * Math.cos(targetAngle);
  const ty1 = cy - (r - 11) * Math.sin(targetAngle);
  const tx2 = cx + (r + 11) * Math.cos(targetAngle);
  const ty2 = cy - (r + 11) * Math.sin(targetAngle);

  return (
    <div className="bna-gauge-card">
      <div className="bna-gauge-head">
        <span className="bna-report-kpi-label">{label}</span>
        <span className={`bna-status-text ${!hasData ? 'is-muted' : onTrack ? 'is-green' : 'is-red'}`}>
          <i
            className={`fa-solid ${!hasData ? 'fa-minus' : onTrack ? 'fa-circle-check' : 'fa-triangle-exclamation'}`}
            aria-hidden="true"
          ></i>
          {!hasData ? 'No data' : onTrack ? 'On Track' : `Need +${Math.ceil(target - clamped)}${unit}`}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="bna-gauge-svg" role="img" aria-label={`${label}: ${clamped}${unit}`}>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          className="bna-donut-track"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${semiCirc}`}
          style={{ transition: 'stroke-dasharray 0.45s ease' }}
        />
        <line x1={tx1} y1={ty1} x2={tx2} y2={ty2} stroke="var(--p-text)" strokeWidth="2.4" strokeLinecap="round" />
        <text x={cx} y={cy - 18} textAnchor="middle" className="bna-gauge-val">
          {hasData ? `${clamped}${unit}` : '—'}
        </text>
        <text x={cx} y={cy + 2} textAnchor="middle" className="bna-gauge-sub">
          Target {target}
          {unit}
        </text>
      </svg>
      {subtitle && <p className="bna-gauge-note">{subtitle}</p>}
    </div>
  );
}

/**
 * Tiny inline sparkline for elevated KPI cards.
 */
export function SparklineMini({ values = [], color = 'var(--p-accent)', height = 32 }) {
  const clean = values.length >= 2 ? values : [0, ...values, values[0] || 0];
  const width = 104;
  const max = Math.max(1, ...clean);
  const min = Math.min(0, ...clean);
  const span = Math.max(1, max - min);
  const pts = clean.map((v, i) => {
    const x = (i / Math.max(1, clean.length - 1)) * width;
    const y = height - 4 - ((v - min) / span) * (height - 8);
    return `${x},${y}`;
  });
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="bna-sparkline" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}
