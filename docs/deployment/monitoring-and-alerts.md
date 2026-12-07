# Моніторинг та алерти (прод)

Документ описує, як відстежується стан прод-середовища (Render.com + Aiven MySQL) і як налаштовуються сповіщення. Стосується Етапу 16.7.

## 1. Що вже працює (стан на 07.12.2026)

| Компонент | Що дає | Де дивитися |
|-----------|--------|-------------|
| **Serilog (Console sink)** | Структуровані логи застосунку йдуть у stdout → Render збирає їх у Logs | Render Dashboard → сервіс → **Logs** |
| **Serilog (File sink)** | Дублювання логів у файл `logs/log-.txt` (ротація щодня, зберігається 14 днів) | локально / контейнер |
| **Health-check `/health`** | Повертає `200 Healthy` або `503 Unhealthy`; перевіряє доступність БД | `https://souvenir-shop-backend.onrender.com/health` |
| **Render Metrics** | CPU, Memory, а для Web Service — HTTP-метрики (кількість запитів, час відповіді, коди статусів) | Render Dashboard → сервіс → **Metrics** |

Health-check реалізовано в [Program.cs](file:///c:/Users/Danchik/Desktop/souvenir-shop-khdu/src/backend/Program.cs): `AddHealthChecks().AddDbContextCheck<AppDbContext>()` + `MapHealthChecks("/health")`. Завдяки перевірці БД ендпоінт стає `Unhealthy`, якщо недоступна база (перевірено локально: при недоступній БД — `HTTP 503 Unhealthy`). Render використовує цей ендпоінт як **Health Check Path**.

Serilog налаштовано в [Program.cs](file:///c:/Users/Danchik/Desktop/souvenir-shop-khdu/src/backend/Program.cs) (`UseSerilog(...ReadFrom.Configuration...)`) і в секції `Serilog` файлу [appsettings.json](file:///c:/Users/Danchik/Desktop/souvenir-shop-khdu/src/backend/appsettings.json) (Console + File sinks, рівні Information/Warning).

## 2. Моніторинг у Render (metric виміри)

У дашборді Render для сервісу доступні графіки:
- **CPU / Memory** — навантаження на процес backend/frontend.
- **Response time** — середній час відповіді (для Web Service).
- **Requests / Status codes** — кількість запитів і розподіл кодів; **Error rate** оцінюється за часткою 4xx/5xx.

Оціночні цілі з [architecture-decisions](../architecture/architecture-decisions-and-technology-stack-description.md) (§7.2): response time < 200 ms, error rate < 1%. Точність і глибина історії метрик залежать від тарифу Render — деталі перевіряти в дашборді.

## 3. Зовнішній моніторинг доступності (UptimeRobot)

Для алертів на email щодо недоступності використовується безкоштовний UptimeRobot.

**Кроки (дія користувача):**
1. Зареєструватися на https://uptimerobot.com (безкоштовний план).
2. **Add New Monitor**:
   - Monitor Type: **HTTP(s)**
   - Friendly Name: `souvenir-shop-backend`
   - URL: `https://souvenir-shop-backend.onrender.com/health`
   - Monitoring Interval: **5 minutes**
3. Додати другий монітор для фронтенду:
   - URL: `https://souvenir-shop-frontend.onrender.com/`
   - Ключове слово для перевірки (Keyword): фрагмент HTML-розмітки SPA.
4. **Alert Contacts**: додати email → увімкнути сповіщення для обох моніторів (Down / Up).

Монітор `/health` ловить і падіння backend, і недоступність БД (бо ендпоінт перевіряє базу).

> Примітка: безкоштовний план UptimeRobot має мінімальний інтервал 5 хвилин. Регулярний пінг також «підігріває» free-інстанс Render — це корисно, але враховуйте ліміт годин інстансу на безкоштовному тарифі Render.

## 4. Що дивитися при інциденті

1. Render → сервіс → **Events** — статус деплою/перезапуски.
2. Render → сервіс → **Logs** — логи Serilog (помилки зі stack trace позначені рівнем `ERR`/`FTL`).
3. `GET /health` — якщо `503 Unhealthy`, проблема найімовірніше в доступності БД (Aiven).
4. Aiven Console — стан MySQL-інстансу та бекапи.

## 5. Прогалини / наступні кроки

- Custom Domains і Health Check Path ще не задані в дашборді (див. [render-deployment.md](./render-deployment.md)).
- Розділ §7.2 в architecture-decisions містить застарілі згадки (`/api/health`, «Elasticsearch у production») — варто вирівняти під факт окремим кроком.
- Розширений моніторинг (метрики з застосунку, централізований збір логів) — поза межами курсового обсягу.
