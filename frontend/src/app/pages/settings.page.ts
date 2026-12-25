import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LogoutButton } from '../auth/logout-button';
import { Page } from '../page/page';
import { YearlyPricesCard } from '../settings/yearly-prices';

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoutButton, Page, YearlyPricesCard],
  template: `
    <app-page title="Inställningar">
      <app-yearly-prices />
      <!-- Wider screens have it in the sidebar or the rail. -->
      <app-logout-button variant="page" class="sm:hidden" />
    </app-page>
  `,
})
export class SettingsPage {}
