import type { TaskState } from './state.service.ts';
import { renderBlockGraph, renderTaskGraph } from './view.graph.view.ts';
import { renderAlerts, renderCallouts, renderHealthPage } from './view.health.view.ts';
import { renderIcon } from './view.icons.view.ts';
import type { Lane } from './view.layout.service.ts';
import {
  countTasks,
  escape,
  isFinished,
  LOGO,
  readLook,
  readShare,
  renderDot,
  renderGlyph,
  renderParagraphs,
  renderStar,
} from './view.markup.view.ts';
import { VIEW_SCRIPT } from './view.script.view.ts';
import type { View, ViewBlock, ViewTask } from './view.service.ts';
import { VIEW_STYLE } from './view.style.view.ts';
import { renderBoard, renderNow, renderPanel, renderTable, renderTip } from './view.task.view.ts';

/** What the page says about where it comes from, and whether it follows the plan as it changes. */
export type PageMeta = { name: string; nonce: string; live: boolean };

const FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 22V8" stroke="#111318" stroke-width="4" stroke-linecap="round"/><path d="M33 7l13 4.5L33 16z" fill="#111318" stroke="#111318" stroke-width="2" stroke-linejoin="round"/><rect x="10" y="22" width="44" height="34" rx="11" fill="#fff" stroke="#111318" stroke-width="5"/><circle cx="23" cy="39" r="4.5" fill="#111318"/><path d="M35 39l4 4 7.5-8.5" fill="none" stroke="#FF5A36" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`;

function countBlocks(count: number): string {
  const noun = count === 1 ? 'block' : 'blocks';
  return `${count} ${noun}`;
}

const STATES: TaskState[] = ['done', 'started', 'ready', 'waiting'];

function renderCounts(counts: Record<TaskState, number>): string {
  return `<div class="counts">${STATES.map((state) => `<span>${renderGlyph(state)}<b>${counts[state]}</b> ${state}</span>`).join('')}</div>`;
}

function renderProgress(counts: Record<TaskState, number>): string {
  const all = countTasks(counts);
  return `<div class="prog" data-tip-text="${counts.done} of ${all} tasks closed with a commit."><div class="bar"><b style="width:${readShare(counts)}%"></b></div>${counts.done} / ${all} done</div>`;
}

function renderTop(view: View, meta: PageMeta): string {
  const live = meta.live
    ? '<span class="live" data-tip-text="Follows the plan and the branches as they change.">live</span>'
    : '';
  return `<header class="top"><a class="brand" href="#/plan">${LOGO}<span><i>agentic-</i>roadmap</span></a><span class="crumb">${escape(meta.name)}</span>${renderProgress(view.counts)}${live}${renderAlerts(view.health)}<span class="sp"></span>
<label class="search">${renderIcon('search', 15)}<input id="search" type="search" aria-label="Find a task or block" placeholder="Find a task or block" autocomplete="off" spellcheck="false"><kbd>/</kbd></label>
<button class="icon" id="theme" aria-label="Switch light and dark" data-tip-text="Light or dark (T)">${renderIcon('theme', 16)}</button></header><div id="results" class="results" role="group" aria-label="Search results" hidden></div>`;
}

function renderBlockRow(block: ViewBlock): string {
  const filterText = `${block.code} ${block.name}`.toLowerCase();
  return `<a class="blk" href="#/block/${escape(block.code)}" data-nav="block/${escape(block.code)}" data-filter-text="${escape(filterText)}"><code>${escape(block.code)}</code><span class="bn">${escape(block.name)}${renderStar(block.focus)}</span><small>${block.counts.done}/${countTasks(block.counts)}</small><span class="mini"><b style="width:${readShare(block.counts)}%"></b></span></a>`;
}

