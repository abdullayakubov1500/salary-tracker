# 📋 Техническая спецификация: Веб-приложение для учёта личных финансов

## 1. Общая архитектура

### 1.1. Структура проекта
```
finance-tracker/
├── index.html          # Главная страница приложения
├── styles.css          # Все стили (темы, адаптив, компоненты)
└── script.js           # Вся логика приложения
```

### 1.2. Стек технологий
- **HTML5** — семантическая разметка
- **CSS3** — Flexbox, Grid, CSS-переменные, медиа-запросы
- **Vanilla JavaScript (ES6+)** — без фреймворков
- **Chart.js 4.x** — для графиков (подключается через CDN)
- **localStorage** — персистентное хранение данных

### 1.3. CDN зависимости
```html
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
```

---

## 2. Структура данных (localStorage)

### 2.1. Ключи localStorage
- `finance_transactions` — массив транзакций
- `finance_categories` — объект с категориями
- `finance_settings` — объект настроек

### 2.2. Схема данных

#### 2.2.1. Транзакции (`finance_transactions`)
```javascript
[
  {
    id: "uuid-v4-string",           // Уникальный идентификатор
    type: "income" | "expense",     // Тип транзакции
    categoryId: "products",         // ID категории (ссылка)
    amount: 1500.50,                // Сумма (число, положительное)
    description: "Пятёрочка",       // Описание (строка, опционально)
    date: "2026-12-14",             // Дата в формате ISO (YYYY-MM-DD)
    createdAt: 1734134400000        // Timestamp создания (мс)
  }
]
```

#### 2.2.2. Категории (`finance_categories`)
```javascript
{
  expense: [
    {
      id: "products",               // Уникальный ID (латиница, нижний регистр)
      name: "Продукты",             // Отображаемое название
      icon: "🛒",                   // Эмодзи или символ
      system: true                  // true = системная (нельзя удалить)
    }
  ],
  income: [
    {
      id: "salary",
      name: "Зарплата",
      icon: "💼",
      system: true
    }
  ]
}
```

#### 2.2.3. Настройки (`finance_settings`)
```javascript
{
  currency: "₽",                    // Символ валюты
  theme: "light"                    // "light" | "dark"
}
```

### 2.3. Инициализация данных по умолчанию

При первом запуске (если localStorage пуст) инициализировать:

**Категории расходов:**
```javascript
const defaultExpenseCategories = [
  { id: "subscriptions", name: "Подписки", icon: "📺", system: true },
  { id: "utilities", name: "Коммуналка", icon: "💡", system: true },
  { id: "products", name: "Продукты", icon: "🛒", system: true },
  { id: "rent", name: "Аренда", icon: "🏠", system: true },
  { id: "transport", name: "Транспорт", icon: "🚗", system: true },
  { id: "health", name: "Здоровье", icon: "💊", system: true },
  { id: "entertainment", name: "Развлечения", icon: "🎮", system: true },
  { id: "clothing", name: "Одежда", icon: "👕", system: true },
  { id: "education", name: "Образование", icon: "📚", system: true },
  { id: "other_expense", name: "Прочее", icon: "📦", system: true }
];
```

**Категории доходов:**
```javascript
const defaultIncomeCategories = [
  { id: "salary", name: "Зарплата", icon: "💼", system: true },
  { id: "freelance", name: "Подработка", icon: "🔧", system: true },
  { id: "bonus", name: "Премия", icon: "🎁", system: true },
  { id: "investments", name: "Инвестиции", icon: "📈", system: true },
  { id: "gifts", name: "Подарки", icon: "🎉", system: true },
  { id: "other_income", name: "Прочее", icon: "💰", system: true }
];
```

**Настройки:**
```javascript
const defaultSettings = {
  currency: "₽",
  theme: "light"
};
```

---

## 3. Функциональные модули (script.js)

### 3.1. Модуль управления данными (DataManager)

