import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.vrm': 'model/gltf-binary',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);
const gzipCache = new Map(); // fullPath -> { mtimeMs, size, gzipped, raw }

const server = http.createServer((req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }

  const rawUrl = req.url || '/';
  const [urlPath, queryStr = ''] = rawUrl.split('?');
  let relPath = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  relPath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(__dirname, relPath);

  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found: ' + relPath);
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const isImmutable =
      ext === '.vrm' ||
      ext === '.glb' ||
      relPath.startsWith('vendor' + path.sep) ||
      relPath.startsWith('vendor/') ||
      queryStr.includes('v=');

    const commonHeaders = {
      'Content-Type': contentType,
      ETag: etag,
      'Cache-Control': isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*'
    };

    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, commonHeaders);
      res.end();
      return;
    }

    // Fast cached Gzip compression for HTML / JS / CSS / JSON / SVG (~75% bandwidth savings over public internet!)
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (COMPRESSIBLE.has(ext) && /\bgzip\b/i.test(acceptEnc)) {
      let cached = gzipCache.get(fullPath);
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
        try {
          const raw = fs.readFileSync(fullPath);
          const gzipped = zlib.gzipSync(raw, { level: 6 });
          cached = { mtimeMs: stat.mtimeMs, size: stat.size, gzipped };
          gzipCache.set(fullPath, cached);
        } catch {
          res.writeHead(500);
          res.end('Read Error');
          return;
        }
      }
      const headers = {
        ...commonHeaders,
        'Content-Encoding': 'gzip',
        Vary: 'Accept-Encoding',
        'Content-Length': String(cached.gzipped.length)
      };
      res.writeHead(200, headers);
      if (method === 'HEAD') {
        res.end();
      } else {
        res.end(cached.gzipped);
      }
      return;
    }

    // HTTP Range streaming for large binary VRM assets (zero full-file RAM buffering!)
    const rangeHeader = req.headers.range;
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
      const [sStr, eStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
      const start = sStr ? Number(sStr) : 0;
      const end = eStr ? Math.min(stat.size - 1, Number(eStr)) : stat.size - 1;
      if (start >= stat.size || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        ...commonHeaders,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Content-Length': String(end - start + 1)
      });
      if (method === 'HEAD') {
        res.end();
      } else {
        fs.createReadStream(fullPath, { start, end, highWaterMark: 256 * 1024 }).pipe(res);
      }
      return;
    }

    res.writeHead(200, {
      ...commonHeaders,
      'Content-Length': String(stat.size)
    });
    if (method === 'HEAD') {
      res.end();
    } else {
      fs.createReadStream(fullPath, { highWaterMark: 256 * 1024 }).pipe(res);
    }
  });
});

function getLanUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port} (${name})`);
      }
    }
  }
  return urls;
}

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, HOST, () => {
  console.log(`Sovereign Vessel 3D listening on ${HOST}:${PORT}`);
  console.log(`  Local: http://127.0.0.1:${PORT}`);
  for (const u of getLanUrls(PORT)) {
    console.log(`  LAN:   ${u}`);
  }
});
