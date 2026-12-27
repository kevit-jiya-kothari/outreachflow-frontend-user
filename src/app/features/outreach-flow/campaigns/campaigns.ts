import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, interval } from 'rxjs';

import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Campaign {
  _id: string;
  name: string;
  templateId: string | { _id: string; name: string };
  targetTags: ('lead' | 'premium' | 'VIP')[];
  status: 'draft' | 'running' | 'completed';
  scheduledAt?: string;
  createdAt?: string;
}

interface Template {
  _id: string;
  name: string;
}

@Component({
  selector: 'app-campaigns',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './campaigns.html',
  styleUrl: './campaigns.css',
})
export class Campaigns implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);

  private workspaceSubscription?: Subscription;
  private pollingSubscription?: Subscription;
  private successTimeout?: ReturnType<typeof setTimeout>;

  campaigns: Campaign[] = [];
  templates: Template[] = [];

  workspaceId: string | null = null;
  selectedRole: 'editor' | 'viewer' | null = null;

  searchTerm = '';
  isLoading = false;

  errorMessage = '';
  successMessage = '';

  showViewModal = false;
  selectedCampaign: Campaign | null = null;

  showDeleteModal = false;
  campaignToDelete: Campaign | null = null;
  isDeleting = false;

  get canManageCampaigns(): boolean {
    return this.selectedRole === 'editor';
  }

  get filteredCampaigns(): Campaign[] {
    const search = this.searchTerm.trim().toLowerCase();

    if (!search) {
      return this.campaigns;
    }

    return this.campaigns.filter((campaign) => {
      const templateName = this.getTemplateName(campaign).toLowerCase();

      return (
        campaign.name.toLowerCase().includes(search) ||
        templateName.includes(search) ||
        campaign.status.toLowerCase().includes(search) ||
        campaign.targetTags.some((tag) => tag.toLowerCase().includes(search))
      );
    });
  }

  ngOnInit(): void {
    this.handleSuccessQueryParams();

    this.workspaceSubscription = this.workspaceContext.workspace$.subscribe((workspace) => {
      this.workspaceId = workspace?.workspaceId ?? null;
      this.selectedRole = workspace?.role ?? null;

      this.campaigns = [];
      this.templates = [];

      this.closeViewModal();
      this.closeDeleteModal();
      this.stopPolling();

      if (this.workspaceId) {
        this.loadCampaigns();
        this.loadTemplates();
      } else {
        this.isLoading = false;
      }

      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();
    this.stopPolling();

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }
  }

  private handleSuccessQueryParams(): void {
    const created = this.route.snapshot.queryParamMap.get('created');
    const updated = this.route.snapshot.queryParamMap.get('updated');

    if (created === 'true') {
      this.showSuccessMessage('Campaign created successfully.');
    } else if (updated === 'true') {
      this.showSuccessMessage('Campaign updated successfully.');
    }

    if (created || updated) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          created: null,
          updated: null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  loadCampaigns(showLoader = true): void {
    if (!this.workspaceId) {
      return;
    }

    if (showLoader) {
      this.isLoading = true;
    }

    this.errorMessage = '';

    this.apiService.get<Campaign[]>(`api/campaigns?workspaceId=${this.workspaceId}`).subscribe({
      next: (response) => {
        this.campaigns = response ?? [];
        this.isLoading = false;

        this.updatePolling();
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = error?.error?.message || 'Unable to load campaigns.';

        this.stopPolling();
        this.cdr.detectChanges();
      },
    });
  }

  loadTemplates(): void {
    if (!this.workspaceId) {
      return;
    }

    this.apiService.get<Template[]>(`api/templates?workspaceId=${this.workspaceId}`).subscribe({
      next: (response) => {
        this.templates = response ?? [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.templates = [];
        this.cdr.detectChanges();
      },
    });
  }

  private updatePolling(): void {
    const hasRunningCampaign = this.campaigns.some((campaign) => campaign.status === 'running');

    if (hasRunningCampaign && !this.pollingSubscription) {
      this.pollingSubscription = interval(3000).subscribe(() => {
        this.loadCampaigns(false);
      });
    } else if (!hasRunningCampaign) {
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    this.pollingSubscription?.unsubscribe();
    this.pollingSubscription = undefined;
  }

  getTemplateName(campaign: Campaign): string {
    if (typeof campaign.templateId === 'object' && campaign.templateId?.name) {
      return campaign.templateId.name;
    }

    const templateId = campaign.templateId as string;

    return this.templates.find((template) => template._id === templateId)?.name ?? 'Template';
  }

  createCampaign(): void {
    this.router.navigate(['/outreach-flow/campaigns/add']);
  }

  editCampaign(campaign: Campaign, event: Event): void {
    event.stopPropagation();

    this.router.navigate(['/outreach-flow/campaigns/edit', campaign._id]);
  }

  copyCampaign(campaign: Campaign, event: Event): void {
    event.stopPropagation();

    if (!this.workspaceId || !this.canManageCampaigns) {
      return;
    }

    this.errorMessage = '';

    this.apiService
      .post<Campaign>(`api/campaigns/${campaign._id}/copy?workspaceId=${this.workspaceId}`, {})
      .subscribe({
        next: () => {
          this.showSuccessMessage('Campaign copied successfully.');
          this.loadCampaigns();
        },
        error: (error) => {
          this.errorMessage = error?.error?.message || 'Unable to copy campaign.';

          this.cdr.detectChanges();
        },
      });
  }

  viewCampaign(campaign: Campaign): void {
    this.selectedCampaign = campaign;
    this.showViewModal = true;
  }

  closeViewModal(): void {
    this.showViewModal = false;
    this.selectedCampaign = null;
  }

  manageMessages(campaign: Campaign | null): void {
    if (!campaign?._id) {
      console.error('Cannot open campaign messages: No campaign selected.');
      return;
    }

    this.closeViewModal();

    this.router.navigate(['/outreach-flow/campaigns', campaign._id, 'messages']);
  }

  openDeleteModal(campaign: Campaign, event: Event): void {
    event.stopPropagation();

    this.campaignToDelete = campaign;
    this.showDeleteModal = true;
  }

  closeDeleteModal(): void {
    if (this.isDeleting) {
      return;
    }

    this.showDeleteModal = false;
    this.campaignToDelete = null;
  }

  deleteCampaign(): void {
    if (!this.workspaceId || !this.campaignToDelete || this.isDeleting) {
      return;
    }

    this.isDeleting = true;

    this.apiService
      .delete(`api/campaigns/${this.campaignToDelete._id}?workspaceId=${this.workspaceId}`)
      .subscribe({
        next: () => {
          this.isDeleting = false;
          this.showDeleteModal = false;
          this.campaignToDelete = null;

          this.showSuccessMessage('Campaign deleted successfully.');
          this.loadCampaigns();
        },
        error: (error) => {
          this.isDeleting = false;

          this.errorMessage = error?.error?.message || 'Unable to delete campaign.';

          this.cdr.detectChanges();
        },
      });
  }

  getStatusClass(status: string): string {
    return `status-${status}`;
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

  trackByCampaignId(_index: number, campaign: Campaign): string {
    return campaign._id;
  }
}
