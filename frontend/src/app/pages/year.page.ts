import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injectable,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Figures, YearResponse } from '@solarcalc/shared';
import { GAIN_PARTS, gainPartLabel } from '../figures/gain-parts';
import { FigureCard, type Section } from '../figures/figure-card';
import { formatPercent, formatPerKwh, formatWhole, formatWholeChange } from '../formatting/decimal';
import { MONTH_NAMES } from '../months/month';
import { OfflineDisabled } from '../offline/offline-disabled';
import { Offline } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';
import { Page } from '../page/page';

interface Column {
  name: keyof Figures;
  label: string;
  /** For narrow screens, where the full label does not fit. CONTEXT.md lists these. */
  short?: string;
  /** The chart colour of a part of the gain. */
  colour?: string;
}

const gainColumn = (name: 'solarGain' | 'timeOfUseGain' | 'fifteenMinuteGain', short: string) => ({
  name,
  short,
  label: gainPartLabel(name),
  colour: GAIN_PARTS.find((part) => part.name === name)!.colour,
});

/** The table shows one of these at a time, so that there are few numbers to tell apart. */
const VIEWS = {
  gain: {
    label: 'Intjänat (kr)',
    columns: [
      gainColumn('solarGain', 'Sol'),
      gainColumn('timeOfUseGain', 'Tids\u00adtariff'),
      gainColumn('fifteenMinuteGain', 'Tim\u00adpris'),
      { name: 'gain', label: 'Intjänat' },
    ],
  },
  energy: {
    label: 'Energi (kWh)',
    columns: [
      { name: 'bought', label: 'Köpt' },
      { name: 'produced', label: 'Producerat', short: 'Produ\u00adcerat' },
      { name: 'sold', label: 'Inmatat' },
      {
        name: 'selfUsed',
        label: 'Förbrukning egenproduktion',
        short: 'Egen\u00adförbrukat',
      },
    ],
  },
} satisfies Record<string, { label: string; columns: Column[] }>;

type View = keyof typeof VIEWS;

/** Outlives the page: `/ar` and `/ar/:year` are different routes, so switching can recreate it. */
@Injectable({ providedIn: 'root' })
class YearViewChoice {
  readonly view = signal<View>('gain');
}

function monthsOf({ months }: YearResponse, columns: readonly Column[]) {
  return months.map((month) => {
    const registered = month.status === 'registered' ? month : null;
    const change = registered?.changeFromYearBefore ?? null;
    const { name } = MONTH_NAMES[Number(month.month.slice(5)) - 1]!;
    return {
      id: month.month,
      name,
      short: name.slice(0, 3),
      status: month.status,
      cells: registered
        ? columns.map((column) => ({
            name: column.name,
            value: formatWhole(registered.figures[column.name]),
          }))
        : [],
      change: change === null ? null : { value: formatWholeChange(change), better: change >= 0.5 },
    };
  });
}

/** What the year was worth, and what that is made of. */
function summaryOf(year: YearResponse) {
  return {
    total: `${formatWhole(year.gain)} kr`,
    parts: GAIN_PARTS.map(({ name, label, colour }) => ({
      label,
      colour,
      value: `${formatWhole(name === 'adjustments' ? year.adjustments : year.totals[name])} kr`,
    })),
  };
}

function sectionsOf(year: YearResponse): Section[] {
  const kronor = (value: number) => `${formatWhole(value)} kr`;
  // Two decimals are enough for an average.
  const perKwh = (value: number | null) =>
    formatPerKwh(value === null ? null : Math.round(value * 100) / 100);
  return [
    {
      title: 'Nyckeltal',
      rows: [
        { label: 'Självförsörjning', value: formatPercent(year.selfSufficiency) },
        { label: 'Egenanvändning', value: formatPercent(year.selfUseShare) },
        { label: 'Värde per använd kWh', value: perKwh(year.valuePerUsedKwh) },
        { label: 'Värde per såld kWh', value: perKwh(year.valuePerSoldKwh) },
      ],
    },
    {
      title: 'Kostnad',
      rows: [
        { label: 'Kostnad utan anläggningen', value: kronor(year.costWithout) },
        { label: 'Kostnad med anläggningen', value: kronor(year.costWith) },
      ],
    },
  ];
}

