import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { YearlyPrices, YearlyPricesUpdate } from '@solarcalc/shared';
import { formatDecimalInput, formatPrice, parseDecimal } from '../formatting/decimal';
import { OfflineDisabled } from '../offline/offline-disabled';
import { onRefresh, saveFailureMessage } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';

const API = '/api/yearly-prices';

type PriceField = keyof YearlyPricesUpdate;

const PRICE_FIELDS: readonly { name: PriceField; label: string; hint?: string }[] = [
  { name: 'flatGridPrice', label: 'Enkeltariff' },
  { name: 'summerTimeOfUseGridPrice', label: 'Tidstariff sommar', hint: 'April–oktober' },
  { name: 'feedInPrice', label: 'Inmatning eldist' },
  { name: 'taxReduction', label: 'Skattereduktion' },
];

type Draft = Record<PriceField | 'year', string>;

/** The form that is open: a new year, or the year being edited. */
type OpenForm = 'new' | number | null;

/** The price sets the form holds, or what is wrong with it. */
function readPrices(draft: Draft): YearlyPricesUpdate | string {
  if (PRICE_FIELDS.some(({ name }) => draft[name].trim() === '')) return 'Fyll i alla priser.';
  const prices = {} as YearlyPricesUpdate;
  for (const { name, label } of PRICE_FIELDS) {
    const value = parseDecimal(draft[name]);
    if (value === null) return `${label}: skriv ett tal, till exempel 0,5.`;
    if (value < 0) return `${label}: priset kan inte vara negativt.`;
    if (Number(value.toFixed(5)) !== value) return `${label}: högst 5 decimaler.`;
    prices[name] = value;
  }
  return prices;
}

