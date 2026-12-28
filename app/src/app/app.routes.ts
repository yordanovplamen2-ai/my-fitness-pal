import { Routes } from '@angular/router';
import { siteClosedGuard } from './not-open/site-closed.guard';

export const routes: Routes = [
  // Stays first, so that no other page opens while the site is closed.
  {
    path: '**',
    canMatch: [siteClosedGuard],
    loadComponent: () => import('./not-open/not-open').then((m) => m.NotOpen),
  },
  { path: '', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome) },
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
