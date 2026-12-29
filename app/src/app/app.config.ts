import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { providePrimeNG } from 'primeng/config';
import { catchError, defer, EMPTY, filter } from 'rxjs';

import { routes } from './app.routes';
import { AppUpdates } from './core/app-updates';
import { Connection, watchConnection } from './core/connection';
import { provideI18n } from './core/i18n';
import { Installation } from './core/installation';
import { MissingFileHandler } from './core/missing-file-handler';
import { SiteApiService } from './core/site-api.service';
import { theme } from './core/theme';

/** Waits until the site is known to be open. A closed one keeps nothing on the device. */
function waitForOpenSite() {
  const siteApi = inject(SiteApiService);
  return defer(() => siteApi.getSite()).pipe(
    filter(({ open }) => open),
    catchError(() => EMPTY),
  );
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // Otherwise the browser's Back loses its place when a page is not left.
      withRouterConfig({ canceledNavigationResolution: 'computed' }),
    ),
    provideHttpClient(withInterceptors([watchConnection])),
    provideI18n(),
    providePrimeNG({ theme }),
    { provide: ErrorHandler, useClass: MissingFileHandler },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: waitForOpenSite,
    }),
    provideAppInitializer(() => {
      inject(Connection).start();
      inject(AppUpdates).start();
      inject(Installation).start();
    }),
  ],
};
