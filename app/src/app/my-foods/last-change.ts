/** What happened last to a food or a saved meal, which My foods says. */
export interface LastChange {
  readonly name: string;
  readonly state: 'saved' | 'deleted';
}
