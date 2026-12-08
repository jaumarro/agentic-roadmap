/// <reference lib="dom" />

import type { Viewer } from './view.script.view.ts';

// Inlined into the page as source text, like the core: these functions reach the core only through the viewer they are
// handed.

/** Dims every dot in the trees but those of the tasks in `ids`; null, for no search, dims none. */
function markMatches(ids: Set<string> | null): void {
  for (const svg of document.querySelectorAll('svg.tgraph')) {
    svg.classList.toggle('filtering', ids !== null);
    for (const node of svg.querySelectorAll('.node'))
      node.classList.toggle('match', ids?.has(node.getAttribute('data-task') ?? '') === true);
  }
}

/** Focuses the nearest dot in the arrow key's direction, favouring ones in line with `from`. */
function moveFocus(from: SVGGElement, key: string): void {
  const svg = from.closest('svg');
  if (svg === null) return;
  const here = from.getBoundingClientRect();
  const [dx = 0, dy = 0] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] ?? [
    0, 0,
  ];
  let best: SVGGElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const node of svg.querySelectorAll<SVGGElement>('.node')) {
    const box = node.getBoundingClientRect();
    const x = box.left - here.left;
    const y = box.top - here.top;
    const along = x * dx + y * dy;
    if (node === from || along <= 0) continue;
    const score = along + Math.abs(x * dy + y * dx) * 2;
    if (score < bestScore) [best, bestScore] = [node, score];
  }
  best?.focus();
}

/** The search box and its results, and the keys the viewer answers to. */
function runSearch(viewer: Viewer): void {
  const search = viewer.byId('search');
  const results = viewer.byId('results');
  let picked = 0;
  const renderResults = (): void => {
    if (!(search instanceof HTMLInputElement) || results === null) return;
    const query = search.value.trim().toLowerCase();
    if (query === '') {
      markMatches(null);
      results.hidden = true;
      return;
    }
    // One list answers both the results and the dots, so they never disagree on what matches.
    const matches = viewer.readIndex().filter((entry) => `${entry.id} ${entry.title}`.toLowerCase().includes(query));
    markMatches(new Set(matches.map((entry) => entry.id)));
    const found = matches.slice(0, 12);
    picked = Math.min(picked, Math.max(0, found.length - 1));
    results.replaceChildren(
      ...found.map((entry, at) => {
        const button = document.createElement('button');
        button.className = 'result';
        button.classList.toggle('on', at === picked);
        button.dataset['kind'] = entry.kind;
        button.dataset['id'] = entry.id;
        const code = document.createElement('code');
        code.textContent = entry.id;
        const title = document.createElement('span');
        title.textContent = entry.title;
        const kind = document.createElement('span');
        kind.className = 'k';
        kind.textContent = entry.kind === 'block' ? 'block' : entry.state;
        button.append(code, title, kind);
        return button;
      }),
    );
    if (found.length === 0) {
      const none = document.createElement('div');
      none.className = 'none';
      none.textContent = 'Nothing matches.';
      results.append(none);
    }
    results.hidden = false;
    // The list is drawn, not focused, so its size is said aloud for whoever cannot see it change.
    const said = viewer.byId('said');
    const count = matches.length === 1 ? '1 result' : `${matches.length} results`;
    if (said !== null) said.textContent = matches.length === 0 ? 'Nothing matches.' : count;
  };
  const openResult = (button: HTMLElement | null | undefined): void => {
    if (button === null || button === undefined || !(search instanceof HTMLInputElement)) return;
    const id = button.dataset['id'] ?? '';
    if (button.dataset['kind'] === 'block') viewer.writeRoute({ page: `block/${id}`, task: null });
    else viewer.select(id);
    search.value = '';
    renderResults();
    search.blur();
  };

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const result = target?.closest<HTMLElement>('.result');
    if (result !== null && result !== undefined) return openResult(result);
    if (results !== null && target?.closest('.search') === null) results.hidden = true;
  });

  document.addEventListener('roadmap:swap', renderResults);

  document.addEventListener('input', (event) => {
    if (event.target !== search) return;
    picked = 0;
    renderResults();
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const typing = target?.matches('input, textarea') === true;
    if (event.key === 'Escape') {
      if (typing && target instanceof HTMLInputElement) {
        target.value = '';
        target.dispatchEvent(new Event('input', { bubbles: true }));
        return target.blur();
      }
      if (viewer.readRoute().task !== null) return viewer.select(null);
      return;
    }
    if (typing) {
      if (target === search && results !== null && !results.hidden) {
        const buttons = viewer.all<HTMLElement>('.result', results);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const step = event.key === 'ArrowDown' ? 1 : -1;
          picked = (picked + step + buttons.length) % Math.max(1, buttons.length);
          buttons.forEach((button, at) => button.classList.toggle('on', at === picked));
        }
        if (event.key === 'Enter') openResult(buttons[picked]);
      }
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // A sortable header and a done pile take focus but are no button, so Enter clicks them; a pile has no click().
    const control = target?.closest('th[data-sort], [data-href]');
    if (event.key === 'Enter' && control !== null && control !== undefined) {
      event.preventDefault();
      control.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }
    const focused = target?.closest<HTMLElement>('[data-task]');
    if (event.key === 'Enter' && focused !== null && focused !== undefined && focused.tagName !== 'BUTTON') {
      event.preventDefault();
      return viewer.select(focused.getAttribute('data-task'));
    }
    if (event.key.startsWith('Arrow') && target instanceof SVGGElement && target.matches('.node')) {
      event.preventDefault();
      return moveFocus(target, event.key);
    }
    if (event.key === '/') {
      event.preventDefault();
      return search?.focus();
    }
    if (event.key === 'c') {
      const id = focused?.getAttribute('data-task') ?? viewer.readRoute().task;
      if (id !== null && id !== undefined) viewer.copy(id);
      return;
    }
    if (event.key === 't') return viewer.byId('theme')?.click();
    if (event.key === 'b') return viewer.writeRoute({ page: 'board', task: viewer.readRoute().task });
    if (event.key === 'h') return viewer.writeRoute({ page: 'health', task: viewer.readRoute().task });
    if (event.key === 'p') return viewer.writeRoute({ page: 'plan', task: viewer.readRoute().task });
  });
}

/** Each function of this file, in the order it declares them. */
export const SEARCH_FUNCTIONS = [markMatches, moveFocus, runSearch];