#### 3.1.1. Класс DataManager
```javascript
class DataManager {
  constructor() {
    this.storageKeys = {
      transactions: 'finance_transactions',
      categories: 'finance_categories',
      settings: 'finance_settings'
    };
    this.init();
  }

  // Инициализация данных
  init() {
    if (!localStorage.getItem(this.storageKeys.categories)) {
      this.saveCategories(defaultCategories);
    }
    if (!localStorage.getItem(this.storageKeys.settings)) {
      this.saveSettings(defaultSettings);
    }
    if (!localStorage.getItem(this.storageKeys.transactions)) {
      this.saveTransactions([]);
    }
  }

  // Транзакции
  getTransactions() { /* ... */ }
  saveTransactions(transactions) { /* ... */ }
  addTransaction(transaction) { /* ... */ }
  updateTransaction(id, updates) { /* ... */ }
  deleteTransaction(id) { /* ... */ }

  // Категории
  getCategories() { /* ... */ }
  saveCategories(categories) { /* ... */ }
  addCategory(type, category) { /* ... */ }
  updateCategory(type, id, updates) { /* ... */ }
  deleteCategory(type, id) { /* ... */ }

  // Настройки
  getSettings() { /* ... */ }
  saveSettings(settings) { /* ... */ }
  updateSetting(key, value) { /* ... */ }
}
```

#### 3.1.2. Методы DataManager

**getTransactions()**
- Возвращает массив всех транзакций
- Сортирует по дате (новые сверху)

**addTransaction(transaction)**
- Генерирует UUID для `id`
- Устанавливает `createdAt` = Date.now()
- Сохраняет в localStorage
- Возвращает созданную транзакцию

**updateTransaction(id, updates)**
- Находит транзакцию по id
- Обновляет указанные поля
- Сохраняет изменения

**deleteTransaction(id)**
- Удаляет транзакцию из массива
- Сохраняет изменения

**addCategory(type, category)**
- `type`: 'income' | 'expense'
- Проверяет уникальность id
- Добавляет в соответствующий массив
- Сохраняет изменения

**deleteCategory(type, id)**
- Проверяет, что категория не системная
- Удаляет из массива
- Сохраняет изменения

### 3.2. Модуль вычислений (Calculator)

#### 3.2.1. Класс Calculator
```javascript
class Calculator {
  constructor(dataManager) {
    this.dm = dataManager;
  }

  // Общий баланс
  getTotalBalance() {
    // Сумма всех доходов - сумма всех расходов
  }

  // Баланс за период
  getBalanceForPeriod(startDate, endDate) {
    // Фильтрует транзакции по датам
    // Возвращает { income, expense, balance }
  }

  // Баланс за текущий месяц
  getCurrentMonthBalance() {
    // startDate = первый день текущего месяца
    // endDate = последний день текущего месяца
  }

  // Статистика по категориям
  getCategoryStats(type, startDate, endDate) {
    // Возвращает массив:
    // [
    //   { categoryId, categoryName, icon, total, percentage },
    //   ...
    // ]
    // Сортирует по total (убывание)
  }

  // Помесячная статистика
  getMonthlyStats(monthsCount = 6) {
    // Возвращает массив за последние N месяцев:
    // [
    //   { month: "2026-12", income: 50000, expense: 30000 },
    //   ...
    // ]
  }

  // Топ категорий расходов
  getTopExpenseCategories(limit = 5) {
    // Возвращает топ-N категорий по сумме расходов
  }
}
```

### 3.3. Модуль UI (UIManager)

