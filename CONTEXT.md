# CONTEXT — dsh-unload-local

Разработческий контекст: где плагин живёт, как подключён и что трогать осторожно.

## Стенд

- Хост: Windows + WSL2 (Ubuntu), RTX 4070 Ti SUPER 16 ГБ, RAM 64 ГБ (WSL-лимит 18 ГБ).
- llama-swap на `127.0.0.1:18082` (модели `qwen4-*`, `concurrencyLimit: 16`, `ttl: 900`).
- LM Studio на `127.0.0.1:1234` (инстансы грузятся/выгружаются вручную).
- DSH web: профиль `~/.dsh/profiles/web`, GUI `https://lega.korotkii.ru/`.

## Подключение

- Профиль: `dsh plugin --profile web add link:/home/lega/projects/dsh-unload-local`; пакет в `dependencies`, имя в `dsh.profile.bundles`.
- Хост-часть: `lib/index.js` (control-сервер :11440). Клиент: `lib/client.js` (кнопка в слоте `conversation.session.header.utilities`).
- DSH-профиль подхватывает патч `cordis.patch.yml` плагина; после правок клиентской части нужен refresh страницы.

## Ограничения стенда

- llama-swap и LM Studio не отдают CORS — поэтому отдельный loopback-сервер, а не прямые запросы из браузера.
- `-ncmoe` у Qwen4 копирует экспертов в приватную RAM (~13–15 ГБ commit): при 8 субагентах и WSL память уходит в ноль — выгрузка кнопкой часть страховки.
- `sudo -n` может требовать пароль; рестарт DSH — `kill -TERM <pid>` (systemd Restart=always).

## Где смотреть

- Поведение: [SPEC.md](SPEC.md).
- Решения и их причины: [docs/adr/](docs/adr/).
- Критерии приёмки: [docs/tickets/](docs/tickets/).
- История: [CHANGELOG.md](CHANGELOG.md).