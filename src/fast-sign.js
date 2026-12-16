'use strict';

// ── Fast curve25519 signatures (libsignal 1.1.0) ───────────────────────────
//
// Creates exactly the same signatures as curve25519-js `sign(privKey, msg)`
// (deterministic, no random suffix), bit for bit, in about a tenth of the time.
//
// Where the time goes in curve25519-js: every signature computes two scalar
// multiplications of the base point with a generic 256-step ladder. Here:
//   * the base point uses a precomputed table (64 windows x 8 multiples, signed
//     4-bit digits, built once on first use, about 260 KiB);
//   * the public Edwards key A of a private key is remembered (only public
//     values are kept; the cache key is an HMAC with a per-process secret);
//   * SHA-512 comes from Node's crypto instead of JavaScript.
//
// Constant time: as in TweetNaCl, there are no branches and no table indices
// that depend on secret data. Table entries are chosen by scanning all eight
// with masks, the sign of a digit is applied with masks as well.
//
// Field arithmetic, point addition, packing and reduction modulo L follow
// TweetNaCl-js (public domain; ported by Dmitry Chestnykh and Devi Mandiri) as
// contained in curve25519-js 0.0.4 (MIT, Copyright (c) 2019 Smart Guide Pty Ltd),
// rewritten here; the window table and the digit recoding are our own code.
// See NOTICE.

const nodeCrypto = require('crypto');

const gf = (init) => {
    const r = new Float64Array(16);
    if (init) {
        for (let i = 0; i < init.length; i++) {
            r[i] = init[i];
        }
    }
    return r;
};
const gf0 = gf();
const gf1 = gf([1]);
const D2 = gf([0xf159, 0x26b2, 0x9b94, 0xebd6, 0xb156, 0x8283, 0x149a, 0x00e0, 0xd130, 0xeef3, 0x80f2, 0x198e, 0xfce7, 0x56df, 0xd9dc, 0x2406]);
const X = gf([0xd51a, 0x8f25, 0x2d60, 0xc956, 0xa7b2, 0x9525, 0xc760, 0x692c, 0xdc5c, 0xfdd6, 0xe231, 0xc0a4, 0x53fe, 0xcd6e, 0x36d3, 0x2169]);
const Y = gf([0x6658, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666]);
const L = new Float64Array([0xed, 0xd3, 0xf5, 0x5c, 0x1a, 0x63, 0x12, 0x58, 0xd6, 0x9c, 0xf7, 0xa2, 0xde, 0xf9, 0xde, 0x14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x10]);

function car25519(o) {
    let c = 1;
    for (let i = 0; i < 16; i++) {
        const v = o[i] + c + 65535;
        c = Math.floor(v / 65536);
        o[i] = v - c * 65536;
    }
    o[0] += c - 1 + 37 * (c - 1);
}

/** constant time: swaps p and q if b is 1 */
function sel25519(p, q, b) {
    const c = ~(b - 1);
    for (let i = 0; i < 16; i++) {
        const t = c & (p[i] ^ q[i]);
        p[i] ^= t;
        q[i] ^= t;
    }
}

/** constant time: p = q if b is 1 */
function cmov25519(p, q, b) {
    const c = -b;
    for (let i = 0; i < 16; i++) {
        p[i] ^= c & (p[i] ^ q[i]);
    }
}

function pack25519(o, n) {
    const m = gf();
    const t = gf();
    for (let i = 0; i < 16; i++) {
        t[i] = n[i];
    }
    car25519(t);
    car25519(t);
    car25519(t);
    for (let j = 0; j < 2; j++) {
        m[0] = t[0] - 0xffed;
        for (let i = 1; i < 15; i++) {
            m[i] = t[i] - 0xffff - ((m[i - 1] >> 16) & 1);
            m[i - 1] &= 0xffff;
        }
        m[15] = t[15] - 0x7fff - ((m[14] >> 16) & 1);
        const b = (m[15] >> 16) & 1;
        m[14] &= 0xffff;
        sel25519(t, m, 1 - b);
    }
    for (let i = 0; i < 16; i++) {
        o[2 * i] = t[i] & 0xff;
        o[2 * i + 1] = t[i] >> 8;
    }
}

