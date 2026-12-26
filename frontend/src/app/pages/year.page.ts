import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Figures, YearResponse } from '@solarcalc/shared';
import { gainPartLabel } from '../figures/gain-parts';
import { FigureCard, type Row, type Section } from '../figures/figure-card';
import {
  formatKronor,
  formatKronorChange,
  formatKwh,
  formatPercent,
  formatPerKwh,
} from '../formatting/decimal';
import { MONTH_NAMES } from '../months/month';
import { Page } from '../page/page';

interface Column {
  name: keyof Figures;
  label: string;
  format: (value: number) => string;
}

const COLUMNS: readonly Column[] = [
  { name: 'bought', label: 'Köpt', format: formatKwh },
  { name: 'produced', label: 'Producerat', format: formatKwh },
  { name: 'sold', label: 'Inmatat', format: formatKwh },
  { name: 'selfUsed', label: 'Förbrukning egenproduktion', format: formatKwh },
  { name: 'solarGain', label: gainPartLabel('solarGain'), format: formatKronor },
  { name: 'timeOfUseGain', label: gainPartLabel('timeOfUseGain'), format: formatKronor },
  { name: 'fifteenMinuteGain', label: gainPartLabel('fifteenMinuteGain'), format: formatKronor },
  { name: 'gain', label: 'Intjänat', format: formatKronor },
];

function monthsOf({ year, months }: YearResponse) {
  return months.map((month) => {
    const registered = month.status === 'registered' ? month : null;
    const change = registered?.changeFromYearBefore ?? null;
    return {
      id: month.month,
      name: MONTH_NAMES[Number(month.month.slice(5)) - 1]!.name,
      status: month.status,
      cells: registered
        ? COLUMNS.map(({ name, label, format }) => ({
            name,
            label,
            value: format(registered.figures[name]),
          }))
        : [],
      change: change === null ? null : `${formatKronorChange(change)} mot ${year - 1}`,
    };
  });
}

function sectionsOf(year: YearResponse): Section[] {
  const { totals } = year;
  const money = (label: string, value: number): Row => ({ label, value: formatKronor(value) });
  return [
    {
      title: 'Årets summor',
      rows: [
        // Every column but the gain, which is split below to show the adjustments.
        ...COLUMNS.filter(({ name }) => name !== 'gain').map(({ name, label, format }) => ({
          label,
          value: format(totals[name]),
        })),
        { ...money('Summa månader', totals.gain), total: true },
        money('Övriga poster', year.adjustments),
        { ...money('Totalt intjänat', year.gain), total: true },
      ],
    },
    {
      title: 'Nyckeltal',
      rows: [
        { label: 'Självförsörjning', value: formatPercent(year.selfSufficiency) },
        { label: 'Egenanvändning', value: formatPercent(year.selfUseShare) },
        { label: 'Värde per använd kWh', value: formatPerKwh(year.valuePerUsedKwh) },
        { label: 'Värde per såld kWh', value: formatPerKwh(year.valuePerSoldKwh) },
      ],
    },
    {
      title: 'Kostnad',
      rows: [
        money('Kostnad utan anläggningen', year.costWithout),
        money('Kostnad med anläggningen', year.costWith),
      ],
    },
  ];
}

/** A calendar year: its twelve months and its totals. */
@Component({
  selector: 'app-year-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FigureCard, Page, RouterLink],
  template: `
    <app-page title="År">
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
        <a class="btn btn-primary ml-auto" routerLink="/manad/ny">Registrera månad</a>
      </div>

      @if (loadFailed()) {
        <div role="alert" class="callout callout-danger items-center justify-between">
          Det gick inte att hämta året.
          <button type="button" class="btn btn-secondary btn-sm" (click)="retry()">
            Försök igen
          </button>
        </div>
      }

      @if (value()) {
        <!-- Cards of named figures on narrow screens, a table from xl. -->
        <section class="card px-4 sm:px-6" aria-label="Månader">
          <div
            class="hidden items-end gap-2 border-b border-line py-3 text-right text-xs text-muted xl:grid xl:grid-cols-[repeat(8,minmax(0,1fr))_minmax(0,1.4fr)]"
            aria-hidden="true"
          >
            <span class="text-left">Månad</span>
            @for (column of columns; track column.name) {
              <span class="hyphens-auto">{{ column.label }}</span>
            }
          </div>
          <ul class="flex flex-col divide-y divide-line">
            @for (month of months(); track month.id) {
              <li
                class="relative grid grid-cols-2 items-start gap-x-3 gap-y-2 py-3 text-sm sm:grid-cols-4 xl:grid-cols-[repeat(8,minmax(0,1fr))_minmax(0,1.4fr)] xl:gap-x-2"
                [attr.data-month]="month.id"
              >
                @if (month.status === 'registered') {
                  <!-- The link covers the row. -->
                  <a
                    class="col-span-full font-semibold after:absolute after:inset-0 xl:col-span-1"
                    [routerLink]="['/manad', month.id]"
                    >{{ month.name }}</a
                  >
                  <dl class="contents">
                    @for (cell of month.cells; track cell.name) {
                      <div class="xl:text-right" [class.font-semibold]="cell.name === 'gain'">
                        <dt class="text-xs font-normal text-muted xl:sr-only">{{ cell.label }}</dt>
                        <dd class="tabular-nums">{{ cell.value }}</dd>
                        @if (cell.name === 'gain' && month.change) {
                          <dd class="text-xs font-normal text-muted tabular-nums">
                            {{ month.change }}
                          </dd>
                        }
                      </div>
                    }
                  </dl>
                } @else {
                  <div
                    class="col-span-full flex min-h-[34px] items-center justify-between gap-3 text-muted"
                  >
                    <span class="flex flex-col sm:flex-row">
                      <span class="min-w-24 font-semibold">{{ month.name }}</span>
                      @if (month.status === 'unregistered') {
                        <span class="text-warning">Inte registrerad</span>
                      } @else {
                        <span>Inte slut ännu</span>
                      }
                    </span>
                    @if (month.status === 'unregistered') {
                      <a
                        class="btn btn-secondary btn-sm shrink-0"
                        routerLink="/manad/ny"
                        [queryParams]="{ startMonth: month.id }"
                        [attr.aria-label]="'Registrera ' + month.name.toLowerCase()"
                      >
                        Registrera
                      </a>
                    }
                  </div>
                }
              </li>
            }
          </ul>
        </section>

        @for (section of sections(); track section.title) {
          <app-figure-card [section]="section" />
        }
      }
    </app-page>
  `,
})
export class YearPage {
  /** From the route; absent for the ongoing year. */
  readonly year = input<string>();

  private readonly http = inject(HttpClient);

  protected readonly columns = COLUMNS;
  /** Null while loading and after a failure. */
  protected readonly value = signal<YearResponse | null>(null);
  protected readonly loadFailed = signal(false);
  /** Bumped to fetch the same year again. */
  private readonly attempt = signal(0);
  protected readonly months = computed(() => {
    const year = this.value();
    return year ? monthsOf(year) : [];
  });
  protected readonly sections = computed(() => {
    const year = this.value();
    return year ? sectionsOf(year) : [];
  });

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      const url = `/api/years/${encodeURIComponent(this.year() ?? 'current')}`;
      this.value.set(null);
      this.loadFailed.set(false);
      const request = this.http.get<YearResponse>(url).subscribe({
        next: (year) => this.value.set(year),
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