function renderSide(view: View): string {
  const open = view.blocks.filter((block) => !isFinished(block.counts));
  const finished = view.blocks.filter((block) => isFinished(block.counts));
  const groups =
    view.chapters.length === 0
      ? [{ name: 'Blocks', blocks: open }]
      : [
          ...view.chapters.map((chapter, at) => ({
            name: `${at + 1} · ${chapter.name}`,
            blocks: open.filter((block) => chapter.blocks.includes(block.code)),
          })),
          { name: 'Parallel tracks', blocks: open.filter((block) => block.track) },
        ];
  const sections = groups
    .filter((group) => group.blocks.length > 0)
    .map((group) => `<div class="ch">${escape(group.name)}</div>${group.blocks.map(renderBlockRow).join('')}`);
  const folded =
    finished.length === 0
      ? ''
      : `<details class="fold"><summary>${countBlocks(finished.length)} done</summary>${finished.map(renderBlockRow).join('')}</details>`;
  const focus =
    view.focus.length === 0
      ? ''
      : `<div class="focus" data-tip-text="From roadmap.yaml: next hands out these first, in this order."><span class="star">★</span> focus · ${view.focus.map(escape).join(' ')}</div>`;
  const all = view.counts;
  return `<nav class="side" aria-label="Blocks"><input class="fil" id="filter" aria-label="Filter blocks" placeholder="Filter blocks" autocomplete="off" spellcheck="false">
<a class="blk whole" href="#/plan" data-nav="plan"><code>ALL</code><span class="bn">Whole plan</span><small>${all.done}/${countTasks(all)}</small><span class="mini"><b style="width:${readShare(all)}%"></b></span></a>
<a class="blk" href="#/board" data-nav="board"><code>${renderIcon('board')}</code><span class="bn">Board</span><small>${all.ready}·${all.started}·${all.waiting}</small></a>
<a class="blk" href="#/health" data-nav="health"><code>${renderIcon('health')}</code><span class="bn">Health</span><small>${view.health.notices.length}</small></a>
${sections.join('')}${folded}<span class="sp"></span>${focus}</nav>`;
}

function renderLegend(): string {
  const marks = [
    ...STATES.map((state) => `<span>${renderGlyph(state)}${state}</span>`),
    `<span>${renderGlyph('ready', true)}next</span>`,
    `<span>${renderDot({ state: 'waiting', next: false, risky: true, branches: [] }, 12)}risky</span>`,
    '<span><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" class="legend-critical"/></svg>critical</span>',
  ];
  return `<div class="legend">${marks.join('')}<span class="hint">hover a dot to light its chain · drag to pan · ⌘ + wheel to zoom</span></div>`;
}

function renderTabs(route: string, tools: string): string {
  return `<div class="tabs" role="tablist"><button class="tab" role="tab" data-tab="tree" data-scope="${route}">Tree</button><button class="tab" role="tab" data-tab="tasks" data-scope="${route}">Tasks</button><span class="tools">${tools}</span></div>`;
}

function renderGraphPane(graph: string): string {
  return `<div class="canvas" tabindex="-1">${graph}</div>`;
}

/** A lane per block with tasks left, and per block with no task yet: a block just started shows, a finished one not. */
function readLanes(view: View, blocks: ViewBlock[]): Lane[] {
  return blocks
    .filter((block) => !isFinished(block.counts))
    .map((block) => ({
      key: block.code,
      label: block.name,
      tasks: view.tasks.filter((task) => task.block === block.code && task.state !== 'done'),
      done: block.counts.done,
    }));
}

/** A lane per block with every task of it, done or not, for the graph that piles nothing. */
function readWholeLanes(view: View, blocks: ViewBlock[]): Lane[] {
  return blocks.map((block) => ({
    key: block.code,
    label: block.name,
    tasks: view.tasks.filter((task) => task.block === block.code),
    done: 0,
  }));
}

function renderModes(modes: [string, string][]): string {
  const buttons = modes.map(([mode, label]) => `<button data-g="${mode}">${label}</button>`);
  return `<span class="seg" role="group">${buttons.join('')}</span>`;
}

// How the task graph's lines are drawn; the dots sit the same either way.
const LINES =
  '<span class="seg" role="group" aria-label="Lines"><button data-lines="free">Curved</button><button data-lines="square">Square</button></span>';

function renderEmpty(text: string): string {
  return `<div class="empty">${LOGO}<p>${escape(text)}</p></div>`;
}

