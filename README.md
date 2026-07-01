# Stranger Code

**Real-time code collaboration with random developers from around the world.**

## What It Does

Stranger Code pairs you with a random developer for real-time collaborative coding. You share a code editor, can switch programming languages, and chat — all through a WebSocket connection.

It's like Google Docs for code, but anonymous and ephemeral. Connect, code, disconnect. No accounts, no history, no traces.

## Why Use It?

- **Pair programming practice** — collaborate with strangers
- **Code review** — get fresh eyes on your code
- **Learning** — see how others approach problems
- **Fun** — meet developers from different backgrounds
- **Privacy** — no accounts, no logging, no history

## How It Works

1. **Connect** — open the web app, you're assigned a random user ID
2. **Wait** — the server pairs you with another waiting user
3. **Code** — you share a real-time code editor
4. **Chat** — communicate with your partner via the built-in chat
5. **Disconnect** — leave anytime, the session ends

The server maintains WebSocket connections and synchronizes editor state between partners.

## Installation

```bash
git clone https://github.com/AKUMA-creator-ng/Real-time-collab-with-strangers
cd Real-time-collab-with-strangers
npm install
```

## Quick Start

```bash
npm start
```

Open http://localhost:3000 in your browser.

## Features

- **Random pairing** — connect with a random developer
- **Real-time editing** — see each other's code as you type
- **11 languages** — Python, JavaScript, TypeScript, HTML, CSS, Java, Go, Rust, C++, Ruby, Bash
- **Built-in chat** — communicate with your partner
- **Auto-reconnect** — reconnects automatically on disconnect
- **Security headers** — CSP, X-Frame-Options, rate limiting

## How to Use

1. Open http://localhost:3000
2. Wait for "Paired with ..." message
3. Start typing code in the editor
4. Use the language dropdown to switch languages
5. Chat with your partner in the sidebar
6. Click "Leave" to disconnect

## Controls

| Action | How |
|--------|-----|
| Type code | Just type in the editor |
| Switch language | Use the dropdown in the toolbar |
| Chat | Type in the chat input and press Enter |
| Leave | Click the "Leave" button |

## Configuration

All settings via environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `HOST` | 0.0.0.0 | Bind address |
| `MAX_WAITING` | 100 | Max users in waiting queue |
| `RATE_LIMIT_MAX` | 20 | Max messages per second per socket |
| `RATE_LIMIT_WINDOW` | 1000 | Rate limit window (ms) |
| `ROOM_TTL` | 300000 | Room cleanup delay (ms) |
| `MAX_ROOMS` | 1000 | Max concurrent rooms |
| `NODE_ENV` | development | Set to "production" for CSP headers |
| `LOG_LEVEL` | info | error, warn, info, debug |

Example:
```bash
PORT=8080 NODE_ENV=production npm start
```

## API

### Health Check
```bash
curl http://localhost:3000/health
```

```json
{
  "uptime": 123.456,
  "rooms": 5,
  "waiting": 2,
  "sessions": 10,
  "memory": 12345678
}
```

## Security Features

- **Path traversal protection** — static files served safely
- **Input validation** — code size limits (100KB), chat sanitization (2000 chars), language whitelist
- **Security headers** — CSP, X-Frame-Options, X-Content-Type-Options, HSTS (in production)
- **Rate limiting** — per-socket message throttling (20 msg/sec)
- **Heartbeat** — detects and terminates dead connections
- **Cryptographic IDs** — uses `crypto.randomUUID()` instead of `Math.random()`
- **HTML escaping** — all user content escaped before rendering

## Architecture

```
server.js              Entry point
src/
  config.js            Environment-based configuration
  logger.js            Structured logging with levels
  crypto.js            Secure ID generation
  room.js              Room lifecycle management
  sessions.js          Session tracking
  heartbeat.js         Connection health monitoring
  ratelimit.js         Per-socket rate limiting
  handler.js           WebSocket message routing + validation
  http-server.js       HTTP server with security headers + path traversal fix
public/
  index.html           Client application (standalone)
tests/
  *.test.js            Unit tests
```

## WebSocket Protocol

Messages are JSON with a `type` field:

| Type | Direction | Description |
|------|-----------|-------------|
| `welcome` | Server→Client | Assigned user ID |
| `waiting` | Server→Client | Waiting for partner |
| `paired` | Server→Client | Connected with partner |
| `code` | Client→Server | Code update |
| `code_update` | Server→Client | Partner's code |
| `cursor` | Client→Server | Cursor position |
| `chat` | Client↔Server | Chat message |
| `language` | Client→Server | Language change |
| `sync_request` | Client→Server | Request current state |
| `sync_state` | Server→Client | Current code + language |
| `leave` | Client→Server | Leave session |
| `partner_left` | Server→Client | Partner disconnected |

## Testing

```bash
npm test
```

## License

GPLv3
