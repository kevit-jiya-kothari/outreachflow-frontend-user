import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { workspaceGuard } from './core/guards/workspace.guard';

export const userRoutes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login-user/login-user').then((m) => m.LoginUser),
    data: { portal: 'user' },
  },
  {
    path: 'activate-account',
    loadComponent: () =>
      import('./features/auth/activate-account/activate-account').then((m) => m.ActivateAccount),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'select-workspace',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/workspaces/select-workspace/select-workspace').then(
        (m) => m.SelectWorkspace,
      ),
  },
  {
    path: 'outreach-flow',
    canActivate: [authGuard, workspaceGuard],
    loadComponent: () =>
      import('./features/outreach-flow/outreach-layout/outreach-layout').then(
        (m) => m.OutreachLayout,
      ),
    children: [
      {
        path: 'my-account',
        loadComponent: () =>
          import('./shared/components/my-account/my-account').then((m) => m.MyAccount),
      },
      {
        path: 'home',
        loadComponent: () => import('./features/outreach-flow/home/home').then((m) => m.Home),
      },
      {
        path: 'contacts/add',
        loadComponent: () =>
          import('./features/outreach-flow/contact-form/contact-form').then((m) => m.ContactForm),
      },
      {
        path: 'contacts/edit/:id',
        loadComponent: () =>
          import('./features/outreach-flow/contact-form/contact-form').then((m) => m.ContactForm),
      },
      {
        path: 'contacts',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/outreach-flow/contacts/contacts').then((m) => m.Contacts),
      },
      {
        path: 'templates/add',
        loadComponent: () =>
          import('./features/outreach-flow/template-form/template-form').then(
            (m) => m.TemplateForm,
          ),
      },
      {
        path: 'templates/edit/:id',
        loadComponent: () =>
          import('./features/outreach-flow/template-form/template-form').then(
            (m) => m.TemplateForm,
          ),
      },
      {
        path: 'templates',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/outreach-flow/templates/templates').then((m) => m.Templates),
      },
      {
        path: 'campaigns/add',
        loadComponent: () =>
          import('./features/outreach-flow/campaign-form/campaign-form').then(
            (m) => m.CampaignForm,
          ),
      },
      {
        path: 'campaigns/edit/:id',
        loadComponent: () =>
          import('./features/outreach-flow/campaign-form/campaign-form').then(
            (m) => m.CampaignForm,
          ),
      },
      {
        path: 'campaigns/:id/messages',
        loadComponent: () =>
          import('./features/outreach-flow/campaign-messages/campaign-messages').then(
            (m) => m.CampaignMessages,
          ),
      },
      {
        path: 'campaigns',
        loadComponent: () =>
          import('./features/outreach-flow/campaigns/campaigns').then((m) => m.Campaigns),
      },
      { path: '', redirectTo: 'home', pathMatch: 'full' },
    ],
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: '**', redirectTo: 'login' },
];
