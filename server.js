// ============================================================
// Restaurant Voice AI - Server (Main)
// ============================================================
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const multer = require('multer');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { OAuth2Client } = require('google-auth-library');
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const crypto = require('crypto');
console.log('Cloudinary Config:', {
  cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
  apiKeyExists: !!process.env.CLOUDINARY_API_KEY?.trim(),
  secretExists: !!process.env.CLOUDINARY_API_SECRET?.trim(),
  secretLength: process.env.CLOUDINARY_API_SECRET?.trim().length
});
const { supportRAG, voiceRAG, embed, getEmbedStats, semanticCache } = require('./rag');
const { registerVoiceRoutes } = require('./voice-assistant');
const { registerSupportRoutes } = require('./support-chatbot');

// ============================================================
// 1) Config
// ============================================================
const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const CHAT_MODEL = process.env.CHAT_MODEL || 'qwen3:4b-instruct';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text:latest';
const DB_NAME = process.env.DB_NAME || 'restaurant_voice_ai';

const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

async function uploadToCloudinary(filePath) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are missing');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'restaurant-voice-ai';

  const signatureString = `folder=${folder}&timestamp=${timestamp}`;

 const signature = crypto
  .createHash('sha1')
  .update(signatureString + apiSecret)
  .digest('hex');
  const fileBuffer = fs.readFileSync(filePath);
  const formData = new FormData();

  formData.append('file', new Blob([fileBuffer]), path.basename(filePath));
  formData.append('api_key', apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('signature', signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error?.message || 'Cloudinary upload failed');
  }

  return result.secure_url;
}

