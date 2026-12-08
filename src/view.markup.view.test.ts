import { describe, expect, it } from 'vitest';
import {
  escape,
  isFinished,
  readLook,
  readShare,
  renderChip,
  renderDot,
  renderParagraphs,
} from './view.markup.view.ts';

describe('escape', () => {
  it('leaves nothing a page would read as markup', () => {
    expect(escape(`<img src=x onerror="alert('x')">&`)).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;',
    );
  });
});

describe('renderDot', () => {
  it('draws next over ready, and its marks only where they mean something', () => {
    const ready = renderDot({ state: 'ready', next: false, risky: true, branches: [] }, 24);
    const next = renderDot({ state: 'ready', next: true, risky: false, branches: [] }, 24);
    const doneRisky = renderDot({ state: 'done', next: false, risky: true, branches: ['x'] }, 24);
    const started = renderDot({ state: 'started', next: false, risky: false, branches: ['x'] }, 24);

    expect(ready).toContain('f-risk');
    expect(next).toContain('f-next');
    expect(doneRisky).not.toContain('f-risk');
    expect(doneRisky).not.toContain('translate(16.5');
    expect(started).toContain('translate(16.5');
  });
});

describe('readLook', () => {
  it('reads the task next hands out as next, whatever its state', () => {
    expect(readLook({ state: 'ready', next: true })).toBe('next');
    expect(readLook({ state: 'ready', next: false })).toBe('ready');
  });
});

describe('renderChip', () => {
  it('colours the chip by state', () => {
    expect(renderChip('waiting')).toContain('c-waiting');
  });
});

describe('readShare', () => {
  it('rounds the done share to a whole percentage, and reads no tasks as none done', () => {
    expect(readShare({ done: 1, started: 1, ready: 1, waiting: 0 })).toBe(33);
    expect(readShare({ done: 0, started: 0, ready: 0, waiting: 0 })).toBe(0);
  });
});

describe('isFinished', () => {
  it.each([
    [{ done: 2, started: 0, ready: 0, waiting: 0 }, true],
    [{ done: 2, started: 0, ready: 1, waiting: 0 }, false],
    [{ done: 0, started: 0, ready: 0, waiting: 0 }, false],
  ])('reads %j as finished: %j', (counts, finished) => {
    expect(isFinished(counts)).toBe(finished);
  });
});

describe('renderParagraphs', () => {
  it('keeps paragraphs and escapes them', () => {
    expect(renderParagraphs('one <b>\n\n\n two')).toBe('<p>one &lt;b&gt;</p><p>two</p>');
  });
});
