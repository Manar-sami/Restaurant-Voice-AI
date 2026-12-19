// ============================================================
// RAG Engine - Shared between Voice and Support
// ============================================================
'use strict';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text:latest';

// ============================================================
// 1) cosine similarity
// ============================================================
function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB) + 1e-9);
}

// ============================================================
// 2) Arabic normalization + tokenization
// ============================================================
const AR_DIGITS = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };

function normalizeArabic(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/[٠-٩]/g, d => AR_DIGITS[d])
    .replace(/[إأآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئ]/g, '')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'من','في','على','عن','الى','إلى','مع','هو','هي','هم','انا','أنا','انت','أنت',
  'هل','شو','ايش','إيش','ويش','كيف','متى','وين','اين','أين','ليش','لماذا','كم',
  'يا','و','او','أو','ثم','لكن','بل','قد','كان','كانت',
  'هذا','هذه','هؤلاء','ذلك','تلك','التي','الذي','الذين',
  'فيه','فيها','منه','منها','عليه','عليها','له','لها',
  'شي','شيء','حاجه','حاجة',
  'بدي','بدنا','اريد','أريد','حب','حابب','حاب','نفسي','محتاج','عايز','عاوز',
  'عندكم','عندك','عنكم','عنا','عندنا',
  'ممكن','بقدر','أقدر','اقدر','بتقدر','تقدر',
]);

