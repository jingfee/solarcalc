import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Month } from '@solarcalc/shared';
import { FigureCard, type Row, type Section } from '../figures/figure-card';
import { formatKronor, formatKwh, formatPercent, formatPerKwh } from '../formatting/decimal';
import { OfflineDisabled } from '../offline/offline-disabled';
import { onRefresh, saveFailureMessage } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';
import { Page } from '../page/page';
import { formatMonth } from './month';

function sectionsOf(month: Month): Section[] {
  const { result } = month;
  const parts = result.solarGain;
  const money = (label: string, value: number): Row => ({ label, value: formatKronor(value) });
  return [
    {
      title: 'Solproduktion',
      rows: [
        money('Egenproduktion, eldistribution', parts.selfUsedGrid),
        money('Egenproduktion, elhandel', parts.selfUsedSupply),
        money('Inmatning eldist', parts.feedIn),
        money('Tjänat elhandel', parts.supplyEarnings),
        ...(parts.taxReduction === 0 ? [] : [money('Skattereduktion', parts.taxReduction)]),
        { ...money('Summa solproduktion', parts.total), total: true },
      ],
    },
    {
      title: 'Intjänat',
      rows: [
        money('Solproduktion', parts.total),
        money('Besparning tidstariff', result.timeOfUseGain),
        money('Besparning timpris', result.fifteenMinuteGain),
        { ...money('Totalt intjänat', result.gain), total: true },
      ],
    },
    {
      title: 'Kostnad',
      rows: [
        money('Kostnad utan anläggningen', result.costWithout),
        money('Kostnad med anläggningen', result.costWith),
      ],
    },
    {
      title: 'Nyckeltal',
      rows: [
        { label: 'Självförsörjning', value: formatPercent(result.selfSufficiency) },
        { label: 'Egenanvändning', value: formatPercent(result.selfUseShare) },
        { label: 'Värde per använd kWh', value: formatPerKwh(result.valuePerUsedKwh) },
        { label: 'Värde per såld kWh', value: formatPerKwh(result.valuePerSoldKwh) },
      ],
    },
    {
      title: 'Registrerat',
      rows: [
        { label: 'Köpt', value: formatKwh(month.bought) },
        { label: 'Producerat', value: formatKwh(month.produced) },
        { label: 'Inmatat', value: formatKwh(month.sold) },
        { label: 'Förbrukning egenproduktion', value: formatKwh(result.selfUsed) },
        ...(month.timeOfUseGridPrice === null
          ? []
          : [{ label: 'Tidstariff', value: formatPerKwh(month.timeOfUseGridPrice) }]),
        { label: 'Elhandel faktura', value: formatPerKwh(month.fifteenMinuteSupplyPrice) },
        { label: 'Elhandel marknad', value: formatPerKwh(month.variableSupplyPrice) },
      ],
    },
  ];
}

/** What one registered month was worth. */
@Component({
  selector: 'app-month-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FigureCard, OfflineDisabled, Page, ReadFailed, RouterLink],
  template: `
    <app-page [title]="title()" [fetchedAt]="[fetchedAt()]">
      @if (failure() === 'missing') {
        <p class="text-muted">Månaden är inte registrerad.</p>
      } @else if (failure() === 'load' && !value()) {
        <app-read-failed (retry)="load()">Det gick inte att hämta månaden.</app-read-failed>
      }

      @for (section of sections(); track section.title) {
        <app-figure-card [section]="section" />
      }

      @if (removeFailed(); as message) {
        <p role="alert" class="callout callout-danger">{{ message }}</p>
      }
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a class="btn btn-ghost" [routerLink]="yearLink()">Till År</a>
        @if (value()) {
          <div class="flex flex-wrap gap-2">
            @if (confirming()) {
              <button
                type="button"
                class="btn btn-ghost"
                [disabled]="busy()"
                (click)="confirming.set(false)"
              >
                Avbryt
              </button>
              <button
                type="button"
                data-confirm-delete
                class="btn btn-danger"
                [appOfflineDisabled]="busy()"
                (click)="remove()"
              >
                Bekräfta borttagning
              </button>
            } @else {
              <button
                type="button"
                data-delete
                class="btn btn-danger-soft"
                appOfflineDisabled
                (click)="confirming.set(true)"
              >
                Ta bort
              </button>
              <a
                class="btn btn-secondary"
                [routerLink]="['/manad', month(), 'andra']"
                appOfflineDisabled
                >Ändra</a
              >
            }
          </div>
        }
      </div>
    </app-page>
  `,
})
export class MonthPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  /** `YYYY-MM`, from the route. */
  readonly month = input.required<string>();

  protected readonly value = signal<Month | null>(null);
  protected readonly failure = signal<'missing' | 'load' | null>(null);
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly removeFailed = signal<string | null>(null);
  protected readonly fetchedAt = signal<Date | undefined>(undefined);
  protected readonly title = computed(() => formatMonth(this.month()));
  protected readonly yearLink = computed(() => ['/ar', this.month().slice(0, 4)]);
  protected readonly sections = computed(() => {
    const month = this.value();
    return month ? sectionsOf(month) : [];
  });

  private get url(): string {
    return `/api/months/${encodeURIComponent(this.month())}`;
  }

  constructor() {
    onRefresh(() => this.load());
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.failure.set(null);
    read<Month>(this.http, this.url).subscribe({
      next: ({ data, fetchedAt }) => {
        this.value.set(data);
        this.fetchedAt.set(fetchedAt);
      },
      error: (failure: unknown) => {
        const missing = failure instanceof HttpErrorResponse && failure.status === 404;
        if (missing) this.value.set(null);
        this.failure.set(missing ? 'missing' : 'load');
      },
    });
  }

  protected remove(): void {
    this.removeFailed.set(null);
    this.busy.set(true);
    this.http.delete(this.url).subscribe({
      next: () => void this.router.navigate(this.yearLink()),
      error: (failure: unknown) => {
        this.busy.set(false);
        this.confirming.set(false);
        this.removeFailed.set(
          saveFailureMessage(failure, 'Det gick inte att ta bort. Försök igen.'),
        );
      },
    });
  }
}