#### 3.3.1. Класс UIManager
```javascript
class UIManager {
  constructor(dataManager, calculator) {
    this.dm = dataManager;
    this.calc = calculator;
    this.currentView = 'dashboard';
    this.charts = {};
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.loadTheme();
    this.renderCurrentView();
  }

  // Навигация
  switchView(viewName) {
    this.currentView = viewName;
    this.renderCurrentView();
  }

  renderCurrentView() {
    switch(this.currentView) {
      case 'dashboard': this.renderDashboard(); break;
      case 'transactions': this.renderTransactions(); break;
      case 'categories': this.renderCategories(); break;
      case 'settings': this.renderSettings(); break;
    }
  }

  // Дашборд
  renderDashboard() {
    // 1. Отобразить общий баланс
    // 2. Отобразить итоги текущего месяца
    // 3. Отрисовать круговую диаграмму расходов
    // 4. Отрисовать столбчатую диаграмму доходов/расходов
    // 5. Показать топ-5 категорий расходов
    // 6. Показать последние 5 транзакций
  }

  // Список транзакций
  renderTransactions() {
    // 1. Отрисовать фильтры (период, тип, категория)
    // 2. Отрисовать список транзакций
    // 3. Добавить кнопки редактирования/удаления
  }

  // Управление категориями
  renderCategories() {
    // 1. Отрисовать список категорий расходов
    // 2. Отрисовать список категорий доходов
    // 3. Добавить кнопки редактирования/удаления
    // 4. Форма добавления новой категории
  }

  // Настройки
  renderSettings() {
    // 1. Выбор валюты
    // 2. Переключение темы
    // 3. Экспорт/импорт данных
    // 4. Кнопка сброса данных
  }

  // Модальные окна
  showModal(modalType, data) {
    // modalType: 'addTransaction' | 'editTransaction' | 'addCategory' | 'editCategory'
  }

  hideModal() {
    // Скрыть модальное окно
  }

  // Уведомления
  showNotification(message, type = 'success') {
    // type: 'success' | 'error' | 'info'
    // Показывает всплывающее уведомление на 3 секунды
  }

  // Графики
  renderPieChart(canvasId, data) {
    // Круговая диаграмма расходов по категориям
    // data: [{ label, value, color }, ...]
  }

  renderBarChart(canvasId, data) {
    // Столбчатая диаграмма доходов/расходов по месяцам
    // data: { labels: [], income: [], expense: [] }
  }

  destroyCharts() {
    // Уничтожить все графики перед перерисовкой
  }

  // Тема
  loadTheme() {
    const settings = this.dm.getSettings();
    document.body.classList.toggle('dark-theme', settings.theme === 'dark');
  }

  toggleTheme() {
    const settings = this.dm.getSettings();
    const newTheme = settings.theme === 'light' ? 'dark' : 'light';
    this.dm.updateSetting('theme', newTheme);
    this.loadTheme();
  }
}
```

### 3.4. Модуль экспорта/импорта (ExportImportManager)

#### 3.4.1. Класс ExportImportManager
```javascript
class ExportImportManager {
  constructor(dataManager) {
    this.dm = dataManager;
  }

  // Экспорт в JSON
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

  // Импорт из JSON
  importFromJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          
          // Валидация структуры
          if (!data.transactions || !data.categories || !data.settings) {
            throw new Error('Неверный формат файла');
          }
          
          // Сохранение данных
          this.dm.saveTransactions(data.transactions);
          this.dm.saveCategories(data.categories);
          this.dm.saveSettings(data.settings);
          
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsText(file);
    });
  }

  // Экспорт в CSV
  exportToCSV() {
    const transactions = this.dm.getTransactions();
    const categories = this.dm.getCategories();
    
    // Создать CSV с колонками:
    // Дата, Тип, Категория, Сумма, Описание
    
    const csv = this.convertToCSV(transactions, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    this.downloadFile(blob, `finance-transactions-${Date.now()}.csv`);
  }

  // Вспомогательные методы
  downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  convertToCSV(transactions, categories) {
    // Конвертация транзакций в CSV формат
  }
}
```

### 3.5. Утилиты (Utils)

