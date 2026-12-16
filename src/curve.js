
'use strict';

const curveJs = require('curve25519-js');
const nodeCrypto = require('crypto');
// from: https://github.com/digitalbazaar/x25519-key-agreement-key-2019/blob/master/lib/crypto.js
const PUBLIC_KEY_DER_PREFIX = Buffer.from([
    48, 42, 48, 5, 6, 3, 43, 101, 110, 3, 33, 0
]);
  
const PRIVATE_KEY_DER_PREFIX = Buffer.from([
    48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 110, 4, 34, 4, 32
]);

const KEY_BUNDLE_TYPE = Buffer.from([5]);

const prefixKeyInPublicKey = function (pubKey) {
  return Buffer.concat([KEY_BUNDLE_TYPE, pubKey]);
};

function validatePrivKey(privKey) {
    if (privKey === undefined) {
        throw new Error("Undefined private key");
    }
    if (!(privKey instanceof Buffer)) {
        throw new Error(`Invalid private key type: ${privKey.constructor.name}`);
    }
    if (privKey.byteLength != 32) {
        throw new Error(`Incorrect private key length: ${privKey.byteLength}`);
    }
}

function scrubPubKeyFormat(pubKey) {
    if (!(pubKey instanceof Buffer)) {
        throw new Error(`Invalid public key type: ${pubKey.constructor.name}`);
    }
    if (pubKey === undefined || ((pubKey.byteLength != 33 || pubKey[0] != 5) && pubKey.byteLength != 32)) {
        throw new Error("Invalid public key");
    }
    if (pubKey.byteLength == 33) {
        return pubKey.slice(1);
    } else {
        console.error("WARNING: Expected pubkey of length 33, please report the ST and client that generated the pubkey");
        return pubKey;
    }
}

function unclampEd25519PrivateKey(clampedSk) {
    const unclampedSk = new Uint8Array(clampedSk);

    // Fix the first byte
    unclampedSk[0] |= 6; // Ensure last 3 bits match expected `110` pattern

    // Fix the last byte
    unclampedSk[31] |= 128; // Restore the highest bit
    unclampedSk[31] &= ~64; // Clear the second-highest bit

    return unclampedSk;
}

exports.getPublicFromPrivateKey = function(privKey) {
    const unclampedPK = unclampEd25519PrivateKey(privKey);
    const keyPair = curveJs.generateKeyPair(unclampedPK);
    return prefixKeyInPublicKey(Buffer.from(keyPair.public));
};

exports.generateKeyPair = function() {
    try {
        const {publicKey: publicDerBytes, privateKey: privateDerBytes} = nodeCrypto.generateKeyPairSync(
            'x25519',
            {
                publicKeyEncoding: { format: 'der', type: 'spki' },
                privateKeyEncoding: { format: 'der', type: 'pkcs8' }
            }
        );
        const pubKey = publicDerBytes.slice(PUBLIC_KEY_DER_PREFIX.length, PUBLIC_KEY_DER_PREFIX.length + 32);
    
        const privKey = privateDerBytes.slice(PRIVATE_KEY_DER_PREFIX.length, PRIVATE_KEY_DER_PREFIX.length + 32);
    
        return {
            pubKey: prefixKeyInPublicKey(pubKey),
            privKey
        };
    } catch(e) {
        const keyPair = curveJs.generateKeyPair(nodeCrypto.randomBytes(32));
        return {
            privKey: Buffer.from(keyPair.private),
            pubKey: prefixKeyInPublicKey(Buffer.from(keyPair.public)),
        };
    }
};

exports.calculateAgreement = function(pubKey, privKey) {
    pubKey = scrubPubKeyFormat(pubKey);
    validatePrivKey(privKey);
    if (!pubKey || pubKey.byteLength != 32) {
        throw new Error("Invalid public key");
    }

    if(typeof nodeCrypto.diffieHellman === 'function') {
        const nodePrivateKey = nodeCrypto.createPrivateKey({
            key: Buffer.concat([PRIVATE_KEY_DER_PREFIX, privKey]),
            format: 'der',
            type: 'pkcs8'
        });
        const nodePublicKey = nodeCrypto.createPublicKey({
            key: Buffer.concat([PUBLIC_KEY_DER_PREFIX, pubKey]),
            format: 'der',
            type: 'spki'
        });
        
        return nodeCrypto.diffieHellman({
            privateKey: nodePrivateKey,
            publicKey: nodePublicKey,
        });
    } else {
        const secret = curveJs.sharedKey(privKey, pubKey);
        return Buffer.from(secret);
    }
};

