import { NextResponse } from 'next/server';
import { query } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id || !/^[a-zA-Z0-9-]+$/.test(id)) {
      return new NextResponse('Invalid image ID', { status: 400 });
    }

    const rows = await query<{ mime_type: string; data: Buffer }>(
      'SELECT `mime_type`, `data` FROM `uploaded_images` WHERE `id` = ? LIMIT 1',
      [id]
    );

    if (!rows || rows.length === 0 || !rows[0].data) {
      return new NextResponse('Image not found', { status: 404 });
    }

    const { mime_type, data } = rows[0];
    const body = Buffer.isBuffer(data) ? new Uint8Array(data) : new Uint8Array(Buffer.from(data));

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': mime_type || 'image/jpeg',
        'Content-Length': String(body.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: any) {
    console.error('[API media/[id]] Error:', error);
    return new NextResponse('Failed to load image', { status: 500 });
  }
}
