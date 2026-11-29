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

  const SEED_CLIENT_SOCIALS = [
    // Red Rock (Ori Atzmon) - 70e3e972-9dc7-4926-900d-18371438e7d0
    {
      id: 'social_ori_hotmail',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Hotmail / Outlook',
      url: 'https://outlook.live.com',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 0
    },
    {
      id: 'social_ori_substack',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Substack',
      url: 'https://substack.com/@brandtactics',
      username: 'oriatzmon@hotmail.com',
      password: 'Ori5@73194a',
      rank: 1
    },
    {
      id: 'social_ori_medium',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Medium (@oriatzmon)',
      url: 'https://medium.com/@oriatzmon',
      username: 'oriatzmon@hotmail.com',
      password: 'sGx5273194',
      rank: 2
    },
    {
      id: 'social_ori_tumblr',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Tumblr (oriatzmon)',
      url: 'https://oriatzmon.tumblr.com/',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 3
    },
    {
      id: 'social_ori_strikingly',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Strikingly (oriatzmon)',
      url: 'https://oriatzmon.mystrikingly.com/',
      username: 'oriatzmon@hotmail.com',
      password: 'Blog5@73194',
      rank: 4
    },
    {
      id: 'social_ori_bloglovin',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Bloglovin',
      url: 'https://www.bloglovin.com/',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 5
    },
    {
      id: 'social_ori_yola',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Yola',
      url: 'https://www.yola.com/',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 6
    },
    {
      id: 'social_ori_campsite',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Campsite.bio',
      url: 'https://campsite.bio/oriatzmon',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 7
    },
    {
      id: 'social_ori_taplink',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Taplink',
      url: 'https://taplink.cc/oriatzmon',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 8
    },
    {
      id: 'social_ori_linktree',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Linktree',
      url: 'https://linktr.ee/oriatzmon',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 9
    },
    {
      id: 'social_ori_issuu',
      client_id: '70e3e972-9dc7-4926-900d-18371438e7d0',
      type: 'resource',
      title: 'Issuu (Grupo Namur Profile)',
      url: 'https://issuu.com/oriatzmon/docs/namur_group_corporate_profile',
      username: 'oriatzmon@hotmail.com',
      password: 'Oatzatnam26!',
      rank: 10
    },

    // Brandtactics Official - ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e
    {
      id: 'social_bt_gmail',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Google / Gmail (Official)',
      url: 'https://mail.google.com',
      username: 'info@brandtactics.io',
      password: 'sGx5@73194ggl',
      rank: 0
    },
    {
      id: 'social_bt_wp',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'WordPress.org',
      url: 'https://profiles.wordpress.org/brandtactics/',
      username: 'brandtactics',
      password: 'BrandTactics#WP2026!',
      rank: 1
    },
    {
      id: 'social_bt_x',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Twitter / X (@BrandtacticsIL)',
      url: 'https://x.com/BrandtacticsIL',
      username: '@BrandtacticsIL',
      password: 'sGx5273194t',
      rank: 2
    },
    {
      id: 'social_bt_codeberg',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Codeberg',
      url: 'https://codeberg.org/freetools-hub-il',
      username: 'sagive',
      password: 'sGx5273194cb',
      rank: 3
    },
    {
      id: 'social_bt_sourceforge',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'SourceForge',
      url: 'https://sourceforge.net',
      username: 'sagive',
      password: 'sGx5273194',
      rank: 4
    },
    {
      id: 'social_bt_itchio',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Itch.io',
      url: 'https://itch.io',
      username: 'sagive',
      password: 'sGx5273194i',
      rank: 5
    },
    {
      id: 'social_bt_gamejolt',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'GameJolt',
      url: 'https://gamejolt.com',
      username: 'sagive',
      password: 'sGx5273194gj',
      rank: 6
    },
    {
      id: 'social_bt_softpedia',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Softpedia',
      url: 'https://www.softpedia.com',
      username: 'imrisagive@gmail.com',
      password: 'sGx5273194s',
      rank: 7
    },
    {
      id: 'social_bt_softpas',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Softpas',
      url: 'https://www.softpas.com',
      username: 'imrisagive@gmail.com',
      password: 'sGx5273194sp',
      rank: 8
    },
    {
      id: 'social_bt_fileion',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Fileion',
      url: 'https://accounts.fileion.com',
      username: 'imrisagive@gmail.com',
      password: 'sGx5273194fi',
      rank: 9
    },
    {
      id: 'social_bt_softonic',
      client_id: 'ee14a99d-5d13-48ae-b6f0-9b72a2f37c5e',
      type: 'resource',
      title: 'Softonic',
      url: 'https://auth.softonic.com',
      username: 'imrisagive@gmail.com',
      password: 'sGx5@73194s',
      rank: 10
    }
  ];

  for (const s of SEED_CLIENT_SOCIALS) {
    await execute(`
      INSERT INTO \`client_links\` (\`id\`, \`client_id\`, \`type\`, \`title\`, \`url\`, \`username\`, \`password\`, \`rank\`)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        \`title\` = VALUES(\`title\`),
        \`url\` = VALUES(\`url\`),
        \`username\` = VALUES(\`username\`),
        \`password\` = COALESCE(NULLIF(VALUES(\`password\`), ''), \`password\`),
        \`rank\` = VALUES(\`rank\`)
    `, [s.id, s.client_id, s.type, s.title, s.url, s.username, s.password, s.rank]);
  }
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
