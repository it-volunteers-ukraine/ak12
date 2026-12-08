# Runbook AK-12

Єдиний операційний довідник для команди розробки та операторів проєкту.

## 1. Профілі запуску

| Профіль | База даних | Сховище/інфраструктура | Команда |
| --- | --- | --- | --- |
| `dev` | Supabase | Cloudinary | `npm run dev` або `podman compose --profile dev up dev` |
| `prod` (Compose) | Локальний PostgreSQL 17 | Сховище з `.env` або локальний MinIO | `podman compose up --build prod` |
| `local-storage` | — | Локальний MinIO для тестування | `podman compose --profile local-storage up -d minio minio-init` |

Compose призначений для локального тестування змін. Сервіс `prod` запускає production build застосунку, але не означає production-розгортання: Compose також може запускати локальну БД і тестовий MinIO. У production збирайте/запускайте застосунок через `Dockerfile` окремо від вручну налаштованих PostgreSQL і MinIO (або іншого storage-провайдера). Не використовуйте локальні Compose credentials у production. `.env.example` орієнтований на dev (Supabase + Cloudinary); локальний Compose `prod` перемикає БД на PostgreSQL, а для тестування з локальним MinIO окремо встановіть `STORAGE_CLIENT=minio`.

## 2. Вимоги

- Node.js 24 LTS;
- npm;
- Podman Desktop або Docker Desktop для контейнерного запуску;
- доступ до Supabase, Cloudinary, MinIO і PostgreSQL-реквізитів.

Перевірка:

```bash
node --version
npm --version
podman --version
podman compose version
```

Docker Compose використовується аналогічно: замініть `podman compose` на `docker compose`.

## 3. Отримання проєкту та залежності

```bash
git clone <repository-url>
cd ak12
npm ci
```

`npm ci` використовує `package-lock.json` і призначений для відтворюваного встановлення. `npm install` використовуйте під час оновлення залежностей.

## 4. Налаштування `.env`

Створіть локальний файл на основі шаблону:

```bash
cp .env.example .env
```

У Windows скопіюйте `.env.example` у `.env` через Провідник або PowerShell.

Файл `.env` не можна комітити. У Compose він передається локальному сервісу застосунку через `env_file`; сам файл не копіюється в Docker-образ. Параметри production-середовища передавайте контейнеру під час запуску. Сервіс `database` у Compose отримує параметри локальної PostgreSQL, `CLOUDINARY_CLOUD_NAME` для підстановки в seed і прапорець `SEED_SAMPLE_DATA`.

### PostgreSQL

| Змінна | Призначення |
| --- | --- |
| `POSTGRES_HOST` | Хост PostgreSQL; у локальному Compose-сервісі `prod` встановлюється як `database`. |
| `POSTGRES_PORT` | Порт, зазвичай `5432`. |
| `POSTGRES_USER` | Користувач БД. |
| `POSTGRES_PASSWORD` | Пароль користувача БД. |
| `POSTGRES_DB` | Назва БД, зазвичай `ak12`. |
| `DB_CLIENT` | `supabase` для dev або `postgres` при підключенні до PostgreSQL; локальний Compose `prod` встановлює `postgres`. |

### Supabase — dev

| Змінна | Призначення |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL Supabase-проєкту. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | Публічний ключ. |
| `SUPABASE_SERVICE_ROLE_KEY` | Серверний service-role ключ; не публікувати. |

### Cloudinary — dev-середовище

| Змінна | Призначення |
| --- | --- |
| `CLOUDINARY_CLOUD_NAME` | Cloud name. |
| `CLOUDINARY_API_KEY` | API key. |
| `CLOUDINARY_API_SECRET` | API secret. |
| `CLOUDINARY_MEDIA_FOLDER` | Папка для зображень. |

### Storage provider

| Змінна | Призначення |
| --- | --- |
| `STORAGE_ENDPOINT` | URL S3-сумісного endpoint для app; наприклад `http://minio:9000` у Compose-мережі. |
| `STORAGE_ACCESS_KEY` | Access key обраного провайдера. |
| `STORAGE_SECRET_KEY` | Secret key обраного провайдера. |
| `STORAGE_BUCKET` | Назва bucket. |
| `STORAGE_MEDIA_FOLDER` | Папка для медіа у bucket. |
| `STORAGE_CLIENT` | `minio` для S3-сумісного endpoint або `cloudinary`. |

