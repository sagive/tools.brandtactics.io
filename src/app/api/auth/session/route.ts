import { NextResponse } from 'next/server';
import { getSessionUser, destroySession } from '@/lib/auth';

// Session state is per-user: never let SiteGround's nginx / any CDN cache it,
// otherwise a cached "authenticated: false" is served to everyone and causes a login loop.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  Vary: 'Cookie',
};

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null }, { headers: NO_STORE });
  }
  return NextResponse.json({ authenticated: true, user }, { headers: NO_STORE });
}

export async function POST() {
  await destroySession();
  return NextResponse.json({ success: true, message: 'Logged out' }, { headers: NO_STORE });
}
