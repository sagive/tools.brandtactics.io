import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { query } from '@/lib/mysql';
import { createSessionResponse, JWT_SECRET } from '@/lib/auth';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');

  const redirectLoginUrl = new URL('/login', req.url);

  if (!token) {
    redirectLoginUrl.searchParams.set('error', 'Invalid login link');
    return NextResponse.redirect(redirectLoginUrl);
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      clockTolerance: 60, // allow 60s clock skew
    });
    if (!payload || !payload.email || payload.type !== 'magiclink') {
      redirectLoginUrl.searchParams.set('error', 'Invalid or expired login link');
      return NextResponse.redirect(redirectLoginUrl);
    }

    const email = String(payload.email).toLowerCase().trim();
    const users = await query<any>(
      'SELECT * FROM `users` WHERE LOWER(`email`) = ? AND `status` = ? LIMIT 1',
      [email, 'active']
    );

    if (!users || users.length === 0) {
      redirectLoginUrl.searchParams.set('error', 'User not found or inactive');
      return NextResponse.redirect(redirectLoginUrl);
    }

    const user = users[0];
    let accessible = [];
    if (user.accessible_clients) {
      try {
        accessible = typeof user.accessible_clients === 'string'
          ? JSON.parse(user.accessible_clients)
          : user.accessible_clients;
      } catch {
        accessible = [];
      }
    }

    const dashboardUrl = new URL('/dashboard', req.url);
    return await createSessionResponse({
      id: user.id,
      email: user.email,
      full_name: user.full_name || '',
      role: user.role || 'staff',
      avatar_url: user.avatar_url || '',
      accessible_clients: Array.isArray(accessible) ? accessible : [],
      status: user.status || 'active',
    }, dashboardUrl.toString());
  } catch (err) {
    console.error('Magic link verification error:', err);
    redirectLoginUrl.searchParams.set('error', 'Login link has expired. Please request a new one.');
    return NextResponse.redirect(redirectLoginUrl);
  }
}
