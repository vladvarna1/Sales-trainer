import crypto from 'crypto';

export function checkAccessCode(code) {
  const want = String(process.env.TRAINER_ACCESS_CODE || '');
  const got = String(code || '');
  if (!want || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
