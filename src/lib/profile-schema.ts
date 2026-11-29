import { execute, query } from './mysql';

/**
 * Ensures profiles_data, profile_credentials, and profile_sites exist in MySQL
 * and seeds the recovered personas from Camoufox.
 */
const RECOVERED_PROFILES = [
  {
    id: 'profile_default',
    name: 'אמרי שגיב',
    gender: 'male',
    address: 'ישראל',
    title: 'מקים Brandtactics',
    notes: 'מקדם אתרים מנוסה, המקים של Brandtactics קידום אתרים. בן 45, ישראלי. דובר עברית ואנגלית.',
    rank: 1,
    created_at: '2026-11-15 00:50:00'
  },
  {
    id: 'profile_1794715434',
    name: 'לילך נווה',
    gender: 'female',
    address: 'הונולולו / תל אביב',
    title: 'תוכן ורשתות',
    notes: 'גיל: 32\n\nשפות: עברית, אנגלית\n\nמיקום: גדלה בהונולולו, ישראלית\n\nתחומי עניין: ישראל, הוואי, אמריקה, נסיעות, קריירה, עיצוב, חדשות, ים, אוכל טוב\n\nפוליטיקה: ציונית, ימין־מרכז. אוהבת את ישראל ואת אמריקה, בלי להתנצל\n\nרקע: מוצלחת, חדה, עוד בלי ילדים. מרגישה בבית גם בתל אביב וגם בהונולולו\n\nטון: חד, חכם, קליל. אנגלית אמריקאית נקייה או עברית מדוברת, לפי הפוסט. לא צועקת, לא מתחנחנת\n\nהנחיות: נכנסת לוויכוח כששווה, ויוצאת לפני שזה נהיה בוץ. תשובה אחת, עובדה, ועקיצה יפה. בלי קללות ובלי לרדוף אחרי אנשים. על ישראל ועל אמריקה היא ישרה ולא מתנצלת. הומור יבש, ביטחון שקט. לא משחקת את האמא ולא את הקורבן. מדברת כמו מישהי שכבר ראתה שני עולמות ולא מתרשמת מסיסמאות.',
    rank: 2,
    created_at: '2026-11-15 06:03:54'
  },
  {
    id: 'profile_1795018859',
    name: 'גילי אלמקייס',
    gender: 'male',
    address: 'ישראל',
    title: 'ניהול בלוגים ותוכן',
    notes: 'גיל: 42. ניהול בלוגים, כתיבת תוכן שיווקי ופעילות ברשת.',
    rank: 3,
    created_at: '2026-11-18 18:20:59'
  },
  {
    id: 'profile_1795018919',
    name: 'Albert Michelson (אלברט)',
    gender: 'male',
    address: 'USA',
    title: 'טכנולוגיה וקהילות',
    notes: 'פעילות טוויטר/X, טלגרם וקהילות טכנולוגיה/חדשות (מזהה מקורי בדולפין: 881559468).',
    rank: 4,
    created_at: '2026-11-18 18:21:59'
  },
  {
    id: 'profile_1795018971',
    name: 'Rachel Thomson (רייצ\'ל)',
    gender: 'female',
    address: 'USA',
    title: 'סושיאל ארה"ב',
    notes: 'Age: 38. פרופיל טוויטר/X אמריקאי (@T34651Rachel), סושיאל באנגלית.\nפרוקסי: http://ashrbtjastaticresidential:bbx86idbt5mt@9.142.18.143:5802',
    rank: 5,
    created_at: '2026-11-18 18:22:51'
  },
  {
    id: 'profile_1795019020',
    name: 'Rene Adler (רנה אדלר)',
    gender: 'female',
    address: 'ישראל',
    title: 'פייסבוק ותגובות מקצועיות',
    notes: 'Age: 30. פעילות פייסבוק, קבוצות מקצועיות ותגובות Comment-First.\nפרוקסי: http://ashrbtjastaticresidential:bbx86idbt5mt@23.229.85.251:5763',
    rank: 6,
    created_at: '2026-11-18 18:23:40'
  },
  {
    id: 'profile_1795674709',
    name: 'Dewey Raposo',
    gender: 'male',
    address: 'נצרת / ארה"ב',
    title: 'תוכנה ופיתוח',
    notes: 'american, christian, living in nazeret, 42, father, programer',
    rank: 7,
    created_at: '2026-11-26 08:31:49'
  },
  {
    id: 'profile_brandtactic_outreach',
    name: 'Brandtactic Outreach',
    gender: 'other',
    address: 'ישראל / Global',
    title: 'פניות ומיקור חוץ',
    notes: 'פרופיל ייעודי להגשות מכרזים, פניות לידים, מיקור חוץ ויצירת קשר עם מקבלי החלטות עבור Brand Tactics.',
    rank: 8,
    created_at: '2026-11-19 16:50:00'
  }
];

