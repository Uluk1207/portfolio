# PortfolioHub — Электронное портфолио студентов

Полноценная веб-платформа для создания, хранения и управления портфолио студентов.

## Технологии
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Node.js + Express.js
- **База данных**: SQLite (sql.js — pure JavaScript, без нативных модулей)

## Установка и запуск

```bash
# 1. Установить зависимости
npm install

# 2. Запустить сервер
npm start
```

Сервер запустится на http://localhost:3000

## Аккаунты по умолчанию

| Роль | Email | Пароль |
|------|-------|--------|
| Администратор | admin@portfolio.ru | admin123 |

## Структура проекта

```
portfolio-app/
├── server.js              # Главный сервер
├── db.js                  # База данных (SQLite/sql.js)
├── middleware/
│   └── auth.js            # JWT авторизация
├── routes/
│   ├── auth.js            # Регистрация/вход
│   ├── portfolio.js       # CRUD портфолио
│   └── admin.js           # Административные функции
└── public/
    ├── index.html         # Главная страница
    ├── css/style.css      # Стили (светлая/тёмная тема)
    ├── js/utils.js        # Общие утилиты
    └── pages/
        ├── login.html     # Страница входа
        ├── register.html  # Регистрация
        ├── dashboard.html # Личный кабинет студента
        └── admin.html     # Административная панель
```

## API эндпоинты

### Авторизация
- `POST /api/auth/register` — Регистрация
- `POST /api/auth/login` — Вход
- `POST /api/auth/reset-password` — Сброс пароля

### Портфолио (требует авторизации)
- `GET /api/portfolio/me` — Получить своё портфолио
- `PUT /api/portfolio/profile` — Обновить профиль
- `POST /api/portfolio/education` — Добавить образование
- `DELETE /api/portfolio/education/:id` — Удалить
- `POST /api/portfolio/skills` — Добавить навык
- `DELETE /api/portfolio/skills/:id` — Удалить
- `POST /api/portfolio/projects` — Добавить проект
- `DELETE /api/portfolio/projects/:id` — Удалить
- `POST /api/portfolio/achievements` — Добавить достижение
- `POST /api/portfolio/experience` — Добавить опыт
- `POST /api/portfolio/submit` — Отправить на проверку
- `GET /api/portfolio/public/:userId` — Публичный профиль

### Администратор (требует роли admin)
- `GET /api/admin/stats` — Статистика
- `GET /api/admin/users` — Все пользователи
- `POST /api/admin/users` — Создать пользователя
- `PUT /api/admin/users/:id` — Изменить пользователя
- `DELETE /api/admin/users/:id` — Удалить пользователя
- `GET /api/admin/portfolios` — Все портфолио
- `POST /api/admin/portfolios/:id/verify` — Подтвердить/отклонить

## Функционал

### Студент
- Регистрация и вход с JWT токеном
- Личный кабинет с 6 разделами:
  - О себе (имя, город, биография, контакты, соцсети)
  - Образование (вуз, специальность, курс, годы)
  - Навыки (с уровнем и категориями)
  - Проекты (с описанием, технологиями, ссылкой)
  - Достижения (сертификаты, дипломы, награды)
  - Практика/Опыт (стажировки, практика)
- Отправка портфолио на проверку
- Индикатор заполненности портфолио
- Светлая/тёмная тема

### Администратор
- Просмотр статистики (студенты, проекты, проверки)
- Управление пользователями (создание, блокировка, удаление)
- Поиск пользователей
- Проверка и подтверждение/отклонение портфолио
- Фильтрация по статусу портфолио