function renderPlan(view: View): string {
  const byId = new Map(view.tasks.map((task) => [task.id, task]));
  const lanes = readLanes(view, view.blocks);
  const finished = view.blocks.filter((block) => isFinished(block.counts)).length;
  const left = countTasks(view.counts) - view.counts.done;
  const nothingFree = left === 0 ? 'Nothing left here.' : 'Every task left is started or waiting.';
  const tasksGraph =
    lanes.length === 0 ? renderEmpty('Every task is done.') : renderTaskGraph(view, lanes, { prefix: 'plan' });
  const whole = readWholeLanes(view, view.blocks);
  const wholeGraph =
    whole.length === 0
      ? renderEmpty('No tasks yet.')
      : renderTaskGraph(view, whole, { prefix: 'plan-all', spread: 'step' });
  const note =
    finished > 0 && lanes.length > 0
      ? `<span class="note">${countBlocks(finished)} finished, shown under All</span>`
      : '';
  const seg = renderModes([
    ['tasks', 'To do'],
    ['all', 'All'],
    ['blocks', 'Blocks'],
  ]);
  return `<section class="page" data-route="plan"><div class="hd"><div><div class="eyebrow">Roadmap</div><h1>Whole plan</h1></div>${renderCounts(view.counts)}</div>
${renderNow(byId.get(view.free[0] ?? ''), nothingFree)}
${renderTabs('plan', `${note}${LINES}${seg}`)}
<div class="tabpane" role="tabpanel" aria-label="Tree" data-pane="tree"><div class="gview" data-g="tasks">${renderGraphPane(tasksGraph)}</div><div class="gview" data-g="all">${renderGraphPane(wholeGraph)}</div><div class="gview" data-g="blocks">${renderGraphPane(renderBlockGraph(view))}</div>${renderLegend()}</div>
<div class="tabpane" role="tabpanel" aria-label="Tasks" data-pane="tasks">${renderTable(view.tasks, view)}</div></section>`;
}

function renderBlockPage(view: View, block: ViewBlock): string {
  const byId = new Map(view.tasks.map((task) => [task.id, task]));
  const own = view.tasks.filter((task) => task.block === block.code);
  const pending = own.filter((task) => task.state !== 'done');
  const outside = [...new Set(pending.flatMap((task) => task.requires))]
    .flatMap((id) => byId.get(id) ?? [])
    .filter((task) => task.block !== block.code && task.state !== 'done');
  const lanes: Lane[] = [
    { key: block.code, label: block.name, tasks: pending, done: block.counts.done },
    ...(outside.length > 0 ? [{ key: 'elsewhere', label: 'Other blocks it waits on', tasks: outside, done: 0 }] : []),
  ];
  const emptyText = own.length === 0 ? 'No tasks yet.' : `All ${own.length} tasks of ${block.code} are done.`;
  const graph =
    pending.length === 0
      ? renderEmpty(emptyText)
      : renderTaskGraph(view, lanes, { prefix: `b-${block.code}`, home: block.code });
  const required = [...new Set(own.flatMap((task) => task.requires))]
    .flatMap((id) => byId.get(id) ?? [])
    .filter((task) => task.block !== block.code);
  const whole: Lane[] = [
    { key: block.code, label: block.name, tasks: own, done: 0 },
    ...(required.length > 0 ? [{ key: 'elsewhere', label: 'Other blocks it requires', tasks: required, done: 0 }] : []),
  ];
  const wholeGraph =
    own.length === 0
      ? renderEmpty('No tasks yet.')
      : renderTaskGraph(view, whole, { prefix: `b-${block.code}-all`, spread: 'step' });
  const seg = renderModes([
    ['tasks', 'To do'],
    ['all', 'All'],
  ]);
  const chapter = block.track ? 'Parallel track' : (block.chapter ?? 'Block');
  const waits = block.waitsOn
    .map((code) => `<a class="wchip" href="#/block/${escape(code)}">${escape(code)}</a>`)
    .join('');
  const waitsLine = waits === '' ? '' : `<div class="about">waits on ${waits}</div>`;
  const intro = block.intro === null ? '' : `<div class="intro">${renderParagraphs(block.intro)}</div>`;
  const next = renderNow(
    byId.get(block.next ?? ''),
    pending.length === 0 ? 'Nothing left here.' : 'Its tasks left are started or waiting.',
  );
  return `<section class="page" data-route="block/${escape(block.code)}"><div class="hd"><div><div class="eyebrow">${escape(chapter)}</div><h1><code>${escape(block.code)}</code>${escape(block.name)}${renderStar(block.focus)}</h1></div>${renderCounts(block.counts)}</div>
${intro}${waitsLine}${renderCallouts(view.health.notices.filter((notice) => notice.block === block.code))}${next}
${renderTabs(`block/${escape(block.code)}`, `${LINES}${seg}`)}
<div class="tabpane" role="tabpanel" aria-label="Tree" data-pane="tree"><div class="gview" data-g="tasks">${renderGraphPane(graph)}</div><div class="gview" data-g="all">${renderGraphPane(wholeGraph)}</div>${renderLegend()}</div>
<div class="tabpane" role="tabpanel" aria-label="Tasks" data-pane="tasks">${renderTable(own, view)}</div></section>`;
}

