'use strict';

const fs = require('fs');
const path = require('path');
const ws = require('ws');

const config = require('./src/config');
const logger = require('./src/logger');
const { generateUserId } = require('./src/crypto');
const RoomManager = require('./src/room');
const SessionManager = require('./src/sessions');
const HeartbeatManager = require('./src/heartbeat');
const RateLimiter = require('./src/ratelimit');
const { handleMessage, cleanup, sendSafe } = require('./src/handler');
const { createHttpServer } = require('./src/http-server');

// Load client HTML
const clientHtmlPath = path.join(__dirname, 'public', 'index.html');
let clientHtml;
try {
  clientHtml = fs.readFileSync(clientHtmlPath, 'utf-8');
} catch {
  // Fallback to embedded HTML if public/index.html doesn't exist
  clientHtml = fs.readFileSync(path.join(__dirname, 'client.html'), 'utf-8');
}

// Initialize managers
const roomManager = new RoomManager();
const sessionManager = new SessionManager();
const heartbeatManager = new HeartbeatManager();
const rateLimiter = new RateLimiter();

const deps = { roomManager, sessionManager, heartbeatManager, rateLimiter, wss: null };

// Create HTTP server
const server = createHttpServer(clientHtml, deps);

// Create WebSocket server
const wss = new ws.Server({ noServer: true });
deps.wss = wss;

wss.on('connection', (socket, req) => {
  const userId = generateUserId();
  logger.info('User connected: %s from %s', userId, req.socket.remoteAddress);

  socket.send(JSON.stringify({ type: 'welcome', userId }));
  heartbeatManager.start(socket);

  // Try to pair with waiting user
  const pairResult = roomManager.pair(socket, userId);
  if (pairResult) {
    const { roomId, partnerSocket, partnerId } = pairResult;
    sendSafe(partnerSocket, {
      type: 'paired', room: roomId, userId: partnerId, partnerId: userId,
    });
    sendSafe(socket, {
      type: 'paired', room: roomId, userId, partnerId,
    });
    sessionManager.set(socket, { userId, room: roomId, partner: partnerSocket });
    sessionManager.set(partnerSocket, { userId: partnerId, room: roomId, partner: socket });
  } else if (roomManager.waiting.length >= config.MAX_WAITING) {
    sendSafe(socket, { type: 'error', message: 'Server full, try again later.' });
    socket.close();
    return;
  } else {
    roomManager.addWaiting(socket, userId);
    sendSafe(socket, { type: 'waiting', message: 'Waiting for a partner to join...' });
  }

  socket.on('message', (raw) => {
    handleMessage(raw, socket, deps);
  });

  socket.on('close', () => {
    const session = sessionManager.get(socket);
    if (session && session.partner) {
      sendSafe(session.partner, {
        type: 'partner_left', message: 'Your partner disconnected.',
      });
    }
    cleanup(socket, deps);
    heartbeatManager.stop(socket);
    rateLimiter.remove(socket);
    logger.info('User disconnected: %s', userId);
  });

  socket.on('error', (err) => {
    logger.error('Socket error for %s: %s', userId, err.message);
    cleanup(socket, deps);
  });
});

// Graceful shutdown
function shutdown() {
  logger.info('Shutting down...');
  wss.clients.forEach((client) => {
    sendSafe(client, { type: 'error', message: 'Server shutting down' });
    client.close();
  });
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
server.listen(config.PORT, config.HOST, () => {
  logger.info('Server running at http://%s:%d', config.HOST, config.PORT);
  logger.info('WebSocket available at ws://%s:%d', config.HOST, config.PORT);
  logger.info('Health check at http://%s:%d/health', config.HOST, config.PORT);
});
