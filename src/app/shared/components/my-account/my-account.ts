import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';

interface AccountDetails {
  id: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  createdAt: string;
}

interface ProfileUpdateResponse {
  message: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

@Component({
  selector: 'app-my-account',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './my-account.html',
  styleUrl: './my-account.css',
})
export class MyAccount implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);

  private messageTimer: ReturnType<typeof setTimeout> | null = null;

  account: AccountDetails | null = null;

  profile = {
    name: '',
  };

  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  };

  loading = true;
  savingProfile = false;
  changingPassword = false;
  showPasswordModal = false;

  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  successMessage = '';
  errorMessage = '';

  ngOnInit(): void {
    this.loadAccount();
  }

  ngOnDestroy(): void {
    if (this.messageTimer) {
      clearTimeout(this.messageTimer);
    }
  }

  // LOAD ACCOUNT DETAILS
  loadAccount(): void {
    this.loading = true;

    this.apiService.get<AccountDetails>('api/users/me').subscribe({
      next: (response) => {
        this.account = response;
        this.profile.name = response.name || '';

        // Keep the locally stored name synchronized with MongoDB.
        this.authService.updateUserName(response.name);

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.loading = false;
        this.showError(error);
        this.cdr.detectChanges();
      },
    });
  }

  // UPDATE PROFILE NAME
  updateProfile(): void {
    const updatedName = this.profile.name.trim();

    if (!updatedName) {
      this.showErrorMessage('Name is required.');
      return;
    }

    if (this.savingProfile) {
      return;
    }

    this.savingProfile = true;
    this.clearMessages();

    this.apiService
      .patch<ProfileUpdateResponse>('api/users/me/profile', {
        name: updatedName,
      })
      .subscribe({
        next: (response) => {
          if (this.account && response.user) {
            this.account = {
              ...this.account,
              id: response.user.id,
              name: response.user.name,
              email: response.user.email,
            };

            this.profile.name = response.user.name;

            // Update AuthService and localStorage immediately.
            this.authService.updateUserName(response.user.name);
          }

          this.savingProfile = false;

          this.showSuccess(response.message || 'Profile updated successfully.');
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.savingProfile = false;
          this.showError(error);
          this.cdr.detectChanges();
        },
      });
  }

  // OPEN PASSWORD MODAL
  openPasswordModal(): void {
    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    };

    this.showCurrentPassword = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;

    this.clearMessages();
    this.showPasswordModal = true;

    this.cdr.detectChanges();
  }

  // CLOSE PASSWORD MODAL
  closePasswordModal(): void {
    if (this.changingPassword) {
      return;
    }

    this.showPasswordModal = false;
    this.cdr.detectChanges();
  }

  // CHANGE PASSWORD
  changePassword(): void {
    const { currentPassword, newPassword, confirmPassword } = this.passwordForm;

    if (this.changingPassword) {
      return;
    }

    if (!currentPassword || !newPassword || !confirmPassword) {
      this.showErrorMessage('Please fill in all password fields.');
      return;
    }

    if (newPassword.length < 8) {
      this.showErrorMessage('New password must contain at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      this.showErrorMessage('New password and confirm password do not match.');
      return;
    }

    if (currentPassword === newPassword) {
      this.showErrorMessage('New password must be different from your current password.');
      return;
    }

    this.changingPassword = true;
    this.clearMessages();

    const requestStartTime = performance.now();

    this.cdr.detectChanges();

    this.apiService
      .patch<{ message: string }>('api/users/me/password', {
        currentPassword,
        newPassword,
        confirmPassword,
      })
      .subscribe({
        next: (response) => {
          const requestDuration = performance.now() - requestStartTime;

          console.info(`Password update API completed in ${requestDuration.toFixed(2)} ms`);

          this.changingPassword = false;
          this.showPasswordModal = false;

          this.passwordForm = {
            currentPassword: '',
            newPassword: '',
            confirmPassword: '',
          };

          this.showCurrentPassword = false;
          this.showNewPassword = false;
          this.showConfirmPassword = false;

          this.showSuccess(response?.message || 'Password changed successfully!');

          this.cdr.detectChanges();
        },

        error: (error) => {
          const requestDuration = performance.now() - requestStartTime;

          console.error(`Password update API failed after ${requestDuration.toFixed(2)} ms`);

          this.changingPassword = false;

          this.showError(error);
          this.cdr.detectChanges();
        },
      });
  }

  // ACCOUNT TYPE
  get accountType(): string {
    return this.account?.isSuperAdmin ? 'Super Admin' : 'Workspace User';
  }

  // MEMBER SINCE
  get memberSince(): string {
    if (!this.account?.createdAt) {
      return '—';
    }

    const date = new Date(this.account.createdAt);

    if (isNaN(date.getTime())) {
      return '—';
    }

    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  // SUCCESS MESSAGE
  private showSuccess(message: string): void {
    this.clearMessages();
    this.successMessage = message;
    this.startMessageTimer();
    this.cdr.detectChanges();
  }

  // ERROR MESSAGE
  private showErrorMessage(message: string): void {
    this.clearMessages();
    this.errorMessage = message;
    this.startMessageTimer();
    this.cdr.detectChanges();
  }

  // HANDLE API ERRORS
  private showError(error: any): void {
    const message = error?.error?.message || 'Something went wrong. Please try again.';

    this.showErrorMessage(Array.isArray(message) ? message.join(', ') : message);
  }

  // CLEAR MESSAGES
  private clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';

    if (this.messageTimer) {
      clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
  }

  // AUTO-DISMISS MESSAGES AFTER 3 SECONDS
  private startMessageTimer(): void {
    this.messageTimer = setTimeout(() => {
      this.successMessage = '';
      this.errorMessage = '';
      this.messageTimer = null;

      this.cdr.detectChanges();
    }, 3000);
  }
}
