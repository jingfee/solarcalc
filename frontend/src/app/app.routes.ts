import type { Routes } from '@angular/router';
import { SettingsPage } from './pages/settings.page';
import { YearPage } from './pages/year.page';
import { OverviewPage } from './pages/overview.page';

export const routes: Routes = [
  { path: '', component: OverviewPage, title: 'Solarcalc' },
  { path: 'ar', component: YearPage, title: 'År – Solarcalc' },
  { path: 'installningar', component: SettingsPage, title: 'Inställningar – Solarcalc' },
  { path: '**', redirectTo: '' },
];
