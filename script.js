// Данные по умолчанию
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

const defaultCategories = {
  expense: defaultExpenseCategories,
  income: defaultIncomeCategories
};

const defaultSettings = {
  currency: '₽',
  theme: 'light'
};

// Утилиты
const Utils = {
  generateUUID() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  },

  parseLocalDate(dateString) {
    if (!dateString) return new Date();
    const parts = String(dateString).split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts.map(Number);
      if (!Number.isNaN(year) && !Number.isNaN(month) && !Number.isNaN(day)) {
        return new Date(year, month - 1, day);
      }
    }
    return new Date(dateString);
  },

  toISODate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  formatDate(dateString) {
    const date = this.parseLocalDate(dateString);
    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  },

  formatAmount(amount, currency) {
    const num = Number(amount) || 0;
    return `${num.toLocaleString('ru-RU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} ${currency}`;
  },

  validateTransaction(transaction) {
    const errors = [];

    if (!transaction.amount || Number.isNaN(transaction.amount) || transaction.amount <= 0) {
      errors.push('Сумма должна быть больше 0');
    }

    if (!transaction.categoryId) {
      errors.push('Выберите категорию');
    }

    if (!transaction.date) {
      errors.push('Укажите дату');
    }

    return errors;
  },

  getStartOfMonth(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  },

  getEndOfMonth(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
  },

  getMonthName(date) {
    return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  },

  escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  slugifyCategory(name) {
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
};

// Модуль управления данными (REST API + SQLite)
class DataManager {
  constructor() {
    this.cache = {
      user: null,
      transactions: [],
      categories: structuredClone(defaultCategories),
      settings: { ...defaultSettings }
    };
    this.onError = null;
  }

  async _request(url, options = {}) {
    const response = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && !options.skipAuthRedirect) {
      window.location.href = 'login.html';
      const err = new Error(payload.error || 'Требуется авторизация');
      err.status = 401;
      throw err;
    }
    if (!response.ok) {
      const err = new Error(payload.error || `Ошибка сервера (${response.status})`);
      err.status = response.status;
      throw err;
    }
    return payload;
  }

  async init() {
    try {
      const data = await this._request('/api/bootstrap');
      this.cache = {
        user: data.user || null,
        transactions: Array.isArray(data.transactions) ? data.transactions : [],
        categories: data.categories || structuredClone(defaultCategories),
        settings: data.settings || { ...defaultSettings }
      };
      return true;
    } catch (error) {
      if (error.status === 401) return false;
      console.error('Ошибка загрузки данных с сервера:', error);
      if (typeof this.onError === 'function') {
        this.onError('Не удалось загрузить данные с сервера');
      }
      return false;
    }
  }

  getUser() {
    return this.cache.user;
  }

  async login(username, password) {
    return this._request('/api/auth/login', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify({ username, password })
    });
  }

  async register(username, password) {
    return this._request('/api/auth/register', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify({ username, password })
    });
  }

  async logout() {
    await this._request('/api/auth/logout', {
      method: 'POST',
      skipAuthRedirect: true
    });
    this.cache.user = null;
  }

  // Транзакции
  getTransactions() {
    return [...this.cache.transactions].sort((a, b) => {
      if (b.date !== a.date) {
        return b.date.localeCompare(a.date);
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  async addTransaction(transaction) {
    const created = await this._request('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(transaction)
    });
    this.cache.transactions.push(created);
    return created;
  }

  async updateTransaction(id, updates) {
    const updated = await this._request(`/api/transactions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
    const index = this.cache.transactions.findIndex((t) => t.id === id);
    if (index !== -1) {
      this.cache.transactions[index] = updated;
    }
    return updated;
  }

  async deleteTransaction(id) {
    await this._request(`/api/transactions/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    const prevLen = this.cache.transactions.length;
    this.cache.transactions = this.cache.transactions.filter((t) => t.id !== id);
    return this.cache.transactions.length !== prevLen;
  }

  // Категории
  getCategories() {
    return {
      expense: Array.isArray(this.cache.categories?.expense)
        ? this.cache.categories.expense
        : [...defaultExpenseCategories],
      income: Array.isArray(this.cache.categories?.income)
        ? this.cache.categories.income
        : [...defaultIncomeCategories]
    };
  }

  async addCategory(type, category) {
    const created = await this._request('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ type, ...category })
    });
    this.cache.categories[type].push(created);
    return created;
  }

  async updateCategory(type, id, updates) {
    const updated = await this._request(
      `/api/categories/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates)
      }
    );
    const list = this.cache.categories[type] || [];
    const index = list.findIndex((c) => c.id === id);
    if (index !== -1) {
      list[index] = updated;
    }
    return updated;
  }

  async deleteCategory(type, id) {
    await this._request(
      `/api/categories/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    this.cache.categories[type] = (this.cache.categories[type] || []).filter((c) => c.id !== id);
    return true;
  }

  // Настройки
  getSettings() {
    return {
      currency: this.cache.settings?.currency || defaultSettings.currency,
      theme: this.cache.settings?.theme === 'dark' ? 'dark' : 'light'
    };
  }

  async updateSetting(key, value) {
    const updated = await this._request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ [key]: value })
    });
    this.cache.settings = updated;
    return updated;
  }

  async importAll(data) {
    const next = await this._request('/api/import', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    this.cache = {
      transactions: Array.isArray(next.transactions) ? next.transactions : [],
      categories: next.categories || structuredClone(defaultCategories),
      settings: next.settings || { ...defaultSettings }
    };
    return this.cache;
  }

  async resetAll() {
    const next = await this._request('/api/reset', {
      method: 'POST'
    });
    this.cache = {
      transactions: Array.isArray(next.transactions) ? next.transactions : [],
      categories: next.categories || structuredClone(defaultCategories),
      settings: next.settings || { ...defaultSettings }
    };
    return this.cache;
  }
}

// Модуль вычислений
class Calculator {
  constructor(dataManager) {
    this.dm = dataManager;
  }

  getTotalBalance() {
    const transactions = this.dm.getTransactions();
    return transactions.reduce((acc, t) => {
      return t.type === 'income' ? acc + t.amount : acc - t.amount;
    }, 0);
  }

  getBalanceForPeriod(startDate, endDate) {
    const startStr = startDate instanceof Date ? Utils.toISODate(startDate) : startDate;
    const endStr = endDate instanceof Date ? Utils.toISODate(endDate) : endDate;
    const transactions = this.dm.getTransactions();

    let income = 0;
    let expense = 0;

    for (const t of transactions) {
      if (startStr && t.date < startStr) continue;
      if (endStr && t.date > endStr) continue;

      if (t.type === 'income') {
        income += t.amount;
      } else {
        expense += t.amount;
      }
    }

    return {
      income,
      expense,
      balance: income - expense
    };
  }