```javascript
const Utils = {
  // Генерация UUID
  generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  },

  // Форматирование даты
  formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  },

  // Форматирование суммы
  formatAmount(amount, currency) {
    return `${amount.toLocaleString('ru-RU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} ${currency}`;
  },

  // Валидация транзакции
  validateTransaction(transaction) {
    const errors = [];
    
    if (!transaction.amount || transaction.amount <= 0) {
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

  // Получить начало месяца
  getStartOfMonth(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  },

  // Получить конец месяца
  getEndOfMonth(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
  },

  // Получить название месяца
  getMonthName(date) {
    return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  }
};
```

---

## 4. Структура HTML (index.html)

### 4.1. Базовая структура
```html
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Учёт личных финансов</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <!-- Навигация -->
  <nav class="main-nav">
    <button data-view="dashboard" class="nav-btn active">
      <span class="icon">📊</span>
      <span class="label">Дашборд</span>
    </button>
    <button data-view="transactions" class="nav-btn">
      <span class="icon">💳</span>
      <span class="label">Транзакции</span>
    </button>
    <button data-view="categories" class="nav-btn">
      <span class="icon">📁</span>
      <span class="label">Категории</span>
    </button>
    <button data-view="settings" class="nav-btn">
      <span class="icon">⚙️</span>
      <span class="label">Настройки</span>
    </button>
  </nav>

  <!-- Основной контент -->
  <main id="app-content">
    <!-- Динамически рендерится JavaScript -->
  </main>

  <!-- Контейнер для модальных окон -->
  <div id="modal-container"></div>

  <!-- Контейнер для уведомлений -->
  <div id="notification-container"></div>

  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <script src="script.js"></script>
</body>
</html>
```

### 4.2. Шаблоны для рендеринга

#### 4.2.1. Дашборд
```html
<div class="dashboard">
  <section class="balance-cards">
    <div class="card total-balance">
      <h3>Общий баланс</h3>
      <p class="amount" id="total-balance">0 ₽</p>
    </div>
    <div class="card month-income">
      <h3>Доходы (месяц)</h3>
      <p class="amount income" id="month-income">0 ₽</p>
    </div>
    <div class="card month-expense">
      <h3>Расходы (месяц)</h3>
      <p class="amount expense" id="month-expense">0 ₽</p>
    </div>
  </section>

  <section class="charts-section">
    <div class="chart-container">
      <h3>Расходы по категориям</h3>
      <canvas id="expense-pie-chart"></canvas>
    </div>
    <div class="chart-container">
      <h3>Доходы vs Расходы</h3>
      <canvas id="monthly-bar-chart"></canvas>
    </div>
  </section>

  <section class="top-categories">
    <h3>Топ-5 категорий расходов</h3>
    <div id="top-categories-list"></div>
  </section>

  <section class="recent-transactions">
    <h3>Последние транзакции</h3>
    <div id="recent-transactions-list"></div>
  </section>
</div>
```

#### 4.2.2. Список транзакций
```html
<div class="transactions-view">
  <div class="filters">
    <select id="filter-period">
      <option value="all">Все время</option>
      <option value="week">Неделя</option>
      <option value="month" selected>Месяц</option>
      <option value="year">Год</option>
      <option value="custom">Произвольный период</option>
    </select>
    <select id="filter-type">
      <option value="all">Все типы</option>
      <option value="income">Доходы</option>
      <option value="expense">Расходы</option>
    </select>
    <select id="filter-category">
      <option value="all">Все категории</option>
      <!-- Динамически заполняется -->
    </select>
    <button id="add-transaction-btn" class="btn-primary">
      + Добавить транзакцию
    </button>
  </div>

  <div id="transactions-list" class="transactions-list">
    <!-- Динамически рендерится -->
  </div>
</div>
```

#### 4.2.3. Управление категориями
```html
<div class="categories-view">
  <section class="expense-categories">
    <h3>Категории расходов</h3>
    <div id="expense-categories-list"></div>
    <button id="add-expense-category-btn" class="btn-secondary">
      + Добавить категорию
    </button>
  </section>

  <section class="income-categories">
    <h3>Категории доходов</h3>
    <div id="income-categories-list"></div>
    <button id="add-income-category-btn" class="btn-secondary">
      + Добавить категорию
    </button>
  </section>
</div>
```

#### 4.2.4. Настройки
```html
<div class="settings-view">
  <section class="setting-group">
    <h3>Валюта</h3>
    <select id="currency-select">
      <option value="₽">Рубль (₽)</option>
      <option value="$">Доллар ($)</option>
      <option value="€">Евро (€)</option>
      <option value="₴">Гривна (₴)</option>
    </select>
  </section>

  <section class="setting-group">
    <h3>Тема оформления</h3>
    <button id="theme-toggle-btn" class="btn-secondary">
      Переключить тему
    </button>
  </section>

  <section class="setting-group">
    <h3>Данные</h3>
    <button id="export-json-btn" class="btn-secondary">
      Экспорт в JSON
    </button>
    <button id="export-csv-btn" class="btn-secondary">
      Экспорт в CSV
    </button>
    <label for="import-json-input" class="btn-secondary">
      Импорт из JSON
    </label>
    <input type="file" id="import-json-input" accept=".json" hidden>
  </section>

  <section class="setting-group danger-zone">
    <h3>Опасная зона</h3>
    <button id="reset-data-btn" class="btn-danger">
      Сбросить все данные
    </button>
  </section>
</div>
```

### 4.3. Модальные окна

#### 4.3.1. Добавление/редактирование транзакции
```html
<div class="modal">
  <div class="modal-content">
    <div class="modal-header">
      <h2>Добавить транзакцию</h2>
      <button class="close-modal">&times;</button>
    </div>
    <form id="transaction-form">
      <div class="form-group">
        <label>Тип</label>
        <div class="type-selector">
          <button type="button" data-type="expense" class="type-btn active">Расход</button>
          <button type="button" data-type="income" class="type-btn">Доход</button>
        </div>
      </div>
      <div class="form-group">
        <label for="transaction-amount">Сумма</label>
        <input type="number" id="transaction-amount" step="0.01" min="0.01" required>
      </div>
      <div class="form-group">
        <label for="transaction-category">Категория</label>
        <select id="transaction-category" required>
          <!-- Динамически заполняется -->
        </select>
      </div>
      <div class="form-group">
        <label for="transaction-date">Дата</label>
        <input type="date" id="transaction-date" required>
      </div>
      <div class="form-group">
        <label for="transaction-description">Описание</label>
        <input type="text" id="transaction-description" maxlength="100">
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary cancel-btn">Отмена</button>
        <button type="submit" class="btn-primary">Сохранить</button>
      </div>
    </form>
  </div>
</div>
```

#### 4.3.2. Добавление/редактирование категории
```html
<div class="modal">
  <div class="modal-content">
    <div class="modal-header">
      <h2>Добавить категорию</h2>
      <button class="close-modal">&times;</button>
    </div>
    <form id="category-form">
      <div class="form-group">
        <label for="category-name">Название</label>
        <input type="text" id="category-name" required maxlength="50">
      </div>
      <div class="form-group">
        <label for="category-icon">Иконка (эмодзи)</label>
        <input type="text" id="category-icon" maxlength="2" placeholder="📦">
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary cancel-btn">Отмена</button>
        <button type="submit" class="btn-primary">Сохранить</button>
      </div>
    </form>
  </div>
</div>
```

---

## 5. Стили (styles.css)

### 5.1. CSS-переменные (темы)
```css
:root {
  /* Светлая тема */
  --bg-primary: #ffffff;
  --bg-secondary: #f5f5f5;
  --bg-tertiary: #e0e0e0;
  --text-primary: #212121;
  --text-secondary: #757575;
  --border-color: #e0e0e0;
  --shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  
  /* Акцентные цвета */
  --color-income: #4caf50;
  --color-expense: #f44336;
  --color-primary: #2196f3;
  --color-primary-hover: #1976d2;
  --color-danger: #f44336;
  
  /* Размеры */
  --nav-height: 60px;
  --border-radius: 8px;
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
}

body.dark-theme {
  --bg-primary: #121212;
  --bg-secondary: #1e1e1e;
  --bg-tertiary: #2c2c2c;
  --text-primary: #ffffff;
  --text-secondary: #b0b0b0;
  --border-color: #333333;
  --shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
}
```

### 5.2. Базовые стили
```css
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background-color: var(--bg-primary);
  color: var(--text-primary);
  line-height: 1.6;
  transition: background-color 0.3s, color 0.3s;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--spacing-md);
}
```

### 5.3. Навигация
```css
.main-nav {
  display: flex;
  justify-content: space-around;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  position: sticky;
  top: 0;
  z-index: 100;
  height: var(--nav-height);
}

