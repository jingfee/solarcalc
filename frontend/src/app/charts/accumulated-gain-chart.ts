import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { OverviewResponse } from '@solarcalc/shared';
import { formatKronor } from '../formatting/decimal';
import { formatMonth } from '../months/month';
import { kronorAxis } from './axis';
import { ChartCard, type ChartPoint, type LegendItem } from './chart-card';

const GAIN = 'var(--color-accent)';
const INVESTMENT = 'var(--color-muted)';

const LEGEND: LegendItem[] = [
  { label: 'Ackumulerat intjänat', colour: GAIN, kind: 'line' },
  { label: 'Investerat', colour: INVESTMENT, kind: 'dashed' },
];

/** All gain so far, month by month, against what had been invested by then. */
@Component({
  selector: 'app-accumulated-gain-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCard],
  template: `
    <app-chart-card
      data-chart="accumulated"
      title="Intjänat mot investerat"
      pointName="Månad"
      [points]="points()"
      [yTicks]="axis().ticks"
      [xTicks]="xTicks()"
      [legend]="legend"
    >
      <svg
        class="absolute inset-0 size-full overflow-visible"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <polyline
          data-line="investment"
          [attr.points]="investmentLine()"
          [attr.stroke]="investmentColour"
          stroke-width="1.5"
          stroke-dasharray="6 4"
          vector-effect="non-scaling-stroke"
        />
        <polyline
          data-line="gain"
          [attr.points]="gainLine()"
          [attr.stroke]="gainColour"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    </app-chart-card>
  `,
})
export class AccumulatedGainChart {
  readonly months = input.required<OverviewResponse['accumulated']>();

  protected readonly legend = LEGEND;
  protected readonly gainColour = GAIN;
  protected readonly investmentColour = INVESTMENT;
  protected readonly axis = computed(() =>
    kronorAxis(this.months().flatMap(({ gain, investment }) => [gain, investment])),
  );
  /** Each point in the middle of its month. */
  protected readonly gainLine = computed(() => {
    const months = this.months();
    const { top } = this.axis();
    const width = 100 / months.length;
    const points = months.map(({ gain }, index) => `${(index + 0.5) * width},${top(gain)}`);
    // A single month has no line between points, so it is drawn flat across.
    if (months.length === 1) return `0,${top(months[0]!.gain)} 100,${top(months[0]!.gain)}`;
    return points.join(' ');
  });
  /** A step per month: flat through it, then straight up to the next. */
  protected readonly investmentLine = computed(() => {
    const months = this.months();
    const { top } = this.axis();
    const width = 100 / months.length;
    return months
      .flatMap(({ investment }, index) => [
        `${index * width},${top(investment)}`,
        `${(index + 1) * width},${top(investment)}`,
      ])
      .join(' ');
  });
  /** At each January, or every few, so the labels fit on a phone. */
  protected readonly xTicks = computed(() => {
    const months = this.months();
    const placed = months.map(({ month }, index) => ({
      month,
      pct: ((index + 0.5) / months.length) * 100,
    }));
    let januaries = placed.filter(({ month }) => month.endsWith('-01'));
    // Within one year there may be no January; the first month then says which year it is.
    if (januaries.length === 0) januaries = placed.slice(0, 1);
    const every = Math.ceil(januaries.length / 6);
    return januaries
      .filter((_, index) => index % every === 0)
      .map(({ month, pct }) => ({ label: month.slice(0, 4), pct }));
  });
  protected readonly points = computed<ChartPoint[]>(() =>
    this.months().map(({ month, gain, investment }) => ({
      label: formatMonth(month),
      values: [
        { label: 'Intjänat', colour: GAIN, value: formatKronor(gain) },
        { label: 'Investerat', colour: INVESTMENT, value: formatKronor(investment) },
      ],
    })),
  );
}
