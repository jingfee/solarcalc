import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { Offline } from './offline.service';

/**
 * A read that could not be fetched. Offline it was never saved, so it says _Inte sparad_; online
 * it is the page's own error, given as the content, with a retry.
 */
@Component({
  selector: 'app-read-failed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (offline.isOffline()) {
      <p data-not-saved class="text-muted">
        Inte sparad. Det här hämtas först när du är online igen.
      </p>
    } @else {
      <div role="alert" class="callout callout-danger items-center justify-between">
        <span><ng-content /></span>
        <button type="button" data-retry class="btn btn-secondary btn-sm" (click)="retry.emit()">
          Försök igen
        </button>
      </div>
    }
  `,
})
export class ReadFailed {
  readonly retry = output();
  protected readonly offline = inject(Offline);
}
