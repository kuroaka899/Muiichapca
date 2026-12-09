import { bypass, detectPlatform } from '../lib/scraper.js';

// Rate limit sederhana per instance (bukan pengganti rate limit beneran)
const hits = new Map();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  return list.length > MAX_PER_WINDOW;
}

// ---------- Cloudflare Turnstile ----------
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY || '';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

async function verifyTurnstile(token, ip) {
  if (!TURNSTILE_SECRET) {
    // Secret belum di-set di environment -> jangan diam-diam loloskan di production
    return { ok: false, reason: 'NOT_CONFIGURED' };
  }
  if (!token) return { ok: false, reason: 'MISSING_TOKEN' };

  const form = new URLSearchParams();
  form.append('secret', TURNSTILE_SECRET);
  form.append('response', token);
  if (ip && ip !== 'anon') form.append('remoteip', ip);

  try {
    const r = await fetch(TURNSTILE_VERIFY_URL, { method: 'POST', body: form });
    const data = await r.json();
    if (!data.success) {
      return { ok: false, reason: (data['error-codes'] || [])[0] || 'VERIFY_FAILED' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'VERIFY_UNREACHABLE' };
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET' && req.query?.detect) {
    return res.status(200).json(detectPlatform(String(req.query.detect)));
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ status: 'error', error: { message: 'Method not allowed' } });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'anon';
  if (limited(ip)) {
    return res.status(429).json({
      status: 'error',
      error: { code: 'RATE_LIMITED', message: 'Terlalu banyak request, tunggu sebentar ya.' },
    });
  }

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body || {};
  const url = String(body.url || '').trim();
  if (!url || url.length > 2048) {
    return res.status(400).json({
      status: 'error',
      error: { code: 'INVALID_URL', message: 'Masukkan link yang valid.' },
    });
  }

  // Verifikasi Cloudflare Turnstile sebelum lanjut proses bypass
  const turnstileToken = String(body['cf-turnstile-response'] || body.turnstileToken || '').trim();
  const check = await verifyTurnstile(turnstileToken, ip);
  if (!check.ok) {
    return res.status(403).json({
      status: 'error',
      error: {
        code: 'TURNSTILE_FAILED',
        message: 'Verifikasi antibot gagal, coba lagi ya.',
        reason: check.reason,
      },
    });
  }

  try {
    const out = await bypass(url, {
      fresh: Boolean(body.fresh),
      timeout: 55_000, // di bawah maxDuration Vercel
      probe: true,
    });

    // Kirim data yang dipakai UI saja (trace dibatasi biar ringan)
    return res.status(200).json({
      status: out.status,
      platform: out.platform,
      result: out.result,
      redirect: { count: out.redirect?.count, history: out.redirect?.history?.slice(0, 12) },
      engine: {
        status: out.engine?.status,
        processing_time: out.engine?.processing_time,
        processing_attempts: out.engine?.processing_attempts,
        challenge: out.engine?.challenge,
        handler: out.engine?.handler,
        trace: out.engine?.trace?.slice(-20),
      },
      cache: { status: out.cache?.status },
      error: out.error,
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      error: { code: 'UNEXPECTED_ERROR', message: error?.message || 'Server error' },
    });
  }
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
