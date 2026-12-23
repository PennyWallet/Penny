/**
 * R5.08: core's createPasskeyWallet().revokeDevice() removes a device rule on testnet, signed by the spike
 * wallet's soft passkey (the PWA does the same with the real passkey). Afterwards that device's key can no
 * longer pay: run /pay in the PWA with that key to see the payment refused.
 *
 * Run: pnpm --filter @penny/scripts exec tsx spike/13-revoke.ts <device id> <rule id> <G… public key>
 */
import { createPasskeyWallet, type DeviceKey, type KeyStore } from '@penny/core';
import { evidence, KIT, keypair, loadState, USDC_SAC } from './lib/common.js';
import { makeKit } from './lib/kit.js';

const [deviceId, ruleIdRaw, publicKey] = process.argv.slice(2);
if (deviceId === undefined || ruleIdRaw === undefined || publicKey === undefined) {
  throw new Error('usage: 13-revoke.ts <device id> <rule id> <G… public key>');
}
const state = loadState();
if (!state.contractId || !state.kitCredentials) throw new Error('run 02-wallet.ts and 06-webcrypto.ts first');
const contractId = String(state.contractId);

const { kit } = await makeKit(state, { relayer: false, deployer: keypair(state, 'funder') });
await kit.connectWallet({ contractId, credentialId: String(state.credentialId) });

// Local records as the PWA keeps them; the private key lives in the browser, so there is nothing to delete here.
const devices: DeviceKey[] = [
  {
    id: deviceId,
    walletId: contractId,
    contextRuleId: Number(ruleIdRaw),
    publicKey,
    surface: 'web',
    label: 'R5.06 browser key',
    capPerPeriod: 10_000_000n,
    periodSeconds: 86_400,
    siteBudgetPerDay: 10_000_000n,
    revoked: false,
    createdAt: Date.now(),
  },
];
const keyStore: KeyStore = {
  generate: () => Promise.reject(new Error('not used')),
  sign: () => Promise.reject(new Error('not used')),
  remove: () => Promise.resolve(),
};
const wallet = createPasskeyWallet({
  kit,
  keyStore,
  store: {
    wallet: {
      get: () => Promise.resolve({ contractId, network: 'stellar:testnet', label: 'spike wallet', createdAt: 0 }),
      set: () => Promise.resolve(),
    },
    devices: {
      list: () => Promise.resolve(devices),
      put: (d) => {
        devices[0] = d;
        return Promise.resolve();
      },
    },
  },
  config: { usdcSac: USDC_SAC, ed25519Verifier: KIT.ed25519Verifier, spendingLimitPolicy: KIT.spendingLimitPolicy },
  now: () => Date.now(),
});
const { device, tx } = await wallet.revokeDevice(deviceId);
evidence('R5.08', { wallet: contractId, revokedRule: device.contextRuleId, revoked: device.revoked, tx });
console.log(JSON.stringify({ revoked: device.revoked, ruleId: device.contextRuleId, tx }));
