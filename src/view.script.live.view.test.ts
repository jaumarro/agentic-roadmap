import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_FUNCTIONS } from './view.script.live.view.ts';
import { VIEW_SCRIPT } from './view.script.view.ts';

function renderPage(state: string, second = 'ready'): string {
  const index = [
    { kind: 'task', id: 'LOG.1', title: 'Write the logger', state },
    { kind: 'task', id: 'LOG.2', title: 'Rotate the logs', state: second },
  ];
  return `<span class="live">live</span><a class="alerts">${state}</a><label class="search"><input id="search"></label><div id="results" hidden></div>
<nav class="side"><input id="filter"><a data-filter-text="log logging">LOG, ${state}</a><details class="fold"><summary>done</summary></details></nav>
<main id="main"><section class="page" data-route="plan"><i class="node ${state}" data-task="LOG.1"></i><i class="pile" data-pile="LOG"></i>
<div class="canvas"><svg class="tgraph" data-graph="plan" data-width="200" data-height="100"></svg></div>
<div class="tablewrap"><button data-filter="all" class="on"></button><button data-filter="ready"></button>
<table><thead><tr><th data-sort="id"></th></tr></thead><tbody>
<tr id="r1" data-state="${state}" data-k-id="LOG.1"></tr><tr id="r2" data-state="ready" data-k-id="LOG.2"></tr></tbody></table></div></section></main>
<aside id="panel" hidden></aside><div id="toast" hidden></div><div id="tip" hidden></div>
<div id="templates" hidden><template id="panel:LOG.1"><h2>Log one, ${state}</h2></template><template id="tip:LOG.1"><b>tip</b></template></div>
<script type="application/json" id="index">${JSON.stringify(index)}</script>`;
}

type Source = { emit: (name: string) => void };
type Answer = { body: string; status?: number } | 'unreachable';
type Opened = { window: Window; sources: Source[]; readFetches: () => number };

/** The page as the server first sent it, with a stand-in for the server's events and for its next answer. */
function open(live: boolean, hash = '', answer: Answer = { body: renderPage('done') }): Opened {
  const window = new Window({ url: `http://localhost/${hash}` });
  const sources: Source[] = [];
  let fetches = 0;
  class Events {
    readonly listeners = new Map<string, () => void>();
    constructor() {
      sources.push({ emit: (name) => this.listeners.get(name)?.() });
    }
    addEventListener(name: string, listener: () => void): void {
      this.listeners.set(name, listener);
    }
  }
  Object.assign(window, {
    EventSource: Events,
    fetch: () => {
      fetches += 1;
      if (answer === 'unreachable') return Promise.reject(new Error('fetch failed'));
      return Promise.resolve(new window.Response(answer.body, { status: answer.status ?? 200 }));
    },
  });
  window.document.documentElement.setAttribute('data-live', String(live));
  window.document.body.innerHTML = renderPage('started');
  window.eval(VIEW_SCRIPT);
  return { window, sources, readFetches: () => fetches };
}

function waitForSwap(window: Window): Promise<void> {
  return vi.waitFor(() => expect(window.document.querySelector('.node.done')).not.toBeNull());
}