function renderBoardPage(view: View): string {
  return `<section class="page" data-route="board"><div class="hd"><div><div class="eyebrow">Roadmap</div><h1>Board</h1></div>${renderCounts(view.counts)}</div>${renderBoard(view)}</section>`;
}

/** What search looks through, as JSON a script tag can hold: `<` escaped so no title can close the tag. */
function renderIndex(view: View): string {
  const entries = [
    ...view.blocks.map((block) => ({ kind: 'block', id: block.code, title: block.name, state: '' })),
    ...view.tasks.map((task: ViewTask) => ({ kind: 'task', id: task.id, title: task.title, state: readLook(task) })),
  ];
  return JSON.stringify(entries).replaceAll('<', '\\u003c');
}

function countProblems(count: number): string {
  const noun = count === 1 ? 'problem' : 'problems';
  return `${count} ${noun}`;
}

/**
 * The page for a plan `check` refuses, or one that cannot be read: what is wrong, in check's words, and nothing drawn
 * from a plan that may not hold together. It carries the same parts a live update swaps, emptied, so a page already
 * open shows the problems in place; opened by itself it reloads whole once the plan is sound.
 */
export function renderProblemPage(problems: string[], meta: PageMeta): string {
  const notices = problems.map((text) => ({ kind: 'error' as const, text, task: null, block: null }));
  const live = meta.live ? '<span class="live">live</span>' : '';
  const count = countProblems(problems.length);
  return `<!doctype html>
<html lang="en" data-live="${meta.live}" data-broken="true"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(meta.name)} · roadmap</title><link rel="icon" href="${FAVICON}"><style>${VIEW_STYLE}</style></head>
<body><div id="app"><header class="top"><a class="brand" href="#/plan">${LOGO}<span><i>agentic-</i>roadmap</span></a><span class="crumb">${escape(meta.name)}</span>${live}<a class="alerts is-error" href="#/plan" aria-label="${count}">${renderIcon('risk', 13)}${problems.length}</a></header>
<div class="body"><main id="main" tabindex="-1"><section class="page" data-route="plan"><div class="hd"><div><div class="eyebrow">Roadmap</div><h1>The plan has ${count}</h1></div></div>
<p class="calm">check refuses it, so nothing is drawn. Fix what follows and this page follows the plan.</p>
<div class="sec">${renderCallouts(notices)}</div></section></main></div>
<div id="templates" hidden></div><script type="application/json" id="index">[]</script></div>
<div id="toast" class="toast" role="status" hidden></div>
<script nonce="${escape(meta.nonce)}">${VIEW_SCRIPT}</script></body></html>
`;
}

/** The whole viewer as one page: every view of the plan, a template per task for its panel and tooltip, and the script. */
export function renderPage(view: View, meta: PageMeta): string {
  const templates = view.tasks.map((task) => `${renderPanel(task, view)}${renderTip(task, view)}`).join('');
  return `<!doctype html>
<html lang="en" data-live="${meta.live}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(meta.name)} · roadmap</title><link rel="icon" href="${FAVICON}"><style>${VIEW_STYLE}</style></head>
<body><button class="skip" data-skip>Skip to the plan</button><div id="app">${renderTop(view, meta)}<div class="body">${renderSide(view)}<main id="main" tabindex="-1">${renderPlan(view)}${renderBoardPage(view)}${renderHealthPage(view.health)}${view.blocks.map((block) => renderBlockPage(view, block)).join('')}</main><div class="divider" id="divider" hidden></div><aside id="panel" class="panel" hidden aria-label="Task" tabindex="-1"></aside></div>
<div id="templates" hidden>${templates}</div><script type="application/json" id="index">${renderIndex(view)}</script></div>
<div id="tip" class="tip" role="tooltip" hidden></div><div id="said" class="sr" role="status"></div><div id="toast" class="toast" role="status" hidden></div>
<script nonce="${escape(meta.nonce)}">${VIEW_SCRIPT}</script></body></html>
`;
}
