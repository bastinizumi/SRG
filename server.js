'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { createGoldRateService } = require('./lib/gold-rate-service');

const PUBLIC_ROOT = path.resolve(__dirname);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function loadDotEnv(envPath = path.join(__dirname, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function isAllowedStaticPath(relPath) {
  if (relPath === 'index.html') return true;
  return /^(css|js|images)\/[a-zA-Z0-9._-]+$/.test(relPath);
}

function createAppServer(options = {}) {
  const goldService = options.goldService || createGoldRateService(options.serviceConfig);
  const allowedOrigin = options.allowedOrigin || process.env.ALLOWED_ORIGIN || '*';

  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    // Handle CORS preflight for API routes
    if (pathname.startsWith('/api/')) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, service: 'smart-rate-gold', time: new Date().toISOString() }));
      return;
    }

    if (pathname === '/api/gold-rate' && req.method === 'GET') {
      const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
      const result = await goldService.getRates({ forceRefresh });
      res.writeHead(result.statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result.body));
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (!isAllowedStaticPath(cleanRel)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const fullPath = path.resolve(PUBLIC_ROOT, cleanRel);
    if (!fullPath.startsWith(PUBLIC_ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.readFile(fullPath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : content);
    });
  });
}

if (require.main === module) {
  loadDotEnv();
  const port = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(port, () => {
    console.log(`Smart Rate Gold server running at http://localhost:${port}`);
  });
}

module.exports = { createAppServer, loadDotEnv };
