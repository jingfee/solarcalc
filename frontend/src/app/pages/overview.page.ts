import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Page } from '../page/page';

@Component({
  selector: 'app-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Page],
  template: `<app-page title="Översikt" />`,
})
export class OverviewPage {}
