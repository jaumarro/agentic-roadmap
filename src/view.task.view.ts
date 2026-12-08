import { readBranchName } from './next.service.ts';
import { weigh } from './roadmap.analysis.service.ts';
import type { TaskState } from './state.service.ts';
import { renderCallouts } from './view.health.view.ts';
import { renderIcon } from './view.icons.view.ts';
import {
  escape,
  readLook,
  readModifier,
  renderChip,
  renderDot,
  renderGlyph,
  renderSize,
  renderStar,
} from './view.markup.view.ts';
import type { View, ViewTask } from './view.service.ts';

const BRANCH = renderIcon('branch', 12);
const RISK = renderIcon('risk', 12);
const CRITICAL_TIP = 'On the critical path: slack 0, so any delay here pushes back the end of the plan.';

function renderCritical(task: ViewTask): string {
  return task.critical ? `<span class="tag t-critical" data-tip-text="${CRITICAL_TIP}">critical</span>` : '';
}

function renderRisky(task: ViewTask): string {
  if (!task.risky) return '';
  return `<span class="tag t-risky" data-tip-text="Marked risky in the plan: it gets a full review, and next takes it last.">${RISK} risky</span>`;
}

function readSlack(task: ViewTask): string {
  return task.slack === null ? '–' : String(task.slack);
}

function readWave(task: ViewTask): string {
  return task.wave === null ? '–' : String(task.wave);
}

/** A reference to another task: its state, id and title, opening it on click. */
function renderLink(task: ViewTask): string {
  return `<button class="dep" data-open="${escape(task.id)}">${renderGlyph(task.state, task.next)}<code>${escape(task.id)}</code><span class="dt">${escape(task.title)}</span><span class="ds">${readLook(task)}</span></button>`;
}

function renderLinks(title: string, ids: string[], byId: Map<string, ViewTask>): string {
  const links = ids.flatMap((id) => {
    const task = byId.get(id);
    return task === undefined ? [] : [renderLink(task)];
  });
  return links.length === 0 ? '' : `<div class="sec"><b>${title}</b>${links.join('')}</div>`;
}

function renderCommand(text: string, note: string): string {
  return `<div class="cmd"><code>${escape(text)}</code><button class="copy" data-copy="${escape(text)}" aria-label="Copy">copy</button><small>${note}</small></div>`;
}

/** What to run for the task, by where it stands. */
function renderStart(task: ViewTask): string {
  if (task.state === 'ready') return renderCommand(`git switch -c ${readBranchName(task.id)}`, 'then a short slug');
  if (task.state === 'waiting') return renderCommand(`roadmap why ${task.id}`, 'what it waits on');
  if (task.state === 'started') return renderCommand(`roadmap close ${task.id}`, 'once its commit lands');
  return '';
}

function renderWhere(task: ViewTask): string {
  const branches = task.branches.map(
    (branch) =>
      `<div class="fact wide"><small>Branch</small><span class="t-started">${BRANCH} ${escape(branch)}</span></div>`,
  );
  const commit =
    task.commit === null
      ? ''
      : `<div class="fact wide"><small>Closed by</small><span><button class="copy inline" data-copy="${escape(task.commit)}">${escape(task.commit)}</button></span></div>`;
  const ref =
    task.ref === null
      ? ''
      : `<div class="fact wide"><small>Specified in</small><span class="ref">${escape(task.ref)}</span></div>`;
  return `${branches.join('')}${commit}${ref}`;
}

