import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { CORE_FUNCTIONS, VIEW_SCRIPT } from './view.script.view.ts';

const PAGE = `<a data-nav="plan"></a><a data-nav="board"></a><input id="filter"><button id="theme"></button>
<p data-filter-text="log logging">LOG</p><p data-filter-text="api">API</p>
<section class="page" data-route="plan">
  <button class="tab" data-scope="plan" data-tab="tree"></button><button class="tab" data-scope="plan" data-tab="tasks"></button>
  <span class="tools"><span class="seg"><button data-lines="free"></button><button data-lines="square"></button></span>
  <span class="seg"><button data-g="tasks"></button><button data-g="blocks"></button></span></span>
  <div class="tabpane" data-pane="tree">
    <div class="gview" data-g="tasks"><i class="node" data-task="LOG.1"></i><i class="pile" data-href="#/board"></i></div>
    <div class="gview" data-g="blocks"></div>
  </div>
  <div class="tabpane tablewrap" data-pane="tasks">
    <button data-filter="all" class="on"></button><button data-filter="ready"></button><button data-filter-critical></button>
    <table><thead><tr><th data-sort="id"></th><th data-sort="wave"></th></tr></thead><tbody>
      <tr id="r10" data-state="ready" data-critical="false" data-k-id="LOG.10" data-k-wave="10"></tr>
      <tr id="r2" data-state="done" data-critical="true" data-k-id="LOG.2" data-k-wave="9"></tr>
    </tbody></table>
  </div>
</section>
<section class="page" data-route="board"><button class="dep" data-open="LOG.1"></button></section>
<button data-skip></button><main id="main" tabindex="-1"></main>
<aside id="panel" tabindex="-1" hidden></aside><div id="divider" hidden></div><div id="toast" hidden></div>
<template id="panel:LOG.1"><h2>Log one</h2><button data-close></button><button data-copy="LOG.1"></button></template>`;

type Setup = { hash?: string; stored?: Record<string, string>; motion?: boolean };

/** The page in a browser of its own, with the script run in it as the page runs it. */
function open(hash = '', { stored = {}, motion = false }: Setup = {}): Window {
  const window = new Window({ url: `http://localhost/${hash}` });
  window.document.body.innerHTML = PAGE;
  for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(`roadmap.${key}`, value);
  if (motion) window.document.documentElement.style.setProperty('--t-panel', '220ms');
  window.eval(VIEW_SCRIPT);
  return window;
}

/** Changes the address and tells the page at once, where happy-dom would tell it a tick later. */
function go(window: Window, hash: string): void {
  window.location.hash = hash;
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
}

function isHidden(window: Window, selector: string): boolean {
  return window.document.querySelector(selector)?.hasAttribute('hidden') ?? true;
}

function click(window: Window, selector: string): void {
  window.document.querySelector(selector)?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}

function readIds(window: Window, selector: string): string[] {
  return [...window.document.querySelectorAll(selector)].map((each) => each.id);
}

