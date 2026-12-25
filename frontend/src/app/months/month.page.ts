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
import { formatKronor, formatKwh, formatPercent, formatPrice } from '../formatting/decimal';
import { Page } from '../page/page';
import { formatMonth } from './month';

interface Row {
  label: string;
  value: string;
  /** A sum of the rows above it. */
  total?: boolean;
}

interface Section {
  title: string;
  rows: Row[];
}

const perKwh = (value: number | null) => (value === null ? '–' : `${formatPrice(value)} kr/kWh`);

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
        { label: 'Värde per använd kWh', value: perKwh(result.valuePerUsedKwh) },
        { label: 'Värde per såld kWh', value: perKwh(result.valuePerSoldKwh) },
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
          : [{ label: 'Tidstariff', value: perKwh(month.timeOfUseGridPrice) }]),
        { label: 'Elhandel faktura', value: perKwh(month.fifteenMinuteSupplyPrice) },
        { label: 'Elhandel marknad', value: perKwh(month.variableSupplyPrice) },
      ],
    },
  ];
}

/** What one registered month was worth. */
@Component({
  selector: 'app-month-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Page, RouterLink],
  template: `
    <app-page [title]="title()">
      @if (failure() === 'missing') {
        <p class="text-muted">Månaden är inte registrerad.</p>
      } @else if (failure() === 'load') {
        <div role="alert" class="callout callout-danger items-center justify-between">
          Det gick inte att hämta månaden.
          <button type="button" class="btn btn-secondary btn-sm" (click)="load()">
            Försök igen
          </button>
        </div>
      }

      @for (section of sections(); track section.title) {
        <section class="card p-4 sm:p-6">
          <h2 class="mb-3 text-lg font-semibold">{{ section.title }}</h2>
          <dl class="flex flex-col text-sm">
            @for (row of section.rows; track row.label) {
              <div
                class="flex justify-between gap-3 border-t border-line py-2"
                [class.font-semibold]="row.total"
              >
                <dt [class.text-muted]="!row.total">{{ row.label }}</dt>
                <dd class="text-right whitespace-nowrap tabular-nums">{{ row.value }}</dd>
              </div>
            }
          </dl>
        </section>
      }

      @if (removeFailed()) {
        <p role="alert" class="callout callout-danger">Det gick inte att ta bort. Försök igen.</p>
      }
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a class="btn btn-ghost" routerLink="/ar">Till År</a>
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
                [disabled]="busy()"
                (click)="remove()"
              >
                Bekräfta borttagning
              </button>
            } @else {
              <button
                type="button"
                data-delete
                class="btn btn-danger-soft"
                (click)="confirming.set(true)"
              >
                Ta bort
              </button>
              <a class="btn btn-secondary" [routerLink]="['/manad', month(), 'andra']">Ändra</a>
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
  protected readonly removeFailed = signal(false);
  protected readonly title = computed(() => formatMonth(this.month()));
  protected readonly sections = computed(() => {
    const month = this.value();
    return month ? sectionsOf(month) : [];
  });

  private get url(): string {
    return `/api/months/${encodeURIComponent(this.month())}`;
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.failure.set(null);
    this.http.get<Month>(this.url).subscribe({
      next: (month) => this.value.set(month),
      error: (failure: unknown) =>
        this.failure.set(
          failure instanceof HttpErrorResponse && failure.status === 404 ? 'missing' : 'load',
        ),
    });
  }

  protected remove(): void {
    this.removeFailed.set(false);
    this.busy.set(true);
    this.http.delete(this.url).subscribe({
      next: () => void this.router.navigate(['/ar']),
      error: () => {
        this.busy.set(false);
        this.confirming.set(false);
        this.removeFailed.set(true);
      },
    });
  }
}
