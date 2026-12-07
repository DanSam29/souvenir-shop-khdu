# Розгортання на Render.com

Керівництво з розгортання інтернет-магазину сувенірної продукції ХДУ на платформі **Render.com**. Містить **фактичний стан** продакшену (аудит 07.12.2026), опис сервісів, змінних середовища, доменів, SSL та інтеграції з CI/CD.

> Пов'язані матеріали: [development-plan.md](../planning/development-plan.md) (Етап 16.5), `docs/diagrams/rendered/deployment-diagram-infrastructure.png`, workflow `.github/workflows/ci-cd.yml`.

---

## 1. Фактичний стан (аудит 07.12.2026)

Отримано через Render REST API та живими запитами до продакшену.

| Сервіс | ID | Тип | URL | Dockerfile | Статус |
|--------|-----|-----|-----|-----------|--------|
| `souvenir-shop-backend` | `srv-d85kqljtqb8s73bqh6tg` | Web Service (Docker) | https://souvenir-shop-backend.onrender.com | `src/backend/Dockerfile` | live |
| `souvenir-shop-frontend` | `srv-d85lp7ti849s738atn3g` | Web Service (Docker) | https://souvenir-shop-frontend.onrender.com | `src/frontend/Dockerfile` | live |

Спільні параметри: регіон **Frankfurt**, план **free**, гілка `main`, **auto-deploy = ON**, репозиторій `github.com/DanSam29/souvenir-shop-khdu`. Власник: workspace «My Workspace».

**Живі перевірки (07.12.2026):**
- Frontend `/` → `200` (віддає зібраний React-бандл).
- Backend `/health` → `200`, тіло `Healthy`.
- Backend `/api/products` → `200` з реальними даними (БД підключена й засіяна).
- CORS: `access-control-allow-origin: https://souvenir-shop-frontend.onrender.com` (preflight `204`) — зв'язок frontend→backend працює.
- SPA deep-link `/cart` → `200`.
- `/swagger` → `404` (вимкнено в Production — очікувано).

> ⚠️ Адреси `khdu-eshop.onrender.com` / `api.khdu-eshop.onrender.com`, задокументовані раніше (курсова), **застарілі** — цих сервісів більше немає.

---

## 2. Архітектура на Render

- **Frontend** — Web Service (Docker, `nginx:stable-alpine`, SPA-роутинг через `nginx.conf`). **Не** Static Site.
- **Backend** — Web Service (Docker, `mcr.microsoft.com/dotnet/aspnet:8.0`, non-root користувач `app`); застосунок сам застосовує міграції EF Core та seed на старті.
- **База даних** — зовнішня керована MySQL (не на Render; за поточними ознаками — Aiven Cloud). Підтвердити наявність автобекапів.
- **MinIO** — на Render **не розгорнуто**. Файли користувачів зберігаються локально в образі (на free-плані файлова система ефемерна — завантажені файли втрачаються при редеплої).

---

## 3. Сервіси Render

### 3.1. Backend (Web Service, Docker)

- **Type:** Web Service → Деплой з Dockerfile (`src/backend/Dockerfile`) або з образу Docker Hub.
- **Runtime:** Docker; контейнер слухає `8080`.
- **Health Check Path:** **має бути `/health`** (наразі **не задано** — див. розділ 7).
  Ендпоінт реалізовано в [Program.cs](../../src/backend/Program.cs): `builder.Services.AddHealthChecks()` + `app.MapHealthChecks("/health")`.
- **Auto-deploy:** `On` (Render збирає й деплоїть на push у `main`).

### 3.2. Frontend (Web Service, Docker)

- **Type:** Web Service → Dockerfile (`src/frontend/Dockerfile`).
- **Server:** `nginx:stable-alpine` + `nginx.conf` (SPA: `try_files $uri $uri/ /index.html;`).
- **Build-arg `REACT_APP_API_URL`** вбудовується у бандл на етапі збірки (create-react-app). Поточний продакшн-бандл вказує на `https://souvenir-shop-backend.onrender.com/api`.
- **Auto-deploy:** `On`.

---

## 4. Змінні середовища Backend

Задаються у **Environment** сервісу. Подвійне підкреслення `__` відповідає вкладеному рівню JSON (джерело — `appsettings.json`).

