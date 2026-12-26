import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { Tick, ValueTick } from './axis';

export interface LegendItem {
  label: string;
  colour: string;
  /** A bar is a square, a line a short stroke. */
  kind: 'fill' | 'line' | 'dashed';
}

/** One position along the x axis: what the tooltip says there, and its row in the table. */
export interface ChartPoint {
  label: string;
  values: { label: string; value: string; colour?: string }[];
}

/**
 * The card a chart sits in: title, value axis, tooltip, legend and the same figures as a table.
 * The points share the plot's width equally. The marks are projected into the plot, placed in
 * percent of it.
 */
@Component({
  selector: 'app-chart-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card block min-w-0 p-4 sm:p-6' },
  template: `
    <h2 class="mb-4 text-lg font-semibold">{{ title() }}</h2>
    <div class="flex gap-2">
      <div class="relative h-48 w-14 shrink-0" aria-hidden="true">
        @for (tick of yTicks(); track tick.pct) {
          <span
            class="absolute right-0 translate-y-1/2 text-[11px] whitespace-nowrap text-muted tabular-nums"
            [style.bottom.%]="tick.pct"
            >{{ tick.label }}</span
          >
        }
      </div>
      <div class="min-w-0 flex-1">
        <div
          data-plot
          class="relative h-48 touch-pan-y rounded-sm"
          tabindex="0"
          role="group"
          [attr.aria-label]="title() + '. Stega med piltangenterna.'"
          (keydown)="step($event)"
          (pointermove)="point($event)"
          (pointerdown)="point($event)"
          (pointerleave)="leave($event)"
          (blur)="active.set(null)"
        >
          @for (tick of yTicks(); track tick.pct) {
            <div
              class="absolute inset-x-0 border-t"
              [class]="tick.zero ? 'border-line-strong' : 'border-line'"
              [attr.data-zero]="tick.zero ? '' : null"
              [style.bottom.%]="tick.pct"
            ></div>
          }
          <ng-content />
          <div aria-live="polite">
            @if (tip(); as shown) {
              <div
                class="pointer-events-none absolute inset-y-0 w-px bg-line-strong"
                [style.left.%]="shown.pct"
              ></div>
              <div
                data-tooltip
                class="pointer-events-none absolute top-0 z-10 flex flex-col gap-1 rounded-[10px] border border-line-strong bg-surface-3 px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                [style.left.%]="shown.pct"
                [style.transform]="'translateX(-' + shown.pct + '%)'"
              >
                <span class="font-semibold">{{ shown.label }}</span>
                @for (row of shown.values; track row.label) {
                  <span class="flex items-center gap-2">
                    @if (row.colour) {
                      <span class="h-0.5 w-3 rounded" [style.background]="row.colour"></span>
                    }
                    <span class="text-muted">{{ row.label }}</span>
                    <span class="ml-auto pl-2 font-semibold tabular-nums">{{ row.value }}</span>
                  </span>
                }
              </div>
            }
          </div>
        </div>
        <div class="relative mt-1 h-4" aria-hidden="true">
          @for (tick of xTicks(); track tick.pct) {
            <!-- Centred on its point, but kept inside the plot at the edges. -->
            <span
              class="absolute -translate-x-1/2 text-[11px] whitespace-nowrap text-muted tabular-nums"
              [style.left]="'clamp(14px, ' + tick.pct + '%, calc(100% - 14px))'"
              >{{ tick.label }}</span
            >
          }
        </div>
      </div>
    </div>
    <p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      @for (item of legend(); track item.label) {
        <span class="flex items-center gap-1.5">
          @switch (item.kind) {
            @case ('fill') {
              <span class="size-2.5 rounded-sm" [style.background]="item.colour"></span>
            }
            @case ('line') {
              <span class="h-0.5 w-4 rounded" [style.background]="item.colour"></span>
            }
            @case ('dashed') {
              <span class="w-4 border-t-2 border-dashed" [style.border-color]="item.colour"></span>
            }
          }
          {{ item.label }}
        </span>
      }
    </p>
    <details class="mt-3 text-sm">
      <summary class="cursor-pointer text-muted">Visa som tabell</summary>
      <div class="mt-2 max-h-72 overflow-auto" tabindex="0">
        <table class="w-full text-right whitespace-nowrap tabular-nums">
          <thead class="text-xs text-muted">
            <tr>
              <th scope="col" class="py-1 pr-3 text-left font-normal">{{ pointName() }}</th>
              @for (column of points()[0]?.values ?? []; track column.label) {
                <th scope="col" class="py-1 pl-3 font-normal">{{ column.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of points(); track row.label) {
              <tr class="border-t border-line">
                <th scope="row" class="py-1 pr-3 text-left font-normal">{{ row.label }}</th>
                @for (cell of row.values; track cell.label) {
                  <td class="py-1 pl-3">{{ cell.value }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class ChartCard {
  readonly title = input.required<string>();
  /** What a point is, as the heading of the table's first column. */
  readonly pointName = input.required<string>();
  readonly points = input.required<ChartPoint[]>();
  readonly yTicks = input.required<ValueTick[]>();
  readonly xTicks = input.required<Tick[]>();
  readonly legend = input.required<LegendItem[]>();

  /** The point the pointer or the arrow keys are on. */
  protected readonly active = signal<number | null>(null);
  protected readonly tip = computed(() => {
    const index = this.active();
    const points = this.points();
    const point = index === null ? undefined : points[index];
    return point ? { ...point, pct: ((index! + 0.5) / points.length) * 100 } : null;
  });

  protected point(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.width <= 0) return;
    const index = Math.floor(((event.clientX - box.left) / box.width) * this.points().length);
    this.active.set(Math.min(Math.max(index, 0), this.points().length - 1));
  }

  /** A finger lifting also leaves; the tooltip then stays until something else is touched. */
  protected leave(event: PointerEvent): void {
    if (event.pointerType !== 'touch') this.active.set(null);
  }

  /** Starts from the newest point. */
  protected step(event: KeyboardEvent): void {
    if (event.key === 'Escape') return this.active.set(null);
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const last = this.points().length - 1;
    const from = this.active();
    this.active.set(from === null ? last : Math.min(Math.max(from + move, 0), last));
  }
}
