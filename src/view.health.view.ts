import type { Estimates } from './health.estimates.service.ts';
import { describeEstimates, readRatio } from './health.view.ts';
import type { ViewHealth, ViewNotice } from './view.health.service.ts';
import { renderIcon, type Icon } from './view.icons.view.ts';
import { escape } from './view.markup.view.ts';

type NoticeKind = ViewNotice['kind'];

/**
 * How each kind of notice is marked. Only an error fails check, so only it is drawn as one: a problem is advice from
 * health, and a warning a note from check.
 */
const KINDS: Record<NoticeKind, { label: string; icon: Icon }> = {
  error: { label: 'Error', icon: 'risk' },
  problem: { label: 'Health', icon: 'alert' },
  warning: { label: 'Check', icon: 'info' },
};

const SEVERITY: NoticeKind[] = ['error', 'problem', 'warning'];

/** The most serious kind among `notices`, which the header's mark takes; a warning when there is none. */
function readWorstKind(notices: ViewNotice[]): NoticeKind {
  return SEVERITY.find((kind) => notices.some((notice) => notice.kind === kind)) ?? 'warning';
}

function countNotices(count: number): string {
  const noun = count === 1 ? 'notice' : 'notices';
  return `${count} ${noun}`;
}

/** Where a notice leads: the task it is about, opened, else its block's page; nothing when it names neither. */
function renderLead(notice: ViewNotice): string {
  if (notice.task !== null)
    return `<button class="lead" data-open="${escape(notice.task)}"><code>${escape(notice.task)}</code></button>`;
  if (notice.block !== null)
    return `<a class="lead" href="#/block/${escape(notice.block)}"><code>${escape(notice.block)}</code></a>`;
  return '';
}

function renderCallout(notice: ViewNotice, lead: string): string {
  const { label, icon } = KINDS[notice.kind];
  return `<div class="callout is-${notice.kind}" role="note">${renderIcon(icon, 15)}<span class="ck">${label}</span><span class="ct">${escape(notice.text)}</span>${lead}</div>`;
}

/** The notices as callouts with nowhere to lead: for a block's page or a task's panel, which they are already on. */
export function renderCallouts(notices: ViewNotice[]): string {
  return notices.map((notice) => renderCallout(notice, '')).join('');
}

/**
 * The header's mark of how many notices the plan has, leading to the Health page, marked as its most serious one;
 * hidden when it has none.
 */
export function renderAlerts(health: ViewHealth): string {
  const count = health.notices.length;
  const hidden = count === 0 ? ' hidden' : '';
  const worst = readWorstKind(health.notices);
  return `<a class="alerts is-${worst}" href="#/health" aria-label="${countNotices(count)}, on the Health page" data-tip-text="What health and check say of the plan."${hidden}>${renderIcon(KINDS[worst].icon, 13)}${count}</a>`;
}

function renderFigure(label: string, value: string, note: string): string {
  return `<div class="fig"><small>${label}</small><b>${value}</b><span>${note}</span></div>`;
}

function renderPath(tasks: string[]): string {
  return tasks
    .map((id) => `<button class="lead" data-open="${escape(id)}"><code>${escape(id)}</code></button>`)
    .join('');
}

const NO_ESTIMATES = 'Nothing to compare: no closed task has both a size in lines and a commit this repo holds.';

/** How far the closed tasks fell from their estimates, as `health` says it, each block leading to its page. */
function renderEstimates(estimates: Estimates): string {
  const said = describeEstimates(estimates);
  if (said === null) return `<div class="sec"><b>Estimates</b><p class="calm">${NO_ESTIMATES}</p></div>`;
  const blocks = estimates.blocks
    .map((each) => {
      const code = escape(each.block);
      return `<a class="lead" href="#/block/${code}"><code>${code}</code> ${readRatio(each.ratio)}</a>`;
    })
    .join('');
  return `<div class="sec"><b>Estimates</b><p class="said">${escape(said)}</p><div class="path">${blocks}</div></div>`;
}

/**
 * The Health page: the plan's shape in the figures `health` prints, how its estimates held, then every notice, each
 * leading to its subject.
 */
export function renderHealthPage(health: ViewHealth): string {
  const head = `<div class="hd"><div><div class="eyebrow">Roadmap</div><h1>Health</h1></div></div>`;
  const estimates = renderEstimates(health.estimates);
  if (health.tasksLeft === 0)
    return `<section class="page" data-route="health">${head}<p class="calm">Everything is done: there is no plan left to measure.</p>${estimates}</section>`;
  const { criticalPath } = health;
  const figures = [
    renderFigure('Left', `${health.tasksLeft} tasks`, `~${health.workLeft} lines`),
    renderFigure('Critical path', `~${criticalPath.lines} lines`, `over ${criticalPath.tasks.length} tasks`),
    renderFigure('Parallelism', health.parallelism.toFixed(1), 'sessions busy on average'),
    renderFigure('Width', `${health.width} tasks`, `at most at once · ${health.readyNow} ready now`),
  ];
  const notices =
    health.notices.length === 0
      ? '<p class="calm">No problems, and no warnings.</p>'
      : health.notices.map((notice) => renderCallout(notice, renderLead(notice))).join('');
  return `<section class="page" data-route="health">${head}
<div class="figs">${figures.join('')}</div>
<div class="sec"><b>Critical path</b><div class="path">${renderPath(criticalPath.tasks)}</div></div>
${estimates}
<div class="sec"><b>${countNotices(health.notices.length)}</b>${notices}</div></section>`;
}
