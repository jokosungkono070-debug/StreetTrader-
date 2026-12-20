'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_BYTES = 16 * 1024;
const SYMBOLS = new Set(['BTCUSD', 'XAUUSD']);
const DASHBOARD_DIR = path.join(__dirname, 'public');

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(payload));
}

function isAuthorized(request, body, webhookSecret) {
  const authorization = request.headers.authorization || '';
  const bearerSecret = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  const providedSecret = request.headers['x-webhook-secret'] || bearerSecret || body.secret;

  if (typeof providedSecret !== 'string') return false;
  const provided = Buffer.from(providedSecret);
  const expected = Buffer.from(webhookSecret);
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function normalizeSymbol(value) {
  if (typeof value !== 'string') return null;
  const symbol = value.trim().toUpperCase().split(':').pop().replace(/\.P$/, '');
  return SYMBOLS.has(symbol) ? symbol : null;
}

function numericValue(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeCandle(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const symbol = normalizeSymbol(body.symbol);
  const open = numericValue(body.open);
  const high = numericValue(body.high);
  const low = numericValue(body.low);
  const close = numericValue(body.close);
  const volume = body.volume === undefined ? null : numericValue(body.volume);

  if (
    !symbol ||
    open === null ||
    high === null ||
    low === null ||
    close === null ||
    (body.volume !== undefined && (volume === null || volume < 0)) ||
    low > high ||
    low > Math.min(open, close) ||
    high < Math.max(open, close)
  ) {
    return null;
  }

  const rawTime = body.time ?? body.timestamp;
  let time;
  if (rawTime === undefined) {
    time = new Date().toISOString();
  } else if (typeof rawTime === 'number' && Number.isFinite(rawTime)) {
    const milliseconds = rawTime < 1e12 ? rawTime * 1000 : rawTime;
    time = new Date(milliseconds).toISOString();
  } else if (typeof rawTime === 'string' && rawTime.trim()) {
    const parsedTime = Date.parse(rawTime);
    if (!Number.isFinite(parsedTime)) return null;
    time = new Date(parsedTime).toISOString();
  } else {
    return null;
  }

  return { symbol, time, open, high, low, close, volume };
}

async function readJsonBody(request, response) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      sendJson(response, 413, { error: 'Request body is too large' });
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(response, 400, { error: 'JSON body must be an object' });
      return null;
    }
    return body;
  } catch {
    sendJson(response, 400, { error: 'Request body must be valid JSON' });
    return null;
  }
}

function createApp({ webhookSecret } = {}) {
  if (typeof webhookSecret !== 'string' || webhookSecret.length === 0) {
    throw new Error('WEBHOOK_SECRET must be set to a non-empty value');
  }

  const latest = { BTCUSD: null, XAUUSD: null };

  return http.createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/health') {
      return sendJson(response, 200, { status: 'ok' });
    }

    if (request.method === 'GET' && request.url === '/latest') {
      return sendJson(response, 200, latest);
    }

    if (request.method === 'GET' && request.url === '/') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'",
        'X-Content-Type-Options': 'nosniff',
      });
      return fs.createReadStream(path.join(DASHBOARD_DIR, 'index.html')).pipe(response);
    }

    if (request.method === 'GET' && request.url === '/app.js') {
      response.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      return fs.createReadStream(path.join(DASHBOARD_DIR, 'app.js')).pipe(response);
    }

    if (request.method === 'POST' && request.url === '/webhook') {
      const body = await readJsonBody(request, response);
      if (body === null) return;

      if (!isAuthorized(request, body, webhookSecret)) {
        return sendJson(response, 401, { error: 'Unauthorized' });
      }

      const candle = normalizeCandle(body);
      if (!candle) {
        return sendJson(response, 400, {
          error: 'Invalid candle: provide a supported symbol and valid OHLC values',
        });
      }

      latest[candle.symbol] = candle;
      return sendJson(response, 202, { status: 'accepted', candle });
    }

    return sendJson(response, 404, { error: 'Not found' });
  });
}

if (require.main === module) {
  const server = createApp({ webhookSecret: process.env.WEBHOOK_SECRET });
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`StreetTrader listening on port ${PORT}`);
  });
}

module.exports = { createApp };
