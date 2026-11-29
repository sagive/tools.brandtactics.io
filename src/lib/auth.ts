import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { query } from './mysql';

export const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || process.env.CRON_SECRET || 'brandtactics_super_secure_auth_secret_2026'
);

export const COOKIE_NAME = 'bt_session_token';

/**
 * Returns the public origin (ignoring internal 0.0.0.0 reverse proxy host)
 */
export function getBaseUrl(req: Request): string {
  const forwardedHost = req.headers.get('x-forwarded-host');
  let host = forwardedHost || req.headers.get('host') || 'tools.brandtactics.io';
  // Strip internal ports if present
  if (host.includes('0.0.0.0') || host.includes('127.0.0.1')) {
    host = 'tools.brandtactics.io';
  }
  const isPublicHost = host === 'tools.brandtactics.io';
  const proto = isPublicHost
    ? 'https'
    : (req.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https'));
  return `${proto}://${host}`;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  avatar_url?: string;
  accessible_clients?: string[];
  status: string;
}

/**
 * Creates an encrypted JWT session cookie (valid for 30 days)
 */
export async function createSessionResponse(user: AuthUser, redirectUrl: string) {
  const token = await new SignJWT({
    userId: user.id,
    email: user.email.toLowerCase().trim(),
    role: user.role || 'staff',
    name: user.full_name || '',
    avatar_url: user.avatar_url || '',
    accessible_clients: user.accessible_clients || [],
    status: user.status || 'active',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(JWT_SECRET);

  const response = NextResponse.redirect(redirectUrl);
  response.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
  
  // Set on response headers
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  });

  // Also set on Next.js cookie store for guaranteed header propagation
  try {
    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
    });
  } catch (e) {
    // ignore if cookie store context is read-only
  }

  return response;
}

/**
 * Gets the current authenticated user from session cookie
 */
export async function getSessionUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) {
      return null;
    }

    const { payload } = await jwtVerify(token, JWT_SECRET, {
      clockTolerance: 60, // allow 60s clock skew
    });

    if (!payload || !payload.email) {
      return null;
    }

    const email = String(payload.email).toLowerCase().trim();

    // Baseline user from verified JWT payload (always reliable & instant)
    let fallbackAccessible: string[] = [];
    if (Array.isArray(payload.accessible_clients)) {
      fallbackAccessible = payload.accessible_clients as string[];
    }

    const authUser: AuthUser = {
      id: String(payload.userId || ''),
      email: email,
      full_name: String(payload.name || ''),
      role: String(payload.role || 'staff'),
      avatar_url: String(payload.avatar_url || ''),
      accessible_clients: fallbackAccessible,
      status: String(payload.status || 'active'),
    };

    // Try refreshing from MySQL users table, but never fail if DB is busy or syntax quirks occur
    try {
      const users = await query<any>(
        'SELECT * FROM `users` WHERE LOWER(`email`) = ? AND `status` = ? LIMIT 1',
        [email, 'active']
      );

      if (users && users.length > 0) {
        const u = users[0];
        let accessible = fallbackAccessible;
        if (u.accessible_clients) {
          try {
            accessible = typeof u.accessible_clients === 'string'
              ? JSON.parse(u.accessible_clients)
              : u.accessible_clients;
          } catch {
            accessible = fallbackAccessible;
          }
        }

        return {
          id: u.id,
          email: u.email,
          full_name: u.full_name || authUser.full_name,
          role: u.role || authUser.role,
          avatar_url: u.avatar_url || authUser.avatar_url,
          accessible_clients: Array.isArray(accessible) ? accessible : [],
          status: u.status || 'active',
        };
      }
    } catch (dbErr) {
      console.warn('getSessionUser DB query notice:', dbErr);
    }

    return authUser;
  } catch (err) {
    console.error('getSessionUser error:', err);
    return null;
  }
}

/**
 * Destroys session cookie on logout
 */
export async function destroySession() {
  try {
    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  } catch (e) {}
}
