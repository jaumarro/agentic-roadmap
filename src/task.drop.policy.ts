import type { Roadmap, Task } from './roadmap.model.ts';

/** Why a task stays in the plan. */
export type DropRefusal =
  | { kind: 'unknown'; id: string }
  | { kind: 'done'; id: string; commit: string }
  | { kind: 'required'; id: string; by: string[] }
  | { kind: 'focused'; id: string };

export type DropDecision = { drop: true; task: Task; block: string } | { drop: false; why: DropRefusal };

/**
 * Whether task `id` may leave the plan: only one left to do that nothing requires and the focus does not name, so the
 * plan is as sound without it. A done task is the record of its commit, and stays.
 */
export function decideDrop(roadmap: Roadmap, id: string): DropDecision {
  const block = roadmap.blocks.find((each) => each.tasks.some((task) => task.id === id));
  const task = block?.tasks.find((each) => each.id === id);
  if (block === undefined || task === undefined) return { drop: false, why: { kind: 'unknown', id } };
  if (task.commit !== undefined) return { drop: false, why: { kind: 'done', id, commit: task.commit } };
  const by = roadmap.blocks
    .flatMap((each) => each.tasks)
    .filter((each) => each.requires.includes(id))
    .map((each) => each.id);
  if (by.length > 0) return { drop: false, why: { kind: 'required', id, by } };
  if ((roadmap.focus ?? []).includes(id)) return { drop: false, why: { kind: 'focused', id } };
  return { drop: true, task, block: block.code };
}

/** A refusal in words a person can act on. */
export function describeDropRefusal(why: DropRefusal): string {
  switch (why.kind) {
    case 'unknown':
      return `No task ${why.id} in this roadmap.`;
    case 'done':
      return `${why.id} is done with ${why.commit}: only a task left to do drops.`;
    case 'required':
      return `${why.id} is required by ${why.by.join(', ')}: drop that requirement first, with requires <ID> --drop ${why.id}.`;
    case 'focused':
      return `The focus names ${why.id}: set it again with focus, or focus --clear, then drop it.`;
  }
  return why satisfies never;
}