/** A calendar year: its twelve months and its totals. */
@Component({
  selector: 'app-year-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FigureCard, OfflineDisabled, Page, ReadFailed, RouterLink],
  template: `
    <app-page title="År" [fetchedAt]="[fetchedAt()]">
      <div class="flex flex-wrap items-center justify-between gap-3">
        @if (value(); as shown) {
          <nav aria-label="Välj år" class="flex items-center gap-2">
            @if (shown.year > shown.firstYear) {
              <a
                class="btn btn-secondary"
                [routerLink]="['/ar', shown.year - 1]"
                [attr.aria-label]="'Visa ' + (shown.year - 1)"
                >‹</a
              >
            } @else {
              <button type="button" class="btn btn-secondary" disabled aria-label="Tidigare år">
                ‹
              </button>
            }
            <span class="min-w-14 text-center text-lg font-semibold tabular-nums">
              {{ shown.year }}
            </span>
            @if (shown.year < shown.lastYear) {
              <a
                class="btn btn-secondary"
                [routerLink]="['/ar', shown.year + 1]"
                [attr.aria-label]="'Visa ' + (shown.year + 1)"
                >›</a
              >
            } @else {
              <button type="button" class="btn btn-secondary" disabled aria-label="Senare år">
                ›
              </button>
            }
          </nav>
        }
        <a class="btn btn-primary ml-auto" routerLink="/manad/ny" appOfflineDisabled
          >Registrera månad</a
        >
      </div>

      @if (loadFailed() && !value()) {
        <app-read-failed (retry)="retry()">Det gick inte att hämta året.</app-read-failed>
      }

      @if (value(); as shown) {
        @if (summary(); as sum) {
          <section class="card flex flex-col gap-4 p-4 sm:p-6" data-summary>
            <h2 class="flex flex-col">
              <span class="text-sm font-normal text-muted">Totalt intjänat {{ shown.year }}</span>
              <span class="text-4xl font-semibold tabular-nums">{{ sum.total }}</span>
            </h2>
            <dl class="grid grid-cols-2 gap-x-3 gap-y-3 border-t border-line pt-4 md:grid-cols-4">
              @for (part of sum.parts; track part.label) {
                <div>
                  <dt class="flex items-center gap-1.5 text-xs text-muted">
                    <span class="size-2.5 shrink-0 rounded-sm" [style.background]="part.colour">
                    </span>
                    {{ part.label }}
                  </dt>
                  <dd class="text-lg font-semibold tabular-nums">{{ part.value }}</dd>
                </div>
              }
            </dl>
          </section>
        }

        <section class="card px-3 pb-1 sm:px-6" aria-label="Månader">
          <div class="flex flex-wrap items-center justify-between gap-3 py-3 sm:py-4">
            <h2 class="text-lg font-semibold">Månader</h2>
            <div class="flex rounded-xl bg-surface-2 p-1" role="group" aria-label="Visa">
              @for (option of views; track option.name) {
                <button
                  type="button"
                  class="cursor-pointer rounded-lg px-3 py-1.5 text-[13px] font-semibold"
                  [class]="view() === option.name ? 'bg-surface-3 text-ink' : 'text-muted'"
                  [attr.aria-pressed]="view() === option.name"
                  (click)="view.set(option.name)"
                >
                  {{ option.label }}
                </button>
              }
            </div>
          </div>
          <table class="w-full text-right text-[13px] tabular-nums sm:text-sm">
            <thead class="align-bottom text-xs text-muted">
              <tr>
                <th scope="col" class="w-[14%] pb-2 text-left font-normal sm:w-[20%]">Månad</th>
                @for (column of columns(); track column.name) {
                  <th
                    scope="col"
                    class="pb-2 pl-2 font-normal"
                    [class.text-ink]="column.name === 'gain' && compared()"
                  >
                    <span class="inline-flex items-center justify-end gap-1.5">
                      @if (column.colour) {
                        <span
                          class="size-2 shrink-0 rounded-sm"
                          [style.background]="column.colour"
                          aria-hidden="true"
                        ></span>
                      }
                      <span>
                        @if (column.short) {
                          <span class="sm:hidden" aria-hidden="true">{{ column.short }}</span>
                          <span class="max-sm:sr-only">{{ column.label }}</span>
                        } @else {
                          {{ column.label }}
                        }
                      </span>
                    </span>
                    @if (column.name === 'gain' && compared()) {
                      <span class="block text-[11px] whitespace-nowrap opacity-70"
                        >mot {{ shown.year - 1 }}</span
                      >
                    }
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (month of months(); track month.id) {
                <tr
                  class="h-12 border-t border-line"
                  [class.hover:bg-surface-2]="month.status === 'registered'"
                  [attr.data-month]="month.id"
                >
                  <th scope="row" class="relative text-left font-semibold">
                    @if (month.status === 'registered') {
                      <a class="after:absolute after:inset-0" [routerLink]="['/manad', month.id]">
                        <span class="sm:hidden" aria-hidden="true">{{ month.short }}</span>
                        <span class="max-sm:sr-only">{{ month.name }}</span>
                      </a>
                    } @else {
                      <span class="text-muted">
                        <span class="sm:hidden" aria-hidden="true">{{ month.short }}</span>
                        <span class="max-sm:sr-only">{{ month.name }}</span>
                      </span>
                    }
                  </th>
                  @if (month.status === 'registered') {
                    @for (cell of month.cells; track cell.name) {
                      <td class="relative py-1 pl-2 whitespace-nowrap">
                        <!-- For the pointer only: the name is the row's link for everyone else. -->
                        <a
                          class="absolute inset-0"
                          tabindex="-1"
                          aria-hidden="true"
                          [routerLink]="['/manad', month.id]"
                        ></a>
                        <span [class.font-semibold]="cell.name === 'gain'">{{ cell.value }}</span>
                        @if (cell.name === 'gain' && month.change) {
                          <span
                            class="block text-[11px] leading-tight"
                            [class]="month.change.better ? 'text-positive/70' : 'text-muted/70'"
                            >{{ month.change.value }}</span
                          >
                        }
                      </td>
                    }
                  } @else {
                    <td class="pl-2" [attr.colspan]="columns().length">
                      <div class="flex items-center justify-between gap-2 text-left">
                        @if (month.status === 'unregistered') {
                          <span class="text-warning">Inte registrerad</span>
                          <a
                            class="btn btn-secondary btn-sm shrink-0"
                            routerLink="/manad/ny"
                            [queryParams]="{ startMonth: month.id }"
                            [attr.aria-label]="'Registrera ' + month.name.toLowerCase()"
                            appOfflineDisabled
                          >
                            Registrera
                          </a>
                        } @else {
                          <span class="text-muted">Inte slut ännu</span>
                        }
                      </div>
                    </td>
                  }
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="h-12 border-t border-line-strong font-semibold" data-totals>
                <th scope="row" class="text-left">Summa månader</th>
                @for (total of totals(); track total.name) {
                  <td class="pl-2 whitespace-nowrap">{{ total.value }}</td>
                }
              </tr>
            </tfoot>
          </table>
        </section>

        <div class="grid gap-4 sm:gap-5 md:grid-cols-2">
          @for (section of sections(); track section.title) {
            <app-figure-card [section]="section" />
          }
        </div>
      }
    </app-page>
  `,
})
export class YearPage {
  /** From the route; absent for the ongoing year. */
  readonly year = input<string>();

