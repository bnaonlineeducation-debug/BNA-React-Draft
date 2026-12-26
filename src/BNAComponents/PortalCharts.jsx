/**
 * Clean, zero-dependency SVG charts for BNA Teacher, Student & Admin Portals.
 * Uses tabular numerals, semantic contrast, and accessible ARIA labels.
 */

export function TrendLineChart({
  data = [],
  valueKey = 'value',
  labelKey = 'label',
  strokeColor = '#0b41a1',
  ariaLabel = 'Score trend chart',
  height = 220,
}) {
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
    const val = Math.max(0, Math.min(100, Number(d[valueKey]) || 0));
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

  const gradId = `bna-area-${strokeColor.replace('#', '')}`;

  return (
    <div className="bna-chart-shell">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bna-svg-chart"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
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

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {points.length > 1 && (
          <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {points.map((p, idx) => (
          <g key={`${p.label}-${idx}`}>
            <title>{`${p.label}: ${p.val}%${p.meta ? ` (${p.meta})` : ''}`}</title>
            <circle cx={p.x} cy={p.y} r="5.5" fill="#ffffff" stroke={strokeColor} strokeWidth="2.5" />
            <text x={p.x} y={p.y - 11} textAnchor="middle" className="bna-chart-value">
              {p.val}%
            </text>
            <text x={p.x} y={height - 14} textAnchor="middle" className="bna-chart-label">
              {String(p.label).length > 12 ? `${String(p.label).slice(0, 11)}…` : p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function BarColumnChart({
  data = [],
  valueKey = 'value',
  labelKey = 'label',
  maxValue = 100,
  unit = '%',
  ariaLabel = 'Bar chart',
  height = 220,
}) {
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

  return (
    <div className="bna-chart-shell">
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

        {data.map((d, idx) => {
          const rawVal = Math.max(0, Number(d[valueKey]) || 0);
          const clamped = Math.min(safeMax, rawVal);
          const barH = Math.max(2, (clamped / safeMax) * plotH);
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const y = padTop + plotH - barH;
          const fill = d.color || (clamped >= 75 ? '#0b41a1' : clamped >= 50 ? '#c99a1e' : '#b91c1c');
          return (
            <g key={`${d[labelKey]}-${idx}`}>
              <title>{`${d[labelKey]}: ${rawVal}${unit}${d.meta ? ` · ${d.meta}` : ''}`}</title>
              <rect x={x} y={y} width={barW} height={barH} rx="5" fill={fill} />
              <text x={cx} y={y - 7} textAnchor="middle" className="bna-chart-value">
                {rawVal}
                {unit}
              </text>
              <text x={cx} y={height - 16} textAnchor="middle" className="bna-chart-label">
                {String(d[labelKey]).length > 12 ? `${String(d[labelKey]).slice(0, 11)}…` : d[labelKey]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function DonutRingChart({
  segments = [],
  centerLabel = '',
  centerValue = '',
  size = 152,
}) {
  const total = segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0);
  const strokeW = 16;
  const r = (size - strokeW) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="bna-donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerLabel || 'Distribution chart'}>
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
            return (
              <circle
                key={`${seg.label}-${i}`}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeW}
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-currentOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
          })}
        <text x="50%" y="48%" textAnchor="middle" className="bna-donut-center-val">
          {centerValue}
        </text>
        <text x="50%" y="62%" textAnchor="middle" className="bna-donut-center-lbl">
          {centerLabel}
        </text>
      </svg>

      <div className="bna-donut-legend">
        {segments.map((seg, i) => (
          <div key={`${seg.label}-leg-${i}`} className="bna-donut-legend-row">
            <span className="bna-donut-swatch" style={{ backgroundColor: seg.color }} aria-hidden="true" />
            <span className="bna-donut-legend-name">{seg.label}</span>
            <strong className="bna-donut-legend-num">{seg.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
