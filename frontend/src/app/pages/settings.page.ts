import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LogoutButton } from '../auth/logout-button';
import { Page } from '../page/page';

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoutButton, Page],
  template: `
    <app-page title="Inställningar">
      <!-- Wider screens have it in the sidebar or the rail. -->
      <app-logout-button variant="page" class="sm:hidden" />
    </app-page>
  `,
})
export class SettingsPage {}
