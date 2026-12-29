/**
 * The body of `GET /api/export?userId=<userId>&part=<number>`: a part of everything stored about the
 * user. Workers have too little time for all of it at once.
 *
 * The parts start at 0. Each has the next rows of every list, and the same of everything else.
 */
export interface ExportPart {
  /** Changes with every change of the user's data. Parts with another one don't belong together. */
  readonly state: string;
  readonly hasMore: boolean;
  readonly file: Readonly<Record<string, unknown>>;
}
