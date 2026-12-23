# SPEC — dsh-unload-local

Поведенческая спека. Каждый пункт закрыт тестом в `test/` (ссылки в скобках).

## 1. Хост: control-сервер

- **R1.** При активации плагина поднимается HTTP-сервер на `127.0.0.1:11440`. (host.test: listen/close)
- **R2.** `GET /health` → 200 `{ok:true, version:1}`. (host.test: handle)
- **R3.** `GET /status` → `{ok:true, swap:[...], lmstudio:[...], any:boolean}`; `swap` — id моделей llama-swap со `status.value == "loaded"`; `lmstudio` — id загруженных инстансов LM Studio, без дублей. (host.test: status lists loaded models)
- **R4.** Если llama-swap или LM Studio недоступны, `/status` не падает: соответствующий список пуст. (host.test: status empty when backends down)
- **R5.** `POST /unload` выгружает всё в llama-swap (`/api/models/unload`) и каждый инстанс LM Studio (`/api/v1/models/unload` по `instance_id`); результат — `{ok, steps[]}`, где `ok` — конъюнкция шагов. (host.test: unload unloads every instance)
- **R6.** Отказ одного бэкенда не отменяет выгрузку другого; в `steps` фиксируется причина (`HTTP 500`, текст ошибки). (host.test: unload keeps going)
- **R7.** Сервер отвечает только loopback-хостам (`127.0.0.1`, `localhost`, `[::1]`); прочее — 403. (host.test: handle rejects)
- **R8.** Запрос без заголовка `X-DSH-Plugin: unload-local` — 403. (host.test: handle rejects)
- **R9.** `OPTIONS` — 204 без тела; CORS-заголовки ставятся, если есть `Origin`. (host.test: handle)
- **R10.** transport injectable: `createControl({ fetchImpl, swap, lms })` — тесты не открывают сокетов. (все тесты хоста)

## 2. Клиент: кнопка в шапке

- **R11.** Кнопка рендерится в слот `conversation.session.header.utilities` и видна только пока `any == true` (или идёт выгрузка). (client.test: hidden while nothing loaded)
- **R12.** Слева от кнопки — имена загруженных моделей через запятую; шрифт 11 px, семейство `var(--dsw-font-family, inherit)`, цвет `--dsw-alias-label-secondary`, обрезка с многоточием до 240 px, выделение по клику. (client.test: name shown; docs/tickets/0004)
- **R13.** Опрос `/status` сразу и каждые 15 с; при недоступном хосте кнопка скрывается, без ошибок в консоли. (client.test: harness)
- **R14.** Первый клик — armed: кнопка «Точно?» краснеет, таймер 4 с, повторный клик сбрасывает. (client.test: two clicks)
- **R15.** Второй клик — `POST /unload`; во время запроса кнопка «…» и disabled; после — «✓» 2,5 с, затем следующий опрос. (client.test: two clicks)
- **R16.** Тултип кнопки содержит имена загруженных моделей. (client.test: name shown)

## 3. Сборка и совместимость

- **R17.** Пакет: `type: module`, хост — `lib/index.js`, клиент — `lib/client.js` через `window.__ModuleLoader__.load`, слот — `conversation.session.header.utilities`.
- **R18.** Движок: DSH `^0.3.0-rc.2`, Node `>=22`; без рантайм-зависимостей.
- **R19.** Тесты: `node --test test/*.test.js`, без сети и без реальных моделей.- **R20.** `/status` содержит `monitor`: самый свежий ready-инстанс Strata из каталога runtime (`*.ready.json`, `api_state == "ready"`, макс `created_at`) — `{ port, modelId, url }`, где `url = http://127.0.0.1:<port>/#monitor`; нет инстанса — `null`. Каталог: опция `runtimeDir`, иначе env `STRATA_RUNTIME_DIR`, иначе глоб по `/mnt/c/Users/*/AppData/Local/Strata/runtime` (личных имён в коде нет). Результат кэшируется на 60 с и считается параллельно остальным опросам. (host.test: monitor picks freshest / null)
- **R21.** Если `monitor` есть, имя модели — ссылка `<a target="_blank">` на `url` с Punkt-подчёркиванием; без него — обычный span. (client.test: links / plain span)