  getCurrentMonthBalance() {
    const now = new Date();
    const startDate = Utils.getStartOfMonth(now);
    const endDate = Utils.getEndOfMonth(now);
    return this.getBalanceForPeriod(startDate, endDate);
  }

  getCategoryStats(type, startDate = null, endDate = null) {
    const startStr = startDate instanceof Date ? Utils.toISODate(startDate) : startDate;
    const endStr = endDate instanceof Date ? Utils.toISODate(endDate) : endDate;

    const transactions = this.dm.getTransactions().filter((t) => {
      if (t.type !== type) return false;
      if (startStr && t.date < startStr) return false;
      if (endStr && t.date > endStr) return false;
      return true;
    });

    const categories = this.dm.getCategories()[type] || [];
    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    const totals = new Map();
    let grandTotal = 0;

    for (const t of transactions) {
      totals.set(t.categoryId, (totals.get(t.categoryId) || 0) + t.amount);
      grandTotal += t.amount;
    }

    const stats = [];
    for (const [categoryId, total] of totals.entries()) {
      const cat = categoryMap.get(categoryId);
      stats.push({
        categoryId,
        categoryName: cat ? cat.name : categoryId,
        icon: cat ? cat.icon : '📦',
        total,
        percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0
      });
    }

    return stats.sort((a, b) => b.total - a.total);
  }

  getMonthlyStats(monthsCount = 6) {
    const transactions = this.dm.getTransactions();
    const now = new Date();
    const months = [];

    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const key = `${year}-${month}`;
      const label = d.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' });
      months.push({
        month: key,
        label,
        income: 0,
        expense: 0
      });
    }

    const monthMap = new Map(months.map((m) => [m.month, m]));
    for (const t of transactions) {
      const key = t.date ? t.date.slice(0, 7) : '';
      const entry = monthMap.get(key);
      if (entry) {
        if (t.type === 'income') {
          entry.income += t.amount;
        } else {
          entry.expense += t.amount;
        }
      }
    }

    return months;
  }

  getTopExpenseCategories(limit = 5) {
    return this.getCategoryStats('expense').slice(0, limit);
  }
}

// Модуль экспорта/импорта
class ExportImportManager {
  constructor(dataManager) {
    this.dm = dataManager;
  }