.nav-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: var(--spacing-sm);
  transition: color 0.2s;
  flex: 1;
}

.nav-btn:hover {
  color: var(--text-primary);
}

.nav-btn.active {
  color: var(--color-primary);
}

.nav-btn .icon {
  font-size: 24px;
  margin-bottom: var(--spacing-xs);
}

.nav-btn .label {
  font-size: 12px;
}
```

### 5.4. Карточки
```css
.card {
  background-color: var(--bg-secondary);
  border-radius: var(--border-radius);
  padding: var(--spacing-lg);
  box-shadow: var(--shadow);
}

.balance-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: var(--spacing-md);
  margin-bottom: var(--spacing-xl);
}

.card h3 {
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: var(--spacing-sm);
}

.card .amount {
  font-size: 32px;
  font-weight: bold;
}

.card .amount.income {
  color: var(--color-income);
}

.card .amount.expense {
  color: var(--color-expense);
}
```

### 5.5. Графики
```css
.charts-section {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: var(--spacing-lg);
  margin-bottom: var(--spacing-xl);
}

.chart-container {
  background-color: var(--bg-secondary);
  border-radius: var(--border-radius);
  padding: var(--spacing-lg);
  box-shadow: var(--shadow);
}

.chart-container h3 {
  margin-bottom: var(--spacing-md);
}

