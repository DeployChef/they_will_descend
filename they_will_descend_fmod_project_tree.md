# They Will Descend — дерево FMOD-проекта

> Пути ивентов — из собранных банков (истина), параметры — из профайлинга метаданных + FMODStudioCache.
> Внешний = код дергает через Unity. Внутр. = живёт только в FMOD, код не трогает.

```
FMOD-ПРОЕКТ «they will desend»
│
├── МИКШЕР: Master Bus + 10 групп
│   ├── MUSIC, MusicGroup, GEN_MUSIC, superstress   ── музыка (стейты / генеративка / суперстресс)
│   ├── Ambience_Town, Ambience_Town_Random, Atmos  ── амбиент (город / живчик / ветер-атмосфера)
│   └── SFX, BUILDING, UI                           ── эффекты / стройка / интерфейс
│
├── СНАПШОТ: ESC — пауза (код: старт/стоп инстанса + музыка setPaused)
│
├── БАНКИ (7): Master, Master.strings (пути ивентов — не выгружать),
│   Ambience_Town, Ambience_Wind_Generator, BUILDING, Main_theme (~59 МБ), UI
│
├── AMBIENCE/                                          ── атмосфера мира
│   │
│   ├── Ambience_Wind_Generation                       ── ветер (WindAmbience, 2D, eternal)
│   │   ├─ Distance " "  (глоб., 0..1)   ВНЕШН: высота камеры (код, по ID)
│   │   ├─ DAY-NIGHT     (глоб.)         ВНЕШН: сутки (код, TODO)
│   │   ├─ WEATHER       (labeled 0..2: DEAFULT/RAIN/Value C)  ВНЕШН: погода (код, TODO)
│   │   └─ Wheel_Scroll                  резерв, не трогаем
│   │
│   ├── Ambience_Town_SFX_Random                       ── «живчик города» (ZoneAmbienceSfxScheduler, One-Shot)
│   │   └─ Distance (авто)               внутр: затухание точечных звуков
│   │
│   └── TOWN_DESTINY/
│       └── Ambience_Town                               ── амбиент ячеек города (AudioCell, 3D, 1 инстанс/ячейка)
│           │
│           ├─ СВОИ ПАРАМЕТРЫ:
│           │   ├─ Distance (авто 0..1)   внутр: ветки LOD HQ/MQ/LQ третями
│           │   ├─ Elevation (авто)       внутр
│           │   ├─ Event Orientation (авто)  внутр: приглушение вне конуса камеры
│           │   └─ FlyBy (−1..1)          ВНЕШН: доплер пролёта (код)
│           │
│           ├─ ПРОБРОШЕННЫЕ из вложенных (есть в банке — код ставит на этот инстанс):
│           │   IF_VILLAGE/FACTORY/CULTURE/ENERGY_SECTORE (0..2), *_DESTINY ×4 (0..6), STRESS
│           │
│           └── ВЛОЖЕННЫЕ (дерево вниз):
│               ├── HQ / MQ / LQ                        ── ветки дистанции (без параметров)
│               │   └── инструменты форсят параметры ↓
│               ├── TOWN_DESTINY_HQ / _MQ               ── IF_VILLAGE/FACTORY/CULTURE/ENERGY_SECTORE (0..2)
│               ├── TOWN_DESTINY_LQ                     ── без параметров (дальний план)
│               ├── VILLAGE_HQ / _MQ / _LQ              ── IF_VILLAGE_SECTORE (0..2) + VILLAGE_DESTINY (0..6);
│               │                                          VILLAGE_HQ ещё читает глоб. STRESS
│               ├── FACTORY_HQ                           ── FACTORY_DESTINY (0..6)
│               ├── CULTURE_HQ                           ── CULTURE_DESTINY (0..6)
│               └── ENERGY_HQ                            ── ENERGY_DESTINY (0..6)
│
├── SOUNDTRACK/                                        ── музыка
│   ├── MUSIC_STATES                                   ── главный ивент (MusicDirector, живёт всегда)
│   │   ├─ MUSIC_STATES " " (глоб., labeled 0..6:      ВНЕШН: код ставит ЛЕЙБЛ кия
│   │   │   MUSIC_IDLE+STRESS / WIN / DEFEAT / Value E/F/G)  юзаем только 0..2
│   │   ├─ inside global (0..3)   ВНУТР: переключатель вероятностных цепей —
│   │   │                         отрубает неиграющие вложенные, играет ОДИН
│   │   ├─ stress timer           ВНУТР: STRESS гоняет таймер → суперстресс-стейт
│   │   └─ STRESS (глоб.)         ВНЕШН: напряжение города (код, TODO)
│   │
│   └── GENERATIVE_MUSIC/
│       ├── main_soundtrack                           ── вложенный слой (без параметров)
│       ├── ADAPTIVE_GENERATIVE MUSIC                 ── генеративный движок
│       │   ├─ ins (0..6)         ВНУТР: селектор инструмента/слоя
│       │   └─ STRESS (глоб.), ENERGY (глоб. — задел)
│       └── super_stress                             ── суперстресс-стейт (своя шина superstress)
│
├── BUILDINGS/                                        ── звуки стройки
│   └── BUILD                                          ── стройка зданий (BuildingConstructionAudio, 3D)
│       ├─ BUILDING " " (labeled: NONE/PLACEMENT/BUILD/COMPLETE)   ВНЕШН: код, по ID
│       ├─ Distance (авто)       внутр
│       └── вложенные ваншоты: build, complete, impact
│
└── UI/                                               ── интерфейс (UiAudio, один персистентный 2D-инстанс)
    └── UI
        ├─ UI_States (labeled 0..7)   ВНЕШН: код юзает 0..5 (NONE/HOVER/YES/NO/WARNING/CLICK)
        └── вложенные ваншоты: click (type click ": none/tree/build/buildings — тип клика,
            интеграция TODO), Hover, warning, confirm, reject
```

**Легенда:**

- **ВНЕШН** — параметр дергает Unity-код (`instance` — событийные, `StudioSystem` — глобальные).
- **ВНУТР** — внутренняя механика FMOD (цепи вероятностей, селекторы слоёв, авто-параметры позиционирования), код не трогает никогда.
- **Проброс**: параметры вложенных ивентов автоматически экспонируются в банк родителя (recursive exposure) — поэтому код ставит `IF_*`/`*_DESTINY`/`STRESS` на инстанс верхнего `Ambience_Town`, и значения доходят вниз.
- **Nested Event 2/3/4** — вспомогательные слои без параметров внутри VILLAGE_LQ / main_soundtrack.
- ⚠ `AudioCatalog.AmbienceBus` = `bus:/Ambience`, а шина в проекте называется иначе (кандидат `Atmos`) — отсюда Warning WindAmbience; скопировать точный путь из Mixer → Routing.
