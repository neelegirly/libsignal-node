<pre align="center">
💖 Neelegirly Ecosystem Clean Stability Update 💖
4 Packages · 1 App · PM2 only runs the app
</pre>

# 🔐 @neelegirly/libsignal

Crypto foundation for the Neelegirly WhatsApp stack.

## Clean Architecture

```text
@neelegirly/libsignal
        ↓
@neelegirly/baileys
        ↓
@neelegirly/wa-api
        ↓
App (PM2 managed)
        ↓
https://api.onimai.eu (application downloads, API-key authentication)
```

## Official Package Role

- Crypto foundation for Baileys
- Patch stability release
- Used by @neelegirly/baileys

## PM2 Rule

> WA-API handles sessions internally. PM2 only runs the app.

Start your app with PM2 like this:

```bash
pm2 start index.js --name bot
```

Do not start one PM2 process per session. Sessions belong inside the app through `@neelegirly/wa-api`.

## Install

```bash
npm install @neelegirly/libsignal
```

## Clean Stability Release

This release clarifies the ecosystem structure and removes workspace/core confusion from the documentation.


---

<div align="center">

# 🔐 @neelegirly/libsignal 🔐

### *Crypto Core fuer den Neelegirly Stack*  
### *Signal Sessions · Key Material · E2E Foundation*

[![npm](https://img.shields.io/npm/v/@neelegirly/libsignal?style=for-the-badge&color=ff69b4&logo=npm)](https://www.npmjs.com/package/@neelegirly/libsignal)
[![baileys](https://img.shields.io/badge/baileys-2.2.22-ff8fab?style=for-the-badge)](https://www.npmjs.com/package/@neelegirly/baileys)
[![wa-api](https://img.shields.io/badge/wa--api-1.8.6-f4a261?style=for-the-badge)](https://www.npmjs.com/package/@neelegirly/wa-api)

<p align="center">
	<img src="https://raw.githubusercontent.com/neelegirly/libsignal-node/df8a65de6ebfd569df28d511408877ba13c1b07f/assets/neelegirly.jpg" width="420" alt="Neelegirly libsignal hero" />
</p>

**🗝️ Release-Stack:** `@neelegirly/libsignal 1.0.31` · `@neelegirly/baileys 2.2.22` · `@neelegirly/wa-api 1.8.6`

</div>

`@neelegirly/libsignal` ist die kryptografische Signal-Abhaengigkeit fuer `@neelegirly/baileys` und damit indirekt auch fuer `@neelegirly/wa-api`.
Das Paket liefert den E2E-Kern fuer Session-Aufbau, Key-Verarbeitung und sichere Nachrichtenfluesse.

## ✨ Highlights

| Bereich | Beschreibung | Status |
| --- | --- | --- |
| 🔑 Key Material | zentrale Primitive fuer Session-/Schluessel-Operationen | ✅ |
| 🛡️ E2E Core | Basis fuer verschluesselte Nachrichten im Neelegirly-Stack | ✅ |
| 🧩 Stack-Kompatibel | sauberer Fit fuer `baileys` und `wa-api` | ✅ |
| 🎀 Klarer Scope | `@neelegirly/libsignal` als eindeutige Release-Basis | ✅ |

## 📦 Kompatibilitaet

- `@neelegirly/libsignal`: `1.0.31`
- `@neelegirly/baileys`: `2.2.22`
- `@neelegirly/wa-api`: `1.8.6`

## 🚀 Installation

```bash
npm install @neelegirly/libsignal@1.0.31 --save-exact
```

## ⚡ Minimalbeispiel

```js
const libsignal = require('@neelegirly/libsignal')

console.log('libsignal geladen:', typeof libsignal === 'object')
```

## 🩷 Scope und Rolle im Stack

- `@neelegirly/libsignal` = Crypto-Core
- `@neelegirly/baileys` = WhatsApp-Web-Layer
- `@neelegirly/wa-api` = Multi-Session-Wrapper

Damit bleibt der Aufbau im gesamten Neelegirly-Stack klar und release-sicher.

## 🔄 Release-Notizen

- WhiskeySockets/libsignal-node TypeScript-Definitionen uebernommen und auf die Neelegirly-API abgestimmt
- ProtocolAddress-Typen, Curve-Definitionen und Public-Key-Helfer sauber beschrieben
- Stack-Versionen auf `1.0.31 / 2.2.22 / 1.8.6` angehoben
- weiterhin fokussiert auf den stabilen Crypto-Einsatz ohne Bot-Wrapper-Ballast


## Verified security update (1.0.36 candidate)

- MAC verification rejects empty, fractional and out-of-range authentication-tag lengths and uses Node `crypto.timingSafeEqual`. Signal continues to use its existing 8-byte tags.
- Key derivation, ratchet, session serialization and wire format remain unchanged. The fixed end-to-end known-answer vectors and stored-session restoration tests pass.
- Application downloads belong to `https://api.onimai.eu` with API-key authentication; this crypto library performs no downloads. API keys must stay in protected application configuration.
- Baileys GHSA-qvv5-jq5g-4cgg is a protocol-message validation issue and must be fixed in the Baileys layer. This release does not replace the cryptographic backend.

The full local suite executes 49 tests with no failures or skips. This is package-level evidence, not proof of npm publication or production WhatsApp-session compatibility.
