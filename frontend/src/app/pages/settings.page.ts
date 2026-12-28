import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LogoutButton } from '../auth/logout-button';
import { Page } from '../page/page';
import { AdjustmentsCard, InvestmentsCard } from '../settings/dated-amounts';
import { YearlyPricesCard } from '../settings/yearly-prices';

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AdjustmentsCard, InvestmentsCard, LogoutButton, Page, YearlyPricesCard],
  template: `
    <app-page
      title="Inställningar"
      [fetchedAt]="[prices.fetchedAt(), investments.fetchedAt(), adjustments.fetchedAt()]"
    >
      <app-yearly-prices #prices />
      <app-investments #investments />
      <app-adjustments #adjustments />
      <!-- Wider screens have it in the sidebar or the rail. -->
      <app-logout-button variant="page" class="sm:hidden" />
    </app-page>
  `,
})
export class SettingsPage {}
