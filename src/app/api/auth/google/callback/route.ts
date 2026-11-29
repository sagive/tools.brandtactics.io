import { NextResponse } from 'next/server';
import { query } from '@/lib/mysql';
import { createSessionResponse, getBaseUrl } from '@/lib/auth';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  const baseUrl = getBaseUrl(req);

  if (error || !code) {
    return NextResponse.redirect(`${baseUrl}/login?error=Google authentication cancelled`);
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/google/callback`;

    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';

    // 1. Exchange code for access token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      console.error('Failed to get Google token:', tokenData);
      return NextResponse.redirect(`${baseUrl}/login?error=Failed to verify Google account`);
    }

    // 2. Fetch Google profile info
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const googleUser = await userRes.json();

    if (!googleUser.email) {
      return NextResponse.redirect(`${baseUrl}/login?error=No email returned from Google`);
    }

    const email = String(googleUser.email).toLowerCase().trim();

    // 3. Strict security check against MySQL users table
    const users = await query<any>(
      'SELECT * FROM `users` WHERE LOWER(`email`) = ? LIMIT 1',
      [email]
    );

    if (!users || users.length === 0) {
      console.warn(`Unauthorized login attempt by non-member: ${email}`);
      return NextResponse.redirect(`${baseUrl}/login?error=Unauthorized: Email not registered in Brandtactics Tools`);
    }

    const user = users[0];
    if (user.status !== 'active') {
      return NextResponse.redirect(`${baseUrl}/login?error=Account is deactivated or pending invitation`);
    }

    // 4. Create secure HTTP-only Session Cookie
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
      full_name: user.full_name || googleUser.name || '',
      role: user.role || 'staff',
      avatar_url: user.avatar_url || googleUser.picture || '',
      accessible_clients: Array.isArray(accessible) ? accessible : [],
      status: user.status || 'active',
    }, `${baseUrl}/dashboard`);
  } catch (err: any) {
    console.error('Google OAuth callback error:', err);
    return NextResponse.redirect(`${baseUrl}/login?error=Authentication failed. Please try again.`);
  }
}