/** Årspriser on Inställningar: the prices known in advance for each calendar year. */
@Component({
  selector: 'app-yearly-prices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, OfflineDisabled, ReadFailed],
  template: `
    <section class="card flex flex-col gap-4 p-4 sm:p-6" aria-labelledby="yearly-prices-title">
      <header class="flex items-center justify-between gap-3">
        <div>
          <h2 id="yearly-prices-title" class="text-lg font-semibold">Årspriser</h2>
          <p class="text-sm text-muted">Priser i kr/kWh som är kända i förväg.</p>
        </div>
        @if (years() && open() !== 'new') {
          <button
            type="button"
            data-add
            class="btn btn-secondary btn-sm"
            [appOfflineDisabled]="busy()"
            (click)="startNew()"
          >
            Lägg till år
          </button>
        }
      </header>

      @if (loadFailed() && !years()) {
        <app-read-failed (retry)="load()">Det gick inte att hämta årspriserna.</app-read-failed>
      }

      @if (open() === 'new') {
        <form
          class="flex flex-col gap-4 border-t border-line pt-4"
          novalidate
          (submit)="$event.preventDefault(); save()"
        >
          <label class="flex flex-col gap-1.5 text-sm font-medium">
            År
            <span class="field">
              <input
                class="field-control"
                name="year"
                inputmode="numeric"
                autocomplete="off"
                [value]="draft().year"
                (input)="setDraft('year', $any($event.target).value)"
              />
            </span>
          </label>
          <ng-container [ngTemplateOutlet]="priceInputs" />
        </form>
      }

      <ng-template #priceInputs>
        <div class="grid gap-4 sm:grid-cols-2">
          @for (field of fields; track field.name) {
            <label class="flex flex-col gap-1.5 text-sm font-medium">
              <span>
                {{ field.label }}
                @if (field.hint) {
                  <span class="font-normal text-muted">({{ field.hint }})</span>
                }
              </span>
              <span class="field">
                <input
                  class="field-control"
                  [name]="field.name"
                  inputmode="decimal"
                  autocomplete="off"
                  [value]="draft()[field.name]"
                  (input)="setDraft(field.name, $any($event.target).value)"
                />
                <span class="field-suffix">kr/kWh</span>
              </span>
            </label>
          }
        </div>
        @if (formError(); as message) {
          <p role="alert" class="callout callout-danger">{{ message }}</p>
        }
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" [disabled]="busy()" (click)="close()">
            Avbryt
          </button>
          <button type="submit" class="btn btn-primary" [appOfflineDisabled]="busy()">Spara</button>
        </div>
      </ng-template>

      @if (years(); as list) {
        @if (list.length === 0 && open() !== 'new') {
          <p class="text-sm text-muted">Inga år ännu.</p>
        }
        <ul class="flex flex-col">
          @for (prices of list; track prices.year) {
            <li class="flex flex-col gap-3 border-t border-line py-4 last:pb-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-semibold">{{ prices.year }}</h3>
                @if (open() !== prices.year) {
                  <div class="flex gap-2">
                    @if (confirming() === prices.year) {
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        [disabled]="busy()"
                        (click)="confirming.set(null)"
                      >
                        Avbryt
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        [attr.data-confirm-delete]="prices.year"
                        [appOfflineDisabled]="busy()"
                        (click)="remove(prices.year)"
                      >
                        Ta bort {{ prices.year }}
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        [attr.data-edit]="prices.year"
                        [attr.aria-label]="'Ändra ' + prices.year"
                        [appOfflineDisabled]="busy()"
                        (click)="startEdit(prices)"
                      >
                        Ändra
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger-soft btn-sm"
                        [attr.data-delete]="prices.year"
                        [attr.aria-label]="'Ta bort ' + prices.year"
                        [appOfflineDisabled]="busy()"
                        (click)="askToRemove(prices.year)"
                      >
                        Ta bort
                      </button>
                    }
                  </div>
                }
              </div>
              @if (open() === prices.year) {
                <form
                  class="flex flex-col gap-4"
                  novalidate
                  (submit)="$event.preventDefault(); save()"
                >
                  <ng-container [ngTemplateOutlet]="priceInputs" />
                </form>
              } @else {
                <dl class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  @for (field of fields; track field.name) {
                    <div>
                      <dt class="text-muted">{{ field.label }}</dt>
                      <dd class="tabular-nums">{{ format(prices[field.name]) }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (removeFailed()?.year === prices.year) {
                <p role="alert" class="callout callout-danger">{{ removeFailed()!.message }}</p>
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class YearlyPricesCard {
  private readonly http = inject(HttpClient);

  protected readonly fields = PRICE_FIELDS;
  protected readonly format = formatPrice;
  protected readonly years = signal<YearlyPrices[] | null>(null);
  protected readonly loadFailed = signal(false);
  readonly fetchedAt = signal<Date | undefined>(undefined);
  protected readonly open = signal<OpenForm>(null);
  protected readonly draft = signal<Draft>(this.emptyDraft(''));
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirming = signal<number | null>(null);
  protected readonly removeFailed = signal<{ year: number; message: string } | null>(null);

  constructor() {
    this.load();
    onRefresh(() => this.load());
  }

  protected load(): void {
    this.loadFailed.set(false);
    read<YearlyPrices[]>(this.http, API).subscribe({
      next: ({ data, fetchedAt }) => {
        this.years.set(data);
        this.fetchedAt.set(fetchedAt);
      },
      error: () => this.loadFailed.set(true),
    });
  }

  protected startNew(): void {
    const taken = (this.years() ?? []).map(({ year }) => year);
    const current = new Date().getFullYear();
    const year = taken.includes(current) ? Math.max(...taken) + 1 : current;
    this.show('new', this.emptyDraft(String(year)));
  }

  protected startEdit(prices: YearlyPrices): void {
    const draft = this.emptyDraft(String(prices.year));
    for (const { name } of PRICE_FIELDS) draft[name] = formatDecimalInput(prices[name]);
    this.show(prices.year, draft);
  }

  protected askToRemove(year: number): void {
    this.removeFailed.set(null);
    this.confirming.set(year);
  }

  protected close(): void {
    this.open.set(null);
  }

  protected setDraft(field: keyof Draft, value: string): void {
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected save(): void {
    const open = this.open();
    if (open === null || this.busy()) return;
    const year = Number(this.draft().year.trim());
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      this.formError.set('Ange ett år mellan 2000 och 2100.');
      return;
    }
    const prices = readPrices(this.draft());
    if (typeof prices === 'string') {
      this.formError.set(prices);
      return;
    }
    this.formError.set(null);
    this.busy.set(true);
    const request =
      open === 'new'
        ? this.http.post(API, { year, ...prices })
        : this.http.put(`${API}/${open}`, prices);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.close();
        this.load();
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.formError.set(
          failure instanceof HttpErrorResponse && failure.status === 409
            ? `Det finns redan priser för ${year}.`
            : saveFailureMessage(failure, 'Det gick inte att spara. Försök igen.'),
        );
      },
    });
  }

  protected remove(year: number): void {
    this.removeFailed.set(null);
    this.busy.set(true);
    this.http.delete(`${API}/${year}`).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.load();
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        const message =
          failure instanceof HttpErrorResponse && failure.status === 409
            ? 'Året har registrerade månader och kan inte tas bort.'
            : saveFailureMessage(failure, 'Det gick inte att ta bort. Försök igen.');
        this.removeFailed.set({ year, message });
      },
    });
  }

  private show(open: OpenForm, draft: Draft): void {
    this.draft.set(draft);
    this.formError.set(null);
    this.confirming.set(null);
    this.open.set(open);
  }

  private emptyDraft(year: string): Draft {
    return {
      year,
      flatGridPrice: '',
      summerTimeOfUseGridPrice: '',
      feedInPrice: '',
      taxReduction: '0',
    };
  }
}
