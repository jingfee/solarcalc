import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LOGIN_PATH } from './login-redirect';
import { AuthService } from './auth.service';

/** Logga ut, styled for where it sits: the sidebar, the rail or a page. */
@Component({
  selector: 'app-logout-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      data-logout
      [class]="buttonClass()"
      [disabled]="busy()"
      (click)="logout()"
    >
      @if (variant() === 'rail') {
        <span class="rail-pill">
          <svg
            class="nav-icon size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
        </span>
      }
      Logga ut
    </button>
    @if (failed()) {
      <p role="alert" class="px-2 py-1 text-center text-xs text-danger">
        Det gick inte att logga ut. Försök igen.
      </p>
    }
  `,
})
export class LogoutButton {
  readonly variant = input.required<'sidebar' | 'rail' | 'page'>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected buttonClass(): string {
    return {
      sidebar: 'nav-link w-full cursor-pointer',
      rail: 'rail-link cursor-pointer',
      page: 'btn btn-secondary w-full',
    }[this.variant()];
  }

  protected logout(): void {
    this.busy.set(true);
    this.failed.set(false);
    this.auth.logout().subscribe({
      next: () => void this.router.navigateByUrl(LOGIN_PATH),
      error: () => {
        this.busy.set(false);
        this.failed.set(true);
      },
    });
  }
}
