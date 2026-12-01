'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { crypto } = require('..');
const key = Buffer.alloc(32, 0x11);
const data = Buffer.from('authenticated Signal payload');

test('verifyMAC rejects empty authentication and invalid truncation lengths', () => {
    for (const length of [0, -1, 0.5, 8.5, 33, NaN, Infinity, '8', undefined, null]) {
        assert.throws(() => crypto.verifyMAC(data, key, Buffer.alloc(0), length), /Bad MAC length/, String(length));
    }
});

test('verifyMAC validates tags without Buffer.equals and rejects every altered tag byte', () => {
    const mac = crypto.calculateMAC(key, data);
    const original = Buffer.prototype.equals;
    Buffer.prototype.equals = () => { throw new Error('ordinary byte comparison must not verify authentication'); };
    try {
        for (const length of [8, 32]) {
            assert.doesNotThrow(() => crypto.verifyMAC(data, key, mac.subarray(0, length), length));
            for (let i = 0; i < length; i++) {
                const changed = Buffer.from(mac.subarray(0, length));
                changed[i] ^= 1;
                assert.throws(() => crypto.verifyMAC(data, key, changed, length), /^Error: Bad MAC$/);
            }
        }
    } finally {
        Buffer.prototype.equals = original;
    }
});
