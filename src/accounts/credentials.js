import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
const keyLength = 64;
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const missingAccountPassword = {
  salt: randomBytes(16).toString('hex'),
  digest: randomBytes(keyLength).toString('hex'),
};

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const digest = await deriveKey(password, salt, keyLength, scryptOptions);
  return { salt: salt.toString('hex'), digest: digest.toString('hex') };
}

export async function matchesPassword(password, stored = missingAccountPassword) {
  const salt = Buffer.from(stored.salt, 'hex');
  const digest = await deriveKey(password, salt, keyLength, scryptOptions);
  return timingSafeEqual(digest, Buffer.from(stored.digest, 'hex'));
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
