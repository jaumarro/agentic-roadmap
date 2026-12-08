import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { SEARCH_FUNCTIONS } from './view.script.search.view.ts';
import { VIEW_SCRIPT } from './view.script.view.ts';

const INDEX = [
  { kind: 'block', id: 'LOG', title: 'Logging', state: '' },
  { kind: 'task', id: 'LOG.1', title: 'Write the logger', state: 'ready' },
  { kind: 'task', id: 'API.1', title: 'Serve <b>logs</b>', state: 'done' },
];

// The shapes the page gives them: the results sit outside the search box, and a dot's label ends in its state.
function renderPage(index: object[]): string {
  return `<label class="search"><input id="search"></label><div id="results" hidden></div><button id="theme"></button>
<section class="page" data-route="plan"><svg class="tgraph">
  <g class="pile" tabindex="0" data-href="#/block/LOG"></g>
  <g class="node" tabindex="0" data-task="LOG.1" aria-label="LOG.1, Write the logger, ready"></g>
  <g class="node" tabindex="0" data-task="API.1" aria-label="API.1, Serve logs, done"></g>
</svg><table><thead><tr><th data-sort="id" tabindex="0"></th></tr></thead><tbody></tbody></table></section>
<aside id="panel" hidden></aside><div id="toast" hidden></div><div id="said" role="status"></div>
<script type="application/json" id="index">${JSON.stringify(index).replaceAll('<', '\\u003c')}</script>`;
}

function open(hash = '', index: object[] = INDEX): Window {
  const window = new Window({ url: `http://localhost/${hash}` });
  window.document.body.innerHTML = renderPage(index);
  window.eval(VIEW_SCRIPT);
  return window;
}

function type(window: Window, text: string): void {
  const search = window.document.querySelector('#search');
  if (search instanceof window.HTMLInputElement) search.value = text;
  search?.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function press(window: Window, key: string, selector = 'body', held = false): void {
  const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: held });
  window.document.querySelector(selector)?.dispatchEvent(event);
}

/** Records what the page copies, as happy-dom has no clipboard to write to. */
function watchClipboard(window: Window): string[] {
  const copied: string[] = [];
  const writeText = (text: string): Promise<void> => Promise.resolve(void copied.push(text));
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText } });
  return copied;
}

function readResults(window: Window): string[] {
  return [...window.document.querySelectorAll('.result code')].map((each) => each.textContent);
}

