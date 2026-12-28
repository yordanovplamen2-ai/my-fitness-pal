/**
 * The body of `GET /api/site`.
 */
export interface SiteResponse {
  /** Whether people can use the site. A closed site shows only the "not open yet" page. */
  readonly open: boolean;
  /** The release's tag, or the branch on the test site. */
  readonly version: string;
  /** The full hash of the running commit, unless it runs locally. */
  readonly commit: string | null;
  /** When it was deployed, in ISO 8601, unless it runs locally. */
  readonly deployedAt: string | null;
}
