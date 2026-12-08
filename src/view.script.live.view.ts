/// <reference lib="dom" />

import type { Viewer } from './view.script.view.ts';

// Inlined into the page as source text, like the core: these functions reach the core only through the viewer they are
// handed.

/** Plays the state-change pulse on `element` once. */
function pulse(element: Element): void {
  element.classList.add('changed');
  window.setTimeout(() => element.classList.remove('changed'), 1000);
}

function markLive(online: boolean): void {
  const label = document.querySelector('.live');
  label?.classList.toggle('off', !online);
  if (label !== null) label.textContent = online ? 'live' : 'offline';
}

/** Live updates: the server says when the plan or the branches change, and the page swaps in the new render. */
function runLive(viewer: Viewer): void {
  const readStates = (): Map<string, string> =>
    new Map(
      viewer
        .readIndex()
        .filter((entry) => entry.kind === 'task')
        .map((entry) => [entry.id, entry.state]),
    );
  const refresh = async (): Promise<void> => {
    // A page opened on a plan check refuses has none of the parts to swap: once the plan changes it loads whole.
    if (document.documentElement.dataset['broken'] === 'true') return location.reload();
    const response = await fetch(location.pathname, { cache: 'no-store' });
    // A plan that stops reading keeps the last render on the page, so the reason has to be said.
    if (!response.ok) return viewer.toast((await response.text()).trim());
    const fresh = new DOMParser().parseFromString(await response.text(), 'text/html');
    const before = readStates();
    const scrolls = viewer.all<HTMLElement>('.canvas, main').map((each) => [each.scrollLeft, each.scrollTop]);
    // The search box and the filter are never replaced, and so keep what was typed: only what the plan draws is.
    for (const selector of ['.prog', '.alerts', '#main', '#templates', '#index']) {
      const old = document.querySelector(selector);
      const replacement = fresh.querySelector(selector);
      if (old !== null && replacement !== null) old.replaceWith(document.adoptNode(replacement));
    }
    const side = document.querySelector('.side');
    const freshSide = fresh.querySelector('.side');
    if (side !== null && freshSide !== null) {
      const filter = viewer.byId('filter');
      if (filter !== null) freshSide.querySelector('#filter')?.replaceWith(filter);
      const unfolded = side.querySelector('details.fold')?.hasAttribute('open') === true;
      freshSide.querySelector('details.fold')?.toggleAttribute('open', unfolded);
      side.replaceWith(document.adoptNode(freshSide));
      filter?.dispatchEvent(new Event('input', { bubbles: true }));
    }
    viewer.all<HTMLElement>('.canvas, main').forEach((each, at) => {
      const [left = 0, top = 0] = scrolls[at] ?? [];
      each.scrollLeft = left;
      each.scrollTop = top;
    });
    document.dispatchEvent(new Event('roadmap:swap'));
    const after = readStates();
    const changed = [...after].filter(([id, state]) => before.has(id) && before.get(id) !== state);
    for (const [id, state] of changed) {
      for (const node of viewer.all(`.node[data-task="${CSS.escape(id)}"]`)) pulse(node);
      if (state === 'done')
        for (const pile of viewer.all(`.pile[data-pile="${CSS.escape(id.split('.')[0] ?? '')}"]`)) pulse(pile);
    }
    const [first] = changed;
    if (first === undefined) return;
    const one = `${first[0]} is ${first[1]} now`;
    viewer.toast(changed.length === 1 ? one : `${changed.length} tasks changed`);
  };
  if (document.documentElement.dataset['live'] !== 'true') return;
  // A server that goes between its event and the fetch fails the fetch, which is the same news as its stream closing.
  const follow = (): void => void refresh().catch(() => markLive(false));
  const events = new EventSource('/events');
  events.addEventListener('change', follow);
  // A restarted server cannot know what changed while it was down, so the page catches up itself on reconnecting.
  let lost = false;
  events.addEventListener('open', () => {
    markLive(true);
    if (lost) follow();
    lost = false;
  });
  events.addEventListener('error', () => {
    markLive(false);
    lost = true;
  });
}

/** Each function of this file, in the order it declares them. */
export const LIVE_FUNCTIONS = [pulse, markLive, runLive];
