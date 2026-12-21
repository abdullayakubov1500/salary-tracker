const crypto = require('node:crypto');
const { createClient } = require('@libsql/client');

const defaultExpenseCategories = [
  { id: 'subscriptions', name: 'Подписки', icon: '📺', system: true },
  { id: 'utilities', name: 'Коммуналка', icon: '💡', system: true },
  { id: 'products', name: 'Продукты', icon: '🛒', system: true },
  { id: 'rent', name: 'Аренда', icon: '🏠', system: true },
  { id: 'transport', name: 'Транспорт', icon: '🚗', system: true },
  { id: 'health', name: 'Здоровье', icon: '💊', system: true },
  { id: 'entertainment', name: 'Развлечения', icon: '🎮', system: true },
  { id: 'clothing', name: 'Одежда', icon: '👕', system: true },
  { id: 'education', name: 'Образование', icon: '📚', system: true },
  { id: 'other_expense', name: 'Прочее', icon: '📦', system: true }
];

const defaultIncomeCategories = [
  { id: 'salary', name: 'Зарплата', icon: '💼', system: true },
  { id: 'freelance', name: 'Подработка', icon: '🔧', system: true },
  { id: 'bonus', name: 'Премия', icon: '🎁', system: true },
  { id: 'investments', name: 'Инвестиции', icon: '📈', system: true },
  { id: 'gifts', name: 'Подарки', icon: '🎉', system: true },
  { id: 'other_income', name: 'Прочее', icon: '💰', system: true }
];

const defaultSettings = {
  currency: '₽',
  theme: 'light'
};

