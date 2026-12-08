'use strict';

// Upstream libsignal 6.0.1 (GHSA-26m9-5cgg-jg63): eine Sitzung darf beim Loggen keine Schlüssel zeigen.
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const { SessionRecord } = require('..');

test('SessionEntry: util.inspect/console zeigen nur den Basis-Schlüssel, keine privaten Schlüssel', () => {
    const entry = SessionRecord.createEntry();
    const secret = Buffer.alloc(32, 0xab);
    entry.indexInfo = { baseKey: Buffer.alloc(33, 0x05), baseKeyType: 1, closed: -1, used: 1, created: 1 };
    entry.currentRatchet = { rootKey: secret, ephemeralKeyPair: { privKey: secret, pubKey: secret }, lastRemoteEphemeralKey: secret, previousCounter: 0 };
    const shown = util.inspect(entry, { depth: 10 });
    assert.match(shown, /^<SessionEntry \[baseKey=/);
    assert.ok(!shown.includes(secret.toString('base64')) && !shown.includes('abab'), shown);
    const logged = util.format('%o', entry) + util.format('%O', { s: entry });
    assert.ok(!/abab|q6ur/.test(logged), logged);
});

test('SessionRecord: Öffnen/Schließen schreibt nichts mit Schlüsseln auf die Konsole', () => {
    const lines = [];
    const orig = { info: console.info, warn: console.warn, log: console.log };
    console.info = console.warn = console.log = (...a) => lines.push(util.format(...a));
    try {
        const record = new SessionRecord();
        const entry = SessionRecord.createEntry();
        entry.indexInfo = { baseKey: Buffer.alloc(33, 0x05), baseKeyType: 1, closed: -1, used: 1, created: 1 };
        entry.currentRatchet = { rootKey: Buffer.alloc(32, 0xcd), ephemeralKeyPair: { privKey: Buffer.alloc(32, 0xcd), pubKey: Buffer.alloc(33, 5) }, lastRemoteEphemeralKey: Buffer.alloc(33, 5), previousCounter: 0 };
        record.setSession(entry);
        record.closeSession(entry);
        record.openSession(entry);
    } finally {
        Object.assign(console, orig);
    }
    assert.ok(lines.every((l) => !/cdcd|zc3N/.test(l)), lines.join('\n'));
});
