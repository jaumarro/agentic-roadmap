import { describe, expect, it } from 'vitest';
import type { Estimates } from './health.estimates.service.ts';
import type { ViewHealth, ViewNotice } from './view.health.service.ts';
import { renderAlerts, renderCallouts, renderHealthPage } from './view.health.view.ts';

const HOSTILE = '<img src=x onerror=alert(1)>';
const ON_TASK: ViewNotice = { kind: 'problem', text: 'GET.2 is too big', task: 'GET.2', block: 'GET' };
const ON_BLOCK: ViewNotice = { kind: 'warning', text: `the focus names ${HOSTILE}`, task: null, block: 'GET' };
const ON_PLAN: ViewNotice = { kind: 'problem', text: 'The plan is a queue', task: null, block: null };
const BROKEN: ViewNotice = { kind: 'error', text: 'a cycle: GET.1 → GET.1', task: null, block: null };

const NONE: Estimates = { tasks: 0, estimated: 0, added: 0, ratio: null, blocks: [] };
const SOME: Estimates = {
  tasks: 3,
  estimated: 100,
  added: 124,
  ratio: 1.24,
  blocks: [
    { block: 'GET', tasks: 2, estimated: 60, added: 90, ratio: 1.5 },
    { block: HOSTILE, tasks: 1, estimated: 40, added: 34, ratio: 0.85 },
  ],
};

function health(notices: ViewNotice[], tasksLeft = 3, estimates = NONE): ViewHealth {
  const criticalPath = { lines: 410, tasks: ['GET.1', 'GET.2'] };
  return { tasksLeft, workLeft: 420, criticalPath, parallelism: 1.024, width: 2, readyNow: 1, estimates, notices };
}

describe('renderHealthPage', () => {
  const page = renderHealthPage(health([ON_TASK, ON_BLOCK, ON_PLAN]));

  it('shows the figures health prints, and the critical path as tasks to open', () => {
    expect(page).toContain('<section class="page" data-route="health">');
    expect(page).toContain('<small>Parallelism</small><b>1.0</b>');
    expect(page).toContain('<small>Critical path</small><b>~410 lines</b><span>over 2 tasks</span>');
    expect(page).toContain('<div class="path"><button class="lead" data-open="GET.1">');
  });

  it('leads each notice to the task it is about, else to its block, else nowhere', () => {
    const [, onTask, onBlock, onPlan] = page.split('<div class="callout');

    expect(page).toContain('<b>3 notices</b>');
    expect(onTask).toContain('<button class="lead" data-open="GET.2">');
    expect(onBlock).toContain('<a class="lead" href="#/block/GET">');
    expect(onPlan).not.toContain('class="lead"');
  });

  it('writes a notice as text, since a warning quotes the plan’s focus as written', () => {
    expect(page).toContain('the focus names &lt;img');
    expect(page).not.toContain('<img');
  });

  it.each([
    ['a plan with nothing to say of', health([]), 'No problems, and no warnings.'],
    ['a plan all done', health([], 0), 'Everything is done: there is no plan left to measure.'],
  ])('says so plainly for %s', (_, calm, text) => {
    expect(renderHealthPage(calm)).toContain(`<p class="calm">${text}</p>`);
  });

  it('gives the plan’s estimates in health’s words, and each block’s ratio leading to its page', () => {
    const measured = renderHealthPage(health([], 3, SOME));

    expect(measured).toContain('<b>Estimates</b><p class="said">3 tasks closed added 1.2× the lines estimated</p>');
    expect(measured).toContain('<a class="lead" href="#/block/GET"><code>GET</code> 1.5×</a>');
    expect(measured).toContain('<code>&lt;img src=x onerror=alert(1)&gt;</code> 0.8×</a>');
    expect(measured).not.toContain('<img');
  });

  it('says so in one line when no closed task tells how the estimates held', () => {
    const none = '<b>Estimates</b><p class="calm">Nothing to compare: no closed task has both a size in lines and';

    expect(page).toContain(none);
    expect(page.match(/<b>Estimates<\/b>/g)).toHaveLength(1);
  });

  it('still gives the estimates of a plan all done, which is when every one of them is in', () => {
    expect(renderHealthPage(health([], 0, SOME))).toContain('3 tasks closed added 1.2× the lines estimated');
  });
});

describe('renderAlerts', () => {
  it('counts the notices in the header, and hides when there is none', () => {
    expect(renderAlerts(health([ON_TASK, ON_PLAN]))).toMatch(
      /aria-label="2 notices, on the Health page"[^>]*>.*2<\/a>$/,
    );
    expect(renderAlerts(health([ON_TASK]))).toContain('aria-label="1 notice, on the Health page"');
    expect(renderAlerts(health([]))).toContain(' hidden>');
  });

  it.each([
    ['an error', [ON_BLOCK, ON_TASK, BROKEN], 'is-error'],
    ['a health problem', [ON_BLOCK, ON_TASK], 'is-problem'],
    ['only check warnings', [ON_BLOCK], 'is-warning'],
  ])('is marked by its most serious notice: %s', (_, notices, kind) => {
    expect(renderAlerts(health(notices))).toContain(`<a class="alerts ${kind}"`);
  });
});

describe('renderCallouts', () => {
  it('draws each notice where it already is, with no lead, marked by which command says it', () => {
    const callouts = renderCallouts([ON_TASK, ON_BLOCK]);

    expect(callouts.match(/<div class="callout/g)).toHaveLength(2);
    expect(callouts).toContain('<div class="callout is-problem" role="note">');
    expect(callouts).toContain('<span class="ck">Check</span>');
    expect(callouts).not.toContain('class="lead"');
  });

  it('draws only an error with the warning sign: health advice and check notes get calmer icons', () => {
    const [, problem, warning, error] = renderCallouts([ON_TASK, ON_BLOCK, BROKEN]).split('<div class="callout');

    expect(error).toContain('<span class="ck">Error</span>');
    expect(error).toContain('<path d="M12 9v4"/>');
    expect(problem).toContain('<path d="M12 8v4"/>');
    expect(warning).toContain('<path d="M12 16v-4"/>');
  });
});
