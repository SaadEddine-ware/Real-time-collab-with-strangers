'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const logger = require('./logger');
const config = require('./config');

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (config.NODE_ENV === 'production') {
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com");
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

function setCORS(res, origin) {
  if (config.ALLOWED_ORIGINS) {
    if (config.ALLOWED_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function isPathSafe(requestedPath, rootDir) {
  const resolved = path.resolve(rootDir, requestedPath);
  return resolved.startsWith(rootDir);
}

function createHttpServer(clientHtml, deps) {
  const { roomManager, sessionManager } = deps;
  const publicDir = path.join(__dirname, '..', 'public');

  const server = http.createServer((req, res) => {
    const parsed = url.parse(req.url, true);
    const origin = req.headers.origin;

    // CORS
    setCORS(res, origin);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Security headers
    setSecurityHeaders(res);

    // Health endpoint
    if (parsed.pathname === '/health') {
      const stats = {
        uptime: process.uptime(),
        ...roomManager.getStats(),
        sessions: sessionManager.size,
        memory: process.memoryUsage().rss,
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(stats));
      return;
    }

    // Serve client HTML for root paths
    if (parsed.pathname === '/' || parsed.pathname === '/index.html' || parsed.pathname === '/client.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(clientHtml);
      return;
    }

    // Static file serving with path traversal protection
    const filePath = parsed.pathname;
    const safePath = path.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, '');

    if (!isPathSafe(safePath, publicDir)) {
      logger.warn('Path traversal attempt blocked: %s', filePath);
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    const fullPath = path.join(publicDir, safePath);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const ext = path.extname(fullPath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/plain' });
      res.end(fs.readFileSync(fullPath));
    } else {
      // Fallback to client HTML
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(clientHtml);
    }
  });

  // Handle WebSocket upgrade
  server.on('upgrade', (request, socket, head) => {
    deps.wss.handleUpgrade(request, socket, head, (ws) => {
      deps.wss.emit('connection', ws, request);
    });
  });

  return server;
}

module.exports = { createHttpServer };
