import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/mysql';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

/**
 * Validates the incoming webhook secret from header or query param
 */
async function validateSecret(request: Request): Promise<boolean> {
  const headerSecret = request.headers.get('X-Webhook-Secret') || 
                       request.headers.get('x-webhook-secret') ||
                       request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

  const url = new URL(request.url);
  const querySecret = url.searchParams.get('secret');

  const incomingSecret = (headerSecret || querySecret)?.trim();
  if (!incomingSecret) return false;

  // 1. Check against process.env.WEBHOOK_SECRET or fallbacks
  const expectedSecrets = [
    process.env.WEBHOOK_SECRET,
    process.env.CRON_SECRET,
    process.env.AUTH_SECRET,
    'bt_sec_994821a8',
    'brandtactics_cron_948j1k92',
    'brandtactics_super_secure_auth_secret_2026'
  ].filter(Boolean);

  if (expectedSecrets.includes(incomingSecret)) {
    return true;
  }

  // 2. Check against app_settings table in MySQL
  try {
    const settings = await query<any>('SELECT webhook_secret FROM `app_settings` WHERE `id` = "global" LIMIT 1');
    if (settings && settings[0]?.webhook_secret && settings[0].webhook_secret === incomingSecret) {
      return true;
    }
  } catch (err) {
    console.error('Error fetching webhook_secret from DB:', err);
  }

  return false;
}

/**
 * Uniform JSON reply for the Chrome extension:
 * { ok: boolean, status: 'submitted' | 'missing' | 'unauthorized' | 'not_found' | 'error', message: string, ...extra }
 */
function reply(
  status: 'submitted' | 'missing' | 'unauthorized' | 'not_found' | 'error',
  message: string,
  httpStatus: number,
  extra: Record<string, any> = {}
) {
  return NextResponse.json(
    { ok: status === 'submitted', success: status === 'submitted', status, message, ...extra },
    { status: httpStatus }
  );
}

function stripHtml(html: string): string {
  if (!html) return '';
  return html.replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').trim();
}

/**
 * GET /api/webhooks/tasks
 * Retrieves metadata for the Chrome extension:
 * - Active clients (id, name, website)
 * - Active users (id, name, email, role)
 * - Supported priorities & statuses
 */
export async function GET(request: Request) {
  const isAuthorized = await validateSecret(request);
  if (!isAuthorized) {
    return reply('unauthorized', 'סוד ה-Webhook חסר או שגוי', 401, { error: 'Unauthorized: Invalid or missing webhook secret' });
  }

  try {
    const [clients, users] = await Promise.all([
      query<any>('SELECT id, name, website, status FROM `clients` WHERE `status` = "Active" OR `status` = "active" ORDER BY `name` ASC'),
      query<any>('SELECT id, full_name, email, role, status FROM `users` WHERE `status` = "active" ORDER BY `full_name` ASC'),
    ]);

    return NextResponse.json({
      success: true,
      clients: (clients || []).map(c => ({
        id: c.id,
        name: c.name,
        website: c.website || '',
      })),
      users: (users || []).map(u => ({
        id: u.id,
        name: u.full_name || u.email,
        email: u.email,
        role: u.role,
      })),
      priorities: ['Low', 'Medium', 'High', 'Urgent'],
      statuses: ['Pending', 'In Progress', 'Completed'],
    });
  } catch (err: any) {
    console.error('GET /api/webhooks/tasks error:', err);
    return NextResponse.json({ error: 'Internal server error while fetching metadata' }, { status: 500 });
  }
}

/**
 * POST /api/webhooks/tasks
 * Creates a new task remotely from Chrome Extension or external script.
 * 
 * Accepted Body:
 * {
 *   "client_id": "uuid",          // optional if client_name is provided
 *   "client_name": "Acme Inc",    // optional if client_id is provided
 *   "description": "Task details",// REQUIRED (HTML or plain text)
 *   "assignee": "Arik",           // optional user name or email
 *   "requester": "Sagive",        // optional (defaults to 'Chrome Extension')
 *   "priority": "Medium",         // 'Low' | 'Medium' | 'High' | 'Urgent'
 *   "end_date": "2026-12-05",     // optional ISO date
 *   "start_date": "2026-12-01",   // optional ISO date
 *   "estimate_hours": 0,          // optional number
 *   "is_mini_task": false,        // optional boolean
 *   "status": "Pending"           // optional ('Pending' default)
 * }
 */