function par25519(a) {
    const d = new Uint8Array(32);
    pack25519(d, a);
    return d[0] & 1;
}

function A(o, a, b) {
    for (let i = 0; i < 16; i++) {
        o[i] = a[i] + b[i];
    }
}

function Z(o, a, b) {
    for (let i = 0; i < 16; i++) {
        o[i] = a[i] - b[i];
    }
}

const mulScratch = new Float64Array(31);
function M(o, a, b) {
    const t = mulScratch;
    t.fill(0);
    for (let i = 0; i < 16; i++) {
        const v = a[i];
        for (let j = 0; j < 16; j++) {
            t[i + j] += v * b[j];
        }
    }
    for (let i = 0; i < 15; i++) {
        t[i] += 38 * t[i + 16];
    }
    for (let i = 0; i < 16; i++) {
        o[i] = t[i];
    }
    car25519(o);
    car25519(o);
}

function inv25519(o, i) {
    const c = gf();
    for (let a = 0; a < 16; a++) {
        c[a] = i[a];
    }
    for (let a = 253; a >= 0; a--) {
        M(c, c, c);
        if (a !== 2 && a !== 4) {
            M(c, c, i);
        }
    }
    for (let a = 0; a < 16; a++) {
        o[a] = c[a];
    }
}

/** p = p + q (extended coordinates, complete for Ed25519) */
function add(p, q) {
    const a = gf(), b = gf(), c = gf(), d = gf(), e = gf(), f = gf(), g = gf(), h = gf(), t = gf();
    Z(a, p[1], p[0]);
    Z(t, q[1], q[0]);
    M(a, a, t);
    A(b, p[0], p[1]);
    A(t, q[0], q[1]);
    M(b, b, t);
    M(c, p[3], q[3]);
    M(c, c, D2);
    M(d, p[2], q[2]);
    A(d, d, d);
    Z(e, b, a);
    Z(f, d, c);
    A(g, d, c);
    A(h, b, a);
    M(p[0], e, f);
    M(p[1], h, g);
    M(p[2], g, f);
    M(p[3], e, h);
}

function pack(r, p) {
    const tx = gf(), ty = gf(), zi = gf();
    inv25519(zi, p[2]);
    M(tx, p[0], zi);
    M(ty, p[1], zi);
    pack25519(r, ty);
    r[31] ^= par25519(tx) << 7;
}

function modL(r, x) {
    let carry, i, j, k;
    for (i = 63; i >= 32; --i) {
        carry = 0;
        for (j = i - 32, k = i - 12; j < k; ++j) {
            x[j] += carry - 16 * x[i] * L[j - (i - 32)];
            carry = (x[j] + 128) >> 8;
            x[j] -= carry * 256;
        }
        x[j] += carry;
        x[i] = 0;
    }
    carry = 0;
    for (j = 0; j < 32; j++) {
        x[j] += carry - (x[31] >> 4) * L[j];
        carry = x[j] >> 8;
        x[j] &= 255;
    }
    for (j = 0; j < 32; j++) {
        x[j] -= carry * L[j];
    }
    for (i = 0; i < 32; i++) {
        x[i + 1] += x[i] >> 8;
        r[i] = x[i] & 255;
    }
}

/** 64 hash bytes -> 32 bytes modulo L */
function reduce64(hash) {
    const x = new Float64Array(64);
    for (let i = 0; i < 64; i++) {
        x[i] = hash[i];
    }
    const r = new Uint8Array(32);
    modL(r, x);
    x.fill(0);
    return r;
}

const point = () => [gf(), gf(), gf(), gf()];
const copyPoint = (p) => [gf(p[0]), gf(p[1]), gf(p[2]), gf(p[3])];

// table[i][j] = (j + 1) * 16^i * B, i = 0..63, j = 0..7
let table;
function baseTable() {
    if (table) {
        return table;
    }
    const t = [];
    let base = [gf(X), gf(Y), gf(gf1), gf()];
    M(base[3], X, Y);
    for (let i = 0; i < 64; i++) {
        const row = [copyPoint(base)];
        for (let j = 1; j < 8; j++) {
            const next = copyPoint(row[j - 1]);
            add(next, base);
            row.push(next);
        }
        t.push(row);
        // next window: 16 * base
        const n = copyPoint(base);
        for (let d = 0; d < 4; d++) {
            add(n, copyPoint(n));
        }
        base = n;
    }
    table = t;
    return table;
}

