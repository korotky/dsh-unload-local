# dsh-unload-local

[![CI](https://github.com/korotky/dsh-unload-local/actions/workflows/ci.yml/badge.svg)](https://github.com/korotky/dsh-unload-local/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Кнопка ⏏ в шапке чата DSH, которая выгружает локально загруженные модели** — llama-swap и LM Studio — и показывает, какая именно модель сейчас в памяти.

DSH-сессия живёт вечно, а локальная модель после прогона остаётся занятой VRAM/RAM. Кнопка в шапке conversation-хедера:

- видна только пока есть загруженная локальная модель;
- слева от кнопки — имена загруженных моделей (мелким шрифтом, как служебные надписи DSH); если горит Strata, имя кликабельно и открывает мониторинг движка (`/#monitor`) в новой вкладке;
- выгрузка в два клика: первый превращает кнопку в «Точно?» на 4 секунды, второй выгружает;
- после выгрузки кнопка показывает ✓ 2,5 секунды и исчезает.

Хост-часть поднимает маленький control-сервер на `127.0.0.1:11440` (только loopback, заголовок `X-DSH-Plugin: unload-local`), потому что llama-swap и LM Studio не отдают CORS-заголовки и браузер не может бить в них напрямую.

## Установка

```bash
dsh plugin --profile web add link:<путь-к-репо>
```

Пакет попадает в `dependencies` профиля и в `dsh.profile.bundles`. После установки — обновить страницу DSH.

## API хоста

| Метод | Путь | Назначение |
|-------|------|------------|
| GET | `/health` | жив ли сервер |
| GET | `/status` | `{ swap: [], lmstudio: [], any }` — загруженные модели |
| POST | `/unload` | выгрузить всё; возвращает `{ ok, steps }` |

Все ответы — JSON; без заголовка `X-DSH-Plugin: unload-local` — 403; не с loopback-хоста — 403.

## Разработка

```bash
npm test        # node --test, без зависимостей
npm run check   # node --check по всем файлам
```

Спека поведения — [SPEC.md](SPEC.md); контекст стенда — [CONTEXT.md](CONTEXT.md); решения — [docs/adr/](docs/adr/); тикеты с критериями приёмки — [docs/tickets/](docs/tickets/).

## Лицензия

MIT — см. [LICENSE](LICENSE).