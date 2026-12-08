import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { renderIcon } from './view.icons.view.ts';
import { readView, type ViewTask } from './view.service.ts';
import { renderBoard, renderNow, renderPanel, renderTable, renderTip } from './view.task.view.ts';

function task(id: string, requires: string[] = [], commit?: string): Task {
  return { id, title: `Do ${id}`, requires, doneWhen: `${id} works`, lines: 10, ...(commit ? { commit } : {}) };
}

const PLAN: Roadmap = {
  blocks: [
    {
      code: 'GET',
      name: 'Get',
      tasks: [task('GET.1', [], 'abc1234'), task('GET.2', ['GET.1']), task('GET.3'), task('GET.4', ['GET.2'])],
    },
  ],
};

const view = readView(PLAN, ['get-3/x']);
const panelOf = (id: string): string => {
  const found = view.tasks.find((each) => each.id === id);
  if (found === undefined) throw new Error(`No ${id}`);
  return renderPanel(found, view);
};

describe('renderPanel', () => {
  it('offers the command that moves the task on from where it is', () => {
    expect(panelOf('GET.2')).toContain('git switch -c get-2/');
    expect(panelOf('GET.3')).toContain('roadmap close GET.3');
    expect(panelOf('GET.4')).toContain('roadmap why GET.4');
    expect(panelOf('GET.1')).not.toContain('class="cmd"');
    expect(panelOf('GET.1')).toContain('data-copy="abc1234"');
  });

  it('says when it is done and links what it requires and unblocks', () => {
    const panel = panelOf('GET.2');

    expect(panel).toContain('GET.2 works');
    expect(panel).toContain('data-open="GET.1"');
    expect(panel).toContain('data-open="GET.4"');
  });
});

describe('renderTip', () => {
  it('says what the task waits on, and leaves out what is already done', () => {
    const [waiting] = view.tasks.filter((each) => each.id === 'GET.4');
    const tip = waiting === undefined ? '' : renderTip(waiting, view);

    expect(tip).toContain('<template id="tip:GET.4">');
    expect(tip).toMatch(/waits on <span class="pill">.*GET\.2<\/span><\/div>/);
    expect(tip).not.toContain('GET.1');
  });
});

describe('renderNow', () => {
  it('offers the task with the command that starts it, or says why there is none', () => {
    const [ready] = view.tasks.filter((each) => each.id === 'GET.2');

    expect(renderNow(ready, 'Nothing left.')).toContain('git switch -c get-2/');
    expect(renderNow(undefined, 'Nothing <left>.')).toContain('Nothing &lt;left&gt;.');
  });
});

describe('renderTable', () => {
  it('gives every task a row with a key per sortable column, a doc weighing as analysis weighs it', () => {
    const tasks = [task('GET.1'), { ...task('GET.2'), lines: 'doc' as const }];
    const doc = readView({ blocks: [{ code: 'GET', name: 'Get', tasks }] }, []);
    const table = renderTable(doc.tasks, doc);

    expect(table.match(/<tr data-task=/g)).toHaveLength(2);
    expect(table).toContain('data-k-id="GET.1" data-k-title="do get.1" data-k-state="1" data-k-wave="1"');
    expect(table).toContain('data-k-size="20"');
  });
});

describe('renderBoard', () => {
  it('puts each task in the column of its state, the free ones in the order next hands them out', () => {
    const board = renderBoard(view);

    expect(board).toContain(`<span class="br">${renderIcon('branch', 12)} get-3/x</span>`);
    expect(board.indexOf('data-task="GET.2"')).toBeLessThan(board.indexOf('data-task="GET.3"'));
  });

  it('shows the last twelve done, counts them all, and says how many it left out', () => {
    const tasks = Array.from({ length: 14 }, (_, at) => task(`GET.${at + 1}`, [], 'abc1234'));
    const board = renderBoard(readView({ blocks: [{ code: 'GET', name: 'Get', tasks }] }, []));

    expect(board.match(/<button class="bc/g)).toHaveLength(12);
    expect(board).toContain('Done<span>14</span>');
    expect(board).toContain('and 2 more');
    expect(board.indexOf('data-task="GET.14"')).toBeLessThan(board.indexOf('data-task="GET.3"'));
    expect(board).not.toContain('data-task="GET.2"');
  });
});

describe('a branch name and a ref, which come from outside the plan’s checks', () => {
  const HOSTILE = '<img src=x onerror=alert(1)>';
  const hostile = readView({ blocks: [{ code: 'GET', name: 'Get', tasks: [{ ...task('GET.1'), ref: HOSTILE }] }] }, [
    `get-1/${HOSTILE}`,
  ]);
  const [only] = hostile.tasks;

  it.each([
    ['renderPanel', (each: ViewTask) => renderPanel(each, hostile)],
    ['renderTip', (each: ViewTask) => renderTip(each, hostile)],
    ['renderTable', () => renderTable(hostile.tasks, hostile)],
    ['renderBoard', () => renderBoard(hostile)],
  ])('are written as text by %s', (_, render) => {
    const html = only === undefined ? '' : render(only);

    expect(html).toContain('get-1/&lt;img');
    expect(html).not.toContain('<img');
  });
});
