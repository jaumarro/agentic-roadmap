import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { POINTER_FUNCTIONS } from './view.script.pointer.view.ts';
import { VIEW_SCRIPT } from './view.script.view.ts';

const PAGE = `<section class="page" data-route="plan"><div class="canvas"><svg class="tgraph" data-width="200" data-height="100">
  <path class="edge" data-from="A.1" data-to="A.2"></path><path class="edge" data-from="A.2" data-to="A.3"></path>
  <path class="edge" data-from="B.1" data-to="B.2"></path><path class="edge" data-from="pile:Z" data-to="A.1"></path>
  <g class="pile" data-pile="Z"></g>
  <g class="node" tabindex="0" data-task="A.1"></g><g class="node" tabindex="0" data-task="A.2"></g>
  <g class="node" tabindex="0" data-task="A.3"></g><g class="node" tabindex="0" data-task="B.1"></g>
  <g class="node" tabindex="0" data-task="B.2"></g>
</svg></div><b data-tip-text="Plain <i>text</i>"></b></section>
<aside id="panel" hidden></aside><div id="tip" class="tip" hidden></div>
<template id="tip:A.2"><strong>Second</strong></template><template id="panel:A.2"><h2>Second</h2></template>`;

function open(hash = ''): Window {
  const window = new Window({ url: `http://localhost/${hash}` });
  window.document.body.innerHTML = PAGE;
  window.eval(VIEW_SCRIPT);
  return window;
}

function fire(window: Window, selector: string, event: InstanceType<Window['Event']>): void {
  window.document.querySelector(selector)?.dispatchEvent(event);
}

function readLit(window: Window, selector: string): (string | null)[] {
  return [...window.document.querySelectorAll(`${selector}.lit`)].map(
    (each) => each.getAttribute('data-task') ?? each.getAttribute('data-pile') ?? each.getAttribute('data-to'),
  );
}