// ── Fast signature check ────────────────────────────────────────────────────
// XEdDSA signatures are Ed25519 signatures over the key y = (u - 1) / (u + 1);
// the sign bit of that key travels in the top bit of the signature. Node's
// built-in Ed25519 therefore checks them without any extra dependency.
// Only a positive result is used: whatever it rejects is decided by
// curve25519-js as before, so every result stays exactly the same.
const ED25519_PUBLIC_KEY_DER_PREFIX = Buffer.from([
    48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0
]);
const FIELD_PRIME = (1n << 255n) - 19n;
const ED25519_KEY_CACHE_MAX = 2000;
const ed25519KeyCache = new Map(); // public keys only

function invertFieldElement(value) {
    let result = 1n;
    for (let exponent = FIELD_PRIME - 2n; exponent; exponent >>= 1n) {
        if (exponent & 1n) {
            result = result * value % FIELD_PRIME;
        }
        value = value * value % FIELD_PRIME;
    }
    return result;
}

function ed25519PublicKey(pubKey, signBit) {
    const id = pubKey.toString('base64') + signBit;
    let key = ed25519KeyCache.get(id);
    if (!key) {
        const littleEndian = Buffer.from(pubKey);
        littleEndian[31] &= 127;
        const u = BigInt('0x' + littleEndian.reverse().toString('hex')) % FIELD_PRIME;
        const y = (u + FIELD_PRIME - 1n) * invertFieldElement((u + 1n) % FIELD_PRIME) % FIELD_PRIME;
        const encoded = Buffer.from(y.toString(16).padStart(64, '0'), 'hex').reverse();
        encoded[31] |= signBit;
        key = nodeCrypto.createPublicKey({
            key: Buffer.concat([ED25519_PUBLIC_KEY_DER_PREFIX, encoded]),
            format: 'der',
            type: 'spki'
        });
        if (ed25519KeyCache.size >= ED25519_KEY_CACHE_MAX) {
            ed25519KeyCache.delete(ed25519KeyCache.keys().next().value);
        }
        ed25519KeyCache.set(id, key);
    }
    return key;
}

function isValidEd25519(pubKey, msg, sig) {
    try {
        const signature = Buffer.from(sig);
        const signBit = signature[63] & 128;
        signature[63] &= 127;
        return nodeCrypto.verify(null, msg, ed25519PublicKey(pubKey, signBit), signature);
    } catch(e) {
        return false;
    }
}

// ── Fast signatures (1.1.0) ──────────────────────────────────────────────────
// src/fast-sign.js creates the same bytes as curve25519-js, about ten times
// faster (constant time, no new dependency). Before its first use it signs a
// fixed check with both ways; if they ever differ, or the fast way throws,
// curve25519-js is used as before. NEELEGIRLY_LIBSIGNAL_FAST_SIGN=0 switches
// the fast way off.
const fastSign = require('./fast-sign');
let fastSignState = process.env.NEELEGIRLY_LIBSIGNAL_FAST_SIGN === '0' ? 'off' : 'unchecked';

function fastSignUsable() {
    if (fastSignState === 'unchecked') {
        try {
            const key = nodeCrypto.createHash('sha256').update('neelegirly-libsignal-fast-sign-check').digest();
            const msg = Buffer.from('fast-sign self check 1.1.0');
            const same = Buffer.from(fastSign.sign(key, msg)).equals(Buffer.from(curveJs.sign(key, msg)));
            fastSignState = same ? 'on' : 'off';
            if (!same) {
                console.error('WARNING: @neelegirly/libsignal fast signatures differ from curve25519-js, using curve25519-js');
            }
        } catch(e) {
            fastSignState = 'off';
        }
    }
    return fastSignState === 'on';
}

exports.calculateSignature = function(privKey, message) {
    validatePrivKey(privKey);
    if (!message) {
        throw new Error("Invalid message");
    }
    // Only byte views (Buffer, Uint8Array): the fast way reads the bytes, curve25519-js
    // reads the elements, so a Uint16Array or a plain array would be signed differently.
    // Everything else keeps the old way and its exact result.
    if (message instanceof Uint8Array && fastSignUsable()) {
        try {
            return Buffer.from(fastSign.sign(privKey, message));
        } catch(e) {
            // same input, old way: errors and results stay as before
        }
    }
    return Buffer.from(curveJs.sign(privKey, message));
};

/** 'on', 'off' or 'unchecked' (before the first signature); for tests and diagnosis */
exports.fastSignState = function() {
    return fastSignState;
};

exports.verifySignature = function(pubKey, msg, sig, isInit) {
    pubKey = scrubPubKeyFormat(pubKey);
    if (!pubKey || pubKey.byteLength != 32) {
        throw new Error("Invalid public key");
    }
    if (!msg) {
        throw new Error("Invalid message");
    }
    if (!sig || sig.byteLength != 64) {
        throw new Error("Invalid signature");
    }
    return isInit ? true : isValidEd25519(pubKey, msg, sig) || curveJs.verify(pubKey, msg, sig);
};