  private readonly http = inject(HttpClient);
  private readonly offline = inject(Offline);

  protected readonly views = (Object.keys(VIEWS) as View[]).map((name) => ({
    name,
    label: VIEWS[name].label,
  }));
  protected readonly view = inject(YearViewChoice).view;
  protected readonly columns = computed<readonly Column[]>(() => VIEWS[this.view()].columns);
  /** Null while loading and after a failure. */
  protected readonly value = signal<YearResponse | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly fetchedAt = signal<Date | undefined>(undefined);
  /** The address of the year `value` is for. */
  private shownUrl = '';
  /** Bumped to fetch the same year again. */
  private readonly attempt = signal(0);
  protected readonly months = computed(() => {
    const year = this.value();
    return year ? monthsOf(year, this.columns()) : [];
  });
  protected readonly compared = computed(() => this.months().some((month) => month.change));
  protected readonly totals = computed(() => {
    const year = this.value();
    return year
      ? this.columns().map(({ name }) => ({ name, value: formatWhole(year.totals[name]) }))
      : [];
  });
  protected readonly summary = computed(() => {
    const year = this.value();
    return year ? summaryOf(year) : null;
  });
  protected readonly sections = computed(() => {
    const year = this.value();
    return year ? sectionsOf(year) : [];
  });

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      this.offline.refreshed();
      const url = `/api/years/${encodeURIComponent(this.year() ?? 'current')}`;
      // The same year fetched again stays on screen meanwhile.
      if (url !== this.shownUrl) {
        this.shownUrl = url;
        this.value.set(null);
        this.fetchedAt.set(undefined);
      }
      this.loadFailed.set(false);
      const request = read<YearResponse>(this.http, url).subscribe({
        next: ({ data, fetchedAt }) => {
          this.value.set(data);
          this.fetchedAt.set(fetchedAt);
        },
        error: () => this.loadFailed.set(true),
      });
      // A late answer must not replace the year switched to.
      onCleanup(() => request.unsubscribe());
    });
  }

  protected retry(): void {
    this.attempt.update((attempt) => attempt + 1);
  }
}
