<div align="center">

# 🔐 @neelegirly/libsignal 🔐

### *Der Krypto-Kern im Neelegirly-WhatsApp-Stack*
### *Signal-Sessions · Schlüsselmaterial · Ende-zu-Ende-Fundament*

[![npm](https://img.shields.io/npm/v/%40neelegirly%2Flibsignal?style=for-the-badge&color=f4a261&logo=npm)](https://www.npmjs.com/package/@neelegirly/libsignal)
[![baileys](https://img.shields.io/npm/v/%40neelegirly%2Fbaileys?style=for-the-badge&color=ff69b4&label=baileys)](https://www.npmjs.com/package/@neelegirly/baileys)
[![wa-api](https://img.shields.io/npm/v/%40neelegirly%2Fwa-api?style=for-the-badge&color=c77dff&label=wa-api)](https://www.npmjs.com/package/@neelegirly/wa-api)
[![Node](https://img.shields.io/badge/Node-22%20%C2%B7%2024%20getestet-4caf50?style=for-the-badge&logo=node.js)](https://nodejs.org)
[![Lizenz](https://img.shields.io/badge/Lizenz-GPL--3.0-9b59b6?style=for-the-badge)](LICENSE)

<p align="center">
  <img src="https://raw.githubusercontent.com/neelegirly/libsignal-node/main/docs/bilder/neele.jpg" width="320" alt="Neele · @neelegirly/libsignal" />
</p>

<p align="center"><sub>gepflegt von <strong>Neele Girl</strong> · Grundlage für <strong>@neelegirly/baileys</strong> und <strong>@neelegirly/wa-api</strong></sub></p>

[**Neu**](#-neu-in-1035) · [**Installation**](#-installation) · [**Beispiel**](#-beispiel) · [**Im Stack**](#-rolle-im-stack) · [**Release Notes**](#-release-notes)

</div>

---

## ✨ Neu in `1.0.35`

| | Was | Warum es dich freut |
|---|---|---|
| ⏱️ | **Kein Hänger mehr bei vielen alten Sessions** | `decryptWithSessions` gibt der Event-Loop nach je 15 ms eine Pause. Eine Nachricht, zu der keine von 2000 Sessions passt, blockiert den Bot nur noch **26–41 ms statt über 1 Sekunde**. |
| 🧷 | **Gleiche Ergebnisse wie vorher** | Reihenfolge, erste passende Session, Fehlermeldungen und das gespeicherte Format bleiben exakt gleich — keine Änderung an Krypto, Schlüsselableitung oder MAC-Prüfung. |
| 📦 | **Sichere Abhängigkeiten** (`1.0.34`) | `protobufjs` ab `^7.6.5` — ohne offene npm-Audit-Warnungen und mit nur **einer** gemeinsamen Kopie neben `@neelegirly/baileys`. |
| 🧪 | **Mehr Tests** | Bekannte Testvektoren, Session-Aufbau, Fehlerklassen und ein Event-Loop-Test laufen bei jedem Release mit Node 22 und 24. |

Gemessen (Node 22, längste Blockade für eine Nachricht, zu der keine Session passt):

| Sessions im Datensatz | `1.0.34` | `1.0.35` |
| --- | --- | --- |
| 40 | 27–38 ms | 17–19 ms |
| 2000 | 1128–1184 ms | **26–41 ms** |

---

## 🚀 Installation

```bash
npm install @neelegirly/libsignal
```

Normalerweise brauchst du das Paket nicht direkt: `@neelegirly/baileys` bringt es als exakt gepinnte Abhängigkeit mit.

## ⚡ Beispiel

```js
const { keyhelper, ProtocolAddress } = require('@neelegirly/libsignal')

const identitaet = keyhelper.generateIdentityKeyPair()   // { pubKey, privKey }
const registrierung = keyhelper.generateRegistrationId()
const adresse = new ProtocolAddress('491701234567', 1)

console.log(adresse.toString(), registrierung, identitaet.pubKey.length)
```

Exportiert werden `crypto`, `curve`, `keyhelper`, `ProtocolAddress`, `SessionBuilder`, `SessionCipher`, `SessionRecord`
und die Fehlerklassen — mit TypeScript-Definitionen in `index.d.ts`.

## 🩷 Rolle im Stack

```text
@neelegirly/libsignal   🔐 Krypto-Kern (dieses Paket)
        ↓
@neelegirly/baileys     🌸 WhatsApp-Web-Socket, Nachrichten, Events
        ↓
@neelegirly/wa-api      💌 Multi-Session, QR/Pairing, Neustarts
        ↓
deine App               (PM2 startet nur die App — Sessions verwaltet wa-api)
```

| Paket | Aufgabe |
| --- | --- |
| [`@neelegirly/libsignal`](https://www.npmjs.com/package/@neelegirly/libsignal) | Signal-Protokoll: Session-Aufbau, Schlüssel, Ent- und Verschlüsselung |
| [`@neelegirly/baileys`](https://www.npmjs.com/package/@neelegirly/baileys) | WhatsApp-Web-API (Fork von Baileys) |
| [`@neelegirly/wa-api`](https://www.npmjs.com/package/@neelegirly/wa-api) | Session-Verwaltung für Bots mit vielen Nummern |

## 📝 Release Notes

- **`1.1.0`** (Kandidat) — ⚡ Signaturen etwa zehnmal schneller (rund 1,2 statt 14 ms), Byte für Byte wie bisher, konstante Laufzeit, Abschalter `NEELEGIRLY_LIBSIGNAL_FAST_SIGN=0`. Format unverändert.
- **`1.0.39`** — 🐛 Späte Nachrichten beschädigen die offene Sitzung nicht mehr, Sitzungen wachsen nicht mehr unbegrenzt, Signaturprüfung etwa 100-mal schneller. Format unverändert.
- **`1.0.38`** — ⚖️ Lizenzangabe berichtigt: GPL-3.0 wie das Original (vorher fälschlich MIT). Kein Code geändert.
- **`1.0.37`** — 🛡️ Sicherheit: MAC-Länge geprüft und Vergleich in konstanter Zeit, Sitzungen zeigen beim Loggen keine Schlüssel (Upstream libsignal 6.0.1).
- **`1.0.36`** — 🖼️ Nur Beschreibung: neues Bild, „Neu“-Übersicht, aktuelle Badges. Kein Code geändert.
- **`1.0.35`** — ⏱️ Event-Loop-Pause beim Durchprobieren vieler Sessions (siehe oben).
- **`1.0.34`** — 📦 `protobufjs` `^7.6.5` statt fest `7.5.0`, reproduzierbare Tests mit Lockfile.
- **`1.0.33`** — 🧩 TypeScript-Definitionen aus libsignal-node übernommen und auf die Neelegirly-API abgestimmt.

Alle Details: [CHANGELOG.md](CHANGELOG.md)

## ⚖️ Lizenz & Herkunft

**GPL-3.0**, siehe [LICENSE](LICENSE) und [NOTICE](NOTICE). Dieses Paket ist eine geänderte Fassung von
[libsignal-node](https://github.com/WhiskeySockets/libsignal-node) (Open Whisper Systems 2015–2016, Forsta Inc 2017–2018).
Bis `1.0.37` stand hier fälschlich MIT. Wer das Paket oder ein Programm damit weitergibt, muss die GPL-3.0 beachten.

---

<div align="center">
<sub>Made with 🎀 by Neelegirly · basiert auf <a href="https://github.com/WhiskeySockets/libsignal-node">libsignal-node</a> (GPL-3.0) · nicht offiziell mit Signal, WhatsApp oder Meta verbunden</sub>
</div>
