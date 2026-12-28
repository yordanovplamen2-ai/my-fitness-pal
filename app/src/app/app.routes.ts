import { Routes } from '@angular/router';
import { consentMissingGuard } from './consent/consent-missing.guard';
import { siteClosedGuard } from './not-open/site-closed.guard';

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
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
