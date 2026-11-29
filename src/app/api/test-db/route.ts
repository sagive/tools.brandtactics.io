import { NextResponse } from 'next/server';
import { query } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const tasks = await query<any>(`
      SELECT t.id, t.title, t.description, t.status, t.client_id, c.name as client_name, t.created_at, t.assignee
      FROM \`tasks\` t
      LEFT JOIN \`clients\` c ON t.client_id = c.id
      ORDER BY t.created_at DESC
      LIMIT 10
    `);

    return NextResponse.json({
      success: true,
      count: tasks.length,
      latest_tasks: tasks
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
