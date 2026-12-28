import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { formatFetchedAt } from '../formatting/fetched-at';
import { Offline } from '../offline/offline.service';

/**
 * The shell every routed page sits in: the `<main>` with its width, padding and vertical rhythm,
 * and the page title. On phones the title sticks to the top, since there is no global top bar.
 *
 * While offline, a line under the title says when the device fetched the data the page shows: the
 * oldest of the `fetchedAt` times the page passes in, one per read.
 */
@Component({
  selector: 'app-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:gap-5 sm:px-6 sm:py-10">
      <header
        class="max-sm:sticky max-sm:top-[env(safe-area-inset-top)] max-sm:z-10 max-sm:-mx-4 max-sm:-mt-6 max-sm:bg-bg/85 max-sm:px-4 max-sm:py-3 max-sm:backdrop-blur-md"
      >
        <h1 class="page-title">{{ title() }}</h1>
      </header>
      @if (offline.isOffline()) {
        <p data-offline-line class="flex items-center gap-2 text-sm text-muted">
          <span class="size-2 shrink-0 rounded-full bg-offline" aria-hidden="true"></span>
          <span>
            Offline
            @if (savedFrom(); as from) {
              <span data-saved-data>· Visar sparad data från {{ from }}</span>
            }
          </span>
        </p>
      }
      <ng-content />
    </main>
  `,
})
export class Page {
  readonly title = input.required<string>();
  /** When the device fetched each read the page shows; reads not fetched yet are `undefined`. */
  readonly fetchedAt = input<readonly (Date | undefined)[]>([]);

  protected readonly offline = inject(Offline);
  protected readonly savedFrom = computed(() => {
    const times = this.fetchedAt().flatMap((at) => (at ? [at.getTime()] : []));
    return times.length === 0 ? null : formatFetchedAt(new Date(Math.min(...times)), new Date());
  });
}
