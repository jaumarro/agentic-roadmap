/// <reference lib="dom" />

import { LIVE_FUNCTIONS } from './view.script.live.view.ts';
import { POINTER_FUNCTIONS } from './view.script.pointer.view.ts';
import { SEARCH_FUNCTIONS } from './view.script.search.view.ts';

// Every function in this file is inlined into the page as its source text, so none may reach a value outside the file:
// the page has only these functions, the browser's globals, and nothing imported.

type Route = { page: string; task: string | null };

/** One line of the page's search index. */
export type Entry = { kind: 'block' | 'task'; id: string; title: string; state: string };

/** What the core hands the script's other files, as they can reach nothing by import once inlined. */
export type Viewer = {
  byId: typeof byId;
  all: typeof all;
  readRoute: typeof readRoute;
  writeRoute: typeof writeRoute;
  select: typeof select;
  readIndex: typeof readIndex;
  readMs: typeof readMs;
  toast: (text: string) => void;
  copy: (text: string) => void;
};

function byId(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function all<T extends Element>(selector: string, within: ParentNode = document): T[] {
  return [...within.querySelectorAll<T>(selector)];
}

/** The page and the open task the address names, as `#/block/LOG/task/LOG.4`. */
function readRoute(): Route {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const at = parts.indexOf('task');
  const page = (at === -1 ? parts : parts.slice(0, at)).join('/') || 'plan';
  return { page, task: at === -1 ? null : (parts[at + 1] ?? null) };
}

function writeRoute(route: Route): void {
  const task = route.task === null ? '' : `/task/${route.task}`;
  const hash = `#/${route.page}${task}`;
  if (location.hash !== hash) location.hash = hash;
}

function select(id: string | null): void {
  writeRoute({ ...readRoute(), task: id });
}

function readIndex(): Entry[] {
  const parsed: unknown = JSON.parse(byId('index')?.textContent ?? '[]');
  return Array.isArray(parsed) ? parsed.filter((each): each is Entry => typeof each === 'object' && each !== null) : [];
}

/** A duration the style holds in a custom property, in milliseconds; 0 when the reader asked for no motion. */
function readMs(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

/** Marks a button that stays chosen as on or off, for the eye and for a screen reader alike. */
function press(button: Element, on: boolean): void {
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', String(on));
}

function filterTable(wrap: Element): void {
  const state = wrap.querySelector<HTMLElement>('[data-filter].on')?.dataset['filter'] ?? 'all';
  const critical = wrap.querySelector('[data-filter-critical].on') !== null;
  for (const row of all<HTMLElement>('tbody tr', wrap)) {
    const shown =
      (state === 'all' || row.dataset['state'] === state) && (!critical || row.dataset['critical'] === 'true');
    row.hidden = !shown;
  }
}

function sortTable(header: HTMLElement, descending: boolean): void {
  const table = header.closest('table');
  const body = table?.querySelector('tbody');
  const key = header.dataset['sort'];
  if (table === null || body === null || body === undefined || key === undefined) return;
  for (const each of all('th', table)) {
    each.classList.remove('asc', 'desc');
    each.removeAttribute('aria-sort');
  }
  header.classList.add(descending ? 'desc' : 'asc');
  header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
  const read = (row: HTMLElement): string => row.dataset[`k${key[0]?.toUpperCase() ?? ''}${key.slice(1)}`] ?? '';
  const numeric = key !== 'id' && key !== 'title';
  const rows = all<HTMLElement>('tr', body).toSorted((a, b) => {
    const order = numeric
      ? Number(read(a)) - Number(read(b))
      : read(a).localeCompare(read(b), undefined, { numeric: true });
    return descending ? -order : order;
  });
  body.append(...rows);
}

/** Starts the viewer's core, and returns what the script's other files need of it. */
function runViewer(): Viewer {
  const root = document.documentElement;
  const store = {
    read: (key: string): string | null => {
      try {
        return localStorage.getItem(`roadmap.${key}`);
      } catch {
        return null;
      }
    },
    write: (key: string, value: string): void => {
      try {
        localStorage.setItem(`roadmap.${key}`, value);
      } catch {
        // A private window refuses storage; the choice then lasts as long as the page.
      }
    },
  };

  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = (): void => {
    const fallback = systemDark.matches ? 'dark' : 'light';
    root.dataset['theme'] = store.read('theme') ?? fallback;
  };
  applyTheme();
  systemDark.addEventListener('change', applyTheme);

  let toastTimer = 0;
  const toast = (text: string): void => {
    const box = byId('toast');
    if (box === null) return;
    box.textContent = text;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (box.hidden = true), 1800);
  };
  const refuse = (): void => toast('The browser refused the clipboard');
  const copy = (text: string): void => {
    // A page not served from this machine or over https has no clipboard at all.
    const written = navigator.clipboard?.writeText(text);
    if (written === undefined) return refuse();
    void written.then(() => toast(`Copied ${text}`), refuse);
  };

  const panel = byId('panel');
  const divider = byId('divider');
  const savedWidth = store.read('panel');
  if (panel !== null && savedWidth !== null) panel.style.width = `${savedWidth}px`;
  let leaving = 0;
  let shown: string | null = null;
  let opener: HTMLElement | SVGElement | null = null;
  const showPanel = (id: string | null): void => {
    if (panel === null) return;
    const template = id === null ? null : byId(`panel:${id}`);
    for (const selected of all('.sel')) selected.classList.remove('sel');
    // A task reopened while the panel slides out must not be hidden by that slide's end.
    clearTimeout(leaving);
    if (!(template instanceof HTMLTemplateElement) || id === null) {
      if (panel.hidden) return;
      if (panel.contains(document.activeElement) && opener?.isConnected === true) opener.focus();
      shown = null;
      panel.classList.add('leaving');
      leaving = window.setTimeout(
        () => {
          panel.hidden = true;
          panel.classList.remove('leaving');
          if (divider !== null) divider.hidden = true;
        },
        readMs('--t-panel') > 0 ? 160 : 0,
      );
      return;
    }
    for (const match of all(`[data-task="${CSS.escape(id)}"]`)) match.classList.add('sel');
    const reopened = !panel.hidden;
    panel.replaceChildren(template.content.cloneNode(true));
    panel.classList.remove('leaving');
    panel.hidden = false;
    if (divider !== null) divider.hidden = false;
    panel.style.animation = reopened ? 'none' : '';
    // Focus follows a task the reader opens, and goes back where it was on closing. A live update draws the same task
    // again, and must not take the focus from wherever the reader has it by then.
    if (shown === id) return;
    const active = document.activeElement;
    const outside = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    if (!panel.contains(active)) opener = outside;
    shown = id;
    panel.focus({ preventScroll: true });
  };

  const applyTabs = (page: HTMLElement): void => {
    const scope = page.dataset['route'] ?? '';
    const tab = store.read(`tab.${scope}`) ?? 'tree';
    for (const button of all<HTMLElement>('.tab', page)) {
      const on = button.dataset['tab'] === tab;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
    }
    for (const pane of all<HTMLElement>('.tabpane', page)) pane.classList.toggle('on', pane.dataset['pane'] === tab);
    for (const tools of all<HTMLElement>('.tools', page)) tools.hidden = tab !== 'tree';
    const views = all<HTMLElement>('.gview[data-g]', page);
    const chosen = store.read('graph') ?? 'tasks';
    // A block's page has no graph of blocks, so the choice made on the plan falls back to the tasks left there.
    const mode = views.some((view) => view.dataset['g'] === chosen) ? chosen : 'tasks';
    for (const view of views) view.classList.toggle('on', view.dataset['g'] === mode);
    for (const button of all<HTMLElement>('.seg [data-g]', page)) press(button, button.dataset['g'] === mode);
    restoreTable(page);
  };

  // How the reader left each page's table, so a live update, which draws the table anew, does not undo it.
  const tables = new Map<string, { state: string; critical: boolean; sort: string | null; descending: boolean }>();
  const rememberTable = (wrap: Element | null): void => {
    const route = wrap?.closest<HTMLElement>('.page')?.dataset['route'];
    if (wrap === null || route === undefined) return;
    const sorted = wrap.querySelector<HTMLElement>('th.asc, th.desc');
    tables.set(route, {
      state: wrap.querySelector<HTMLElement>('[data-filter].on')?.dataset['filter'] ?? 'all',
      critical: wrap.querySelector('[data-filter-critical].on') !== null,
      sort: sorted?.dataset['sort'] ?? null,
      descending: sorted?.classList.contains('desc') === true,
    });
  };
  const restoreTable = (page: HTMLElement): void => {
    const kept = tables.get(page.dataset['route'] ?? '');
    const wrap = page.querySelector('.tablewrap');
    if (kept === undefined || wrap === null) return;
    for (const chip of all<HTMLElement>('[data-filter]', wrap)) press(chip, chip.dataset['filter'] === kept.state);
    for (const chip of all('[data-filter-critical]', wrap)) press(chip, kept.critical);
    filterTable(wrap);
    const header = kept.sort === null ? null : wrap.querySelector<HTMLElement>(`th[data-sort="${kept.sort}"]`);
    if (header !== null) sortTable(header, kept.descending);
  };
  const applyLines = (): void => {
    const lines = store.read('lines') ?? 'free';
    root.dataset['lines'] = lines;
    for (const button of all<HTMLElement>('button[data-lines]')) press(button, button.dataset['lines'] === lines);
  };
  const apply = (): void => {
    const route = readRoute();
    const pages = all<HTMLElement>('.page');
    const page = pages.find((each) => each.dataset['route'] === route.page) ?? pages[0];
    for (const each of pages) each.classList.toggle('on', each === page);
    for (const link of all<HTMLElement>('[data-nav]'))
      link.classList.toggle('on', link.dataset['nav'] === page?.dataset['route']);
    if (page !== undefined) applyTabs(page);
    applyLines();
    showPanel(route.task);
  };

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target === null) return;
    const copyButton = target.closest<HTMLElement>('[data-copy]');
    if (copyButton !== null) return copy(copyButton.dataset['copy'] ?? '');
    if (target.closest('[data-skip]') !== null) return byId('main')?.focus();
    if (target.closest('[data-close]') !== null) return select(null);
    const open = target.closest<HTMLElement>('[data-open]');
    if (open !== null) return select(open.dataset['open'] ?? null);
    const href = target.closest('[data-href]');
    if (href !== null) {
      location.hash = href.getAttribute('data-href') ?? '';
      return;
    }
    const tab = target.closest<HTMLElement>('.tab');
    if (tab !== null) {
      store.write(`tab.${tab.dataset['scope'] ?? ''}`, tab.dataset['tab'] ?? 'tree');
      return apply();
    }
    const lines = target.closest<HTMLElement>('button[data-lines]');
    if (lines !== null) {
      store.write('lines', lines.dataset['lines'] ?? 'free');
      return applyLines();
    }
    const mode = target.closest<HTMLElement>('.seg [data-g]');
    if (mode !== null) {
      store.write('graph', mode.dataset['g'] ?? 'tasks');
      return apply();
    }
    const filter = target.closest<HTMLElement>('[data-filter], [data-filter-critical]');
    const wrap = filter?.closest('.tablewrap');
    if (filter !== null && wrap !== null && wrap !== undefined) {
      if (filter.dataset['filter'] !== undefined)
        for (const chip of all('[data-filter]', wrap)) press(chip, chip === filter);
      else press(filter, !filter.classList.contains('on'));
      filterTable(wrap);
      return rememberTable(wrap);
    }
    const header = target.closest<HTMLElement>('th[data-sort]');
    if (header !== null) {
      sortTable(header, header.classList.contains('asc'));
      return rememberTable(header.closest('.tablewrap'));
    }
    if (target.closest('#theme') !== null) {
      const next = root.dataset['theme'] === 'dark' ? 'light' : 'dark';
      store.write('theme', next);
      return applyTheme();
    }
    const task = target.closest('[data-task]');
    if (task !== null) {
      const id = task.getAttribute('data-task');
      return select(readRoute().task === id ? null : id);
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.id !== 'filter') return;
    const query = target.value.trim().toLowerCase();
    for (const row of all<HTMLElement>('[data-filter-text]'))
      row.hidden = query !== '' && !(row.dataset['filterText'] ?? '').includes(query);
  });

  let drag: { x: number; width: number } | null = null;
  document.addEventListener('mousedown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.button !== 0 || target === null || panel === null || target.closest('#divider') === null) return;
    drag = { x: event.clientX, width: panel.getBoundingClientRect().width };
    divider?.classList.add('dragging');
    event.preventDefault();
  });
  document.addEventListener('mousemove', (event) => {
    if (drag === null || panel === null) return;
    panel.style.width = `${Math.min(680, Math.max(320, drag.width - (event.clientX - drag.x)))}px`;
  });
  document.addEventListener('mouseup', () => {
    if (drag === null || panel === null) return;
    store.write('panel', String(Math.round(panel.getBoundingClientRect().width)));
    divider?.classList.remove('dragging');
    drag = null;
  });

  addEventListener('hashchange', apply);
  document.addEventListener('roadmap:swap', apply);
  apply();
  return { byId, all, readRoute, writeRoute, select, readIndex, readMs, toast, copy };
}

/** Each function of this file, in the order it declares them. */
export const CORE_FUNCTIONS = [
  byId,
  all,
  readRoute,
  writeRoute,
  select,
  readIndex,
  readMs,
  press,
  filterTable,
  sortTable,
  runViewer,
];

// Each file of the script: its functions as source text, and the line that starts it once the core has run.
const PARTS = [
  { sources: CORE_FUNCTIONS.map(String), start: 'const viewer = runViewer();' },
  { sources: POINTER_FUNCTIONS.map(String), start: 'runPointer(viewer);' },
  { sources: SEARCH_FUNCTIONS.map(String), start: 'runSearch(viewer);' },
  { sources: LIVE_FUNCTIONS.map(String), start: 'runLive(viewer);' },
];

/** The script as the page runs it: every function it needs, then the calls that start the viewer. */
export const VIEW_SCRIPT = [...PARTS.flatMap((part) => part.sources), ...PARTS.map((part) => part.start)].join('\n');
