import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../middleware/http';

const keyLength = 64;
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = 'scrypt-v1';
let inProgress = 0;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  if (inProgress >= 4) throw new HttpError(503, 'Authentication is busy. Try again shortly.');
  inProgress++;
  try {
    return await new Promise((resolve, reject) => {
      scrypt(password, salt, keyLength, options, (error, key) => {
        if (error) reject(error);
        else resolve(key);
      });
    });
  } finally {
    inProgress--;
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${format}:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string | undefined) {
  const [version, salt, key] = encoded?.split(':') ?? [];
  const valid = version === format && /^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{128}$/.test(key);
  const derived = await derive(password, valid ? Buffer.from(salt, 'hex') : Buffer.alloc(16));
  return valid && timingSafeEqual(derived, Buffer.from(key, 'hex'));
}
