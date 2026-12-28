import { NgTemplateOutlet } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
  viewChild,
} from '@angular/core';
import type { DatedAmount, DatedAmountInput } from '@solarcalc/shared';
import { formatDecimalInput, formatKronor, parseDecimal } from '../formatting/decimal';
import { OfflineDisabled } from '../offline/offline-disabled';
import { onRefresh, saveFailureMessage } from '../offline/offline.service';
import { ReadFailed } from '../offline/read-failed';
import { read } from '../offline/saved-data';

/** What sets one list of dated amounts apart from the other. */
interface ListKind {
  /** The API path and the prefix of element ids. */
  name: 'investments' | 'adjustments';
  title: string;
  hint: string;
  /** Whether amounts must be above 0, and are summed. */
  investment: boolean;
}

type Draft = Record<keyof DatedAmountInput, string>;

/** The form that is open: a new row, or the id of the row being edited. */
type OpenForm = 'new' | number | null;

const EMPTY: Draft = { date: '', description: '', amount: '' };

/** Today where the owner is, as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The row the form holds, or what is wrong with it. */
function readRow(draft: Draft, { investment }: ListKind): DatedAmountInput | string {
  const { date } = draft;
  if (date === '') return 'Ange ett datum.';
  // A date input also takes years with more than four digits.
  if (!/^\d{4}-/.test(date) || date < '2000' || date >= '2101')
    return 'Ange ett datum mellan 2000 och 2100.';
  const description = draft.description.trim();
  if (description === '') return 'Fyll i en beskrivning.';
  if (draft.amount.trim() === '') return 'Fyll i ett belopp.';
  const amount = parseDecimal(draft.amount);
  if (amount === null) return 'Belopp: skriv ett tal, till exempel 500.';
  if (Number(amount.toFixed(2)) !== amount) return 'Belopp: högst 2 decimaler.';
  if (investment && amount <= 0) return 'En investering måste vara större än 0.';
  if (amount === 0) return 'Beloppet kan inte vara 0.';
  return { date, description, amount };
}

/** One of the dated lists on Inställningar. */
@Component({
  selector: 'app-dated-amounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, OfflineDisabled, ReadFailed],
  template: `
    <section
      class="card flex flex-col gap-4 p-4 sm:p-6"
      [attr.aria-labelledby]="kind().name + '-title'"
    >
      <header class="flex items-start justify-between gap-3">
        <div>
          <h2 [id]="kind().name + '-title'" class="text-lg font-semibold">{{ kind().title }}</h2>
          <p class="text-sm text-muted">{{ kind().hint }}</p>
        </div>
        @if (rows() && open() !== 'new') {
          <button
            type="button"
            data-add
            class="btn btn-secondary btn-sm shrink-0"
            [appOfflineDisabled]="busy()"
            (click)="startNew()"
          >
            Lägg till
          </button>
        }
      </header>

      @if (loadFailed() && !rows()) {
        <app-read-failed (retry)="load()">Det gick inte att hämta listan.</app-read-failed>
      }

      @if (open() === 'new') {
        <div class="border-t border-line pt-4">
          <ng-container [ngTemplateOutlet]="rowForm" />
        </div>
      }

      <ng-template #rowForm>
        <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="flex flex-col gap-1.5 text-sm font-medium">
              Datum
              <span class="field">
                <input
                  class="field-control"
                  name="date"
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  [value]="draft().date"
                  (input)="setDraft('date', $any($event.target).value)"
                />
              </span>
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium">
              Belopp
              <span class="field">
                <!-- A numeric keyboard on a phone may have no minus sign. -->
                <input
                  class="field-control"
                  name="amount"
                  [attr.inputmode]="kind().investment ? 'decimal' : 'text'"
                  autocomplete="off"
                  [value]="draft().amount"
                  (input)="setDraft('amount', $any($event.target).value)"
                />
                <span class="field-suffix">kr</span>
              </span>
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
              Beskrivning
              <span class="field">
                <input
                  class="field-control"
                  name="description"
                  maxlength="200"
                  autocomplete="off"
                  [value]="draft().description"
                  (input)="setDraft('description', $any($event.target).value)"
                />
              </span>
            </label>
          </div>
          @if (formError(); as message) {
            <p role="alert" class="callout callout-danger">{{ message }}</p>
          }
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" [disabled]="busy()" (click)="close()">
              Avbryt
            </button>
            <button type="submit" class="btn btn-primary" [appOfflineDisabled]="busy()">
              Spara
            </button>
          </div>
        </form>
      </ng-template>

      @if (rows(); as list) {
        @if (list.length === 0 && open() !== 'new') {
          <p class="text-sm text-muted">Inga poster ännu.</p>
        }
        <ul class="flex flex-col">
          @for (row of list; track row.id) {
            <li class="flex flex-col gap-3 border-t border-line py-3">
              @if (open() === row.id) {
                <ng-container [ngTemplateOutlet]="rowForm" />
              } @else {
                <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div class="min-w-0">
                    <p class="font-medium break-words">{{ row.description }}</p>
                    <p class="text-sm text-muted tabular-nums">{{ row.date }}</p>
                  </div>
                  <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
                    <p class="mr-2 tabular-nums">{{ format(row.amount) }}</p>
                    @if (confirming() === row.id) {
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
                        [attr.data-confirm-delete]="row.id"
                        [appOfflineDisabled]="busy()"
                        (click)="remove(row.id)"
                      >
                        Bekräfta borttagning
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        [attr.data-edit]="row.id"
                        [attr.aria-label]="'Ändra ' + row.description"
                        [appOfflineDisabled]="busy()"
                        (click)="startEdit(row)"
                      >
                        Ändra
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger-soft btn-sm"
                        [attr.data-delete]="row.id"
                        [attr.aria-label]="'Ta bort ' + row.description"
                        [appOfflineDisabled]="busy()"
                        (click)="askToRemove(row.id)"
                      >
                        Ta bort
                      </button>
                    }
                  </div>
                </div>
              }
              @if (removeFailed()?.id === row.id) {
                <p role="alert" class="callout callout-danger">{{ removeFailed()!.message }}</p>
              }
            </li>
          }
        </ul>
        @if (kind().investment && list.length > 0) {
          <p class="flex justify-between gap-3 border-t border-line-strong pt-3 font-semibold">
            Summa
            <span class="tabular-nums">{{ format(sum()) }}</span>
          </p>
        }
      }
    </section>
  `,
})
export class DatedAmountsList implements OnInit {
  private readonly http = inject(HttpClient);