// ============================================================
// 2) Static routes
// ============================================================
app.get('/voice', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/voice.html')));
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/about.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/Login.html')));
app.get('/menu', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/menu.html')));
app.get('/contact', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/contact.html')));
app.get('/privacy', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/privacy.html')));
app.get('/terms', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/terms.html')));
app.get('/checkout', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/checkout.html')));
app.get('/register', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/register.html')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));

// ============================================================
// 3) Database
// ============================================================
let pool;

async function connectDatabase() {
   const dbSSL = process.env.DB_HOST?.includes('enzonic.com')
    ? {}
    : undefined;
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
        ssl: dbSSL,
    charset: 'utf8mb4',
  });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.end();
  console.log(`   ✅ قاعدة البيانات "${DB_NAME}" جاهزة`);

  pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
        ssl: dbSSL,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4_unicode_ci',
    dateStrings: true,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      image VARCHAR(500) DEFAULT '',
      bg_color VARCHAR(20) DEFAULT '#fdfaf3',
      bg_image VARCHAR(500) DEFAULT '',
      description TEXT,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sort (sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS menu (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      category VARCHAR(100) NOT NULL,
      description TEXT,
      available TINYINT(1) DEFAULT 1,
      image VARCHAR(500) DEFAULT '',
      variants JSON,
      modifiers JSON,
      allergens TEXT,
      is_spicy TINYINT(1) DEFAULT 0,
      is_vegetarian TINYINT(1) DEFAULT 0,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_category (category),
      INDEX idx_available (available),
      INDEX idx_sort (sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      items JSON NOT NULL,
      total DECIMAL(10,2) NOT NULL,
      status VARCHAR(50) DEFAULT 'جديد',
      customer_name VARCHAR(255) DEFAULT '',
      customer_phone VARCHAR(50) DEFAULT '',
      customer_address TEXT,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status),
      INDEX idx_created (created_at DESC)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      \`key\` VARCHAR(100) PRIMARY KEY,
      value TEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin (
      id INT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      password VARCHAR(255) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS knowledge (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question VARCHAR(500) DEFAULT '',
      answer TEXT NOT NULL,
      category VARCHAR(100) DEFAULT 'عام',
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_category (category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      phone VARCHAR(20) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cart_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      menu_item_id INT NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_user_menu (user_id, menu_item_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu(id) ON DELETE CASCADE,
      INDEX idx_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(50),
      subject VARCHAR(255),
      message TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learned_faq (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question VARCHAR(500) NOT NULL,
      question_normalized VARCHAR(500) NOT NULL,
      answer TEXT NOT NULL,
      embedding JSON,
      hits INT DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_normalized (question_normalized(100)),
      INDEX idx_hits (hits DESC)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // ✅ NEW: جدول الكاش الدائم للطلبات الصوتية
  await pool.query(`
    CREATE TABLE IF NOT EXISTS voice_order_cache (
      id INT AUTO_INCREMENT PRIMARY KEY,
      question VARCHAR(500) NOT NULL,
      question_normalized VARCHAR(500) NOT NULL,
      embedding JSON NOT NULL,
      items JSON NOT NULL,
      action VARCHAR(20) DEFAULT 'add',
      hits INT DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_norm (question_normalized(100)),
      INDEX idx_hits (hits DESC)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await safeAlter('users', 'email', "ALTER TABLE users ADD COLUMN email VARCHAR(255) NULL UNIQUE AFTER phone");
  await safeAlter('users', 'google_id', "ALTER TABLE users ADD COLUMN google_id VARCHAR(255) NULL UNIQUE AFTER email");
  await safeAlter('users', 'password_mod', "ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NULL");
  await safeAlter('users', 'phone_mod', "ALTER TABLE users MODIFY COLUMN phone VARCHAR(20) NULL");

  await safeAlter('cart_items', 'selected_variant', "ALTER TABLE cart_items ADD COLUMN selected_variant JSON AFTER quantity");
  await safeAlter('cart_items', 'selected_modifiers', "ALTER TABLE cart_items ADD COLUMN selected_modifiers JSON AFTER selected_variant");
  await safeAlter('cart_items', 'unit_price', "ALTER TABLE cart_items ADD COLUMN unit_price DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER selected_modifiers");
  await safeAlter('cart_items', 'configuration_key', "ALTER TABLE cart_items ADD COLUMN configuration_key VARCHAR(64) DEFAULT '' AFTER unit_price");
  await safeAlter('cart_items', 'unique_user_config', "ALTER TABLE cart_items DROP INDEX unique_user_menu, ADD UNIQUE KEY unique_user_config (user_id, menu_item_id, configuration_key)");

  await safeAlter('contact_messages', 'full_name', "ALTER TABLE contact_messages CHANGE COLUMN name full_name VARCHAR(255) NOT NULL");
  await safeAlter('contact_messages', 'status', "ALTER TABLE contact_messages ADD COLUMN status VARCHAR(20) DEFAULT 'new' AFTER message");
  await safeAlter('contact_messages', 'idx_status', "ALTER TABLE contact_messages ADD INDEX idx_status (status)");
  await safeAlter('contact_messages', 'idx_created', "ALTER TABLE contact_messages ADD INDEX idx_created (created_at DESC)");
  await safeAlter('contact_messages', 'charset_fix', "ALTER TABLE contact_messages CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

  // ✅ NEW: التأكد من وجود أعمدة menu (بعض قواعد البيانات القديمة ناقصها)
  await safeAlter('menu', 'variants', "ALTER TABLE menu ADD COLUMN variants JSON");
  await safeAlter('menu', 'modifiers', "ALTER TABLE menu ADD COLUMN modifiers JSON");
  await safeAlter('menu', 'allergens', "ALTER TABLE menu ADD COLUMN allergens TEXT");
  await safeAlter('menu', 'image', "ALTER TABLE menu ADD COLUMN image VARCHAR(500) DEFAULT ''");
  await safeAlter('menu', 'is_spicy', "ALTER TABLE menu ADD COLUMN is_spicy TINYINT(1) DEFAULT 0");
  await safeAlter('menu', 'is_vegetarian', "ALTER TABLE menu ADD COLUMN is_vegetarian TINYINT(1) DEFAULT 0");
  await safeAlter('menu', 'sort_order', "ALTER TABLE menu ADD COLUMN sort_order INT DEFAULT 0");
  await safeAlter('menu', 'available', "ALTER TABLE menu ADD COLUMN available TINYINT(1) DEFAULT 1");
  await safeAlter('menu', 'description', "ALTER TABLE menu ADD COLUMN description TEXT");

  console.log('   ✅ الجداول جاهزة');
  await seedData();
}
  
async function safeAlter(table, column, sql) {
  try {
    await pool.query(sql);
  } catch (e) {
    if (!['ER_DUP_FIELDNAME', 'ER_CANT_DROP_FIELD_OR_KEY', 'ER_DUP_KEYNAME', 'ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(e.code)) {
      console.warn(`   ⚠️  ALTER ${table}.${column} skip:`, e.code || e.message);
    }
  }
}

async function seedData() {
  // ═══ One-time migration: تبسيط المنيو (إزالة الأنواع والإضافات) ═══
  try {
    const [[simplified]] = await pool.query("SELECT COUNT(*) as c FROM settings WHERE `key` = 'menu_simplified_v1'");
    if (simplified.c === 0) {
      const menuUpdates = [
        ['برغر لحم', 'لحم بقري طازج، جبنة شيدر، خس، طماطم، بصل، مخلل، صوص خاص'],
        ['برغر دجاج', 'صدر دجاج مشوي، خس، طماطم، بصل، مخلل، صوص الثوم'],
        ['برغر نباتي', 'قرص نباتي، خس، طماطم، بصل، مخلل، صوص خاص'],
        ['بيتزا مارغريتا', 'صلصة طماطم، جبنة موزاريلا، زعتر'],
        ['بيتزا خضار', 'صلصة طماطم، جبنة موزاريلا، فلفل، زيتون، بصل، طماطم'],
        ['شاورما دجاج', 'دجاج مشوي، ثومية، مخلل، خس، طماطم'],
        ['شاورما لحم', 'لحم مشوي، طحينة، بصل، بقدونس، خس، طماطم'],
        ['فلافل', 'فلافل مقلية، طحينة، خس، طماطم، مخلل'],
        ['حمص', 'حمص مهروس، طحينة، زيت زيتون، ليمون'],
        ['تبولة', 'بقدونس، برغل، طماطم، بصل، ليمون، زيت زيتون'],
        ['فتوش', 'خس، خيار، طماطم، نعناع، خبز محمص، دبس رمان'],
        ['كولا', 'كولا مثلجة'],
        ['عصير برتقال', 'عصير برتقال طازج'],
        ['ماء', 'مياه معدنية'],
        ['كنافة', 'كنافة نابلسية، جبنة، قطر'],
        ['بقلاوة', 'بقلاوة بالفستق الحلبي'],
      ];
      let updated = 0;
      for (const [name, desc] of menuUpdates) {
        const [r] = await pool.query(
          "UPDATE menu SET variants='[]', modifiers='[]', allergens='', description=? WHERE name=?",
          [desc, name]
        );
        if (r.affectedRows > 0) updated++;
      }
      await pool.query("INSERT INTO settings (`key`, value) VALUES ('menu_simplified_v1', 'true')");
      console.log(`   ✅ تم تبسيط المنيو (${updated} صنف)`);
    }
  } catch (e) {
    console.warn('   ⚠️ Menu simplification skipped:', e.message);
  }

  const [[catCount]] = await pool.query('SELECT COUNT(*) as c FROM categories');
  if (catCount.c === 0) {
    const cats = [
      ['برغر', 'برغر طازج بأيدي طهاة خبراء', '#fff4e6', 1],
      ['بيتزا', 'بيتزا إيطالية أصيلة', '#fff0f0', 2],
      ['شاورما', 'شاورما شرقية محضّرة يومياً', '#f0f7ff', 3],
      ['مقبلات', 'مقبلات شرقية تقليدية', '#f5f0e6', 4],
      ['سلطات', 'سلطات طازجة يومياً', '#f0fff4', 5],
      ['مشروبات', 'مشروبات ساخنة وباردة', '#f5f0ff', 6],
      ['حلويات', 'حلويات شرقية وغربية', '#fff5f5', 7],
    ];
    for (const c of cats) {
      await pool.query('INSERT INTO categories (name, description, bg_color, sort_order) VALUES (?, ?, ?, ?)', c);
    }
    console.log('   ✅ الفئات أضيفت');
  }

  const [[menuCount]] = await pool.query('SELECT COUNT(*) as c FROM menu');
  if (menuCount.c === 0) {
    const items = [
      ['برغر لحم', 25, 'برغر', 'لحم بقري طازج، جبنة شيدر، خس، طماطم، بصل، مخلل، صوص خاص',
        '[]', '[]', '', 0, 0, 1],
      ['برغر دجاج', 22, 'برغر', 'صدر دجاج مشوي، خس، طماطم، بصل، مخلل، صوص الثوم',
        '[]', '[]', '', 0, 0, 2],
      ['برغر نباتي', 20, 'برغر', 'قرص نباتي، خس، طماطم، بصل، مخلل، صوص خاص',
        '[]', '[]', '', 0, 1, 3],
      ['بيتزا مارغريتا', 30, 'بيتزا', 'صلصة طماطم، جبنة موزاريلا، زعتر',
        '[]', '[]', '', 0, 1, 1],
      ['بيتزا خضار', 35, 'بيتزا', 'صلصة طماطم، جبنة موزاريلا، فلفل، زيتون، بصل، طماطم',
        '[]', '[]', '', 0, 1, 2],
      ['شاورما دجاج', 18, 'شاورما', 'دجاج مشوي، ثومية، مخلل، خس، طماطم',
        '[]', '[]', '', 0, 0, 1],
      ['شاورما لحم', 22, 'شاورما', 'لحم مشوي، طحينة، بصل، بقدونس، خس، طماطم',
        '[]', '[]', '', 0, 0, 2],
      ['فلافل', 10, 'مقبلات', 'فلافل مقلية، طحينة، خس، طماطم، مخلل', '[]', '[]', '', 0, 1, 1],
      ['حمص', 12, 'مقبلات', 'حمص مهروس، طحينة، زيت زيتون، ليمون', '[]', '[]', '', 0, 1, 2],
      ['تبولة', 15, 'سلطات', 'بقدونس، برغل، طماطم، بصل، ليمون، زيت زيتون', '[]', '[]', '', 0, 1, 1],
      ['فتوش', 18, 'سلطات', 'خس، خيار، طماطم، نعناع، خبز محمص، دبس رمان', '[]', '[]', '', 0, 1, 2],
      ['كولا', 5, 'مشروبات', 'كولا مثلجة', '[]', '[]', '', 0, 1, 1],
      ['عصير برتقال', 8, 'مشروبات', 'عصير برتقال طازج', '[]', '[]', '', 0, 1, 2],
      ['ماء', 3, 'مشروبات', 'مياه معدنية', '[]', '[]', '', 0, 1, 3],
      ['كنافة', 15, 'حلويات', 'كنافة نابلسية، جبنة، قطر', '[]', '[]', '', 0, 1, 1],
      ['بقلاوة', 12, 'حلويات', 'بقلاوة بالفستق الحلبي', '[]', '[]', '', 0, 1, 2],
    ];
    for (const item of items) {
      await pool.query(
        'INSERT INTO menu (name, price, category, description, variants, modifiers, allergens, is_spicy, is_vegetarian, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        item
      );
    }
    console.log('   ✅ القائمة أضيفت');
  }

  const [[setCount]] = await pool.query('SELECT COUNT(*) as c FROM settings');
  if (setCount.c === 0) {
    const defaults = {
      restaurantName: 'مطعم الشام',
      tagline: 'أصالة المطبخ الشامي في كل لقمة',
      phone: '0599-123-456',
      address: 'شارع الجامعة، رام الله، فلسطين',
      hours: 'يومياً من 10 صباحاً حتى 12 منتصف الليل',
      about: 'مطعم الشام يقدم أشهى الأطباق الشرقية والمشاوي الطازجة.',
      currency: 'شيكل',
      logo: '',
      deliveryTime: '30-45 دقيقة',
      deliveryFee: '10',
      minOrder: '30',
      deliveryAreas: 'رام الله، البيرة، بيتونيا',
      paymentMethods: 'نقداً عند التسليم، بطاقة عند الاستلام',
      branches: 'فرع رئيسي - رام الله',
      learningEnabled: 'true',
    };
    for (const [k, v] of Object.entries(defaults)) {
      await pool.query('INSERT INTO settings (\`key\`, value) VALUES (?, ?)', [k, v]);
    }
    console.log('   ✅ الإعدادات أضيفت');
  }

  const [[adminCount]] = await pool.query('SELECT COUNT(*) as c FROM admin');
  if (adminCount.c === 0) {
    await pool.query(
      'INSERT INTO admin (id, email, password) VALUES (1, ?, ?)',
      ['admin@alsham.com', 'Dania123']
    );
    console.log('   ✅ الأدمن أضيف');
  }

  const faqs = [
    ['كم مدة التوصيل؟', 'التوصيل عادة من 30 إلى 45 دقيقة حسب المنطقة والضغط.', 'توصيل', 1],
    ['كم رسوم التوصيل؟', 'رسوم التوصيل 10 شيكل لجميع مناطق التغطية.', 'توصيل', 2],
    ['شو مناطق التوصيل؟', 'نوصّل لرام الله والبيرة وبيتونيا والمناطق المجاورة.', 'توصيل', 3],
    ['شو الحد الأدنى للطلب؟', 'الحد الأدنى للطلب 30 شيكل.', 'توصيل', 4],
    ['هل يوجد توصيل خارج رام الله؟', 'حالياً التوصيل متاح فقط لمناطق التغطية المحددة: رام الله، البيرة، بيتونيا.', 'توصيل', 5],
    ['كيف أتابع طلبي بعد الإرسال؟', 'يمكنك التواصل معنا على 0599-123-456 لمعرفة حالة طلبك.', 'توصيل', 6],
    ['هل يمكن تحديد وقت توصيل؟', 'نعم، يمكنك كتابة الوقت المفضل في ملاحظات الطلب.', 'توصيل', 7],
    ['شو وقت التوصيل في الذروة؟', 'في أوقات الذروة قد يصل إلى 60 دقيقة كحد أقصى.', 'توصيل', 8],
    ['هل التغليف يحافظ على حرارة الأكل؟', 'نعم، نستخدم تغليف حراري مخصص لكل نوع طعام.', 'توصيل', 9],
    ['هل يمكن توصيل الطلب للعمل؟', 'نعم، فقط أدخل عنوان العمل بالتفصيل عند الطلب.', 'توصيل', 10],
    ['هل التوصيل للطلبات الكبيرة متاح؟', 'نعم، للطلبات الكبيرة (10+ وجبات) يرجى الاتصال قبل ساعة.', 'توصيل', 11],
    ['في وقت ما في توصيل خلاله؟', 'التوصيل متاح فقط خلال ساعات العمل: من 10 صباحاً حتى 12 منتصف الليل.', 'توصيل', 12],
    ['هل يمكن توصيل الطلب للسيارة؟', 'نعم، يمكنك طلب ذلك في الملاحظات وسنرتب الأمر.', 'توصيل', 13],
    ['كيف يتم حساب رسوم التوصيل؟', 'رسوم ثابتة 10 شيكل لجميع مناطق التغطية، بغض النظر عن حجم الطلب.', 'توصيل', 14],
    ['هل يمكن تحديد وقت محدد للتوصيل؟', 'نعم، يمكن تحديد الوقت المفضل في خانة الملاحظات.', 'توصيل', 15],
    ['شو طرق الدفع المتاحة؟', 'نقبل الدفع نقداً عند التسليم أو بالبطاقة (Visa/Mastercard) عند الاستلام.', 'دفع', 16],
    ['هل في دفع أونلاين؟', 'حالياً الدفع عند الاستلام فقط، لا يوجد دفع أونلاين.', 'دفع', 17],
    ['هل في Apple Pay؟', 'الدفع عبر البطاقة عند الاستلام يشمل Apple Pay.', 'دفع', 18],
    ['هل يمكن الدفع بالدولار؟', 'الأسعار بالشيكل الإسرائيلي، ونقبل الدفع بالدولار بسعر الصرف الحالي.', 'دفع', 19],
    ['هل الأسعار شاملة الضريبة؟', 'نعم، جميع الأسعار المعروضة شاملة الضريبة.', 'دفع', 20],
    ['هل في فاتورة رسمية؟', 'نعم، يمكنك طلب فاتورة رسمية عند التسليم.', 'دفع', 21],
    ['هل الدفع لشركة أو مؤسسة؟', 'نعم، للطلبات المؤسسية الكبيرة يرجى التواصل معنا مسبقاً.', 'دفع', 22],
    ['هل في بطاقات هدايا؟', 'حالياً لا يوجد بطاقات هدايا.', 'دفع', 23],
    ['هل في محفظة إلكترونية؟', 'لا، نقبل النقد والبطاقات فقط.', 'دفع', 24],
    ['شو أسرع طريقة دفع؟', 'الدفع النقدي عند الاستلام هو الأسرع والأسهل.', 'دفع', 25],
    ['شو ساعات العمل؟', 'نفتح يومياً من الساعة 10 صباحاً حتى 12 منتصف الليل.', 'عام', 26],
    ['متى تفتحون؟', 'نفتح يومياً من الساعة 10 صباحاً.', 'عام', 27],
    ['متى تسكرون؟', 'نسكر يومياً عند الساعة 12 منتصف الليل.', 'عام', 28],
    ['هل تفتحون يوم الجمعة؟', 'نعم، نفتح يومياً بما فيها الجمعة والسبت.', 'عام', 29],
    ['هل تفتحون في رمضان؟', 'نعم، ساعات رمضان تكون من 4 عصراً حتى 2 صباحاً.', 'عام', 30],
    ['شو عنوان المطعم؟', 'شارع الجامعة، رام الله، فلسطين.', 'عام', 31],
    ['كيف أوصل للمطعم؟', 'يمكنك البحث عن "مطعم الشام رام الله" في Google Maps.', 'عام', 32],
    ['في فرع ثاني؟', 'حالياً لدينا فرع واحد رئيسي في رام الله.', 'عام', 33],
    ['في موقف سيارات؟', 'نعم، يوجد موقف سيارات مجاني خلف المطعم.', 'عام', 34],
    ['في جلسات داخلية وخارجية؟', 'نعم، يوجد جلسات داخلية وخارجية.', 'عام', 35],
    ['شو عندكم من الأصناف؟', 'عندنا برغر، بيتزا، شاورما، مقبلات، سلطات، مشروبات، وحلويات.', 'منيو', 36],
    ['شو الأصناف المشهورة؟', 'الأكثر طلباً: برغر الدجاج، بيتزا مارغريتا، شاورما اللحم، وكنافة نابلسية.', 'منيو', 37],
    ['شو أنواع البرغر؟', 'برغر لحم (25 شيكل)، برغر دجاج (22 شيكل)، وبرغر نباتي (20 شيكل).', 'منيو', 38],
    ['شو أنواع البيتزا؟', 'بيتزا مارغريتا (30 شيكل) وبيتزا خضار (35 شيكل).', 'منيو', 39],
    ['شو أسعار الشاورما؟', 'شاورما دجاج 18 شيكل، شاورما لحم 22 شيكل.', 'منيو', 40],
    ['في برغر نباتي؟', 'نعم، برغر نباتي بـ 20 شيكل مع خضار طازجة.', 'منيو', 41],
    ['في بيتزا خضار؟', 'نعم، بيتزا خضار بـ 35 شيكل.', 'منيو', 42],
    ['شو أحجام البيتزا؟', 'بيتزا مارغريتا وبيتزا خضار، كل واحدة حجم واحد.', 'منيو', 43],
    ['في وجبات أطفال؟', 'يمكن تجهيز حصص صغيرة للأطفال عند الطلب.', 'منيو', 44],
    ['في وجبات عائلية؟', 'نعم، عرض العائلة: 4 برغر + بطاطا كبيرة + 4 مشروبات بـ 90 شيكل.', 'منيو', 45],
    ['شو المشروبات المتاحة؟', 'كولا (5)، عصير برتقال طازج (8)، ومياه معدنية (3).', 'منيو', 46],
    ['في عصائر طازجة؟', 'نعم، عصير برتقال طازج بـ 8 شيكل.', 'منيو', 47],
    ['في قهوة؟', 'حالياً لا نقدم القهوة.', 'منيو', 48],
    ['في شاي؟', 'غير متوفر حالياً.', 'منيو', 49],
    ['شو الحلويات المتاحة؟', 'كنافة نابلسية (15) وبقلاوة بالفستق الحلبي (12).', 'منيو', 50],
    ['في كنافة؟', 'نعم، كنافة نابلسية بالجبنة بـ 15 شيكل.', 'منيو', 51],
    ['في بقلاوة؟', 'نعم، بقلاوة بالفستق الحلبي بـ 12 شيكل.', 'منيو', 52],
    ['في مقبلات؟', 'نعم، فلافل (10) وحمص (12).', 'منيو', 53],
    ['في شوربة؟', 'حالياً لا نقدم شوربة.', 'منيو', 54],
    ['في سلطات؟', 'نعم، تبولة (15) وفتوش (18).', 'منيو', 55],
    ['في فطور؟', 'لا، لكن نفتح من 10 صباحاً وتتوفر جميع الأصناف.', 'منيو', 56],
    ['شو الأكثر مبيعاً؟', 'برغر الدجاج وشاورما اللحم هما الأكثر طلباً.', 'منيو', 57],
    ['في وجبات كومبو؟', 'نعم، عرض العائلة هو الكومبو الرئيسي.', 'منيو', 58],
    ['شو أسعار المقبلات؟', 'فلافل 10 شيكل، حمص 12 شيكل.', 'منيو', 59],
    ['في مشاوي؟', 'حالياً البرغر والشاورما هما الخيارات الرئيسية للحوم.', 'منيو', 60],
    ['في أكل نباتي؟', 'نعم: برغر نباتي، بيتزا مارغريتا، بيتزا خضار، فلافل، حمص، تبولة، وفتوش.', 'حساسيات', 61],
    ['في أكل بدون جلوتين؟', 'معظم الأصناف تحتوي على جلوتين، للأسف ما عندنا خيارات خالية تماماً.', 'حساسيات', 62],
    ['في أكل حلال؟', 'نعم، جميع المكونات حلال 100%.', 'حساسيات', 63],
    ['شو الأصناف اللي فيها مكسرات؟', 'البقلاوة تحتوي على فستق حلبي.', 'حساسيات', 64],
    ['شو الأصناف اللي فيها حليب؟', 'البرغر (جبنة شيدر)، البيتزا (موزاريلا)، والكنافة (جبنة).', 'حساسيات', 65],
    ['في أكل للأطفال؟', 'جميع الأصناف مناسبة للأطفال، ونقدم حصص صغيرة عند الطلب.', 'حساسيات', 66],
    ['في أكل صحي؟', 'عندنا سلطات، خيارات نباتية، وأصناف بدون إضافات دسمة.', 'حساسيات', 67],
    ['في أكل قليل السعرات؟', 'يمكنك طلب السلطات، أو البرغر بدون جبنة وإضافات.', 'حساسيات', 68],
    ['في أكل حار؟', 'حالياً الأصناف كلها عادية بدون خيارات حارة إضافية.', 'حساسيات', 69],
    ['هل يمكن تعديل الأصناف للحساسية؟', 'يمكن إزالة بعض المكونات، لكن لا يمكن ضمان خلو كامل من مسببات الحساسية.', 'حساسيات', 70],
    ['في أكل كوشر؟', 'لا، المطعم حلال فقط وليس كوشر.', 'حساسيات', 71],
    ['في أكل صيامي (نباتي صرف)؟', 'نعم، الفلافل والحمص والتبولة والفتوش جميعها نباتية صرفة.', 'حساسيات', 72],
    ['في عروض حالياً؟', 'نعم، عرض العائلة بـ 90 شيكل (4 برغر + بطاطا + 4 مشروبات).', 'عروض', 73],
    ['في خصم للطلبات الكبيرة؟', 'نعم، للطلبات فوق 200 شيكل هناك خصم 5%.', 'عروض', 74],
    ['في كوبون خصم؟', 'تابع صفحتنا على السوشيال ميديا لمعرفة الكوبونات الحالية.', 'عروض', 75],
    ['شو عرض العائلة؟', '4 برغر + بطاطا كبيرة + 4 مشروبات بـ 90 شيكل فقط.', 'عروض', 76],
    ['في عرض طلاب؟', 'نعم، خصم 10% للطلاب ببطاقة جامعية سارية.', 'عروض', 77],
    ['في عرض رمضان؟', 'نعم، عرض إفطار رمضان بسعر خاص، تابع صفحتنا.', 'عروض', 78],
    ['في برنامج ولاء؟', 'حالياً لا يوجد برنامج ولاء، لكن نعمل عليه.', 'عروض', 79],
    ['في عرض عيد ميلاد؟', 'نعم، تواصل معنا قبل يومين من تاريخ عيد الميلاد.', 'عروض', 80],
    ['هل يمكن حجز طاولة؟', 'نعم، عبر الاتصال على 0599-123-456.', 'حجز', 81],
    ['في قاعات للحفلات؟', 'نعم، يوجد قسم خاص للحفلات بسعة 30 شخصاً.', 'حجز', 82],
    ['في خدمة مناسبات؟', 'نعم، نقدم خدمات للمناسبات الخاصة.', 'حجز', 83],
    ['في كوشة أعراس؟', 'حالياً لا يوجد كوشة أعراس.', 'حجز', 84],
    ['في غرف خاصة؟', 'نعم، يوجد غرفة VIP للحجوزات الصغيرة.', 'حجز', 85],
    ['كم سعة المطعم؟', 'سعة المطعم تقريباً 80 شخصاً.', 'حجز', 86],
    ['في حجز VIP؟', 'نعم، يمكن الحجز عبر التواصل المسبق مع الإدارة.', 'حجز', 87],
    ['كم وقت الحجز المسبق؟', 'للحجوزات الصغيرة يكفي 24 ساعة، وللحجوزات الكبيرة 48 ساعة.', 'حجز', 88],
    ['كيف أقدم شكوى؟', 'عبر نموذج التواصل في الموقع أو الاتصال على 0599-123-456.', 'شكاوى', 89],
    ['كيف أقدم اقتراح؟', 'نرحب بكل اقتراح عبر صفحة "تواصل معنا" في الموقع.', 'شكاوى', 90],
    ['كيف أتواصل مع الإدارة؟', 'عبر رقم الهاتف 0599-123-456 أو نموذج التواصل في الموقع.', 'شكاوى', 91],
    ['في رقم خدمة العملاء؟', 'نعم، 0599-123-456.', 'شكاوى', 92],
    ['في إيميل للتواصل؟', 'نعم، عبر نموذج التواصل في الموقع الذي يصل مباشرة للإدارة.', 'شكاوى', 93],
    ['في واتساب؟', 'نعم، يمكنك التواصل عبر نفس رقم الهاتف: 0599-123-456.', 'شكاوى', 94],
    ['كيف أطلب أونلاين؟', 'من الموقع: تصفح المنيو، أضف للسلة، اذهب للسلة، ثم أتمم الطلب.', 'الموقع', 95],
    ['كيف أستخدم المساعد الصوتي؟', 'افتح صفحة "المساعد الصوتي" واضغط المايك، ثم احكي طلبك.', 'الموقع', 96],
    ['كيف أستخدم الشات بوت؟', 'اضغط أيقونة الروبوت 🤖 أسفل يمين أي صفحة، واسأل سؤالك.', 'الموقع', 97],
    ['هل في تطبيق موبايل؟', 'حالياً الموقع متجاوب مع الموبايل، والتطبيق قيد التطوير.', 'الموقع', 98],
    ['في تسجيل دخول مطلوب؟', 'للطلب نعم يتطلب تسجيل دخول، للتصفح والاستفسار لا.', 'الموقع', 99],
    ['الموقع يدعم الإنجليزية؟', 'حالياً الموقع بالعربية، ودعم الإنجليزية قيد التطوير.', 'الموقع', 100],
    ['هل السلة محفوظة؟', 'نعم، السلة محفوظة في حسابك وتبقى حتى بعد إغلاق المتصفح.', 'الموقع', 101],
    ['كيف أتابع طلبي أونلاين؟', 'تواصل معنا على 0599-123-456 لمعرفة حالة طلبك.', 'الموقع', 102],
    ['شو اسم المطعم؟', 'مطعم الشام.', 'عام', 103],
    ['من متى المطعم موجود؟', 'منذ عدة سنوات، ونقدم أطباقاً شامية أصيلة.', 'عام', 104],
    ['شو فلسفة المطعم؟', 'أصالة المطبخ الشامي في كل لقمة، مع تجربة طلب ذكية.', 'عام', 105],
    ['هل المطعم عائلي؟', 'نعم، المطعم مناسب للعائلات والأطفال.', 'عام', 106],
    ['في واي فاي؟', 'نعم، واي فاي مجاني متاح للعملاء.', 'عام', 107],
    ['في مكان للصلاة؟', 'نعم، يوجد مصلى للرجال والنساء.', 'عام', 108],
    ['في أركيلة؟', 'لا، المطعم عائلي وخالٍ من التدخين.', 'عام', 109],
    ['في شاشات عرض؟', 'نعم، شاشات لعرض المباريات المهمة.', 'عام', 110],
    ['شو مكونات البرغر؟', 'لحم أو دجاج طازج، جبنة شيدر، خس، طماطم، بصل، مخلل، وصوص خاص.', 'طعام', 111],
    ['شو مكونات البيتزا؟', 'صلصة طماطم، جبنة موزاريلا، وزعتر (أو خضار حسب النوع).', 'طعام', 112],
    ['هل اللحم طازج؟', 'نعم، نستخدم لحماً طازجاً يومياً من موردين موثوقين.', 'طعام', 113],
    ['من وين اللحم؟', 'من موردين محليين موثوقين في فلسطين.', 'طعام', 114],
    ['هل الدجاج مضمون؟', 'نعم، دجاج طازج ومضمون من موردين معتمدين.', 'طعام', 115],
    ['هل الخضار طازج؟', 'نعم، نستخدم خضاراً طازجاً يومياً.', 'طعام', 116],
    ['في مواد حافظة؟', 'نستخدم أقل قدر ممكن من المواد الحافظة.', 'طعام', 117],
    ['في ألوان صناعية؟', 'لا، نستخدم مكونات طبيعية فقط.', 'طعام', 118],
    ['في وجبات كيتو؟', 'لا توجد وجبات كيتو رسمياً، لكن يمكنك طلب برغر بدون خبز أو سلطة.', 'طعام', 119],
    ['في وجبات نباتية صرفة؟', 'نعم، الفلافل والحمص والتبولة والفتوش كلها نباتية صرفة.', 'طعام', 120],
  ];

  const [existing] = await pool.query('SELECT question FROM knowledge WHERE question IS NOT NULL AND question != ""');
  const existingSet = new Set(existing.map(r => r.question));
  let addedCount = 0;
  for (const f of faqs) {
    if (!existingSet.has(f[0])) {
      await pool.query(
        'INSERT INTO knowledge (question, answer, category, sort_order) VALUES (?, ?, ?, ?)',
        f
      );
      addedCount++;
    }
  }
  if (addedCount > 0) {
    console.log(`   ✅ قاعدة المعرفة: أضيف ${addedCount} سؤال جديد`);
  } else {
    console.log(`   ✅ قاعدة المعرفة محدّثة (${existingSet.size} سؤال)`);
  }
}

// ============================================================
// 4) Helpers
// ============================================================
async function getSettings() {
  const [rows] = await pool.query('SELECT \`key\`, value FROM settings');
  const out = {};
  rows.forEach(r => { out[r.key] = r.value; });
  return out;
}

async function setSetting(key, value) {
  await pool.query(
    'INSERT INTO settings (\`key\`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
    [key, String(value)]
  );
}

async function getMenu(onlyAvailable = false) {
  const sql = onlyAvailable
    ? 'SELECT * FROM menu WHERE available = 1 ORDER BY sort_order, id'
    : 'SELECT * FROM menu ORDER BY category, sort_order, id';
  const [rows] = await pool.query(sql);
  return rows.map(r => ({
    id: r.id, name: r.name, price: parseFloat(r.price),
    category: r.category, description: r.description || '',
    available: !!r.available, image: r.image || '',
    variants: typeof r.variants === 'string' ? JSON.parse(r.variants) : (r.variants || []),
    modifiers: typeof r.modifiers === 'string' ? JSON.parse(r.modifiers) : (r.modifiers || []),
    allergens: r.allergens || '',
    is_spicy: !!r.is_spicy, is_vegetarian: !!r.is_vegetarian,
    sort_order: r.sort_order || 0,
  }));
}

async function getCategories() {
  const [rows] = await pool.query('SELECT * FROM categories ORDER BY sort_order, id');
  return rows;
}

async function getKnowledge() {
  const [rows] = await pool.query('SELECT * FROM knowledge ORDER BY sort_order, id');
  return rows;
}

async function getLearned() {
  try {
    const [rows] = await pool.query('SELECT * FROM learned_faq ORDER BY hits DESC, updated_at DESC LIMIT 200');
    return rows.map(r => ({
      ...r,
      embedding: typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding,
    }));
  } catch { return []; }
}

// ============================================================
// 5) Caches
// ============================================================
let _menuCache = null, _menuCacheAt = 0;
let _settingsCache = null, _settingsCacheAt = 0;
let _knowledgeCache = null, _knowledgeCacheAt = 0;
let _learnedCache = null, _learnedCacheAt = 0;
const CACHE_MS = 60000;

async function getMenuCached() {
  if (_menuCache && Date.now() - _menuCacheAt < CACHE_MS) return _menuCache;
  _menuCache = await getMenu(true);
  _menuCacheAt = Date.now();
  return _menuCache;
}

async function getSettingsCached() {
  if (_settingsCache && Date.now() - _settingsCacheAt < CACHE_MS) return _settingsCache;
  _settingsCache = await getSettings();
  _settingsCacheAt = Date.now();
  return _settingsCache;
}

async function getKnowledgeCached() {
  if (_knowledgeCache && Date.now() - _knowledgeCacheAt < CACHE_MS) return _knowledgeCache;
  _knowledgeCache = await getKnowledge();
  _knowledgeCacheAt = Date.now();
  return _knowledgeCache;
}

async function getLearnedCached() {
  if (_learnedCache && Date.now() - _learnedCacheAt < CACHE_MS) return _learnedCache;
  _learnedCache = await getLearned();
  _learnedCacheAt = Date.now();
  return _learnedCache;
}

// ============================================================
// 7) Middleware
// ============================================================
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'restaurant-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 8 },
}));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.join(__dirname, 'public')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(file.originalname);
    cb(null, uniqueName);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: 'غير مصرح' });
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
  next();
}

app.get('/cart', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'public/pages/cart.html'));
});

// ============================================================
// 8) SSE for admin dashboard
// ============================================================
const sseClients = new Set();

app.get('/api/events', requireAdmin, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write('event: connected\ndata: {}\n\n');

  sseClients.add(res);
  const pingInterval = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
  req.on('close', () => { clearInterval(pingInterval); sseClients.delete(res); });
});

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try { client.write(payload); } catch {}
  }
}

