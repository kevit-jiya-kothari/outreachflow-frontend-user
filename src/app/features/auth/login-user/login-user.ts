import { Component, inject, OnDestroy } from '@angular/core';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { EMPTY, catchError, finalize, switchMap, tap } from 'rxjs';
import { AuthService, LoginRequest } from '../../../core/services/auth.service';
import { WorkspaceMemberService } from '../../../core/services/workspace-member.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

@Component({
  selector: 'app-login-user',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login-user.html',
  styleUrl: './login-user.css',
})
export class LoginUser implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly workspaceMemberService = inject(WorkspaceMemberService);
  private readonly workspaceContextService = inject(WorkspaceContextService);

  private errorTimeout?: ReturnType<typeof setTimeout>;

  errorMessage = '';
  isLoading = false;
  showPassword = false;

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  ngOnDestroy(): void {
    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
    }
  }

  private showError(message: string): void {
    this.errorMessage = message;

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
    }

    this.errorTimeout = setTimeout(() => {
      this.errorMessage = '';
      this.errorTimeout = undefined;
    }, 3000);
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  onSubmit(): void {
    if (this.loginForm.invalid || this.isLoading) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.clearError();

    const loginData: LoginRequest = this.loginForm.getRawValue();

    this.authService
      .login(loginData)
      .pipe(
        switchMap((response) => {
          if (response.user.isSuperAdmin) {
            this.authService.logout();
            this.showError(
              'This is an administrator account. Please sign in through the Admin Portal.',
            );
            return EMPTY;
          }

          return this.workspaceMemberService.getMyWorkspaces().pipe(
            tap((workspaces) => {
              if (workspaces.length === 0) {
                this.authService.logout();
                this.showError('No workspace access assigned. Please contact your administrator.');
                return;
              }

              if (workspaces.length === 1) {
                sessionStorage.removeItem('workspace_memberships');

                const membership = workspaces[0];

                this.workspaceContextService.setWorkspace(
                  membership.workspaceId._id,
                  membership.role,
                );

                this.router.navigate(['/outreach-flow/home']);
                return;
              }

              sessionStorage.setItem('workspace_memberships', JSON.stringify(workspaces));
              this.router.navigate(['/select-workspace']);
            }),
            catchError(() => {
              this.authService.logout();
              this.showError('Unable to retrieve your workspaces. Please try again.');
              return EMPTY;
            }),
          );
        }),
        catchError((error: HttpErrorResponse) => {
          this.setError(error);
          return EMPTY;
        }),
        finalize(() => {
          this.isLoading = false;
        }),
      )
      .subscribe();
  }

  private setError(error: HttpErrorResponse): void {
    if (error.status === 401) {
      this.showError('Invalid email address or password.');
    } else if (error.status === 403) {
      this.showError(error.error?.message || 'Please activate your account before logging in.');
    } else if (error.status === 0) {
      this.showError('Unable to connect to the server. Please try again.');
    } else if (error.status >= 500) {
      this.showError('Something went wrong on the server. Please try again.');
    } else {
      this.showError(error.error?.message || 'Unable to sign in. Please try again.');
    }
  }

  private clearError(): void {
    this.errorMessage = '';

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
      this.errorTimeout = undefined;
    }
  }
}
