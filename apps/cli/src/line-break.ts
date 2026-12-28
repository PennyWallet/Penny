/**
 * Puts our own message on a line of its own after a page that doesn't end with a line break, as most HTML doesn't.
 * Only for a person at a terminal: a pipe or a file gets exactly the bytes that were bought.
 *
 * Roadmap: R9.79
 */
const LINE_FEED = 0x0a;

/** What to print after the content: a line break or nothing. */
export function lineBreakAfter(content: Uint8Array, atTerminal: boolean): string {
  return atTerminal && content.length > 0 && content.at(-1) !== LINE_FEED ? '\n' : '';
}
