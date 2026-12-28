export type Row = Readonly<Record<string, string>>;

/**
 * Reads a table with its column names in the first line.
 *
 * @param text - The table. A value in double quotes can contain separators, new lines and doubled quotes.
 * @param options - `separator` is the character between two values.
 * @returns The rows, by column name.
 * @throws Error when a row has more or fewer values than there are columns.
 */
export function parseTable(text: string, { separator }: { separator: ',' | '\t' }): Row[] {
  const value = new RegExp(
    `(?:"((?:[^"]|"")*)"|([^${separator}\r\n]*))(${separator}|\r?\n|$)`,
    'y',
  );
  const lines: string[][] = [];
  let line: string[] = [];
  // After a separator at the very end, one empty value is left.
  while (value.lastIndex < text.length || line.length > 0) {
    const [, quoted, plain, end] =
      value.exec(text) ?? fail(`Unexpected quote in line ${lines.length + 1}`);
    line.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== separator) {
      lines.push(line);
      line = [];
    }
  }
  const [columns, ...rows] = lines;
  return rows.map((values, index) => {
    if (values.length !== columns.length) {
      fail(`Row ${index + 1} has ${values.length} values for ${columns.length} columns`);
    }
    return Object.fromEntries(columns.map((column, position) => [column, values[position]]));
  });
}

function fail(message: string): never {
  throw new Error(message);
}