.chart-container canvas {
  max-height: 300px;
}
```

### 5.6. Списки транзакций
```css
.transactions-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.transaction-item {
  display: flex;
  align-items: center;
  background-color: var(--bg-secondary);
  border-radius: var(--border-radius);
  padding: var(--spacing-md);
  box-shadow: var(--shadow);
  transition: transform 0.2s;
}

.transaction-item:hover {
  transform: translateY(-2px);
}

.transaction-icon {
  font-size: 32px;
  margin-right: var(--spacing-md);
}

.transaction-info {
  flex: 1;
}

.transaction-category {
  font-weight: 600;
  margin-bottom: var(--spacing-xs);
}

.transaction-description {
  font-size: 14px;
  color: var(--text-secondary);
}

.transaction-amount {
  font-size: 18px;
  font-weight: bold;
  margin-right: var(--spacing-md);
}

.transaction-amount.income {
  color: var(--color-income);
}

.transaction-amount.expense {
  color: var(--color-expense);
}

.transaction-actions {
  display: flex;
  gap: var(--spacing-sm);
}
```

### 5.7. Кнопки
```css
.btn-primary, .btn-secondary, .btn-danger {
  padding: var(--spacing-sm) var(--spacing-lg);
  border: none;
  border-radius: var(--border-radius);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s, transform 0.1s;
}

.btn-primary {
  background-color: var(--color-primary);
  color: white;
}

.btn-primary:hover {
  background-color: var(--color-primary-hover);
}

.btn-secondary {
  background-color: var(--bg-tertiary);
  color: var(--text-primary);
}

.btn-secondary:hover {
  background-color: var(--border-color);
}

.btn-danger {
  background-color: var(--color-danger);
  color: white;
}

.btn-danger:hover {
  background-color: #d32f2f;
}

.btn-primary:active, .btn-secondary:active, .btn-danger:active {
  transform: scale(0.98);
}
```

### 5.8. Формы
```css
.form-group {
  margin-bottom: var(--spacing-md);
}

.form-group label {
  display: block;
  margin-bottom: var(--spacing-xs);
  font-weight: 600;
}

.form-group input,
.form-group select {
  width: 100%;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-color);
  border-radius: var(--border-radius);
  background-color: var(--bg-primary);
  color: var(--text-primary);
  font-size: 14px;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: var(--color-primary);
}

.type-selector {
  display: flex;
  gap: var(--spacing-sm);
}

.type-btn {
  flex: 1;
  padding: var(--spacing-sm);
  border: 2px solid var(--border-color);
  border-radius: var(--border-radius);
  background-color: var(--bg-primary);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.type-btn.active {
  border-color: var(--color-primary);
  background-color: var(--color-primary);
  color: white;
}

.form-actions {
  display: flex;
  gap: var(--spacing-sm);
  justify-content: flex-end;
  margin-top: var(--spacing-lg);
}
```

### 5.9. Модальные окна
```css
.modal {
  display: none;
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  z-index: 1000;
  align-items: center;
  justify-content: center;
}

.modal.active {
  display: flex;
}

.modal-content {
  background-color: var(--bg-primary);
  border-radius: var(--border-radius);
  max-width: 500px;
  width: 90%;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-lg);
  border-bottom: 1px solid var(--border-color);
}

.modal-header h2 {
  font-size: 20px;
}

.close-modal {
  background: none;
  border: none;
  font-size: 28px;
  color: var(--text-secondary);
  cursor: pointer;
  line-height: 1;
}

.close-modal:hover {
  color: var(--text-primary);
}
```

### 5.10. Уведомления
```css
#notification-container {
  position: fixed;
  top: var(--spacing-lg);
  right: var(--spacing-lg);
  z-index: 2000;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.notification {
  background-color: var(--bg-secondary);
  border-radius: var(--border-radius);
  padding: var(--spacing-md);
  box-shadow: var(--shadow);
  min-width: 250px;
  animation: slideIn 0.3s ease-out;
}