/** The side panel for one task: everything about it, and what to run next. */
export function renderPanel(task: ViewTask, view: View): string {
  const byId = new Map(view.tasks.map((each) => [each.id, each]));
  const blockName = view.blocks.find((block) => block.code === task.block)?.name ?? task.block;
  return `<template id="panel:${escape(task.id)}"><div class="ph">${renderDot(task, 20)}<code>${escape(task.id)}</code><a class="crumb-link" href="#/block/${escape(task.block)}">${escape(blockName)}</a><button class="x" data-close aria-label="Close">esc</button></div>
<h2>${escape(task.title)}</h2>${renderCallouts(view.health.notices.filter((notice) => notice.task === task.id))}
<div class="tags">${renderChip(task.state, task.next)}${renderCritical(task)}${renderRisky(task)}${renderStar(task.focus)}</div>
<div class="sec"><b>Done when</b><div class="dw">${escape(task.doneWhen)}</div></div>
<div class="facts"><div class="fact"><small>Size</small><span>${renderSize(task.lines)}</span></div><div class="fact"><small>Wave</small><span>${readWave(task)}</span></div><div class="fact" data-tip-text="How many lines of work it can slip by before the plan takes longer."><small>Slack</small><span>${readSlack(task)}</span></div><div class="fact"><small>Unblocks</small><span>${task.unblocks.length}</span></div>${renderWhere(task)}</div>
${renderStart(task)}
${renderLinks('Requires', task.requires, byId)}
${renderLinks('Unblocks', task.unblocks, byId)}</template>`;
}

function renderPill(id: string, byId: Map<string, ViewTask>): string {
  const task = byId.get(id);
  if (task === undefined) return '';
  return `<span class="pill">${renderGlyph(task.state, task.next)}${escape(id)}</span>`;
}

/** The tooltip for one task: enough to decide whether to open it. */
export function renderTip(task: ViewTask, view: View): string {
  const byId = new Map(view.tasks.map((each) => [each.id, each]));
  const waiting = task.requires.filter((id) => byId.get(id)?.state !== 'done');
  const deps =
    waiting.length === 0
      ? ''
      : `<div class="deps">waits on ${waiting.map((id) => renderPill(id, byId)).join('')}</div>`;
  const branches = task.branches
    .map((branch) => `<div class="deps t-started">${BRANCH} ${escape(branch)}</div>`)
    .join('');
  const commit = task.commit === null ? '' : `<div class="deps">closed by <b>${escape(task.commit)}</b></div>`;
  const unblocks = task.unblocks.length === 0 ? '' : `<span class="ftr">unblocks ${task.unblocks.length}</span>`;
  return `<template id="tip:${escape(task.id)}"><div class="h">${renderGlyph(task.state, task.next)}${escape(task.id)}<span class="r">${renderChip(task.state, task.next)}${renderCritical(task)}</span></div>
<div class="tt">${escape(task.title)}</div>
<div class="dw"><b>Done when</b>${escape(task.doneWhen)}</div>
<div class="tfacts"><span><b>${renderSize(task.lines)}</b></span><span>wave <b>${readWave(task)}</b></span><span>slack <b>${readSlack(task)}</b></span></div>
${deps}${branches}${commit}<div class="ft"><span><kbd>↵</kbd> open</span><span><kbd>C</kbd> copy id</span>${unblocks}</div></template>`;
}

/** `task` as the one to take next, with the command that starts it; `empty` when there is none to take. */
export function renderNow(task: ViewTask | undefined, empty: string): string {
  if (task === undefined)
    return `<div class="now is-empty"><span class="lab">Nothing free</span><span class="d">${escape(empty)}</span></div>`;
  return `<div class="now"><div class="nowl"><span class="lab">Next</span><button class="t" data-open="${escape(task.id)}"><code>${escape(task.id)}</code>${escape(task.title)}</button><span class="d">${escape(task.doneWhen)}</span></div>${renderCommand(`git switch -c ${readBranchName(task.id)}`, 'then a short slug')}</div>`;
}

function renderSortable(key: string, label: string): string {
  return `<th data-sort="${key}" tabindex="0">${label}</th>`;
}

const ORDER: Record<TaskState, number> = { started: 0, ready: 1, waiting: 2, done: 3 };

