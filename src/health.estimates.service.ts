import type { Roadmap, Task } from './roadmap.model.ts';

/** How far estimates fell from the work: `ratio` is lines added over lines estimated, null with no task to tell by. */
export type Estimate = { tasks: number; estimated: number; added: number; ratio: number | null };

export type Estimates = Estimate & { blocks: (Estimate & { block: string })[] };

function measure(tasks: Task[], added: Map<string, number>): Estimate {
  const measured = tasks.flatMap((task) => {
    const lines = task.commit === undefined ? undefined : added.get(task.commit);
    return typeof task.lines === 'number' && lines !== undefined ? [{ estimated: task.lines, added: lines }] : [];
  });
  const estimated = measured.reduce((sum, each) => sum + each.estimated, 0);
  const total = measured.reduce((sum, each) => sum + each.added, 0);
  const ratio = estimated === 0 ? null : Math.round((total / estimated) * 100) / 100;
  return { tasks: measured.length, estimated, added: total, ratio };
}

/**
 * Each closed task's estimate against the lines its commit added, as `added` gives them by sha, over the plan and by
 * block. A task sized `doc`, or closed with a commit `added` does not hold, tells nothing and is left out, as is a
 * block with no task left to tell by.
 */
export function measureEstimates(roadmap: Roadmap, added: Map<string, number>): Estimates {
  const blocks = roadmap.blocks
    .map((block) => ({ block: block.code, ...measure(block.tasks, added) }))
    .filter((block) => block.tasks > 0);
  const all = roadmap.blocks.flatMap((block) => block.tasks);
  return { ...measure(all, added), blocks };
}
