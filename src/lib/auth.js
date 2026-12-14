import { createNeonAuth } from '@neon/auth/next/server';
let instance;
export function getAuth() {
  if (!process.env.NEON_AUTH_COOKIE_SECRET || !process.env.NEON_AUTH_BASE_URL) throw new Error('Login belum dikonfigurasi. Atur NEON_AUTH_COOKIE_SECRET dan NEON_AUTH_BASE_URL pada Vercel.');
  if (!instance) instance = createNeonAuth({baseUrl:process.env.NEON_AUTH_BASE_URL,cookies:{secret:process.env.NEON_AUTH_COOKIE_SECRET}});
  return instance;
}