// ============================================================
// 9) Auth routes
// ============================================================
app.post('/api/admin/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const [rows] = await pool.query('SELECT * FROM admin WHERE id = 1');
    const admin = rows[0];
    if (admin && email === admin.email && password === admin.password) {
      req.session.admin = true;
      return res.json({ ok: true });
    }
    res.status(401).json({ ok: false, error: 'بيانات غير صحيحة' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/admin/me', (req, res) => res.json({ admin: !!(req.session && req.session.admin) }));

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, phone, email, password } = req.body || {};
    if (!name?.trim() || !phone?.trim() || !password) return res.status(400).json({ error: 'الاسم ورقم الهاتف وكلمة المرور مطلوبة' });
    if (!/^05[69]\d{7}$/.test(phone.trim())) return res.status(400).json({ error: 'رقم الهاتف غير صحيح' });
    if (password.length < 8) return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' });

    const userEmail = email?.trim() || null;
    if (userEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
      return res.status(400).json({ error: 'البريد الإلكتروني غير صحيح' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const [result] = await pool.query(
      'INSERT INTO users (name, phone, email, password) VALUES (?, ?, ?, ?)',
      [name.trim(), phone.trim(), userEmail, hashedPassword]
    );

    req.session.user = { id: result.insertId, name: name.trim(), phone: phone.trim(), email: userEmail };
    return res.status(201).json({ message: 'تم إنشاء الحساب بنجاح', user: req.session.user });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'رقم الهاتف أو البريد الإلكتروني مسجل مسبقًا' });
    console.error('Register error:', error);
    return res.status(500).json({ error: 'حدث خطأ أثناء إنشاء الحساب' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { phone, password } = req.body || {};
    if (!phone?.trim() || !password) return res.status(400).json({ error: 'رقم الهاتف وكلمة المرور مطلوبان' });

    const [users] = await pool.query(
      'SELECT id, name, phone, password FROM users WHERE phone = ? LIMIT 1',
      [phone.trim()]
    );
    if (users.length === 0) return res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' });

    const user = users[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' });

    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: 'تعذر إنشاء جلسة تسجيل الدخول' });
      req.session.user = { id: user.id, name: user.name, phone: user.phone };
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ error: 'تعذر حفظ جلسة تسجيل الدخول' });
        return res.status(200).json({ message: 'تم تسجيل الدخول بنجاح', user: req.session.user });
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الدخول' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الخروج' });
    res.clearCookie('connect.sid');
    return res.json({ message: 'تم تسجيل الخروج بنجاح' });
  });
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    if (!credential) return res.status(400).json({ error: 'بيانات تسجيل الدخول عبر Google مطلوبة' });

    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload || !payload.email_verified || !payload.sub) return res.status(401).json({ error: 'تعذر التحقق من حساب Google' });

    const googleId = payload.sub;
    const email = payload.email;
    const name = payload.name || 'Google User';

    const [googleUsers] = await pool.query('SELECT id, name, phone, email FROM users WHERE google_id = ? LIMIT 1', [googleId]);
    let user;

    if (googleUsers.length > 0) user = googleUsers[0];
    else {
      const [emailUsers] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (emailUsers.length > 0) return res.status(409).json({ error: 'هذا البريد مسجل مسبقاً. سجّلي الدخول بالطريقة المعتادة أولاً.' });

      const [result] = await pool.query(
        'INSERT INTO users (name, email, google_id, phone, password) VALUES (?, ?, ?, NULL, NULL)',
        [name, email, googleId]
      );
      user = { id: result.insertId, name, email, phone: null };
    }

    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: 'تعذر إنشاء جلسة تسجيل الدخول' });
      req.session.user = { id: user.id, name: user.name, phone: user.phone, email: user.email };
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ error: 'تعذر حفظ جلسة تسجيل الدخول' });
        return res.status(200).json({ message: 'تم تسجيل الدخول باستخدام Google بنجاح', user: req.session.user });
      });
    });
  } catch (error) {
    console.error('Google Login error:', error.message);
    return res.status(401).json({ error: 'فشل تسجيل الدخول باستخدام Google' });
  }
});

