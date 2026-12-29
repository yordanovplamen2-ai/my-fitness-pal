import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { providePrimeNG } from 'primeng/config';

import { routes } from './app.routes';
import { provideI18n } from './core/i18n';
import { theme } from './core/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // Otherwise the browser's Back loses its place when a page is not left.
      withRouterConfig({ canceledNavigationResolution: 'computed' }),
    ),
    provideHttpClient(),
    provideI18n(),
    providePrimeNG({ theme }),
  ],
};
