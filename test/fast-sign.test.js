'use strict';
// libsignal 1.1.0: schnelle Signaturen. Jede Signatur muss Byte für Byte der von curve25519-js gleichen,
// von beiden Prüfwegen angenommen und von verfälschten Fassungen unterschieden werden.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const curveJs = require('curve25519-js');
const fast = require('../src/fast-sign');
const { curve, keyhelper } = require('..');

const altSign = (priv, msg) => Buffer.from(curveJs.sign(priv, msg));

test('600 zufällige Schlüssel und Nachrichten: Signatur Byte für Byte wie curve25519-js, auf allen Wegen gültig', () => {
    for (let i = 0; i < 600; i++) {
        const priv = crypto.randomBytes(32);
        const msg = crypto.randomBytes(i % 11 === 0 ? 0 : 1 + ((i * 131) % 1500));
        const neu = curve.calculateSignature(priv, msg);
        assert.ok(Buffer.from(fast.sign(priv, msg)).equals(altSign(priv, msg)), `Lauf ${i}`);
        assert.ok(neu.equals(altSign(priv, msg)), `Lauf ${i} über calculateSignature`);
        const pub = curve.getPublicFromPrivateKey(priv);
        assert.equal(curve.verifySignature(pub, msg, neu), true);
        assert.equal(curveJs.verify(pub.subarray(1), msg, neu), true);
    }
    assert.equal(curve.fastSignState(), 'on');
});

test('verfälschte Signaturen werden auf allen Wegen abgelehnt', () => {
    for (let i = 0; i < 200; i++) {
        const { pubKey, privKey } = curve.generateKeyPair();
        const msg = crypto.randomBytes(1 + i);
        const sig = curve.calculateSignature(privKey, msg);
        const falsch = Buffer.from(sig);
        falsch[i % 64] ^= 1 << (i % 8);
        // nur das oberste Bit von Byte 63 trägt das Vorzeichen; auch dessen Umkehr muss scheitern
        assert.equal(curve.verifySignature(pubKey, msg, falsch), false, `Lauf ${i}`);
        assert.equal(curveJs.verify(pubKey.subarray(1), msg, falsch), false);
        const andere = Buffer.from(msg);
        andere[0] ^= 1;
        assert.equal(curve.verifySignature(pubKey, andere, sig), false);
    }
});

test('Randfälle: Sonderschlüssel, leere und große Nachricht, Uint8Array und Teilpuffer', () => {
    const schluessel = [Buffer.alloc(32, 0), Buffer.alloc(32, 0xff), Buffer.alloc(32, 0x80), Buffer.from('01'.padEnd(64, '0'), 'hex'), Buffer.alloc(32, 7)];
    const nachrichten = [Buffer.alloc(0), Buffer.alloc(1), crypto.randomBytes(1024 * 1024)];
    for (const k of schluessel) {
        for (const m of nachrichten) {
            assert.ok(Buffer.from(fast.sign(k, m)).equals(altSign(k, m)));
        }
    }
    const k = crypto.randomBytes(32);
    const gross = crypto.randomBytes(300);
    const teil = gross.subarray(17, 211);
    assert.ok(Buffer.from(fast.sign(k, teil)).equals(altSign(k, Buffer.from(teil))), 'Teilpuffer mit byteOffset');
    assert.ok(Buffer.from(fast.sign(new Uint8Array(k), new Uint8Array(teil))).equals(altSign(k, teil)), 'Uint8Array');
    // Eingaben bleiben unverändert
    const kopie = Buffer.from(k);
    fast.sign(k, teil);
    assert.ok(k.equals(kopie));
});

test('Schlüssel aus dem Bestand (keyhelper, Prekeys) signieren wie bisher', async () => {
    const identity = curve.generateKeyPair();
    const spk = keyhelper.generateSignedPreKey(identity, 7);
    assert.ok(curve.verifySignature(identity.pubKey, spk.keyPair.pubKey, spk.signature));
    assert.ok(Buffer.from(spk.signature).equals(altSign(identity.privKey, spk.keyPair.pubKey)));
});

test('Abschalter NEELEGIRLY_LIBSIGNAL_FAST_SIGN=0: alter Weg, gleiche Bytes', () => {
    const skript = `const c=require(${JSON.stringify(path.join(__dirname, '..', 'src', 'curve.js'))});const k=Buffer.alloc(32,3),m=Buffer.from('x');process.stdout.write(c.fastSignState()+' '+c.calculateSignature(k,m).toString('hex')+' '+c.fastSignState())`;
    const aus = spawnSync(process.execPath, ['-e', skript], { env: { ...process.env, NEELEGIRLY_LIBSIGNAL_FAST_SIGN: '0' }, encoding: 'utf8' });
    const an = spawnSync(process.execPath, ['-e', skript], { env: { ...process.env, NEELEGIRLY_LIBSIGNAL_FAST_SIGN: '' }, encoding: 'utf8' });
    const [vorAus, sigAus, nachAus] = aus.stdout.split(' ');
    const [vorAn, sigAn, nachAn] = an.stdout.split(' ');
    assert.deepEqual([vorAus, nachAus, vorAn, nachAn], ['off', 'off', 'unchecked', 'on']);
    assert.equal(sigAus, sigAn);
    assert.equal(sigAus, altSign(Buffer.alloc(32, 3), Buffer.from('x')).toString('hex'));
});

test('schneller als curve25519-js (mindestens Faktor 4 auf dieser Maschine)', () => {
    const k = crypto.randomBytes(32);
    const m = crypto.randomBytes(450);
    fast.sign(k, m);
    const zeit = (f, n) => { const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) f(); return Number(process.hrtime.bigint() - t) / n };
    const neu = zeit(() => fast.sign(k, m), 60);
    const alt = zeit(() => curveJs.sign(k, m), 12);
    assert.ok(alt / neu > 4, `alt ${(alt / 1e6).toFixed(2)} ms, neu ${(neu / 1e6).toFixed(2)} ms`);
});

test('Nachricht als Uint16Array, Uint32Array, Int16Array oder Array: alter Weg, Ergebnis oder Fehler genau wie 1.0.39 (curve25519-js)', () => {
    const priv = crypto.createHash('sha256').update('typed-array-probe').digest();
    const ausgang = (fn) => { try { return 'ok ' + Buffer.from(fn()).toString('hex'); } catch (e) { return `${e.constructor.name}: ${e.message}`; } };
    for (const msg of [new Uint16Array([1, 2, 515, 65535]), new Uint32Array([7, 4294967295]), new Int16Array([-1, 300]), [1, 2, 3, 255], new Uint8ClampedArray([1, 2, 3])]) {
        assert.equal(ausgang(() => curve.calculateSignature(priv, msg)), ausgang(() => curveJs.sign(priv, msg)), msg.constructor.name);
    }
    // Byte-Ansichten bleiben auf dem schnellen Weg und gleich
    const bytes = crypto.randomBytes(200);
    for (const msg of [bytes, new Uint8Array(bytes), bytes.subarray(10, 90)]) {
        assert.ok(curve.calculateSignature(priv, msg).equals(altSign(priv, msg)));
    }
    assert.equal(curve.fastSignState(), 'on');
});
