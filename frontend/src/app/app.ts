import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth.service';
import { LogoutButton } from './auth/logout-button';
import { Offline } from './offline/offline.service';

interface NavItem {
  readonly path: string;
  readonly label: string;
  /** Path data of the 24×24 stroke icon. */
  readonly icon: readonly string[];
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    path: '/',
    label: 'Översikt',
    icon: ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
  },
  { path: '/ar', label: 'År', icon: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4M16 3v4'] },
  {
    path: '/installningar',
    label: 'Inställningar',
    icon: ['M4 7h10M18 7h2M4 17h2M10 17h10', 'M16 5v4M8 15v4'],
  },
];

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoutButton, NgTemplateOutlet, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <ng-template #icon let-paths let-size="size">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="nav-icon shrink-0"
        [class.size-5]="size === 20"
        [class.size-6]="size === 24"
        aria-hidden="true"
      >
        @for (d of paths; track d) {
          <path [attr.d]="d" />
        }
      </svg>
    </ng-template>

    @if (signedIn()) {
      <aside
        class="fixed inset-y-0 left-0 z-20 hidden w-[236px] flex-col border-r border-line bg-sidebar px-3 py-5 lg:flex"
      >
        <a routerLink="/" class="mb-6 flex items-center gap-3 px-3">
          <img src="icon.svg" alt="" class="size-8" />
          <span class="font-display text-xl font-bold tracking-tight">Solarcalc</span>
        </a>
        <nav aria-label="Huvudmeny" class="flex flex-col gap-1">
          @for (item of items; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.path === '/' }"
              ariaCurrentWhenActive="page"
              class="nav-link"
            >
              <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon, size: 20 }" />
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
        <div class="mt-auto">
          @if (offline.isOffline()) {
            <p class="mb-2 flex items-center gap-2 px-3 text-xs font-medium text-offline">
              <span class="size-2 shrink-0 rounded-full bg-offline" aria-hidden="true"></span>
              Offline
            </p>
          }
          <app-logout-button variant="sidebar" />
        </div>
      </aside>

      <aside
        data-rail
        class="fixed inset-y-0 left-0 z-20 hidden w-[84px] flex-col items-center border-r border-line bg-sidebar py-4 sm:flex lg:hidden"
      >
        <img src="icon.svg" alt="Solarcalc" class="mb-5 size-10" />
        <nav aria-label="Huvudmeny" class="flex w-full flex-col items-center gap-1">
          @for (item of items; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.path === '/' }"
              ariaCurrentWhenActive="page"
              class="rail-link"
            >
              <span class="rail-pill">
                <ng-container
                  *ngTemplateOutlet="icon; context: { $implicit: item.icon, size: 24 }"
                />
              </span>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
        <app-logout-button variant="rail" class="mt-auto w-full" />
      </aside>
    }

    <div
      [class]="
        signedIn()
          ? 'pb-[calc(64px+env(safe-area-inset-bottom))] sm:pb-0 sm:pl-[84px] lg:pl-[236px]'
          : ''
      "
    >
      <router-outlet />
    </div>

    @if (signedIn()) {
      <nav
        data-tabs
        aria-label="Flikar"
        class="fixed inset-x-0 bottom-0 z-30 flex h-[calc(64px+env(safe-area-inset-bottom))] border-t border-line bg-sidebar pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        @for (item of items; track item.path) {
          <a
            [routerLink]="item.path"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: item.path === '/' }"
            ariaCurrentWhenActive="page"
            class="tab-link"
          >
            <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon, size: 24 }" />
            <span class="tab-label">{{ item.label }}</span>
          </a>
        }
      </nav>
    }
  `,
})
export class App {
  protected readonly items = NAV_ITEMS;
  protected readonly signedIn = inject(AuthService).signedIn;
  protected readonly offline = inject(Offline);
}