describe('the viewer script’s search and keys', () => {
  it('lists every function the file declares, as the page has nothing else to call', () => {
    const source = readFileSync(new URL('view.script.search.view.ts', import.meta.url), 'utf8');
    const declared = [...source.matchAll(/^function (\w+)/gm)].map((match) => match[1]);

    expect(SEARCH_FUNCTIONS.map((each) => each.name)).toEqual(declared);
  });

  it('finds blocks and tasks by id or title, whatever the case', () => {
    const window = open();

    type(window, 'LOG');

    expect(readResults(window)).toEqual(['LOG', 'LOG.1', 'API.1']);
    expect(window.document.querySelector('#results')?.hasAttribute('hidden')).toBe(false);
  });

  it('writes a title as text, never as markup', () => {
    const window = open();

    type(window, 'api');

    expect(window.document.querySelector('.result b')).toBeNull();
    expect(window.document.querySelector('.result span')?.textContent).toBe('Serve <b>logs</b>');
  });

  it('says aloud how many it found, for whoever cannot see the list change', () => {
    const window = open();
    const readSaid = (): string | undefined => window.document.querySelector('#said')?.textContent;

    type(window, 'log');
    expect(readSaid()).toBe('3 results');
    type(window, 'logging');
    expect(readSaid()).toBe('1 result');
    type(window, 'zzz');
    expect(readSaid()).toBe('Nothing matches.');
  });

  it('says so when nothing matches, and shuts the list on an empty box', () => {
    const window = open();

    type(window, 'zzz');
    expect(window.document.querySelector('#results .none')?.textContent).toBe('Nothing matches.');

    type(window, '');
    expect(window.document.querySelector('#results')?.hasAttribute('hidden')).toBe(true);
  });

  it('dims the dots the query does not match', () => {
    const window = open();

    type(window, 'logger');

    expect(window.document.querySelector('svg')?.classList.contains('filtering')).toBe(true);
    expect([...window.document.querySelectorAll('.node.match')].map((each) => each.getAttribute('data-task'))).toEqual([
      'LOG.1',
    ]);
  });

  it('walks the results with the arrows and opens the picked one with Enter', () => {
    const window = open();
    type(window, 'log');

    press(window, 'ArrowDown', '#search');
    expect(window.document.querySelector('.result.on code')?.textContent).toBe('LOG.1');
    press(window, 'Enter', '#search');

    expect(window.location.hash).toBe('#/plan/task/LOG.1');
    expect(window.document.querySelector('#results')?.hasAttribute('hidden')).toBe(true);
  });

  it('opens a block result as its page', () => {
    const window = open();
    type(window, 'logging');

    window.document.querySelector('.result')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

    expect(window.location.hash).toBe('#/block/LOG');
  });

  it('shuts the results on a click outside the search', () => {
    const window = open();
    type(window, 'log');

    window.document.querySelector('#panel')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

    expect(window.document.querySelector('#results')?.hasAttribute('hidden')).toBe(true);
  });

  it('clears the box on Escape, and shuts the open task on the next one', () => {
    const window = open('#/plan/task/LOG.1');
    type(window, 'log');

    press(window, 'Escape', '#search');
    expect(window.document.querySelector('#results')?.hasAttribute('hidden')).toBe(true);
    expect(window.location.hash).toBe('#/plan/task/LOG.1');

    press(window, 'Escape');
    expect(window.location.hash).toBe('#/plan');
  });

  it('answers to its keys, but not while typing', () => {
    const window = open();

    press(window, 'b');
    expect(window.location.hash).toBe('#/board');
    press(window, 'h');
    expect(window.location.hash).toBe('#/health');
    press(window, 'p');
    expect(window.location.hash).toBe('#/plan');
    press(window, 't');
    expect(window.document.documentElement.dataset['theme']).toBe('dark');
    press(window, 'Enter', '[data-task="API.1"]');
    expect(window.location.hash).toBe('#/plan/task/API.1');

    press(window, 'b', '#search');
    expect(window.location.hash).toBe('#/plan/task/API.1');
  });

  it('leaves a key alone while Ctrl, Cmd or Alt is held, as the browser owns those', () => {
    const window = open();

    press(window, 'b', 'body', true);

    expect(window.location.hash).toBe('');
  });

  it('lights exactly the dots of the tasks it lists, so a state word a label holds lights none', () => {
    const window = open();

    type(window, 'ready');

    expect(window.document.querySelector('#results .none')).not.toBeNull();
    expect(window.document.querySelectorAll('.node.match')).toHaveLength(0);
    expect(window.document.querySelector('svg')?.classList.contains('filtering')).toBe(true);
  });

  it('lists twelve results at most, a block marked as one and a task by its state', () => {
    const tasks = Array.from({ length: 14 }, (_, at) => ({
      kind: 'task',
      id: `LOG.${at + 1}`,
      title: 'x',
      state: 'ready',
    }));
    const window = open('', [INDEX[0] ?? {}, ...tasks]);

    type(window, ' LOG ');

    expect(readResults(window)).toHaveLength(12);
    expect([...window.document.querySelectorAll('.result .k')].slice(0, 2).map((each) => each.textContent)).toEqual([
      'block',
      'ready',
    ]);
  });

  it('wraps from the first result to the last, and starts from the first again on a new query', () => {
    const window = open();
    type(window, 'log');

    press(window, 'ArrowUp', '#search');
    expect(window.document.querySelector('.result.on code')?.textContent).toBe('API.1');

    type(window, 'logg');
    expect(window.document.querySelector('.result.on code')?.textContent).toBe('LOG');
  });

  it('focuses the search on a slash', () => {
    const window = open();

    press(window, '/');

    expect(window.document.activeElement?.id).toBe('search');
  });

  it('copies the id of the focused task, or of the open one', () => {
    const window = open('#/plan/task/LOG.1');
    const copied = watchClipboard(window);

    press(window, 'c', '[data-task="API.1"]');
    press(window, 'c');

    expect(copied).toEqual(['API.1', 'LOG.1']);
  });

  it('moves the focus to the nearest dot the arrow points at', () => {
    const window = open();
    const [left, right] = window.document.querySelectorAll('.node');
    Object.defineProperty(left, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0 }) });
    Object.defineProperty(right, 'getBoundingClientRect', { value: () => ({ left: 200, top: 0 }) });

    press(window, 'ArrowRight', '[data-task="LOG.1"]');
    expect(window.document.activeElement?.getAttribute('data-task')).toBe('API.1');

    press(window, 'ArrowUp', '[data-task="API.1"]');
    expect(window.document.activeElement?.getAttribute('data-task')).toBe('API.1');
  });

  it('clicks a focused header or done pile on Enter, as neither is a button', () => {
    const window = open();

    press(window, 'Enter', 'th');
    expect(window.document.querySelector('th')?.classList.contains('asc')).toBe(true);

    press(window, 'Enter', '.pile');
    expect(window.location.hash).toBe('#/block/LOG');
  });
});
