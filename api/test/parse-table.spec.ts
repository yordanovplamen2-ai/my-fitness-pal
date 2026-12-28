import { describe, expect, it } from 'vitest';
import { parseTable } from '../foods/parse-table';

describe('parseTable', () => {
  it('should read quoted values with separators, quotes and new lines', () => {
    const text = '"id","name"\r\n"1","Pizza, 14"" pie"\n2,"two\nlines"\n3,""\n4,';

    expect(parseTable(text, { separator: ',' })).toEqual([
      { id: '1', name: 'Pizza, 14" pie' },
      { id: '2', name: 'two\nlines' },
      { id: '3', name: '' },
      { id: '4', name: '' },
    ]);
  });

  it('should refuse a row with another number of values', () => {
    expect(() => parseTable('a\tb\n1\n', { separator: '\t' })).toThrow('Row 1');
  });
});