.notification.success {
  border-left: 4px solid var(--color-income);
}

.notification.error {
  border-left: 4px solid var(--color-expense);
}

.notification.info {
  border-left: 4px solid var(--color-primary);
}

@keyframes slideIn {
  from {
    transform: translateX(400px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
```

### 5.11. Адаптивность
```css
/* Планшет */
@media (max-width: 768px) {
  .balance-cards {
    grid-template-columns: 1fr;
  }
  
  .charts-section {
    grid-template-columns: 1fr;
  }
  
  .filters {
    flex-direction: column;
  }
  
  .filters select,
  .filters button {
    width: 100%;
  }
}

/* Мобильный */
@media (max-width: 480px) {
  .nav-btn .label {
    display: none;
  }
  
  .nav-btn .icon {
    font-size: 28px;
  }
  
  .transaction-item {
    flex-wrap: wrap;
  }
  
  .transaction-amount {
    width: 100%;
    text-align: right;
    margin-top: var(--spacing-sm);
  }
  
  .card .amount {
    font-size: 24px;
  }
}
```

### 5.12. Утилитарные классы
```css
.hidden {
  display: none !important;
}

.text-center {
  text-align: center;
}

.text-income {
  color: var(--color-income);
}

.text-expense {
  color: var(--color-expense);
}

.mt-1 { margin-top: var(--spacing-sm); }
.mt-2 { margin-top: var(--spacing-md); }
.mt-3 { margin-top: var(--spacing-lg); }

.mb-1 { margin-bottom: var(--spacing-sm); }
.mb-2 { margin-bottom: var(--spacing-md); }
.mb-3 { margin-bottom: var(--spacing-lg); }
```

---

## 6. Инициализация приложения (script.js)

```javascript
// Глобальные экземпляры
let dataManager;
let calculator;
let uiManager;
let exportImportManager;

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
  // Создание экземпляров
  dataManager = new DataManager();
  calculator = new Calculator(dataManager);
  uiManager = new UIManager(dataManager, calculator);
  exportImportManager = new ExportImportManager(dataManager);
  
  console.log('Приложение инициализировано');
});
```

---

## 7. Обработчики событий

### 7.1. Навигация
```javascript
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const view = e.currentTarget.dataset.view;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    e.currentTarget.classList.add('active');
    uiManager.switchView(view);
  });
});
```

### 7.2. Добавление транзакции
```javascript
document.getElementById('add-transaction-btn').addEventListener('click', () => {
  uiManager.showModal('addTransaction');
});

document.getElementById('transaction-form').addEventListener('submit', (e) => {
  e.preventDefault();
  
  const formData = new FormData(e.target);
  const transaction = {
    type: document.querySelector('.type-btn.active').dataset.type,
    amount: parseFloat(formData.get('amount')),
    categoryId: formData.get('category'),
    date: formData.get('date'),
    description: formData.get('description') || ''
  };
  
  const errors = Utils.validateTransaction(transaction);
  if (errors.length > 0) {
    uiManager.showNotification(errors.join(', '), 'error');
    return;
  }
  
  dataManager.addTransaction(transaction);
  uiManager.hideModal();
  uiManager.renderCurrentView();
  uiManager.showNotification('Транзакция добавлена', 'success');
});
```

### 7.3. Удаление транзакции
```javascript
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('delete-transaction-btn')) {
    const id = e.target.dataset.id;
    if (confirm('Удалить транзакцию?')) {
      dataManager.deleteTransaction(id);
      uiManager.renderCurrentView();
      uiManager.showNotification('Транзакция удалена', 'success');
    }
  }
});
```

### 7.4. Экспорт/Импорт
```javascript
document.getElementById('export-json-btn').addEventListener('click', () => {
  exportImportManager.exportToJSON();
  uiManager.showNotification('Данные экспортированы', 'success');
});

document.getElementById('export-csv-btn').addEventListener('click', () => {
  exportImportManager.exportToCSV();
  uiManager.showNotification('Данные экспортированы в CSV', 'success');
});

