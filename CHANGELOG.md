# CHANGELOG

## 0.3.1 — 2026-12-23

- Личный путь к каталогу Strata убран из кода: опция `runtimeDir`, env `STRATA_RUNTIME_DIR`, дефолт — глоб по `/mnt/c/Users/*`.
- `monitor` кэшируется на 60 с и опрашивается параллельно со статусами бэкендов (было до 5 с на запрос).
- Гард `scripts/check-personal.mjs` в `npm run check` и в CI: запрещает личные пути/домены/юзернеймы в трек-файлах.

## 0.3.0 — 2026-12-23

- `/status` отдаёт `monitor`: порт и URL мониторинга Strata (`http://127.0.0.1:<port>/#monitor`) из самого свежего ready-файла.
- Имя загруженной модели стало кликабельным: открывает мониторинг в новой вкладке; без готового инстанса — обычный текст.

## 0.2.0 — 2026-12-23

- Проект вынесен из `~/llama-dspine/plugins/dsh-unload-local` в `~/projects/dsh-unload-local`, под git.
- Хост-часть рефакторнута: `createControl({ fetchImpl, swap, lms })` — транспорт инъектируется, тесты без сокетов.
- Тесты: `test/host.test.js` (status/unload/auth/loopback), `test/client.test.js` (скрытие, имя модели, два клика).
- Документация: README, SPEC, CONTEXT, AGENTS, CONTRIBUTING, SECURITY, ADR, тикеты, CI.

## 0.1.x — до 2026-12-23

- 0.1.0: кнопка ⏏ в шапке чата, два клика для выгрузки, control-сервер на 127.0.0.1:11440.
- Имена загруженных моделей слева от кнопки; тултип со списком.
- Стиль подписи: 11 px, шрифт DSH, цвет secondary.