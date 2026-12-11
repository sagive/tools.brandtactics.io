import { query, execute } from '@/lib/mysql';
import { ensureBacklinkTables, ensureClientDataTables } from '@/lib/backlink-schema';
import { ensureProfileTables } from '@/lib/profile-schema';
import { ensureWorkspaceTables } from '@/lib/app-schema';
import crypto from 'crypto';

// Whitelist of allowed tables for security
export const ALLOWED_TABLES = new Set([
  'clients',
  'tasks',
  'articles',
  'backlinks',
  'users',
  'email_updates',
  'notifications',
  'article_types',
  'app_settings',
  'agency_tools',
  'tool_categories',
  'email_templates',
  'profile_sites',
  'profiles_data',
  'profile_credentials',
  'task_templates',
  'client_resources',
  'client_links',
  'client_assets',
  'client_backlinks',
  'client_keywords',
  'client_strategies',
  'backlink_categories',
  'scheduled_reminders',
  'activity_logs',
]);

const UUID_TABLES = new Set([
  'clients',
  'tasks',
  'articles',
  'backlinks',
  'users',
  'email_updates',
  'notifications',
  'article_types',
  'agency_tools',
  'tool_categories',
  'email_templates',
  'profile_sites',
  'profiles_data',
  'profile_credentials',
  'task_templates',
  'client_resources',
  'client_links',
  'client_assets',
  'client_backlinks',
  'client_keywords',
  'client_strategies',
  'backlink_categories',
  'scheduled_reminders',
  'activity_logs',
]);

const WORKSPACE_TABLES = new Set([
  'article_types',
  'agency_tools',
  'tool_categories',
  'email_templates',
  'task_templates',
  'scheduled_reminders',
  'activity_logs',
  'client_keywords',
  'client_strategies',
  'client_assets',
  'app_settings',
]);

export interface DbOperationRequest {
  action: 'select' | 'insert' | 'update' | 'delete' | 'upsert';
  table: string;
  select?: string;
  filters?: Array<{ col: string; op: string; val: any }>;
  orderBy?: { col: string; ascending: boolean } | Array<{ col: string; ascending: boolean }>;
  limit?: number;
  offset?: number;
  count?: string;
  head?: boolean;
  data?: any;
  id?: string;
}

export interface DbOperationResult {
  status: number;
  body: {
    data?: any;
    count?: number | null;
    success?: boolean;
    error: string | null;
  };
}

function buildWhereClauses(
  table: string,
  filters: Array<{ col: string; op: string; val: any }> | undefined,
  params: any[]
): string[] {
  const whereClauses: string[] = [];
  if (!Array.isArray(filters) || filters.length === 0) return whereClauses;

  for (const f of filters) {
    if (!f || !f.col) continue;
    if (f.op === 'raw_or' || f.col === '__or') continue;

    const col = f.col.replace(/[^a-zA-Z0-9_]/g, '');
    if (!col) continue;

    if (f.op === 'eq') {
      whereClauses.push(`\`${table}\`.\`${col}\` = ?`);
      params.push(f.val);
    } else if (f.op === 'neq') {
      whereClauses.push(`\`${table}\`.\`${col}\` != ?`);
      params.push(f.val);
    } else if (f.op === 'in') {
      if (Array.isArray(f.val) && f.val.length > 0) {
        const placeholders = f.val.map(() => '?').join(', ');
        whereClauses.push(`\`${table}\`.\`${col}\` IN (${placeholders})`);
        params.push(...f.val);
      } else {
        whereClauses.push('1 = 0');
      }
    } else if (f.op === 'like' || f.op === 'ilike') {
      whereClauses.push(`\`${table}\`.\`${col}\` LIKE ?`);
      const pattern = String(f.val ?? '');
      params.push(pattern.includes('%') ? pattern : `%${pattern}%`);
    } else if (f.op === 'is' && f.val === null) {
      whereClauses.push(`\`${table}\`.\`${col}\` IS NULL`);
    } else if (f.op === 'not.is' && f.val === null) {
      whereClauses.push(`\`${table}\`.\`${col}\` IS NOT NULL`);
    } else if (f.op === 'gte') {
      whereClauses.push(`\`${table}\`.\`${col}\` >= ?`);
      params.push(f.val);
    } else if (f.op === 'lte') {
      whereClauses.push(`\`${table}\`.\`${col}\` <= ?`);
      params.push(f.val);
    } else if (f.op === 'gt') {
      whereClauses.push(`\`${table}\`.\`${col}\` > ?`);
      params.push(f.val);
    } else if (f.op === 'lt') {
      whereClauses.push(`\`${table}\`.\`${col}\` < ?`);
      params.push(f.val);
    } else if (f.op === 'contains') {
      whereClauses.push(`\`${table}\`.\`${col}\` LIKE ?`);
      const term = Array.isArray(f.val) ? f.val[0] : f.val;
      params.push(`%${term}%`);
    }
  }

  return whereClauses;
}