Значення зі `STORAGE_*` у `.env` передаються застосунку без перевизначення з боку Compose. `.env.example` обирає Cloudinary для dev. Для локального MinIO задайте `STORAGE_CLIENT=minio`, `STORAGE_ENDPOINT=http://minio:9000`, `STORAGE_ACCESS_KEY=minioadmin` і `STORAGE_SECRET_KEY=minioadmin` у `.env` (або власні однакові ключі для MinIO й app), а тоді запустіть профіль `local-storage`. Ці стандартні ключі — лише для локального тестування. Без профілю застосунок використовує налаштований зовнішній endpoint або Cloudinary.

Локальний MinIO публікує API й консоль лише на `127.0.0.1` та створює bucket через `minio-init`. Образ MinIO зафіксовано за digest; перевірте його походження перед використанням поза локальним тестуванням.

### SMTP (відправка пошти)

| Змінна | Призначення |
| --- | --- |
| `SMTP_HOST` | Хост SMTP-сервера (напр., `smtp.example.com`). |
| `SMTP_PORT` | Порт SMTP-сервера, зазвичай `587` (STARTTLS) або `465` (TLS). |
| `SMTP_USER` | Користувач / логін для авторизації на SMTP-сервері. |
| `SMTP_PASSWORD` | Пароль або app password для SMTP-сервера. |
| `SMTP_TO` | Email отримувача сповіщень із форми зворотного зв'язку. |
| `SMTP_SECURE` | `true` для TLS (порт 465) або `false` для STARTTLS / без SSL (порт 587). |

### Адмін-панель

| Змінна | Призначення |
| --- | --- |
| `ADMIN_EMAIL` | Email адміністратора. |
| `ADMIN_PASSWORD_HASH` | bcrypt-хеш пароля. |
| `ADMIN_2FA_SECRET` | TOTP-секрет. |
| `SESSION_SECRET_KEY` | HMAC-ключ сесій, мінімум 32 символи. |

Bcrypt-хеш із `$` записуйте як literal у single quotes:

```env
ADMIN_PASSWORD_HASH='$2b$10$...'
```

Генерація ключа сесій:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Генерація bcrypt-хешу:

```bash
node -e "require('bcryptjs').hash('ВСТАВТЕ_ПАРОЛЬ', 10).then(console.log)"
```

## 5. Локальна розробка

Для dev у `.env` встановіть:

```env
DB_CLIENT=supabase
```

Запуск:

```bash
npm run dev
```

Сайт буде доступний на <http://localhost:3000>.

Якщо потрібно розробляти з локальним PostgreSQL:

```env
DB_CLIENT=postgres
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
```

## 6. Локальне integration-тестування через Compose

Запуск у foreground:

```bash
podman compose up --build prod
```

Фоновий запуск:

```bash
podman compose up -d --build prod
podman compose ps
```

Ця команда запускає локальні `database` і `prod` контейнери для тестування. Сервіс `prod` будується з production Dockerfile, але стек не є production-розгортанням. Щоб перевірити застосунок із локальним MinIO, спочатку запустіть:

```bash
podman compose --profile local-storage up -d minio minio-init
```

Для цього задайте `STORAGE_CLIENT=minio`, `STORAGE_ENDPOINT=http://minio:9000`, bucket та однакові локальні ключі в `.env`. Дочекайтеся успішного завершення `minio-init` перед запуском `prod`. Перевірка логів:

```bash
podman compose logs -f prod
podman compose logs -f database
podman compose logs -f minio
```

Після зміни `.env` пересоздайте контейнер:

```bash
podman compose up -d --force-recreate prod
```

Після зміни коду або залежностей використовуйте `--build`.

Перевірка наявності секрету без його виведення:

```bash
podman compose exec prod sh -c 'test -n "$ADMIN_PASSWORD_HASH" && echo "hash is set" || echo "hash is missing"'
```

Перевіряйте саме `prod`, а не `database`.

Зупинка без видалення даних:

```bash
podman compose down
```

Не запускайте `down -v` без погодження: команда видаляє volumes, зокрема `postgres_data`.

## 7. База даних

Локальна PostgreSQL у Compose використовує volume `postgres_data`. Скрипти з `postgres-init/` виконуються автоматично лише під час першого створення порожнього data directory.

Перевірка:

