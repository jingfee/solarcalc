import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Row {
  label: string;
  value: string;
  /** A sum of the rows above it. */
  total?: boolean;
}

export interface Section {
  title: string;
  rows: Row[];
}

/** A card listing named figures. */
@Component({
  selector: 'app-figure-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card block p-4 sm:p-6' },
  template: `
    <h2 class="mb-3 text-lg font-semibold">{{ section().title }}</h2>
    <dl class="flex flex-col text-sm">
      @for (row of section().rows; track row.label) {
        <div
          class="flex justify-between gap-3 border-t border-line py-2"
          [class.font-semibold]="row.total"
        >
          <dt [class.text-muted]="!row.total">{{ row.label }}</dt>
          <dd class="text-right whitespace-nowrap tabular-nums">{{ row.value }}</dd>
        </div>
      }
    </dl>
  `,
})
export class FigureCard {
  readonly section = input.required<Section>();
}
