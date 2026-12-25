/** The pairing hint must name the site the user is on: a bare `login` would pair with the live one. */
import { describe, expect, it } from 'vitest';
import { loadConfig, loginCommand } from './config.js';

describe('loginCommand', () => {
  it('keeps --local, so the hint pairs with the same site as the command that failed', () => {
    expect(loginCommand(true)).toBe('stellar-pay --local login');
    expect(loginCommand(false)).toBe('stellar-pay login');
    expect(loadConfig({}, true).pwaOrigin).toBe('http://localhost:5173');
    expect(loadConfig({}, false).pwaOrigin).toMatch(/^https:/);
  });
});