app.get('/api/auth/me', (req, res) => {
  if (!req.session.user) return res.json({ loggedIn: false });
  return res.json({ loggedIn: true, user: req.session.user });
});

// ============================================================
// 10) Contact
// ============================================================
app.post('/api/contact', async (req, res) => {
  try {
    const { fullName, email, phone, subject, message } = req.body;
    if (!fullName || !email || !phone || !subject || !message) {
      return res.status(400).json({ success: false, message: 'يرجى تعبئة جميع الحقول.' });
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanMessage = message.trim();
    const allowedSubjects = ['inquiry', 'complaint', 'suggestion', 'feedback', 'other'];
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[0-9]{9,15}$/;

    if (cleanName.length < 3 || cleanName.length > 100) return res.status(400).json({ success: false, message: 'الاسم يجب أن يكون بين 3 و100 حرف.' });
    if (!emailRegex.test(cleanEmail) || cleanEmail.length > 150) return res.status(400).json({ success: false, message: 'البريد الإلكتروني غير صالح.' });
    if (!phoneRegex.test(cleanPhone)) return res.status(400).json({ success: false, message: 'رقم الهاتف غير صالح.' });
    if (!allowedSubjects.includes(subject)) return res.status(400).json({ success: false, message: 'موضوع الرسالة غير صالح.' });
    if (cleanMessage.length < 10 || cleanMessage.length > 5000) return res.status(400).json({ success: false, message: 'الرسالة يجب أن تكون بين 10 و5000 حرف.' });

    const [result] = await pool.query(
      'INSERT INTO contact_messages (full_name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)',
      [cleanName, cleanEmail, cleanPhone, subject, cleanMessage]
    );

    broadcast('new-message', {
      id: result.insertId, full_name: cleanName, email: cleanEmail, subject, status: 'new',
    });

    res.status(201).json({
      success: true, message: 'تم إرسال رسالتك بنجاح، شكراً لتواصلك معنا.', messageId: result.insertId,
    });
  } catch (error) {
    console.error('Contact API Error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ أثناء إرسال الرسالة، يرجى المحاولة مرة أخرى.' });
  }
});

