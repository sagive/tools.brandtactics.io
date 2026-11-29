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
  { id: 'site_notion', name: 'Notion', rank: 8 },
  { id: 'site_reddit', name: 'Reddit', rank: 9 },
  { id: 'site_wikidata', name: 'Wikidata', rank: 10 },
  { id: 'site_pearltrees', name: 'Pearltrees', rank: 11 },
  { id: 'site_strikingly', name: 'Strikingly', rank: 12 },
  { id: 'site_site123', name: 'Site123', rank: 13 },
  { id: 'site_devto', name: 'Dev.to', rank: 14 }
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

  // Seed recovered profile credentials
  const RECOVERED_CREDENTIALS = [
    // Lilach Nave
    { id: 'cred_lilach_gmail', profile_id: 'profile_1794715434', site_id: 'site_gmail', username: 'lilach.nave.1982@gmail.com', password: 'sGx5@73194g', login_url: 'https://mail.google.com' },
    { id: 'cred_lilach_fb', profile_id: 'profile_1794715434', site_id: 'site_facebook', username: 'lilach.nave.1982@gmail.com', password: 'nVe5273194fb', login_url: 'https://www.facebook.com' },
    { id: 'cred_lilach_x', profile_id: 'profile_1794715434', site_id: 'site_twitter', username: '@NaveLilach83886', password: 'nVe5273194x', login_url: 'https://x.com' },
    { id: 'cred_lilach_reddit', profile_id: 'profile_1794715434', site_id: 'site_reddit', username: 'LilachNave82', password: 'sGx5273194r', login_url: 'https://www.reddit.com' },
    { id: 'cred_lilach_wikidata', profile_id: 'profile_1794715434', site_id: 'site_wikidata', username: 'Lilach1982', password: 'L!lach5273194', login_url: 'https://www.wikidata.org' },
    { id: 'cred_lilach_pearltrees', profile_id: 'profile_1794715434', site_id: 'site_pearltrees', username: 'lilachnave', password: 'bl0g5273194', login_url: 'https://www.pearltrees.com' },
    { id: 'cred_lilach_notion', profile_id: 'profile_1794715434', site_id: 'site_notion', username: 'lilach.nave.1982@gmail.com', password: '', login_url: 'https://app.notion.com' },

    // Gili Elmakyes
    { id: 'cred_gili_gmail', profile_id: 'profile_1795018859', site_id: 'site_gmail', username: 'givingcubby528@gmail.com', password: 'GiliElm2026!#', login_url: 'https://mail.google.com' },
    { id: 'cred_gili_site123', profile_id: 'profile_1795018859', site_id: 'site_site123', username: 'givingcubby528@gmail.com', password: 'GiliElm2026!#', login_url: 'https://www.site123.com' },
    { id: 'cred_gili_strikingly', profile_id: 'profile_1795018859', site_id: 'site_strikingly', username: 'givingcubby528@gmail.com', password: 'GiliElm2026!#', login_url: 'https://www.strikingly.com' },
    { id: 'cred_gili_devto', profile_id: 'profile_1795018859', site_id: 'site_devto', username: 'givingcubby528@gmail.com', password: 'GiliElm2026!#', login_url: 'https://dev.to' },

    // Dewey Raposo
    { id: 'cred_dewey_gmail', profile_id: 'profile_1795674709', site_id: 'site_gmail', username: 'deweyraposo759@gmail.com', password: '', login_url: 'https://mail.google.com' },

    // Rachel Thomson
    { id: 'cred_rachel_gmail', profile_id: 'profile_1795018971', site_id: 'site_gmail', username: 'darrenhawk463@gmail.com', password: 'rjkyunh1!Q', login_url: 'https://mail.google.com' },
    { id: 'cred_rachel_x', profile_id: 'profile_1795018971', site_id: 'site_twitter', username: '@T34651Rachel', password: '4tx95DRhTz', login_url: 'https://x.com' },
    { id: 'cred_rachel_fb', profile_id: 'profile_1795018971', site_id: 'site_facebook', username: 'rachel.thomson', password: '', login_url: 'https://www.facebook.com' },

    // Rene Adler
    { id: 'cred_rene_gmail', profile_id: 'profile_1795019020', site_id: 'site_gmail', username: 'reneadler1997@gmail.com', password: '', login_url: 'https://mail.google.com' },
    { id: 'cred_rene_fb', profile_id: 'profile_1795019020', site_id: 'site_facebook', username: 'reneadler1997@gmail.com', password: 'sGx5273194raf', login_url: 'https://www.facebook.com' },
    { id: 'cred_rene_x', profile_id: 'profile_1795019020', site_id: 'site_twitter', username: '@reneadler84', password: 'sGx5273194rx', login_url: 'https://x.com' },

    // Albert Michelson
    { id: 'cred_albert_gmail', profile_id: 'profile_1795018919', site_id: 'site_gmail', username: 'talime.banana1984@gmail.com', password: 'sGx5273194g', login_url: 'https://mail.google.com' },
    { id: 'cred_albert_x', profile_id: 'profile_1795018919', site_id: 'site_twitter', username: 'albert', password: '', login_url: 'https://x.com' },

    // Brandtactic Outreach
    { id: 'cred_outreach_gmail', profile_id: 'profile_brandtactic_outreach', site_id: 'site_gmail', username: 'info@brandtactics.io', password: 'sGx5@73194ggl', login_url: 'https://mail.google.com' },

    // Imri Sagive
    { id: 'cred_imri_gmail', profile_id: 'profile_default', site_id: 'site_gmail', username: 'imrisagive@gmail.com', password: 'sGx5273194ggl', login_url: 'https://mail.google.com' },
    { id: 'cred_imri_fb', profile_id: 'profile_default', site_id: 'site_facebook', username: 'imrisagive@hotmail.com', password: 'sGx5@73194fb', login_url: 'https://www.facebook.com' },
    { id: 'cred_imri_x', profile_id: 'profile_default', site_id: 'site_twitter', username: '@SagivEnduser', password: '', login_url: 'https://x.com' }
  ];

  for (const c of RECOVERED_CREDENTIALS) {
    await execute(`
      INSERT INTO \`profile_credentials\` (\`id\`, \`profile_id\`, \`site_id\`, \`username\`, \`password\`, \`login_url\`)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        \`username\` = VALUES(\`username\`),
        \`password\` = COALESCE(NULLIF(VALUES(\`password\`), ''), \`password\`),
        \`login_url\` = VALUES(\`login_url\`)
    `, [c.id, c.profile_id, c.site_id, c.username, c.password, c.login_url]);
  }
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
