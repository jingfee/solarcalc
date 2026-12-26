import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { GainParts, OverviewResponse } from '@solarcalc/shared';
import { formatKronor } from '../formatting/decimal';
import { kronorAxis } from './axis';
import { ChartCard, type ChartPoint, type LegendItem } from './chart-card';

type Part = Exclude<keyof GainParts, 'total'>;

/** In stacking order, which the colours are validated for, on the card's dark surface. */
export const GAIN_PARTS: readonly { name: Part; label: string; colour: string }[] = [
  { name: 'solarGain', label: 'Solproduktion', colour: '#d28e05' },
  { name: 'timeOfUseGain', label: 'Besparning tidstariff', colour: '#00a888' },
  { name: 'fifteenMinuteGain', label: 'Besparning timpris', colour: '#e76624' },
  { name: 'adjustments', label: 'Övriga poster', colour: '#338ced' },
];

const LEGEND: LegendItem[] = GAIN_PARTS.map(({ label, colour }) => ({
  label,
  colour,
  kind: 'fill',
}));

/** The ends of the two stacks of a year: gains upwards from zero, losses downwards. */
const extent = (parts: GainParts, sign: 1 | -1) =>
  GAIN_PARTS.reduce((end, { name }) => end + sign * Math.max(sign * parts[name], 0), 0);

/** The gain of every year as a stacked bar, one segment per part. */
@Component({
  selector: 'app-yearly-gain-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCard],
  template: `
    <app-chart-card
      data-chart="per-year"
      title="Intjänat per år"
      pointName="År"
      [points]="points()"
      [yTicks]="axis().ticks"
      [xTicks]="xTicks()"
      [legend]="legend"
    >
      <div class="absolute inset-0 flex" aria-hidden="true">
        @for (bar of bars(); track bar.year) {
          <div class="relative h-full min-w-0 flex-1">
            @for (segment of bar.segments; track segment.name) {
              <div
                class="absolute left-1/2 w-3/5 max-w-6 -translate-x-1/2 border-y border-surface-1"
                [class]="segment.end"
                [attr.data-segment]="bar.year + '-' + segment.name"
                [style.top.%]="segment.top"
                [style.height.%]="segment.height"
                [style.background]="segment.colour"
              ></div>
            }
          </div>
        }
      </div>
    </app-chart-card>
  `,
})
export class YearlyGainChart {
  readonly years = input.required<OverviewResponse['years']>();

  protected readonly legend = LEGEND;
  protected readonly axis = computed(() =>
    kronorAxis(this.years().flatMap((year) => [extent(year, 1), extent(year, -1)])),
  );
  protected readonly bars = computed(() => {
    const { top } = this.axis();
    return this.years().map((year) => {
      let above = 0;
      let below = 0;
      const segments = GAIN_PARTS.filter(({ name }) => year[name] !== 0).map(({ name, colour }) => {
        const value = year[name];
        const from = value > 0 ? above : below;
        const to = from + value;
        if (value > 0) above = to;
        else below = to;
        const upper = top(Math.max(from, to));
        return { name, colour, top: upper, height: top(Math.min(from, to)) - upper, end: '' };
      });
      // Only the outermost segment of each stack is rounded.
      const highest = segments.filter(({ name }) => year[name] > 0).at(-1);
      const lowest = segments.filter(({ name }) => year[name] < 0).at(-1);
      if (highest) highest.end = 'rounded-t';
      if (lowest) lowest.end = 'rounded-b';
      return { year: year.year, segments };
    });
  });
  protected readonly xTicks = computed(() => {
    const years = this.years();
    // Every label would not fit on a phone after many years.
    const every = Math.ceil(years.length / 6);
    return years
      .map(({ year }, index) => ({
        label: String(year),
        pct: ((index + 0.5) / years.length) * 100,
      }))
      .filter((_, index) => (years.length - 1 - index) % every === 0);
  });
  protected readonly points = computed<ChartPoint[]>(() =>
    this.years().map((year) => ({
      label: String(year.year),
      values: [
        ...GAIN_PARTS.map(({ name, label, colour }) => ({
          label,
          colour,
          value: formatKronor(year[name]),
        })),
        { label: 'Intjänat', value: formatKronor(year.total) },
      ],
    })),
  );
}
