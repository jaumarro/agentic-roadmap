import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';
import { renderDocument } from './block.layout.service.ts';

const FOLDED = [
  'name: Core',
  'tasks:',
  '  - id: COR.1',
  '    title: >-',
  '      A title long enough',
  '      to be folded in two',
  '    doneWhen: it works',
  '    lines: 10',
  '',
].join('\n');

function change(source: string, edit: (doc: ReturnType<typeof parseDocument>) => void): string {
  const doc = parseDocument(source);
  edit(doc);
  return renderDocument(doc, source);
}

describe('a block written back', () => {
  it('keeps a folded scalar folded as it was', () => {
    const written = change(FOLDED, (doc) => doc.setIn(['tasks', 0, 'commit'], 'abc1234'));

    expect(written).toBe(`${FOLDED}    commit: abc1234\n`);
  });

  it('writes a folded scalar anew when its value changed', () => {
    const second =
      '  - id: COR.2\n    title: >-\n      Another\n      folded one\n    doneWhen: it works\n    lines: 5\n';

    const written = change(`${FOLDED}${second}`, (doc) => doc.setIn(['tasks', 0, 'title'], 'Short'));

    expect(written).toContain('    title: >-\n      Short\n');
    expect(written).not.toContain('A title long enough');
    expect(written).toContain('      Another\n      folded one\n');
  });

  it('keeps each of several folded scalars', () => {
    const second =
      '  - id: COR.2\n    title: >-\n      Another\n      folded one\n    doneWhen: it works\n    lines: 5\n';
    const source = `${FOLDED}${second}`;

    const written = change(source, (doc) => doc.setIn(['tasks', 0, 'commit'], 'abc1234'));

    expect(written).toContain('      A title long enough\n      to be folded in two\n');
    expect(written).toContain('      Another\n      folded one\n');
    expect(parseDocument(written).getIn(['tasks', 0, 'title'])).toBe('A title long enough to be folded in two');
    expect(parseDocument(written).getIn(['tasks', 1, 'title'])).toBe('Another folded one');
  });

  it('gives up on the folds, not the data, when the library moves the indentation', () => {
    const flush = 'tasks:\n- id: COR.1\n  title: >-\n    A title\n    in two\n  lines: 10\n';

    const written = change(flush, (doc) => doc.setIn(['tasks', 0, 'commit'], 'abc1234'));

    expect(parseDocument(written).toJS()).toEqual({
      tasks: [{ id: 'COR.1', title: 'A title in two', lines: 10, commit: 'abc1234' }],
    });
  });

  it('keeps Windows line endings on every line', () => {
    const source = FOLDED.replaceAll('\n', '\r\n');

    const written = change(source, (doc) => doc.setIn(['tasks', 0, 'commit'], 'abc1234'));

    expect(written).toBe(`${FOLDED}    commit: abc1234\n`.replaceAll('\n', '\r\n'));
  });

  it('leaves Unix line endings alone', () => {
    const written = change(FOLDED, (doc) => doc.setIn(['tasks', 0, 'commit'], 'abc1234'));

    expect(written).not.toContain('\r');
  });
});
