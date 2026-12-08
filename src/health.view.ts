import { type Comparison, type Figure, FIGURES, listNewProblems } from './health.compare.service.ts';
import type { Estimates } from './health.estimates.service.ts';
import { describeHealthProblem, type Health, type HealthProblem } from './health.service.ts';
import type { Simulation } from './health.sessions.service.ts';

// The rest is noise until these are fixed; --json keeps every problem.
const PROBLEMS_SHOWN = 5;

function readProblems(problems: HealthProblem[]): string {
  if (problems.length === 0) return 'No problems.\n';
  const shown = problems.slice(0, PROBLEMS_SHOWN).map(describeHealthProblem);
  const more = problems.length - shown.length;
  const words = more > 0 ? [...shown, `… and ${more} more: health --json lists every one`] : shown;
  return `Problems, worst first:\n${words.map((problem, at) => `  ${at + 1}. ${problem}\n`).join('')}`;
}

// A longer chain reads as its start and its end; --json keeps every task.
const CHAIN_SHOWN = 8;

function shortenChain(ids: string[]): string {
  if (ids.length <= CHAIN_SHOWN) return ids.join(' → ');
  const left = ids.length - 6;
  return [...ids.slice(0, 3), `… ${left} more …`, ...ids.slice(-3)].join(' → ');
}

export function countTasks(count: number): string {
  const noun = count === 1 ? 'task' : 'tasks';
  return `${count} ${noun}`;
}

// The largest saving is not the likeliest no, so past these the reader is told there are more; --json keeps every one.
const SAVINGS_SHOWN = 5;

// Asked, not told: only a person knows whether a task uses what it requires, and a figure alone invites cutting.
function readSavings(savings: Health['savings']): string {
  if (savings.length === 0) return '';
  const lines = savings
    .slice(0, SAVINGS_SHOWN)
    .map((each) => `  Does ${each.id} need ${each.requires}? Without it, ~${each.saves} lines shorter.\n`);
  const left = savings.length - lines.length;
  const more = left > 0 ? `  … and ${left} more: health --json lists every one\n` : '';
  const how = "a yes goes under the task's confirmed: and is not asked again";
  return `Worth asking, as a no shortens the critical path; ${how}:\n${lines.join('')}${more}\n`;
}

function countSessions(count: number, one: string, many: string): string {
  return count === 1 ? `1 session ${one}` : `${count} sessions ${many}`;
}

function readEnough(enough: number): string {
  return enough === 1 ? '~1 is enough' : `~${enough} are enough`;
}

/**
 * What `count` sessions do. Short of the critical path, it ends in about how many reach it, which is what answers how
 * many to start. `enough` is a reference from the simulation, so it is always written as about.
 */
function describeSimulation(health: Health, simulation: Simulation): string {
  const { count, span, enough } = simulation;
  const idle = `idle ${Math.round(simulation.idle * 100)} %`;
  const over = span - health.criticalPath.lines;
  if (over > 0) {
    const took = countSessions(count, 'takes', 'take');
    // `enough` assumes more sessions never take longer, which this simulation does not promise: never under `count`.
    const reaching = Math.max(enough, count + 1);
    return `${took} ~${span} lines end to end, ~${over} over the critical path · ${idle} · ~${reaching} reach it`;
  }
  const reached = countSessions(count, 'reaches', 'reach');
  const spare = count > enough ? readEnough(enough) : "more don't shorten it";
  return `${reached} the critical path, ~${span} lines: ${spare} · ${idle}`;
}

function readSimulation(health: Health, simulation: Simulation | undefined): string {
  if (simulation === undefined) return '';
  return `  Sessions        ${describeSimulation(health, simulation)}\n`;
}

/** A ratio of lines added over lines estimated, as health writes it. */
export function readRatio(ratio: number | null): string {
  return ratio === null ? 'nothing' : `${ratio.toFixed(1)}×`;
}

/** How far the closed tasks fell from their estimates over the plan, in health's words; null with no task to tell by. */
export function describeEstimates(estimates: Estimates): string | null {
  if (estimates.ratio === null) return null;
  return `${countTasks(estimates.tasks)} closed added ${readRatio(estimates.ratio)} the lines estimated`;
}

