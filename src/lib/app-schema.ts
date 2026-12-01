import { execute, query } from './mysql';

/**
 * Idempotent schema initialization for all workspace tables & missing columns.
 * Uses CREATE TABLE IF NOT EXISTS and INFORMATION_SCHEMA column checks
 * (compatible with MySQL 8.0). Never drops or overwrites existing data.
 */

async function ensureColumn(table: string, column: string, definition: string) {
  const rows = await query<any>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (!rows || rows.length === 0) {
    await execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

let ensuredWorkspace: Promise<void> | null = null;

async function runWorkspaceTables() {
  // 1. article_types
  await execute(`
    CREATE TABLE IF NOT EXISTS \`article_types\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 2. tool_categories
  await execute(`
    CREATE TABLE IF NOT EXISTS \`tool_categories\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. agency_tools
  await execute(`
    CREATE TABLE IF NOT EXISTS \`agency_tools\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`url\` TEXT NOT NULL,
      \`category\` VARCHAR(255) NULL,
      \`icon_name\` VARCHAR(64) NULL DEFAULT 'Blocks',
      \`rank\` INT NOT NULL DEFAULT 0,
      \`username\` TEXT NULL,
      \`password\` TEXT NULL,
      \`language\` VARCHAR(32) NULL DEFAULT 'english',
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4. email_templates
  await execute(`
    CREATE TABLE IF NOT EXISTS \`email_templates\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`content\` LONGTEXT NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 5. task_templates
  await execute(`
    CREATE TABLE IF NOT EXISTS \`task_templates\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`content\` LONGTEXT NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 6. scheduled_reminders
  await execute(`
    CREATE TABLE IF NOT EXISTS \`scheduled_reminders\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`task_id\` VARCHAR(36) NULL,
      \`user_email\` VARCHAR(255) NOT NULL,
      \`task_title\` TEXT NULL,
      \`action_url\` TEXT NULL,
      \`trigger_time\` VARCHAR(64) NOT NULL,
      \`is_sent\` TINYINT(1) NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_scheduled_reminders_user\` (\`user_email\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 7. activity_logs
  await execute(`
    CREATE TABLE IF NOT EXISTS \`activity_logs\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`user_name\` VARCHAR(255) NULL,
      \`client_id\` VARCHAR(36) NULL,
      \`action_type\` VARCHAR(64) NULL,
      \`content\` TEXT NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_activity_logs_created\` (\`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 8. client_keywords
  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_keywords\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`keyword\` VARCHAR(512) NOT NULL,
      \`target_url\` TEXT NULL,
      \`search_volume\` INT NOT NULL DEFAULT 0,
      \`importance\` VARCHAR(32) NOT NULL DEFAULT 'normal',
      \`order_index\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_client_keywords_client\` (\`client_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 9. client_strategies
  await execute(`
    CREATE TABLE IF NOT EXISTS \`client_strategies\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`client_id\` VARCHAR(36) NOT NULL,
      \`repeater_data\` JSON NULL,
      \`google_sheet_url\` TEXT NULL,
      \`notes\` LONGTEXT NULL,
      \`updated_at\` VARCHAR(64) NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uniq_client_strategies_client\` (\`client_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 10. Missing columns on existing tables
  // client_assets.file_type (if client_assets already exists)
  const assetTables = await query<any>(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'client_assets'`
  );
  if (assetTables && assetTables.length > 0) {
    await ensureColumn('client_assets', 'file_type', 'VARCHAR(128) NULL');
  }

  // app_settings extra columns used by Settings, Send Email, and AI Article Generator
  const settingsTables = await query<any>(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings'`
  );
  if (settingsTables && settingsTables.length > 0) {
    await ensureColumn('app_settings', 'email_template', 'LONGTEXT NULL');
    await ensureColumn('app_settings', 'email_scenarios', 'JSON NULL');
    await ensureColumn('app_settings', 'webhook_notes', 'LONGTEXT NULL');
    await ensureColumn('app_settings', 'article_ai_webhook_url', 'TEXT NULL');
    await ensureColumn('app_settings', 'article_ai_webhook_url_test', 'TEXT NULL');
    await ensureColumn('app_settings', 'article_ai_use_test', 'TINYINT(1) NOT NULL DEFAULT 0');
  }
}

export function ensureWorkspaceTables(): Promise<void> {
  if (!ensuredWorkspace) {
    ensuredWorkspace = runWorkspaceTables().catch((err) => {
      ensuredWorkspace = null; // allow retry on next request
      console.error('ensureWorkspaceTables failed:', err);
      throw err;
    });
  }
  return ensuredWorkspace;
}
