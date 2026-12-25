import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The shell every routed page sits in: the `<main>` with its width, padding and vertical rhythm,
 * and the page title. On phones the title sticks to the top, since there is no global top bar.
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
      <ng-content />
    </main>
  `,
})
export class Page {
  readonly title = input.required<string>();
}
