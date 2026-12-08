import { type Document, parseDocument, Scalar, visit } from 'yaml';

function listFolded(doc: Document): Scalar[] {
  const found: Scalar[] = [];
  visit(doc, {
    Scalar(_, node) {
      if (node.type === Scalar.BLOCK_FOLDED) found.push(node);
    },
  });
  return found;
}

function readData(text: string): string {
  return JSON.stringify(parseDocument(text).toJS());
}

/**
 * `text` with each folded scalar `doc` still holds from `source` written as `source` had it: the library joins a
 * folded scalar's lines into one. Left as `text` when the two do not pair up, or when the result would read as other
 * data, as where the library also moved the indentation.
 */
function keepFolded(doc: Document, source: string, text: string): string {
  const before = listFolded(doc);
  const after = listFolded(parseDocument(text));
  if (before.length !== after.length) return text;
  let kept = text;
  for (let at = after.length - 1; at >= 0; at--) {
    const from = before[at]?.range;
    const to = after[at]?.range;
    if (from === undefined || from === null || to === undefined || to === null) continue;
    // `source` is the value as read: a scalar changed since has nothing of the file's to keep.
    if (before[at]?.value !== before[at]?.source) continue;
    const original = source.slice(from[0], from[1]).replaceAll('\r\n', '\n');
    kept = `${kept.slice(0, to[0])}${original}${kept.slice(to[1])}`;
  }
  return readData(kept) === readData(text) ? kept : text;
}

/**
 * `doc`, read from `source` and since changed, as the text of its file: comments and layout as the library keeps them,
 * and on top the two things it drops, the lines of a folded scalar and Windows line endings.
 */
export function renderDocument(doc: Document, source: string): string {
  const text = keepFolded(doc, source, doc.toString({ lineWidth: 0, flowCollectionPadding: false }));
  return source.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text;
}