app.get('/api/admin/contact-messages', requireAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    const allowedStatuses = ['new', 'read', 'replied'];
    let query = 'SELECT * FROM contact_messages';
    let params = [];
    if (status && allowedStatuses.includes(status)) { query += ' WHERE status = ?'; params.push(status); }
    query += ' ORDER BY created_at DESC';
    const [messages] = await pool.query(query, params);
    res.json(messages);
  } catch (error) {
    console.error('Contact Messages Error:', error);
    res.status(500).json({ message: 'فشل تحميل رسائل التواصل.' });
  }
});

// ============================================================
// 11) Cart
// ============================================================

app.get('/api/cart', async (req, res) => {
  try {
    if (req.session.user) {
      const userId = req.session.user.id;

      const [items] = await pool.query(`
        SELECT
          cart_items.id AS cart_id,
          menu.id AS menu_item_id,
          menu.name,
          menu.price AS base_price,
          menu.image,
          menu.description,
          menu.available,
          cart_items.quantity,
          cart_items.selected_variant,
          cart_items.selected_modifiers,
          cart_items.unit_price,
          (cart_items.unit_price * cart_items.quantity) AS subtotal
        FROM cart_items
        INNER JOIN menu ON cart_items.menu_item_id = menu.id
        WHERE cart_items.user_id = ?
        ORDER BY cart_items.created_at DESC
      `, [userId]);

      const formattedItems = items.map(item => {
        const parseJSON = (value, fallback) => {
          if (!value) return fallback;
          if (typeof value === 'object') return value;
          try {
            return JSON.parse(value);
          } catch {
            return fallback;
          }
        };

        return {
          ...item,
          base_price: Number(item.base_price),
          unit_price: Number(item.unit_price),
          quantity: Number(item.quantity),
          subtotal: Number(item.subtotal),
          selected_variant: parseJSON(item.selected_variant, null),
          selected_modifiers: parseJSON(item.selected_modifiers, [])
        };
      });

      const total = formattedItems.reduce((sum, item) => sum + item.subtotal, 0);
      const count = formattedItems.reduce((sum, item) => sum + item.quantity, 0);

      return res.json({ items: formattedItems, total, count });
    }

    const guestCart = req.session.guestCart || [];

    if (guestCart.length === 0) {
      return res.json({ items: [], total: 0, count: 0 });
    }

    const itemIds = [...new Set(guestCart.map(item => item.itemId))];

    const [menuItems] = await pool.query(`
      SELECT id, name, price AS base_price, image, description, available
      FROM menu
      WHERE id IN (?)
    `, [itemIds]);

    const menuMap = new Map(
      menuItems.map(item => [Number(item.id), item])
    );

    const formattedItems = guestCart.map((cartItem, index) => {
      const menuItem = menuMap.get(Number(cartItem.itemId));

      if (!menuItem) return null;

      const quantity = Number(cartItem.quantity);
      const unitPrice = Number(cartItem.unitPrice);

      return {
        cart_id: index + 1,
        menu_item_id: Number(cartItem.itemId),
        name: menuItem.name,
        base_price: Number(menuItem.base_price),
        image: menuItem.image,
        description: menuItem.description,
        available: Number(menuItem.available),
        quantity,
        selected_variant: cartItem.variant || null,
        selected_modifiers: cartItem.modifiers || [],
        unit_price: unitPrice,
        subtotal: unitPrice * quantity
      };
    }).filter(Boolean);

    const total = formattedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const count = formattedItems.reduce((sum, item) => sum + item.quantity, 0);

    return res.json({ items: formattedItems, total, count });

  } catch (error) {
    console.error('Get cart error:', error);
    return res.status(500).json({ error: 'حدث خطأ أثناء جلب السلة' });
  }
});