describe('VIEW_SCRIPT', () => {
  it('inlines every function the file declares, as the page has nothing else to call', () => {
    const source = readFileSync(new URL('view.script.view.ts', import.meta.url), 'utf8');
    const declared = [...source.matchAll(/^function (\w+)/gm)].map((match) => match[1]);

    expect(CORE_FUNCTIONS.map((each) => each.name)).toEqual(declared);
  });

  it('is a script a browser parses, with no type left in it', () => {
    expect(() => new Script(VIEW_SCRIPT)).not.toThrow();
    expect(VIEW_SCRIPT).not.toContain('</script');
    expect(VIEW_SCRIPT).toContain('\nconst viewer = runViewer();');
  });

  it('shows the page the address names, and the plan when it names none', () => {
    const window = open('#/board');
    expect(readIds(window, '.page.on')).toEqual(readIds(window, '[data-route="board"]'));
    expect(window.document.querySelector('[data-nav="board"]')?.classList.contains('on')).toBe(true);

    expect(open().document.querySelector('.page.on')?.getAttribute('data-route')).toBe('plan');
    expect(open('#/block/GONE').document.querySelector('.page.on')?.getAttribute('data-route')).toBe('plan');
  });

  it('moves the focus into a task the reader opens, and back where it was on closing', async () => {
    const window = open();
    const { document } = window;
    const opener = document.querySelector('[data-open="LOG.1"]');
    if (opener instanceof window.HTMLElement) opener.focus();

    go(window, '#/board/task/LOG.1');
    expect(document.activeElement?.id).toBe('panel');

    go(window, '#/board');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(document.activeElement).toBe(opener);
  });

  it('leaves the focus where it is when the same task is drawn again, as a live update does', () => {
    const window = open('#/plan/task/LOG.1');
    const filter = window.document.querySelector('#filter');
    if (filter instanceof window.HTMLElement) filter.focus();

    window.dispatchEvent(new window.HashChangeEvent('hashchange'));

    expect(window.document.activeElement).toBe(filter);
  });

  it('takes the focus past the sidebar to the plan on the skip button', () => {
    const window = open();

    click(window, '[data-skip]');

    expect(window.document.activeElement?.id).toBe('main');
  });

  it('opens the task the address names in the panel, and marks it selected', () => {
    const { document } = open('#/plan/task/LOG.1');

    expect(document.querySelector('#panel')?.hasAttribute('hidden')).toBe(false);
    expect(document.querySelector('#panel h2')?.textContent).toBe('Log one');
    expect(document.querySelector('#divider')?.hasAttribute('hidden')).toBe(false);
    expect(document.querySelector('.node')?.classList.contains('sel')).toBe(true);
  });

  it('leaves the panel shut for a task the plan does not hold', () => {
    expect(open('#/plan/task/NOPE.9').document.querySelector('#panel')?.hasAttribute('hidden')).toBe(true);
  });

  it('puts a clicked task in the address, and takes it out on a second click or on close', () => {
    const window = open();

    click(window, '.node');
    expect(window.location.hash).toBe('#/plan/task/LOG.1');
    click(window, '.node');
    expect(window.location.hash).toBe('#/plan');

    const reopened = open('#/plan/task/LOG.1');
    click(reopened, '[data-close]');
    expect(reopened.location.hash).toBe('#/plan');
  });

  it('remembers the tab chosen for a page', () => {
    const window = open();
    expect(window.document.querySelector('.tabpane.on')?.getAttribute('data-pane')).toBe('tree');

    click(window, '[data-tab="tasks"]');

    expect(window.document.querySelector('.tabpane.on')?.getAttribute('data-pane')).toBe('tasks');
    expect(window.document.querySelector('[data-tab="tasks"]')?.getAttribute('aria-selected')).toBe('true');
    expect(window.localStorage.getItem('roadmap.tab.plan')).toBe('tasks');
  });

  it('flips the theme and remembers it', () => {
    const window = open();
    expect(window.document.documentElement.dataset['theme']).toBe('light');

    click(window, '#theme');

    expect(window.document.documentElement.dataset['theme']).toBe('dark');
    expect(window.localStorage.getItem('roadmap.theme')).toBe('dark');
  });

  it('filters the table to one state', () => {
    const window = open();

    click(window, '[data-filter="ready"]');

    expect(readIds(window, 'tbody tr:not([hidden])')).toEqual(['r10']);
    expect(readIds(window, '[data-filter].on')).toEqual(readIds(window, '[data-filter="ready"]'));
  });

  it('sorts ids as numbers within their text, and a second click reverses', () => {
    const window = open();

    click(window, '[data-sort="id"]');
    expect(readIds(window, 'tbody tr')).toEqual(['r2', 'r10']);
    click(window, '[data-sort="id"]');
    expect(readIds(window, 'tbody tr')).toEqual(['r10', 'r2']);
  });

  it('sorts a column of numbers by their value, not their text', () => {
    const window = open();

    click(window, '[data-sort="wave"]');

    expect(readIds(window, 'tbody tr')).toEqual(['r2', 'r10']);
    expect(readIds(window, 'th.asc')).toEqual(readIds(window, '[data-sort="wave"]'));
  });

  it('narrows the table to the critical path, on top of the state chosen', () => {
    const window = open();

    click(window, '[data-filter-critical]');
    expect(readIds(window, 'tbody tr:not([hidden])')).toEqual(['r2']);
    click(window, '[data-filter="ready"]');
    expect(readIds(window, 'tbody tr:not([hidden])')).toEqual([]);
    click(window, '[data-filter-critical]');
    expect(readIds(window, 'tbody tr:not([hidden])')).toEqual(['r10']);
  });

  it('draws the lines curved until the reader picks square, and remembers that', () => {
    const window = open();
    const root = window.document.documentElement;
    expect(root.dataset['lines']).toBe('free');
    expect(window.document.querySelector('button[data-lines="free"]')?.classList.contains('on')).toBe(true);

    click(window, '[data-lines="square"]');

    expect(root.dataset['lines']).toBe('square');
    expect(window.document.querySelector('button[data-lines="square"]')?.classList.contains('on')).toBe(true);
    expect(window.document.querySelector('button[data-lines="free"]')?.classList.contains('on')).toBe(false);
    expect(window.localStorage.getItem('roadmap.lines')).toBe('square');
    expect(window.document.querySelector('.gview.on')?.getAttribute('data-g')).toBe('tasks');
  });

  it('tells a screen reader which choices are on and how the table is sorted', () => {
    const window = open();
    const readPressed = (selector: string): (string | null)[] =>
      [...window.document.querySelectorAll(selector)].map((each) => each.getAttribute('aria-pressed'));
    expect(readPressed('.seg [data-g]')).toEqual(['true', 'false']);
    expect(readPressed('button[data-lines]')).toEqual(['true', 'false']);

    click(window, '[data-filter="ready"]');
    click(window, '[data-filter-critical]');
    click(window, '[data-sort="id"]');
    click(window, '[data-sort="id"]');

    expect(readPressed('[data-filter]')).toEqual(['false', 'true']);
    expect(readPressed('[data-filter-critical]')).toEqual(['true']);
    expect(window.document.querySelector('[data-sort="id"]')?.getAttribute('aria-sort')).toBe('descending');
    expect(window.document.querySelector('[data-sort="wave"]')?.hasAttribute('aria-sort')).toBe(false);
  });

  it('remembers the graph chosen, tasks or blocks', () => {
    const window = open();
    expect(window.document.querySelector('.gview.on')?.getAttribute('data-g')).toBe('tasks');

    click(window, '.seg [data-g="blocks"]');

    expect(window.document.querySelector('.gview.on')?.getAttribute('data-g')).toBe('blocks');
    expect(window.localStorage.getItem('roadmap.graph')).toBe('blocks');
  });

  it('shows the tasks left on a page that has no graph of the kind chosen elsewhere', () => {
    const window = open('', { stored: { graph: 'all' } });

    expect(window.document.querySelector('.gview.on')?.getAttribute('data-g')).toBe('tasks');
    expect(window.localStorage.getItem('roadmap.graph')).toBe('all');
  });

  it('hides the graph’s tools on the tasks tab', () => {
    const window = open('', { stored: { 'tab.plan': 'tasks' } });

    expect(isHidden(window, '.tools')).toBe(true);
  });

  it('follows a link to a task from anywhere, and a pile to its block', () => {
    const window = open();

    click(window, '[data-open="LOG.1"]');
    expect(window.location.hash).toBe('#/plan/task/LOG.1');
    click(window, '.pile');
    expect(window.location.hash).toBe('#/board');
  });

  it('copies what a copy button holds, and says so', async () => {
    const window = open('#/plan/task/LOG.1');
    const copied: string[] = [];
    const writeText = (text: string): Promise<void> => Promise.resolve(void copied.push(text));
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText } });

    click(window, '[data-copy]');
    await Promise.resolve();

    expect(copied).toEqual(['LOG.1']);
    expect(window.document.querySelector('#toast')?.textContent).toBe('Copied LOG.1');
    expect(isHidden(window, '#toast')).toBe(false);
  });

  it('says the browser refused when the page has no clipboard to copy to', () => {
    const window = open('#/plan/task/LOG.1');
    Object.defineProperty(window.navigator, 'clipboard', { value: undefined });

    click(window, '[data-copy]');

    expect(window.document.querySelector('#toast')?.textContent).toBe('The browser refused the clipboard');
  });

  it('shuts the panel and its divider when the address names no task, and clears the selection', async () => {
    const window = open('#/plan/task/LOG.1');

    go(window, '#/plan');
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(isHidden(window, '#panel')).toBe(true);
    expect(isHidden(window, '#divider')).toBe(true);
    expect(readIds(window, '.sel')).toEqual([]);
  });

  it('keeps the panel open for a task reopened while it slides out', async () => {
    const window = open('#/plan/task/LOG.1', { motion: true });

    go(window, '#/plan');
    go(window, '#/plan/task/LOG.1');
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(isHidden(window, '#panel')).toBe(false);
  });

  it('opens the panel at the width last dragged, and keeps a new width through the next task', () => {
    const window = open('#/plan/task/LOG.1', { stored: { panel: '500' } });
    const panel = window.document.querySelector('#panel');
    const readWidth = (): string => panel?.getAttribute('style') ?? '';
    Object.defineProperty(panel, 'getBoundingClientRect', {
      value: () => ({ width: Number.parseFloat(readWidth().slice(7)) }),
    });
    const drag = (type: string, clientX: number, selector: string): void => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX });
      window.document.querySelector(selector)?.dispatchEvent(event);
    };
    expect(readWidth()).toBe('width: 500px;');

    drag('mousedown', 900, '#divider');
    drag('mousemove', 760, 'body');
    drag('mouseup', 760, 'body');
    go(window, '#/plan/task/LOG.1');

    expect(readWidth()).toContain('width: 640px;');
    expect(window.localStorage.getItem('roadmap.panel')).toBe('640');
    expect(window.document.querySelector('#divider')?.classList.contains('dragging')).toBe(false);
  });

  it('hides what the filter box does not match', () => {
    const window = open();
    const filter = window.document.querySelector('#filter');

    filter?.setAttribute('value', 'LOGG');
    filter?.dispatchEvent(new window.Event('input', { bubbles: true }));

    expect(readIds(window, 'p[hidden]')).toEqual(readIds(window, '[data-filter-text="api"]'));
  });
});
