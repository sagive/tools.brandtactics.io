import { NextResponse } from 'next/server';
import { execute } from '@/lib/mysql';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

let ensuredMediaTable: Promise<void> | null = null;

function ensureMediaTable(): Promise<void> {
  if (!ensuredMediaTable) {
    ensuredMediaTable = execute(`
      CREATE TABLE IF NOT EXISTS \`uploaded_images\` (
        \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
        \`mime_type\` VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
        \`file_name\` VARCHAR(255) NULL,
        \`client_id\` VARCHAR(64) NULL,
        \`data\` LONGBLOB NOT NULL,
        \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch((err) => {
      ensuredMediaTable = null;
      throw err;
    });
  }
  return ensuredMediaTable;
}

export async function POST(request: Request) {
  try {
    await ensureMediaTable();

    const formData = await request.formData();
    const file = formData.get('file');
    const clientId = String(formData.get('clientId') || 'general').slice(0, 64);

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'No image file provided' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Empty file' }, { status: 400 });
    }

    if (buffer.length > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image too large (max 10MB)' }, { status: 413 });
    }

    const id = crypto.randomUUID();
    const mimeType = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
    const fileName = (file.name || `${id}.jpg`).slice(0, 255);

    await execute(
      'INSERT INTO `uploaded_images` (`id`, `mime_type`, `file_name`, `client_id`, `data`) VALUES (?, ?, ?, ?, ?)',
      [id, mimeType, fileName, clientId, buffer]
    );

    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ||
      (request.headers.get('host')
        ? `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('host')}`
        : 'https://tools.brandtactics.io');

    const url = `${origin}/api/media/${id}`;

    return NextResponse.json({ success: true, id, url });
  } catch (error: any) {
    console.error('[API media/upload] Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to upload image' }, { status: 500 });
  }
}
