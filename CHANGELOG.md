# Changelog

## v1.1.0 (2026-12-16, Kandidat, nicht veröffentlicht)

Stored sessions keep their format; 1.0.37–1.0.39 and 1.1.0 read each other's records. No new dependency.

### ⚡ Faster

- **Signatures about ten times faster, byte for byte the same.** `calculateSignature` used curve25519-js with a generic
  256-step ladder twice per signature (about 14 ms). The new `src/fast-sign.js` uses a precomputed table for the base point
  (64 windows × 8 multiples, built once, about 260 KiB), remembers the public Edwards key of a private key (cache key is an
  HMAC with a per-process secret, only public values are kept) and Node's SHA-512: about 1.2 ms. Every group message and
  every signed prekey is signed this way.
- **Constant time** as in TweetNaCl: no branches and no table indices that depend on secret data; table entries are chosen
  by scanning all eight with masks.
- **Safety net:** before the first signature both ways sign a fixed check; if they ever differ or the fast way throws,
  curve25519-js is used as before. `NEELEGIRLY_LIBSIGNAL_FAST_SIGN=0` switches the fast way off. `curve.fastSignState()`
  says which way is active.
- Tested: 600 random keys and messages identical to curve25519-js and valid on all check paths, 200 altered signatures
  rejected, special keys, empty and 1 MiB messages, `Uint8Array` and sub-buffers, other typed arrays like 1.0.39, Node 20, 22, 24 (61 tests).
- Origin: field arithmetic rewritten after TweetNaCl-js (public domain) as contained in curve25519-js 0.0.4 (MIT), see
  `NOTICE`. Not taken from whalibmob and not from libsignal 7 / baileys-core.
- **Only byte views take the fast way** (review 2026-12-16): a message that is not a `Buffer`/`Uint8Array` (for example a
  `Uint16Array` or a plain array) goes the old way and ends exactly as in 1.0.39 (curve25519-js throws
  `unexpected type …, use Uint8Array`). The first candidate signed the raw bytes of such views instead. libsignal itself
  only passes `Buffer`s, so stored sessions and messages were never affected.
- `NOTICE` now carries the complete MIT text of curve25519-js 0.0.4, including the warranty and liability disclaimer.
- `src/curve.js` keeps its CRLF line endings, so the diff against 1.0.39 shows only the 41 new lines.

## v1.0.39 (2026-12-15)

Stored sessions keep their format: records written by 1.0.37/1.0.38 continue to work, and 1.0.37/1.0.38 can read what
this version writes.

### 🐛 Fixed

- **A late message no longer damages the open session.** `decryptWithSessions` tries every session of a record. A session that
  does not match had already taken a ratchet step with the foreign key when the MAC check failed. If another session then
  matched, the whole record was stored, including the damaged one, and the next reply could not be decrypted by the other side.
  Failed attempts are now undone. (Same behaviour in libsignal-node 6.0.0.)
- **Sessions no longer grow without limit.** Every change of direction adds a receiving chain, and none was ever removed: about
  636 KiB and 44 ms per message pair after 6000 changes. On storing, used-up chains beyond the newest 20 are removed, and closed
  chains that still hold keys of missing messages beyond the newest 100. Late messages inside that range stay readable.

### ⚡ Faster

- **Signature check with Node's built-in Ed25519:** about 0.1 ms instead of 11–15 ms per incoming group message. Only a
  positive result is taken from it; whatever it rejects is decided by `curve25519-js` as before, so results are identical
  (tested with valid, altered, shifted and special-case signatures). No new dependency.
- Creating signatures is unchanged. There is no bit-identical faster way without a new dependency or hand-written curve code.

## v1.0.38 (2026-12-15)

### ⚖️ Licence correction (no code changes)

- This package is a modified version of `libsignal-node`, which is licensed under **GPL-3.0**. Up to 1.0.37 it was
  incorrectly labelled **MIT** and did not carry the original copyright notices. `package.json`, `LICENSE` and `README.md` now state
  GPL-3.0; the new `NOTICE` names Open Whisper Systems, Forsta Inc and the modifications.
- The runtime code is byte-identical to 1.0.37. Sessions, API and dependencies are unchanged.

## v1.0.37 (2026-12-08)

### 🛡️ Security (upstream WhiskeySockets libsignal 6.0.1 + own review)

- **MAC check:** `verifyMAC` rejects empty or malformed truncation lengths (`Bad MAC length` for anything but an
  integer 1–32) and compares tags with `crypto.timingSafeEqual` instead of `Buffer.equals`.
- **No session keys in logs (GHSA-26m9-5cgg-jg63):** `SessionEntry` now implements `util.inspect.custom`, so
  `console.log`/`util.inspect` of a session only shows `<SessionEntry [baseKey=…]>`. The lifecycle logs that printed
  whole entries upstream were already disabled in this package; this closes every other path.
- New tests: `test/mac-security.test.js`, `test/session-record-logging.test.js`.
- No change to the public API, key derivation or the stored session format.

## v1.0.36 (2026-12-04)

### 🖼️ README only

- New header picture (metadata stripped, stored in the repository under `docs/bilder/`, not part of the npm package),
  German description with a "Neu in 1.0.35" overview, live npm badges for baileys/wa-api, stack overview.
- No code changes.

## v1.0.35 (2026-11-22)

### ⏱️ Event loop: yield while trying many sessions

