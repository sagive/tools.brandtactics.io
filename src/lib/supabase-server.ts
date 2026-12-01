/**
 * SERVER-SIDE DATABASE CLIENT (Direct MySQL Bridge)
 * -------------------------------------------------
 * Drop-in server-side replacement for `@/lib/supabase` used in Next.js API routes.
 * Executes queries directly in-process via `executeDbOperation` against MySQL,
 * avoiding broken relative `fetch('/api/db')` calls inside Node.js.
 */

import { executeDbOperation } from '@/lib/db-engine';

function toErrorObj(err: any): { message: string } | null {
  if (!err) return null;
  if (typeof err === 'string') return { message: err };
  if (typeof err === 'object' && err.message) return err;
  return { message: String(err) };
}

class ServerQueryBuilder {
  private tableName: string;
  private action: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private mutationData: any = null;
  private selectCols: string = '*';
  private filters: Array<{ col: string; op: string; val: any }> = [];
  private orderConfigs: Array<{ col: string; ascending: boolean }> = [];
  private limitCount?: number;
  private offsetCount?: number;
  private countOption?: { count?: string; head?: boolean };

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(columns: string = '*', options?: { count?: string; head?: boolean }) {
    this.selectCols = columns;
    this.countOption = options;
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push({ col: column, op: 'eq', val: value });
    return this;
  }

  neq(column: string, value: any) {
    this.filters.push({ col: column, op: 'neq', val: value });
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push({ col: column, op: 'in', val: values });
    return this;
  }

  like(column: string, pattern: string) {
    this.filters.push({ col: column, op: 'like', val: pattern });
    return this;
  }

  ilike(column: string, pattern: string) {
    this.filters.push({ col: column, op: 'ilike', val: pattern });
    return this;
  }

  is(column: string, value: any) {
    this.filters.push({ col: column, op: 'is', val: value });
    return this;
  }

  contains(column: string, value: any) {
    this.filters.push({ col: column, op: 'contains', val: value });
    return this;
  }

  or(filtersStr: string) {
    this.filters.push({ col: '__or', op: 'raw_or', val: filtersStr });
    return this;
  }

  textSearch(column: string, query: string) {
    this.filters.push({ col: column, op: 'like', val: query });
    return this;
  }

  gte(column: string, value: any) {
    this.filters.push({ col: column, op: 'gte', val: value });
    return this;
  }

  lte(column: string, value: any) {
    this.filters.push({ col: column, op: 'lte', val: value });
    return this;
  }

  gt(column: string, value: any) {
    this.filters.push({ col: column, op: 'gt', val: value });
    return this;
  }

  lt(column: string, value: any) {
    this.filters.push({ col: column, op: 'lt', val: value });
    return this;
  }

  order(column: string, config?: { ascending?: boolean }) {
    this.orderConfigs.push({
      col: column,
      ascending: config?.ascending !== false,
    });
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number) {
    this.offsetCount = from;
    this.limitCount = to - from + 1;
    return this;
  }

  async single() {
    this.limitCount = 1;
    const res = await this.execute();
    if (res.error) return { data: null, error: res.error };
    const items = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
    return { data: items.length > 0 ? items[0] : null, error: null };
  }

  async maybeSingle() {
    this.limitCount = 1;
    const res = await this.execute();
    if (res.error) return { data: null, error: res.error };
    const items = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
    return { data: items.length > 0 ? items[0] : null, error: null };
  }

  then<TResult1 = { data: any; count?: number | null; error: any }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; count?: number | null; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<{ data: any; count?: number | null; error: any }> {
    const res = await executeDbOperation({
      action: this.action,
      table: this.tableName,
      select: this.selectCols,
      filters: this.filters,
      orderBy: this.orderConfigs.length > 0 ? this.orderConfigs : undefined,
      limit: this.limitCount,
      offset: this.offsetCount,
      count: this.countOption?.count,
      head: this.countOption?.head,
      data: this.mutationData,
    });

    const err = toErrorObj(res.body.error);
    if (this.action === 'select') {
      return {
        data: res.body.data || [],
        count: res.body.count ?? (Array.isArray(res.body.data) ? res.body.data.length : 0),
        error: err,
      };
    }

    return {
      data: res.body.data ?? null,
      error: err,
    };
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  insert(data: any) {
    this.action = 'insert';
    this.mutationData = data;
    return this;
  }

  update(data: any) {
    this.action = 'update';
    this.mutationData = data;
    return this;
  }

  upsert(data: any, _options?: any) {
    this.action = 'upsert';
    this.mutationData = data;
    return this;
  }
}

export const serverDbClient = {
  from(tableName: string) {
    return new ServerQueryBuilder(tableName);
  },
  auth: {
    admin: {
      async generateLink(config: { type: string; email: string; options?: any }): Promise<{ data: any; error: any }> {
        return {
          data: {
            properties: {
              action_link: `https://tools.brandtactics.io/login?email=${encodeURIComponent(config.email)}`,
            },
          },
          error: null,
        };
      },
      async deleteUser(_id: string): Promise<{ data: any; error: any }> {
        return { data: null, error: null };
      },
      async listUsers(): Promise<{ data: { users: any[] }; error: any }> {
        return { data: { users: [] }, error: null };
      },
    },
  },
  storage: {
    from(_bucket: string) {
      return {
        async upload(_path: string, _file: any, _options?: any): Promise<{ data: any; error: any }> {
          return { data: { path: _path }, error: null };
        },
        async remove(_paths: string[]): Promise<{ data: any; error: any }> {
          return { data: _paths, error: null };
        },
        getPublicUrl(path: string): { data: { publicUrl: string } } {
          return { data: { publicUrl: path } };
        },
      };
    },
  },
};

export const supabase = serverDbClient;
export function createClient(_url?: string, _key?: string, _options?: any) {
  return serverDbClient;
}
