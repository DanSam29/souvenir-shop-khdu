# Звіт Етапу 16.1 — Додати Solutions проекти

**Дата:** 2026-12-07
**Пункт плану:** 16.1 «Додати Solutions проекти»
**Статус:** ✅ Виконано

## Мета

Забезпечити єдине рішення (Solution), яке містить і основний проєкт API, і проєкт
тестів, щоб збірка та тестування запускалися однією командою на рівні `.sln`.

## Що зроблено

1. **Аудит стану.** З'ясовано, що кореневий `khdu-souvenir-shop.sln` **уже містить**
   обидва проєкти — `KhduSouvenirShop.API` (`src/backend`) і `KhduSouvenirShop.API.Tests`
   (`tests/backend-tests`). Це було зроблено ще під час реструктуризації репозиторію на
   `src/` і `tests/`, тому окремого додавання проєкту не було потрібно.
2. **Прибрано дубль.** Видалено зайвий вкладений файл рішення
   `tests/backend-tests/KhduSouvenirShop.API.Tests.sln`, який містив лише тестовий проєкт,
   ніде не використовувався й дублював кореневе рішення. Тепер єдине канонічне рішення —
   `khdu-souvenir-shop.sln`.
3. **Верифікація.** Підтверджено, що після змін рішення збирається й тестується без
   деградацій (див. нижче).

## Файли

- Видалено: `tests/backend-tests/KhduSouvenirShop.API.Tests.sln`.
- Без змін (уже коректні): `khdu-souvenir-shop.sln`, `src/backend/KhduSouvenirShop.API.csproj`,
  `tests/backend-tests/KhduSouvenirShop.API.Tests.csproj`.

## Перевірка

- `dotnet build khdu-souvenir-shop.sln --nologo -v q` → 0 errors, 0 warnings.
- `dotnet test khdu-souvenir-shop.sln --filter "FullyQualifiedName!~Integration"` →
  181 passed, 0 failed (усі unit-тести; інтеграційні на Testcontainers потребують Docker).

## Рішення та примітки

- Кореневе рішення `khdu-souvenir-shop.sln` визнано єдиною канонічною точкою входу для
  збірки й тестів; на нього надалі спиратимуться кроки 16.4 (GitHub Actions CI/CD).
- Зайвих проєктів, які варто було б додати (наприклад, окремий frontend-проєкт), немає —
  фронтенд збирається через npm і не входить до .NET-рішення.
