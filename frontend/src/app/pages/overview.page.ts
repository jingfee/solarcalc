import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { OverviewResponse } from '@solarcalc/shared';
import { AccumulatedGainChart } from '../charts/accumulated-gain-chart';
import { YearlyGainChart } from '../charts/yearly-gain-chart';
import { GAIN_PARTS } from '../figures/gain-parts';
import { FigureCard, type Section } from '../figures/figure-card';
import { formatKronor, formatPercent } from '../formatting/decimal';
import { formatMonth } from '../months/month';
import { OfflineDisabled } from '../offline/offline-disabled';
import { onRefresh } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';
import { Page } from '../page/page';

function paybackOf(overview: OverviewResponse) {
  const { paidBack, paidBackMonth, estimatedPaybackMonth, yearlyReturn } = overview;
  if (paidBack === null) return null;
  // Rounded down, so that it does not say 100 % while some is left.
  const shown = paidBack > 0 ? Math.floor(paidBack * 100 + 1e-9) / 100 : paidBack;
  const facts: { label: string; value: string }[] = [];
  if (paidBackMonth) {
    facts.push({ label: 'Återbetald', value: formatMonth(paidBackMonth) });
  } else if (estimatedPaybackMonth) {
    facts.push({ label: 'Beräknat återbetald', value: formatMonth(estimatedPaybackMonth) });
  }
  if (yearlyReturn !== null) {
    facts.push({ label: 'Årlig avkastning', value: formatPercent(yearlyReturn) });
  }
  return {
    percent: formatPercent(shown),
    kronor: `${formatKronor(overview.gain.total)} av ${formatKronor(overview.investment)}`,
    /** How far the progress bar is filled; it has no room for less than nothing or more than all. */
    filled: Math.round(Math.min(Math.max(shown, 0), 1) * 100),
    facts,
  };
}

function sectionsOf({ gain, lastTwelve, years }: OverviewResponse): Section[] {
  const sections: Section[] = [];
  if (years.length > 0) {
    sections.push({
      title: 'Intjänat sedan start',
      rows: [
        ...GAIN_PARTS.map(({ name, label }) => ({ label, value: formatKronor(gain[name]) })),
        { label: 'Totalt intjänat', value: formatKronor(gain.total), total: true },
      ],
    });
  }
  if (lastTwelve.months > 0) {
    sections.push({
      title:
        lastTwelve.months === 1
          ? 'Kostnad senaste registrerade månaden'
          : `Kostnad senaste ${lastTwelve.months} registrerade månaderna`,
      rows: [
        { label: 'Kostnad utan anläggningen', value: formatKronor(lastTwelve.costWithout) },
        { label: 'Kostnad med anläggningen', value: formatKronor(lastTwelve.costWith) },
      ],
    });
  }
  return sections;
}

/** The start page: how much of the setup has paid for itself. */
@Component({
  selector: 'app-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AccumulatedGainChart,
    FigureCard,
    OfflineDisabled,
    Page,
    ReadFailed,
    RouterLink,
    YearlyGainChart,
  ],
  template: `
    <app-page title="Översikt" [fetchedAt]="[fetchedAt()]">
      @if (loadFailed() && !value()) {
        <app-read-failed (retry)="load()">Det gick inte att hämta översikten.</app-read-failed>
      }

      @if (value(); as shown) {
        @if (shown.investment === 0) {
          <section class="card flex flex-col items-start gap-3 p-4 sm:p-6">
            <p class="text-muted">
              Lägg till vad anläggningen kostade för att se hur mycket som är återbetalat.
            </p>
            <a class="btn btn-secondary" routerLink="/installningar">Lägg till investering</a>
          </section>
        }
        @if (shown.registeredMonths === 0) {
          <section class="card flex flex-col items-start gap-3 p-4 sm:p-6">
            <p class="text-muted">Registrera en månad för att se vad anläggningen har gett.</p>
            <a class="btn btn-primary" routerLink="/manad/ny" appOfflineDisabled
              >Registrera månad</a
            >
          </section>
        }

        @if (payback(); as paid) {
          <section class="card flex flex-col gap-3 p-4 sm:p-6">
            <h2 class="text-lg font-semibold">Återbetalat</h2>
            <p class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span class="text-5xl font-semibold">{{ paid.percent }}</span>
              <span class="text-muted">{{ paid.kronor }}</span>
            </p>
            <div
              class="h-2 overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-label="Återbetalat"
              aria-valuemin="0"
              aria-valuemax="100"
              [attr.aria-valuenow]="paid.filled"
              [attr.aria-valuetext]="paid.percent"
            >
              <div class="h-full rounded-full bg-accent" [style.width.%]="paid.filled"></div>
            </div>
            @if (paid.facts.length > 0) {
              <dl class="grid grid-cols-2 gap-3">
                @for (fact of paid.facts; track fact.label) {
                  <div>
                    <dt class="text-xs text-muted">{{ fact.label }}</dt>
                    <dd class="text-lg font-semibold">{{ fact.value }}</dd>
                  </div>
                }
              </dl>
            }
          </section>
        }

        <div class="grid gap-4 empty:hidden sm:gap-5 md:grid-cols-2">
          @for (section of sections(); track section.title) {
            <app-figure-card [section]="section" />
          }
        </div>

        @if (shown.years.length > 0) {
          <app-yearly-gain-chart [years]="shown.years" />
          <app-accumulated-gain-chart [months]="shown.accumulated" />
        }
      }
    </app-page>
  `,
})
export class OverviewPage {
  private readonly http = inject(HttpClient);

  /** Null while loading and after a failure. */
  protected readonly value = signal<OverviewResponse | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly fetchedAt = signal<Date | undefined>(undefined);
  protected readonly payback = computed(() => {
    const overview = this.value();
    return overview ? paybackOf(overview) : null;
  });
  protected readonly sections = computed(() => {
    const overview = this.value();
    return overview ? sectionsOf(overview) : [];
  });

  constructor() {
    this.load();
    onRefresh(() => this.load());
  }

  protected load(): void {
    this.loadFailed.set(false);
    read<OverviewResponse>(this.http, '/api/overview').subscribe({
      next: ({ data, fetchedAt }) => {
        this.value.set(data);
        this.fetchedAt.set(fetchedAt);
      },
      error: () => this.loadFailed.set(true),
    });
  }
}
