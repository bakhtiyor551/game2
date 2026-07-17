# Street Empire — TDD (техническая архитектура)

## Стек

| Слой | Технологии |
|------|------------|
| Client | Babylon.js 9, TypeScript, Vite, WebGPU/WebGL2 |
| Server | Node.js, NestJS, Socket.IO |
| Data | MySQL, Redis (сессии/кэш — этап 7) |
| Art | Blender → glTF/GLB |

## Клиентские системы

См. структуру `client/src/*` — модули Engine, Physics, Player, NPC, Vehicles, UI, Audio, World, Missions, Save, Network.

## Цели FPS

60 FPS на Android / iOS / Web.

## Этап 2 — Мир (реализовано)

- Chunk streaming: `CHUNK_SIZE=64`, радиус загрузки 2
- Процедурные чанки: дороги-сетка, тротуары, здания, фонари
- Опциональные GLB: `client/public/chunks/chunk_XXX_ZZZ.glb` (`tryGlb: true`)
- Lighting: sun + moon + hemi, тени
- Day/night: небо, туман, фонари ночью
- Районы: downtown / residential / industrial / park / harbor
- Пропы: зебры, светофоры, деревья, скамейки, витрины, ночные окна

## Этап 3 — Транспорт (реализовано)

- Arcade-физика: sedan / bike / truck
- Вход/выход: **F** (рядом с авто)
- Управление: WASD, Space — тормоз, Shift — газ
- Парковка у спавна (6 мест)
- Traffic AI: петля вокруг зоны спавна, дистанция до машин впереди
- HUD: скорость км/ч, подсказка «сесть»

## Этап 4 — NPC (реализовано)

- Пешеходы (civilian / shopkeeper / worker / tourist)
- Расписание: день — прогулка/работа, ночь — сон у «дома»
- Реакция: убегают от быстрого игрока/машины
- Диалоги: **E** начать/далее, **F** уйти
- ~12 агентов у спавна (8 в `?perf=1`)

## Этап 5 — Экономика (реализовано)

- Инвентарь: `Economy/Inventory.ts`, панель **I**
- Магазины у спавна: Corner Mart, Street Outfitters (маркеры)
- Автосалон City Motors — покупка sedan/bike/truck → спавн рядом
- Empire Realty — квартира / гараж (+ ключи в инвентарь)
- Управление в магазине: **E** открыть/купить, **W/S** выбор, **F** закрыть
- Сейв: money + inventory + ownedProperties (localStorage)

## Этап 6 — Миссии (реализовано)

- Каталог акта 1: `Missions/catalog.ts` (сюжет + 3 побочки)
- Цели: reach / talk / drive / shop_open / own_item
- Жёлтые маркеры на reach-точках, трекер слева, журнал **J**
- Автостарт следующей доступной миссии, награды деньгами (+ предмет)
- Сейв: `missions.completed` / `activeId` / `objectiveIndex`

## Оптимизация (дорожная карта)

- LOD
- Occlusion + Frustum Culling
- Instancing / Thin Instances
- Texture Atlas
- Lazy Loading + Chunk Streaming (`chunk_XXX.glb`)

## API (prefix `/api`)

| Метод | Путь | Назначение |
|-------|------|------------|
| POST | `/auth/register` | регистрация (+ token) |
| POST | `/auth/login` | вход (+ token) |
| POST | `/auth/guest` | быстрый гостевой вход |
| GET | `/economy/balance/:id` | баланс |
| GET/POST | `/inventory/:id` | инвентарь |
| GET | `/missions` | каталог миссий |
| GET | `/vehicles` | каталог транспорта |
| GET | `/npc/archetypes` | архетипы NPC |
| PUT/GET | `/save/:id` | облачные сейвы |
| GET | `/admin/health` | healthcheck |

## Socket.IO (этап 7)

Namespace `/game`:

| Событие | Направление | Описание |
|---------|-------------|----------|
| `world:snapshot` | S→C | selfId/name + список игроков |
| `player:join` / `player:leave` | S→C | появление / уход |
| `player:move` | C↔S | x,y,z,yaw (~10 Hz) |
| `chat:message` | C↔S | text ≤140 |

Клиент: `Network/NetworkClient.ts` + `RemotePlayers.ts`, HUD чат **T**.  
URL: `VITE_SERVER_URL` (default `http://localhost:3000`).

## Этап 7 — Онлайн (реализовано)

- Guest / register / login tokens (in-memory)
- Presence + remote capsules + nameplates
- Chat UI + online indicator
- `?offline=1` отключает сеть

## БД

Полная схема: `server/sql/schema.sql` (MySQL ещё не подключена к runtime).
