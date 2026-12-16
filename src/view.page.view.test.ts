import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { renderIcon } from './view.icons.view.ts';
import { renderPage, renderProblemPage } from './view.page.view.ts';
import { readView } from './view.service.ts';

const HOSTILE = '</script><img src=x onerror=alert(1)>';

function task(id: string, title: string, requires: string[] = []): Task {
  return { id, title, requires, doneWhen: HOSTILE, lines: 10 };
}

const PLAN: Roadmap = {
  blocks: [
    { code: 'GET', name: HOSTILE, intro: HOSTILE, tasks: [task('GET.1', HOSTILE), task('GET.2', 'Two', ['GET.1'])] },
    { code: 'SID', name: 'Side', tasks: [task('SID.1', 'Side one', ['GET.2'])] },
  ],
};

const page = renderPage(readView(PLAN, []), { name: HOSTILE, nonce: 'n0nce', live: true });

/** The codes of the lanes a graph draws, top first. */
function lanesOf(svg: string | undefined): (string | undefined)[] {
  return [...(svg ?? '').matchAll(/class="laneh"[^>]*>(\w+)</g)].map((lane) => lane[1]);
}

describe('renderPage', () => {
  it('escapes every string the plan and the branches bring, wherever it lands', () => {
    const plan: Roadmap = {
      blocks: [{ ...PLAN.blocks[0], code: 'GET', name: HOSTILE, tasks: [{ ...task('GET.1', HOSTILE), ref: HOSTILE }] }],
      chapters: [{ name: HOSTILE, blocks: ['GET'] }],
      focus: [HOSTILE],
    };
    const hostile = renderPage(readView(plan, [`get-1/${HOSTILE}`]), { name: HOSTILE, nonce: 'n', live: true });

    expect(page).not.toContain('<img src=x');
    expect(hostile).not.toContain('<img src=x');
    expect(hostile).toContain('1 · &lt;/script&gt;');
    expect(hostile).toContain('focus · &lt;/script&gt;');
  });

  it('keeps the search index whole JSON that no title can close', () => {
    const index = /<script type="application\/json" id="index">(.*?)<\/script>/.exec(page)?.[1] ?? '';

    expect(index).not.toContain('<');
    expect(JSON.parse(index)).toContainEqual({ kind: 'task', id: 'GET.1', title: HOSTILE, state: 'next' });
  });

  it('carries the nonce on its one script', () => {
    expect(page).toContain('<script nonce="n0nce">');
    expect(page.match(/<script nonce=/g)).toHaveLength(1);
  });

  it('has a page per block, and a panel and a tooltip per task', () => {
    expect(page).toContain('data-route="block/GET"');
    expect(page).toContain('data-route="block/SID"');
    expect(page.match(/<template id="panel:/g)).toHaveLength(3);
    expect(page.match(/<template id="tip:/g)).toHaveLength(3);
  });

  it('gives the keyboard a way past the sidebar, a panel and a plan that take focus, and a place to say things', () => {
    expect(page).toContain('<body><button class="skip" data-skip>Skip to the plan</button>');
    expect(page).toContain('<main id="main" tabindex="-1">');
    expect(page).toContain('<aside id="panel" class="panel" hidden aria-label="Task" tabindex="-1">');
    expect(page).toContain('<div id="said" class="sr" role="status"></div>');
  });

  it('names what a placeholder or a picture alone would not: its two inputs, its tab panels and its graphs', () => {
    expect(page).toContain('<input id="search" type="search" aria-label="Find a task or block"');
    expect(page).toContain('<input class="fil" id="filter" aria-label="Filter blocks"');
    expect(page.match(/role="tabpanel" aria-label="(Tree|Tasks)"/g)).toHaveLength(6);
    expect(page).toContain('<svg class="tgraph" role="group" aria-label="Tasks by wave, with what each requires"');
    expect(page).toContain('<svg class="tgraph" role="group" aria-label="Tasks by step, with what each requires"');
  });

  it('marks the board, the search and the theme switch with icons, not with characters of the font', () => {
    const board = /<a class="blk" href="#\/board".*?<\/a>/s.exec(page)?.[0] ?? '';

    expect(board).toContain(`<code>${renderIcon('board')}</code><span class="bn">Board</span>`);
    expect(page).toContain(`<label class="search">${renderIcon('search', 15)}<input`);
    expect(page).toContain(`data-tip-text="Light or dark (T)">${renderIcon('theme', 16)}</button>`);
    expect(page).not.toMatch(/[⌕▦◐⑂⚠]/);
  });

  it('says it is live only when it follows the plan', () => {
    const still = renderPage(readView(PLAN, []), { name: 'x', nonce: '', live: false });

    expect(page).toContain('data-live="true"');
    expect(page).toContain('<span class="live"');
    expect(still).toContain('data-live="false"');
    expect(still).not.toContain('<span class="live"');
  });

  describe('on a plan with chapters, a track and a finished block', () => {
    const done = (id: string): Task => ({ ...task(id, id), doneWhen: 'x', commit: 'abc1234' });
    const plan: Roadmap = {
      blocks: [
        { code: 'OLD', name: 'Old', tasks: [done('OLD.1')] },
        { code: 'GET', name: 'Get', tasks: [done('GET.1'), task('GET.2', 'Two', ['OLD.1'])] },
        { code: 'SID', name: 'Side', tasks: [task('SID.1', 'One', ['GET.2'])] },
        { code: 'OPS', name: 'Ops', tasks: [task('OPS.1', 'One')] },
        { code: 'EMP', name: 'Empty', tasks: [] },
      ],
      chapters: [
        { name: 'Launch', blocks: ['OLD', 'GET'] },
        { name: 'Launch', blocks: ['SID', 'EMP'] },
      ],
    };
    const html = renderPage(readView(plan, []), { name: 'x', nonce: 'n', live: false });
    const side = /<nav class="side".*?<\/nav>/s.exec(html)?.[0] ?? '';
    const readPage = (route: string): string =>
      new RegExp(`<section class="page" data-route="${route}">.*?</section>`, 's').exec(html)?.[0] ?? '';
    const readModes = (route: string): string[] =>
      [...readPage(route).matchAll(/<button data-g="(\w+)">/g)].flatMap((match) => match[1] ?? []);
    const readViews = (route: string): string[] =>
      [...readPage(route).matchAll(/<div class="gview" data-g="(\w+)">/g)].flatMap((match) => match[1] ?? []);
    const readWhole = (route: string): string =>
      readPage(route).split('<div class="gview" data-g="all">')[1]?.split('<div class="legend">')[0] ?? '';

    it('lists each chapter’s own open blocks, even when two chapters share a name, then the tracks', () => {
      const groups = side.split('<div class="ch">').slice(1);
      const codes = groups.map((group) => [...group.matchAll(/data-nav="block\/(\w+)"/g)].map((match) => match[1]));

      expect(groups.map((group) => group.slice(0, group.indexOf('<')))).toEqual([
        '1 · Launch',
        '2 · Launch',
        'Parallel tracks',
      ]);
      expect(codes[0]).toEqual(['GET']);
      expect(codes[1]).toEqual(['SID', 'EMP']);
      expect(codes[2]?.[0]).toBe('OPS');
    });

    it('folds the finished blocks away, and says where the plan’s graph shows them', () => {
      expect(side).toContain('<details class="fold"><summary>1 block done</summary>');
      expect(readPage('plan')).toContain('<span class="note">1 block finished, shown under All</span>');
    });

    it('offers the plan’s tasks left, all of them or its blocks, and a block’s tasks left or all', () => {
      expect(readModes('plan')).toEqual(['tasks', 'all', 'blocks']);
      expect(readViews('plan')).toEqual(['tasks', 'all', 'blocks']);
      expect(readModes('block/GET')).toEqual(['tasks', 'all']);
      expect(readViews('block/GET')).toEqual(['tasks', 'all']);
    });

    it('draws every task under All, the done ones and the finished blocks included', () => {
      const whole = readWhole('plan').split('<div class="gview" data-g="blocks">')[0] ?? '';
      const own = readWhole('block/GET');

      expect(whole.match(/<g class="node/g)).toHaveLength(5);
      expect(whole).toContain('data-task="OLD.1" data-state="done"');
      expect(whole).not.toContain('class="pile"');
      expect(own).toContain('data-task="GET.1" data-state="done"');
      expect(own).toContain('Other blocks it requires');
      expect(own).toContain('data-task="OLD.1"');
    });

    it('shows on a block’s page what it waits on, and the tasks of other blocks in a lane of their own', () => {
      const own = readPage('block/SID');

      expect(own).toContain('waits on <a class="wchip" href="#/block/GET">GET</a>');
      expect(own).toContain('Other blocks it waits on');
      expect(own).toContain('<div class="eyebrow">Launch</div>');
      expect(readPage('block/OPS')).toContain('<div class="eyebrow">Parallel track</div>');
    });

    it('does not link a block’s done pile to the page it is on', () => {
      expect(readPage('plan')).toContain('data-pile="GET" data-href="#/block/GET"');
      expect(readPage('block/GET')).toContain('data-pile="GET" data-tip-text="1 done in GET. All shows them."');
    });
  });

  it('shows what health says: a page of its own, a count in the header, and a callout where the notice applies', () => {
    const big: Task = { ...task('GET.1', 'One'), doneWhen: 'x', lines: 400 };
    const blocks = [{ code: 'GET', name: 'Get', tasks: [big, { ...task('GET.2', 'Two'), doneWhen: 'x' }] }];
    const html = renderPage(readView({ blocks }, []), { name: 'x', nonce: 'n', live: false });
    const callout = '<span class="ct">GET.1 is ~400 lines, over the cap of 150';
    const readPart = (start: string, end: string): string => html.split(start)[1]?.split(end)[0] ?? '';

    expect(html).toContain('<a class="blk" href="#/health" data-nav="health">');
    expect(html).toMatch(/<a class="alerts is-problem" href="#\/health" aria-label="\d+ notices?, on the Health page"/);
    expect(readPart('data-route="health">', '</section>')).toContain(callout);
    expect(readPart('data-route="block/GET">', '</section>')).toContain(callout);
    expect(readPart('<template id="panel:GET.1">', '</template>')).toContain(callout);
    expect(readPart('<template id="panel:GET.2">', '</template>')).not.toContain('class="callout');
  });

  it('says nothing is left, rather than that tasks wait, once every task is done', () => {
    const blocks = [{ code: 'GET', name: 'Get', tasks: [{ ...task('GET.1', 'One'), commit: 'abc1234' }] }];
    const done = renderPage(readView({ blocks }, []), { name: 'x', nonce: 'n', live: false });

    expect(done).toContain('Nothing left here.');
    expect(done).not.toContain('Every task left is started or waiting.');
  });

  it('files a block with no tasks among the open ones, not the done', () => {
    const empty = renderPage(readView({ blocks: [...PLAN.blocks, { code: 'EMP', name: 'Empty', tasks: [] }] }, []), {
      name: 'x',
      nonce: 'n',
      live: false,
    });

    expect(empty).not.toContain('<details class="fold">');
    expect(empty).toContain('No tasks yet.');
  });

  it('keeps a lane in the plan graph for a block with no tasks, and none under To do for a finished one', () => {
    const blocks = [
      { code: 'OLD', name: 'Old', tasks: [{ ...task('OLD.1', 'One'), commit: 'abc1234' }] },
      { code: 'GET', name: 'Get', tasks: [task('GET.1', 'One')] },
      { code: 'EMP', name: 'Empty', tasks: [] },
    ];
    const shown = renderPage(readView({ blocks }, []), { name: 'x', nonce: 'n', live: false });
    const graph = (prefix: string) =>
      shown.split('<svg class="tgraph"').find((svg) => svg.includes(`data-graph="${prefix}"`));

    expect(lanesOf(graph('plan'))).toEqual(['GET', 'EMP']);
    expect(lanesOf(graph('plan-all'))).toEqual(['OLD', 'GET', 'EMP']);
    expect(graph('plan')?.match(/no tasks yet/g)).toHaveLength(1);
    expect(graph('plan-all')?.match(/no tasks yet/g)).toHaveLength(1);
  });

  it('draws the bare lanes of a plan that has blocks and no task yet', () => {
    const bare = renderPage(readView({ blocks: [{ code: 'EMP', name: 'Empty', tasks: [] }] }, []), {
      name: 'x',
      nonce: 'n',
      live: false,
    });

    expect(bare).toContain('data-graph="plan"');
    expect(bare).not.toContain('Every task is done.');
  });
});

describe('renderProblemPage', () => {
  const broken = renderProblemPage(['GET.2 requires NOPE.1, which no task has', HOSTILE], {
    name: HOSTILE,
    nonce: 'n0nce',
    live: true,
  });

  it('lists what check says in place of the plan, each as an error, and draws nothing of the plan', () => {
    expect(broken).toContain('<h1>The plan has 2 problems</h1>');
    expect(broken.match(/<div class="callout is-error" role="note">/g)).toHaveLength(2);
    expect(broken).toContain('<span class="ct">GET.2 requires NOPE.1, which no task has</span>');
    expect(broken).not.toContain('class="side"');
    expect(broken).not.toContain('<svg class="tgraph"');
  });

  it('writes a problem as text, as it quotes the plan', () => {
    expect(broken).not.toContain('<img src=x');
    expect(broken.match(/<\/script>/g)).toHaveLength(2);
  });

  it('marks itself as broken, and empties the parts a live update swaps', () => {
    expect(broken).toContain('data-broken="true"');
    expect(broken).toContain('<div id="templates" hidden></div>');
    expect(broken).toContain('<script type="application/json" id="index">[]</script>');
    expect(broken).toMatch(/<a class="alerts is-error" href="#\/plan" aria-label="2 problems">.*2<\/a>/);
    expect(broken).toContain('<script nonce="n0nce">');
  });
});
