import crypto from 'crypto';

export function checkAccessCode(code) {
  // Open by default. Set REQUIRE_ACCESS_CODE=true (plus TRAINER_ACCESS_CODE) in Railway to lock the app again.
  if (process.env.REQUIRE_ACCESS_CODE !== 'true') return true;
  const want = String(process.env.TRAINER_ACCESS_CODE || '');
  const got = String(code || '');
  if (!want || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
