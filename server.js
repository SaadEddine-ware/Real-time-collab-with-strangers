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
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  background: #0a0a12;
  color: #e0e0e0;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
#three-canvas {
  position: fixed;
  top: 0; left: 0;
  width: 100vw; height: 100vh;
  z-index: 0;
  pointer-events: none;
}
.header {
  position: relative;
  z-index: 1;
  padding: 14px 28px;
  background: rgba(15, 15, 26, 0.55);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(255,255,255,0.06);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}
.header h1 {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 1.5px;
  background: linear-gradient(135deg, #50fa7b, #8be9fd, #bd93f9, #ff79c6, #50fa7b);
  background-size: 300% 300%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: gradShift 4s ease infinite;
}
@keyframes gradShift {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
.status {
  font-size: 11px;
  padding: 5px 14px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(255,255,255,0.04);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255,255,255,0.06);
  transition: all 0.3s ease;
}
.status .dot {
  width: 7px; height: 7px;
  border-radius: 50%;
  display: inline-block;
  transition: box-shadow 0.3s ease;
}
.status.connecting { border-color: rgba(255,184,108,0.3); color: #ffb86c; }
.status.connecting .dot { background: #ffb86c; box-shadow: 0 0 8px #ffb86c; }
.status.connected { border-color: rgba(80,250,123,0.3); color: #50fa7b; }
.status.connected .dot { background: #50fa7b; box-shadow: 0 0 8px #50fa7b; }
.status.waiting { border-color: rgba(139,233,253,0.3); color: #8be9fd; }
.status.waiting .dot { background: #8be9fd; box-shadow: 0 0 8px #8be9fd; }
.status.paired { border-color: rgba(80,250,123,0.3); color: #50fa7b; }
.status.paired .dot { background: #50fa7b; box-shadow: 0 0 12px #50fa7b; }
.main {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1;
  overflow: hidden;
  gap: 1px;
  padding: 12px;
}
.editor-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: rgba(14, 14, 22, 0.5);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 12px;
  overflow: hidden;
  margin-right: 0;
}
.editor-pane .toolbar {
  padding: 8px 18px;
  background: rgba(10, 10, 15, 0.5);
  border-bottom: 1px solid rgba(255,255,255,0.05);
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 11px;
  color: #6272a4;
  flex-shrink: 0;
}
.editor-pane .toolbar select {
  background: rgba(10, 10, 15, 0.7);
  color: #e0e0e0;
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 11px;
  outline: none;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  transition: border-color 0.2s;
}
.editor-pane .toolbar select:focus { border-color: rgba(139,233,253,0.4); }
.editor-pane .toolbar select option { background: #0a0a12; }
.editor-pane textarea {
  flex: 1;
  background: rgba(0,0,0,0.3);
  border: none;
  outline: none;
  color: #f0f0f0;
  font-family: 'JetBrains Mono', 'Fira Code', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  padding: 18px 22px;
  resize: none;
  tab-size: 2;
  caret-color: #50fa7b;
}
.editor-pane textarea::selection { background: rgba(80,250,123,0.2); }
.editor-pane textarea::placeholder { color: rgba(98,114,164,0.5); }
.sidebar {
  width: 320px;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  background: rgba(14, 14, 22, 0.5);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 12px;
  overflow: hidden;
  margin-left: 12px;
}
.sidebar .chat-header {
  padding: 10px 18px;
  font-size: 11px;
  color: #8be9fd;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  font-weight: 700;
  border-bottom: 1px solid rgba(255,255,255,0.05);
  flex-shrink: 0;
  background: rgba(10,10,15,0.3);
}
.sidebar .chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 10px 18px;
}
.sidebar .chat-messages::-webkit-scrollbar { width: 4px; }
.sidebar .chat-messages::-webkit-scrollbar-track { background: transparent; }
.sidebar .chat-messages::-webkit-scrollbar-thumb { background: rgba(98,114,164,0.3); border-radius: 4px; }
.sidebar .chat-messages .msg { margin-bottom: 10px; font-size: 12px; }
.sidebar .chat-messages .msg .from {
  font-weight: 700;
  color: #bd93f9;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.sidebar .chat-messages .msg .text { color: #d0d0e0; margin-top: 3px; line-height: 1.4; }
.sidebar .chat-messages .msg.system { text-align: center; color: rgba(98,114,164,0.6); font-size: 11px; font-style: italic; }
.sidebar .chat-input {
  padding: 10px 18px;
  border-top: 1px solid rgba(255,255,255,0.05);
  display: flex;
  gap: 8px;
  flex-shrink: 0;
  background: rgba(10,10,15,0.3);
}
.sidebar .chat-input input {
  flex: 1;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 8px;
  color: #e0e0e0;
  padding: 8px 12px;
  font-size: 12px;
  outline: none;
  font-family: 'Inter', sans-serif;
  transition: border-color 0.2s;
}
.sidebar .chat-input input:focus { border-color: rgba(139,233,253,0.3); }
.sidebar .chat-input input::placeholder { color: rgba(98,114,164,0.4); }
.sidebar .chat-input button {
  background: rgba(139,233,253,0.08);
  border: 1px solid rgba(139,233,253,0.15);
  border-radius: 8px;
  color: #8be9fd;
  padding: 6px 14px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  font-family: 'Inter', sans-serif;
  transition: all 0.2s;
}
.sidebar .chat-input button:hover { background: rgba(139,233,253,0.18); border-color: rgba(139,233,253,0.3); box-shadow: 0 0 12px rgba(139,233,253,0.1); }
.sidebar .chat-input button:disabled { opacity: 0.3; cursor: default; }
.sidebar .info {
  padding: 12px 18px;
  font-size: 11px;
  color: rgba(98,114,164,0.6);
  text-align: center;
  border-top: 1px solid rgba(255,255,255,0.05);
  flex-shrink: 0;
}
.btn {
  padding: 7px 18px;
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 8px;
  background: rgba(255,255,255,0.04);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #6272a4;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  font-family: 'Inter', sans-serif;
  transition: all 0.2s;
}
.btn:hover { border-color: rgba(255,255,255,0.15); color: #f0f0f0; }
.btn.danger { color: #ff5555; border-color: rgba(255,85,85,0.25); background: rgba(255,85,85,0.06); }
.btn.danger:hover { background: rgba(255,85,85,0.15); border-color: rgba(255,85,85,0.4); box-shadow: 0 0 16px rgba(255,85,85,0.15); }
.toast {
  position: fixed;
  bottom: 28px;
  right: 28px;
  padding: 10px 20px;
  border-radius: 10px;
  font-size: 12px;
  background: rgba(30, 30, 46, 0.8);
  color: #f0f0f0;
  border: 1px solid rgba(255,255,255,0.06);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 8px 32px rgba(0,0,0,0.4);
  opacity: 0;
  transform: translateY(12px);
  transition: opacity 0.4s ease, transform 0.4s ease;
  pointer-events: none;
  z-index: 100;
}
.toast.show { opacity: 1; transform: translateY(0); }
</style>
</head>
<body>
<canvas id="three-canvas"></canvas>
<div class="header" id="headerEl">
    <h1 id="titleEl">&lt;&lt;stranger /&gt;code&gt;</h1>
    <div style="display:flex;gap:10px;align-items:center;">
        <div class="status connecting" id="status"><span class="dot"></span> connecting...</div>
        <button class="btn danger" id="leaveBtn" style="display:none">Leave</button>
    </div>
</div>
<div class="main" id="mainEl">
    <div class="editor-pane" id="editorPane">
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
    <div class="sidebar" id="sidebarEl">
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
// === Three.js Particle Background ===
(function initParticles() {
  var canvas = document.getElementById('three-canvas');
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  var particlesGeo = new THREE.BufferGeometry();
  var count = 800;
  var positions = new Float32Array(count * 3);
  var colors = new Float32Array(count * 3);
  var sizes = new Float32Array(count);
  var palette = [
    new THREE.Color(0x50fa7b),
    new THREE.Color(0x8be9fd),
    new THREE.Color(0xbd93f9),
    new THREE.Color(0xff79c6),
    new THREE.Color(0xffb86c)
  ];
  for (var i = 0; i < count; i++) {
    positions[i*3] = (Math.random() - 0.5) * 30;
    positions[i*3+1] = (Math.random() - 0.5) * 20;
    positions[i*3+2] = (Math.random() - 0.5) * 30 - 5;
    var c = palette[Math.floor(Math.random() * palette.length)];
    colors[i*3] = c.r;
    colors[i*3+1] = c.g;
    colors[i*3+2] = c.b;
    sizes[i] = Math.random() * 0.08 + 0.02;
  }
  particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  particlesGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  var particleTex = (function() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var ctx = c.getContext('2d');
    var grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  var material = new THREE.PointsMaterial({
    size: 0.12,
    map: particleTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    vertexColors: true,
    opacity: 0.7
  });
  var particles = new THREE.Points(particlesGeo, material);
  scene.add(particles);

  camera.position.z = 12;

  var mouse = { x: 0, y: 0 };
  document.addEventListener('mousemove', function(e) {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  window.addEventListener('resize', function() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function animate() {
    requestAnimationFrame(animate);
    particles.rotation.y += 0.0004;
    particles.rotation.x += 0.0001;
    particles.position.x += (mouse.x * 0.5 - particles.position.x) * 0.01;
    particles.position.y += (mouse.y * 0.3 - particles.position.y) * 0.01;
    renderer.render(scene, camera);
  }
  animate();
})();

// === GSAP Entrance Animations ===
gsap.from('#headerEl', { y: -40, opacity: 0, duration: 0.8, ease: 'power3.out' });
gsap.from('#editorPane', { x: -40, opacity: 0, duration: 0.8, delay: 0.2, ease: 'power3.out' });
gsap.from('#sidebarEl', { x: 40, opacity: 0, duration: 0.8, delay: 0.3, ease: 'power3.out' });

// === App Logic ===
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
