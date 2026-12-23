import { describe, expect, it } from 'vitest';
import { contractExists } from './contract-exists.js';

const failing = (e: unknown) => ({
  getContractData: () => Promise.reject(e as Error),
});

describe('contractExists', () => {
  it("is false only for the SDK's not-found answer", async () => {
    expect(
      await contractExists(failing({ code: 404, message: 'Contract data not found' }), 'C'),
    ).toBe(false);
  });
  it('passes a network failure on instead of calling the contract missing', async () => {
    await expect(contractExists(failing(new Error('fetch failed')), 'C')).rejects.toThrow(
      'fetch failed',
    );
  });
});