describe('the viewer script’s pointer', () => {
  it('lists every function the file declares, as the page has nothing else to call', () => {
    const source = readFileSync(new URL('view.script.pointer.view.ts', import.meta.url), 'utf8');
    const declared = [...source.matchAll(/^function (\w+)/gm)].map((match) => match[1]);

    expect(POINTER_FUNCTIONS.map((each) => each.name)).toEqual(declared);
  });

  it('lights everything a hovered task waits on and everything waiting on it, and nothing else', () => {
    const window = open();

    fire(window, '[data-task="A.2"]', new window.MouseEvent('mouseover', { bubbles: true }));

    expect(readLit(window, '.node')).toEqual(['A.1', 'A.2', 'A.3']);
    expect(readLit(window, '.pile')).toEqual(['Z']);
    expect(readLit(window, '.edge')).toEqual(['A.2', 'A.3', 'A.1']);
    expect(window.document.querySelector('svg')?.classList.contains('lighting')).toBe(true);

    fire(window, '[data-task="A.2"]', new window.MouseEvent('mouseout', { bubbles: true }));
    expect(readLit(window, '*')).toEqual([]);
    expect(window.document.querySelector('svg')?.classList.contains('lighting')).toBe(false);
  });

  it('shows a focused task’s tooltip at once, from its template', () => {
    const window = open();

    fire(window, '[data-task="A.2"]', new window.FocusEvent('focusin', { bubbles: true }));

    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(false);
    expect(window.document.querySelector('#tip strong')?.textContent).toBe('Second');

    fire(window, '[data-task="A.2"]', new window.FocusEvent('focusout', { bubbles: true }));
    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(true);
  });

  it('writes a plain tooltip as text, never as markup', () => {
    const window = open();

    fire(window, '[data-tip-text]', new window.FocusEvent('focusin', { bubbles: true }));

    expect(window.document.querySelector('#tip')?.textContent).toBe('Plain <i>text</i>');
    expect(window.document.querySelector('#tip i')).toBeNull();
  });

  it('shuts only the tooltip on Escape, leaving the task open', () => {
    const window = open('#/plan/task/A.2');
    fire(window, '[data-task="A.2"]', new window.FocusEvent('focusin', { bubbles: true }));

    fire(window, 'body', new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(true);
    expect(window.location.hash).toBe('#/plan/task/A.2');
  });

  it('opens a hovered task’s tooltip after a pause, the next one at once, and shuts it on leaving', async () => {
    const window = open();
    const isShown = (): boolean => window.document.querySelector('#tip')?.hasAttribute('hidden') === false;

    fire(window, '[data-task="A.2"]', new window.MouseEvent('mouseover', { bubbles: true }));
    expect(isShown()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 330));
    expect(isShown()).toBe(true);

    fire(window, '[data-task="A.2"]', new window.MouseEvent('mouseout', { bubbles: true }));
    expect(isShown()).toBe(false);
    fire(window, '[data-tip-text]', new window.MouseEvent('mouseover', { bubbles: true }));
    expect(isShown()).toBe(true);
  });

  it.each(['hashchange', 'click', 'scroll'])('shuts an open tooltip on a %s', (type) => {
    const window = open();
    fire(window, '[data-task="A.2"]', new window.FocusEvent('focusin', { bubbles: true }));

    if (type === 'hashchange') window.dispatchEvent(new window.HashChangeEvent(type));
    else fire(window, 'body', new window.Event(type, { bubbles: true }));

    expect(window.document.querySelector('#tip')?.hasAttribute('hidden')).toBe(true);
  });

  it('lights a focused task’s chain, and clears it when the address changes', () => {
    const window = open();

    fire(window, '[data-task="A.2"]', new window.FocusEvent('focusin', { bubbles: true }));
    expect(readLit(window, '.node')).toEqual(['A.1', 'A.2', 'A.3']);

    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(readLit(window, '*')).toEqual([]);
  });

  it('keeps the open task’s chain lit, from the address it opens with', () => {
    const window = open('#/plan/task/A.2');

    expect(readLit(window, '.node')).toEqual(['A.1', 'A.2', 'A.3']);
    expect(window.document.querySelector('svg')?.classList.contains('lighting')).toBe(true);
  });

  it('lights the task opened, and clears the chain when it is shut', () => {
    const window = open();

    window.location.hash = '#/plan/task/B.1';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(readLit(window, '.node')).toEqual(['B.1', 'B.2']);

    window.location.hash = '#/plan';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(readLit(window, '*')).toEqual([]);
  });

  it('lights a hovered task over the open one, and gives the open one back on leaving', () => {
    const window = open('#/plan/task/A.2');

    fire(window, '[data-task="B.1"]', new window.MouseEvent('mouseover', { bubbles: true }));
    expect(readLit(window, '.node')).toEqual(['B.1', 'B.2']);

    fire(window, '[data-task="B.1"]', new window.MouseEvent('mouseout', { bubbles: true }));
    expect(readLit(window, '.node')).toEqual(['A.1', 'A.2', 'A.3']);
  });

  it('marks the graph as zoomable while Ctrl or Cmd is held', () => {
    const window = open();
    const canvas = window.document.querySelector('.canvas');

    fire(window, 'body', new window.KeyboardEvent('keydown', { key: 'Control', ctrlKey: true, bubbles: true }));
    expect(canvas?.classList.contains('zooming')).toBe(true);
    fire(window, 'body', new window.KeyboardEvent('keyup', { key: 'Control', bubbles: true }));
    expect(canvas?.classList.contains('zooming')).toBe(false);
  });

  it('zooms a graph on a wheel with the modifier held, within its limits', () => {
    const window = open();
    const svg = window.document.querySelector('svg');

    // happy-dom's wheel event takes no modifier, so the held key is set on the event itself.
    const turnWheel = (held: boolean): void => {
      const event = new window.WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'ctrlKey', { value: held });
      fire(window, 'svg', event);
    };

    turnWheel(false);
    expect(svg?.getAttribute('width')).toBeNull();

    turnWheel(true);
    expect(Number(svg?.getAttribute('width'))).toBeCloseTo(220);
    expect(Number(svg?.getAttribute('height'))).toBeCloseTo(110);

    for (let turn = 0; turn < 20; turn++) turnWheel(true);
    expect(Number(svg?.getAttribute('width'))).toBeCloseTo(500);
  });

  it('grabs a graph by its background to pan it, but not by a task, a pile or another button', () => {
    const window = open();
    const canvas = window.document.querySelector('.canvas');

    fire(window, '[data-task="A.1"]', new window.MouseEvent('mousedown', { bubbles: true }));
    fire(window, '.pile', new window.MouseEvent('mousedown', { bubbles: true }));
    fire(window, 'svg', new window.MouseEvent('mousedown', { bubbles: true, button: 2 }));
    expect(canvas?.classList.contains('panning')).toBe(false);

    fire(window, 'svg', new window.MouseEvent('mousedown', { bubbles: true }));
    expect(canvas?.classList.contains('panning')).toBe(true);
    fire(window, 'body', new window.MouseEvent('mouseup', { bubbles: true }));
    expect(canvas?.classList.contains('panning')).toBe(false);
  });
});
