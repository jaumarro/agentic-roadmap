import { warnRoadmap } from './check.service.ts';
import { measureEstimates, type Estimates } from './health.estimates.service.ts';
import { describeHealthProblem, measureHealth, type HealthProblem } from './health.service.ts';
import type { Roadmap } from './roadmap.model.ts';

/**
 * Something the plan's reader should know, in the words `health` or `check` say it in, with the task or the block it is
 * about when it names one. A problem is from `health`; a warning is one of `check`'s, which does not fail it; an error
 * is one `check` refuses the plan for, so a plan with one is not drawn and only its errors are shown.
 */
export type ViewNotice = {
  kind: 'error' | 'problem' | 'warning';
  text: string;
  task: string | null;
  block: string | null;
};

/** What `health` and `check` say of the plan, as the viewer shows it: the shape in figures, then the notices. */
export type ViewHealth = {
  tasksLeft: number;
  workLeft: number;
  criticalPath: { lines: number; tasks: string[] };
  parallelism: number;
  width: number;
  readyNow: number;
  /** The closed tasks' estimates against the lines their commits added; no ratio with no task to tell by. */
  estimates: Estimates;
  /** Problems first, worst first, then warnings. */
  notices: ViewNotice[];
};

function readProblemTask(problem: HealthProblem): string | null {
  switch (problem.kind) {
    case 'oversized':
    case 'bottleneck':
      return problem.task;
    case 'redundant':
    case 'backward':
      return problem.requirements[0]?.id ?? null;
    case 'queue':
      return null;
  }
  return problem satisfies never;
}

/**
 * What health and check say of `roadmap`, which is sound: an unsound plan is refused before it is drawn. `added` is the
 * lines each closing commit added, by sha, which the estimates are told by; outside a repo it holds none.
 */
export function readViewHealth(roadmap: Roadmap, added: Map<string, number> = new Map()): ViewHealth {
  const health = measureHealth(roadmap);
  const blockOf = new Map(roadmap.blocks.flatMap((block) => block.tasks.map((task) => [task.id, block.code])));
  const codes = new Set(roadmap.blocks.map((block) => block.code));
  const place = (task: string | null, block: string | null) => ({
    task,
    block: block ?? blockOf.get(task ?? '') ?? null,
  });

  const problems = health.problems.map((problem): ViewNotice => {
    return { kind: 'problem', text: describeHealthProblem(problem), ...place(readProblemTask(problem), null) };
  });
  // A warning is a sentence, not data: the first task or block it names is what it is about.
  const warnings = warnRoadmap(roadmap).map((text): ViewNotice => {
    const words = text.split(/[\s,]+/);
    const task = words.find((word) => blockOf.has(word)) ?? null;
    const block = words.find((word) => codes.has(word)) ?? null;
    return { kind: 'warning', text, ...place(task, task === null ? block : null) };
  });

  return {
    tasksLeft: health.tasksLeft,
    workLeft: health.workLeft,
    criticalPath: health.criticalPath,
    parallelism: health.parallelism,
    width: health.width,
    readyNow: health.readyNow,
    estimates: measureEstimates(roadmap, added),
    notices: [...problems, ...warnings],
  };
}
