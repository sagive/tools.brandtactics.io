import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { executeDbOperation } from '@/lib/db-engine';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    await getSessionUser();
    const body = await req.json();
    const result = await executeDbOperation(body);

    const headers =
      result.status === 200 && body?.action === 'select'
        ? { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        : undefined;

    return NextResponse.json(result.body, { status: result.status, headers });
  } catch (err: any) {
    console.error('MySQL API Route Error:', err);
    return NextResponse.json({ error: err.message, data: [] }, { status: 500 });
  }
}
