import { editBlocks, findTaskNode } from './block.edit.writer.ts';
import { describeProblems } from './check.service.ts';
import { RoadmapError, type Roadmap, type Task } from './roadmap.model.ts';
import { decideDrop, describeDropRefusal } from './task.drop.policy.ts';

export type Dropped = { task: Task; block: string };

function planWithout(roadmap: Roadmap, id: string): Roadmap {
  const keep = (task: Task) => task.id !== id;
  return { ...roadmap, blocks: roadmap.blocks.map((block) => ({ ...block, tasks: block.tasks.filter(keep) })) };
}

/**
 * Removes task `id` from its block's file, keeping the rest of the file's comments and layout; the task as it was and
 * its block. One the plan still needs is refused with the reason, and the plan is checked without it before anything
 * is written.
 */
export function dropTask(root: string, roadmap: Roadmap, id: string): Dropped {
  const decision = decideDrop(roadmap, id);
  if (!decision.drop) throw new RoadmapError(describeDropRefusal(decision.why));
  const { task, block } = decision;
  const problems = describeProblems(planWithout(roadmap, id));
  if (problems.length > 0) throw new RoadmapError(`Not dropped: ${problems.join('; ')}.`);
  editBlocks(root, [block], (blocks) => {
    const open = blocks.get(block);
    if (open === undefined) return;
    const node = findTaskNode(open, id);
    open.tasks.items.splice(open.tasks.items.indexOf(node), 1);
  });
  return { task, block };
}
