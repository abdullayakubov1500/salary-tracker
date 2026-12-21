require('dotenv').config({ quiet: true });
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { FinanceDatabase } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'fintracker-dev-session-secret-change-in-prod';
const SESSION_COOKIE = 'fintracker_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const db = new FinanceDatabase();
let dbInitPromise = null;

function ensureDbInitialized() {
  if (!dbInitPromise) {
    dbInitPromise = db.init().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

app.use(express.json({ limit: '2mb' }));
app.use(express.static(__dirname));
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function createSessionToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      userId: user.id,
      username: user.username,
      exp: Date.now() + SESSION_TTL_MS
    })
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.userId || !data.exp || data.exp < Date.now()) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function setSessionCookie(res, user) {
  const token = createSessionToken(user);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const session = verifySessionToken(cookies[SESSION_COOKIE]);
    if (!session) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Сессия недействительна' });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Проверка здоровья сервера
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    database: db.isRemote ? 'turso' : 'local-sqlite'
  });
});

// Авторизация и регистрация
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 32) {
      return res.status(400).json({ error: 'Имя пользователя должно быть от 3 до 32 символов' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Пароль должен быть не менее 4 символов' });
    }

    const user = await db.createUser(username, password);
    setSessionCookie(res, user);
    res.status(201).json({ user });
  } catch (err) {
    if (err.message && err.message.includes('уже существует')) {
      return res.status(409).json({ error: err.message });
    }
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Введите имя пользователя и пароль' });
    }

    const user = await db.authenticateUser(username, password);
    if (!user) {
      return res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
    }

    setSessionCookie(res, user);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Начальная загрузка всех данных текущего пользователя
app.get('/api/bootstrap', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getBootstrap(req.user.id));
  } catch (err) {
    next(err);
  }
});

// Транзакции
app.get('/api/transactions', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getTransactions(req.user.id));
  } catch (err) {
    next(err);
  }
});

app.post('/api/transactions', requireAuth, async (req, res, next) => {
  try {
    const { type, categoryId, amount, description, date } = req.body || {};
    const numAmount = Number(amount);

    if ((type !== 'income' && type !== 'expense') || !categoryId || !date || Number.isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Некорректные данные транзакции' });
    }

    const created = await db.addTransaction(req.user.id, { type, categoryId, amount: numAmount, description, date });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.put('/api/transactions/:id', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (body.amount !== undefined && (Number.isNaN(Number(body.amount)) || Number(body.amount) <= 0)) {
      return res.status(400).json({ error: 'Сумма должна быть больше 0' });
    }

    const updated = await db.updateTransaction(req.user.id, id, body);
    if (!updated) {
      return res.status(404).json({ error: 'Транзакция не найдена' });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req, res, next) => {
  try {
    const deleted = await db.deleteTransaction(req.user.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Транзакция не найдена' });
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Категории
app.get('/api/categories', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getCategories(req.user.id));
  } catch (err) {
    next(err);
  }
});

app.post('/api/categories', requireAuth, async (req, res, next) => {
  try {
    const { type, name, icon } = req.body || {};
    if ((type !== 'expense' && type !== 'income') || !String(name || '').trim()) {
      return res.status(400).json({ error: 'Укажите тип и название категории' });
    }

    const created = await db.addCategory(req.user.id, type, { name, icon });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.put('/api/categories/:type/:id', requireAuth, async (req, res, next) => {
  try {
    const { type, id } = req.params;
    const { name, icon } = req.body || {};
    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ error: 'Название категории не может быть пустым' });
    }

    const updated = await db.updateCategory(req.user.id, type, id, { name, icon });
    if (!updated) {
      return res.status(404).json({ error: 'Категория не найдена' });
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/categories/:type/:id', requireAuth, async (req, res, next) => {
  try {
    const { type, id } = req.params;
    const result = await db.deleteCategory(req.user.id, type, id);

    if (!result.deleted) {
      if (result.reason === 'system') {
        return res.status(400).json({ error: 'Системную категорию нельзя удалить' });
      }
      return res.status(404).json({ error: 'Категория не найдена' });
    }

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Настройки
app.get('/api/settings', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getSettings(req.user.id));
  } catch (err) {
    next(err);
  }
});

app.put('/api/settings', requireAuth, async (req, res, next) => {
  try {
    const updated = await db.updateSettings(req.user.id, req.body || {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Импорт и сброс
app.post('/api/import', requireAuth, async (req, res, next) => {
  try {
    const data = req.body;
    if (
      !data ||
      !Array.isArray(data.transactions) ||
      !data.categories ||
      !Array.isArray(data.categories.expense) ||
      !Array.isArray(data.categories.income) ||
      !data.settings ||
      typeof data.settings !== 'object'
    ) {
      return res.status(400).json({ error: 'Неверный формат данных' });
    }

    await db.importAll(req.user.id, data);
    res.json(await db.getBootstrap(req.user.id));
  } catch (err) {
    next(err);
  }
});

app.post('/api/reset', requireAuth, async (req, res, next) => {
  try {
    await db.resetAll(req.user.id);
    res.json(await db.getBootstrap(req.user.id));
  } catch (err) {
    next(err);
  }
});

// Обработка ошибок Express
app.use((err, _req, res, _next) => {
  console.error('Ошибка сервера:', err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

if (require.main === module) {
  ensureDbInitialized()
    .then(() => {
      app.listen(PORT, () => {
        const mode = db.isRemote ? 'Turso' : 'local SQLite (file:finance.db)';
        console.log(`FinTracker server listening on http://localhost:${PORT} [${mode}]`);
      });
    })
    .catch((err) => {
      console.error('Ошибка инициализации базы данных:', err);
      process.exit(1);
    });
}

module.exports = app;
