import type { SiteResponse } from '@calorie-tracker/shared';

/** The settings that describe the running site. The deploy sets all but `SITE_OPEN`. */
export interface SiteEnv {
  readonly SITE_OPEN?: string;
  readonly VERSION?: string;
  readonly COMMIT?: string;
  readonly DEPLOYED_AT?: string;
}

/**
 * Describes the running site.
 *
 * @param env - The settings. The site is closed unless `SITE_OPEN` is `true`.
 * @returns The description.
 */
export function readSite(env: SiteEnv): SiteResponse {
  return {
    open: env.SITE_OPEN === 'true',
    version: env.VERSION ?? 'local',
    commit: env.COMMIT ?? null,
    deployedAt: env.DEPLOYED_AT ?? null,
  };
}