export async function executeDbOperation(reqBody: DbOperationRequest): Promise<DbOperationResult> {
  try {
    const {
      action,
      table,
      select = '*',
      filters = [],
      orderBy,
      limit,
      offset,
      count: countType,
      head,
      data,
      id,
    } = reqBody;

    if (!table || !ALLOWED_TABLES.has(table)) {
      return {
        status: 400,
        body: { error: `Invalid or unauthorized table: ${table}`, data: [] },
      };
    }

    if (table === 'backlinks' || table === 'backlink_categories' || table === 'client_backlinks') {
      await ensureBacklinkTables();
    }
    if (table === 'client_links' || table === 'client_resources' || table === 'client_assets') {
      await ensureClientDataTables();
    }
    if (table === 'profiles_data' || table === 'profile_credentials' || table === 'profile_sites') {
      await ensureProfileTables();
    }
    if (WORKSPACE_TABLES.has(table)) {
      await ensureWorkspaceTables();
    }

    if (action === 'select') {
      const selectStr = typeof select === 'string' ? select : '*';
      const hasClientsRelation = /clients\s*\(/i.test(selectStr);
      const hasTasksRelation = /tasks\s*\(/i.test(selectStr);
      const hasArticlesRelation = /articles\s*\(/i.test(selectStr);
      const hasEmailUpdatesRelation = /email_updates\s*\(/i.test(selectStr);
      const hasBacklinkCatsRelation = /backlink_categories\s*\(/i.test(selectStr);
      const hasProfileCredsRelation = /profile_credentials\s*\(/i.test(selectStr);
      const hasProfileSitesRelation = /profile_sites\s*\(/i.test(selectStr);

      let cleanCols = selectStr;
      while (/[a-zA-Z0-9_]+\s*\([^()]*\)/.test(cleanCols)) {
        cleanCols = cleanCols.replace(/[a-zA-Z0-9_]+\s*\([^()]*\)/g, '');
      }
      cleanCols = cleanCols
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
        .join(', ');

      if (!cleanCols || cleanCols === '') {
        cleanCols = '*';
      }

      const params: any[] = [];
      const whereClauses = buildWhereClauses(table, filters, params);
      const whereSql = whereClauses.length > 0 ? ` WHERE ` + whereClauses.join(' AND ') : '';

      let totalCount: number | null = null;
      if (countType || head) {
        const countSql = `SELECT COUNT(*) as total FROM \`${table}\`${whereSql}`;
        const countRes = await query<any>(countSql, params);
        totalCount = countRes && countRes[0] ? Number(countRes[0].total) : 0;
        if (head) {
          return { status: 200, body: { data: [], count: totalCount, error: null } };
        }
      }

      let sql = `SELECT ${cleanCols} FROM \`${table}\`${whereSql}`;

      if (orderBy) {
        const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
        const orderClauses = orders
          .filter((o) => o && o.col)
          .map((o) => {
            const col = o.col.replace(/[^a-zA-Z0-9_]/g, '');
            const dir = o.ascending ? 'ASC' : 'DESC';
            return `\`${table}\`.\`${col}\` ${dir}`;
          });
        if (orderClauses.length > 0) {
          sql += ` ORDER BY ${orderClauses.join(', ')}`;
        }
      }

      if (limit) {
        sql += ` LIMIT ?`;
        params.push(Number(limit));
        if (offset) {
          sql += ` OFFSET ?`;
          params.push(Number(offset));
        }
      }

      let rows = await query<any>(sql, params);
      if (!Array.isArray(rows)) rows = [];

      // Normalize JSON-stringified columns returned by MySQL TEXT/LONGTEXT columns
      const JSON_COLS = [
        'categories',
        'comments',
        'client_managers',
        'official_info',
        'accessible_clients',
        'repeater_data',
        'email_scenarios',
        'basic_tools',
      ];
      for (const r of rows) {
        if (!r || typeof r !== 'object') continue;
        for (const col of JSON_COLS) {
          if (typeof r[col] === 'string') {
            const trimmed = r[col].trim();
            if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
              try {
                r[col] = JSON.parse(trimmed);
              } catch {
                // leave as-is if not valid JSON
              }
            }
          }
        }
      }

      if (rows.length > 0) {
        if (hasClientsRelation) {
          const clientIds = Array.from(new Set(rows.map((r) => r.client_id).filter(Boolean)));
          if (clientIds.length > 0) {
            const placeholders = clientIds.map(() => '?').join(', ');
            const clientRows = await query<any>(
              `SELECT id, name FROM \`clients\` WHERE \`id\` IN (${placeholders})`,
              clientIds
            );
            const clientMap = new Map(clientRows.map((c) => [c.id, { name: c.name }]));
            for (const r of rows) {
              r.clients = clientMap.get(r.client_id) || null;
            }
          } else {
            for (const r of rows) r.clients = null;
          }
        }

        if (hasBacklinkCatsRelation) {
          const catIds = Array.from(new Set(rows.map((r) => r.category_id).filter(Boolean)));
          if (catIds.length > 0) {
            const placeholders = catIds.map(() => '?').join(', ');
            const catRows = await query<any>(
              `SELECT id, name FROM \`backlink_categories\` WHERE \`id\` IN (${placeholders})`,
              catIds
            );
            const catMap = new Map(catRows.map((c) => [c.id, { name: c.name }]));
            for (const r of rows) {
              r.backlink_categories = catMap.get(r.category_id) || null;
            }
          } else {
            for (const r of rows) r.backlink_categories = null;
          }
        }

        if (hasTasksRelation && table === 'clients') {
          const clientIds = rows.map((r) => r.id);
          const placeholders = clientIds.map(() => '?').join(', ');
          const taskRows = await query<any>(
            `SELECT id, client_id, status FROM \`tasks\` WHERE \`client_id\` IN (${placeholders})`,
            clientIds
          );
          const tasksByClient = new Map<string, any[]>();
          for (const t of taskRows) {
            const list = tasksByClient.get(t.client_id) || [];
            list.push({ id: t.id, status: t.status });
            tasksByClient.set(t.client_id, list);
          }
          for (const r of rows) {
            r.tasks = tasksByClient.get(r.id) || [];
          }
        }

        if (hasArticlesRelation && table === 'clients') {
          const clientIds = rows.map((r) => r.id);
          const placeholders = clientIds.map(() => '?').join(', ');
          const artRows = await query<any>(
            `SELECT id, client_id, status FROM \`articles\` WHERE \`client_id\` IN (${placeholders})`,
            clientIds
          );
          const artsByClient = new Map<string, any[]>();
          for (const a of artRows) {
            const list = artsByClient.get(a.client_id) || [];
            list.push({ id: a.id, status: a.status });
            artsByClient.set(a.client_id, list);
          }
          for (const r of rows) {
            r.articles = artsByClient.get(r.id) || [];
          }
        }

        if (hasEmailUpdatesRelation && table === 'clients') {
          const clientIds = rows.map((r) => r.id);
          const placeholders = clientIds.map(() => '?').join(', ');
          const emRows = await query<any>(
            `SELECT id, client_id, created_at, recipient_email FROM \`email_updates\` WHERE \`client_id\` IN (${placeholders})`,
            clientIds
          );
          const emByClient = new Map<string, any[]>();
          for (const e of emRows) {
            const list = emByClient.get(e.client_id) || [];
            list.push({ id: e.id, created_at: e.created_at, recipient_email: e.recipient_email });
            emByClient.set(e.client_id, list);
          }
          for (const r of rows) {
            r.email_updates = emByClient.get(r.id) || [];
          }
        }

        if (hasProfileCredsRelation && table === 'profiles_data') {
          const profileIds = rows.map((r) => r.id);
          const placeholders = profileIds.map(() => '?').join(', ');
          const credRows = await query<any>(
            `SELECT * FROM \`profile_credentials\` WHERE \`profile_id\` IN (${placeholders})`,
            profileIds
          );

          let siteMap = new Map<string, any>();
          if (hasProfileSitesRelation || true) {
            const siteRows = await query<any>('SELECT `id`, `name`, `rank` FROM `profile_sites`');
            siteMap = new Map(siteRows.map((s) => [s.id, s]));
          }

          const credsByProfile = new Map<string, any[]>();
          for (const c of credRows) {
            const list = credsByProfile.get(c.profile_id) || [];
            list.push({
              ...c,
              profile_sites: c.site_id ? siteMap.get(c.site_id) || null : null,
            });
            credsByProfile.set(c.profile_id, list);
          }

          for (const r of rows) {
            r.profile_credentials = credsByProfile.get(r.id) || [];
          }
        }
      }

      return {
        status: 200,
        body: { data: rows, count: totalCount ?? rows.length, error: null },
      };
    }

    if (action === 'insert' || action === 'upsert') {
      const records = (Array.isArray(data) ? data : [data]).map((r: any) =>
        UUID_TABLES.has(table) && !r.id ? { id: crypto.randomUUID(), ...r } : r
      );
      if (records.length === 0) return { status: 200, body: { data: [], error: null } };

      const cols = Object.keys(records[0]).filter((c) => /^[a-zA-Z0-9_]+$/.test(c));
      const placeholders = `(${cols.map(() => '?').join(', ')})`;
      let sql = `INSERT INTO \`${table}\` (\`${cols.join('`, `')}\`) VALUES ${records.map(() => placeholders).join(', ')}`;
      if (action === 'upsert') {
        const updatable = cols.filter((c) => c !== 'id' && c !== 'created_at');
        if (updatable.length > 0) {
          sql += ` ON DUPLICATE KEY UPDATE ${updatable.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`;
        }
      }
      const params: any[] = [];
      for (const r of records) {
        for (const c of cols) {
          let val = r[c];
          if (val === undefined) val = null;
          else if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
          params.push(val);
        }
      }

      await execute(sql, params);
      return { status: 200, body: { data: records, error: null } };
    }

    if (action === 'update') {
      if (!id && (!filters || filters.length === 0)) {
        return { status: 400, body: { error: 'Update requires an id or filters' } };
      }

      const cols = Object.keys(data).filter((c) => /^[a-zA-Z0-9_]+$/.test(c));
      const setClauses = cols.map((c) => `\`${c}\` = ?`).join(', ');
      const params: any[] = cols.map((c) => {
        let val = data[c];
        if (val === undefined) val = null;
        else if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
        return val;
      });

      let sql = `UPDATE \`${table}\` SET ${setClauses}`;
      if (id) {
        sql += ` WHERE \`id\` = ?`;
        params.push(id);
      } else if (filters && filters.length > 0) {
        const whereClauses = filters
          .filter((f: any) => f && f.col)
          .map((f: any) => {
            const col = f.col.replace(/[^a-zA-Z0-9_]/g, '');
            params.push(f.val);
            return `\`${col}\` = ?`;
          });
        if (whereClauses.length > 0) {
          sql += ` WHERE ` + whereClauses.join(' AND ');
        }
      }

      await execute(sql, params);
      return { status: 200, body: { data, error: null } };
    }

    if (action === 'delete') {
      if (!id && (!filters || filters.length === 0)) {
        return { status: 400, body: { error: 'Delete requires an id or filters' } };
      }

      let sql = `DELETE FROM \`${table}\``;
      const params: any[] = [];
      if (id) {
        sql += ` WHERE \`id\` = ?`;
        params.push(id);
      } else if (filters && filters.length > 0) {
        const whereClauses = filters
          .filter((f: any) => f && f.col)
          .map((f: any) => {
            const col = f.col.replace(/[^a-zA-Z0-9_]/g, '');
            params.push(f.val);
            return `\`${col}\` = ?`;
          });
        if (whereClauses.length > 0) {
          sql += ` WHERE ` + whereClauses.join(' AND ');
        }
      }

      await execute(sql, params);
      return { status: 200, body: { success: true, data: [], error: null } };
    }

    return { status: 400, body: { error: `Unknown action: ${action}` } };
  } catch (err: any) {
    console.error('MySQL DB Engine Error:', err);
    return { status: 500, body: { error: err.message, data: [] } };
  }
}