/** p = s * B for a 32-byte little-endian scalar s < 2^255, constant time */
function scalarmultBase(s) {
    const t = baseTable();
    // signed 4-bit digits e[i] in [-8, 8)
    const e = new Int32Array(64);
    for (let i = 0; i < 32; i++) {
        e[2 * i] = s[i] & 15;
        e[2 * i + 1] = (s[i] >> 4) & 15;
    }
    let carry = 0;
    for (let i = 0; i < 63; i++) {
        e[i] += carry;
        carry = (e[i] + 8) >> 4;
        e[i] -= carry << 4;
    }
    e[63] += carry;
    const p = [gf(gf0), gf(gf1), gf(gf1), gf(gf0)];
    const sel = point();
    const negX = gf();
    const negT = gf();
    for (let i = 0; i < 64; i++) {
        const d = e[i];
        const negative = (d >> 31) & 1;
        const abs = (d ^ -negative) + negative;
        // identity, then constant-time selection of |d| * 16^i * B
        for (let k = 0; k < 16; k++) {
            sel[0][k] = 0; sel[1][k] = gf1[k]; sel[2][k] = gf1[k]; sel[3][k] = 0;
        }
        for (let j = 0; j < 8; j++) {
            const flag = ((abs ^ (j + 1)) - 1) >>> 31;
            cmov25519(sel[0], t[i][j][0], flag);
            cmov25519(sel[1], t[i][j][1], flag);
            cmov25519(sel[2], t[i][j][2], flag);
            cmov25519(sel[3], t[i][j][3], flag);
        }
        // -(X, Y, Z, T) = (-X, Y, Z, -T)
        Z(negX, gf0, sel[0]);
        Z(negT, gf0, sel[3]);
        cmov25519(sel[0], negX, negative);
        cmov25519(sel[3], negT, negative);
        add(p, sel);
    }
    e.fill(0);
    return p;
}

// public Edwards keys of private keys seen before; cache key is an HMAC, never the key itself
const PUBLIC_CACHE_MAX = 1000;
const publicCache = new Map();
const cacheSecret = nodeCrypto.randomBytes(32);

function edwardsPublic(clamped) {
    const id = nodeCrypto.createHmac('sha256', cacheSecret).update(clamped).digest('base64');
    let A = publicCache.get(id);
    if (!A) {
        A = new Uint8Array(32);
        pack(A, scalarmultBase(clamped));
        if (publicCache.size >= PUBLIC_CACHE_MAX) {
            publicCache.delete(publicCache.keys().next().value);
        }
        publicCache.set(id, A);
    }
    return A;
}

/** Same result as curve25519-js sign(privKey, message) without random data */
function sign(privKey, message) {
    const a = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
        a[i] = privKey[i];
    }
    a[0] &= 248;
    a[31] &= 127;
    a[31] |= 64;
    const pub = edwardsPublic(a);
    const signBit = pub[31] & 128;
    const msg = Buffer.from(message.buffer, message.byteOffset, message.byteLength);
    const rHash = nodeCrypto.createHash('sha512').update(a).update(msg).digest();
    const r = reduce64(rHash);
    rHash.fill(0);
    const sig = new Uint8Array(64);
    pack(sig, scalarmultBase(r));
    const h = reduce64(nodeCrypto.createHash('sha512').update(sig.subarray(0, 32)).update(pub).update(msg).digest());
    const x = new Float64Array(64);
    for (let i = 0; i < 32; i++) {
        x[i] = r[i];
    }
    for (let i = 0; i < 32; i++) {
        for (let j = 0; j < 32; j++) {
            x[i + j] += h[i] * a[j];
        }
    }
    modL(sig.subarray(32), x);
    x.fill(0);
    r.fill(0);
    a.fill(0);
    sig[63] |= signBit;
    return sig;
}

module.exports = { sign, _scalarmultBase: scalarmultBase, _pack: pack };
