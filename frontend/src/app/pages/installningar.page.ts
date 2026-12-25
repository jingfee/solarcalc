import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Page } from '../page/page';

@Component({
  selector: 'app-installningar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Page],
  template: `<app-page title="Inställningar" />`,
})
export class InstallningarPage {}
