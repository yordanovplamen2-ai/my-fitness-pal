import { InjectionToken } from '@angular/core';

// The build fills these in, see `define` in `angular.json` and `.github/workflows/deploy.yml`.
declare const BUILD_VERSION: string;
declare const BUILD_COMMIT: string;
declare const BUILD_TIME: string;

/** The version of the app that runs here. The server can have another one. */
export interface Build {
  /** The release's tag, or the branch on the test site. */
  readonly version: string;
  /** The full hash of the commit, unless it was built locally. */
  readonly commit: string | null;
  /** When it was built, in ISO 8601, unless it was built locally. */
  readonly builtAt: string | null;
}

/** The running version. Tests replace it. */
export const RUNNING_BUILD = new InjectionToken<Build>('running build', {
  providedIn: 'root',
  factory: () => ({
    version: BUILD_VERSION,
    commit: BUILD_COMMIT || null,
    builtAt: BUILD_TIME || null,
  }),
});
