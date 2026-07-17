# Authored map assets (Street Empire)

| File | Source | Role |
|------|--------|------|
| `terrain_remaked.glb` | `Desktop/procedural-city-7/source/Terrain Remaked.glb` | **Основная карта** — Procedural City 7 (улицы + здания CityGen) |
| `textures/` | `Desktop/procedural-city-7/textures/` | Текстуры пакета (для справки; в GLB уже встроены) |
| `procedural_city_6.glb` | new-york-city | Опционально (`CITY7_PLUS_NYC_LAYERS`) |

Загрузка: `World/MapLoader.ts` → `FULL_MAP_LAYERS` (по умолчанию только City 7).

> ~100 MB — первая загрузка может занять время. `?perf=1` уменьшает масштаб карты.

