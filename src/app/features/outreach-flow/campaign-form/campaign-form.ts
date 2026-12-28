import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Template {
  _id: string;
  name: string;
  type: string;
}

interface Campaign {
  _id: string;
  name: string;
  templateId: string | { _id: string };
  targetTags: string[];
  status: 'draft' | 'running' | 'completed';
  scheduledAt?: string;
}

@Component({
  selector: 'app-campaign-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './campaign-form.html',
  styleUrl: './campaign-form.css',
})
export class CampaignForm implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);

  private workspaceSubscription?: Subscription;

  campaignId: string | null = null;
  workspaceId: string | null = null;
  isEditMode = false;
  isLoading = false;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  templates: Template[] = [];

  campaign = {
    name: '',
    templateId: '',
    targetTags: [] as string[],
    scheduledAt: '',
  };

  readonly availableTags = ['lead', 'premium', 'VIP'];

  ngOnInit(): void {
    this.campaignId = this.route.snapshot.paramMap.get('id');
    this.isEditMode = !!this.campaignId;

    this.workspaceSubscription = this.workspaceContext.workspace$.subscribe((workspace) => {
      if (!workspace) {
        this.workspaceId = null;
        this.templates = [];
        this.errorMessage = 'Please select a workspace first.';
        return;
      }

      if (workspace.role !== 'editor') {
        this.router.navigate(['/outreach-flow/campaigns']);
        return;
      }

      if (this.workspaceId !== workspace.workspaceId) {
        this.workspaceId = workspace.workspaceId;
        this.loadTemplates();

        if (this.isEditMode) {
          this.loadCampaign();
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();
  }

  loadTemplates(): void {
    if (!this.workspaceId) {
      return;
    }

    this.apiService.get<Template[]>(`api/templates?workspaceId=${this.workspaceId}`).subscribe({
      next: (response) => {
        this.templates = response;
      },
      error: () => {
        this.errorMessage = 'Unable to load templates.';
      },
    });
  }

  loadCampaign(): void {
    if (!this.workspaceId || !this.campaignId) {
      console.log('Missing workspaceId or campaignId');
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.apiService
      .get<Campaign | Campaign[]>(
        `api/campaigns/${this.campaignId}?workspaceId=${this.workspaceId}`,
      )
      .subscribe({
        next: (response) => {
          console.log('Campaign API response:', response);

          const campaign = Array.isArray(response) ? response[0] : response;

          if (!campaign) {
            this.errorMessage = 'Campaign not found.';
            this.isLoading = false;
            return;
          }

          const templateId =
            typeof campaign.templateId === 'string'
              ? campaign.templateId
              : campaign.templateId?._id;

          this.campaign = {
            name: campaign.name,
            templateId: templateId ?? '',
            targetTags: campaign.targetTags ?? [],
            scheduledAt: campaign.scheduledAt ? this.toDateTimeLocal(campaign.scheduledAt) : '',
          };

          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (error) => {
          console.error('Campaign API error:', error);
          this.errorMessage = error?.error?.message || 'Unable to load campaign details.';
          this.isLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  toDateTimeLocal(date: string): string {
    const parsedDate = new Date(date);
    const offset = parsedDate.getTimezoneOffset() * 60000;
    return new Date(parsedDate.getTime() - offset).toISOString().slice(0, 16);
  }

  toggleTag(tag: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    if (checked && !this.campaign.targetTags.includes(tag)) {
      this.campaign.targetTags.push(tag);
    } else if (!checked) {
      this.campaign.targetTags = this.campaign.targetTags.filter((item) => item !== tag);
    }
  }

  isTagSelected(tag: string): boolean {
    return this.campaign.targetTags.includes(tag);
  }

  saveCampaign(): void {
    if (!this.workspaceId) {
      this.errorMessage = 'Please select a workspace first.';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';

    if (!this.campaign.name.trim()) {
      this.errorMessage = 'Please enter a campaign name.';
      return;
    }

    if (!this.campaign.templateId) {
      this.errorMessage = 'Please select a template.';
      return;
    }

    if (this.campaign.targetTags.length === 0) {
      this.errorMessage = 'Please select at least one target tag.';
      return;
    }

    if (!this.campaign.scheduledAt) {
      this.errorMessage = 'Please select a scheduled date and time.';
      return;
    }

    const scheduledDate = new Date(this.campaign.scheduledAt);

    if (Number.isNaN(scheduledDate.getTime())) {
      this.errorMessage = 'Please select a valid scheduled date and time.';
      return;
    }

    const payload = {
      name: this.campaign.name.trim(),
      templateId: this.campaign.templateId,
      targetTags: this.campaign.targetTags,
      scheduledAt: scheduledDate.toISOString(),
    };

    this.isSaving = true;

    if (this.isEditMode && this.campaignId) {
      this.apiService
        .put(`api/campaigns/${this.campaignId}?workspaceId=${this.workspaceId}`, payload)
        .subscribe({
          next: () => {
            this.isSaving = false;
            this.router.navigate(['/outreach-flow/campaigns'], {
              queryParams: { updated: 'true' },
            });
          },
          error: (error) => {
            this.isSaving = false;
            this.errorMessage = error?.error?.message || 'Unable to update campaign.';
          },
        });
    } else {
      this.apiService.post(`api/campaigns?workspaceId=${this.workspaceId}`, payload).subscribe({
        next: () => {
          this.isSaving = false;
          this.router.navigate(['/outreach-flow/campaigns'], {
            queryParams: { created: 'true' },
          });
        },
        error: (error) => {
          this.isSaving = false;
          this.errorMessage = error?.error?.message || 'Unable to create campaign.';
        },
      });
    }
  }

  cancel(): void {
    this.router.navigate(['/outreach-flow/campaigns']);
  }
}
