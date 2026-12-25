import { A, useMemo, formatVND, formatDay } from './core';

const { Empty, Spin } = A;

export function formatAxis(value) {
  const abs = Math.abs(value);
  const trim = (n) => String(Number(n.toFixed(1))).replace('.', ',');
  if (abs >= 1e9) return `${trim(value / 1e9)} tỷ`;
  if (abs >= 1e6) return `${trim(value / 1e6)} tr`;
  if (abs >= 1e3) return `${trim(value / 1e3)}k`;
  return String(value);
}

const shortDay = (label) => {
  const full = formatDay(label);
  return full.length >= 10 ? full.slice(0, 5) : full;
};

const AXIS_TEXT = '#667085';
const GRID = '#eceef3';

const axisOptions = (count) => ({
  x: {
    title: false,
    line: false,
    tick: false,
    labelFill: AXIS_TEXT,
    labelFontSize: 12,
    labelAutoRotate: false,
    labelAutoHide: count > 16 ? { type: 'equidistant', keepHeader: true, keepTail: true } : false,
    transform: undefined
  },
  y: {
    title: false,
    line: false,
    tick: false,
    gridStroke: GRID,
    gridLineDash: [3, 3],
    gridLineWidth: 1,
    labelFill: AXIS_TEXT,
    labelFontSize: 12,
    labelFormatter: (v) => formatAxis(Number(v))
  }
});

const legendOptions = {
  color: {
    position: 'top',
    layout: { justifyContent: 'flex-start' },
    itemLabelFill: '#344054',
    itemLabelFontSize: 13,
    itemMarker: 'circle'
  }
};

export function TrendChart({ labels = [], series = [], height = 300 }) {
  const Plots = window.Plots;

  const { rows, colorScale } = useMemo(() => {
    const out = [];
    labels.forEach((label, i) => {
      series.forEach((s) => {
        out.push({ key: label, day: shortDay(label), full: formatDay(label), type: s.name, value: Number(s.data[i] || 0) });
      });
    });
    return {
      rows: out,
      colorScale: { domain: series.map((s) => s.name), range: series.map((s) => s.color) }
    };
  }, [labels, series]);

  if (!labels.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu trong kỳ" style={{ padding: '48px 0' }} />;
  }
  if (!Plots) {
    return <div style={{ padding: '48px 0', textAlign: 'center' }}><Spin /></div>;
  }

  return (
    <Plots.Column
      data={rows}
      height={height}
      autoFit
      xField="day"
      yField="value"
      colorField="type"
      group
      scale={{ color: colorScale, y: { nice: true } }}
      style={{ radiusTopLeft: 4, radiusTopRight: 4, maxWidth: labels.length <= 7 ? 38 : 22 }}
      axis={axisOptions(labels.length)}
      legend={legendOptions}
      tooltip={{
        title: (d) => d.full,
        items: [{ channel: 'y', valueFormatter: (v) => formatVND(v) }]
      }}
      interaction={{ tooltip: { shared: true } }}
      insetTop={12}
      animate={{ enter: { type: 'growInY', duration: 500 } }}
    />
  );
}
