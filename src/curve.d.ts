export interface KeyPairType {
  pubKey: Buffer;
  privKey: Buffer;
}

export function generateKeyPair(): KeyPairType;

export function getPublicFromPrivateKey(privateKey: Uint8Array): Buffer;

export function calculateAgreement(
  publicKey: Uint8Array,
  privateKey: Uint8Array
): Uint8Array;

export function calculateSignature(
  privateKey: Uint8Array,
  message: Uint8Array
): Uint8Array;

/** Which signing way is active: 'on' (fast, since 1.1.0), 'off' (curve25519-js) or 'unchecked' (before the first signature) */
export function fastSignState(): 'on' | 'off' | 'unchecked';

export function verifySignature(
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
  isInit?: boolean
): boolean;
