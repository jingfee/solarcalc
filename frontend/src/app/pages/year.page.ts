import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Page } from '../page/page';

@Component({
  selector: 'app-year-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Page],
  template: `<app-page title="År" />`,
})
export class YearPage {}
