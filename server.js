const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;

let wss;
try {
  const ws = require('ws');
  wss = new ws.Server({ noServer: true });

  const rooms = new Map();
  const waiting = [];
  const userSessions = new Map();

  wss.on('connection', (socket, req) => {
    const userId = Math.random().toString(36).slice(2, 8);
    let room = null;
    let partner = null;

    socket.send(JSON.stringify({ type: 'welcome', userId }));

    if (waiting.length > 0) {
      partner = waiting.shift();
      room = 'room_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      rooms.set(room, [socket, partner.socket]);
      partner.socket.send(JSON.stringify({
        type: 'paired', room, userId: partner.userId, partnerId: userId
      }));
      socket.send(JSON.stringify({
        type: 'paired', room, userId, partnerId: partner.userId
      }));
      userSessions.set(socket, { userId, room, partner: partner.socket });
      userSessions.set(partner.socket, { userId: partner.userId, room, partner: socket });
    } else {
      waiting.push({ socket, userId });
      socket.send(JSON.stringify({
        type: 'waiting',
        message: 'Waiting for a partner to join...'
      }));
    }

    socket.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }

      const session = userSessions.get(socket);
      if (!session) return;

      switch (msg.type) {
        case 'code':
          if (session.partner && session.partner.readyState === ws.OPEN) {
            session.partner.send(JSON.stringify({
              type: 'code_update',
              code: msg.code,
              cursor: msg.cursor,
              from: session.userId
            }));
          }
          break;
        case 'cursor':
          if (session.partner && session.partner.readyState === ws.OPEN) {
            session.partner.send(JSON.stringify({
              type: 'cursor_update',
              cursor: msg.cursor,
              from: session.userId
            }));
          }
          break;
        case 'chat':
          if (session.partner && session.partner.readyState === ws.OPEN) {
            session.partner.send(JSON.stringify({
              type: 'chat',
              message: msg.message,
              from: session.userId
            }));
          }
          break;
        case 'language':
          if (session.partner && session.partner.readyState === ws.OPEN) {
            session.partner.send(JSON.stringify({
              type: 'language_change',
              language: msg.language,
              from: session.userId
            }));
          }
          break;
        case 'leave':
          if (session.partner && session.partner.readyState === ws.OPEN) {
            session.partner.send(JSON.stringify({
              type: 'partner_left',
              message: 'Your partner has left.'
            }));
          }
          cleanup(socket);
          break;
        default:
          break;
      }
    });

    socket.on('close', () => {
      const session = userSessions.get(socket);
      if (session && session.partner && session.partner.readyState === ws.OPEN) {
        session.partner.send(JSON.stringify({
          type: 'partner_left', message: 'Your partner disconnected.'
        }));
      }
      cleanup(socket);
      const idx = waiting.findIndex(w => w.socket === socket);
      if (idx >= 0) waiting.splice(idx, 1);
    });

    function cleanup(sock) {
      const s = userSessions.get(sock);
      if (s) {
        userSessions.delete(s.partner);
        userSessions.delete(sock);
        if (s.room) rooms.delete(s.room);
      }
    }
  });
} catch (e) {
  console.log('WebSocket module not available, running in file-only mode');
}