function tokenize(text) {
  return normalizeArabic(text).split(' ').filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

// ============================================================
// 3) Embed with LRU cache
// ============================================================
const embedCache = new Map();
const EMBED_CACHE_MAX = 2000;
const embedStats = { hits: 0, misses: 0, errors: 0, totalMs: 0 };

async function embed(text) {
  if (!text || !String(text).trim()) return null;
  const key = normalizeArabic(text).slice(0, 300);
  if (embedCache.has(key)) { embedStats.hits++; return embedCache.get(key); }

  embedStats.misses++;
  const start = Date.now();
  try {
    const response = await fetch(`${OLLAMA_URL}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: EMBED_MODEL, prompt: text, keep_alive: '24h' }),
    });
    if (!response.ok) throw new Error(`Embed HTTP ${response.status}`);
    const data = await response.json();
    const embedding = data.embedding;
    if (embedCache.size >= EMBED_CACHE_MAX) {
      embedCache.delete(embedCache.keys().next().value);
    }
    embedCache.set(key, embedding);
    embedStats.totalMs += Date.now() - start;
    return embedding;
  } catch (e) {
    embedStats.errors++;
    console.warn('   ⚠️ embed failed:', e.message);
    return null;
  }
}

function getEmbedStats() {
  const avg = embedStats.misses > 0 ? Math.round(embedStats.totalMs / embedStats.misses) : 0;
  return {
    ...embedStats, avgMs: avg, cacheSize: embedCache.size,
    hitRate: (embedStats.hits + embedStats.misses) > 0
      ? Math.round(100 * embedStats.hits / (embedStats.hits + embedStats.misses)) : 0,
  };
}

// ============================================================
// 4) bestMatch helper
// ============================================================
function bestMatch(queryEmb, items, threshold, getEmb) {
  if (!queryEmb || !items || !items.length) return null;
  let best = null, bestScore = 0;
  for (const item of items) {
    const emb = getEmb(item);
    if (!emb) continue;
    const score = cosineSimilarity(queryEmb, emb);
    if (score > bestScore) { bestScore = score; best = item; }
  }
  return bestScore >= threshold ? { ...best, _score: bestScore } : null;
}

// ============================================================
// 4.b) SemanticCache — AI + سرعة + يبقى بعد restart (DB)
// ============================================================
class SemanticCache {
  constructor(options = {}) {
    this.entries = [];
    this.maxSize = options.maxSize || 300;
    this.threshold = options.threshold || 0.95;
    this.pool = null;
    this.stats = { hits: 0, misses: 0, sets: 0, dbHits: 0 };
  }

  setPool(pool) {
    this.pool = pool;
  }

  // تحميل الكاش من قاعدة البيانات عند بدء السيرفر
  async loadFromDB() {
    if (!this.pool) return;
    try {
      const [rows] = await this.pool.query(
        'SELECT id, question, question_normalized, embedding, items, action, hits FROM voice_order_cache ORDER BY hits DESC, updated_at DESC LIMIT ?',
        [this.maxSize]
      );
      this.entries = [];
      for (const r of rows) {
        try {
          const embedding = typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding;
          const items = typeof r.items === 'string' ? JSON.parse(r.items) : r.items;
          if (!embedding || !Array.isArray(items) || !items.length) continue;
          this.entries.push({
            dbId: r.id,
            text: r.question,
            norm: r.question_normalized,
            embedding,
            items,
            action: r.action || 'add',
          });
        } catch { /* skip malformed */ }
      }
      console.log(`   ✅ SemanticCache loaded: ${this.entries.length} entries from DB`);
    } catch (e) {
      console.warn('   ⚠️ SemanticCache load failed:', e.message);
    }
  }

  _incrementHit(dbId) {
    if (!this.pool || !dbId) return;
    this.pool.query('UPDATE voice_order_cache SET hits = hits + 1 WHERE id = ?', [dbId])
      .catch(() => { /* silent */ });
  }

  async get(text) {
    if (!text || !this.entries.length) { this.stats.misses++; return null; }
    // تجاهل الرسائل اللي فيها أرقام (كميات) — نخليها للموديل
    if (/[\d٠-٩]/.test(text)) { this.stats.misses++; return null; }

    const norm = normalizeArabic(text);

    // مطابقة تامة أولاً (سرعة)
    for (const entry of this.entries) {
      if (entry.norm === norm) {
        this.stats.hits++;
        this._incrementHit(entry.dbId);
        return { ...entry, score: 1.0 };
      }
    }

    // مطابقة دلالية
    const emb = await embed(text);
    if (!emb) { this.stats.misses++; return null; }

    let best = null, bestScore = 0;
    for (const entry of this.entries) {
      // شرط أمان: كل أسماء الأصناف المخزنة لازم تظهر بالنص الحالي
      const allNamesPresent = entry.items.every(item =>
        norm.includes(normalizeArabic(item.name))
      );
      if (!allNamesPresent) continue;

      const score = cosineSimilarity(emb, entry.embedding);
      if (score > bestScore) { bestScore = score; best = entry; }
    }

    if (best && bestScore >= this.threshold) {
      this.stats.hits++;
      this._incrementHit(best.dbId);
      return { ...best, score: bestScore };
    }

    this.stats.misses++;
    return null;
  }

  async set(text, items, action) {
    if (!text || !items || !items.length) return;
    if (action !== 'add') return;                     // فقط إضافات بسيطة
    if (/[\d٠-٩]/.test(text)) return;                 // تجاهل الكميات
    if (items.some(i => i.qty !== 1)) return;         // فقط qty=1
    if (items.some(i => i.notes && String(i.notes).trim())) return; // تجاهل الملاحظات

    const emb = await embed(text);
    if (!emb) return;

    const norm = normalizeArabic(text);

    // تحديث موجود بنفس النص
    for (const entry of this.entries) {
      if (entry.norm === norm) {
        entry.items = items;
        if (this.pool && entry.dbId) {
          this.pool.query(
            'UPDATE voice_order_cache SET items = ?, action = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [JSON.stringify(items), action, entry.dbId]
          ).catch(() => { /* silent */ });
        }
        return;
      }
    }

    // حذف الأقدم إذا امتلأ (من RAM و DB)
    if (this.entries.length >= this.maxSize) {
      const evicted = this.entries.shift();
      if (this.pool && evicted && evicted.dbId) {
        this.pool.query('DELETE FROM voice_order_cache WHERE id = ?', [evicted.dbId])
          .catch(() => { /* silent */ });
      }
    }

    const newEntry = { text, norm, embedding: emb, items, action };
    this.entries.push(newEntry);
    this.stats.sets++;

    // حفظ في DB (fire-and-forget — لا يعطل الرد)
    if (this.pool) {
      this.pool.query(
        'INSERT INTO voice_order_cache (question, question_normalized, embedding, items, action, hits) VALUES (?, ?, ?, ?, ?, 1)',
        [text, norm, JSON.stringify(emb), JSON.stringify(items), action]
      ).then(([result]) => {
        newEntry.dbId = result.insertId;
      }).catch(() => { /* silent — يبقى في RAM فقط */ });
    }
  }

  clear() {
    this.entries = [];
    if (this.pool) {
      this.pool.query('DELETE FROM voice_order_cache').catch(() => { /* silent */ });
    }
  }

  getStats() {
    return {
      ...this.stats,
      size: this.entries.length,
      threshold: this.threshold,
      poolReady: !!this.pool,
    };
  }
}

// ============================================================
// 5) SupportRAG
// ============================================================
class SupportRAG {
  constructor() {
    this.knowledge = [];
    this.learned = [];
    this.menu = [];
    this.settings = {};
    this.patterns = [];
    this.ready = false;
    this.lastBuildAt = 0;
    this.stats = { patternHits: 0, learnedHits: 0, knowledgeHits: 0, modelCalls: 0 };
  }

  async build({ knowledge, learned, menu, settings }) {
    this.settings = settings || {};
    this.menu = menu || [];
    this.knowledge = (knowledge || []).slice();
    this.learned = (learned || []).slice();

    console.log(`   🧠 SupportRAG: building embeddings...`);
    await Promise.all([
      ...this.knowledge.map(async k => { k._emb = await embed(`${k.question || ''} ${k.answer}`); }),
      ...this.learned.map(async l => { l._emb = await embed(`${l.question || ''} ${l.answer}`); }),
      ...this.menu.map(async m => {
        if (!m._emb) {
          const variantsText = (m.variants || []).map(v => v.name).join(' ');
          m._emb = await embed(`${m.name} ${m.category} ${m.description || ''} ${variantsText}`);
        }
      }),
    ]);
    this.patterns = this._buildPatterns();
    this.ready = true;
    this.lastBuildAt = Date.now();
    console.log(`   ✅ SupportRAG ready: ${this.knowledge.length} knowledge, ${this.learned.length} learned, ${this.menu.length} menu, ${this.patterns.length} patterns`);
  }

  _buildPatterns() {
    const s = this.settings;
    const c = s.currency || 'شيكل';
    const out = [];
    const add = (test, reply) => { if (reply) out.push({ test, reply }); };

    if (s.hours) add(/(?:ساعات|مواعيد|وقت\s*(?:عمل|العمل))|(?:متى|وقت).*(?:تفتح|تسكر|بتفتح|بتسكر)/i, () => `نفتح ${s.hours}`);
    if (s.deliveryFee) add(/(?:رسوم|تكلفة|سعر|قيمة).*(?:توصيل|التوصيل)|(?:توصيل|التوصيل).*(?:كم|رسوم|سعر)/i, () => `رسوم التوصيل ${s.deliveryFee} ${c}`);
    if (s.deliveryAreas) add(/(?:مناطق|منطقة|اماكن|أماكن).*(?:توصيل|التوصيل)/i, () => `نوصّل لـ${s.deliveryAreas}`);
    if (s.deliveryTime) add(/(?:مدة|وقت)\s*(?:توصيل|التوصيل)|كم.*(?:ياخد|يستغرق)/i, () => `التوصيل عادة ${s.deliveryTime}`);
    if (s.minOrder) add(/(?:حد|ادنى|أدنى|اقل|أقل).*(?:طلب|الطلب)/i, () => `الحد الأدنى للطلب ${s.minOrder} ${c}`);
    if (s.paymentMethods) add(/(?:طرق|طريقة|كيف).*(?:دفع|الدفع)/i, () => `بنقبل ${s.paymentMethods}`);
    if (s.phone) add(/(?:رقم|هاتف|تلفون|جوال|موبايل).*(?:مطعم|تواصل|كلم|اتصل)/i, () => `رقمنا: ${s.phone}`);
    if (s.address) add(/(?:عنوان|مكان|موقع).*(?:مطعم|مطعمكم)/i, () => `عنواننا: ${s.address}`);
    if (s.restaurantName) add(/(?:شو|ما).*(?:اسم).*(?:مطعم|مطعمكم)/i, () => `اسمنا ${s.restaurantName} 🌟`);
    add(/(?:حلال|halal)/i, () => 'كل مكوناتنا حلال 100% ✓');
    add(/(?:نباتي|vegan|vegetarian)/i, () => 'عندنا برغر نباتي، بيتزا مارغريتا، بيتزا خضار، فلافل، حمص، تبولة، وفتوش 🌱');
    add(/^(?:مرحبا|مرحبتين|اهلا|أهلا|هاي|hi|hello|السلام\s*عليكم|سلام)$/i, () => 'أهلاً وسهلاً! كيف بقدر أساعدك؟');
    add(/(?:شكرا|شكراً|مشكور|thanks)/i, () => 'العفو! أي شي تاني بقدر أساعدك فيه؟');

    return out;
  }

  async query(text) {
    if (!this.ready || !text || !String(text).trim()) return null;

    for (const p of this.patterns) {
      if (p.test.test(text)) {
        const reply = p.reply();
        if (reply) { this.stats.patternHits++; return { reply, source: 'pattern', score: 1.0 }; }
      }
    }

    const queryEmb = await embed(text);
    if (!queryEmb) return null;

    const learnedMatch = bestMatch(queryEmb, this.learned, 0.85, item => item._emb);
    if (learnedMatch) {
      this.stats.learnedHits++;
      return { reply: learnedMatch.answer, source: 'learned', score: learnedMatch._score, id: learnedMatch.id };
    }

    const knowledgeMatch = bestMatch(queryEmb, this.knowledge, 0.82, item => item._emb);
    if (knowledgeMatch) {
      this.stats.knowledgeHits++;
      return { reply: knowledgeMatch.answer, source: 'knowledge', score: knowledgeMatch._score, id: knowledgeMatch.id };
    }

    return null;
  }

  async findRelevantContext(text, topK = 5) {
    if (!this.ready) return { items: [], faqs: [] };
    const queryEmb = await embed(text);
    if (!queryEmb) return { items: [], faqs: [] };

    const msgNorm = normalizeArabic(text);
    const items = this.menu.map(m => {
      const score = cosineSimilarity(queryEmb, m._emb || []);
      const nameNorm = normalizeArabic(m.name);
      const boost = msgNorm.includes(nameNorm) ? 0.3 : 0;
      return { ...m, _score: score + boost };
    }).filter(m => m._score > 0.3)
      .sort((a, b) => b._score - a._score)
      .slice(0, topK);

    const faqs = this.knowledge.map(k => ({ ...k, _score: cosineSimilarity(queryEmb, k._emb || []) }))
      .sort((a, b) => b._score - a._score).slice(0, 3).filter(k => k._score > 0.4);

    return { items, faqs };
  }

  addLearned(entry) {
    if (!entry || !entry.embedding) return;
    const item = { ...entry, _emb: entry.embedding };
    const idx = this.learned.findIndex(l => l.id === item.id);
    if (idx >= 0) this.learned[idx] = item;
    else this.learned.push(item);
  }

  markModelCall() { this.stats.modelCalls++; }

  getStats() {
    return {
      ready: this.ready, lastBuildAt: this.lastBuildAt,
      knowledgeCount: this.knowledge.length,
      learnedCount: this.learned.length,
      menuCount: this.menu.length,
      patternsCount: this.patterns.length,
      ...this.stats,
    };
  }
}

// ============================================================
// 6) VoiceRAG (utility — لا يستخدم embeddings للطلبات)
// ============================================================
class VoiceRAG {
  constructor() {
    this.menu = [];
    this.nameIndex = new Map();
    this.tokenIndex = new Map();
    this.ready = false;
    this.lastBuildAt = 0;
    this.stats = { quickHits: 0, quickIntentHits: 0, modelCalls: 0 };
  }

  async build({ menu }) {
    this.menu = (menu || []).slice();
    this.nameIndex.clear();
    this.tokenIndex.clear();

    console.log(`   🎙️ VoiceRAG: building indexes for ${this.menu.length} items...`);
    await Promise.all(this.menu.map(async m => {
      if (!m._emb) {
        const text = `${m.name} ${m.category} ${m.description || ''} ${(m.variants || []).map(v => v.name).join(' ')}`;
        m._emb = await embed(text);
      }

      this.nameIndex.set(normalizeArabic(m.name), m);

      const tokens = tokenize(m.name);
      for (const t of tokens) {
        if (!this.tokenIndex.has(t)) this.tokenIndex.set(t, []);
        this.tokenIndex.get(t).push(m);
      }
    }));

    this.ready = true;
    this.lastBuildAt = Date.now();
    console.log(`   ✅ VoiceRAG ready: ${this.menu.length} items, ${this.tokenIndex.size} tokens`);
  }

  findByName(text) {
    if (!text) return null;
    const normalized = normalizeArabic(text);

    if (this.nameIndex.has(normalized)) return this.nameIndex.get(normalized);

    const sortedNames = Array.from(this.nameIndex.keys()).sort((a, b) => b.length - a.length);
    for (const name of sortedNames) {
      if (normalized.includes(name) || name.includes(normalized)) {
        return this.nameIndex.get(name);
      }
    }

    const tokens = tokenize(text);
    const candidates = new Map();
    for (const t of tokens) {
      const items = this.tokenIndex.get(t) || [];
      for (const it of items) {
        candidates.set(it.id, (candidates.get(it.id) || 0) + 1);
      }
    }

    let bestItem = null, bestHits = 0;
    for (const [id, hits] of candidates.entries()) {
      if (hits > bestHits) { bestHits = hits; bestItem = this.menu.find(m => m.id === id); }
    }
    return bestItem;
  }

  async findRelevant(text, topK = 8) {
    if (!this.ready) return [];
    const queryEmb = await embed(text);
    if (!queryEmb) return [];

    const msgNorm = normalizeArabic(text);
    const list = this.menu.map(m => {
      const base = cosineSimilarity(queryEmb, m._emb || []);
      const nameNorm = normalizeArabic(m.name);
      const boost = msgNorm.includes(nameNorm) ? 0.3 : 0;
      return { ...m, _score: base + boost };
    });

    return list.sort((a, b) => b._score - a._score).slice(0, topK);
  }

  parseQuickOrder(text) {
    if (!text || !this.ready) return null;

    const addPattern = /(?:بدي|بدنا|أريد|اريد|عايز|عاوز|محتاج|حب|حابب|حاب|نفسي|أضف|اضف|ضيف|زيد|زود|حطلي|حط|اعطيني|أعطني)\s+(.+)/i;
    const match = text.match(addPattern);
    if (!match) return null;

    let body = match[1].trim();

    let qty = 1;
    const qtyPatterns = [
      { re: /^(\d+)\s+/, parse: m => parseInt(m[1]) },
      { re: /^([٠-٩]+)\s+/, parse: m => parseInt(m[1].replace(/[٠-٩]/g, d => AR_DIGITS[d])) },
      { re: /^(واحد|وحده|واحدة|اثنان|اثنين|اثنتين|ثلاث|ثلاثة|أربع|أربعة|خمس|خمسة|ست|ستة|سبع|سبعة|ثماني|ثمانية|تسع|تسعة|عشر|عشرة)\s+/i,
        parse: m => ({ 'واحد':1,'وحده':1,'واحدة':1,'اثنان':2,'اثنين':2,'اثنتين':2,'ثلاث':3,'ثلاثة':3,'أربع':4,'أربعة':4,'خمس':5,'خمسة':5,'ست':6,'ستة':6,'سبع':7,'سبعة':7,'ثماني':8,'ثمانية':8,'تسع':9,'تسعة':9,'عشر':10,'عشرة':10 })[m[1]] || 1 },
    ];

    for (const p of qtyPatterns) {
      const m = body.match(p.re);
      if (m) {
        const q = p.parse(m);
        if (q && q > 0 && q < 100) {
          qty = q;
          body = body.slice(m[0].length).trim();
          break;
        }
      }
    }

    body = body
      .replace(/^(?:من|عن)\s+/i, '')
      .replace(/\s+(?:لو\s*سمحت|لوسمحت|من\s*فضلك|بليز|please|الله\s*يخليك)$/i, '')
      .trim();

    const item = this.findByName(body);
    if (!item) return null;
    if (item.variants && item.variants.length > 0) return null;

    let notes = '';
    const nameNorm = normalizeArabic(item.name);
    const bodyNorm = normalizeArabic(body);
    if (bodyNorm.length > nameNorm.length) {
      const idx = bodyNorm.indexOf(nameNorm);
      if (idx >= 0) notes = body.slice(idx + item.name.length).trim();
    }

    this.stats.quickHits++;
    return { item, qty, variant: null, notes, raw: body };
  }

  parseQuickIntent(text) {
    if (!text) return null;
    const norm = normalizeArabic(text);

    const finalizePatterns = [
      /^(?:تم|خلص|خلصنا|سلم|سلمه|سلملي|تاكيد|اكد|اكد\s*الطلب|تاكيد\s*الطلب|انهي\s*الطلب|انهي|confirm|finalize|checkout)$/i,
      /(?:^|\s)(?:تم\s*سلم|تم\s*الطلب|تم\s*الاوردر|خلص\s*الطلب|خلصنا\s*الطلب|سلم\s*الاوردر|سلم\s*الطلب|سلم\s*طلبي|اكد\s*الاوردر|اكد\s*الطلب|تاكيد\s*الاوردر|تاكيد\s*الطلب|أنهي\s*الطلب|انهي\s*الطلب)(?:\s|$)/i,
      /(?:^|\s)(?:بدي\s*(?:اسلم|أأكد|اكد|احفظ|أحفظ)|اريد\s*(?:اسلم|أأكد|اكد))\s*(?:الاوردر|الطلب|السله)?(?:\s|$)/i,
      /(?:^|\s)(?:سلمه|سلمها|سلملي\s*الاوردر|خلصني|خلصني\s*الاوردر)(?:\s|$)/i,
    ];
    for (const re of finalizePatterns) {
      if (re.test(text) || re.test(norm)) return { intent: 'finalize' };
    }

    const cancelPatterns = [
      /^(?:الغاء|الغي|الغيه|الغها|كنسل|cancel|مسح\s*الطلب|امسح\s*الطلب|فرغ\s*السله|فرغ\s*الطلب|مسح\s*كل\s*شي|مسح\s*الكل)$/i,
      /(?:^|\s)(?:بدي\s*)?(?:الغي|الغيه|الغاء|احذف|امسح|افرغ|فرغ)\s*(?:الطلب|السله|الاوردر|كل\s*شي|الكل)(?:\s|$)/i,
    ];
    for (const re of cancelPatterns) {
      if (re.test(text) || re.test(norm)) return { intent: 'cancel' };
    }

    const showPatterns = [
      /^(?:طلبي|الطلب|السله|الفاتوره|الشيك|شو\s*طلبي|ايش\s*طلبي|شو\s*الطلب|وريني\s*الطلب|وريني\s*السله|اقرا\s*الطلب|اقرا\s*طلبي|اقرالي\s*طلبي|شو\s*عندي|شو\s*في\s*السله)$/i,
      /(?:^|\s)(?:شو|ايش|ايشه|وين|اعرض|وريني|اقرا|اقرالي|قري)\s*(?:طلبي|الطلب|السله|الاوردر|الشيك|الفاتوره)(?:\s|$)/i,
    ];
    for (const re of showPatterns) {
      if (re.test(text) || re.test(norm)) return { intent: 'show_order' };
    }

    return null;
  }

  markQuickIntentHit() {
    this.stats.quickIntentHits = (this.stats.quickIntentHits || 0) + 1;
  }

  markModelCall() { this.stats.modelCalls++; }

  getStats() {
    return {
      ready: this.ready, lastBuildAt: this.lastBuildAt,
      menuCount: this.menu.length,
      ...this.stats,
    };
  }
}

// ============================================================
// 7) Singletons
// ============================================================
const supportRAG = new SupportRAG();
const voiceRAG = new VoiceRAG();
const semanticCache = new SemanticCache();

module.exports = {
  SupportRAG, VoiceRAG, supportRAG, voiceRAG, semanticCache,
  embed, cosineSimilarity, normalizeArabic, tokenize,
  getEmbedStats, bestMatch,
};