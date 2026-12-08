import { parse } from 'yaml';
import type { Roadmap } from './roadmap.model.ts';

function readNumber(id: string, code: string): number | null {
  const match = new RegExp(`^${code}\\.(\\d+)$`).exec(id);
  return match?.[1] === undefined ? null : Number(match[1]);
}

/** The task ids a block file's text holds; none when it does not read. */
function readIds(text: string): string[] {
  try {
    const content: unknown = parse(text);
    if (typeof content !== 'object' || content === null || !('tasks' in content) || !Array.isArray(content.tasks)) {
      return [];
    }
    return content.tasks.flatMap((task: unknown) =>
      typeof task === 'object' && task !== null && 'id' in task && typeof task.id === 'string' ? [task.id] : [],
    );
  } catch {
    return [];
  }
}

/** The ids on the lines of `text` that give a task its id: what a block's history holds, which is no file to parse. */
function readLineIds(text: string): string[] {
  return [...text.matchAll(/^\s*(?:-\s+)?id:\s*['"]?([^\s'"]+)/gm)].flatMap((match) => match[1] ?? []);
}

/**
 * The next free id in block `code`: one past the highest number here, on any branch, or ever written to the block, as
 * `taken` holds them: the block's file elsewhere, or lines its history added. Two sessions adding on their own branches
 * never give out the same one, and the id of a task since deleted does not come back.
 */
export function readNextId(roadmap: Roadmap, code: string, taken: string[]): string {
  const here = roadmap.blocks.filter((block) => block.code === code).flatMap((block) => block.tasks.map((t) => t.id));
  const elsewhere = taken.flatMap((text) => [...readIds(text), ...readLineIds(text)]);
  const numbers = [...here, ...elsewhere].flatMap((id) => {
    const number = readNumber(id, code);
    return number === null ? [] : [number];
  });
  return `${code}.${Math.max(0, ...numbers) + 1}`;
}