  exportToJSON() {
    const data = {
      transactions: this.dm.getTransactions(),
      categories: this.dm.getCategories(),
      settings: this.dm.getSettings(),
      exportDate: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    this.downloadFile(blob, `finance-backup-${Date.now()}.json`);
  }

  importFromJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = JSON.parse(e.target.result);

          if (
            !data ||
            !Array.isArray(data.transactions) ||
            !data.categories ||
            !Array.isArray(data.categories.expense) ||
            !Array.isArray(data.categories.income) ||
            !data.settings ||
            typeof data.settings !== 'object'
          ) {
            throw new Error('Неверный формат файла');
          }

          const validTransactions = data.transactions.every(
            (t) =>
              t &&
              typeof t.id === 'string' &&
              (t.type === 'income' || t.type === 'expense') &&
              typeof t.categoryId === 'string' &&
              typeof t.amount === 'number' &&
              t.amount > 0 &&
              typeof t.date === 'string'
          );

          if (!validTransactions) {
            throw new Error('Некорректные данные транзакций в файле');
          }

          await this.dm.importAll({
            transactions: data.transactions,
            categories: data.categories,
            settings: {
              currency: data.settings.currency || defaultSettings.currency,
              theme: data.settings.theme === 'dark' ? 'dark' : 'light'
            }
          });

          resolve();
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsText(file);
    });
  }

  exportToCSV() {
    const transactions = this.dm.getTransactions();
    const categories = this.dm.getCategories();
    const csv = this.convertToCSV(transactions, categories);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    this.downloadFile(blob, `finance-transactions-${Date.now()}.csv`);
  }

  downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  convertToCSV(transactions, categories) {
    const allCategories = [...categories.expense, ...categories.income];
    const categoryMap = new Map(allCategories.map((c) => [c.id, c.name]));

    const escapeCell = (value) => {
      const str = String(value ?? '');
      if (/[",\n\r;]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = ['Дата', 'Тип', 'Категория', 'Сумма', 'Описание'].join(',');
    const rows = transactions.map((t) => {
      const typeLabel = t.type === 'income' ? 'Доход' : 'Расход';
      const categoryName = categoryMap.get(t.categoryId) || t.categoryId;
      return [
        escapeCell(t.date),
        escapeCell(typeLabel),
        escapeCell(categoryName),
        escapeCell(t.amount.toFixed(2)),
        escapeCell(t.description || '')
      ].join(',');
    });

    return [header, ...rows].join('\r\n');
  }
}

// Модуль UI
class UIManager {
  constructor(dataManager, calculator, exportImportManager) {
    this.dm = dataManager;
    this.calc = calculator;
    this.eim = exportImportManager;
    this.currentView = document.body.dataset.page || 'home';
    this.charts = {};
    this.analyticsPeriod = 'all';
    this.filters = {
      period: 'month',
      type: 'all',
      category: 'all',
      search: '',
      customStart: Utils.toISODate(Utils.getStartOfMonth()),
      customEnd: Utils.toISODate(Utils.getEndOfMonth())
    };

    this.dm.onError = (msg) => this.showNotification(msg, 'error');
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.loadTheme();
    this.renderCurrentView();
  }

  setupEventListeners() {
    const sidebarThemeBtn = document.getElementById('sidebar-theme-toggle');
    if (sidebarThemeBtn) {
      sidebarThemeBtn.addEventListener('click', async () => {
        await this.toggleTheme();
        this.renderCurrentView();
      });
    }

    const user = this.dm.getUser();
    const sidebarUser = document.getElementById('sidebar-user');
    const sidebarUsername = document.getElementById('sidebar-username');
    if (user && sidebarUser && sidebarUsername) {
      sidebarUsername.textContent = user.username;
      sidebarUser.classList.remove('hidden');
    }

    const logoutBtn = document.getElementById('sidebar-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await this.dm.logout();
        } finally {
          window.location.href = 'login.html';
        }
      });
    }

    // Делегирование кликов в основном контенте
    const appContent = document.getElementById('app-content');
    appContent.addEventListener('click', async (e) => {
      const target = e.target.closest('button');
      if (!target) return;

      if (target.dataset.navigate) {
        this.switchView(target.dataset.navigate);
        return;
      }

      if (target.id === 'reset-filters-btn') {
        this.filters = {
          period: 'month',
          type: 'all',
          category: 'all',
          search: '',
          customStart: Utils.toISODate(Utils.getStartOfMonth()),
          customEnd: Utils.toISODate(Utils.getEndOfMonth())
        };
        this.renderTransactions();
        return;
      }

      if (target.id === 'add-transaction-btn' || target.id === 'home-add-btn') {
        this.showModal('addTransaction');
        return;
      }

      if (target.classList.contains('edit-transaction-btn')) {
        const id = target.dataset.id;
        const tx = this.dm.getTransactions().find((t) => t.id === id);
        if (tx) this.showModal('editTransaction', tx);
        return;
      }

      if (target.classList.contains('delete-transaction-btn')) {
        const id = target.dataset.id;
        if (confirm('Удалить транзакцию?')) {
          try {
            await this.dm.deleteTransaction(id);
            this.renderCurrentView();
            this.showNotification('Транзакция удалена', 'success');
          } catch (error) {
            this.showNotification(error.message, 'error');
          }
        }
        return;
      }

      if (target.id === 'add-expense-category-btn') {
        this.showModal('addCategory', { type: 'expense' });
        return;
      }

      if (target.id === 'add-income-category-btn') {
        this.showModal('addCategory', { type: 'income' });
        return;
      }

      if (target.classList.contains('edit-category-btn')) {
        const { id, type } = target.dataset;
        const cat = this.dm.getCategories()[type]?.find((c) => c.id === id);
        if (cat) this.showModal('editCategory', { type, category: cat });
        return;
      }

      if (target.classList.contains('delete-category-btn')) {
        const { id, type } = target.dataset;
        if (confirm('Удалить категорию?')) {
          try {
            await this.dm.deleteCategory(type, id);
            this.renderCurrentView();
            this.showNotification('Категория удалена', 'success');
          } catch (error) {
            this.showNotification(error.message, 'error');
          }
        }
        return;
      }

      if (target.id === 'theme-toggle-btn') {
        await this.toggleTheme();
        this.renderCurrentView();
        return;
      }

      if (target.id === 'export-json-btn') {
        this.eim.exportToJSON();
        this.showNotification('Данные экспортированы', 'success');
        return;
      }

      if (target.id === 'export-csv-btn') {
        this.eim.exportToCSV();
        this.showNotification('Данные экспортированы в CSV', 'success');
        return;
      }

      if (target.id === 'reset-data-btn') {
        if (confirm('Вы уверены? Все данные будут удалены безвозвратно!')) {
          try {
            await this.dm.resetAll();
            this.loadTheme();
            this.renderCurrentView();
            this.showNotification('Все данные сброшены', 'info');
          } catch (error) {
            this.showNotification(error.message, 'error');
          }
        }
      }
    });

    // Делегирование изменений (фильтры, настройки, импорт)
    appContent.addEventListener('change', async (e) => {
      const target = e.target;

      if (target.id === 'filter-period') {
        this.filters.period = target.value;
        this.renderTransactions();
        return;
      }

      if (target.id === 'filter-type') {
        this.filters.type = target.value;
        this.filters.category = 'all';
        this.renderTransactions();
        return;
      }

      if (target.id === 'filter-category') {
        this.filters.category = target.value;
        this.renderTransactions();
        return;
      }

      if (target.id === 'filter-start-date') {
        this.filters.customStart = target.value;
        this.renderTransactions();
        return;
      }

      if (target.id === 'filter-end-date') {
        this.filters.customEnd = target.value;
        this.renderTransactions();
        return;
      }

      if (target.id === 'analytics-period') {
        this.analyticsPeriod = target.value;
        this.renderAnalytics();
        return;
      }

      if (target.id === 'currency-select') {
        try {
          await this.dm.updateSetting('currency', target.value);
          this.showNotification('Валюта обновлена', 'success');
        } catch (error) {
          this.showNotification(error.message, 'error');
        }
        return;
      }

      if (target.id === 'import-json-input') {
        const file = target.files[0];
        if (!file) return;
        try {
          await this.eim.importFromJSON(file);
          this.loadTheme();
          this.renderCurrentView();
          this.showNotification('Данные импортированы', 'success');
        } catch (error) {
          this.showNotification('Ошибка импорта: ' + error.message, 'error');
        } finally {
          target.value = '';
        }
      }
    });

    // Поиск по транзакциям без потери фокуса ввода
    appContent.addEventListener('input', (e) => {
      if (e.target.id === 'filter-search') {
        this.filters.search = e.target.value;
        this.updateTransactionsListAndSummary();
      }
    });

    // Закрытие модального окна по Escape и клику по фону
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.hideModal();
      }
    });

    const modalContainer = document.getElementById('modal-container');
    modalContainer.addEventListener('click', (e) => {
      if (
        e.target.classList.contains('modal') ||
        e.target.classList.contains('close-modal') ||
        e.target.classList.contains('cancel-btn')
      ) {
        this.hideModal();
      }
    });
  }

  switchView(viewName) {
    const pageMap = {
      home: 'index.html',
      transactions: 'transactions.html',
      analytics: 'analytics.html',
      categories: 'categories.html',
      settings: 'settings.html'
    };
    const targetPage = pageMap[viewName];
    if (targetPage && viewName !== this.currentView) {
      window.location.href = targetPage;
      return;
    }
    this.renderCurrentView();
  }

  renderCurrentView() {
    this.destroyCharts();
    switch (this.currentView) {
      case 'home':
        this.renderHome();
        break;
      case 'transactions':
        this.renderTransactions();
        break;
      case 'analytics':
        this.renderAnalytics();
        break;
      case 'categories':
        this.renderCategories();
        break;
      case 'settings':
        this.renderSettings();
        break;
    }
  }

  getCategoryInfo(type, categoryId) {
    const list = this.dm.getCategories()[type] || [];
    const found = list.find((c) => c.id === categoryId);
    if (found) return found;
    return {
      id: categoryId,
      name: categoryId,
      icon: '📦',
      system: false
    };
  }

  renderTransactionItem(tx, currency) {
    const cat = this.getCategoryInfo(tx.type, tx.categoryId);
    const sign = tx.type === 'income' ? '+' : '-';
    const amountClass = tx.type === 'income' ? 'income' : 'expense';
    const descHtml = tx.description
      ? `<div class="transaction-description">${Utils.escapeHTML(tx.description)}</div>`
      : '';

    return `
      <div class="transaction-item">
        <div class="transaction-icon" aria-hidden="true">${Utils.escapeHTML(cat.icon)}</div>
        <div class="transaction-info">
          <div class="transaction-category">${Utils.escapeHTML(cat.name)}</div>
          ${descHtml}
          <div class="transaction-date">${Utils.formatDate(tx.date)}</div>
        </div>
        <div class="transaction-amount ${amountClass}">
          ${sign}${Utils.formatAmount(tx.amount, currency)}
        </div>
        <div class="transaction-actions">
          <button type="button" class="btn-icon edit-transaction-btn" data-id="${Utils.escapeHTML(tx.id)}" aria-label="Редактировать транзакцию" title="Редактировать">✏️</button>
          <button type="button" class="btn-icon btn-icon-danger delete-transaction-btn" data-id="${Utils.escapeHTML(tx.id)}" aria-label="Удалить транзакцию" title="Удалить">🗑️</button>
        </div>
      </div>
    `;
  }

  renderSparkline(color = '#0066ff', points = [18, 12, 20, 10, 24, 14, 8]) {
    const step = 76 / (points.length - 1);
    const coords = points.map((y, i) => `${(i * step).toFixed(1)},${y}`).join(' ');
    return `
      <svg class="kpi-sparkline" viewBox="0 0 76 32" aria-hidden="true">
        <line x1="0" y1="22" x2="76" y2="12" stroke="${color}" stroke-width="1" stroke-dasharray="2 2" opacity="0.45" />
        <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${coords}" />
      </svg>
    `;
  }

  renderKpiRing(percent) {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    const r = 19;
    const c = 2 * Math.PI * r;
    const offset = c - (clamped / 100) * c;
    return `
      <div class="kpi-ring" aria-hidden="true">
        <svg viewBox="0 0 48 48">
          <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--bg-tertiary)" stroke-width="5" />
          <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--color-primary)" stroke-width="5"
            stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" />
        </svg>
        <span class="kpi-ring-value">${clamped}%</span>
      </div>
    `;
  }

  renderKpiCard({ title, amountHtml, amountClass = 'income', visualHtml, percent = 100, danger = false, id = '' }) {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    return `
      <div class="card">
        <div class="kpi-top">
          <div>
            <h3>${Utils.escapeHTML(title)}</h3>
            <p class="amount ${amountClass}" ${id ? `id="${id}"` : ''}>${amountHtml}</p>
          </div>
          <div class="kpi-visual">${visualHtml}</div>
        </div>
        <div class="kpi-footer">
          <div class="kpi-progress-track">
            <div class="kpi-progress-fill ${danger ? 'danger' : ''}" style="width: ${clamped}%"></div>
          </div>
          <span class="kpi-percent">${clamped}%</span>
        </div>
      </div>
    `;
  }

  renderHome() {
    const appContent = document.getElementById('app-content');
    const currency = this.dm.getSettings().currency;
    const totalBalance = this.calc.getTotalBalance();
    const monthStats = this.calc.getCurrentMonthBalance();
    const recentTransactions = this.dm.getTransactions().slice(0, 5);

    const savingsRate = monthStats.income > 0
      ? Math.max(0, Math.round(((monthStats.income - monthStats.expense) / monthStats.income) * 100))
      : 0;
    const expenseShare = monthStats.income > 0
      ? Math.min(100, Math.round((monthStats.expense / monthStats.income) * 100))
      : (monthStats.expense > 0 ? 100 : 0);

    appContent.innerHTML = `
      <div class="home-view">
        <div class="view-header">
          <h1>Бюджет доходов и расходов</h1>
          <div class="view-header-actions">
            <button type="button" id="home-add-btn" class="btn-primary">+ Добавить транзакцию</button>
          </div>
        </div>

        <section class="balance-cards">
          ${this.renderKpiCard({
            title: 'Общий баланс',
            amountHtml: Utils.formatAmount(totalBalance, currency),
            amountClass: totalBalance >= 0 ? 'income' : 'expense',
            visualHtml: this.renderSparkline('#0066ff', [22, 16, 20, 11, 14, 7, 10]),
            percent: totalBalance > 0 ? 100 : 0,
            id: 'total-balance'
          })}
          ${this.renderKpiCard({
            title: 'Доходы (месяц)',
            amountHtml: Utils.formatAmount(monthStats.income, currency),
            amountClass: 'income',
            visualHtml: this.renderKpiRing(savingsRate),
            percent: monthStats.income > 0 ? 100 : 0,
            id: 'month-income'
          })}
          ${this.renderKpiCard({
            title: 'Расходы (месяц)',
            amountHtml: Utils.formatAmount(monthStats.expense, currency),
            amountClass: 'income',
            visualHtml: this.renderSparkline('#0066ff', [20, 14, 18, 9, 15, 19, 12]),
            percent: expenseShare,
            id: 'month-expense'
          })}
          ${this.renderKpiCard({
            title: 'Чистый итог (месяц)',
            amountHtml: Utils.formatAmount(monthStats.balance, currency),
            amountClass: monthStats.balance >= 0 ? 'income' : 'expense',
            visualHtml: this.renderSparkline(monthStats.balance >= 0 ? '#0066ff' : '#ef4444', [24, 18, 26, 8, 22, 12, 16]),
            percent: savingsRate,
            danger: monthStats.balance < 0
          })}
        </section>

        <section class="recent-transactions">
          <div class="section-header">
            <div>
              <h3>Последние транзакции</h3>
              <p class="card-subtitle">Недавние операции по счетам</p>
            </div>
            <div class="section-actions">
              <a href="analytics.html" class="btn-secondary btn-sm">Аналитика →</a>
              <a href="transactions.html" class="btn-secondary btn-sm">Все транзакции →</a>
            </div>
          </div>
          <div id="recent-transactions-list" class="transactions-list">
            ${recentTransactions.length > 0
              ? recentTransactions.map((tx) => this.renderTransactionItem(tx, currency)).join('')
              : '<div class="empty-state"><p>Транзакций пока нет. Добавьте первую запись!</p></div>'}
          </div>
        </section>
      </div>
    `;
  }

  getAnalyticsDateRange() {
    const now = new Date();
    if (this.analyticsPeriod === 'month') {
      return {
        startDate: Utils.getStartOfMonth(now),
        endDate: Utils.getEndOfMonth(now)
      };
    }
    if (this.analyticsPeriod === 'year') {
      return {
        startDate: `${now.getFullYear()}-01-01`,
        endDate: `${now.getFullYear()}-12-31`
      };
    }
    return { startDate: null, endDate: null };
  }

  renderAnalytics() {
    const appContent = document.getElementById('app-content');
    const currency = this.dm.getSettings().currency;
    const { startDate, endDate } = this.getAnalyticsDateRange();
    const periodBalance = this.calc.getBalanceForPeriod(startDate, endDate);
    const expenseStats = this.calc.getCategoryStats('expense', startDate, endDate);
    const incomeStats = this.calc.getCategoryStats('income', startDate, endDate);
    const monthlyStats = this.calc.getMonthlyStats(6);

    const savingsRate = periodBalance.income > 0
      ? Math.max(0, Math.round(((periodBalance.income - periodBalance.expense) / periodBalance.income) * 100))
      : 0;
    const expenseShare = periodBalance.income > 0
      ? Math.min(100, Math.round((periodBalance.expense / periodBalance.income) * 100))
      : (periodBalance.expense > 0 ? 100 : 0);

    appContent.innerHTML = `
      <div class="analytics-view">
        <div class="view-header">
          <h1>Аналитика доходов и расходов</h1>
          <select id="analytics-period" class="period-select" aria-label="Период аналитики">
            <option value="all" ${this.analyticsPeriod === 'all' ? 'selected' : ''}>За всё время</option>
            <option value="month" ${this.analyticsPeriod === 'month' ? 'selected' : ''}>Текущий месяц</option>
            <option value="year" ${this.analyticsPeriod === 'year' ? 'selected' : ''}>Текущий год</option>
          </select>
        </div>

        <section class="balance-cards">
          ${this.renderKpiCard({
            title: 'Доходы за период',
            amountHtml: Utils.formatAmount(periodBalance.income, currency),
            amountClass: 'income',
            visualHtml: this.renderSparkline('#0066ff', [22, 16, 20, 11, 14, 7, 10]),
            percent: periodBalance.income > 0 ? 100 : 0
          })}
          ${this.renderKpiCard({
            title: 'Норма сбережений',
            amountHtml: Utils.formatAmount(periodBalance.balance, currency),
            amountClass: periodBalance.balance >= 0 ? 'income' : 'expense',
            visualHtml: this.renderKpiRing(savingsRate),
            percent: savingsRate,
            danger: periodBalance.balance < 0
          })}
          ${this.renderKpiCard({
            title: 'Расходы за период',
            amountHtml: Utils.formatAmount(periodBalance.expense, currency),
            amountClass: 'income',
            visualHtml: this.renderSparkline('#0066ff', [20, 14, 18, 9, 15, 19, 12]),
            percent: expenseShare
          })}
          ${this.renderKpiCard({
            title: 'Чистый итог',
            amountHtml: Utils.formatAmount(periodBalance.balance, currency),
            amountClass: periodBalance.balance >= 0 ? 'income' : 'expense',
            visualHtml: this.renderSparkline(periodBalance.balance >= 0 ? '#0066ff' : '#ef4444', [24, 18, 26, 8, 22, 12, 16]),
            percent: savingsRate,
            danger: periodBalance.balance < 0
          })}
        </section>

        <section class="analytics-grid">
          <div class="charts-column">
            <div class="chart-container">
              <h3>Динамика доходов и расходов</h3>
              <p class="card-subtitle">Последние 6 месяцев (${Utils.escapeHTML(currency)})</p>
              <div class="chart-wrapper">
                <canvas id="monthly-line-chart"></canvas>
              </div>
            </div>
            <div class="chart-container">
              <h3>Доходы vs Расходы</h3>
              <p class="card-subtitle">Сравнение по месяцам (${Utils.escapeHTML(currency)})</p>
              <div class="chart-wrapper">
                <canvas id="monthly-bar-chart"></canvas>
              </div>
            </div>
            <div class="chart-container">
              <h3>Расходы по категориям</h3>
              <p class="card-subtitle">Доли категорий за период</p>
              <div class="chart-wrapper">
                ${expenseStats.length > 0
                  ? '<canvas id="expense-pie-chart"></canvas>'
                  : '<div class="empty-state"><p>Пока нет расходов для отображения графика</p></div>'}
              </div>
            </div>
            <div class="chart-container">
              <h3>Доходы по категориям</h3>
              <p class="card-subtitle">Структура поступлений</p>
              <div id="income-categories-stats">
                ${incomeStats.length > 0
                  ? incomeStats.slice(0, 5).map((c) => `
                    <div class="top-category-item">
                      <div class="top-category-header">
                        <span class="top-category-name">
                          <span aria-hidden="true">${Utils.escapeHTML(c.icon)}</span>
                          <span>${Utils.escapeHTML(c.categoryName)}</span>
                        </span>
                        <span class="top-category-stats">
                          ${Utils.formatAmount(c.total, currency)} (${c.percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div class="progress-bar">
                        <div class="progress-fill income-fill" style="width: ${Math.min(100, c.percentage).toFixed(1)}%"></div>
                      </div>
                    </div>
                  `).join('')
                  : '<div class="empty-state"><p>Доходов за выбранный период пока нет</p></div>'}
              </div>
            </div>
          </div>

          <div class="top-categories">
            <h3>Структура расходов</h3>
            <p class="card-subtitle">Топ категорий по сумме</p>
            <div id="top-categories-list">
              ${expenseStats.length > 0
                ? expenseStats.slice(0, 10).map((c) => `
                  <div class="top-category-item">
                    <div class="top-category-header">
                      <span class="top-category-name">
                        <span aria-hidden="true">${Utils.escapeHTML(c.icon)}</span>
                        <span>${Utils.escapeHTML(c.categoryName)}</span>
                      </span>
                      <span class="top-category-stats">
                        ${Utils.formatAmount(c.total, currency)}
                      </span>
                    </div>
                    <div class="progress-bar">
                      <div class="progress-fill" style="width: ${Math.min(100, c.percentage).toFixed(1)}%"></div>
                    </div>
                  </div>
                `).join('')
                : '<div class="empty-state"><p>Расходов за выбранный период пока нет</p></div>'}
            </div>
          </div>
        </section>
      </div>
    `;

    if (expenseStats.length > 0) {
      const palette = [
        '#0066ff', '#5ba4ff', '#ef4444', '#16a34a', '#f59e0b',
        '#8b5cf6', '#06b6d4', '#ec4899', '#6366f1', '#64748b'
      ];
      this.renderPieChart(
        'expense-pie-chart',
        expenseStats.map((s, idx) => ({
          label: `${s.icon} ${s.categoryName}`,
          value: s.total,
          color: palette[idx % palette.length]
        }))
      );
    }

    this.renderLineChart('monthly-line-chart', {
      labels: monthlyStats.map((m) => m.label),
      income: monthlyStats.map((m) => m.income),
      expense: monthlyStats.map((m) => m.expense),
      net: monthlyStats.map((m) => m.income - m.expense)
    });

    this.renderBarChart('monthly-bar-chart', {
      labels: monthlyStats.map((m) => m.label),
      income: monthlyStats.map((m) => m.income),
      expense: monthlyStats.map((m) => m.expense)
    });
  }

  getFilteredTransactions() {
    const all = this.dm.getTransactions();
    const now = new Date();
    let startStr = null;
    let endStr = null;

    if (this.filters.period === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);
      startStr = Utils.toISODate(weekAgo);
      endStr = Utils.toISODate(now);
    } else if (this.filters.period === 'month') {
      startStr = Utils.toISODate(Utils.getStartOfMonth(now));
      endStr = Utils.toISODate(Utils.getEndOfMonth(now));
    } else if (this.filters.period === 'year') {
      startStr = `${now.getFullYear()}-01-01`;
      endStr = `${now.getFullYear()}-12-31`;
    } else if (this.filters.period === 'custom') {
      startStr = this.filters.customStart || null;
      endStr = this.filters.customEnd || null;
    }

    const searchQuery = this.filters.search.trim().toLowerCase();

    return all.filter((t) => {
      if (startStr && t.date < startStr) return false;
      if (endStr && t.date > endStr) return false;
      if (this.filters.type !== 'all' && t.type !== this.filters.type) return false;
      if (this.filters.category !== 'all' && t.categoryId !== this.filters.category) return false;
      if (searchQuery) {
        const cat = this.getCategoryInfo(t.type, t.categoryId);
        const desc = (t.description || '').toLowerCase();
        const catName = (cat.name || '').toLowerCase();
        if (!desc.includes(searchQuery) && !catName.includes(searchQuery)) return false;
      }
      return true;
    });
  }

  getFilteredSummaryMarkup(filtered, currency) {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }
    const net = income - expense;
    const incomePrefix = income > 0 ? '+' : '';
    const expensePrefix = expense > 0 ? '-' : '';
    return `
      <span>Найдено: <strong>${filtered.length}</strong></span>
      <span class="text-income">Доходы: <strong>${incomePrefix}${Utils.formatAmount(income, currency)}</strong></span>
      <span class="text-expense">Расходы: <strong>${expensePrefix}${Utils.formatAmount(expense, currency)}</strong></span>
      <span class="${net >= 0 ? 'text-income' : 'text-expense'}">Итого: <strong>${Utils.formatAmount(net, currency)}</strong></span>
    `;
  }

  updateTransactionsListAndSummary() {
    const currency = this.dm.getSettings().currency;
    const filtered = this.getFilteredTransactions();
    const listEl = document.getElementById('transactions-list');
    const summaryEl = document.getElementById('transactions-summary');

    if (summaryEl) {
      summaryEl.innerHTML = this.getFilteredSummaryMarkup(filtered, currency);
    }
    if (listEl) {
      listEl.innerHTML = filtered.length > 0
        ? filtered.map((tx) => this.renderTransactionItem(tx, currency)).join('')
        : '<div class="empty-state"><p>По выбранным фильтрам транзакции не найдены</p></div>';
    }
  }

  renderTransactions() {
    const appContent = document.getElementById('app-content');
    const currency = this.dm.getSettings().currency;
    const categories = this.dm.getCategories();

    let availableCategories = [];
    if (this.filters.type === 'expense') {
      availableCategories = categories.expense;
    } else if (this.filters.type === 'income') {
      availableCategories = categories.income;
    } else {
      availableCategories = [...categories.expense, ...categories.income];
    }

    const filtered = this.getFilteredTransactions();

    appContent.innerHTML = `
      <div class="transactions-view">
        <div class="view-header">
          <h1>Транзакции</h1>
          <button type="button" id="add-transaction-btn" class="btn-primary">
            + Добавить транзакцию
          </button>
        </div>

        <div class="filters">
          <input type="search" id="filter-search" value="${Utils.escapeHTML(this.filters.search)}" placeholder="Поиск по описанию или категории..." aria-label="Поиск транзакций">

          <select id="filter-period" aria-label="Фильтр по периоду">
            <option value="all" ${this.filters.period === 'all' ? 'selected' : ''}>Все время</option>
            <option value="week" ${this.filters.period === 'week' ? 'selected' : ''}>Неделя</option>
            <option value="month" ${this.filters.period === 'month' ? 'selected' : ''}>Месяц</option>
            <option value="year" ${this.filters.period === 'year' ? 'selected' : ''}>Год</option>
            <option value="custom" ${this.filters.period === 'custom' ? 'selected' : ''}>Произвольный период</option>
          </select>

          ${this.filters.period === 'custom' ? `
            <div class="custom-dates">
              <input type="date" id="filter-start-date" value="${Utils.escapeHTML(this.filters.customStart)}" aria-label="Дата начала">
              <span>—</span>
              <input type="date" id="filter-end-date" value="${Utils.escapeHTML(this.filters.customEnd)}" aria-label="Дата окончания">
            </div>
          ` : ''}

          <select id="filter-type" aria-label="Фильтр по типу">
            <option value="all" ${this.filters.type === 'all' ? 'selected' : ''}>Все типы</option>
            <option value="income" ${this.filters.type === 'income' ? 'selected' : ''}>Доходы</option>
            <option value="expense" ${this.filters.type === 'expense' ? 'selected' : ''}>Расходы</option>
          </select>

          <select id="filter-category" aria-label="Фильтр по категории">
            <option value="all" ${this.filters.category === 'all' ? 'selected' : ''}>Все категории</option>
            ${availableCategories.map((c) => `
              <option value="${Utils.escapeHTML(c.id)}" ${this.filters.category === c.id ? 'selected' : ''}>
                ${Utils.escapeHTML(c.icon)} ${Utils.escapeHTML(c.name)}
              </option>
            `).join('')}
          </select>

          <button type="button" id="reset-filters-btn" class="btn-secondary">Сбросить</button>
        </div>

        <div id="transactions-summary" class="transactions-summary">
          ${this.getFilteredSummaryMarkup(filtered, currency)}
        </div>

        <div id="transactions-list" class="transactions-list">
          ${filtered.length > 0
            ? filtered.map((tx) => this.renderTransactionItem(tx, currency)).join('')
            : '<div class="empty-state"><p>По выбранным фильтрам транзакции не найдены</p></div>'}
        </div>
      </div>
    `;
  }

  renderCategoryItem(type, category) {
    return `
      <div class="category-item">
        <div class="category-info">
          <span class="category-icon" aria-hidden="true">${Utils.escapeHTML(category.icon)}</span>
          <span class="category-name">${Utils.escapeHTML(category.name)}</span>
          ${category.system ? '<span class="category-badge">Системная</span>' : ''}
        </div>
        <div class="category-actions">
          <button type="button" class="btn-icon edit-category-btn" data-type="${type}" data-id="${Utils.escapeHTML(category.id)}" aria-label="Редактировать категорию" title="Редактировать">✏️</button>
          ${!category.system
            ? `<button type="button" class="btn-icon btn-icon-danger delete-category-btn" data-type="${type}" data-id="${Utils.escapeHTML(category.id)}" aria-label="Удалить категорию" title="Удалить">🗑️</button>`
            : ''}
        </div>
      </div>
    `;
  }

  renderCategories() {
    const appContent = document.getElementById('app-content');
    const categories = this.dm.getCategories();

    appContent.innerHTML = `
      <div class="view-header">
        <h1>Категории</h1>
      </div>
      <div class="categories-view">
        <section class="expense-categories">
          <h3>Категории расходов</h3>
          <div id="expense-categories-list" class="categories-list">
            ${categories.expense.map((c) => this.renderCategoryItem('expense', c)).join('')}
          </div>
          <button type="button" id="add-expense-category-btn" class="btn-secondary">
            + Добавить категорию
          </button>
        </section>

        <section class="income-categories">
          <h3>Категории доходов</h3>
          <div id="income-categories-list" class="categories-list">
            ${categories.income.map((c) => this.renderCategoryItem('income', c)).join('')}
          </div>
          <button type="button" id="add-income-category-btn" class="btn-secondary">
            + Добавить категорию
          </button>
        </section>
      </div>
    `;
  }

  renderSettings() {
    const appContent = document.getElementById('app-content');
    const settings = this.dm.getSettings();
    const themeLabel = settings.theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';

    appContent.innerHTML = `
      <div class="view-header">
        <h1>Настройки</h1>
      </div>
      <div class="settings-view">
        <section class="setting-group">
          <h3>Валюта</h3>
          <select id="currency-select" aria-label="Выбор валюты">
            <option value="₽" ${settings.currency === '₽' ? 'selected' : ''}>Рубль (₽)</option>
            <option value="$" ${settings.currency === '$' ? 'selected' : ''}>Доллар ($)</option>
            <option value="€" ${settings.currency === '€' ? 'selected' : ''}>Евро (€)</option>
            <option value="₴" ${settings.currency === '₴' ? 'selected' : ''}>Гривна (₴)</option>
          </select>
        </section>

        <section class="setting-group">
          <h3>Тема оформления</h3>
          <button type="button" id="theme-toggle-btn" class="btn-secondary">
            ${themeLabel}
          </button>
        </section>

        <section class="setting-group">
          <h3>Данные</h3>
          <div class="setting-actions">
            <button type="button" id="export-json-btn" class="btn-secondary">
              Экспорт в JSON
            </button>
            <button type="button" id="export-csv-btn" class="btn-secondary">
              Экспорт в CSV
            </button>
            <label for="import-json-input" class="btn-secondary" tabindex="0">
              Импорт из JSON
            </label>
            <input type="file" id="import-json-input" accept=".json,application/json" hidden>
          </div>
        </section>

        <section class="setting-group danger-zone">
          <h3>Опасная зона</h3>
          <button type="button" id="reset-data-btn" class="btn-danger">
            Сбросить все данные
          </button>
        </section>
      </div>
    `;
  }

  showModal(modalType, data = null) {
    const modalContainer = document.getElementById('modal-container');
    modalContainer.setAttribute('aria-hidden', 'false');

    if (modalType === 'addTransaction' || modalType === 'editTransaction') {
      const isEdit = modalType === 'editTransaction';
      const initialType = isEdit ? data.type : 'expense';
      const initialDate = isEdit ? data.date : Utils.toISODate(new Date());
      const initialAmount = isEdit ? data.amount : '';
      const initialDescription = isEdit ? data.description : '';

      modalContainer.innerHTML = `
        <div class="modal active" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-content">
            <div class="modal-header">
              <h2 id="modal-title">${isEdit ? 'Редактировать транзакцию' : 'Добавить транзакцию'}</h2>
              <button type="button" class="close-modal" aria-label="Закрыть">&times;</button>
            </div>
            <form id="transaction-form">
              <div class="form-group">
                <label>Тип</label>
                <div class="type-selector">
                  <button type="button" data-type="expense" class="type-btn ${initialType === 'expense' ? 'active' : ''}">Расход</button>
                  <button type="button" data-type="income" class="type-btn ${initialType === 'income' ? 'active' : ''}">Доход</button>
                </div>
              </div>
              <div class="form-group">
                <label for="transaction-amount">Сумма</label>
                <input type="number" id="transaction-amount" name="amount" step="0.01" min="0.01" value="${Utils.escapeHTML(initialAmount)}" required>
              </div>
              <div class="form-group">
                <label for="transaction-category">Категория</label>
                <select id="transaction-category" name="category" required></select>
              </div>
              <div class="form-group">
                <label for="transaction-date">Дата</label>
                <input type="date" id="transaction-date" name="date" value="${Utils.escapeHTML(initialDate)}" required>
              </div>
              <div class="form-group">
                <label for="transaction-description">Описание</label>
                <input type="text" id="transaction-description" name="description" maxlength="100" value="${Utils.escapeHTML(initialDescription)}">
              </div>
              <div class="form-actions">
                <button type="button" class="btn-secondary cancel-btn">Отмена</button>
                <button type="submit" class="btn-primary">Сохранить</button>
              </div>
            </form>
          </div>
        </div>
      `;

      const categorySelect = document.getElementById('transaction-category');
      const populateCategories = (type, selectedId = null) => {
        const list = this.dm.getCategories()[type] || [];
        categorySelect.innerHTML = list.map((c) => `
          <option value="${Utils.escapeHTML(c.id)}" ${selectedId === c.id ? 'selected' : ''}>
            ${Utils.escapeHTML(c.icon)} ${Utils.escapeHTML(c.name)}
          </option>
        `).join('');
      };

      populateCategories(initialType, isEdit ? data.categoryId : null);

      modalContainer.querySelectorAll('.type-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          modalContainer.querySelectorAll('.type-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          populateCategories(btn.dataset.type);
        });
      });

      document.getElementById('transaction-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const transaction = {
          type: modalContainer.querySelector('.type-btn.active').dataset.type,
          amount: parseFloat(formData.get('amount')),
          categoryId: formData.get('category'),
          date: formData.get('date'),
          description: formData.get('description') || ''
        };

        const errors = Utils.validateTransaction(transaction);
        if (errors.length > 0) {
          this.showNotification(errors.join(', '), 'error');
          return;
        }

        try {
          if (isEdit) {
            await this.dm.updateTransaction(data.id, transaction);
            this.showNotification('Транзакция обновлена', 'success');
          } else {
            await this.dm.addTransaction(transaction);
            this.showNotification('Транзакция добавлена', 'success');
          }

          this.hideModal();
          this.renderCurrentView();
        } catch (error) {
          this.showNotification(error.message, 'error');
        }
      });

      document.getElementById('transaction-amount').focus();
      return;
    }

    if (modalType === 'addCategory' || modalType === 'editCategory') {
      const isEdit = modalType === 'editCategory';
      const catType = data?.type || 'expense';
      const initialName = isEdit ? data.category.name : '';
      const initialIcon = isEdit ? data.category.icon : '📦';

      modalContainer.innerHTML = `
        <div class="modal active" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-content">
            <div class="modal-header">
              <h2 id="modal-title">${isEdit ? 'Редактировать категорию' : 'Добавить категорию'}</h2>
              <button type="button" class="close-modal" aria-label="Закрыть">&times;</button>
            </div>
            <form id="category-form">
              <div class="form-group">
                <label for="category-name">Название</label>
                <input type="text" id="category-name" name="name" required maxlength="50" value="${Utils.escapeHTML(initialName)}">
              </div>
              <div class="form-group">
                <label for="category-icon">Иконка (эмодзи)</label>
                <input type="text" id="category-icon" name="icon" maxlength="4" placeholder="📦" value="${Utils.escapeHTML(initialIcon)}">
              </div>
              <div class="form-actions">
                <button type="button" class="btn-secondary cancel-btn">Отмена</button>
                <button type="submit" class="btn-primary">Сохранить</button>
              </div>
            </form>
          </div>
        </div>
      `;

      document.getElementById('category-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const name = String(formData.get('name') || '').trim();
        const icon = String(formData.get('icon') || '📦').trim() || '📦';

        if (!name) {
          this.showNotification('Введите название категории', 'error');
          return;
        }

        try {
          if (isEdit) {
            await this.dm.updateCategory(catType, data.category.id, { name, icon });
            this.showNotification('Категория обновлена', 'success');
          } else {
            await this.dm.addCategory(catType, { name, icon });
            this.showNotification('Категория добавлена', 'success');
          }

          this.hideModal();
          this.renderCurrentView();
        } catch (error) {
          this.showNotification(error.message, 'error');
        }
      });

      document.getElementById('category-name').focus();
    }
  }

  hideModal() {
    const modalContainer = document.getElementById('modal-container');
    modalContainer.innerHTML = '';
    modalContainer.setAttribute('aria-hidden', 'true');
  }

  showNotification(message, type = 'success') {
    const container = document.getElementById('notification-container');
    const note = document.createElement('div');
    note.className = `notification ${type}`;
    note.textContent = message;
    container.appendChild(note);

    setTimeout(() => {
      note.remove();
    }, 3000);
  }

  renderPieChart(canvasId, data) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const textColor = getComputedStyle(document.body).getPropertyValue('--text-primary').trim() || '#212121';
    this.charts[canvasId] = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: data.map((d) => d.label),
        datasets: [
          {
            data: data.map((d) => d.value),
            backgroundColor: data.map((d) => d.color),
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: textColor }
          }
        }
      }
    });
  }

  renderLineChart(canvasId, data) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const textColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim() || '#7b818f';
    const gridColor = getComputedStyle(document.body).getPropertyValue('--border-color').trim() || '#e6e8ee';

    this.charts[canvasId] = new Chart(canvas, {
      type: 'line',
      data: {
        labels: data.labels,
        datasets: [
          {
            label: 'Доходы',
            data: data.income,
            borderColor: '#0066ff',
            backgroundColor: 'rgba(0, 102, 255, 0.08)',
            borderWidth: 2.5,
            tension: 0.3,
            pointRadius: 3
          },
          {
            label: 'Чистый итог',
            data: data.net,
            borderColor: '#5ba4ff',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 2.5
          },
          {
            label: 'Расходы',
            data: data.expense,
            borderColor: '#ef4444',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 2.5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            ticks: { color: textColor },
            grid: { display: false }
          },
          y: {
            ticks: { color: textColor },
            grid: { color: gridColor }
          }
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { color: textColor, boxWidth: 10, padding: 12 }
          }
        }
      }
    });
  }

  renderBarChart(canvasId, data) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const textColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim() || '#7b818f';
    const gridColor = getComputedStyle(document.body).getPropertyValue('--border-color').trim() || '#e6e8ee';

    this.charts[canvasId] = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [
          {
            label: 'Доходы',
            data: data.income,
            backgroundColor: '#0066ff',
            borderRadius: 4
          },
          {
            label: 'Расходы',
            data: data.expense,
            backgroundColor: '#cbd5e1',
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            ticks: { color: textColor },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: { color: textColor },
            grid: { color: gridColor }
          }
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { color: textColor, boxWidth: 12 }
          }
        }
      }
    });
  }

  destroyCharts() {
    Object.values(this.charts).forEach((chart) => {
      if (chart && typeof chart.destroy === 'function') {
        chart.destroy();
      }
    });
    this.charts = {};
  }

  loadTheme() {
    const settings = this.dm.getSettings();
    const isDark = settings.theme === 'dark';
    document.body.classList.toggle('dark-theme', isDark);

    const sidebarThemeBtn = document.getElementById('sidebar-theme-toggle');
    if (sidebarThemeBtn) {
      const iconEl = sidebarThemeBtn.querySelector('.icon');
      const labelEl = sidebarThemeBtn.querySelector('.label');
      if (iconEl) iconEl.textContent = isDark ? '☀️' : '🌙';
      if (labelEl) labelEl.textContent = isDark ? 'Светлая тема' : 'Тёмная тема';
      sidebarThemeBtn.setAttribute('aria-label', isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему');
      sidebarThemeBtn.setAttribute('title', isDark ? 'Светлая тема' : 'Тёмная тема');
    }
  }

  async toggleTheme() {
    const settings = this.dm.getSettings();
    const newTheme = settings.theme === 'light' ? 'dark' : 'light';
    await this.dm.updateSetting('theme', newTheme);
    this.loadTheme();
  }
}

