import { NgTemplateOutlet } from '@angular/common';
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
import type {
  Month,
  MonthsResponse,
  VariableSupplyPriceResponse,
  YearlyPrices,
} from '@solarcalc/shared';
import { forkJoin } from 'rxjs';
import { formatDecimalInput, parseDecimal } from '../formatting/decimal';
import { OfflineDisabled } from '../offline/offline-disabled';
import { onRefresh, saveFailureMessage } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';
import { Page } from '../page/page';
import { formatMonth, isWinterMonth, MONTH_NAMES, previousMonth } from './month';
import {
  type Draft,
  draftOf,
  EMPTY_DRAFT,
  fifteenMinutePrice,
  FIELDS,
  readValues,
} from './month-values';

const PRICE_PAGE = 'https://godel.se/elavtal-priser/forsta-elpriset/';

interface Loaded {
  latestFinishedMonth: string;
  months: Month[];
  /** The years that have yearly prices. */
  years: number[];
}

/** Registering a new month, or editing the registered one named by `month`. */
@Component({
  selector: 'app-month-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, OfflineDisabled, Page, ReadFailed, RouterLink],
  template: `
    <app-page
      [title]="month() ? 'Ändra ' + format(month()!).toLowerCase() : 'Registrera månad'"
      [fetchedAt]="fetchedAt()"
    >
      @if (loadFailed() && !loaded()) {
        <app-read-failed (retry)="load()">Det gick inte att hämta uppgifterna.</app-read-failed>
      }

      @if (missing()) {
        <p class="text-muted">Månaden är inte registrerad. <a routerLink="/ar">Till År</a></p>
      } @else if (loaded()) {
        <form
          class="card flex flex-col gap-5 p-4 sm:p-6"
          novalidate
          (submit)="$event.preventDefault(); save()"
        >
          @if (!month()) {
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="flex flex-col gap-1.5 text-sm font-medium">
                Månad
                <span class="field">
                  <select
                    class="field-control"
                    name="monthNumber"
                    (change)="set('monthNumber', $any($event.target).value)"
                  >
                    @for (option of monthNames; track option.number) {
                      <option
                        class="bg-surface-2"
                        [value]="option.number"
                        [selected]="option.number === draft().monthNumber"
                      >
                        {{ option.name }}
                      </option>
                    }
                  </select>
                </span>
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium">
                År
                <span class="field">
                  <input
                    class="field-control"
                    name="year"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="draft().year"
                    (input)="set('year', $any($event.target).value)"
                  />
                </span>
              </label>
            </div>
            @if (taken()) {
              <p class="callout callout-warning">
                <span>
                  Månaden är redan registrerad.
                  <a class="underline" [routerLink]="['/manad', selected()]">Visa den</a>
                </span>
              </p>
            }
          }
          @if (yearWithoutPrices(); as year) {
            <p class="callout callout-warning">
              <span>
                Det finns inga årspriser för {{ year }}.
                <a class="underline" routerLink="/installningar">Fyll i dem på Inställningar</a>
              </span>
            </p>
          }

          <div class="grid gap-4 sm:grid-cols-3">
            @for (field of energy; track field.name) {
              <ng-container *ngTemplateOutlet="number; context: { $implicit: field }" />
            }
          </div>

          @if (winter()) {
            <ng-container
              *ngTemplateOutlet="number; context: { $implicit: fields.timeOfUseGridPrice }"
            />
          }

          <fieldset class="flex flex-col gap-3 border-t border-line pt-4">
            <legend class="sr-only">Elhandel faktura</legend>
            <p class="text-sm text-muted">
              Räkna ut priset från fakturan, eller skriv det direkt. Ta kostnaden från
              specifikationen för köpt el, före avdrag för såld el, inklusive moms.
              @if (month()) {
                Skriv kostnaden igen för att räkna om priset.
              }
            </p>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="flex flex-col gap-1.5 text-sm font-medium">
                Kostnad för köpt el
                <span class="field">
                  <input
                    class="field-control"
                    name="cost"
                    autocomplete="off"
                    [value]="draft().cost"
                    (input)="set('cost', $any($event.target).value)"
                  />
                  <span class="field-suffix">kr</span>
                </span>
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium">
                Fast avgift
                <span class="field">
                  <input
                    class="field-control"
                    name="fixedFee"
                    inputmode="decimal"
                    autocomplete="off"
                    [value]="draft().fixedFee"
                    (input)="set('fixedFee', $any($event.target).value)"
                  />
                  <span class="field-suffix">kr</span>
                </span>
              </label>
            </div>
            <label class="flex flex-col gap-1.5 text-sm font-medium">
              <span>
                Elhandel faktura
                @if (calculating()) {
                  <span class="font-normal text-muted">(uträknat)</span>
                }
              </span>
              <span class="field">
                <input
                  class="field-control"
                  name="fifteenMinuteSupplyPrice"
                  autocomplete="off"
                  [readOnly]="calculating()"
                  [value]="price()"
                  (input)="set('fifteenMinuteSupplyPrice', $any($event.target).value)"
                />
                <span class="field-suffix">kr/kWh</span>
              </span>
            </label>
          </fieldset>

          <div class="flex flex-col gap-2 border-t border-line pt-4">
            <ng-container
              *ngTemplateOutlet="number; context: { $implicit: fields.variableSupplyPrice }"
            />
            <p class="text-sm text-muted">
              ”Totalt elpris” för SE3, Månadspris, på
              <a class="underline" [href]="pricePage" target="_blank" rel="noopener noreferrer">
                GodEls prissida</a
              >.
            </p>
            @switch (godelNote()) {
              @case ('loading') {
                <p role="status" class="text-sm text-muted">Hämtar priset från GodEl…</p>
              }
              @case ('fetched') {
                <p role="status" class="text-sm text-muted">Priset är hämtat från GodEl.</p>
              }
              @case ('check') {
                <p class="callout callout-warning">
                  Priset är hämtat från GodEl. Förra månaden är inte registrerad, så kontrollera
                  priset.
                </p>
              }
              @case ('notUpdated') {
                <div class="callout callout-warning items-center justify-between">
                  GodEl verkar inte ha uppdaterat priset ännu
                  <button type="button" class="btn btn-secondary btn-sm" (click)="fetchPrice()">
                    Försök igen
                  </button>
                </div>
              }
              @case ('failed') {
                <p class="callout callout-warning">
                  Det gick inte att hämta priset från GodEl. Skriv det själv.
                </p>
              }
            }
            @if (samePrice()) {
              <p class="callout callout-warning">
                Samma pris som förra månaden. Har GodEl uppdaterat sidan?
              </p>
            }
          </div>

          <ng-container *ngTemplateOutlet="number; context: { $implicit: fields.supplyEarnings }" />

          @if (error(); as message) {
            <p role="alert" class="callout callout-danger">{{ message }}</p>
          }
          <div class="flex justify-end gap-2">
            <a class="btn btn-ghost" [routerLink]="cancelLink()"> Avbryt </a>
            <button type="submit" class="btn btn-primary" [appOfflineDisabled]="busy()">
              Spara
            </button>
          </div>
        </form>
      }

      <!-- A price or an amount may be negative, and a numeric keyboard may have no minus sign. -->
      <ng-template #number let-field>
        <label class="flex flex-col gap-1.5 text-sm font-medium">
          {{ field.label }}
          <span class="field">
            <input
              class="field-control"
              [name]="field.name"
              [attr.inputmode]="field.mayBeNegative ? 'text' : 'decimal'"
              autocomplete="off"
              [value]="text(field.name)"
              (input)="set(field.name, $any($event.target).value)"
            />
            <span class="field-suffix">{{ field.unit }}</span>
          </span>
        </label>
      </ng-template>
    </app-page>
  `,
})
export class MonthFormPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  /** The month being edited, from the route; absent for a new one. */
  readonly month = input<string>();
  /** The month to start a new one on, `YYYY-MM`, from the query. */
  readonly startMonth = input<string>();

  protected readonly fields = FIELDS;
  protected readonly energy = [FIELDS.bought, FIELDS.produced, FIELDS.sold];
  protected readonly monthNames = MONTH_NAMES;
  protected readonly pricePage = PRICE_PAGE;
  protected readonly format = formatMonth;

  protected readonly loaded = signal<Loaded | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly fetchedAt = signal<(Date | undefined)[]>([]);
  /** The owner has typed something, which a fetch must not replace. */
  private hasEdits = false;
  protected readonly draft = signal<Draft>(EMPTY_DRAFT);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** GodEl's price for the latest finished month; null until it is asked for. */
  private readonly godel = signal<VariableSupplyPriceResponse | 'loading' | null>(null);
  private readonly typedVariablePrice = signal(false);

  /** The month the form is about, `YYYY-MM`, or null while the year is not one. */
  protected readonly selected = computed(() => {
    const { year, monthNumber } = this.draft();
    return /^\d{4}$/.test(year.trim()) ? `${year.trim()}-${monthNumber}` : null;
  });
  private readonly registered = computed(() =>
    this.loaded()?.months.find(({ month }) => month === this.month()),
  );
  protected readonly missing = computed(
    () => !!this.month() && !!this.loaded() && !this.registered(),
  );
  protected readonly taken = computed(
    () => !this.month() && !!this.loaded()?.months.some(({ month }) => month === this.selected()),
  );
  protected readonly yearWithoutPrices = computed(() => {
    const selected = this.selected();
    const loaded = this.loaded();
    if (!selected || !loaded) return null;
    const year = Number(selected.slice(0, 4));
    return loaded.years.includes(year) ? null : year;
  });
  /** GodEl's answer, when it is about the month the form is about. */
  private readonly offered = computed(() => (this.isOffered() ? this.godel() : null));
  private readonly isOffered = computed(
    () => !this.month() && !this.taken() && this.selected() === this.loaded()?.latestFinishedMonth,
  );
  /** What to say about GodEl's price, while the owner has not put in one of their own. */
  protected readonly godelNote = computed(() => {
    const godel = this.offered();
    if (godel === null || godel === 'loading') return godel;
    // Without a price there is still the retry, once the field is empty again.
    if (godel.price === null) return this.draft().variableSupplyPrice === '' ? godel.reason : null;
    if (this.typedVariablePrice()) return null;
    return godel.checkIt ? 'check' : 'fetched';
  });
  /** The draft, with GodEl's price where the owner has typed none. */
  private readonly filled = computed(() => {
    const draft = this.draft();
    const godel = this.offered();
    if (this.typedVariablePrice() || godel === null || godel === 'loading') return draft;
    if (godel.price === null) return draft;
    return { ...draft, variableSupplyPrice: formatDecimalInput(godel.price) };
  });
  protected readonly winter = computed(() => isWinterMonth(`2000-${this.draft().monthNumber}`));
  protected readonly calculating = computed(() => this.draft().cost.trim() !== '');
  /** What the 15-minute price input shows. */
  protected readonly price = computed(() => {
    if (!this.calculating()) return this.draft().fifteenMinuteSupplyPrice;
    const price = fifteenMinutePrice(this.draft());
    return price === null ? '' : formatDecimalInput(price);
  });
  protected readonly samePrice = computed(() => {
    const selected = this.selected();
    if (!selected) return false;
    const before = previousMonth(selected);
    const previous = this.loaded()?.months.find(({ month }) => month === before);
    return previous?.variableSupplyPrice === parseDecimal(this.filled().variableSupplyPrice);
  });

  /** To the month being edited, or else to the year the form is about. */
  protected readonly cancelLink = computed(() => {
    if (this.month()) return ['/manad', this.month()];
    const year = this.selected()?.slice(0, 4);
    return year ? ['/ar', year] : ['/ar'];
  });

  constructor() {
    onRefresh(() => {
      // A price that could not be fetched is asked for again.
      const godel = this.godel();
      if (godel !== null && godel !== 'loading' && godel.price === null) this.godel.set(null);
      this.load();
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    forkJoin({
      months: read<MonthsResponse>(this.http, '/api/months'),
      prices: read<YearlyPrices[]>(this.http, '/api/yearly-prices'),
    }).subscribe({
      next: ({ months: { data: months, fetchedAt }, prices }) => {
        this.loaded.set({ ...months, years: prices.data.map(({ year }) => year) });
        this.fetchedAt.set([fetchedAt, prices.fetchedAt]);
        if (!this.hasEdits) this.draft.set(this.firstDraft(months));
        this.fetchPriceOnce();
      },
      error: () => this.loadFailed.set(true),
    });
  }

  protected text(field: keyof Draft): string {
    return this.filled()[field];
  }

  protected set(field: keyof Draft, value: string): void {
    this.hasEdits = true;
    this.draft.update((draft) => ({ ...draft, [field]: value }));
    this.error.set(null);
    if (field === 'variableSupplyPrice') this.typedVariablePrice.set(true);
    // An emptied field on another month is nothing to keep.
    const changedMonth = field === 'year' || field === 'monthNumber';
    if (changedMonth && this.draft().variableSupplyPrice === '') {
      this.typedVariablePrice.set(false);
    }
    this.fetchPriceOnce();
  }

  protected fetchPrice(): void {
    const month = this.loaded()!.latestFinishedMonth;
    // Asked for by the owner, or before anything was typed.
    if (this.draft().variableSupplyPrice === '') this.typedVariablePrice.set(false);
    this.godel.set('loading');
    this.http.get<VariableSupplyPriceResponse>(`/api/variable-supply-price/${month}`).subscribe({
      next: (response) => {
        this.godel.set(response);
        // A complaint about the empty field is out of date once it is filled.
        if (this.filled() !== this.draft()) this.error.set(null);
      },
      error: () => this.godel.set({ price: null, reason: 'failed' }),
    });
  }

  private fetchPriceOnce(): void {
    if (this.isOffered() && this.godel() === null) this.fetchPrice();
  }

  protected save(): void {
    const loaded = this.loaded();
    if (!loaded || this.busy()) return;
    const month = this.month() ?? this.selected();
    const outcome = this.refusal(month, loaded) ?? readValues(this.filled(), month!);
    if (typeof outcome === 'string') {
      this.error.set(outcome);
      return;
    }

    this.error.set(null);
    this.busy.set(true);
    const request = this.month()
      ? this.http.put(`/api/months/${month}`, outcome)
      : this.http.post('/api/months', { month, ...outcome });
    request.subscribe({
      next: () => void this.router.navigate(['/manad', month]),
      error: (failure: unknown) => {
        this.busy.set(false);
        const status = failure instanceof HttpErrorResponse ? failure.status : 0;
        this.error.set(
          status === 409
            ? 'Månaden är redan registrerad.'
            : status === 422
              ? 'Årspriserna för året saknas.'
              : saveFailureMessage(failure, 'Det gick inte att spara. Försök igen.'),
        );
      },
    });
  }

  /** Why `month` cannot be saved at all, or null. */
  private refusal(month: string | null, { latestFinishedMonth }: Loaded): string | null {
    if (month === null) return 'Ange ett år, till exempel 2026.';
    if (this.month()) return null;
    if (month > latestFinishedMonth) return 'Månaden är inte slut ännu.';
    if (this.taken()) return 'Månaden är redan registrerad.';
    const year = this.yearWithoutPrices();
    return year === null ? null : `Fyll i årspriserna för ${year} först.`;
  }

  private firstDraft({ latestFinishedMonth, months }: MonthsResponse): Draft {
    // Newest first, so this is the fee of the latest month that has one.
    const lastFee = months.find(({ fixedFee }) => fixedFee !== null)?.fixedFee;
    const fee = lastFee === undefined || lastFee === null ? '' : formatDecimalInput(lastFee);
    if (this.month()) {
      const registered = months.find(({ month }) => month === this.month());
      if (!registered) return EMPTY_DRAFT;
      const draft = draftOf(registered);
      return { ...draft, fixedFee: draft.fixedFee || fee };
    }
    const asked = this.startMonth();
    const start = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : latestFinishedMonth;
    return {
      ...EMPTY_DRAFT,
      year: start.slice(0, 4),
      monthNumber: start.slice(5),
      fixedFee: fee,
    };
  }
}
