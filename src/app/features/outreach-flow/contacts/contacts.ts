import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface Contact {
  _id: string;
  name: string;
  email: string;
  phone: string;
  tags: string[];
}

interface WorkspaceContext {
  workspaceId: string;
  role: string;
}

@Component({
  selector: 'app-contacts',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './contacts.html',
  styleUrl: './contacts.css',
})
export class Contacts implements OnInit, OnDestroy {
  contacts: Contact[] = [];
  workspaceId = '';
  selectedRole = '';
  searchPhone = '';
  isLoading = false;
  selectedContact: Contact | null = null;
  showDetailsModal = false;
  selectedContactForDelete: Contact | null = null;
  showDeleteModal = false;
  isDeleting = false;
  successMessage = '';
  errorMessage = '';

  private subscription = new Subscription();
  private successTimeout: ReturnType<typeof setTimeout> | null = null;
  private errorTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private apiService: ApiService,
    private workspaceContextService: WorkspaceContextService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.subscription.add(
      this.workspaceContextService.workspace$.subscribe((workspace: WorkspaceContext | null) => {
        this.workspaceId = workspace?.workspaceId || '';
        this.selectedRole = workspace?.role || '';

        if (this.workspaceId) {
          this.loadContacts(this.workspaceId);
        } else {
          this.contacts = [];
          this.isLoading = false;
        }

        this.cdr.detectChanges();
      }),
    );

    const message = history.state?.successMessage;

    if (message) {
      this.showSuccess(message);
      history.replaceState({}, document.title);
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
    }
  }

  get filteredContacts(): Contact[] {
    const search = this.searchPhone.trim().toLowerCase();

    if (!search) {
      return this.contacts;
    }

    return this.contacts.filter((contact) => (contact.phone || '').toLowerCase().includes(search));
  }

  get canManageContacts(): boolean {
    return ['editor', 'admin'].includes(this.selectedRole.toLowerCase());
  }

  get isViewer(): boolean {
    return this.selectedRole.toLowerCase() === 'viewer';
  }

  loadContacts(workspaceId: string): void {
    if (!workspaceId) {
      this.contacts = [];
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.clearMessages();

    this.apiService.get<Contact[]>(`api/contacts?workspaceId=${workspaceId}`).subscribe({
      next: (response) => {
        this.contacts = response || [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.isLoading = false;
        this.showError(error?.error?.message || 'Unable to load contacts.');
      },
    });
  }

  addContact(): void {
    if (!this.canManageContacts) {
      return;
    }

    this.router.navigate(['/outreach-flow/contacts/add']);
  }

  editContact(contact: Contact): void {
    if (!this.canManageContacts) {
      return;
    }

    this.router.navigate(['/outreach-flow/contacts/edit', contact._id]);
  }

  viewContact(contact: Contact): void {
    this.selectedContact = contact;
    this.showDetailsModal = true;
  }

  closeDetailsModal(): void {
    this.showDetailsModal = false;
    this.selectedContact = null;
  }

  confirmDeleteContact(contact: Contact): void {
    if (!this.canManageContacts) {
      return;
    }

    this.selectedContactForDelete = contact;
    this.showDeleteModal = true;
  }

  closeDeleteModal(): void {
    if (this.isDeleting) {
      return;
    }

    this.showDeleteModal = false;
    this.selectedContactForDelete = null;
  }

  deleteContact(): void {
    if (!this.selectedContactForDelete || !this.workspaceId || this.isDeleting) {
      return;
    }

    const contactId = this.selectedContactForDelete._id;

    this.isDeleting = true;
    this.clearMessages();

    this.apiService.delete(`api/contacts/${contactId}?workspaceId=${this.workspaceId}`).subscribe({
      next: () => {
        this.contacts = this.contacts.filter((contact) => contact._id !== contactId);
        this.showDeleteModal = false;
        this.selectedContactForDelete = null;
        this.isDeleting = false;

        this.showSuccess('Contact deleted successfully.');
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.isDeleting = false;
        this.showError(error?.error?.message || 'Unable to delete contact.');
      },
    });
  }

  showSuccess(message: string): void {
    this.successMessage = message;
    this.errorMessage = '';

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
      this.errorTimeout = null;
    }

    this.cdr.detectChanges();

    this.successTimeout = setTimeout(() => {
      this.successMessage = '';
      this.successTimeout = null;
      this.cdr.detectChanges();
    }, 3000);
  }

  showError(message: string): void {
    this.errorMessage = message;
    this.successMessage = '';

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
    }

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
      this.successTimeout = null;
    }

    this.cdr.detectChanges();

    this.errorTimeout = setTimeout(() => {
      this.errorMessage = '';
      this.errorTimeout = null;
      this.cdr.detectChanges();
    }, 3000);
  }

  clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (this.errorTimeout) {
      clearTimeout(this.errorTimeout);
      this.errorTimeout = null;
    }

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
      this.successTimeout = null;
    }
  }

  trackContact(index: number, contact: Contact): string {
    return contact._id;
  }
}
