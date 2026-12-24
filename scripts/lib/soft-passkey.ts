/**
 * A software WebAuthn authenticator for the spike, plugged into the kit's `webAuthn` option
 * (documented "for testing"). It runs the kit's real passkey code path: real P-256 keys,
 * real clientDataJSON/authenticatorData, verified on-chain by the real WebAuthn verifier.
 * The PWA uses the browser's navigator.credentials instead. Used by `scripts/integration.ts` (R7.02), which
 * cannot press a real passkey prompt; a copy of the spike's authenticator, so the spike can be deleted.
 */
import { createHash, webcrypto } from 'node:crypto';

const subtle = webcrypto.subtle;

const b64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');
const fromB64url = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'base64url'));

/** WebCrypto returns ECDSA signatures as r||s (IEEE P1363); WebAuthn uses DER. */
function p1363ToDer(sig: Uint8Array): Uint8Array {
  const encodeInt = (bytes: Uint8Array): Uint8Array => {
    let i = 0;
    while (i < bytes.length - 1 && bytes[i] === 0) i++;
    let v = bytes.subarray(i);
    if ((v[0] ?? 0) & 0x80) v = Uint8Array.from([0, ...v]);
    return Uint8Array.from([0x02, v.length, ...v]);
  };
  const r = encodeInt(sig.subarray(0, 32));
  const s = encodeInt(sig.subarray(32, 64));
  return Uint8Array.from([0x30, r.length + s.length, ...r, ...s]);
}

export interface SoftPasskeyState {
  credentialId: string;
  /** PKCS#8, base64. Throwaway testnet key, kept only in the git-ignored spike state. */
  privateKeyPkcs8: string;
  publicKeyRaw: string;
}

export class SoftPasskey {
  private signCount = 0;
  /** Every passkey made here, like a real password manager; `state` is the newest. */
  private readonly all = new Map<string, SoftPasskeyState>();
  constructor(
    private readonly origin: string,
    private state: SoftPasskeyState | null = null,
  ) {
    if (state) this.all.set(state.credentialId, state);
  }

  exportState(): SoftPasskeyState | null {
    return this.state;
  }

  private authenticatorData(rpId: string, attested: boolean): Uint8Array {
    const rpIdHash = createHash('sha256').update(rpId).digest();
    // UP (0x01) + UV (0x04); AT (0x40) only on registration, but the kit reads the key from `publicKey`.
    const flags = 0x05 | (attested ? 0x40 : 0);
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++this.signCount);
    return Uint8Array.from([...rpIdHash, flags, ...count]);
  }

  readonly api = {
    startRegistration: async (opts: {
      optionsJSON: { challenge: string; rp: { id?: string } };
    }) => {
      const pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
        'sign',
        'verify',
      ])) as webcrypto.CryptoKeyPair;
      const raw = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
      const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', pair.privateKey));
      const credentialId = b64url(webcrypto.getRandomValues(new Uint8Array(16)));
      this.state = {
        credentialId,
        privateKeyPkcs8: Buffer.from(pkcs8).toString('base64'),
        publicKeyRaw: Buffer.from(raw).toString('base64'),
      };
      this.all.set(credentialId, this.state);
      const clientData = Buffer.from(
        JSON.stringify({
          type: 'webauthn.create',
          challenge: opts.optionsJSON.challenge,
          origin: this.origin,
        }),
      );
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key' as const,
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientData),
          attestationObject: '',
          authenticatorData: b64url(
            this.authenticatorData(opts.optionsJSON.rp.id ?? 'localhost', true),
          ),
          publicKey: b64url(raw),
          publicKeyAlgorithm: -7,
          transports: ['internal'],
        },
      };
    },
    startAuthentication: async (opts: {
      optionsJSON: { challenge: string; rpId?: string; allowCredentials?: { id: string }[] };
    }) => {
      // The one asked for; otherwise the first one made, as a person would pick their usual passkey.
      const wanted = opts.optionsJSON.allowCredentials?.[0]?.id;
      const state = wanted === undefined ? [...this.all.values()][0] : this.all.get(wanted);
      if (!state) throw new Error('soft passkey: no such credential');
      const key = await subtle.importKey(
        'pkcs8',
        Buffer.from(state.privateKeyPkcs8, 'base64'),
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign'],
      );
      const authData = this.authenticatorData(opts.optionsJSON.rpId ?? 'localhost', false);
      const clientData = Buffer.from(
        JSON.stringify({
          type: 'webauthn.get',
          challenge: opts.optionsJSON.challenge,
          origin: this.origin,
        }),
      );
      const clientHash = createHash('sha256').update(clientData).digest();
      const sig = new Uint8Array(
        await subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          key,
          Buffer.concat([authData, clientHash]),
        ),
      );
      return {
        id: state.credentialId,
        rawId: state.credentialId,
        type: 'public-key' as const,
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientData),
          authenticatorData: b64url(authData),
          signature: b64url(p1363ToDer(sig)),
          userHandle: '',
        },
      };
    },
  };
}

export { fromB64url };
