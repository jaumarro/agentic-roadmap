import type { TaskState } from './state.service.ts';
import type { ViewTask } from './view.service.ts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** `text` safe inside HTML or an attribute: every plan string goes through it, as the plan is untrusted. */
export function escape(text: string): string {
  return text.replaceAll(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

/** What the reader sees a task as: `next` outranks its ready state. */
export function readLook(task: Pick<ViewTask, 'state' | 'next'>): TaskState | 'next' {
  return task.next ? 'next' : task.state;
}

/** How many tasks `counts` holds, whatever their state. */
export function countTasks(counts: Record<TaskState, number>): number {
  return counts.done + counts.started + counts.ready + counts.waiting;
}

/** The done share of `counts` as a whole percentage, 0 for no tasks. */
export function readShare(counts: Record<TaskState, number>): number {
  const all = countTasks(counts);
  return all === 0 ? 0 : Math.round((counts.done / all) * 100);
}

/** Whether every task `counts` holds is done; a block with no tasks yet is not finished. */
export function isFinished(counts: Record<TaskState, number>): boolean {
  return counts.done > 0 && counts.done === countTasks(counts);
}

/** ` name` when `on`, for a class list that grows with flags. */
export function readModifier(name: string, on: boolean): string {
  return on ? ` ${name}` : '';
}

/** The mark: a robot holding a flag, its eye a check. */
export const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 22V8" class="ink" stroke-width="4" stroke-linecap="round"/><path d="M33 7l13 4.5L33 16z" class="ink fill" stroke-width="2" stroke-linejoin="round"/><rect x="10" y="22" width="44" height="34" rx="11" class="ink body" stroke-width="5"/><circle cx="23" cy="39" r="4.5" class="fill"/><path d="M35 39l4 4 7.5-8.5" fill="none" stroke="#FF5A36" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Each state's disc and pictogram in a 24 unit box, so the state reads by shape as well as by colour.
const DISCS: Record<TaskState | 'next', string> = {
  done: '<circle cx="12" cy="12" r="11" class="f-done"/>',
  started: '<circle cx="12" cy="12" r="11" class="f-started"/>',
  ready: '<circle cx="12" cy="12" r="10" class="f-card s-ready" stroke-width="2"/>',
  next: '<circle cx="12" cy="12" r="11" class="f-next"/>',
  waiting: '<circle cx="12" cy="12" r="10" class="f-card s-waiting" stroke-width="1.6" stroke-dasharray="3 2.4"/>',
};
const ARROW = 'M8 12h7.5M12.5 8.8 15.7 12l-3.2 3.2';
const PICTOGRAMS: Record<TaskState | 'next', string> = {
  done: '<path d="m7.5 12.3 3 3 6-6.3" class="s-white" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  started: '<path d="M10 8.2v7.6l6-3.8z" class="f-white"/>',
  ready: `<path d="${ARROW}" class="s-ready" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  next: `<path d="${ARROW}" class="s-white" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  waiting:
    '<rect x="8.6" y="11" width="6.8" height="5.4" rx="1.2" class="f-waiting"/><path d="M10 11V9.6a2 2 0 0 1 4 0V11" class="s-waiting" stroke-width="1.5" fill="none"/>',
};
const RISKY_MARK =
  '<g transform="translate(16 -1.5)"><path d="M4.5.6 9 8.6H0z" class="f-risk s-card" stroke-width="1.2" stroke-linejoin="round"/><path d="M4.5 3.4v2.4" class="s-white" stroke-width="1.2" stroke-linecap="round"/></g>';
const BRANCH_MARK =
  '<g transform="translate(16.5 15.5)"><circle cx="4" cy="4" r="4.6" class="f-card s-started" stroke-width="1.1"/><path d="M2.6 2v4m0-1.8c0-1.4 2.8-.6 2.8-2.2" class="s-started" stroke-width="1" fill="none"/></g>';

type Dotted = Pick<ViewTask, 'state' | 'next' | 'risky' | 'branches'>;

/** A task's state as a disc with a pictogram; risky and branch marks sit on its rim. */
export function renderDot(task: Dotted, size: number): string {
  const kind = readLook(task);
  const risky = task.risky && task.state !== 'done' ? RISKY_MARK : '';
  const branch = task.state === 'started' && task.branches.length > 0 ? BRANCH_MARK : '';
  return `<svg class="dot" width="${size}" height="${size}" viewBox="0 0 24 24" overflow="visible" aria-hidden="true">${DISCS[kind]}${PICTOGRAMS[kind]}${risky}${branch}</svg>`;
}

/** A state as a small dot for chips, pills and the legend. */
export function renderGlyph(state: TaskState, next = false): string {
  return renderDot({ state, next, risky: false, branches: [] }, 12);
}

/** A state as a labelled chip, for tables and panels where the word must be read. */
export function renderChip(state: TaskState, next = false): string {
  const look = readLook({ state, next });
  return `<span class="chip c-${look}">${renderGlyph(state, next)}${look}</span>`;
}

/** A focus rank as a star with its number; nothing outside the focus. */
export function renderStar(rank: number | null): string {
  return rank === null
    ? ''
    : `<span class="star" data-tip-text="Number ${rank} in the focus: next hands out focused work first.">★${rank}</span>`;
}

/** A task's estimate as the plan gives it: lines of code, or a doc. */
export function renderSize(lines: number | 'doc'): string {
  return lines === 'doc' ? 'doc' : `~${lines} lines`;
}

/** Plain text with its paragraphs kept: a block's intro is Markdown, shown as written rather than run through a renderer. */
export function renderParagraphs(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '')
    .map((paragraph) => `<p>${escape(paragraph)}</p>`)
    .join('');
}
