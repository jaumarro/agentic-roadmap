import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isSeq, parseDocument, stringify } from 'yaml';
import { renderDocument } from './block.layout.service.ts';
import {
  BLOCK_CODE,
  InvalidPlan,
  readBlock,
  type Roadmap,
  CONFIG_FILE,
  ROADMAP_DIR,
  RoadmapError,
} from './roadmap.model.ts';
import { readCode } from './roadmap.repository.ts';
import { fitBlocksList } from './block.merge.service.ts';
import { writeInside } from './safe-write.adapter.ts';

/**
 * Starts block `code` with no tasks: its file, then its code at the end of roadmap.yaml's blocks. The config is written
 * last, as it is what makes the file a block: a write that fails leaves no block half made.
 */
export function addBlock(
  root: string,
  roadmap: Roadmap,
  code: string,
  name: string,
  readOthers: () => string[],
): string {
  if (!BLOCK_CODE.test(code)) throw new RoadmapError(`${code} is no block code: capital letters and digits, as ABC.`);
  // On a file system that ignores case, its file would be roadmap.yaml itself.
  if (`${code.toLowerCase()}.yaml` === CONFIG_FILE) throw new RoadmapError(`${code} is reserved: pick another code.`);
  if (roadmap.blocks.some((block) => block.code === code)) throw new RoadmapError(`The plan already has ${code}.`);
  const file = `${ROADMAP_DIR}/${code}.yaml`;
  if (existsSync(join(root, file))) throw new RoadmapError(`${file} already exists; add ${code} to roadmap.yaml.`);
  if (readOthers().length > 0) {
    throw new RoadmapError(`Another branch or worktree already started ${code}: pick another code, or merge it first.`);
  }
  if (name.trim() === '') throw new RoadmapError("Say the block's name: add-block <CODE> <NAME>.");
  try {
    readBlock({ name, tasks: [] });
  } catch (error) {
    if (error instanceof InvalidPlan) throw new RoadmapError(`The name ${error.message}.`);
    throw error;
  }
  try {
    writeInside(root, file, stringify({ name, tasks: [] }));
  } catch (error) {
    throw readWriteError(file, error);
  }
  const configName = `${ROADMAP_DIR}/${CONFIG_FILE}`;
  const config = join(root, configName);
  try {
    const source = readFileSync(config, 'utf8');
    const doc = parseDocument(source);
    const blocks = doc.get('blocks');
    if (!isSeq(blocks)) throw new RoadmapError(`${configName} has no blocks list to add to.`);
    blocks.items.push(doc.createNode(code));
    fitBlocksList(blocks);
    writeInside(root, configName, renderDocument(doc, source));
  } catch (error) {
    rmSync(join(root, file));
    throw readWriteError(configName, error);
  }
  return file;
}

/**
 * Starts block `code` as addBlock does, and hands back how to take it out again, for a caller whose next step may be
 * refused: the block's file goes and roadmap.yaml reads as it did.
 */
export function addBlockUndoably(
  root: string,
  roadmap: Roadmap,
  code: string,
  name: string,
  readOthers: () => string[],
): () => void {
  const configName = `${ROADMAP_DIR}/${CONFIG_FILE}`;
  const before = readFileSync(join(root, configName), 'utf8');
  const file = addBlock(root, roadmap, code, name, readOthers);
  return () => {
    rmSync(join(root, file));
    writeInside(root, configName, before);
  };
}

function readWriteError(name: string, error: unknown): RoadmapError {
  return error instanceof RoadmapError ? error : new RoadmapError(`Could not write ${name}: ${readCode(error)}.`);
}