| Ключ (env) | Джерело | Примітка |
|------------|---------|----------|
| `ASPNETCORE_ENVIRONMENT` | — | `Production` |
| `ConnectionStrings__DefaultConnection` | `ConnectionStrings.DefaultConnection` | рядок підключення до MySQL (Aiven) |
| `Jwt__Key` | `Jwt.Key` | випадковий рядок ≥ 32 символи |
| `Jwt__Issuer` / `Jwt__Audience` | `Jwt.*` | `KhduSouvenirShopAPI` / `KhduSouvenirShopUsers` |
| `Stripe__SecretKey` / `Stripe__PublishableKey` / `Stripe__WebhookSecret` | `Stripe.*` | ключі Stripe |
| `Stripe__SuccessUrl` / `Stripe__CancelUrl` | `Stripe.*` | продуктові URL |
| `NovaPoshta__ApiKey` | `NovaPoshta.ApiKey` | ключ NP |
| `University__BaseUrl` / `University__ApiKey` | `University.*` | інтеграція з API університету |
| `Smtp__Server` / `Smtp__Port` / `Smtp__EnableSsl` / `Smtp__SenderName` / `Smtp__SenderEmail` / `Smtp__Username` / `Smtp__Password` | `Smtp.*` | email-сповіщення |
| `AllowedOrigins__0` | `AllowedOrigins[0]` | `https://souvenir-shop-frontend.onrender.com` (підтверджено робочим CORS) |
| `Features__*` | `Features.*` | увімкнення Stripe/NovaPoshta/University тощо |

> 🔒 Секрети задаються лише як Environment Variables у Render і не комітяться в репозиторій. Read-only API-ключ Render **не дозволяє** читати env-змінні — перевіряти їх треба у дашборді.

---

## 5. Домени та SSL

- **Custom domains — не підключені.** Зараз працюють лише `*.onrender.com`.
- Планові домени: `shop.ksu.edu.ua` (frontend), `api.shop.ksu.edu.ua` (backend).
- SSL/TLS видається автоматично через Render (Let's Encrypt) — потрібні DNS-записи, які вкаже Render (доступ до DNS `ksu.edu.ua`).
- Після підключення доменів оновити `REACT_APP_API_URL` (frontend) та `AllowedOrigins` (backend) на продуктові URL і перевиконати деплой.

---

## 6. CI/CD та Deploy Hooks

Workflow `.github/workflows/ci-cd.yml`: jobs `backend` → `frontend` → `docker` (push образів у Docker Hub) → `deploy`.
Кроки `deploy` (Render Deploy Hook + smoke-тести) виконуються лише за наявності відповідних GitHub Secrets/Variables:

| Тип | Назва | Призначення |
|-----|-------|-------------|
| Secret | `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` | публікація образів |
| Secret | `RENDER_API_DEPLOY_HOOK` / `RENDER_FRONTEND_DEPLOY_HOOK` | тригер деплою |
| Variable | `REACT_APP_API_URL` | URL API для збірки фронтенду |
| Variable | `RENDER_API_BASE_URL` / `RENDER_FRONTEND_URL` | smoke-тести |

> Оскільки **auto-deploy увімкнено**, Render деплоїть напряму на push у `main`. Якщо додатково задані Deploy Hooks, деплой може запускатися двічі — обрати один механізм.

---

## 7. Прогалини та кроки доведення до повного продакшену

1. **Health Check Path** — у налаштуваннях Backend сервісу вказати `/health`. *(виконується у дашборді)*
2. **Custom domains** — підключити `shop.ksu.edu.ua` та `api.shop.ksu.edu.ua`, додати DNS-записи. *(потрібен доступ до DNS)*
3. **Env-змінні** — перевірити набір із розділу 4 (передусім `Jwt__Key`, `ConnectionStrings__DefaultConnection`, ключі Stripe/Nova/SMTP).
4. **Бекапи БД** — підтвердити щоденні автобекапи у панелі Aiven (або Render Managed).
5. **MinIO** — за потреби розгорнути як Private Service (Docker, Persistent Disk 10 GB, internal only) і перевести збереження зображень на S3; інакше файли користувачів недовговічні на free-плані.
6. **CI/CD** — визначитися між auto-deploy і Deploy Hooks (щоб уникнути подвійного деплою).

---

## 8. Перевірка після деплою

- `https://souvenir-shop-backend.onrender.com/health` → `200`, тіло `Healthy`.
- `https://souvenir-shop-backend.onrender.com/api/products` → `200` з даними.
- `https://souvenir-shop-frontend.onrender.com` → завантажується SPA; deep-link (напр. `/cart`) не дає `404`.
- Перевірити CORS-заголовок `access-control-allow-origin` для домену фронтенду.
- Логи застосунку — у Render → **Logs** (Serilog пише в Console).
