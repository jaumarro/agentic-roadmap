import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { renderDocument } from './block.layout.service.ts';
import { describeProblems } from './check.service.ts';
import { CONFIG_FILE, ROADMAP_DIR, RoadmapError, type Roadmap } from './roadmap.model.ts';
import { readCode } from './roadmap.repository.ts';
import { writeInside } from './safe-write.adapter.ts';

/**
 * Writes `focus` into roadmap.yaml, keeping its comments; an empty focus removes the key. The plan is checked with the
 * new focus first, so a focus naming no block or task is never written, and an unsound one already there can be fixed.
 */
export function setFocus(root: string, roadmap: Roadmap, focus: string[]): void {
  const problems = describeProblems({ ...roadmap, focus });
  if (problems.length > 0)
    throw new RoadmapError(`The focus would leave the plan unsound:\n  ${problems.join('\n  ')}`);
  const name = `${ROADMAP_DIR}/${CONFIG_FILE}`;
  const path = join(root, name);
  try {
    const source = readFileSync(path, 'utf8');
    const doc = parseDocument(source);
    if (focus.length === 0) {
      doc.delete('focus');
    } else {
      const node = doc.createNode(focus);
      node.flow = true;
      doc.set('focus', node);
    }
    writeInside(root, name, renderDocument(doc, source));
  } catch (error) {
    if (error instanceof RoadmapError) throw error;
    throw new RoadmapError(`Could not write ${name}: ${readCode(error)}.`);
  }
}