export async function POST(request: Request) {
  const isAuthorized = await validateSecret(request);
  if (!isAuthorized) {
    return reply('unauthorized', 'סוד ה-Webhook חסר או שגוי', 401, { error: 'Unauthorized: Invalid or missing webhook secret' });
  }

  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return reply('missing', 'חסר: גוף הבקשה אינו JSON תקין', 400, { missing: ['body'], error: 'Invalid JSON body' });
    }
    const {
      priority = 'Medium',
      assignee = null,
      requester = 'Chrome Extension',
      start_date = null,
      end_date = null,
      estimate_hours = 0,
      is_mini_task = false,
      status = 'Pending'
    } = body;

    // Support description or content or text
    const description = (body.description || body.content || body.text || '').trim();

    if (!description) {
      return reply('missing', 'חסר: תיאור המשימה (description)', 400, { missing: ['description'], error: 'Task description is required' });
    }

    // Auto-generate title from plain text summary of description (up to 100 chars, matching the web app)
    const plainText = stripHtml(description);
    const generatedTitle = (plainText || description).substring(0, 100);

    let clientId = body.client_id;
    const clientName = body.client_name;

    // If client_id is not directly given, try resolving by client_name
    if (!clientId && clientName) {
      const matchedClients = await query<any>(
        'SELECT id, name FROM `clients` WHERE LOWER(`name`) = ? LIMIT 1',
        [clientName.toLowerCase().trim()]
      );
      if (matchedClients && matchedClients.length > 0) {
        clientId = matchedClients[0].id;
      }
    }

    if (!clientId) {
      return reply(
        'missing',
        clientName ? `חסר: לא נמצא לקוח בשם "${clientName}"` : 'חסר: לקוח (client_id או client_name)',
        400,
        { missing: ['client_id'], error: 'client_id (or a valid matching client_name) is required to create a task' }
      );
    }

    // Verify client exists
    const clientCheck = await query<any>('SELECT id, name FROM `clients` WHERE `id` = ? LIMIT 1', [clientId]);
    if (!clientCheck || clientCheck.length === 0) {
      return reply('not_found', 'הלקוח לא נמצא', 404, { error: `Client with ID "${clientId}" not found` });
    }

    const taskId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const insertSql = `
      INSERT INTO \`tasks\` (
        \`id\`,
        \`client_id\`,
        \`title\`,
        \`description\`,
        \`status\`,
        \`assignee\`,
        \`requester\`,
        \`priority\`,
        \`start_date\`,
        \`end_date\`,
        \`estimate_hours\`,
        \`position\`,
        \`is_mini_task\`,
        \`comments\`,
        \`created_at\`
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const params = [
      taskId,
      clientId,
      generatedTitle,
      description,
      status || 'Pending',
      assignee || null,
      requester || 'Chrome Extension',
      priority || 'Medium',
      start_date ? new Date(start_date).toISOString() : null,
      end_date ? new Date(end_date).toISOString() : null,
      Number(estimate_hours) || 0,
      0, // position
      Boolean(is_mini_task),
      JSON.stringify([]),
      nowIso,
    ];

    await execute(insertSql, params);

    return NextResponse.json({
      ok: true,
      success: true,
      status: 'submitted',
      message: 'המשימה הוגשה בהצלחה',
      task_id: taskId,
      task_url: `https://tools.brandtactics.io/tasks?task=${taskId}`,
      task: {
        id: taskId,
        client_id: clientId,
        client_name: clientCheck[0].name,
        description: description,
        status: status || 'Pending',
        priority: priority || 'Medium',
        assignee: assignee || null,
        requester: requester || 'Chrome Extension',
        end_date: end_date || null,
        is_mini_task: Boolean(is_mini_task),
        created_at: nowIso,
      }
    }, { status: 201 });

  } catch (err: any) {
    console.error('POST /api/webhooks/tasks error:', err);
    return reply('error', 'שגיאת שרת: המשימה לא הוגשה', 500, { error: err.message || 'Failed to create task' });
  }
}
