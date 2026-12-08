import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { renderBlockGraph, renderTaskGraph } from './view.graph.view.ts';
import { readView } from './view.service.ts';

function task(id: string, requires: string[] = [], commit?: string): Task {
  return { id, title: `Do ${id}`, requires, doneWhen: 'x', lines: 10, ...(commit ? { commit } : {}) };
}

const PLAN: Roadmap = {
  blocks: [
    {
      code: 'GET',
      name: 'Get',
      tasks: [task('GET.1', [], 'abc1234'), task('GET.2', ['GET.1']), task('GET.3', ['GET.2', 'SID.1'])],
    },
    { code: 'SID', name: 'Side', tasks: [task('SID.1'), task('SID.2', ['GET.2'])] },
  ],
};

const view = readView(PLAN, []);

/** Where a path starts and where it ends, whatever it does between. */
function readEnds(path: string): string[] {
  const numbers = path.split(/[MLQC ]+/).filter((each) => each !== '');
  return [...numbers.slice(0, 2), ...numbers.slice(-2)];
}

describe('renderTaskGraph', () => {
  it('draws a dot per pending task, arrows between them, and an arrow from the done pile', () => {
    const pending = view.tasks.filter((each) => each.state !== 'done' && each.block === 'GET');
    const svg = renderTaskGraph(view, [{ key: 'GET', label: 'Get', tasks: pending, done: 1 }], { prefix: 'p' });

    expect(svg.match(/<g class="node/g)).toHaveLength(2);
    expect(svg).toContain('class="edge is-critical" data-from="GET.2" data-to="GET.3"');
    expect(svg).toContain('data-from="pile:GET" data-to="GET.2"');
    expect(svg).not.toContain('data-to="SID.2"');
  });

  it.each([
    ['Write the request logger now', 'Write the request logger…'],
    ['Write the request logger, now', 'Write the request logger…'],
    ['Antidisestablishmentarianism today', 'Antidisestablishmentariani…'],
    ['Twenty six characters long', 'Twenty six characters long'],
  ])('cuts the title %j under its dot at a word, as %j', (title, label) => {
    const titled = readView({ blocks: [{ code: 'GET', name: 'Get', tasks: [{ ...task('GET.1'), title }] }] }, []);
    const lanes = [{ key: 'GET', label: 'Get', tasks: titled.tasks, done: 0 }];
    const svg = renderTaskGraph(titled, lanes, { prefix: 'p' });

    expect(svg).toContain(`<text class="ntitle" y="33" text-anchor="middle">${label}<`);
  });

  it('links a done pile to its block, but not on that block’s own page', () => {
    const pending = view.tasks.filter((each) => each.state !== 'done' && each.block === 'GET');
    const lanes = [{ key: 'GET', label: 'Get', tasks: pending, done: 1 }];

    expect(renderTaskGraph(view, lanes, { prefix: 'plan' })).toContain('data-href="#/block/GET" role="link"');
    expect(renderTaskGraph(view, lanes, { prefix: 'b-GET', home: 'GET' })).not.toContain('data-href');
  });

  it('escapes the prefix wherever an id carries it', () => {
    const pending = view.tasks.filter((each) => each.state !== 'done');
    const lanes = [{ key: 'GET', label: 'Get', tasks: pending, done: 1 }];
    const svg = renderTaskGraph(view, lanes, { prefix: '"><b>' });

    expect(svg).not.toContain('<b>');
  });

  it('draws each line twice between the same two ends, as one curve and at right angles', () => {
    const pending = view.tasks.filter((each) => each.state !== 'done');
    const lanes = [
      { key: 'GET', label: 'Get', tasks: pending.filter((each) => each.block === 'GET'), done: 0 },
      { key: 'SID', label: 'Side', tasks: pending.filter((each) => each.block === 'SID'), done: 0 },
    ];
    const svg = renderTaskGraph(view, lanes, { prefix: 'p' });
    const readPath = (group: string): string =>
      new RegExp(`<g class="edges ${group}">.*?data-from="SID.1" data-to="GET.3" d="([^"]*)"`, 's').exec(svg)?.[1] ??
      '';

    expect(readPath('is-free')).toMatch(/^M[\d. ]+C[\d. ]+$/);
    expect(readPath('is-square')).toMatch(/^M[\d. ]+(L[\d. ]+Q[\d. ]+)+L[\d. ]+$/);
    expect(readEnds(readPath('is-square'))).toEqual(readEnds(readPath('is-free')));
  });

  it('spread by step, draws the done tasks as dots too, each a column right of what it requires', () => {
    const own = view.tasks.filter((each) => each.block === 'GET');
    const svg = renderTaskGraph(view, [{ key: 'GET', label: 'Get', tasks: own, done: 0 }], {
      prefix: 'p',
      spread: 'step',
    });
    const readX = (id: string): number =>
      Number(new RegExp(`data-task="${id}"[^>]*transform="translate\\((\\d+)`).exec(svg)?.[1]);

    expect(svg.match(/<g class="node/g)).toHaveLength(3);
    expect(svg).toContain('data-task="GET.1" data-state="done"');
    expect(svg).toContain('>STEP 1<');
    expect(svg).not.toContain('class="pile"');
    expect(svg).toContain('data-from="GET.1" data-to="GET.2"');
    expect(readX('GET.2')).toBeGreaterThan(readX('GET.1'));
    expect(readX('GET.3')).toBeGreaterThan(readX('GET.2'));
  });
});

describe('renderBlockGraph', () => {
  it('draws a card per block, and a wait on a later block as a backward arrow', () => {
    const graph = renderBlockGraph(view);

    expect(graph.match(/<a class="bcard/g)).toHaveLength(2);
    expect(graph).toContain('class="edge is-back" data-from="SID" data-to="GET"');
    expect(graph).toContain('class="edge" data-from="GET" data-to="SID"');
  });

  it('says on each card how far the block is, what is left in it and what comes next', () => {
    const blocks = [
      { code: 'GET', name: 'Get', tasks: [task('GET.1', [], 'abc1234')] },
      { code: 'SID', name: 'Side', tasks: [task('SID.1', [], 'abc1234'), task('SID.2'), task('SID.3', ['SID.2'])] },
    ];
    const [done, open] = renderBlockGraph(readView({ blocks }, [])).split('<a class="bcard').slice(1);

    expect(done).toMatch(/^ is-done"/);
    expect(open).toMatch(/^" /);
    expect(open).toContain('<span class="bcount">1/3</span>');
    expect(open).toContain('<span class="t-ready">1 ready</span><span class="t-waiting">1 waiting</span>');
    expect(open).toContain('next <b>SID.2</b>');
  });
});
