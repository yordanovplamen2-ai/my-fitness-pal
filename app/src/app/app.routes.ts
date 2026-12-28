import { Routes } from '@angular/router';
import { consentMissingGuard } from './consent/consent-missing.guard';
import { siteClosedGuard } from './not-open/site-closed.guard';
import { signedInGuard } from './session/signed-in.guard';

export const routes: Routes = [
  // Stays first, so that no other page opens while the site is closed.
  {
    path: '**',
    canMatch: [siteClosedGuard],
    loadComponent: () => import('./not-open/not-open').then((m) => m.NotOpen),
  },
  // Pages above this open without consent. All that need a signed-in user belong below.
  {
    path: '**',
    canMatch: [consentMissingGuard],
    loadComponent: () => import('./consent/consent').then((m) => m.Consent),
  },
  { path: '', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome) },
  {
    path: 'goals',
    canActivate: [signedInGuard],
    loadComponent: () => import('./goals/goals').then((m) => m.Goals),
  },
  {
    path: 'settings',
    canActivate: [signedInGuard],
    loadComponent: () => import('./settings/settings').then((m) => m.Settings),
  },
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
