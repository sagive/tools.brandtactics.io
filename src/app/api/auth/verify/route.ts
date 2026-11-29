import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { query } from '@/lib/mysql';
import { createSessionResponse, JWT_SECRET, getBaseUrl } from '@/lib/auth';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');

  const baseUrl = getBaseUrl(req);

  if (!token) {
    return NextResponse.redirect(`${baseUrl}/login?error=Invalid login link`);
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      clockTolerance: 60, // allow 60s clock skew
    });
    if (!payload || !payload.email || payload.type !== 'magiclink') {
      return NextResponse.redirect(`${baseUrl}/login?error=Invalid or expired login link`);
    }

    const email = String(payload.email).toLowerCase().trim();
    const users = await query<any>(
      'SELECT * FROM `users` WHERE LOWER(`email`) = ? AND `status` = ? LIMIT 1',
      [email, 'active']
    );

    if (!users || users.length === 0) {
      return NextResponse.redirect(`${baseUrl}/login?error=Unauthorized: User not found or inactive`);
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

    return await createSessionResponse({
      id: user.id,
      email: user.email,
      full_name: user.full_name || '',
      role: user.role || 'staff',
      avatar_url: user.avatar_url || '',
      accessible_clients: Array.isArray(accessible) ? accessible : [],
      status: user.status || 'active',
    }, `${baseUrl}/dashboard`);
  } catch (err) {
    console.error('Magic link verification error:', err);
    return NextResponse.redirect(`${baseUrl}/login?error=Login link has expired. Please request a new one.`);
  }
}
