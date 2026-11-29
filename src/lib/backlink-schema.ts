import { execute } from './mysql';

/**
 * Idempotent schema + seed for the backlinks feature.
 * - backlink_categories: names were lost with the Supabase export; ids match backlinks.category_id
 *   so all existing sources attach immediately. Names can be renamed from the "Categories" dialog.
 * - client_backlinks: per-client usage (which client used which backlink).
 * Only CREATE TABLE IF NOT EXISTS / INSERT IGNORE - never deletes or overwrites data.
 */
const SEED_CATEGORIES: Array<[string, string, number]> = [
  ['d659fb6c-4aab-4f06-9461-b10aefcd68bc', 'Job Boards (Global)', 1],
  ['fa3afcad-44a4-4575-956e-9ee303882943', 'Profiles & Social', 2],
  ['4b9ed47d-6345-4778-a7e9-cfbb259e3f62', 'Blogging & Publishing', 3],
  ['1d1dbd5c-456a-40e8-b685-35fa3db3b910', 'News & Press', 4],
  ['471d837c-cd77-4b53-b609-40423e179ee5', 'Images & Photos', 5],
  ['8ce66f11-7a7a-47f5-8e81-349b0f44c9ed', 'Infographics', 6],
  ['0f6ed179-8439-4039-94df-aa6762aa1931', 'Telegram Groups', 7],
  ['ee759454-d1f6-49c2-aef6-c6bd21480588', 'Israeli Job Boards', 8],
  ['68d3db8b-2a25-45a7-addb-60cca8a3d6ef', 'My Sites', 9],
  ['f74c4f83-5a23-49eb-ac6d-251f6879b297', 'Article Directories', 10],
  ['5b9e3283-28c7-4021-a0a9-bbff875e9b56', 'Software & Code', 11],
  ['4da111fe-dd6d-4ef0-842b-67f744842f67', 'Wikis', 12],
  ['5ffc0256-1822-41b8-ab27-964b4ef5f8b0', 'Presentations & Documents', 13],
  ['e5860a0c-0f99-4879-b1fa-0832e17c2085', 'Digital Business Cards', 14],
  ['162966ad-727a-426a-bc2d-d10e699591c2', 'Document Archives', 15],
  ['2302f351-afd7-41be-8742-f93de0ad4177', 'Forums & Communities', 16],
  ['e9957bb5-d826-4c4e-a433-0f1c1e5c1779', 'Q&A', 17],
  ['13b02b15-e87e-44c8-be68-d382174fffe4', 'Business Directories', 18],
];

let ensured: Promise<void> | null = null;

async function run() {
  await execute(`
    CREATE TABLE IF NOT EXISTS \`backlink_categories\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uniq_backlink_category_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_backlinks\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`backlink_id\` VARCHAR(36) NOT NULL,
      \`is_used\` TINYINT(1) NOT NULL DEFAULT 0,
      \`is_tasked\` TINYINT(1) NOT NULL DEFAULT 0,
      \`client_username\` TEXT NULL,
      \`client_password\` TEXT NULL,
      \`live_link\` TEXT NULL,
      \`updated_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uniq_client_backlink\` (\`client_id\`, \`backlink_id\`),
      KEY \`idx_client_backlinks_backlink\` (\`backlink_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  for (const [id, name, rank] of SEED_CATEGORIES) {
    await execute('INSERT IGNORE INTO `backlink_categories` (`id`, `name`, `rank`) VALUES (?, ?, ?)', [id, name, rank]);
  }
}

export function ensureBacklinkTables(): Promise<void> {
  if (!ensured) {
    ensured = run().catch((err) => {
      ensured = null; // retry on next request
      console.error('ensureBacklinkTables failed:', err);
    });
  }
  return ensured;
}

/**
 * Client panel tables that were never exported from Supabase (social accounts, resources, gallery).
 * Schema only (CREATE TABLE IF NOT EXISTS) - data must be re-entered or imported from a recovered export.
 */
let ensuredClientData: Promise<void> | null = null;

async function runClientData() {
  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_links\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`type\` VARCHAR(32) NOT NULL DEFAULT 'social',
      \`title\` VARCHAR(255) NULL,
      \`url\` TEXT NULL,
      \`username\` TEXT NULL,
      \`password\` TEXT NULL,
      \`two_fa\` TEXT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_client_links_client\` (\`client_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_resources\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`title\` VARCHAR(255) NULL,
      \`url\` TEXT NULL,
      \`icon_type\` VARCHAR(64) NOT NULL DEFAULT 'link',
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_client_resources_client\` (\`client_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_assets\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`storage_path\` TEXT NULL,
      \`file_name\` VARCHAR(255) NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_client_assets_client\` (\`client_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export function ensureClientDataTables(): Promise<void> {
  if (!ensuredClientData) {
    ensuredClientData = runClientData().catch((err) => {
      ensuredClientData = null;
      console.error('ensureClientDataTables failed:', err);
    });
  }
  return ensuredClientData;
}