describe('the viewer script’s live updates', () => {
  it('lists every function the file declares, as the page has nothing else to call', () => {
    const source = readFileSync(new URL('view.script.live.view.ts', import.meta.url), 'utf8');
    const declared = [...source.matchAll(/^function (\w+)/gm)].map((match) => match[1]);

    expect(LIVE_FUNCTIONS.map((each) => each.name)).toEqual(declared);
  });

  it('listens to no server for a page written to a file', () => {
    expect(open(false).sources).toEqual([]);
  });

  it('swaps in the new render on a change, and says what changed', async () => {
    const { window, sources } = open(true, '#/plan/task/LOG.1');

    sources[0]?.emit('change');
    await waitForSwap(window);

    const node = window.document.querySelector('.node');
    expect(node?.classList.contains('done')).toBe(true);
    expect(node?.classList.contains('changed')).toBe(true);
    expect(window.document.querySelector('.pile')?.classList.contains('changed')).toBe(true);
    expect(window.document.querySelector('#toast')?.textContent).toBe('LOG.1 is done now');
    expect(window.document.querySelector('#panel h2')?.textContent).toBe('Log one, done');
    expect(window.document.querySelector('.page')?.classList.contains('on')).toBe(true);
  });

  it('keeps what was typed in the search, and answers it from the new plan', async () => {
    const { window, sources } = open(true);
    const search = window.document.querySelector('#search');
    if (search instanceof window.HTMLInputElement) search.value = 'logger';
    search?.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(window.document.querySelector('.result .k')?.textContent).toBe('started');

    sources[0]?.emit('change');
    await waitForSwap(window);

    expect(window.document.querySelector('#search')).toBe(search);
    expect(window.document.querySelector('.result .k')?.textContent).toBe('done');
  });

  it('says it is offline when the server goes, and catches up when it is back', async () => {
    const { window, sources } = open(true);

    sources[0]?.emit('error');
    expect(window.document.querySelector('.live')?.textContent).toBe('offline');
    expect(window.document.querySelector('.live')?.classList.contains('off')).toBe(true);

    sources[0]?.emit('open');
    await waitForSwap(window);

    expect(window.document.querySelector('.live')?.textContent).toBe('live');
    expect(window.document.querySelector('.node')?.classList.contains('done')).toBe(true);
  });

  it('fetches nothing when the stream first opens, as the page is as new as the server', () => {
    const { sources, readFetches } = open(true);

    sources[0]?.emit('open');

    expect(readFetches()).toBe(0);
  });

  it('swaps the header’s count of notices too, as a change to the plan can raise or settle one', async () => {
    const { window, sources } = open(true);
    expect(window.document.querySelector('.alerts')?.textContent).toBe('started');

    sources[0]?.emit('change');
    await waitForSwap(window);

    expect(window.document.querySelector('.alerts')?.textContent).toBe('done');
  });

  it('counts the tasks that changed when there are several', async () => {
    const { window, sources } = open(true, '', { body: renderPage('done', 'started') });

    sources[0]?.emit('change');
    await waitForSwap(window);

    expect(window.document.querySelector('#toast')?.textContent).toBe('2 tasks changed');
  });

  it('keeps how the reader left the page: the table’s filter and sort, the graph’s zoom and the open fold', async () => {
    const { window, sources } = open(true);
    const { document } = window;
    const click = (selector: string): void => {
      document.querySelector(selector)?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    };
    const wheel = new window.WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true });
    Object.defineProperty(wheel, 'ctrlKey', { value: true });
    click('[data-filter="ready"]');
    click('[data-sort="id"]');
    click('[data-sort="id"]');
    document.querySelector('svg.tgraph')?.dispatchEvent(wheel);
    document.querySelector('details.fold')?.setAttribute('open', '');

    sources[0]?.emit('change');
    await waitForSwap(window);

    expect(document.querySelector('[data-filter="ready"]')?.classList.contains('on')).toBe(true);
    expect([...document.querySelectorAll('tbody tr')].map((row) => [row.id, row.hasAttribute('hidden')])).toEqual([
      ['r2', false],
      ['r1', true],
    ]);
    expect(document.querySelector('[data-sort="id"]')?.getAttribute('aria-sort')).toBe('descending');
    expect(Number(document.querySelector('svg.tgraph')?.getAttribute('width'))).toBeCloseTo(220);
    expect(document.querySelector('details.fold')?.hasAttribute('open')).toBe(true);
  });

  it('keeps the block filter and what it hides, and shuts an open tooltip', async () => {
    const { window, sources } = open(true);
    const filter = window.document.querySelector('#filter');
    if (filter instanceof window.HTMLInputElement) filter.value = 'zzz';
    filter?.dispatchEvent(new window.Event('input', { bubbles: true }));
    window.document.querySelector('.node')?.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }));
    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(false);

    sources[0]?.emit('change');
    await waitForSwap(window);

    expect(window.document.querySelector('#filter')).toBe(filter);
    expect(window.document.querySelector('[data-filter-text]')?.textContent).toBe('LOG, done');
    expect(window.document.querySelector('[data-filter-text]')?.hasAttribute('hidden')).toBe(true);
    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(true);
  });

  it('keeps the last render and says why when the plan stops reading', async () => {
    const { window, sources } = open(true, '', { body: 'roadmap/LOG.yaml is not YAML.\n', status: 500 });

    sources[0]?.emit('change');
    await vi.waitFor(() => expect(window.document.querySelector('#toast')?.hasAttribute('hidden')).toBe(false));

    expect(window.document.querySelector('#toast')?.textContent).toBe('roadmap/LOG.yaml is not YAML.');
    expect(window.document.querySelector('.node')?.classList.contains('started')).toBe(true);
  });

  it('loads whole, fetching nothing, when the page was opened on a plan check refuses', () => {
    const { window, sources, readFetches } = open(true);
    let reloads = 0;
    Object.defineProperty(window.location, 'reload', { value: () => (reloads += 1) });
    window.document.documentElement.setAttribute('data-broken', 'true');

    sources[0]?.emit('change');

    expect(reloads).toBe(1);
    expect(readFetches()).toBe(0);
  });

  it('says it is offline when the server goes between its event and the fetch', async () => {
    const { window, sources } = open(true, '', 'unreachable');

    sources[0]?.emit('change');

    await vi.waitFor(() => expect(window.document.querySelector('.live')?.textContent).toBe('offline'));
  });
});
