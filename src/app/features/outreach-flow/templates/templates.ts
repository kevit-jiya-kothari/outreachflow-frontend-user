import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Template {
  _id: string;
  name: string;
  type: 'text' | 'image';
  content: string;
  imageUrl?: string;
  imageName?: string;
  imagePublicId?: string;
  imageUploadedAt?: string;
  workspaceId: string;
  createdBy: string;
}

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './templates.html',
  styleUrl: './templates.css',
})
export class Templates implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly workspaceContextService = inject(WorkspaceContextService);
  private readonly router = inject(Router);

  private workspaceSubscription?: Subscription;
  private successMessageTimeout?: ReturnType<typeof setTimeout>;
  private errorMessageTimeout?: ReturnType<typeof setTimeout>;

  templates: Template[] = [];
  selectedTemplateFilter: 'all' | 'text' | 'image' = 'all';
  selectedWorkspaceId = '';
  selectedRole: 'editor' | 'viewer' | null = null;
  isLoading = false;
  isDeleting = false;
  errorMessage = '';
  successMessage = '';
  showViewModal = false;
  showDeleteModal = false;
  selectedTemplate: Template | null = null;
  selectedTemplateForDelete: Template | null = null;

  ngOnInit(): void {
    this.subscribeToWorkspaceChanges();
    const message = history.state?.successMessage;

    if (message) {
      this.showSuccessMessage(message);
      history.replaceState({ ...history.state, successMessage: null }, '');
    }
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();
    this.clearSuccessMessageTimeout();
    this.clearErrorMessageTimeout();
  }

  private clearSuccessMessageTimeout(): void {
    if (this.successMessageTimeout) {
      clearTimeout(this.successMessageTimeout);
      this.successMessageTimeout = undefined;
    }
  }

  private clearErrorMessageTimeout(): void {
    if (this.errorMessageTimeout) {
      clearTimeout(this.errorMessageTimeout);
      this.errorMessageTimeout = undefined;
    }
  }

  private showSuccessMessage(message: string): void {
    this.clearSuccessMessageTimeout();
    this.successMessage = message;
    this.cdr.markForCheck();

    this.successMessageTimeout = setTimeout(() => {
      this.successMessage = '';
      this.successMessageTimeout = undefined;
      this.cdr.markForCheck();
    }, 3000);
  }

  private showErrorMessage(message: string): void {
    this.clearErrorMessageTimeout();
    this.errorMessage = message;
    this.cdr.markForCheck();

    this.errorMessageTimeout = setTimeout(() => {
      this.errorMessage = '';
      this.errorMessageTimeout = undefined;
      this.cdr.markForCheck();
    }, 3000);
  }

  subscribeToWorkspaceChanges(): void {
    this.workspaceSubscription = this.workspaceContextService.workspace$.subscribe((workspace) => {
      this.clearSuccessMessageTimeout();
      this.clearErrorMessageTimeout();
      this.successMessage = '';
      this.errorMessage = '';
      this.showViewModal = false;
      this.showDeleteModal = false;
      this.selectedTemplate = null;
      this.selectedTemplateForDelete = null;

      if (workspace) {
        this.selectedWorkspaceId = workspace.workspaceId;
        this.selectedRole = workspace.role;
        this.loadTemplates(workspace.workspaceId);
      } else {
        this.selectedWorkspaceId = '';
        this.selectedRole = null;
        this.templates = [];
        this.isLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadTemplates(workspaceId: string): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.clearErrorMessageTimeout();
    this.templates = [];

    this.apiService.get<Template[]>(`api/templates?workspaceId=${workspaceId}`).subscribe({
      next: (response: Template[]) => {
        if (this.selectedWorkspaceId !== workspaceId) return;
        this.templates = response;
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.selectedWorkspaceId !== workspaceId) return;
        this.showErrorMessage('Failed to load templates.');
        this.isLoading = false;
        this.cdr.markForCheck();
      },
    });
  }

  get canManageTemplates(): boolean {
    return this.selectedRole === 'editor';
  }

  get isViewer(): boolean {
    return this.selectedRole === 'viewer';
  }

  get filteredTemplates(): Template[] {
    if (this.selectedTemplateFilter === 'all') {
      return this.templates;
    }
    return this.templates.filter((template) => template.type === this.selectedTemplateFilter);
  }

  openCreateForm(): void {
    if (!this.canManageTemplates || !this.selectedWorkspaceId) return;
    this.errorMessage = '';
    this.clearErrorMessageTimeout();
    this.clearSuccessMessageTimeout();
    this.successMessage = '';
    this.router.navigate(['/outreach-flow/templates/add']);
  }

  viewTemplate(templateId: string): void {
    if (!this.selectedWorkspaceId) return;
    const workspaceId = this.selectedWorkspaceId;
    this.errorMessage = '';
    this.clearErrorMessageTimeout();
    this.selectedTemplate = null;
    this.showViewModal = true;
    this.cdr.detectChanges();

    this.apiService
      .get<Template>(`api/templates/${templateId}?workspaceId=${workspaceId}`)
      .subscribe({
        next: (response: Template) => {
          if (this.selectedWorkspaceId !== workspaceId) return;
          this.selectedTemplate = response;
          this.cdr.detectChanges();
        },
        error: (error) => {
          console.error('Template details error:', error);
          this.showViewModal = false;
          this.selectedTemplate = null;
          this.showErrorMessage('Failed to load template details.');
          this.cdr.detectChanges();
        },
      });
  }

  closeViewModal(): void {
    this.showViewModal = false;
    this.selectedTemplate = null;
  }

  editTemplate(template: Template): void {
    if (!this.canManageTemplates) return;
    this.showViewModal = false;
    this.selectedTemplate = null;
    this.errorMessage = '';
    this.clearErrorMessageTimeout();
    this.clearSuccessMessageTimeout();
    this.successMessage = '';
    this.router.navigate(['/outreach-flow/templates/edit', template._id]);
  }

  confirmDeleteTemplate(template: Template): void {
    if (!this.canManageTemplates || this.isDeleting) return;
    this.clearSuccessMessageTimeout();
    this.clearErrorMessageTimeout();
    this.successMessage = '';
    this.errorMessage = '';
    this.selectedTemplateForDelete = template;
    this.showDeleteModal = true;
  }

  closeDeleteModal(): void {
    if (this.isDeleting) return;
    this.showDeleteModal = false;
    this.selectedTemplateForDelete = null;
  }

  deleteTemplate(): void {
    if (
      !this.canManageTemplates ||
      !this.selectedWorkspaceId ||
      !this.selectedTemplateForDelete ||
      this.isDeleting
    ) {
      return;
    }

    const workspaceId = this.selectedWorkspaceId;
    const templateId = this.selectedTemplateForDelete._id;
    this.isDeleting = true;
    this.errorMessage = '';
    this.clearErrorMessageTimeout();
    this.clearSuccessMessageTimeout();
    this.successMessage = '';

    this.apiService
      .delete<Template>(`api/templates/${templateId}?workspaceId=${workspaceId}`)
      .subscribe({
        next: () => {
          if (this.selectedWorkspaceId !== workspaceId) return;
          this.showDeleteModal = false;
          this.selectedTemplateForDelete = null;
          this.isDeleting = false;
          this.showSuccessMessage('Template deleted successfully.');
          this.loadTemplates(workspaceId);
          this.cdr.markForCheck();
        },
        error: () => {
          this.showErrorMessage('Failed to delete template.');
          this.isDeleting = false;
          this.showDeleteModal = false;
          this.selectedTemplateForDelete = null;
          this.cdr.markForCheck();
        },
      });
  }
}
