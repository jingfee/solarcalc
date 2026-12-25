import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Month, MonthsResponse } from '@solarcalc/shared';
import { formatKronor } from '../formatting/decimal';
import { formatMonth } from '../months/month';
import { Page } from '../page/page';

@Component({
  selector: 'app-year-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Page, RouterLink],
  template: `
    <app-page title="År">
      <a class="btn btn-primary self-start" routerLink="/manad/ny">Registrera månad</a>

      @if (loadFailed()) {
        <div role="alert" class="callout callout-danger items-center justify-between">
          Det gick inte att hämta månaderna.
          <button type="button" class="btn btn-secondary btn-sm" (click)="load()">
            Försök igen
          </button>
        </div>
      }

      @if (months(); as list) {
        @if (list.length === 0) {
          <p class="text-muted">Inga månader registrerade ännu.</p>
        } @else {
          <ul class="card flex flex-col divide-y divide-line px-4 sm:px-6">
            @for (month of list; track month.month) {
              <li>
                <a class="flex justify-between gap-3 py-3" [routerLink]="['/manad', month.month]">
                  <span class="font-medium">{{ formatMonth(month.month) }}</span>
                  <span class="tabular-nums">{{ formatKronor(month.result.gain) }}</span>
                </a>
              </li>
            }
          </ul>
        }
      }
    </app-page>
  `,
})
export class YearPage {
  private readonly http = inject(HttpClient);

  protected readonly formatMonth = formatMonth;
  protected readonly formatKronor = formatKronor;
  protected readonly months = signal<Month[] | null>(null);
  protected readonly loadFailed = signal(false);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    this.http.get<MonthsResponse>('/api/months').subscribe({
      next: ({ months }) => this.months.set(months),
      error: () => this.loadFailed.set(true),
    });
  }
}
