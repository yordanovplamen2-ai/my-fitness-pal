import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { consentMissingGuard } from './consent/consent-missing.guard';
import { siteClosedGuard } from './not-open/site-closed.guard';
import { SessionService } from './session/session.service';
import type { DescribePage } from './describe/describe-page';
import type { FoodSearch } from './foods/food-search';
import { signedInGuard } from './session/signed-in.guard';

export const routes: Routes = [
  // Stays first, so that no other page opens while the site is closed.
  {
    path: '**',
    canMatch: [siteClosedGuard],
    data: { notOpen: true },
    loadComponent: () => import('./not-open/not-open').then((m) => m.NotOpen),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./privacy/privacy').then((m) => m.Privacy),
  },
  // Pages above this open without consent. All that need a signed-in user belong below.
  {
    path: '**',
    canMatch: [consentMissingGuard],
    loadComponent: () => import('./consent/consent').then((m) => m.Consent),
  },
  {
    path: '',
    pathMatch: 'full',
    canMatch: [() => inject(SessionService).isSignedIn()],
    loadComponent: () => import('./today/today').then((m) => m.Today),
  },
  { path: '', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome) },
  {
    path: 'goals',
    canActivate: [signedInGuard],
    loadComponent: () => import('./goals/goals').then((m) => m.Goals),
  },
  {
    path: 'goal-wizard',
    canActivate: [signedInGuard],
    loadComponent: () => import('./goal-wizard/goal-wizard').then((m) => m.GoalWizard),
  },
  {
    path: 'my-foods',
    canActivate: [signedInGuard],
    loadComponent: () => import('./my-foods/my-foods').then((m) => m.MyFoods),
  },
  {
    path: 'saved-meals/:id',
    canActivate: [signedInGuard],
    loadComponent: () => import('./saved-meals/saved-meal-page').then((m) => m.SavedMealPage),
  },
  {
    path: 'settings',
    canActivate: [signedInGuard],
    loadComponent: () => import('./settings/settings').then((m) => m.Settings),
  },
  {
    path: 'meals/:meal',
    canActivate: [signedInGuard],
    loadComponent: () => import('./meal/meal-page').then((m) => m.MealPage),
  },
  {
    path: 'meals/:meal/entries/:id',
    canActivate: [signedInGuard],
    loadComponent: () =>
      import('./saved-meals/logged-saved-meal-page').then((m) => m.LoggedSavedMealPage),
  },
  {
    path: 'log',
    canActivate: [signedInGuard],
    canDeactivate: [(page: FoodSearch) => page.canLeave()],
    loadComponent: () => import('./foods/food-search').then((m) => m.FoodSearch),
  },
  {
    path: 'describe',
    canActivate: [signedInGuard],
    canDeactivate: [(page: DescribePage) => page.canLeave()],
    loadComponent: () => import('./describe/describe-page').then((m) => m.DescribePage),
  },
  {
    path: 'scan',
    canActivate: [signedInGuard],
    loadComponent: () => import('./scan/scan-barcode').then((m) => m.ScanBarcode),
  },
  {
    path: 'progress',
    canActivate: [signedInGuard],
    loadComponent: () => import('./progress/progress').then((m) => m.Progress),
  },
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