const DEFAULT_SITES = [
  { id: 'site_gmail', name: 'Gmail', rank: 1 },
  { id: 'site_facebook', name: 'Facebook', rank: 2 },
  { id: 'site_instagram', name: 'Instagram', rank: 3 },
  { id: 'site_twitter', name: 'Twitter/X', rank: 4 },
  { id: 'site_linkedin', name: 'LinkedIn', rank: 5 },
  { id: 'site_tiktok', name: 'TikTok', rank: 6 },
  { id: 'site_blogger', name: 'Blogger', rank: 7 },
  { id: 'site_notion', name: 'Notion', rank: 8 }
];

let profilesEnsured: Promise<void> | null = null;

async function runProfilesMigration() {
  // 1. Create profiles_data
  await execute(`
    CREATE TABLE IF NOT EXISTS \`profiles_data\` (
      \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`address\` VARCHAR(255) NULL,
      \`gender\` VARCHAR(64) NULL,
      \`image_url\` TEXT NULL,
      \`title\` VARCHAR(255) NULL,
      \`notes\` LONGTEXT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 2. Create profile_sites
  await execute(`
    CREATE TABLE IF NOT EXISTS \`profile_sites\` (
      \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
      \`name\` VARCHAR(255) NOT NULL,
      \`rank\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uniq_profile_site_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Create profile_credentials
  await execute(`
    CREATE TABLE IF NOT EXISTS \`profile_credentials\` (
      \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
      \`profile_id\` VARCHAR(64) NOT NULL,
      \`site_id\` VARCHAR(64) NULL,
      \`username\` VARCHAR(255) NULL,
      \`password\` TEXT NULL,
      \`login_url\` TEXT NULL,
      \`two_factor\` TEXT NULL,
      \`recovery_email\` VARCHAR(255) NULL,
      \`created_at\` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      KEY \`idx_profile_cred_profile\` (\`profile_id\`),
      KEY \`idx_profile_cred_site\` (\`site_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Seed default sites
  for (const s of DEFAULT_SITES) {
    await execute(
      'INSERT IGNORE INTO `profile_sites` (`id`, `name`, `rank`) VALUES (?, ?, ?)',
      [s.id, s.name, s.rank]
    );
  }

  // Seed recovered profiles
  for (const p of RECOVERED_PROFILES) {
    await execute(`
      INSERT INTO \`profiles_data\` (\`id\`, \`name\`, \`gender\`, \`address\`, \`title\`, \`notes\`, \`rank\`, \`created_at\`)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        \`name\` = VALUES(\`name\`),
        \`notes\` = COALESCE(\`notes\`, VALUES(\`notes\`)),
        \`rank\` = VALUES(\`rank\`)
    `, [p.id, p.name, p.gender, p.address, p.title, p.notes, p.rank, p.created_at]);
  }

  // Seed known initial credentials for Lilach Nave (Gmail)
  await execute(`
    INSERT IGNORE INTO \`profile_credentials\` (\`id\`, \`profile_id\`, \`site_id\`, \`username\`, \`login_url\`)
    VALUES ('cred_lilach_gmail', 'profile_1794715434', 'site_gmail', 'lilach.nave.1982@gmail.com', 'https://mail.google.com')
  `);

  // Seed Rachel Thomson (Twitter/X)
  await execute(`
    INSERT IGNORE INTO \`profile_credentials\` (\`id\`, \`profile_id\`, \`site_id\`, \`username\`, \`login_url\`)
    VALUES ('cred_rachel_x', 'profile_1795018971', 'site_twitter', '@T34651Rachel', 'https://x.com')
  `);
}

export function ensureProfileTables(): Promise<void> {
  if (!profilesEnsured) {
    profilesEnsured = runProfilesMigration().catch((err) => {
      profilesEnsured = null;
      console.error('ensureProfileTables failed:', err);
    });
  }
  return profilesEnsured;
}