```bash
podman compose ps database
podman compose logs database
```

Схема:

- `postgres-init/01-init.sql` — основна схема;
- `postgres-init/02-seed-data.sql.template` — початковий контент сайту та опційні приклади вакансій і підрозділів;
- `postgres-init/02-seed-data.sh` — підставляє назву Cloudinary cloud і завантажує шаблон через `psql`.

Compose передає `CLOUDINARY_CLOUD_NAME` у локальний контейнер PostgreSQL. Seed запускається і без цієї змінної: Cloudinary-посилання на зображення в початковому контенті прибираються, а тексти й інші поля зберігаються. Якщо змінну задано, назва Cloudinary підставляється в посилання. `.env.example` вмикає демонстраційні вакансії та підрозділи через `SEED_SAMPLE_DATA=true`; встановіть `false`, якщо не хочете додавати їх під час першої ініціалізації бази. Якщо змінну не задано, Compose використовує `false`. Ініціалізаційні скрипти не запускаються повторно для вже створеного PostgreSQL volume.

Зміна SQL-файла не мігрує вже існуючу базу автоматично. Для робочої бази потрібні погоджені міграції або окреме ручне виконання SQL.

Для production окремо запустіть образ застосунку, зібраний із `Dockerfile`, і передайте йому runtime-конфігурацію для вручну налаштованих PostgreSQL і MinIO/S3. Compose та його локальні volumes/credentials для production не використовуються.

Для окремо встановленого локального PostgreSQL:

```bash
psql -h localhost -U <user> -d <database> -f postgres-init/01-init.sql
```

## 8. Адмін-панель і 2FA

Адмін-панель: `/management-console-12ak/`.

Вхід має два етапи:

1. `ADMIN_EMAIL` і звичайний пароль, перевірений проти `ADMIN_PASSWORD_HASH`;
2. шестизначний TOTP-код із застосунку-аутентифікатора.

Генерація TOTP-секрету:

```bash
node -e "console.log(require('otplib').generateSecret())"
```

Додайте результат у `.env` як `ADMIN_2FA_SECRET`. QR-код містить цей самий секрет, тому його потрібно зберігати так само захищено, як `.env`.

Правила безпеки:

- не комітити `.env`, QR-коди, API keys, service-role keys і session keys;
- не логувати паролі, хеші, TOTP-коди, токени, cookies або form payload-и;
- після компрометації замінити відповідний секрет;
- не передавати секрети в issue, pull request або командний чат.

## 9. Команди перевірки

```bash
npm run lint
npm test -- --runInBand
npm run build
```

Production-запуск без контейнера:

```bash
npm run build
npm run start:prod
```

## 10. Troubleshooting

### Змінна середовища порожня

1. Переконайтеся, що рядок у `.env` не закоментований.
2. Для bcrypt використовуйте `ADMIN_PASSWORD_HASH='$2b$10$...'`.
3. Перевірте `prod` через `podman compose exec`, а не PostgreSQL-контейнер.
4. Пересоздайте контейнер через `--force-recreate`.
5. Не вбудовуйте server secrets у `next.config` або build-time код: вони читаються Node-процесом під час запуску.

### PostgreSQL недоступний

- у контейнері хост має бути `database`, не `localhost`;
- перевірте `podman compose ps` і healthcheck;
- перегляньте `podman compose logs database`;
- звірте `POSTGRES_USER`, `POSTGRES_PASSWORD` і `POSTGRES_DB`.

### Не працює адмін-вхід

- перевірте `ADMIN_EMAIL`;
- переконайтеся, що bcrypt-хеш створений саме для введеного пароля;
- перевірте `SESSION_SECRET_KEY` довжиною щонайменше 32 символи;
- перевірте час на сервері й телефоні для TOTP;
- перегляньте логи `prod`, не розкриваючи секрети.

### Не працює завантаження зображень

Для dev перевірте Cloudinary-змінні. Для prod перевірте endpoint, клієнт і облікові дані обраного storage-провайдера; вбудований MinIO запускається лише через профіль `local-storage`.

### Не надсилаються листи (SMTP)

Перевірте наявність та коректність змінних `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` і `SMTP_TO` у `.env`. Переконайтеся, що `SMTP_SECURE` відповідає порту (`true` для 465, `false` для 587) та що поштовий провайдер дозволяє надсилання з вказаними обліковими даними.
