import type { Routes } from '@angular/router';
import { InstallningarPage } from './pages/installningar.page';
import { ArPage } from './pages/ar.page';
import { OversiktPage } from './pages/oversikt.page';

export const routes: Routes = [
  { path: '', component: OversiktPage, title: 'Solarcalc' },
  { path: 'ar', component: ArPage, title: 'År – Solarcalc' },
  { path: 'installningar', component: InstallningarPage, title: 'Inställningar – Solarcalc' },
  { path: '**', redirectTo: '' },
];