/** Every task in `tasks` as a sortable, filterable row. */
export function renderTable(tasks: ViewTask[], view: View): string {
  const names = new Map(view.blocks.map((block) => [block.code, block.name]));
  const rows = tasks.map((task) => {
    const where = task.branches[0] ?? task.commit ?? '';
    const risky = task.risky ? ` <span class="t-risky">${RISK}</span>` : '';
    const slack = task.critical ? '<b class="crit">0</b>' : readSlack(task);
    return `<tr data-task="${escape(task.id)}" data-state="${task.state}" data-critical="${task.critical}" data-k-id="${escape(task.id)}" data-k-title="${escape(task.title.toLowerCase())}" data-k-state="${ORDER[task.state]}" data-k-wave="${task.wave ?? 99}" data-k-slack="${task.slack ?? 99999}" data-k-size="${weigh(task)}" tabindex="0"><td><code>${escape(task.id)}</code></td><td class="ttl">${escape(task.title)}${risky}${renderStar(task.focus)}</td><td class="m">${escape(names.get(task.block) ?? task.block)}</td><td>${renderChip(task.state, task.next)}</td><td class="m">${readWave(task)}</td><td class="m">${slack}</td><td class="m">${renderSize(task.lines)}</td><td class="m">${task.requires.map(escape).join(' ')}</td><td class="m">${escape(where)}</td></tr>`;
  });
  const filters = ['all', 'started', 'ready', 'waiting', 'done']
    .map(
      (state) => `<button class="fchip${readModifier('on', state === 'all')}" data-filter="${state}">${state}</button>`,
    )
    .join('');
  const head = [
    renderSortable('id', 'ID'),
    renderSortable('title', 'Task'),
    '<th>Block</th>',
    renderSortable('state', 'State'),
    renderSortable('wave', 'Wave'),
    renderSortable('slack', 'Slack'),
    renderSortable('size', 'Size'),
    '<th>Requires</th>',
    '<th>Branch or commit</th>',
  ];
  return `<div class="tablewrap"><div class="filters">${filters}<button class="fchip" data-filter-critical>critical only</button></div><div class="tbl"><table><thead><tr>${head.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
}

const DONE_SHOWN = 12;

function renderCard(task: ViewTask): string {
  const branch = task.branches.map((each) => `<span class="br">${BRANCH} ${escape(each)}</span>`).join('');
  const critical = task.critical ? '<span class="crit-dot" data-tip-text="On the critical path.">critical</span>' : '';
  const risky = task.risky ? `<span class="t-risky">${RISK}</span>` : '';
  return `<button class="bc${readModifier('is-next', task.next)}" data-task="${escape(task.id)}" data-state="${task.state}"><span class="r">${renderGlyph(task.state, task.next)}<code>${escape(task.id)}</code>${renderStar(task.focus)}${critical}${risky}</span><span class="tt">${escape(task.title)}</span>${branch}</button>`;
}

function renderColumn(title: string, tip: string, tasks: ViewTask[], extra: string, count = tasks.length): string {
  return `<div class="col"><h4 data-tip-text="${tip}">${title}<span>${count}</span></h4>${tasks.map(renderCard).join('')}${extra}</div>`;
}

/** The tasks in columns: free in next's order, started, waiting, and the latest done. */
export function renderBoard(view: View): string {
  const byId = new Map(view.tasks.map((task) => [task.id, task]));
  const free = view.free.flatMap((id) => byId.get(id) ?? []);
  const of = (state: TaskState) => view.tasks.filter((task) => task.state === state);
  const done = of('done');
  const shownDone = done.slice(-DONE_SHOWN).toReversed();
  const more = done.length > DONE_SHOWN ? `<span class="more">and ${done.length - DONE_SHOWN} more</span>` : '';
  const tracks = of('ready').filter((task) => !view.free.includes(task.id));
  const onTracks = tracks.length > 0 ? `<span class="more">${tracks.length} more ready on parallel tracks</span>` : '';
  const columns = [
    renderColumn('Up next', 'Free to take, in the order next hands them out.', free, onTracks),
    renderColumn('Started', 'A branch named after the task exists.', of('started'), ''),
    renderColumn('Waiting', 'A requirement is not done yet.', of('waiting'), ''),
    renderColumn('Done', 'Closed with a commit, the last in plan order first.', shownDone, more, done.length),
  ];
  return `<div class="board">${columns.join('')}</div>`;
}
