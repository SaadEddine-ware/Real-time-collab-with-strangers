'use strict';

const config = require('./config');
const logger = require('./logger');
const { generateUserId } = require('./crypto');

const ALLOWED_LANGUAGES = new Set([
  'Python', 'JavaScript', 'TypeScript', 'HTML', 'CSS',
  'Java', 'Go', 'Rust', 'C++', 'Ruby', 'Bash',
]);

const MAX_CODE_SIZE = 100000; // 100KB
const MAX_CHAT_LENGTH = 2000;

function sendSafe(socket, data) {
  if (socket && socket.readyState === 1) { // WebSocket.OPEN
    try {
      socket.send(typeof data === 'string' ? data : JSON.stringify(data));
    } catch (err) {
      logger.debug('Error sending to socket: %s', err.message);
    }
  }
}

function handleMessage(raw, socket, deps) {
  const { roomManager, sessionManager, heartbeatManager, rateLimiter } = deps;

  // Validate message size
  if (Buffer.byteLength(raw, 'utf8') > config.MAX_MESSAGE_SIZE) {
    sendSafe(socket, { type: 'error', message: 'Message too large' });
    return;
  }

  // Rate limiting
  if (rateLimiter.isLimited(socket)) {
    sendSafe(socket, { type: 'error', message: 'Rate limited' });
    return;
  }

  // Parse JSON
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return; // Silent drop for malformed JSON
  }

  const session = sessionManager.get(socket);
  if (!session) return;

  switch (msg.type) {
    case 'code':
      handleCode(msg, socket, session, roomManager, sessionManager);
      break;
    case 'cursor':
      handleCursor(msg, socket, session, sessionManager);
      break;
    case 'chat':
      handleChat(msg, socket, session, sessionManager);
      break;
    case 'language':
      handleLanguage(msg, socket, session, roomManager, sessionManager);
      break;
    case 'sync_request':
      handleSyncRequest(socket, session, roomManager);
      break;
    case 'leave':
      handleLeave(socket, session, roomManager, sessionManager, heartbeatManager);
      break;
  }
}

function handleCode(msg, socket, session, roomManager, sessionManager) {
  // Validate code is a string and within size limits
  if (typeof msg.code !== 'string' || msg.code.length > MAX_CODE_SIZE) {
    return;
  }

  if (session.room) {
    const room = roomManager.getRoom(session.room);
    if (room) room.code = msg.code;
  }

  sendSafe(session.partner, {
    type: 'code_update',
    code: msg.code,
    cursor: msg.cursor,
    from: session.userId,
  });
}

function handleCursor(msg, socket, session, sessionManager) {
  sendSafe(session.partner, {
    type: 'cursor_update',
    cursor: msg.cursor,
    from: session.userId,
  });
}

function handleChat(msg, socket, session, sessionManager) {
  if (typeof msg.message !== 'string' || msg.message.length > MAX_CHAT_LENGTH) {
    return;
  }

  // Sanitize: escape HTML entities
  const sanitized = msg.message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .substring(0, MAX_CHAT_LENGTH);

  sendSafe(session.partner, {
    type: 'chat',
    message: sanitized,
    from: session.userId,
  });
}

function handleLanguage(msg, socket, session, roomManager, sessionManager) {
  const lang = msg.language;
  if (typeof lang !== 'string' || !ALLOWED_LANGUAGES.has(lang)) {
    return; // Reject invalid language
  }

  if (session.room) {
    const room = roomManager.getRoom(session.room);
    if (room) room.language = lang;
  }

  sendSafe(session.partner, {
    type: 'language_change',
    language: lang,
    from: session.userId,
  });
}

function handleSyncRequest(socket, session, roomManager) {
  if (session.room) {
    const room = roomManager.getRoom(session.room);
    if (room) {
      sendSafe(socket, {
        type: 'sync_state',
        code: room.code || '',
        language: room.language || 'Python',
      });
    }
  }
}

function handleLeave(socket, session, roomManager, sessionManager, heartbeatManager) {
  sendSafe(session.partner, {
    type: 'partner_left',
    message: 'Your partner has left.',
  });
  cleanup(socket, deps);
}

function cleanup(socket, deps) {
  const { roomManager, sessionManager, heartbeatManager, rateLimiter } = deps;

  heartbeatManager.stop(socket);
  rateLimiter.remove(socket);

  const session = sessionManager.get(socket);
  if (session) {
    const partnerSock = session.partner;
    if (partnerSock && sessionManager.has(partnerSock)) {
      sessionManager.delete(partnerSock);
      heartbeatManager.stop(partnerSock);
      rateLimiter.remove(partnerSock);
    }
    sessionManager.delete(socket);

    if (session.room) {
      const room = roomManager.getRoom(session.room);
      if (room) {
        room.partnerLeft = true;
        roomManager.scheduleRoomCleanup(session.room);
      }
    }
  }

  roomManager.removeWaiting(socket);
}

module.exports = { handleMessage, cleanup, sendSafe, ALLOWED_LANGUAGES };