app.post('/api/cart/add', async (req, res) => {
  try {
    const { itemId, variant, modifiers = [] } = req.body;
    const menuItemId = Number(itemId);

    if (!Number.isInteger(menuItemId) || menuItemId <= 0) return res.status(400).json({ error: 'رقم المنتج غير صحيح' });
    if (!Array.isArray(modifiers)) return res.status(400).json({ error: 'بيانات الإضافات غير صحيحة' });

    const [menuItems] = await pool.query(
      'SELECT id, name, price, available, variants, modifiers FROM menu WHERE id = ? AND available = 1',
      [menuItemId]
    );
    if (menuItems.length === 0) return res.status(404).json({ error: 'المنتج غير موجود أو غير متوفر' });

    const menuItem = menuItems[0];
    const availableVariants = Array.isArray(menuItem.variants) ? menuItem.variants : JSON.parse(menuItem.variants || '[]');
    const availableModifiers = Array.isArray(menuItem.modifiers) ? menuItem.modifiers : JSON.parse(menuItem.modifiers || '[]');

    let selectedVariant = null;
    if (variant) {
      selectedVariant = availableVariants.find(item => item.name === variant.name);
      if (!selectedVariant) return res.status(400).json({ error: 'الحجم المختار غير متوفر' });
    }

    const selectedModifiers = [];
    for (const modifier of modifiers) {
      const availableModifier = availableModifiers.find(item => item.name === modifier.name);
      if (!availableModifier) return res.status(400).json({ error: `الإضافة ${modifier.name} غير متوفرة` });
      if (selectedModifiers.some(item => item.name === availableModifier.name)) return res.status(400).json({ error: 'لا يمكن تكرار نفس الإضافة' });
      selectedModifiers.push({ name: availableModifier.name, price: Number(availableModifier.price) });
    }

    const basePrice = Number(menuItem.price);
    const variantPrice = selectedVariant ? Number(selectedVariant.priceDelta) : 0;
    const modifiersPrice = selectedModifiers.reduce((sum, item) => sum + Number(item.price), 0);
    const unitPrice = basePrice + variantPrice + modifiersPrice;

    const variantToSave = selectedVariant ? { name: selectedVariant.name, priceDelta: Number(selectedVariant.priceDelta) } : null;
    const configurationKey = crypto.createHash('sha256')
      .update(JSON.stringify({ variant: variantToSave, modifiers: selectedModifiers }))
      .digest('hex');

    if (req.session.user) {
      const userId = req.session.user.id;
      await pool.query(`
        INSERT INTO cart_items (user_id, menu_item_id, quantity, selected_variant, selected_modifiers, unit_price, configuration_key)
        VALUES (?, ?, 1, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE quantity = quantity + 1, updated_at = CURRENT_TIMESTAMP
      `, [userId, menuItemId, JSON.stringify(variantToSave), JSON.stringify(selectedModifiers), unitPrice, configurationKey]);
      return res.json({ success: true, message: 'تمت إضافة المنتج إلى السلة' });
    }

    if (!req.session.guestCart) req.session.guestCart = [];
    const existingItem = req.session.guestCart.find(
      item => item.itemId === menuItemId && item.configurationKey === configurationKey
    );
    if (existingItem) existingItem.quantity += 1;
    else req.session.guestCart.push({ itemId: menuItemId, quantity: 1, variant: variantToSave, modifiers: selectedModifiers, unitPrice, configurationKey });

    return res.json({ success: true, message: 'تمت إضافة المنتج إلى السلة' });
  } catch (error) {
    console.error('Add to cart error:', error);
    return res.status(500).json({ error: 'حدث خطأ أثناء إضافة المنتج للسلة' });
  }
});

app.get('/api/cart/count', async (req, res) => {
  try {
    if (!req.session.user) {
      const guestCart = req.session.guestCart || [];
      const count = guestCart.reduce((t, item) => t + Number(item.quantity || 0), 0);
      return res.json({ count });
    }
    const userId = req.session.user.id;
    const [[result]] = await pool.query('SELECT COALESCE(SUM(quantity), 0) AS count FROM cart_items WHERE user_id = ?', [userId]);
    return res.json({ count: Number(result.count) });
  } catch (error) {
    console.error('Cart count error:', error);
    return res.status(500).json({ error: 'حدث خطأ أثناء جلب عدد المنتجات' });
  }
});

app.patch('/api/cart/update', async (req, res) => {
  try {
    const { cartId, quantity } = req.body;

    if (
      !Number.isInteger(Number(cartId)) ||
      Number(cartId) <= 0 ||
      !Number.isInteger(Number(quantity)) ||
      Number(quantity) < 1
    ) {
      return res.status(400).json({
        error: 'بيانات المنتج أو الكمية غير صحيحة'
      });
    }

    const id = Number(cartId);
    const newQuantity = Number(quantity);

    if (!req.session.user) {
      const guestCart = req.session.guestCart || [];
      const index = id - 1;

      if (!guestCart[index]) {
        return res.status(404).json({
          error: 'المنتج غير موجود في السلة'
        });
      }

      guestCart[index].quantity = newQuantity;
      req.session.guestCart = guestCart;

      return res.json({
        success: true,
        message: 'تم تحديث كمية المنتج بنجاح'
      });
    }

    const userId = req.session.user.id;

    const [existingItem] = await pool.query(
      'SELECT id FROM cart_items WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    if (existingItem.length === 0) {
      return res.status(404).json({
        error: 'المنتج غير موجود في السلة'
      });
    }

    await pool.query(
      'UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?',
      [newQuantity, id, userId]
    );

    return res.json({
      success: true,
      message: 'تم تحديث كمية المنتج بنجاح'
    });

  } catch (error) {
    console.error('Update cart error:', error);
    return res.status(500).json({
      error: 'حدث خطأ أثناء تحديث السلة'
    });
  }
});



