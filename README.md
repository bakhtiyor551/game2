# Street Empire

Open World Action — Babylon.js (Web/Android/iOS) + NestJS.

## Быстрый старт

### Клиент (Этап 1 — играбельная основа)

```bash
cd client
npm install
npm run dev
```

Откройте URL Vite (обычно `http://localhost:5173`).

При старте грузятся GLB-карты из `client/public/maps/`:
- `terrain_remaked.glb` — рельеф
- `procedural_city_6.glb` — город  
(~190 MB, первая загрузка может занять 30–90 сек)

**Управление:** WASD · Shift бег · Space прыжок · Ctrl/C присед · клик — захват мыши · F5 / Ctrl+S сохранение.

### Сервер

```bash
cd server
npm install
npm run start:dev
```

API: `http://localhost:3000/api`  
Socket.IO: namespace `/game`  
Проверка: `GET /api/admin/health`

Клиент сам подключается к `http://localhost:3000` (или `VITE_SERVER_URL`).  
Гость: `POST /api/auth/guest`. Чат в игре — **T**.  
Оффлайн: `http://localhost:5173/?offline=1` · ник: `?name=Alex`

### MySQL schema

```bash
mysql -u root -p < server/sql/schema.sql
```

## Архитектура клиента

```
client/src/
├── Engine/      # WebGPU/WebGL2, scene, render loop
├── Physics/     # коллизии (Havok — этап 3)
├── Player/      # ввод, персонаж, камера
├── NPC/         # AI пешеходов (этап 4)
├── Vehicles/    # транспорт + трафик (этап 3)
├── Economy/     # магазины, инвентарь, недвижимость (этап 5)
├── UI/          # HUD
├── Audio/       # звук
├── World/       # карта, день/ночь, chunk streaming stub
├── Missions/    # сюжет/побочки (этап 6)
├── Save/        # localStorage + cloud hook
└── Network/     # Socket.IO клиент (этап 7)
```

## Архитектура сервера

```
server/src/
├── auth/ economy/ inventory/ missions/
├── vehicles/ npc/ save/ admin/
└── gateway/     # Socket.IO (чат, sync игроков)
```

## План этапов

| Этап | Статус | Содержание |
|------|--------|------------|
| 1 Основа | done | движок, персонаж, камера, база карты, сейвы |
| 2 Мир | **playable** | streaming чанков, дороги, здания, освещение, день/ночь |
| 3 Транспорт | **playable** | машины, arcade-физика, трафик, парковка |
| 4 NPC | **playable** | пешеходы, расписание, диалоги (E), реакции |
| 5 Экономика | **playable** | магазины, автосалон, недвижимость, инвентарь (I) |
| 6 Миссии | **playable** | сюжет + побочки, маркеры, трекер (J), награды |
| 7 Онлайн | **playable** | guest auth, presence, синк позиций, чат (T) |

## Документация

См. папку `docs/` — рабочий комплект (GDD/TDD скелеты), расширяется поэтапно.