document.getElementById('import-json-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    await exportImportManager.importFromJSON(file);
    uiManager.renderCurrentView();
    uiManager.showNotification('Данные импортированы', 'success');
  } catch (error) {
    uiManager.showNotification('Ошибка импорта: ' + error.message, 'error');
  }
});
```

### 7.5. Сброс данных
```javascript
document.getElementById('reset-data-btn').addEventListener('click', () => {
  if (confirm('Вы уверены? Все данные будут удалены безвозвратно!')) {
    localStorage.clear();
    location.reload();
  }
});
```

### 7.6. Переключение темы
```javascript
document.getElementById('theme-toggle-btn').addEventListener('click', () => {
  uiManager.toggleTheme();
});
```

---

## 8. Требования к реализации

### 8.1. Обязательные функции
1. ✅ Добавление/редактирование/удаление транзакций
2. ✅ Добавление/редактирование/удаление категорий
3. ✅ Подсчёт баланса (общий и за период)
4. ✅ Фильтрация транзакций по периоду, типу, категории
5. ✅ Круговая диаграмма расходов по категориям
6. ✅ Столбчатая диаграмма доходов/расходов по месяцам
7. ✅ Топ-5 категорий расходов
8. ✅ Экспорт/импорт JSON
9. ✅ Экспорт CSV
10. ✅ Переключение темы (светлая/тёмная)
11. ✅ Выбор валюты
12. ✅ Сохранение в localStorage
13. ✅ Адаптивный дизайн

### 8.2. Валидация данных
- Сумма > 0
- Категория обязательна
- Дата обязательна
- Уникальность ID категорий
- Нельзя удалить системные категории

### 8.3. Обработка ошибок
- Все операции с localStorage обернуть в try-catch
- Показывать уведомления об ошибках пользователю
- Валидировать импортируемые данные

### 8.4. Производительность
- Использовать делегирование событий для динамических элементов
- Уничтожать графики перед перерисовкой
- Кэшировать вычисления где возможно

---

## 9. Тестовые сценарии

### 9.1. Базовый сценарий
1. Запустить приложение
2. Добавить транзакцию расхода: 1500 ₽, Продукты, сегодня
3. Добавить транзакцию дохода: 50000 ₽, Зарплата, сегодня
4. Проверить, что баланс = 48500 ₽
5. Удалить транзакцию расхода
6. Проверить, что баланс = 50000 ₽

### 9.2. Сценарий с категориями
1. Добавить свою категорию расхода "Кофе" ☕
2. Добавить транзакцию с этой категорией
3. Удалить свою категорию
4. Проверить, что транзакция всё ещё отображается (с ID категории)

### 9.3. Сценарий экспорта/импорта
1. Добавить несколько транзакций
2. Экспортировать в JSON
3. Сбросить данные
4. Импортировать JSON
5. Проверить, что все данные восстановлены

---

## 10. Дополнительные рекомендации

### 10.1. UX-улучшения
- Показывать пустые состояния с подсказками
- Добавлять анимации переходов (150-250мс)
- Использовать иконки для кнопок действий
- Подтверждать деструктивные действия

### 10.2. Доступность (a11y)
- Все интерактивные элементы должны быть доступны с клавиатуры
- Использовать ARIA-атрибуты для скринридеров
- Обеспечить достаточный контраст цветов
- Поддержка навигации Tab

### 10.3. Безопасность
- Санитизация пользовательского ввода
- Валидация данных перед сохранением
- Защита от XSS при отображении данных

---

## 11. Чек-лист готовности к разработке

- [ ] Создана структура проекта (3 файла)
- [ ] Настроены CSS-переменные для тем
- [ ] Реализован DataManager с localStorage
- [ ] Реализован Calculator для вычислений
- [ ] Реализован UIManager для рендеринга
- [ ] Реализован ExportImportManager
- [ ] Добавлены утилиты (Utils)
- [ ] Создана базовая HTML-структура
- [ ] Реализована навигация между views
- [ ] Реализованы модальные окна
- [ ] Реализованы уведомления
- [ ] Подключен Chart.js
- [ ] Реализованы графики (pie + bar)
- [ ] Реализован экспорт/импорт
- [ ] Добавлена адаптивность
- [ ] Протестированы все сценарии
- [ ] Проверена доступность (a11y)
- [ ] Проверена работа в разных браузерах

---

**Версия спецификации:** 1.0  
**Дата создания:** 2026-12-14  
**Статус:** Готова к передаче в разработку