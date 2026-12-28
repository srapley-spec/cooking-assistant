import { PLOT, type PlotLine, type PlotView } from '../plot/plot-view.ts';
import { Card } from './card.tsx';
import './temperature-plot.css';
import { Caption, CardTitle } from './text.tsx';

function Grid({ view }: { view: PlotView }) {
  return (
    <g class="plot__grid">
      {view.heats.map(({ at, text }) => (
        <g key={text}>
          <line x1={PLOT.left} x2={PLOT.right} y1={at} y2={at} />
          <text class="plot__heat" x={PLOT.left} y={at} dx={-6} dy="0.32em">
            {text}
          </text>
        </g>
      ))}
      {view.times.map(({ at, text }) => (
        <text key={text} class="plot__time" x={at} y={PLOT.height} dy={-8}>
          {text}
        </text>
      ))}
    </g>
  );
}

function Line({ line }: { line: PlotLine }) {
  const { forecast, end } = line;
  return (
    <g class={`plot__series plot__series--${line.number}`}>
      {line.previous && <polyline class="plot__previous" points={line.previous} />}
      {forecast && (
        <line
          class="plot__forecast"
          x1={forecast.from.x}
          y1={forecast.from.y}
          x2={forecast.to.x}
          y2={forecast.to.y}
        />
      )}
      <polyline class="plot__line" points={line.points} />
      <circle cx={end.x} cy={end.y} r={5} />
      <text class="plot__end" x={PLOT.right} y={line.labelY} dx={6} dy="0.32em">
        {`P${line.number}`}
      </text>
    </g>
  );
}

function Legend({ view }: { view: PlotView }) {
  return (
    <ul class="plot__legend">
      {view.lines.map(({ number, name }) => (
        <li key={number} class={`caption plot__series--${number}`}>
          <span class="plot__key" />
          {`${name} · P${number}`}
        </li>
      ))}
    </ul>
  );
}

/** Every probe's temperature so far, its target, and where the forecast says it is going. */
export function TemperaturePlot({ view }: { view: PlotView | null }) {
  if (!view) return null;
  const hasPrevious = view.lines.some(({ previous }) => previous !== null);
  return (
    <Card>
      <CardTitle>Core temperature, °C</CardTitle>
      <Caption>{hasPrevious ? 'Dashed: forecast. Faint: last time.' : 'Dashed: forecast.'}</Caption>
      <Legend view={view} />
      <svg
        class="plot"
        viewBox={`0 0 ${PLOT.width} ${PLOT.height}`}
        role="img"
        aria-label={view.summary}
      >
        <Grid view={view} />
        {view.targets.map(({ number, y, labelY, text }) => (
          <g key={number} class={`plot__series--${number}`}>
            <line class="plot__target" x1={PLOT.left} x2={PLOT.right} y1={y} y2={y} />
            <text class="plot__target-name" x={PLOT.left} y={labelY} dx={3} dy={-4}>
              {text}
            </text>
          </g>
        ))}
        <line class="plot__now" x1={view.nowX} x2={view.nowX} y1={PLOT.top} y2={PLOT.bottom} />
        {view.lines.map((line) => (
          <Line key={line.number} line={line} />
        ))}
      </svg>
    </Card>
  );
}
