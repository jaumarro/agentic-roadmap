import { describe, expect, it } from 'vitest';
import type { ViewHealth, ViewNotice } from './view.health.service.ts';
import { renderAlerts, renderCallouts, renderHealthPage } from './view.health.view.ts';

const HOSTILE = '<img src=x onerror=alert(1)>';
const ON_TASK: ViewNotice = { kind: 'problem', text: 'GET.2 is too big', task: 'GET.2', block: 'GET' };
const ON_BLOCK: ViewNotice = { kind: 'warning', text: `the focus names ${HOSTILE}`, task: null, block: 'GET' };
const ON_PLAN: ViewNotice = { kind: 'problem', text: 'The plan is a queue', task: null, block: null };

function health(notices: ViewNotice[], tasksLeft = 3): ViewHealth {
  const criticalPath = { lines: 410, tasks: ['GET.1', 'GET.2'] };
  return { tasksLeft, workLeft: 420, criticalPath, parallelism: 1.024, width: 2, readyNow: 1, notices };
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
});

describe('renderAlerts', () => {
  it('counts the notices in the header, and hides when there is none', () => {
    expect(renderAlerts(health([ON_TASK, ON_PLAN]))).toMatch(
      /aria-label="2 notices, on the Health page"[^>]*>.*2<\/a>$/,
    );
    expect(renderAlerts(health([ON_TASK]))).toContain('aria-label="1 notice, on the Health page"');
    expect(renderAlerts(health([]))).toContain(' hidden>');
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
});
