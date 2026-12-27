import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { Subscription, finalize, distinctUntilChanged } from 'rxjs';

import { BaseChartDirective } from 'ng2-charts';
import { ChartData, ChartOptions } from 'chart.js';

import { ApiService } from '../../../core/services/api.service';
import { WorkspaceContextService } from '../../../core/services/workspace-context.service';

interface DashboardCounts {
  totalCampaigns: number;
  completedCampaigns: number;
  messagesSent: number;
  totalContacts: number;
}

interface CampaignsCompletedPerDay {
  date: string;
  count: number;
}

interface MessagesSentPerDay {
  date: string;
  type: 'text' | 'image';
  count: number;
}

interface ContactsReachedPerDay {
  date: string;
  count: number;
}

interface RecentCampaign {
  _id: string;
  name: string;
  status: 'draft' | 'running' | 'completed';
  targetTags: ('lead' | 'premium' | 'VIP')[];
  createdAt: string;
}

interface TopTag {
  tag: string;
  count: number;
}

interface DashboardResponse {
  counts: DashboardCounts;
  charts: {
    completedCampaignsPerDay: CampaignsCompletedPerDay[];
    messagesSentPerDay: MessagesSentPerDay[];
    contactsReachedPerDay: ContactsReachedPerDay[];
  };
  recentCampaigns: RecentCampaign[];
  topTags: TopTag[];
}

@Component({
  imports: [CommonModule, FormsModule, BaseChartDirective],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly workspaceContextService = inject(WorkspaceContextService);
  private readonly cdr = inject(ChangeDetectorRef);

  private workspaceSubscription?: Subscription;
  private dashboardSubscription?: Subscription;

  private requestId = 0;

  dashboard: DashboardResponse | null = null;

  isLoading = false;
  errorMessage = '';

  startDate = '';
  endDate = '';

  campaignChartData: ChartData<'line'> = {
    labels: [],
    datasets: [],
  };

  messageChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [],
  };

  contactsChartData: ChartData<'line'> = {
    labels: [],
    datasets: [],
  };

  chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
        },
      },
    },
  };

  barChartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
        },
      },
    },
  };

  ngOnInit(): void {
    this.setDefaultDateRange();

    this.workspaceSubscription = this.workspaceContextService.workspace$
      .pipe(
        distinctUntilChanged((previous, current) => previous?.workspaceId === current?.workspaceId),
      )
      .subscribe((workspace) => {
        if (!workspace) {
          this.requestId++;
          this.dashboardSubscription?.unsubscribe();

          this.dashboard = null;
          this.isLoading = false;
          this.cdr.markForCheck();
          return;
        }

        this.loadDashboard(workspace.workspaceId);
      });
  }

  setDefaultDateRange(): void {
    const today = new Date();
    const sevenDaysAgo = new Date();

    sevenDaysAgo.setDate(today.getDate() - 6);

    this.startDate = this.formatDate(sevenDaysAgo);
    this.endDate = this.formatDate(today);
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  onStartDateChange(): void {
    if (this.endDate && this.startDate > this.endDate) {
      this.endDate = this.startDate;
    }

    this.errorMessage = '';
  }

  onEndDateChange(): void {
    if (this.startDate && this.endDate < this.startDate) {
      this.startDate = this.endDate;
    }

    this.errorMessage = '';
  }

  private getDateLabels(): string[] {
    const labels: string[] = [];

    const current = new Date(`${this.startDate}T00:00:00`);
    const end = new Date(`${this.endDate}T00:00:00`);

    while (current <= end) {
      labels.push(this.formatDate(current));
      current.setDate(current.getDate() + 1);
    }

    return labels;
  }

  loadDashboard(workspaceId: string): void {
    if (!this.startDate || !this.endDate) {
      this.errorMessage = 'Please select both start and end dates.';
      this.isLoading = false;
      this.cdr.markForCheck();
      return;
    }

    if (this.startDate > this.endDate) {
      this.errorMessage = 'End date cannot be before start date.';
      this.isLoading = false;
      this.cdr.markForCheck();
      return;
    }

    const currentRequestId = ++this.requestId;

    this.dashboardSubscription?.unsubscribe();

    this.isLoading = true;
    this.errorMessage = '';

    const startDate = this.startDate;
    const endDate = this.endDate;

    this.cdr.markForCheck();

    this.dashboardSubscription = this.apiService
      .get<DashboardResponse>(
        `api/home/dashboard?workspaceId=${workspaceId}&startDate=${startDate}&endDate=${endDate}`,
      )
      .pipe(
        finalize(() => {
          if (currentRequestId === this.requestId) {
            this.isLoading = false;
            this.cdr.markForCheck();
          }
        }),
      )
      .subscribe({
        next: (response) => {
          if (
            currentRequestId !== this.requestId ||
            this.workspaceContextService.getWorkspaceId() !== workspaceId
          ) {
            return;
          }

          this.dashboard = response;
          this.updateCharts(response);

          this.cdr.markForCheck();
        },

        error: (error) => {
          if (currentRequestId !== this.requestId) {
            return;
          }

          this.dashboard = null;
          this.errorMessage = error?.error?.message || 'Unable to load dashboard data.';

          this.cdr.markForCheck();
        },
      });
  }

  private updateCharts(response: DashboardResponse): void {
    const labels = this.getDateLabels();

    const completedCampaigns = new Map(
      response.charts.completedCampaignsPerDay.map((item) => [item.date, item.count]),
    );

    const messagesByDate = new Map<string, { text: number; image: number }>();

    response.charts.messagesSentPerDay.forEach((item) => {
      const existing = messagesByDate.get(item.date) || {
        text: 0,
        image: 0,
      };

      existing[item.type] = item.count;
      messagesByDate.set(item.date, existing);
    });

    const contactsReached = new Map(
      response.charts.contactsReachedPerDay.map((item) => [item.date, item.count]),
    );

    this.campaignChartData = {
      labels,
      datasets: [
        {
          label: 'Completed Campaigns',
          data: labels.map((date) => completedCampaigns.get(date) || 0),
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.12)',
          fill: true,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
      ],
    };

    this.messageChartData = {
      labels,
      datasets: [
        {
          label: 'Text Messages',
          data: labels.map((date) => messagesByDate.get(date)?.text || 0),
          backgroundColor: '#6366f1',
          borderRadius: 6,
        },
        {
          label: 'Image Messages',
          data: labels.map((date) => messagesByDate.get(date)?.image || 0),
          backgroundColor: '#22c55e',
          borderRadius: 6,
        },
      ],
    };

    this.contactsChartData = {
      labels,
      datasets: [
        {
          label: 'Contacts Reached',
          data: labels.map((date) => contactsReached.get(date) || 0),
          borderColor: '#0ea5e9',
          backgroundColor: 'rgba(14, 165, 233, 0.12)',
          fill: true,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
      ],
    };
  }

  applyDateFilter(): void {
    const workspaceId = this.workspaceContextService.getWorkspaceId();

    if (!workspaceId) {
      this.errorMessage = 'Please select a workspace first.';
      this.cdr.markForCheck();
      return;
    }

    this.loadDashboard(workspaceId);
  }

  ngOnDestroy(): void {
    this.requestId++;

    this.workspaceSubscription?.unsubscribe();
    this.dashboardSubscription?.unsubscribe();
  }
}
