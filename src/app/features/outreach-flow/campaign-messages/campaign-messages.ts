import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Campaign {
  _id: string;
  name: string;
  status: 'draft' | 'running' | 'completed';
}

interface CampaignMessage {
  _id: string;
  recipientName: string;
  recipientEmail: string;
  recipientPhone?: string;
  content: string;
  status: 'pending' | 'sent' | 'failed';
  sentAt?: string;
  errorMessage?: string;
  createdAt?: string;
}

interface GenerateResponse {
  totalContacts: number;
  createdCount: number;
  skippedCount: number;
}

interface SendResponse {
  totalMessages: number;
  attemptedCount: number;
  sentCount: number;
  failedCount: number;
}

@Component({
  selector: 'app-campaign-messages',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './campaign-messages.html',
  styleUrl: './campaign-messages.css',
})
export class CampaignMessages implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  private workspaceSubscription?: Subscription;
  private successTimeout?: ReturnType<typeof setTimeout>;

  campaignId = '';

  workspaceId: string | null = null;
  selectedRole: 'editor' | 'viewer' | null = null;

  campaign: Campaign | null = null;
  messages: CampaignMessage[] = [];

  isLoading = false;
  isGenerating = false;
  isSending = false;

  errorMessage = '';
  successMessage = '';

  showSendModal = false;

  get canManageMessages(): boolean {
    return this.selectedRole === 'editor';
  }

  get pendingCount(): number {
    return this.messages.filter((message) => message.status === 'pending').length;
  }

  get sentCount(): number {
    return this.messages.filter((message) => message.status === 'sent').length;
  }

  get failedCount(): number {
    return this.messages.filter((message) => message.status === 'failed').length;
  }

  ngOnInit(): void {
    this.campaignId = this.route.snapshot.paramMap.get('id') ?? '';

    this.workspaceSubscription = this.workspaceContext.workspace$.subscribe((workspace) => {
      this.workspaceId = workspace?.workspaceId ?? null;
      this.selectedRole = workspace?.role ?? null;

      this.messages = [];
      this.campaign = null;

      if (this.workspaceId && this.campaignId) {
        this.loadCampaign();
        this.loadMessages();
      }
    });
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }
  }

  loadCampaign(): void {
    if (!this.workspaceId) {
      return;
    }

    this.apiService
      .get<Campaign>(`api/campaigns/${this.campaignId}?workspaceId=${this.workspaceId}`)
      .subscribe({
        next: (response) => {
          this.campaign = response;
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.errorMessage = error?.error?.message || 'Unable to load campaign details.';
          this.cdr.detectChanges();
        },
      });
  }

  loadMessages(): void {
    if (!this.workspaceId) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.apiService
      .get<CampaignMessage[]>(
        `api/campaign-messages/campaign/${this.campaignId}?workspaceId=${this.workspaceId}`,
      )
      .subscribe({
        next: (response) => {
          this.messages = response ?? [];
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.isLoading = false;
          this.errorMessage = error?.error?.message || 'Unable to load campaign messages.';
          this.cdr.detectChanges();
        },
      });
  }

  generateMessages(): void {
    if (!this.workspaceId || this.isGenerating || !this.canManageMessages) {
      return;
    }

    this.isGenerating = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.apiService
      .post<GenerateResponse>(
        `api/campaign-messages/campaign/${this.campaignId}/generate?workspaceId=${this.workspaceId}`,
        {},
      )
      .subscribe({
        next: (response) => {
          this.isGenerating = false;

          this.showSuccessMessage(
            `${response.createdCount} messages generated successfully. ${response.skippedCount} existing messages skipped.`,
          );

          this.loadMessages();
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.isGenerating = false;
          this.errorMessage = error?.error?.message || 'Unable to generate campaign messages.';
          this.cdr.detectChanges();
        },
      });
  }

  openSendModal(): void {
    if (
      !this.canManageMessages ||
      !this.pendingCount ||
      this.isSending ||
      this.campaign?.status === 'completed' ||
      this.campaign?.status === 'running'
    ) {
      return;
    }

    this.showSendModal = true;
  }

  closeSendModal(): void {
    if (this.isSending) {
      return;
    }

    this.showSendModal = false;
  }

  sendCampaign(): void {
    if (!this.workspaceId || this.isSending || !this.pendingCount) {
      return;
    }

    this.showSendModal = false;
    this.isSending = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.apiService
      .post<SendResponse>(
        `api/campaign-messages/campaign/${this.campaignId}/send?workspaceId=${this.workspaceId}`,
        {},
      )
      .subscribe({
        next: (response) => {
          this.isSending = false;

          this.showSuccessMessage(
            `Campaign sending completed. Sent: ${response.sentCount}, Failed: ${response.failedCount}.`,
          );

          this.loadMessages();
          this.loadCampaign();
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.isSending = false;
          this.errorMessage = error?.error?.message || 'Unable to send campaign emails.';
          this.cdr.detectChanges();
        },
      });
  }

  getStatusClass(status: string): string {
    return `status-${status}`;
  }

  goBack(): void {
    this.router.navigate(['/outreach-flow/campaigns']);
  }

  showSuccessMessage(message: string): void {
    this.successMessage = message;

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }

    this.successTimeout = setTimeout(() => {
      this.successMessage = '';
      this.cdr.detectChanges();
    }, 3000);
  }

  trackByMessageId(_index: number, message: CampaignMessage): string {
    return message._id;
  }
}
