import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, distinctUntilChanged } from 'rxjs';

import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Workspace {
  _id: string;
  name: string;
  slug?: string;
}

interface WorkspaceMember {
  workspaceId: Workspace | string;
  role: 'editor' | 'viewer' | 'admin';
}

interface Contact {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  tags: string[];
}

interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  tags: string[];
}

@Component({
  selector: 'app-contact-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.css',
})
export class ContactForm implements OnInit, OnDestroy {
  private apiService = inject(ApiService);
  private workspaceContextService = inject(WorkspaceContextService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  private workspaceSubscription?: Subscription;

  // Workspace details
  memberships: WorkspaceMember[] = [];
  selectedWorkspaceId = '';
  selectedRole = '';

  // Contact details
  contactId = '';
  isEditMode = false;

  contactForm: ContactFormData = {
    name: '',
    email: '',
    phone: '',
    tags: [],
  };

  // Form states
  isLoading = false;
  isSaving = false;

  errorMessage = '';

  ngOnInit(): void {
    this.contactId = this.route.snapshot.paramMap.get('id') || '';
    this.isEditMode = !!this.contactId;

    this.loadWorkspace();
  }

  ngOnDestroy(): void {
    this.workspaceSubscription?.unsubscribe();
  }

  // Load user's workspace memberships
  loadWorkspace(): void {
    this.isLoading = true;

    this.apiService.get<WorkspaceMember[]>('api/workspace-members/my-workspaces').subscribe({
      next: (response) => {
        this.memberships = response || [];

        this.workspaceSubscription = this.workspaceContextService.workspace$
          .pipe(distinctUntilChanged())
          .subscribe((workspace) => {
            const workspaceId = workspace?.workspaceId || '';

            if (!workspaceId) {
              this.selectedWorkspaceId = '';
              this.selectedRole = '';
              this.isLoading = false;
              this.router.navigate(['/outreach-flow/contacts']);
              this.cdr.detectChanges();
              return;
            }

            this.selectedWorkspaceId = workspaceId;

            const membership = this.memberships.find(
              (item) => this.getWorkspaceId(item.workspaceId) === workspaceId,
            );

            if (!membership) {
              this.isLoading = false;
              this.router.navigate(['/outreach-flow/contacts']);
              return;
            }

            this.selectedRole = membership.role;

            if (!this.canManageContacts) {
              this.isLoading = false;
              this.router.navigate(['/outreach-flow/contacts']);
              return;
            }

            if (this.isEditMode) {
              this.loadContact();
            } else {
              this.isLoading = false;
              this.cdr.detectChanges();
            }
          });
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = error?.error?.message || 'Unable to load workspace details.';
        this.cdr.detectChanges();
      },
    });
  }

  // Get workspace ID from membership
  private getWorkspaceId(workspace: Workspace | string): string {
    return typeof workspace === 'string' ? workspace : workspace._id;
  }

  // Check whether the current user can manage contacts
  get canManageContacts(): boolean {
    return this.selectedRole === 'editor' || this.selectedRole === 'admin';
  }

  // Load existing contact for editing
  loadContact(): void {
    if (!this.selectedWorkspaceId || !this.contactId) {
      this.isLoading = false;
      return;
    }

    this.apiService
      .get<Contact[]>(`api/contacts?workspaceId=${this.selectedWorkspaceId}`)
      .subscribe({
        next: (contacts) => {
          const contact = (contacts || []).find((item) => item._id === this.contactId);

          if (!contact) {
            this.errorMessage = 'Contact not found.';
            this.isLoading = false;
            this.cdr.detectChanges();
            return;
          }

          this.contactForm = {
            name: contact.name || '',
            email: contact.email || '',
            phone: contact.phone || '',
            tags: contact.tags ? [...contact.tags] : [],
          };

          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (error) => {
          this.errorMessage = error?.error?.message || 'Unable to load contact details.';
          this.isLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  // Select or unselect contact tags
  toggleTag(tag: string): void {
    const index = this.contactForm.tags.indexOf(tag);

    if (index === -1) {
      this.contactForm.tags.push(tag);
    } else {
      this.contactForm.tags.splice(index, 1);
    }
  }

  // Create or update contact
  saveContact(): void {
    if (this.isSaving || !this.selectedWorkspaceId) {
      return;
    }

    if (!this.contactForm.name.trim() || !this.contactForm.email.trim()) {
      this.errorMessage = 'Please enter the contact name and email address.';
      return;
    }

    if (!this.canManageContacts) {
      this.errorMessage = 'You do not have permission to manage contacts.';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';

    const payload: ContactFormData = {
      name: this.contactForm.name.trim(),
      email: this.contactForm.email.trim(),
      phone: this.contactForm.phone.trim(),
      tags: this.contactForm.tags,
    };

    if (this.isEditMode) {
      this.updateContact(payload);
    } else {
      this.createContact(payload);
    }
  }

  // Create new contact
  private createContact(payload: ContactFormData): void {
    this.apiService
      .post(`api/contacts?workspaceId=${this.selectedWorkspaceId}`, payload)
      .subscribe({
        next: () => {
          this.isSaving = false;

          this.router.navigate(['/outreach-flow/contacts'], {
            state: {
              successMessage: 'Contact created successfully.',
            },
          });
        },
        error: (error) => {
          this.isSaving = false;
          this.errorMessage = error?.error?.message || 'Unable to create contact.';
          this.cdr.detectChanges();
        },
      });
  }

  // Update existing contact
  private updateContact(payload: ContactFormData): void {
    this.apiService
      .put(`api/contacts/${this.contactId}?workspaceId=${this.selectedWorkspaceId}`, payload)
      .subscribe({
        next: () => {
          this.isSaving = false;

          this.router.navigate(['/outreach-flow/contacts'], {
            state: {
              successMessage: 'Contact updated successfully.',
            },
          });
        },
        error: (error) => {
          this.isSaving = false;
          this.errorMessage = error?.error?.message || 'Unable to update contact.';
          this.cdr.detectChanges();
        },
      });
  }

  // Cancel and return to contacts list
  cancel(): void {
    this.router.navigate(['/outreach-flow/contacts']);
  }
}