function readEstimates(estimates: Estimates | undefined): string {
  const said = estimates === undefined ? null : describeEstimates(estimates);
  if (estimates === undefined || said === null) return '';
  const blocks = estimates.blocks.map((each) => `${each.block} ${readRatio(each.ratio)}`).join(' · ');
  return `  Estimates       ${said}: ${blocks}\n`;
}

/**
 * The plan's health as a person reads it: its shape in a few figures, then what to fix first. With `simulation`, also
 * how long that many sessions take; with `estimates`, how far the closed tasks fell from theirs.
 */
export function renderHealth(health: Health, simulation?: Simulation, estimates?: Estimates): string {
  if (health.tasksLeft === 0) {
    return `Everything is done: there is no plan left to measure.\n${readEstimates(estimates)}`;
  }
  const { criticalPath } = health;
  const chain = shortenChain(criticalPath.tasks);
  const left = countTasks(health.tasksLeft);
  const onPath = countTasks(criticalPath.tasks.length);
  const width = countTasks(health.width);
  return [
    `Plan health: ${left} left, ~${health.workLeft} lines\n`,
    `  Critical path   ~${criticalPath.lines} lines over ${onPath}: ${chain}\n`,
    `  Parallelism     ${health.parallelism.toFixed(1)} sessions busy on average (work left ÷ critical path)\n`,
    `  Width           ${width} at most at once · ${health.readyNow} ready now\n`,
    readSimulation(health, simulation),
    readEstimates(estimates),
    '\n',
    readSavings(health.savings),
    readProblems(health.problems),
  ].join('');
}

function readFigure(figure: Figure, health: Health): string {
  const value = figure.read(health);
  return figure.key === 'parallelism' ? value.toFixed(1) : `${value}`;
}

/** One line of what a change did to the figures it moved, worse ones marked, then each problem it brought in. */
export function renderDelta(comparison: Comparison): string {
  const { before, after, worse } = comparison;
  const moved = FIGURES.filter((figure) => readFigure(figure, before) !== readFigure(figure, after)).map((figure) => {
    const mark = worse.includes(figure.key) ? ' (worse)' : '';
    return `${figure.name} ${readFigure(figure, before)} → ${readFigure(figure, after)}${mark}`;
  });
  const line = moved.length === 0 ? 'Health: no figure moved.\n' : `Health: ${moved.join(' · ')}\n`;
  return (
    line +
    listNewProblems(comparison)
      .map((problem) => `  New problem: ${describeHealthProblem(problem)}\n`)
      .join('')
  );
}

function readRow(label: string, was: string, is: string, isWorse: boolean): string {
  const mark = isWorse ? '  (worse)' : '';
  return `  ${label.padEnd(15)} ${was} → ${is}${mark}\n`;
}

/** The comparison as a person reads it: each figure before and after, worse ones marked, then the new problems. */
export function renderComparison(comparison: Comparison): string {
  const { before, after, worse } = comparison;
  const added = listNewProblems(comparison).map(describeHealthProblem);
  const newProblems =
    added.length === 0
      ? 'No new problems.\n'
      : `New problems:\n${added.map((p, at) => `  ${at + 1}. ${p}\n`).join('')}`;
  return [
    `Plan health here against ${comparison.against}:\n`,
    readRow('Tasks left', `${before.tasksLeft}`, `${after.tasksLeft}`, false),
    readRow('Work left', `~${before.workLeft}`, `~${after.workLeft} lines`, false),
    readRow(
      'Critical path',
      `~${before.criticalPath.lines}`,
      `~${after.criticalPath.lines} lines`,
      worse.includes('criticalPath'),
    ),
    readRow('Parallelism', before.parallelism.toFixed(1), after.parallelism.toFixed(1), worse.includes('parallelism')),
    readRow('Width', `${before.width}`, `${after.width}`, worse.includes('width')),
    readRow('Problems', `${before.problems.length}`, `${after.problems.length}`, worse.includes('problems')),
    '\n',
    newProblems,
  ].join('');
}
