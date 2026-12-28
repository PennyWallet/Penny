import { describe, expect, it } from 'vitest';
import { lineBreakAfter } from './line-break.js';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('lineBreakAfter (R9.79)', () => {
  it('starts our message on a new line after a page that ends without one', () => {
    expect(lineBreakAfter(bytes('</html>'), true)).toBe('\n');
  });

  it('adds nothing when the page already ends with a line break, or is empty', () => {
    expect(lineBreakAfter(bytes('a,b\n'), true)).toBe('');
    expect(lineBreakAfter(bytes(''), true)).toBe('');
  });

  it('never changes what a pipe or a file receives', () => {
    expect(lineBreakAfter(bytes('</html>'), false)).toBe('');
  });
});
