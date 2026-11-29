import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/mysql';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Ensures app_settings table exists in MySQL
 */
async function ensureSettingsTable() {
  await execute(`
    CREATE TABLE IF NOT EXISTS \`app_settings\` (
      \`id\` VARCHAR(64) PRIMARY KEY,
      \`webhook_secret\` VARCHAR(255) NULL,
      \`gemini_api_key\` VARCHAR(255) NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Ensure 'global' record exists
  const rows = await query<any>('SELECT id FROM `app_settings` WHERE `id` = "global" LIMIT 1');
  if (!rows || rows.length === 0) {
    await execute('INSERT INTO `app_settings` (`id`, `webhook_secret`) VALUES ("global", "bt_sec_994821a8")');
  }
}

export async function GET() {
  try {
    await ensureSettingsTable();
    const rows = await query<any>('SELECT webhook_secret FROM `app_settings` WHERE `id` = "global" LIMIT 1');
    const secret = rows[0]?.webhook_secret || process.env.WEBHOOK_SECRET || 'bt_sec_994821a8';
    return NextResponse.json({ success: true, webhook_secret: secret });
  } catch (err: any) {
    console.error('Error fetching settings:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const { webhook_secret } = await req.json();
    if (!webhook_secret) {
      return NextResponse.json({ error: 'webhook_secret is required' }, { status: 400 });
    }

    await ensureSettingsTable();
    await execute(
      'UPDATE `app_settings` SET `webhook_secret` = ? WHERE `id` = "global"',
      [webhook_secret.trim()]
    );

    return NextResponse.json({ success: true, message: 'Webhook secret saved successfully' });
  } catch (err: any) {
    console.error('Error updating settings:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
