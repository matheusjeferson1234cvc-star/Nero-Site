'use strict';

// Servidor HTTP para hospedagem Node.js (Discloud e ambientes semelhantes).
// Reutiliza o mesmo handler da Vercel para manter autenticação, Discord e Supabase.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const ROOT = __dirname;
const apiHandler = require('./api/index.js');
const PORT = Number(process.env.PORT || 8080);
const HOST = '0.0.0.0';
const MAX_BODY = 10 * 1024 * 1024;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

// Equivalentes das rewrites usadas pela Vercel.
const rewrites = new Map([
  ['/api/time-off', ['time-off']],
  ['/api/warnings-preview', ['warnings-preview']],
  ['/api/announce', ['announce']],
  ['/api/announce-channels', ['announce-channels']],
  ['/api/invite', ['invite']],
  ['/api/metas', ['metas']],
  ['/api/exams', ['exams']],
  ['/mcp', ['nero-manager', 'mcp']],
  ['/.well-known/oauth-protected-resource', ['nero-manager', 'resource']],
  ['/.well-known/oauth-protected-resource/mcp', ['nero-manager', 'resource']],
  ['/.well-known/oauth-authorization-server', ['nero-manager', 'metadata']],
  ['/nero/oauth/authorize', ['nero-manager', 'authorize']],
  ['/nero/oauth/register', ['nero-manager', 'register']],
  ['/nero/oauth/token', ['nero-manager', 'token']],
  ['/nero/oauth/revoke', ['nero-manager', 'revoke']],
  ['/nero/oauth/resume', ['nero-manager', 'resume']]
]);

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Corpo da requisição muito grande'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve(undefined);
      const raw = Buffer.concat(chunks).toString('utf8');
      const type = String(req.headers['content-type'] || '').toLowerCase();
      try {
        if (type.includes('application/json') || /^[\s]*[\\[{]/.test(raw)) {
          return resolve(JSON.parse(raw));
        }
        if (type.includes('application/x-www-form-urlencoded')) {
          return resolve(Object.fromEntries(new URLSearchParams(raw)));
        }
        resolve(raw);
      } catch {
        reject(Object.assign(new Error('JSON inválido'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function attachVercelResponseHelpers(res) {
  res.status = code => {
    res.statusCode = Number(code) || 200;
    return res;
  };
  res.json = data => {
    if (res.writableEnded) return res;
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };
  res.send = data => {
    if (res.writableEnded) return res;
    if (Buffer.isBuffer(data) || typeof data === 'string') res.end(data);
    else res.json(data);
    return res;
  };
  res.redirect = (statusOrUrl, maybeUrl) => {
    const status = typeof statusOrUrl === 'number' ? statusOrUrl : 302;
    const target = typeof statusOrUrl === 'number' ? maybeUrl : statusOrUrl;
    res.statusCode = status;
    res.setHeader('Location', String(target || '/'));
    res.end();
    return res;
  };
}

function sendError(res, status, message) {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: message }));
}

async function handleApi(req, res, url) {
  // Mantém os endpoints próprios da área de recrutamento que já existem no projeto.
  const recruitmentMatch = url.pathname.match(/^\/recrutamento\/api\/([a-z0-9-]+)\/?$/i);
  if (recruitmentMatch) {
    const endpointPath = path.join(ROOT, 'recrutamento', 'api', recruitmentMatch[1] + '.js');
    if (!endpointPath.startsWith(path.join(ROOT, 'recrutamento', 'api') + path.sep) || !fs.existsSync(endpointPath)) {
      sendError(res, 404, 'Endpoint não encontrado');
      return true;
    }
    req.query = Object.fromEntries(url.searchParams);
    req.url = url.pathname + url.search;
    req.body = await parseBody(req);
    attachVercelResponseHelpers(res);
    const endpoint = require(endpointPath);
    await endpoint(req, res);
    if (!res.writableEnded) res.end();
    return true;
  }

  const route = rewrites.get(url.pathname);
  if (route) {
    req.centralRoute = route[0];
    req.query = Object.fromEntries(url.searchParams);
    if (route[1]) req.query.op = route[1];
  } else {
    const apiPrefix = '/api/';
    if (!url.pathname.startsWith(apiPrefix)) return false;
    req.centralRoute = url.pathname.slice(apiPrefix.length).replace(/\/$/, '');
    req.query = Object.fromEntries(url.searchParams);
    if (req.centralRoute === 'index' && req.query.centralRoute) {
      req.centralRoute = req.query.centralRoute;
    }
  }

  req.url = url.pathname + url.search;
  req.body = await parseBody(req);
  attachVercelResponseHelpers(res);
  await apiHandler(req, res);
  if (!res.writableEnded) res.end();
  return true;
}

function serveStatic(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
    res.setHeader('Allow', 'GET, HEAD');
    return sendError(res, 405, 'Método não permitido');
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendError(res, 400, 'Caminho inválido');
  }
  if (pathname === '/') pathname = '/index.html';

  const relative = path.normalize(pathname).replace(/^([/\\]|\.\.(?:[/\\]|$))+/, '');
  const filePath = path.resolve(ROOT, relative);
  if (!filePath.startsWith(ROOT + path.sep)) return sendError(res, 403, 'Acesso negado');

  // Nunca expor arquivos de ambiente, controle de versão ou código interno.
  const blocked = /(^|[/\\])(?:\.git|\.github|node_modules|tests|recrutamento\/sql)(?:[/\\]|$)|(^|[/\\])(?:\.env[^/\\]*|package-lock\.json|server\.js)$/i;
  if (blocked.test(relative) || /\.(?:sql|md|map)$/i.test(relative)) {
    return sendError(res, 404, 'Arquivo não encontrado');
  }

  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) return sendError(res, 404, 'Página não encontrada');
    res.statusCode = 200;
    res.setHeader('Content-Type', mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', path.extname(filePath) === '.html' ? 'no-store' : 'public, max-age=3600');
    res.setHeader('Content-Length', stat.size);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).on('error', () => {
      if (!res.headersSent) sendError(res, 500, 'Falha ao carregar arquivo');
      else res.destroy();
    }).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    return sendError(res, 400, 'URL inválida');
  }

  try {
    if (url.pathname === '/health' && ['GET', 'HEAD'].includes(req.method || 'GET')) {
      const body = JSON.stringify({ ok: true, service: 'nero-site', runtime: 'discloud' });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Length', Buffer.byteLength(body));
      return req.method === 'HEAD' ? res.end() : res.end(body);
    }
    if (url.pathname.startsWith('/api/') || rewrites.has(url.pathname)) {
      const handled = await handleApi(req, res, url);
      if (handled) return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    console.error('Erro ao processar requisição:', error);
    sendError(res, error.statusCode || 500, error.statusCode === 413
      ? 'Requisição muito grande'
      : error.statusCode === 400 ? 'JSON inválido' : 'Erro interno do servidor');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Nero site iniciado em http://${HOST}:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