function slugifyCategory(name) {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
  };

  const transliterated = String(name)
    .trim()
    .toLowerCase()
    .split('')
    .map((ch) => (ch in map ? map[ch] : ch))
    .join('')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return transliterated || `cat_${Date.now().toString(36)}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

class FinanceDatabase {
  constructor() {
    const url = process.env.TURSO_DATABASE_URL || 'file:finance.db';
    const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

    this.isRemote = Boolean(process.env.TURSO_DATABASE_URL);
    this.client = createClient({ url, authToken });
  }

  async init() {
    await this.initSchema();
  }

  async _getTableColumns(tableName) {
    const res = await this.client.execute(`PRAGMA table_info(${tableName})`);
    return res.rows.map((r) => String(r.name));
  }

  async initSchema() {
    await this.client.batch(
      [
        `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
          category_id TEXT NOT NULL,
          amount REAL NOT NULL CHECK(amount > 0),
          description TEXT NOT NULL DEFAULT '',
          date TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS categories (
          id TEXT NOT NULL,
          user_id TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
          name TEXT NOT NULL,
          icon TEXT NOT NULL DEFAULT '📦',
          system INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, id, type)
        )`,
        `CREATE TABLE IF NOT EXISTS settings (
          user_id TEXT NOT NULL DEFAULT '',
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          PRIMARY KEY (user_id, key)
        )`
      ],
      'write'
    );

    // Миграция существующих таблиц, если они были созданы без user_id
    const txCols = await this._getTableColumns('transactions');
    if (!txCols.includes('user_id')) {
      await this.client.execute(`ALTER TABLE transactions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''`);
    }
    await this.client.execute(
      'CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date DESC, created_at DESC)'
    );

    const catCols = await this._getTableColumns('categories');
    if (!catCols.includes('user_id')) {
      await this.client.batch(
        [
          `CREATE TABLE categories_new (
            id TEXT NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
            name TEXT NOT NULL,
            icon TEXT NOT NULL DEFAULT '📦',
            system INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, id, type)
          )`,
          `INSERT INTO categories_new (id, user_id, type, name, icon, system)
           SELECT id, '', type, name, icon, system FROM categories`,
          `DROP TABLE categories`,
          `ALTER TABLE categories_new RENAME TO categories`
        ],
        'write'
      );
    }

    const setCols = await this._getTableColumns('settings');
    if (!setCols.includes('user_id')) {
      await this.client.batch(
        [
          `CREATE TABLE settings_new (
            user_id TEXT NOT NULL DEFAULT '',
            key TEXT NOT NULL,
            value TEXT NOT NULL,
            PRIMARY KEY (user_id, key)
          )`,
          `INSERT INTO settings_new (user_id, key, value)
           SELECT '', key, value FROM settings`,
          `DROP TABLE settings`,
          `ALTER TABLE settings_new RENAME TO settings`
        ],
        'write'
      );
    }
  }

  async seedUserDefaults(userId) {
    const countRes = await this.client.execute({
      sql: 'SELECT COUNT(*) AS cnt FROM categories WHERE user_id = ?',
      args: [userId]
    });
    const catCount = Number(countRes.rows[0]?.cnt || 0);
    const statements = [];

    if (catCount === 0) {
      for (const c of defaultExpenseCategories) {
        statements.push({
          sql: 'INSERT INTO categories (id, user_id, type, name, icon, system) VALUES (?, ?, ?, ?, ?, ?)',
          args: [c.id, userId, 'expense', c.name, c.icon, c.system ? 1 : 0]
        });
      }
      for (const c of defaultIncomeCategories) {
        statements.push({
          sql: 'INSERT INTO categories (id, user_id, type, name, icon, system) VALUES (?, ?, ?, ?, ?, ?)',
          args: [c.id, userId, 'income', c.name, c.icon, c.system ? 1 : 0]
        });
      }
    }

    for (const [key, value] of Object.entries(defaultSettings)) {
      statements.push({
        sql: 'INSERT OR IGNORE INTO settings (user_id, key, value) VALUES (?, ?, ?)',
        args: [userId, key, String(value)]
      });
    }

    if (statements.length > 0) {
      await this.client.batch(statements, 'write');
    }
  }

  // Пользователи
  async createUser(username, password) {
    const cleanUsername = String(username || '').trim();
    const existing = await this.client.execute({
      sql: 'SELECT id FROM users WHERE LOWER(username) = LOWER(?)',
      args: [cleanUsername]
    });
    if (existing.rows.length > 0) {
      throw new Error('Пользователь с таким именем уже существует');
    }

    const id = crypto.randomUUID();
    const passwordHash = hashPassword(password);
    const createdAt = Date.now();

    await this.client.execute({
      sql: 'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
      args: [id, cleanUsername, passwordHash, createdAt]
    });

    await this.seedUserDefaults(id);
    return { id, username: cleanUsername };
  }

  async authenticateUser(username, password) {
    const cleanUsername = String(username || '').trim();
    const res = await this.client.execute({
      sql: 'SELECT id, username, password_hash FROM users WHERE LOWER(username) = LOWER(?)',
      args: [cleanUsername]
    });
    const row = res.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return null;
    }
    return { id: String(row.id), username: String(row.username) };
  }

  async getUserById(id) {
    const res = await this.client.execute({
      sql: 'SELECT id, username FROM users WHERE id = ?',
      args: [id]
    });
    const row = res.rows[0];
    return row ? { id: String(row.id), username: String(row.username) } : null;
  }

  // Транзакции
  async getTransactions(userId) {
    const res = await this.client.execute({
      sql: `
        SELECT id, type, category_id AS categoryId, amount, description, date, created_at AS createdAt
        FROM transactions
        WHERE user_id = ?
        ORDER BY date DESC, created_at DESC
      `,
      args: [userId]
    });

    return res.rows.map((r) => ({
      id: String(r.id),
      type: String(r.type),
      categoryId: String(r.categoryId),
      amount: Number(r.amount),
      description: String(r.description || ''),
      date: String(r.date),
      createdAt: Number(r.createdAt)
    }));
  }

  async addTransaction(userId, tx) {
    const id = tx.id || crypto.randomUUID();
    const type = tx.type === 'income' ? 'income' : 'expense';
    const categoryId = String(tx.categoryId);
    const amount = Math.round(Number(tx.amount) * 100) / 100;
    const description = String(tx.description || '').trim();
    const date = String(tx.date);
    const createdAt = Number(tx.createdAt) || Date.now();

    await this.client.execute({
      sql: `
        INSERT INTO transactions (id, user_id, type, category_id, amount, description, date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [id, userId, type, categoryId, amount, description, date, createdAt]
    });

    return { id, type, categoryId, amount, description, date, createdAt };
  }

  async updateTransaction(userId, id, updates) {
    const existingRes = await this.client.execute({
      sql: `
        SELECT id, type, category_id AS categoryId, amount, description, date, created_at AS createdAt
        FROM transactions
        WHERE id = ? AND user_id = ?
      `,
      args: [id, userId]
    });

    const existing = existingRes.rows[0];
    if (!existing) return null;

    const updated = {
      id: String(existing.id),
      type: updates.type === 'income' || updates.type === 'expense' ? updates.type : String(existing.type),
      categoryId: updates.categoryId !== undefined ? String(updates.categoryId) : String(existing.categoryId),
      amount: updates.amount !== undefined ? Math.round(Number(updates.amount) * 100) / 100 : Number(existing.amount),
      description: updates.description !== undefined ? String(updates.description).trim() : String(existing.description || ''),
      date: updates.date !== undefined ? String(updates.date) : String(existing.date),
      createdAt: Number(existing.createdAt)
    };

    await this.client.execute({
      sql: `
        UPDATE transactions
        SET type = ?, category_id = ?, amount = ?, description = ?, date = ?
        WHERE id = ? AND user_id = ?
      `,
      args: [updated.type, updated.categoryId, updated.amount, updated.description, updated.date, id, userId]
    });

    return updated;
  }

  async deleteTransaction(userId, id) {
    const res = await this.client.execute({
      sql: 'DELETE FROM transactions WHERE id = ? AND user_id = ?',
      args: [id, userId]
    });
    return res.rowsAffected > 0;
  }

  // Категории
  async getCategories(userId) {
    const res = await this.client.execute({
      sql: `
        SELECT id, type, name, icon, system
        FROM categories
        WHERE user_id = ?
        ORDER BY system DESC, rowid ASC
      `,
      args: [userId]
    });

    const grouped = { expense: [], income: [] };
    for (const row of res.rows) {
      grouped[row.type].push({
        id: String(row.id),
        name: String(row.name),
        icon: String(row.icon),
        system: Boolean(row.system)
      });
    }
    return grouped;
  }

  async addCategory(userId, type, category) {
    if (type !== 'expense' && type !== 'income') {
      throw new Error('Неверный тип категории');
    }

    const baseId = category.id ? slugifyCategory(category.id) : slugifyCategory(category.name);
    const existingRes = await this.client.execute({
      sql: 'SELECT id FROM categories WHERE user_id = ?',
      args: [userId]
    });
    const existingIds = new Set(existingRes.rows.map((r) => String(r.id)));

    let uniqueId = baseId;
    let counter = 1;
    while (existingIds.has(uniqueId)) {
      uniqueId = `${baseId}_${counter++}`;
    }

    const name = String(category.name || '').trim();
    const icon = String(category.icon || '📦').trim() || '📦';

    await this.client.execute({
      sql: 'INSERT INTO categories (id, user_id, type, name, icon, system) VALUES (?, ?, ?, ?, ?, 0)',
      args: [uniqueId, userId, type, name, icon]
    });

    return { id: uniqueId, name, icon, system: false };
  }

  async updateCategory(userId, type, id, updates) {
    const existingRes = await this.client.execute({
      sql: 'SELECT id, type, name, icon, system FROM categories WHERE id = ? AND type = ? AND user_id = ?',
      args: [id, type, userId]
    });

    const existing = existingRes.rows[0];
    if (!existing) return null;

    const name = updates.name !== undefined ? String(updates.name).trim() : String(existing.name);
    const icon = updates.icon !== undefined ? (String(updates.icon).trim() || '📦') : String(existing.icon);

    await this.client.execute({
      sql: 'UPDATE categories SET name = ?, icon = ? WHERE id = ? AND type = ? AND user_id = ?',
      args: [name, icon, id, type, userId]
    });

    return { id, name, icon, system: Boolean(existing.system) };
  }

  async deleteCategory(userId, type, id) {
    const existingRes = await this.client.execute({
      sql: 'SELECT id, system FROM categories WHERE id = ? AND type = ? AND user_id = ?',
      args: [id, type, userId]
    });

    const existing = existingRes.rows[0];
    if (!existing) return { deleted: false, reason: 'not_found' };
    if (existing.system) return { deleted: false, reason: 'system' };

    await this.client.execute({
      sql: 'DELETE FROM categories WHERE id = ? AND type = ? AND user_id = ?',
      args: [id, type, userId]
    });
    return { deleted: true };
  }

  // Настройки
  async getSettings(userId) {
    const res = await this.client.execute({
      sql: 'SELECT key, value FROM settings WHERE user_id = ?',
      args: [userId]
    });
    const map = Object.fromEntries(res.rows.map((r) => [String(r.key), String(r.value)]));
    return {
      currency: map.currency || defaultSettings.currency,
      theme: map.theme === 'dark' ? 'dark' : 'light'
    };
  }

  async updateSettings(userId, updates) {
    const current = await this.getSettings(userId);
    const next = {
      currency: updates.currency !== undefined ? String(updates.currency) : current.currency,
      theme: updates.theme === 'dark' ? 'dark' : (updates.theme === 'light' ? 'light' : current.theme)
    };

    await this.client.batch(
      [
        {
          sql: `INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
                ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
          args: [userId, 'currency', next.currency]
        },
        {
          sql: `INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
                ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
          args: [userId, 'theme', next.theme]
        }
      ],
      'write'
    );

    return next;
  }

  async importAll(userId, data) {
    const statements = [
      { sql: 'DELETE FROM transactions WHERE user_id = ?', args: [userId] },
      { sql: 'DELETE FROM categories WHERE user_id = ?', args: [userId] }
    ];

    for (const c of data.categories.expense) {
      statements.push({
        sql: 'INSERT INTO categories (id, user_id, type, name, icon, system) VALUES (?, ?, ?, ?, ?, ?)',
        args: [String(c.id), userId, 'expense', String(c.name), String(c.icon || '📦'), c.system ? 1 : 0]
      });
    }
    for (const c of data.categories.income) {
      statements.push({
        sql: 'INSERT INTO categories (id, user_id, type, name, icon, system) VALUES (?, ?, ?, ?, ?, ?)',
        args: [String(c.id), userId, 'income', String(c.name), String(c.icon || '💰'), c.system ? 1 : 0]
      });
    }

    for (const t of data.transactions) {
      statements.push({
        sql: `INSERT INTO transactions (id, user_id, type, category_id, amount, description, date, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `${userId}_${String(t.id)}`,
          userId,
          t.type === 'income' ? 'income' : 'expense',
          String(t.categoryId),
          Math.round(Number(t.amount) * 100) / 100,
          String(t.description || ''),
          String(t.date),
          Number(t.createdAt) || Date.now()
        ]
      });
    }

    await this.client.batch(statements, 'write');
    await this.updateSettings(userId, data.settings);
  }

  async resetAll(userId) {
    await this.client.batch(
      [
        { sql: 'DELETE FROM transactions WHERE user_id = ?', args: [userId] },
        { sql: 'DELETE FROM categories WHERE user_id = ?', args: [userId] },
        { sql: 'DELETE FROM settings WHERE user_id = ?', args: [userId] }
      ],
      'write'
    );
    await this.seedUserDefaults(userId);
  }

  async getBootstrap(userId) {
    const [user, transactions, categories, settings] = await Promise.all([
      this.getUserById(userId),
      this.getTransactions(userId),
      this.getCategories(userId),
      this.getSettings(userId)
    ]);
    return { user, transactions, categories, settings };
  }
}

module.exports = { FinanceDatabase };
