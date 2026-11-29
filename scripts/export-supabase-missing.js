// READ-ONLY export of the Supabase tables that the first export missed (plain fetch, no dependencies).
// Reuses the URL/key already present in scripts/export-supabase.js (does not duplicate the secret).
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, 'export-supabase.js'), 'utf8');
const url = src.match(/const url = '([^']+)'/)[1];
const key = src.match(/const key = '([^']+)'/)[1];

const tables = [
  'backlink_categories', 'client_backlinks', 'agency_tools', 'tool_categories',
  'article_types', 'email_templates', 'task_templates', 'client_links',
  'client_resources', 'profile_sites', 'activity_logs', 'scheduled_reminders',
];

async function run() {
  const dir = path.join(process.cwd(), 'backup_supabase');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  for (const t of tables) {
    const all = [];
    const size = 1000;
    let failed = null;
    for (let page = 0; ; page++) {
      const res = await fetch(`${url}/rest/v1/${t}?select=*`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Range: `${page * size}-${(page + 1) * size - 1}`,
          'Range-Unit': 'items',
        },
      });
      if (!res.ok) { failed = `${res.status} ${(await res.text()).slice(0, 120)}`; break; }
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) break;
      all.push(...data);
      if (data.length < size) break;
    }
    if (failed) { console.log(`SKIP ${t}: ${failed}`); continue; }
    fs.writeFileSync(path.join(dir, t + '.json'), JSON.stringify(all, null, 2), 'utf8');
    console.log(`Saved ${t}: ${all.length} records`);
  }
}
run().catch(e => { console.error(e); process.exit(1); });
