# Loadout V2 (Persistent) — Docker

Этот репозиторий упаковывает ваш NodeJS сервер в Docker и поднимает рядом MySQL,
а также добавляет nginx reverse-proxy с HTTPS и healthcheck.

## Что внутри
- `Dockerfile` — сборка NodeJS API.
- `docker-compose.yml` — три сервиса: `api` + `db` + `nginx`.
- `db/init/01-schema.sql` — авто-инициализация таблиц (берётся из `schema.sql`).
- `includes/storage.js` пропатчен так, чтобы читать настройки из переменных окружения.
- `/health` — эндпойнт проверки живости + доступности БД.
- `bootstrap.sh` — создаёт `.env` и генерирует случайные пароли для MySQL.

## Быстрый старт (под ключ)
1) Сгенерируйте `.env` автоматически:

```bash
chmod +x bootstrap.sh
./bootstrap.sh
```

2) Откройте `.env` и (опционально) вставьте свой `STEAM_API_KEY`.

3) Запустите:

```bash
docker compose up -d --build
```

После этого:
- Основной вход — через nginx:
  - `http://localhost` -> редирект на `https://localhost`
  - `https://localhost` (self-signed сертификат генерируется автоматически)
- MySQL — на `localhost:3306` (если порт не нужен снаружи, можно убрать проброс в compose)

Healthcheck:
```bash
curl -k https://localhost/health
```

Проверка API:
```bash
curl -k -s https://localhost/GameClient/Info | jq
```

## Остановка / сброс
Остановить:
```bash
docker compose down
```

Удалить вместе с базой:
```bash
docker compose down -v
```

## Примечания
- Если `STEAM_API_KEY` не задан, вызовы, где нужен профиль Steam, будут возвращать дефолтные значения.
- Логи запросов включены через `morgan` (переменная `LOG_FORMAT`).
- Для локальной разработки self-signed TLS норм; в проде замените файлы сертификата в volume `loadout_certs`
  (пути внутри контейнера nginx: `/etc/nginx/certs/fullchain.pem` и `/etc/nginx/certs/privkey.pem`).
