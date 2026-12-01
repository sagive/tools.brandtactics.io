import { NextResponse } from 'next/server';
import { query } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const users = await query<any>(
      'SELECT id, full_name, email FROM `users` ORDER BY `full_name` ASC'
    );

    return NextResponse.json({ users: users || [] });
  } catch (err: any) {
    console.error('[API users] Unexpected error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