app.delete('/api/cart/remove/:cartId', async (req, res) => {
  try {
    const cartId = Number(req.params.cartId);

    if (!Number.isInteger(cartId) || cartId <= 0) {
      return res.status(400).json({
        error: 'رقم المنتج غير صحيح'
      });
    }

    if (!req.session.user) {
      const guestCart = req.session.guestCart || [];
      const index = cartId - 1;

      if (!guestCart[index]) {
        return res.status(404).json({
          error: 'المنتج غير موجود في السلة'
        });
      }

      guestCart.splice(index, 1);
      req.session.guestCart = guestCart;

      return res.json({
        success: true,
        message: 'تم حذف المنتج من السلة'
      });
    }

    const userId = req.session.user.id;

    const [result] = await pool.query(
      'DELETE FROM cart_items WHERE id = ? AND user_id = ?',
      [cartId, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: 'المنتج غير موجود في السلة'
      });
    }

    return res.json({
      success: true,
      message: 'تم حذف المنتج من السلة'
    });

  } catch (error) {
    console.error('Remove cart item error:', error);
    return res.status(500).json({
      error: 'حدث خطأ أثناء حذف المنتج'
    });
  }
});

// ============================================================
// 12) Settings / Categories / Menu / Upload
// ============================================================
app.get('/api/settings', async (req, res) => {
  try { res.json(await getSettings()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/settings', requireAdmin, async (req, res) => {
  try {
    for (const [key, value] of Object.entries(req.body || {})) await setSetting(key, value);
    _settingsCache = null;
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/categories', requireAdmin, async (req, res) => {
  try { res.json(await getCategories()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/categories/public', async (req, res) => {
  try { res.json(await getCategories()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/categories', requireAdmin, async (req, res) => {
  try {
    const { name, image = '', bg_color = '#fdfaf3', bg_image = '', description = '', sort_order = 0 } = req.body;
    if (!name) return res.status(400).json({ error: 'اسم الفئة مطلوب' });
    const [info] = await pool.query(
      'INSERT INTO categories (name, image, bg_color, bg_image, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [name.trim(), image, bg_color, bg_image, description, Number(sort_order) || 0]
    );
    res.json({ id: info.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'الفئة موجودة' });
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/categories/:id', requireAdmin, async (req, res) => {
  try {
    const { name, image, bg_color, bg_image, description, sort_order } = req.body;
    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
    const current = rows[0];
    if (!current) return res.status(404).json({ error: 'غير موجودة' });

    const newName = name ?? current.name;
    if (newName !== current.name) {
      await pool.query('UPDATE menu SET category = ? WHERE category = ?', [newName, current.name]);
    }

    await pool.query(
      'UPDATE categories SET name=?, image=?, bg_color=?, bg_image=?, description=?, sort_order=? WHERE id=?',
      [newName, image ?? current.image, bg_color ?? current.bg_color, bg_image ?? current.bg_image,
       description ?? current.description, sort_order != null ? Number(sort_order) : current.sort_order, req.params.id]
    );
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'الاسم موجود' });
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/categories/:id', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT name FROM categories WHERE id = ?', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'غير موجودة' });
    const [[count]] = await pool.query('SELECT COUNT(*) as c FROM menu WHERE category = ?', [rows[0].name]);
    if (count.c > 0) return res.status(400).json({ error: `الفئة فيها ${count.c} صنف. احذف الأصناف أولاً.` });
    await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/menu', requireAdmin, async (req, res) => {
  try { res.json(await getMenu(false)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/menu/public', async (req, res) => {
  try {
    const menu = await getMenu(true);
    res.json(menu.map(({ available, ...rest }) => rest));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/menu', requireAdmin, async (req, res) => {
  try {
    const { name, price, category, description = '', image = '', variants = [], modifiers = [], allergens = '', is_spicy = false, is_vegetarian = false, available = true, sort_order = 0 } = req.body;
    if (!name || !price || !category) return res.status(400).json({ error: 'الاسم والسعر والفئة مطلوبة' });
    const [info] = await pool.query(
      `INSERT INTO menu (name, price, category, description, image, variants, modifiers, allergens, is_spicy, is_vegetarian, available, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), Number(price), category, description, image, JSON.stringify(variants), JSON.stringify(modifiers),
       allergens, is_spicy ? 1 : 0, is_vegetarian ? 1 : 0, available ? 1 : 0, Number(sort_order) || 0]
    );
    _menuCache = null;
    res.json({ id: info.insertId });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/menu/:id', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM menu WHERE id = ?', [req.params.id]);
    const current = rows[0];
    if (!current) return res.status(404).json({ error: 'غير موجود' });

    const { name, price, category, description, image, variants, modifiers, allergens, is_spicy, is_vegetarian, available, sort_order } = req.body;

    await pool.query(
      `UPDATE menu SET name=?, price=?, category=?, description=?, image=?, variants=?, modifiers=?, allergens=?, is_spicy=?, is_vegetarian=?, available=?, sort_order=? WHERE id=?`,
      [name ?? current.name, price != null ? Number(price) : current.price, category ?? current.category,
       description ?? current.description, image ?? current.image,
       variants != null ? JSON.stringify(variants) : current.variants,
       modifiers != null ? JSON.stringify(modifiers) : current.modifiers,
       allergens ?? current.allergens,
       is_spicy != null ? (is_spicy ? 1 : 0) : current.is_spicy,
       is_vegetarian != null ? (is_vegetarian ? 1 : 0) : current.is_vegetarian,
       available != null ? (available ? 1 : 0) : current.available,
       sort_order != null ? Number(sort_order) : current.sort_order,
       req.params.id]
    );
    _menuCache = null;
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/menu/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM menu WHERE id = ?', [req.params.id]);
    _menuCache = null;
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});


app.post('/api/upload', requireAdmin, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'ما في صورة' });
    }

    const imageUrl = await uploadToCloudinary(req.file.path);

    res.json({ url: imageUrl });

  } catch (error) {
    console.error('Cloudinary Error:', error);
    res.status(500).json({ error: 'فشل رفع الصورة' });
  }
});

app.post('/api/upload/scan', requireAdmin, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'ما في صورة' });
    const base64 = fs.readFileSync(req.file.path).toString('base64');
    const prompt = `حلل صورة المنيو. استخرج كل الأصناف. أعد JSON: {"items":[{"name":"","price":0,"category":"","desc":""}]}`;
    const raw = await ollamaVision(prompt, base64);
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch {
      const match = raw.match(/\{[\s\S]*\}/);
      parsed = match ? JSON.parse(match[0]) : { items: [] };
    }
    res.json(parsed);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'فشل التحليل', items: [] });
  }
});

// ============================================================
// 13) Orders
// ============================================================
app.post('/api/orders', requireLogin, async (req, res) => {
  let connection;
  try {
    const userId = req.session.user.id;
    const { customerName, customerPhone, deliveryArea, deliveryAddress, notes } = req.body;
    if (!customerName?.trim() || !customerPhone?.trim() || !deliveryArea?.trim() || !deliveryAddress?.trim()) {
      return res.status(400).json({ error: 'يرجى تعبئة جميع بيانات التوصيل المطلوبة' });
    }

    const settings = await getSettings();
    const allowedAreas = String(settings.deliveryAreas || '').split(/[,،]/).map(a => a.trim()).filter(Boolean);
    if (!allowedAreas.includes(deliveryArea.trim())) return res.status(400).json({ error: 'منطقة التوصيل غير متاحة' });

    const deliveryFee = Number(settings.deliveryFee) || 0;
    const minOrder = Number(settings.minOrder) || 0;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [cartRows] = await connection.query(`
      SELECT
        cart_items.id AS cart_id, cart_items.menu_item_id, cart_items.quantity,
        cart_items.selected_variant, cart_items.selected_modifiers,
        menu.name, menu.price, menu.available, menu.variants, menu.modifiers
      FROM cart_items
      INNER JOIN menu ON cart_items.menu_item_id = menu.id
      WHERE cart_items.user_id = ?
      ORDER BY cart_items.created_at ASC
      FOR UPDATE
    `, [userId]);

    if (cartRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({ error: 'سلتك فارغة حالياً' });
    }

    const parseJSON = (value, fallback) => {
      if (value == null || value === '') return fallback;
      if (typeof value === 'object') return value;
      try { return JSON.parse(value); } catch { return fallback; }
    };

    const orderItems = [];
    let subtotal = 0;

    for (const item of cartRows) {
      if (Number(item.available) !== 1) throw new Error(`المنتج ${item.name} غير متوفر حالياً`);
      const quantity = Number(item.quantity);
      const basePrice = Number(item.price);
      if (!Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(basePrice) || basePrice < 0) {
        throw new Error('بيانات أحد المنتجات غير صحيحة');
      }

      const availableVariants = parseJSON(item.variants, []);
      const availableModifiers = parseJSON(item.modifiers, []);
      if (!Array.isArray(availableVariants) || !Array.isArray(availableModifiers)) {
        throw new Error(`تعذر التحقق من خيارات المنتج ${item.name}`);
      }

      const storedVariant = parseJSON(item.selected_variant, null);
      const storedModifiers = parseJSON(item.selected_modifiers, []);
      if (!Array.isArray(storedModifiers)) throw new Error('بيانات إضافات أحد المنتجات غير صحيحة');

      let selectedVariant = null;
      let variantPrice = 0;
      if (storedVariant) {
        selectedVariant = availableVariants.find(v => v.name === storedVariant.name);
        if (!selectedVariant) throw new Error(`الحجم المختار لمنتج ${item.name} لم يعد متوفراً`);
        variantPrice = Number(selectedVariant.priceDelta);
        if (!Number.isFinite(variantPrice)) throw new Error('سعر الحجم غير صحيح');
        selectedVariant = { name: selectedVariant.name, priceDelta: variantPrice };
      }

      const selectedModifiers = [];
      const usedModifiers = new Set();
      for (const modifier of storedModifiers) {
        const availableModifier = availableModifiers.find(o => o.name === modifier.name);
        if (!availableModifier) throw new Error(`إحدى إضافات ${item.name} لم تعد متوفرة`);
        if (usedModifiers.has(availableModifier.name)) throw new Error('توجد إضافة مكررة في أحد المنتجات');
        const mp = Number(availableModifier.price);
        if (!Number.isFinite(mp)) throw new Error('سعر إحدى الإضافات غير صحيح');
        usedModifiers.add(availableModifier.name);
        selectedModifiers.push({ name: availableModifier.name, price: mp });
      }

      const modifiersPrice = selectedModifiers.reduce((s, m) => s + m.price, 0);
      const unitPrice = basePrice + variantPrice + modifiersPrice;
      const itemSubtotal = unitPrice * quantity;
      subtotal += itemSubtotal;

      orderItems.push({
        menu_item_id: Number(item.menu_item_id),
        name: item.name,
        quantity,
        qty: quantity,
        price: unitPrice,
        unit_price: unitPrice,
        selected_variant: selectedVariant,
        selected_modifiers: selectedModifiers,
        subtotal: itemSubtotal,
      });
    }

    if (subtotal < minOrder) throw new Error(`الحد الأدنى للطلب هو ${minOrder} ${settings.currency || 'شيكل'}`);

    const total = subtotal + deliveryFee;
    const customerAddress = `${deliveryArea.trim()} - ${deliveryAddress.trim()}`;

    const [result] = await connection.query(
      'INSERT INTO orders (items, total, status, customer_name, customer_phone, customer_address, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [JSON.stringify(orderItems), total, 'جديد', customerName.trim(), customerPhone.trim(), customerAddress, String(notes || '').trim()]
    );

    await connection.query('DELETE FROM cart_items WHERE user_id = ?', [userId]);
    await connection.commit();

    return res.status(201).json({ success: true, message: 'تم تأكيد طلبك بنجاح', orderId: result.insertId, subtotal, deliveryFee, total });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('Create order error:', error);
    return res.status(400).json({ error: error.message || 'حدث خطأ أثناء تأكيد الطلب' });
  } finally {
    if (connection) connection.release();
  }
});

app.get('/api/orders', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
    const normalized = rows.map(r => {
      let items = typeof r.items === 'string' ? JSON.parse(r.items) : r.items;
      if (Array.isArray(items)) {
        items = items.map(item => {
          const qty = Number(item.qty ?? item.quantity ?? 0) || 0;
          const price = Number(item.price ?? item.unit_price ?? 0) || 0;
          return { ...item, qty, quantity: qty, price, unit_price: price,
            subtotal: item.subtotal != null ? Number(item.subtotal) : (qty * price) };
        });
      }
      return { ...r, items, total: parseFloat(r.total) };
    });
    res.json(normalized);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/orders/:id', requireAdmin, async (req, res) => {
  try {
    const allowed = ['status', 'notes'];
    const updates = [];
    const values = [];
    for (const key of allowed) {
      if (req.body[key] != null) { updates.push(`${key} = ?`); values.push(req.body[key]); }
    }
    if (!updates.length) return res.json({ ok: true });
    values.push(req.params.id);
    await pool.query(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`, values);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/orders/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM orders WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============================================================
// 14) Knowledge
// ============================================================
app.get('/api/knowledge', requireAdmin, async (req, res) => {
  try { res.json(await getKnowledge()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/knowledge', requireAdmin, async (req, res) => {
  try {
    const { question = '', answer, category = 'عام', sort_order = 0 } = req.body;
    if (!answer) return res.status(400).json({ error: 'الجواب مطلوب' });
    const [info] = await pool.query(
      'INSERT INTO knowledge (question, answer, category, sort_order) VALUES (?, ?, ?, ?)',
      [question, answer, category, Number(sort_order) || 0]
    );
    _knowledgeCache = null;
    res.json({ id: info.insertId });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/knowledge/:id', requireAdmin, async (req, res) => {
  try {
    const { question, answer, category, sort_order } = req.body;
    const [rows] = await pool.query('SELECT * FROM knowledge WHERE id = ?', [req.params.id]);
    const current = rows[0];
    if (!current) return res.status(404).json({ error: 'غير موجود' });
    await pool.query(
      'UPDATE knowledge SET question=?, answer=?, category=?, sort_order=? WHERE id=?',
      [question ?? current.question, answer ?? current.answer, category ?? current.category,
       sort_order != null ? Number(sort_order) : current.sort_order, req.params.id]
    );
    _knowledgeCache = null;
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/knowledge/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM knowledge WHERE id = ?', [req.params.id]);
    _knowledgeCache = null;
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ============================================================
// 15) Register separated modules + Boot
// ============================================================
async function boot() {
  console.log('\n🍽️  Restaurant Voice AI — Split Modules\n');
  console.log('⏳ جاري الاتصال بـ MySQL...');

  try {
    await connectDatabase();
    console.log('   ✅ كل شي جاهز\n');
  } catch (e) {
    console.error('\n❌ فشل الاتصال بـ MySQL!');
    console.error('   الخطأ:', e.message, '\n');
    process.exit(1);
  }

  // ✅ تحميل الكاش الدائم من DB (يبقى بعد restart)
  semanticCache.setPool(pool);
  await semanticCache.loadFromDB();

  const sharedDeps = {
    pool,
    broadcast, requireAdmin, requireLogin, upload,
    getMenuCached, getSettingsCached, getKnowledgeCached, getLearnedCached, getLearned,
    getMenu, getSettings, getKnowledge, setSetting,
    OLLAMA_URL, CHAT_MODEL, EMBED_MODEL,
    fs, path, UPLOADS_DIR,
  };

  registerVoiceRoutes(app, sharedDeps);
  registerSupportRoutes(app, sharedDeps);

  console.log('   🔥 تجهيز RAGs قبل listen (أول رد سريع)...');
  await buildRAGs();

  const server = app.listen(PORT, () => {
    console.log(`✅ السيرفر شغال: http://localhost:${PORT}`);
    console.log(`🔐 لوحة التحكم: http://localhost:${PORT}/admin`);
    console.log(`🎙️ المساعد الصوتي: /api/chat (isolated)`);
    console.log(`💬 الشات بوت: /api/support/chat + /stream (isolated)\n`);
    warmup();
  });

  function shutdown(signal) {
    console.log(`\n⏹️  استلمت ${signal}، جاري الإغلاق...`);
    server.close(() => {
      pool.end().then(() => process.exit(0)).catch(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 3000);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n❌ البورت ${PORT} محجوز.`);
      process.exit(1);
    }
    console.error('❌ خطأ:', err);
  });
}

// ============================================================
// 16) Warmup helpers
// ============================================================
async function warmup() {
  console.log('   🔥 تسخين الموديلات...');
  try {
    await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: CHAT_MODEL, stream: false, format: 'json', keep_alive: '1h',
        messages: [
          { role: 'system', content: 'أجب بـ JSON فقط: {"reply":"ok"}' },
          { role: 'user', content: 'اختبار' },
        ],
        options: { num_predict: 20, num_ctx: 1536, num_batch: 512, num_gpu: 99 },
      }),
    });
    console.log('   ✅ الموديل الأساسي جاهز');
  } catch (e) { console.warn('   ⚠️ warmup chat فشل:', e.message); }

  try {
    await embed('تسخين');
    console.log('   ✅ embed جاهز');
  } catch (e) { console.warn('   ⚠️ warmup embed فشل:', e.message); }
}

async function buildRAGs() {
  try {
    console.log('   🧠 بناء RAGs...');
    const [menu, settings, knowledge, learned] = await Promise.all([
      getMenuCached(), getSettingsCached(), getKnowledgeCached(), getLearnedCached(),
    ]);
    await Promise.all([
      voiceRAG.build({ menu }),
      supportRAG.build({ knowledge, learned, menu, settings }),
    ]);
    console.log('   ✅ RAGs جاهزة\n');
  } catch (e) { console.warn('   ⚠️ buildRAGs فشل:', e.message); }
}

// ============================================================
// 17) Boot
// ============================================================
boot();