  readonly kind = input.required<ListKind>();

  protected readonly format = formatKronor;
  protected readonly rows = signal<DatedAmount[] | null>(null);
  protected readonly sum = computed(() =>
    (this.rows() ?? []).reduce((sum, { amount }) => sum + amount, 0),
  );
  protected readonly loadFailed = signal(false);
  protected readonly open = signal<OpenForm>(null);
  protected readonly draft = signal<Draft>(EMPTY);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirming = signal<number | null>(null);
  protected readonly removeFailed = signal<{ id: number; message: string } | null>(null);
  readonly fetchedAt = signal<Date | undefined>(undefined);

  private get url(): string {
    return `/api/${this.kind().name}`;
  }

  constructor() {
    onRefresh(() => this.load());
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    read<DatedAmount[]>(this.http, this.url).subscribe({
      next: ({ data, fetchedAt }) => {
        this.rows.set(data);
        this.fetchedAt.set(fetchedAt);
      },
      error: () => this.loadFailed.set(true),
    });
  }

  protected startNew(): void {
    this.show('new', { ...EMPTY, date: today() });
  }

  protected startEdit({ id, date, description, amount }: DatedAmount): void {
    this.show(id, { date, description, amount: formatDecimalInput(amount) });
  }

  protected askToRemove(id: number): void {
    this.removeFailed.set(null);
    this.confirming.set(id);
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
    const row = readRow(this.draft(), this.kind());
    if (typeof row === 'string') {
      this.formError.set(row);
      return;
    }
    this.formError.set(null);
    this.busy.set(true);
    const request =
      open === 'new' ? this.http.post(this.url, row) : this.http.put(`${this.url}/${open}`, row);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.close();
        this.load();
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.formError.set(saveFailureMessage(failure, 'Det gick inte att spara. Försök igen.'));
      },
    });
  }

  protected remove(id: number): void {
    this.removeFailed.set(null);
    this.busy.set(true);
    this.http.delete(`${this.url}/${id}`).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.load();
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        const message = saveFailureMessage(failure, 'Det gick inte att ta bort. Försök igen.');
        this.removeFailed.set({ id, message });
      },
    });
  }

  private show(open: OpenForm, draft: Draft): void {
    this.draft.set(draft);
    this.formError.set(null);
    this.confirming.set(null);
    this.open.set(open);
  }
}

/** Investeringar on Inställningar. */
@Component({
  selector: 'app-investments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatedAmountsList],
  template: `<app-dated-amounts #list [kind]="kind" />`,
})
export class InvestmentsCard {
  private readonly list = viewChild.required<DatedAmountsList>('list');
  readonly fetchedAt = computed(() => this.list().fetchedAt());
  protected readonly kind: ListKind = {
    name: 'investments',
    title: 'Investeringar',
    hint: 'Skriv vad du betalade efter avdrag, till exempel grön teknik.',
    investment: true,
  };
}

/** Övriga poster on Inställningar. */
@Component({
  selector: 'app-adjustments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatedAmountsList],
  template: `<app-dated-amounts #list [kind]="kind" />`,
})
export class AdjustmentsCard {
  private readonly list = viewChild.required<DatedAmountsList>('list');
  readonly fetchedAt = computed(() => this.list().fetchedAt());
  protected readonly kind: ListKind = {
    name: 'adjustments',
    title: 'Övriga poster',
    hint:
      'Service, reparationer och ersättning för stödtjänster, med minus framför en kostnad. ' +
      'Utbyggnader som fler batterimoduler är investeringar.',
    investment: false,
  };
}
