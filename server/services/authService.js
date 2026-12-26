import crypto from 'node:crypto';
import { config } from '../config/env.js';

/**
 * Сервіс автентифікації та авторизації (Node.js built-in crypto, без зайвих залежностей):
 * - Хешування паролів через scrypt + випадкова 16-байтна сіль
 * - Підпис та перевірка JWT-токенів (HS256 / HMAC-SHA256)
 */

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `scrypt$${salt}$${derivedKey}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) return false;
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, keyHex] = parts;
    const derived = crypto.scryptSync(String(plainPassword), salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }
  // Резервна сумісність із початковим демо-записом
  return String(plainPassword) === String(storedHash);
}

export function signToken({ userId, email }) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + config.jwtExpiresInHours * 3600;
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      email,
      iat: nowSec,
      exp: expSec
    })
  );

  const signingInput = `${header}.${payload}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', config.jwtSecret).update(signingInput).digest()
  );

  return `${signingInput}.${signature}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, payload, sig] = parts;
  const signingInput = `${header}.${payload}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', config.jwtSecret).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded.sub || (decoded.exp && decoded.exp < nowSec)) {
      return null;
    }
    return {
      userId: decoded.sub,
      email: decoded.email
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const verified = verifyToken(token);
  if (!verified) {
    return res.status(401).json({
      error: 'Потрібна авторизація. Увійдіть у свій акаунт або зареєструйтеся.'
    });
  }
  req.authUser = verified;
  next();
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  req.authUser = verifyToken(token);
  next();
}

/**
 * Генерує криптографічно підписаний верифікаційний код справжності підтвердженого скіла
 * Формат: SKY-XXXX-XXXX (HMAC-SHA256 від userId + skillId + дати верифікації)
 */
export function generateSkillVerificationCode({ userId, skillId, lastVerifiedAt = '' }) {
  const payload = `${userId}::${skillId}::${String(lastVerifiedAt || '').slice(0, 10)}`;
  const hex = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(payload)
    .digest('hex')
    .toUpperCase();
  return `SKY-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}
