import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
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

interface ImageUploadResponse {
  imageUrl: string;
  imageName: string;
  imagePublicId: string;
  imageUploadedAt: string;
}

@Component({
  selector: 'app-template-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './template-form.html',
  styleUrl: './template-form.css',
})
export class TemplateForm implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly workspaceContextService = inject(WorkspaceContextService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private workspaceSubscription?: Subscription;
  private routeSubscription?: Subscription;

  workspaceId = '';
  selectedRole: 'editor' | 'viewer' | null = null;
  editingTemplateId: string | null = null;

  isLoading = false;
  isSaving = false;

  errorMessage = '';
  successMessage = '';

  selectedFile: File | null = null;
  imagePreview = '';

  readonly maxFileSize = 5 * 1024 * 1024;
  readonly allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

  templateForm = this.getEmptyForm();

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params) => {
      this.editingTemplateId = params.get('id');
    });

    this.workspaceSubscription = this.workspaceContextService.workspace$.subscribe((workspace) => {
      this.workspaceId = workspace?.workspaceId || '';
      this.selectedRole = workspace?.role || null;

      if (!this.workspaceId) {
        this.router.navigate(['/outreach-flow/templates']);
        return;
      }

      if (this.selectedRole !== 'editor') {
        this.router.navigate(['/outreach-flow/templates']);
        return;
      }

      if (this.editingTemplateId) {
        this.loadTemplate(this.editingTemplateId);
      } else {
        this.resetForm();
      }

      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();
    this.routeSubscription?.unsubscribe();
  }

  get isEditMode(): boolean {
    return !!this.editingTemplateId;
  }

  private getEmptyForm() {
    return {
      name: '',
      type: 'text' as 'text' | 'image',
      content: '',
      imageUrl: '',
      imageName: '',
      imagePublicId: '',
      imageUploadedAt: '',
    };
  }

  loadTemplate(templateId: string): void {
    this.isLoading = true;
    this.errorMessage = '';

    const workspaceId = this.workspaceId;

    this.apiService
      .get<Template>(`api/templates/${templateId}?workspaceId=${workspaceId}`)
      .subscribe({
        next: (response) => {
          if (this.workspaceId !== workspaceId) return;

          this.templateForm = {
            name: response.name,
            type: response.type,
            content: response.content,
            imageUrl: response.imageUrl || '',
            imageName: response.imageName || '',
            imagePublicId: response.imagePublicId || '',
            imageUploadedAt: response.imageUploadedAt || '',
          };

          this.imagePreview = response.imageUrl || '';
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.isLoading = false;
          this.errorMessage = 'Failed to load template details.';
          this.cdr.markForCheck();
        },
      });
  }

  onTemplateTypeChange(): void {
    if (this.templateForm.type === 'text') {
      this.clearImageSelection();

      this.templateForm.imageUrl = '';
      this.templateForm.imageName = '';
      this.templateForm.imagePublicId = '';
      this.templateForm.imageUploadedAt = '';
    }

    this.errorMessage = '';
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    this.errorMessage = '';

    if (!this.allowedImageTypes.includes(file.type)) {
      this.errorMessage = 'Only JPG, JPEG, PNG and WEBP images are supported.';
      input.value = '';
      return;
    }

    if (file.size > this.maxFileSize) {
      this.errorMessage = 'Image size must not exceed 5 MB.';
      input.value = '';
      return;
    }

    this.selectedFile = file;
    this.templateForm.imageUrl = '';
    this.templateForm.imageName = '';
    this.templateForm.imagePublicId = '';
    this.templateForm.imageUploadedAt = '';

    const reader = new FileReader();

    reader.onload = () => {
      this.imagePreview = reader.result as string;
      this.cdr.markForCheck();
    };

    reader.onerror = () => {
      this.errorMessage = 'Failed to preview selected image.';
      this.clearImageSelection();
      this.cdr.markForCheck();
    };

    reader.readAsDataURL(file);
  }

  removeSelectedImage(): void {
    this.clearImageSelection();

    this.templateForm.imageUrl = '';
    this.templateForm.imageName = '';
    this.templateForm.imagePublicId = '';
    this.templateForm.imageUploadedAt = '';

    this.errorMessage = '';
  }

  private clearImageSelection(): void {
    this.selectedFile = null;
    this.imagePreview = '';

    const input = document.getElementById('templateImage') as HTMLInputElement | null;

    if (input) {
      input.value = '';
    }
  }

  saveTemplate(): void {
    if (this.isSaving || !this.workspaceId) return;

    if (!this.templateForm.name.trim() || !this.templateForm.content.trim()) {
      this.errorMessage = 'Please fill in all required fields.';
      return;
    }

    if (this.templateForm.type === 'image' && !this.selectedFile && !this.templateForm.imageUrl) {
      this.errorMessage = 'Please select an image.';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';

    if (this.templateForm.type === 'image' && this.selectedFile) {
      this.uploadImage();
    } else {
      this.saveTemplateToBackend();
    }
  }

  private uploadImage(): void {
    if (!this.selectedFile) {
      this.saveTemplateToBackend();
      return;
    }

    const formData = new FormData();
    formData.append('image', this.selectedFile);

    this.apiService.post<ImageUploadResponse>('api/templates/upload-image', formData).subscribe({
      next: (response) => {
        this.templateForm.imageUrl = response.imageUrl;
        this.templateForm.imageName = response.imageName;
        this.templateForm.imagePublicId = response.imagePublicId;
        this.templateForm.imageUploadedAt = response.imageUploadedAt;

        this.selectedFile = null;
        this.saveTemplateToBackend();
      },
      error: () => {
        this.errorMessage = 'Image upload failed. Please try again.';
        this.isSaving = false;
        this.cdr.markForCheck();
      },
    });
  }

  private saveTemplateToBackend(): void {
    const workspaceId = this.workspaceId;

    const payload = {
      name: this.templateForm.name.trim(),
      type: this.templateForm.type,
      content: this.templateForm.content.trim(),
      ...(this.templateForm.type === 'image'
        ? {
            imageUrl: this.templateForm.imageUrl,
            imageName: this.templateForm.imageName,
            imagePublicId: this.templateForm.imagePublicId,
            imageUploadedAt: this.templateForm.imageUploadedAt,
          }
        : {}),
    };

    const request = this.editingTemplateId
      ? this.apiService.put<Template>(
          `api/templates/${this.editingTemplateId}?workspaceId=${workspaceId}`,
          payload,
        )
      : this.apiService.post<Template>(`api/templates?workspaceId=${workspaceId}`, payload);

    request.subscribe({
      next: () => {
        if (this.workspaceId !== workspaceId) return;

        this.isSaving = false;

        this.router.navigate(['/outreach-flow/templates'], {
          state: {
            successMessage: this.isEditMode
              ? 'Template updated successfully.'
              : 'Template created successfully.',
          },
        });
      },
      error: () => {
        this.errorMessage = 'Failed to save template.';
        this.isSaving = false;
        this.cdr.markForCheck();
      },
    });
  }

  cancelForm(): void {
    this.router.navigate(['/outreach-flow/templates']);
  }

  private resetForm(): void {
    this.templateForm = this.getEmptyForm();
    this.selectedFile = null;
    this.imagePreview = '';
  }
}