- **What:** `SessionCipher.decryptWithSessions` now lets the event loop run (`setImmediate`) whenever it has been
  trying sessions for more than 15 ms in one go (module constant `DECRYPT_YIELD_AFTER_MS`; no option, no environment
  variable, no new dependency).
- **Why:** a session record normally holds at most 40 sessions, because `removeOldSessions()` trims it on every
  store. If every decrypt attempt fails, the record is never stored and can grow to thousands of sessions. A single
  message that matches none of them ("Bad MAC" for each) then blocked the process for well over a second while
  every session was tried; timers, I/O and database clients stalled with it.
- **Unchanged:** sessions are tried in the same order and the first match wins (then `indexInfo.used` is set); the
  collected errors, the `ONIMAI_LOG_SIGNAL_DECRYPT_WARN` diagnostics and the final errors
  (`No matching sessions found for message` / `No sessions available`) are the same. No change to crypto, key
  derivation, MAC check or the stored session format. The pause is safe because `decryptWhisperMessage` runs
  inside the per-address `queueJob`, so nothing else can change that record while it waits. The PreKey path
  (`decryptPreKeyWhisperMessage`) looks up exactly one session by base key and has no such loop.

### 📏 Measured (Node 22, x86_64, `node bench/eventloop.js`, median of 5 runs)

Longest event loop blockage (`perf_hooks.monitorEventLoopDelay().max`) for one message that matches no session:

| Sessions in record | v1.0.34 | v1.0.35 |
| --- | --- | --- |
| 40 | 27–38 ms | 17–19 ms |
| 2000 | 1128–1184 ms | 26–41 ms |

With 2000 sessions the blockages between two pauses are 16 ms (median); the peaks above that are garbage
collection and, for the full call, loading/deserializing the 2000-session record before the loop. The total time
for the call stays the same (about 1.1 s for 2000 sessions on the test machine). Still blocking (unchanged, not part
of this release): if a message finally matches in such a huge record, `storeRecord()` → `removeOldSessions()` trims
it back to 40 in one synchronous step (about 0.9 s at 2000 sessions).

### 🧪 Tests

- New `test/eventloop.test.js` (5 tests, 47 in total): 2000 non-matching sessions plus one matching session at the
  end, and the "none matches" case. A `setImmediate` and a timer scheduled before the call run while sessions are
  still being tried; plaintext, stored sessions, error and diagnostics are identical to a run without pauses. Time is
  controlled through a stubbed `Date.now` (no real timing, no `mock.timers`). Also covered: no pause for a few fast
  attempts, a backwards clock jump, and `No sessions available`.
- All existing tests (including the known-answer test and fixed test vectors) are unchanged.

## v1.0.34 (2026-11-22)

### 📦 Dependencies

- `protobufjs` is no longer pinned to exactly `7.5.0`; the range is now `^7.6.5`.
  - Lets npm share one `protobufjs` copy with `@neelegirly/baileys` (which declares `^7.2.4`)
    instead of installing a second copy just for libsignal.
  - The lower bound `7.6.5` is the first release without open npm audit advisories
    (`7.5.0` was affected by 12, including GHSA-xq3m-2v4x-88gg (critical) and
    GHSA-685m-2w69-288q (unbounded recursion while decoding)).
  - Lockfile now resolves `protobufjs@7.6.6`; `@protobufjs/inquire` is no longer needed.
- `curve25519-js` unchanged (`^0.0.4`).

### 🧪 Tests

- `npm test` now runs real Signal tests with `node --test` (42 tests) in addition to the syntax checks:
  key pairs, X25519 agreement (RFC 7748 vectors), signatures (valid/invalid), HKDF against
  Node's RFC 5869 implementation, session setup with PreKeyBundle, first PreKey message,
  replies and follow-ups, out-of-order delivery, restoring stored sessions, and defined errors
  for wrong keys, corrupted, replayed or malformed messages.
- A deterministic end-to-end known-answer test pins the exact message bytes, so any change in key
  derivation, ratchet, encryption, MAC or the protobuf wire format is noticed immediately.
  The bytes are identical with protobufjs 7.5.0, 7.6.5 and 7.6.6.

### 🔐 Crypto

- **No change to any crypto or session code** (`src/` is untouched).
- Two existing upstream behaviours (libsignal-node) are now pinned by tests and documented,
  not changed: `initOutgoing` does not verify the signed pre key signature (`isInit = true`),
  and a failed decrypt attempt can modify another session in the same record (pinned by a
  test in `test/session.test.js`).

## v1.0.33 (2026-06-21)

### 🔐 Decrypt diagnostics (additive, behind a flag)

- Added structured decrypt-failure classification inside `decryptWithSessions`
  (`session_mismatch` / `already_decrypted` / `possible_corruption`), additive and
  rate-limited, gated behind `ONIMAI_LOG_SIGNAL_DECRYPT_WARN=1`.
- **No behavioural change**: nothing is deleted or reset. Multi-session decrypt and the
  existing Bad-MAC "try the next session" path stay intact — a Bad MAC across several
  sessions is a normal mismatch, not corruption.
- Helps distinguish benign session mismatch / duplicate delivery (already decrypted)
  from a genuine single-session corruption case.

## v1.0.32-ecosystem-clean (2026-05-19)

### 💖 Neelegirly Ecosystem Clean Stability Update

- Removed workspace/core confusion from documentation.
- Clarified the 4-package architecture.
- Clarified that PM2 only runs the app.
- Clarified that WA-API handles sessions internally.
- Improved beginner-facing usage documentation.
