<p align="center">
  <img src="./assets/real-time-collab-with-strangers-banner.svg" alt="Stranger Code: anonymous real-time code pairing with a shared editor and chat" width="100%">
</p>

<p align="center">
  <strong>Anonymous pair programming with a shared editor, language picker, and chat.</strong>
</p>

<p align="center">
  <img alt="Version 1.0.0" src="https://img.shields.io/badge/version-v1.0.0-8be9fd?style=for-the-badge&labelColor=0d1117">
  <img alt="Node.js 18 or newer" src="https://img.shields.io/badge/node-18%2B-28c840?style=for-the-badge&labelColor=0d1117">
  <img alt="WebSocket" src="https://img.shields.io/badge/protocol-websocket-febc2e?style=for-the-badge&labelColor=0d1117">
  <img alt="License GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-ff2e88?style=for-the-badge&labelColor=0d1117">
  <img alt="Experimental" src="https://img.shields.io/badge/status-experimental-8b949e?style=for-the-badge&labelColor=0d1117">
</p>

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#what-it-does">What it does</a> •
  <a href="#install">Install</a> •
  <a href="#configuration">Configuration</a> •
  <a href="#protocol">Protocol</a> •
  <a href="#behavior-notes">Behavior notes</a> •
  <a href="#troubleshooting">Troubleshooting</a> •
  <a href="#development">Development</a>
</p>

---

## Overview

**Stranger Code** is a small Node.js server plus a standalone browser client that pairs visitors at random for live coding. Once two clients are matched, they share an editor, a language selector, and a chat panel over a WebSocket connection. There are no accounts and no saved sessions: rooms live in server memory and are cleaned up after a partner leaves.

It is a compact experiment in WebSocket coordination, not a hosted service or a replacement for established collaboration tools.

<p align="center">
  <img src="./assets/real-time-collab-with-strangers-demo.svg" alt="Browser demo showing two paired users editing the same code with a chat sidebar" width="900">
</p>

<details>
<summary><strong>Session transcript</strong></summary>

```text
A: waiting for a partner...
B: waiting for a partner...
server: paired room_... (A, B)
A: sync_request
server -> A: sync_state { code: "", language: "Python" }
A: code "def greet(name): ..."
server -> B: code_update { code: "def greet(name): ...", from: A }
B: chat "hi"
server -> A: chat { message: "hi", from: B }
```

</details>

## What it does

- **Random pairing** - the first waiting client is matched with the next arrival.
- **Live editing** - code updates and cursor positions are forwarded to the partner.
- **Language switching** - Python, JavaScript, TypeScript, HTML, CSS, Java, Go, Rust, C++, Ruby, and Bash.
- **Chat** - messages are HTML-escaped before delivery and capped at 2000 characters.
- **Room state** - the server keeps the current code and language so a partner can request a sync.
- **Health endpoint** - `GET /health` reports uptime, rooms, waiting clients, sessions, and memory usage.
- **Connection handling** - heartbeats detect dead sockets, and the client retries after an unexpected disconnect.

## Why use it

- **Pair programming practice** - collaborate with someone you do not know.
- **Code review** - get a second set of eyes on a small snippet.
- **Learning** - watch another developer approach the same problem in real time.
- **Experimentation** - study a minimal WebSocket pairing server with validation and limits.

## Install

### Requirements

| Requirement | Details |
|---|---|
| Node.js | 18 or newer (`engines` in `package.json`) |
| npm | Used for install and test scripts |
| Dependency | `ws` (^8.16.0); the client is a standalone `public/index.html` |
| Package index | `private: true`; install from source, not from npm |

### From source

```bash
git clone https://github.com/SaadEddine-ware/Real-time-collab-with-strangers.git
cd Real-time-collab-with-strangers
npm install
npm start
```

Open `http://localhost:3000`. To try pairing locally, open the page in two browser windows. The second visitor is matched with the first.

## Usage

1. Open the app; the client assigns a short ID and shows a waiting status.
2. Open a second window or send the URL to someone else.
3. When paired, type in the editor and use the toolbar dropdown to change language.
4. Use the sidebar input and Enter to chat.
5. Click **Leave** to end the session, or close the tab to disconnect.

`npm run dev` runs the same `server.js` entry point. `npm test` runs the Node test files in `tests/`.

## Configuration

Settings are read from environment variables at startup.