// Глобальные экземпляры
let dataManager;
let calculator;
let uiManager;
let exportImportManager;

async function initAuthPage(dm) {
  try {
    const me = await dm._request('/api/auth/me', { skipAuthRedirect: true });
    if (me?.user) {
      window.location.href = 'index.html';
      return;
    }
  } catch {
    // Пользователь не авторизован — остаёмся на странице входа
  }

  let mode = 'login';
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const submitBtn = document.getElementById('auth-submit-btn');
  const passwordInput = document.getElementById('auth-password');
  const errorBox = document.getElementById('auth-error');
  const form = document.getElementById('auth-form');

  const setMode = (nextMode) => {
    mode = nextMode;
    const isLogin = mode === 'login';
    tabLogin.classList.toggle('active', isLogin);
    tabLogin.setAttribute('aria-selected', String(isLogin));
    tabRegister.classList.toggle('active', !isLogin);
    tabRegister.setAttribute('aria-selected', String(!isLogin));
    submitBtn.textContent = isLogin ? 'Войти' : 'Зарегистрироваться';
    passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
    errorBox.classList.add('hidden');
    errorBox.textContent = '';
  };

  tabLogin.addEventListener('click', () => setMode('login'));
  tabRegister.addEventListener('click', () => setMode('register'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');
    errorBox.textContent = '';

    const username = document.getElementById('auth-username').value.trim();
    const password = passwordInput.value;

    try {
      if (mode === 'login') {
        await dm.login(username, password);
      } else {
        await dm.register(username, password);
      }
      window.location.href = 'index.html';
    } catch (err) {
      errorBox.textContent = err.message || 'Ошибка авторизации';
      errorBox.classList.remove('hidden');
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  dataManager = new DataManager();
  if (document.body.dataset.page === 'login') {
    await initAuthPage(dataManager);
    return;
  }

  const ready = await dataManager.init();
  if (!ready) return;

  calculator = new Calculator(dataManager);
  exportImportManager = new ExportImportManager(dataManager);
  uiManager = new UIManager(dataManager, calculator, exportImportManager);
});