const CLIENT_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Real-time Collab with Strangers</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #0a0a0f; color: #e0e0e0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; min-height: 100vh; display: flex; flex-direction: column; }
.header { padding: 12px 24px; background: #0f0f1a; border-bottom: 1px solid #1a1a2e; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0; }
.header h1 { font-size: 14px; font-weight: 700; letter-spacing: 1px; }
.header h1 .s { color: #6272a4; }
.header h1 .r { color: #50fa7b; }
.header h1 .t { color: #ff5555; }
.status { font-size: 11px; padding: 4px 12px; border-radius: 12px; display: flex; align-items: center; gap: 6px; }
.status .dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
.status.connecting { background: #ffb86c22; color: #ffb86c; }
.status.connected { background: #50fa7b22; color: #50fa7b; }
.status.waiting { background: #8be9fd22; color: #8be9fd; }
.status.paired { background: #50fa7b22; color: #50fa7b; }
.main { display: flex; flex: 1; overflow: hidden; }
.editor-pane { flex: 1; display: flex; flex-direction: column; }
.editor-pane .toolbar { padding: 6px 16px; background: #0e0e15; border-bottom: 1px solid #1a1a2e; display: flex; gap: 8px; align-items: center; font-size: 11px; color: #6272a4; flex-shrink: 0; }
.editor-pane .toolbar select { background: #0a0a0f; color: #e0e0e0; border: 1px solid #1a1a2e; border-radius: 3px; padding: 2px 6px; font-size: 11px; outline: none; }
.editor-pane .toolbar select:focus { border-color: #6272a4; }
.editor-pane textarea { flex: 1; background: #0a0a0f; border: none; outline: none; color: #f8f8f2; font-family: 'Courier New', monospace; font-size: 13px; line-height: 1.5; padding: 16px 20px; resize: none; tab-size: 2; }
.editor-pane textarea::selection { background: #ff555533; }
.sidebar { width: 320px; background: #0e0e15; border-left: 1px solid #1a1a2e; display: flex; flex-direction: column; flex-shrink: 0; }
.sidebar .chat-header { padding: 8px 16px; font-size: 11px; color: #6272a4; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #1a1a2e; flex-shrink: 0; }
.sidebar .chat-messages { flex: 1; overflow-y: auto; padding: 8px 16px; }
.sidebar .chat-messages .msg { margin-bottom: 8px; font-size: 12px; }
.sidebar .chat-messages .msg .from { font-weight: 600; color: #6272a4; font-size: 10px; text-transform: uppercase; }
.sidebar .chat-messages .msg .text { color: #c0c0d0; margin-top: 2px; }
.sidebar .chat-messages .msg.system { text-align: center; color: #44475a; font-size: 11px; font-style: italic; }
.sidebar .chat-input { padding: 8px 16px; border-top: 1px solid #1a1a2e; display: flex; gap: 8px; flex-shrink: 0; }
.sidebar .chat-input input { flex: 1; background: #0a0a0f; border: 1px solid #1a1a2e; border-radius: 4px; color: #e0e0e0; padding: 6px 8px; font-size: 12px; outline: none; }
.sidebar .chat-input input:focus { border-color: #6272a4; }
.sidebar .chat-input button { background: transparent; border: 1px solid #1a1a2e; border-radius: 4px; color: #6272a4; padding: 4px 10px; cursor: pointer; font-size: 11px; }
.sidebar .chat-input button:hover { border-color: #6272a4; color: #f8f8f2; }
.sidebar .info { padding: 12px 16px; font-size: 11px; color: #44475a; text-align: center; border-top: 1px solid #1a1a2e; flex-shrink: 0; }
.btn { padding: 6px 16px; border: 1px solid #1a1a2e; border-radius: 4px; background: transparent; color: #6272a4; cursor: pointer; font-size: 11px; }
.btn:hover { border-color: #6272a4; color: #f8f8f2; }
.btn.danger { color: #ff5555; border-color: #ff5555; }
.btn.danger:hover { background: #ff5555; color: #fff; }
.toast { position: fixed; bottom: 24px; right: 24px; padding: 8px 16px; border-radius: 4px; font-size: 11px; background: #1e1e2e; color: #f8f8f2; border: 1px solid #44475a; opacity: 0; transition: opacity 0.3s; pointer-events: none; }
.toast.show { opacity: 1; }
</style>
</head>
<body>
<div class="header">
    <h1><span class="s"><<</span> <span class="r">stranger</span> <span class="t">/>code</span></h1>
    <div style="display:flex;gap:8px;align-items:center;">
        <div class="status connecting" id="status">connecting...</div>
        <button class="btn danger" id="leaveBtn" style="display:none">Leave</button>
    </div>
</div>
<div class="main">
    <div class="editor-pane">
        <div class="toolbar">
            <span>language:</span>
            <select id="langSelect">
                <option>Python</option><option>JavaScript</option><option>TypeScript</option>
                <option>HTML</option><option>CSS</option><option>Java</option>
                <option>Go</option><option>Rust</option><option>C++</option>
                <option>Ruby</option><option>Bash</option>
            </select>
            <span style="margin-left:auto;" id="userIndicator">you: <span id="userIdDisplay">--</span></span>
        </div>
        <textarea id="codeEditor" placeholder="Waiting for connection..." spellcheck="false" disabled></textarea>
    </div>
    <div class="sidebar">
        <div class="chat-header">Chat</div>
        <div class="chat-messages" id="chatMessages">
            <div class="msg system">Connect to start coding with a stranger</div>
        </div>
        <div class="chat-input">
            <input type="text" id="chatInput" placeholder="Type a message..." disabled>
            <button id="chatSendBtn" disabled>Send</button>
        </div>
        <div class="info" id="roomInfo">Not connected</div>
    </div>
</div>
<div class="toast" id="toast"></div>
<script>
const editor = document.getElementById('codeEditor');
const statusEl = document.getElementById('status');
const userIdDisplay = document.getElementById('userIdDisplay');
const langSelect = document.getElementById('langSelect');
const chatInput = document.getElementById('chatInput');
const chatSendBtn = document.getElementById('chatSendBtn');
const chatMessages = document.getElementById('chatMessages');
const leaveBtn = document.getElementById('leaveBtn');
const roomInfo = document.getElementById('roomInfo');

let ws = null;
let userId = null;
let connected = false;
let paired = false;
let toastTimeout = null;

function connect() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    ws = new WebSocket(proto + '//' + host);

    ws.onopen = function() {
        setStatus('connected', 'Connected, looking for partner...');
        editor.disabled = true;
        editor.placeholder = 'Waiting for partner...';
    };

    ws.onmessage = function(e) {
        var msg = JSON.parse(e.data);
        switch (msg.type) {
            case 'welcome':
                userId = msg.userId;
                userIdDisplay.textContent = userId;
                setStatus('waiting', 'Waiting for a partner...');
                break;
            case 'waiting':
                setStatus('waiting', msg.message);
                break;
            case 'paired':
                paired = true;
                setStatus('paired', 'Paired with ' + msg.partnerId);
                editor.disabled = false;
                editor.placeholder = 'Start coding...';
                chatInput.disabled = false;
                chatSendBtn.disabled = false;
                leaveBtn.style.display = 'inline-block';
                roomInfo.textContent = 'Room: ' + msg.room + ' | Partner: ' + msg.partnerId;
                addChatMessage('system', 'Connected with ' + msg.partnerId + '! Say hi.');
                showToast('Paired with ' + msg.partnerId);
                break;
            case 'code_update':
                if (editor !== document.activeElement) {
                    editor.value = msg.code;
                }
                break;
            case 'cursor_update':
                break;
            case 'chat':
                addChatMessage(msg.from, msg.message);
                break;
            case 'language_change':
                langSelect.value = msg.language;
                showToast('Partner switched to ' + msg.language);
                break;
            case 'partner_left':
                setStatus('waiting', msg.message);
                paired = false;
                editor.disabled = true;
                editor.placeholder = 'Partner left. Reconnecting...';
                chatInput.disabled = true;
                chatSendBtn.disabled = true;
                leaveBtn.style.display = 'none';
                addChatMessage('system', 'Partner disconnected.');
                break;
        }
    };

    ws.onclose = function() {
        setStatus('connecting', 'Disconnected. Reconnecting...');
        connected = false;
        paired = false;
        setTimeout(connect, 2000);
    };

    ws.onerror = function() {
        setStatus('connecting', 'Connection error. Retrying...');
    };
}

function setStatus(cls, text) {
    statusEl.className = 'status ' + cls;
    statusEl.innerHTML = '<span class="dot"></span> ' + text;
}

function addChatMessage(from, text) {
    var div = document.createElement('div');
    div.className = 'msg';
    if (from === 'system') {
        div.className = 'msg system';
        div.textContent = text;
    } else {
        div.innerHTML = '<div class="from">' + from + '</div><div class="text">' + text.replace(/</g,'&lt;') + '</div>';
    }
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showToast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function() { t.classList.remove('show'); }, 3000);
}

// Editor events
editor.addEventListener('input', function() {
    if (ws && ws.readyState === WebSocket.OPEN && paired) {
        ws.send(JSON.stringify({ type: 'code', code: editor.value }));
    }
});

editor.addEventListener('keyup', function() {
    if (ws && ws.readyState === WebSocket.OPEN && paired) {
        ws.send(JSON.stringify({ type: 'cursor', cursor: editor.selectionStart }));
    }
});

// Language
langSelect.addEventListener('change', function() {
    if (ws && ws.readyState === WebSocket.OPEN && paired) {
        ws.send(JSON.stringify({ type: 'language', language: langSelect.value }));
    }
});

// Chat
chatSendBtn.addEventListener('click', sendChat);
chatInput.addEventListener('keyup', function(e) {
    if (e.key === 'Enter') sendChat();
});

function sendChat() {
    var msg = chatInput.value.trim();
    if (!msg || !ws || ws.readyState !== WebSocket.OPEN || !paired) return;
    ws.send(JSON.stringify({ type: 'chat', message: msg }));
    addChatMessage('you', msg);
    chatInput.value = '';
}

// Leave
leaveBtn.addEventListener('click', function() {
    if (ws) ws.send(JSON.stringify({ type: 'leave' }));
    paired = false;
    editor.disabled = true;
    editor.placeholder = 'Left the session. Refresh to reconnect.';
    chatInput.disabled = true;
    chatSendBtn.disabled = true;
    leaveBtn.style.display = 'none';
    setStatus('waiting', 'Left. Refresh to reconnect.');
});

connect();
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);
  let filePath = parsed.pathname === '/' ? '/index.html' : parsed.pathname;

  if (filePath === '/index.html' || filePath === '/client.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(CLIENT_HTML);
    return;
  }

  const file = path.join(__dirname, filePath);
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    const ext = path.extname(file);
    const mime = {
      '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
    };
    res.writeHead(200, { 'Content-Type': mime[ext] || 'text/plain' });
    res.end(fs.readFileSync(file));
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(CLIENT_HTML);
  }
});

server.on('upgrade', (request, socket, head) => {
  if (wss) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

server.listen(PORT, () => {
  console.log('[OK] Real-time collab server running on http://localhost:' + PORT);
  console.log('[OK] WebSocket available on ws://localhost:' + PORT);
});