| Variable | Default | Description |
|---|---:|---|
| `PORT` | `3000` | HTTP and WebSocket port |
| `HOST` | `0.0.0.0` | Bind address |
| `MAX_WAITING` | `100` | Maximum clients in the waiting queue |
| `HEARTBEAT_INTERVAL` | `30000` | Ping interval in milliseconds |
| `HEARTBEAT_TIMEOUT` | `10000` | Missed-pong timeout in milliseconds |
| `RATE_LIMIT_MAX` | `20` | Allowed messages per socket per window |
| `RATE_LIMIT_WINDOW` | `1000` | Rate-limit window in milliseconds |
| `MAX_MESSAGE_SIZE` | `65536` | Maximum WebSocket message size in bytes |
| `ROOM_TTL` | `300000` | Delay before cleaning an abandoned room |
| `MAX_ROOMS` | `1000` | Maximum concurrent rooms |
| `NODE_ENV` | `development` | Set to `production` to enable CSP and HSTS headers |
| `ALLOWED_ORIGINS` | unset | Comma-separated CORS allowlist; unset allows all origins |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, or `debug` |

Example:

```bash
PORT=8080 NODE_ENV=production npm start
```

### Health check

```bash
curl http://localhost:3000/health
```

```json
{
  "uptime": 123.456,
  "rooms": 1,
  "waiting": 0,
  "sessions": 2,
  "memory": 12345678
}
```

## Protocol

Messages are JSON objects with a `type` field.

| Type | Direction | Description |
|---|---|---|
| `welcome` | server to client | Assigned short user ID |
| `waiting` | server to client | Queued for a partner |
| `paired` | server to client | Room ID and partner ID |
| `code` | client to server | Code update |
| `code_update` | server to client | Partner's code and cursor |
| `cursor` | client to server | Cursor position |
| `cursor_update` | server to client | Partner's cursor position |
| `chat` | both | Chat message with sender ID |
| `language` | client to server | Language change |
| `language_change` | server to client | Partner's language change |
| `sync_request` | client to server | Ask for current room state |
| `sync_state` | server to client | Current code and language |
| `leave` | client to server | End the session |
| `partner_left` | server to client | Partner disconnected or left |
| `error` | server to client | Full queue, rate limit, large message, or shutdown |

## Behavior notes

- User IDs are the first eight characters of `crypto.randomUUID()`; room IDs combine a timestamp and random bytes.
- Sessions and rooms are in memory only. A room is scheduled for cleanup after `ROOM_TTL` once a partner leaves.
- The client automatically retries the connection two seconds after an unexpected socket close. After clicking **Leave**, the UI asks for a refresh to pair again.
- Incoming messages are capped by `MAX_MESSAGE_SIZE`; code is limited to 100000 characters, chat to 2000, and language values must be in the allowed list.
- Per-socket rate limiting defaults to 20 messages per second. Heartbeats close sockets that miss a pong.
- Security headers include `nosniff`, `X-Frame-Options: DENY`, referrer policy, and path traversal protection. CSP and HSTS are added only when `NODE_ENV=production`.
- There are no accounts and no persisted history, but the server does log connect and disconnect events to stdout. Set `LOG_LEVEL` to control verbosity.
- CORS allows all origins unless `ALLOWED_ORIGINS` is set.

## Troubleshooting

<details>
<summary><strong>Port 3000 is already in use</strong></summary>

Start the server with a different port: `PORT=8080 npm start`, then open `http://localhost:8080`.

</details>

<details>
<summary><strong>The page stays in "waiting"</strong></summary>

Pairing needs two live clients. Open a second window, or share the URL with another person. If the waiting queue is full, the server sends an `error` message and closes the socket.

</details>

<details>
<summary><strong>The client keeps reconnecting</strong></summary>

The browser retries two seconds after a socket closes. Check that the server process is still running and that no proxy is terminating WebSocket upgrades. Use `curl http://localhost:3000/health` to confirm the server is alive.

</details>

<details>
<summary><strong>Messages are rejected as rate limited or too large</strong></summary>

Slow down code updates, or raise `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, and `MAX_MESSAGE_SIZE` for your deployment. Chat text is also truncated to 2000 characters.

</details>

## Development

```bash
git clone https://github.com/SaadEddine-ware/Real-time-collab-with-strangers.git
cd Real-time-collab-with-strangers
npm install
npm test
```

The server entry point is `server.js`; the client is `public/index.html`; WebSocket routing, rooms, sessions, heartbeats, rate limiting, and HTTP handling live under `src/`. `npm run lint` is currently a placeholder that prints a message rather than running a linter. There is no CI workflow in this repository.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
