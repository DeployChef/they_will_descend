// TWD Light v0.4 — Центральный конфиг баланса (5 колец, 14 рядов, 396 секций, 2 раскладки карты)
window.TWD_CONFIG = {
  // Время как во Frostpunk 1: на 1x — 15 реальных сек = 1 игровой час (360 сек = 6 мин на 1 день)
  // Распорядок дня: 06:00–18:00 работа, 18:00–21:00 отдых, 21:00–06:00 сон
  SECONDS_PER_DAY: 360,
  WORK_START_HOUR: 6,
  WORK_END_HOUR: 18,
  REST_END_HOUR: 21,
  NIGHT_START_HOUR: 21,
  NIGHT_END_HOUR: 6,

  // Стартовые значения (22 паломника, в хижине по 2 места — плотная застройка кварталами!)
  START_POPULATION: 22,
  START_WOOD: 68,
  START_FOOD_RAW: 20,
  START_RATIONS: 2,
  START_COPAL: 0,
  START_CRYSTALS: 0,
  START_ENERGY: 650,
  BASE_MAX_ENERGY: 1200,
  START_FAVOR: 100,
  START_MORALE: 72,

  // Вместимость Главного стартового склада (как Stockpile во Frostpunk) и бонус от Склада (Resource Depot) на 1 выбранный ресурс
  BASE_STORAGE_CAPS: {
    wood: 100,
    copal: 40,
    foodRaw: 50,
    rations: 60
  },
  DEPOT_CAPACITY_BONUS: {
    wood: 120,
    copal: 60,
    foodRaw: 80,
    rations: 100
  },

  // Потребление и выживание
  FOOD_PER_CITIZEN_PER_DAY: 1.0,
  STARVATION_DAYS_TO_DIE: 1.6,
  CHILD_GROW_DAYS: 2.5,
  BIRTH_MORALE_THRESHOLD: 78,
  BIRTH_CHECK_INTERVAL_HOURS: 18,
  BIRTH_CHANCE: 0.22,

  // Мощность воды Пирамиды (уровни 0..4) и сетевой Щит Пирамиды (Пояс 1 + Защитные кристаллы у ручьёв)
  WATER_ENERGY_COST_PER_HOUR: {
    0: 0,
    1: 12,
    2: 25,
    3: 42,
    4: 64
  },
  SHIELD_BASE_ENERGY_PER_HOUR: 30,
  SHIELD_CRYSTAL_ENERGY_PER_HOUR: 16,
  SHIELD_CRYSTAL_RADIUS: 48,

  // Жертвы (2 режима дилеммы) и Кристалл
  SACRIFICE_FAVOR_GAIN: 36,
  SACRIFICE_MORALE_DROP: 18,
  SACRIFICE_MODES: {
    volunteer: { favorGain: 26, moraleDrop: 10, label: 'Призвать добровольца' },
    forced:    { favorGain: 42, moraleDrop: 24, label: 'Назначить силой' }
  },
  CRYSTAL_ENERGY_BURST: 900,

  // Милость богов (реальное давление — за ночь ощутимо проседает)
  FAVOR_DECAY_PER_HOUR: 1.35,

  // Ночные опасности (змеи — ночью для бездомных) и дневные лавовые камни + пожары
  ENABLE_ROCKS: true,
  ENABLE_SNAKES: true,
  BASE_ROCK_INTERVAL_SEC: 26.0,
  SNAKE_CHECK_INTERVAL_HOURS: 2.5,
  BASE_SNAKE_BITE_CHANCE: 0.18,
  SNAKE_BITE_SICK_HOURS: 5,
  FIRE_START_PROGRESS: 35,
  FIRE_GROW_PER_HOUR: 22,
  FIRE_EXTINGUISH_PER_WORKER_HOUR: 30,

  // Медицина на Копале (Хижина Знахаря) и двусторонний Отравленный дождь
  HEALER_BEDS_BY_WORKERS: [0, 2, 3],
  HEALER_COPAL_PER_PATIENT_HOUR: 0.14,
  HEALER_RATE_WITH_COPAL: 3.0,
  HEALER_RATE_NO_COPAL: 1.6,
  UNTREATED_SICK_DEATH_HOURS: 10,
  ACID_RAIN_FOOD_SPOIL_PER_HOUR: 1.6,
  ACID_RAIN_FARM_MULT: 0.2,
  ACID_RAIN_POISON_CHANCE_PER_HOUR: 0.075,

  // Температура земли (0 = прохладная, 1 = раскалённая; остывает быстрее, нагревается медленнее)
  GROUND_COOL_SEC: 4.0,
  GROUND_HEAT_SEC: 18.0,
  GROUND_COOL_THRESHOLD: 0.55,
  HOT_WALK_SPEED_MULT: 0.65,
  HOT_WORK_SPEED_MULT: 0.55,
  OVERHEAT_GAIN_PER_HOUR: 3.8,
  OVERHEAT_WALK_MULT: 0.35,
  OVERHEAT_COOL_PER_HOUR: 8.5,
  OVERHEAT_BURN_SICK_HOURS: 5,
  WORK_HEAT_REFUSE_C: 55,        // Выше 55°C рабочие отказываются работать в здании (нужно остудить водой)

  // Скорость ходьбы жителей (весомый шаг по кольцам: ~35–40 игровых минут до 4-го кольца)
  CITIZEN_SPEED_MIN: 22,
  CITIZEN_SPEED_MAX: 26,

  // Строительство (в человеко-часах как во Frostpunk: 1x1=10ч, 2x1=15ч, 2x2=22ч) и пространственная экономика
  STREAM_BUILD_TIME: 18.0,       // 1.2 игрового часа (1 строитель)
  FIELD_BUILD_TIME: 15,          // 1 чел-час
  BUILD_HOURS_BY_AREA: { 1: 5, 2: 8, 3: 10, 4: 13, 6: 16, 9: 20 },
  BUILDING_MAX_BUILDERS: 5,
  ALTAR_TRIP_COOLDOWN_HOURS: 0.5,
  SAWMILL_CARRY_AMOUNT: 5,
  SAWMILL_CHOP_HOURS: 1.1,
  PILE_CARRY_AMOUNT: 2,          // Охапка валежника/маиса (2 ед. — частые живые ходки на склад)
  FARM_CARRY_AMOUNT: 2,          // Партия кукурузы (2 ед. — частые ходки с полей на склад)
  COPAL_CARRY_AMOUNT: 3,
  COPAL_HARVEST_HOURS: 1.4,
  SAWMILL_RADIUS: 96,
  COPAL_COLLECTOR_RADIUS: 78,
  FARM_RADIUS: 64,
  FOREST_WOOD_PER_CELL: 24,
  INNER_CEIBA_COPAL_AMOUNT: 32,
  CEIBA_COPAL_AMOUNT: 90,

  // Исследования (Дом Шамана, механика как во Frostpunk)
  // Вклад 1 Дома Шамана по числу активных рабочих (0..3) и множители для 2-го, 3-го+ домов
  RESEARCH_WORKER_RATES: [0, 0.55, 0.8, 1.0],
  RESEARCH_EXTRA_HUT_MULTS: [1.0, 0.4, 0.2],

  // Бунты
  RIOT_MORALE_THRESHOLD: 28,

  // Каменное Колесо Пирамиды (как в Lost: 5 положений 0..1 = доля потока в Энергию, остальное — в Милость)
  // Колесо тяжёлое и крутится медленно: полный разворот 0% → 100% занимает WHEEL_FULL_TURN_HOURS игровых часов
  WHEEL_POSITIONS: [0, 0.25, 0.5, 0.75, 1.0],
  WHEEL_START_POS: 0.5,
  WHEEL_FULL_TURN_HOURS: 6.0,

  // Ценность ресурсов на Алтаре (сбалансировано под давление Милости: шкала не улетает мгновенно в 100%)
  ALTAR_OFFERINGS: {
    wood:    { energy: 90,  favorBase: 2.4, favoredMult: 2.0, amountPerTrip: 4 },
    foodRaw: { energy: 110, favorBase: 3.0, favoredMult: 2.0, amountPerTrip: 4 },
    copal:   { energy: 240, favorBase: 4.8, favoredMult: 2.0, amountPerTrip: 3 }
  },

  // Каталог построек (spanW = ширина в ячейках, spanH = глубина в рядах)
  BUILDINGS: {
    warehouse: {
      id: 'warehouse', name: 'Главный склад', short: 'Гл.скл',
      cost: { wood: 0, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: false, indestructible: true,
      spanW: 4, spanH: 4, color: '#8c6d46',
      desc: 'Неразрушимый стартовый склад паломников (1×1). Задаёт базовую вместимость для всех ресурсов.'
    },
    depot: {
      id: 'depot', name: 'Склад ресурсов', short: 'Склад',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true,
      spanW: 3, spanH: 2, color: '#a16207',
      desc: 'Расширяет лимит хранения одного выбранного ресурса (1×2, без рабочих). Ресурс можно переключить в любой момент.'
    },
    stream: {
      id: 'stream', name: 'Ручей (секция)', short: 'Ручей',
      cost: { wood: 2, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isStream: true,
      spanW: 2, spanH: 2, color: '#00d4ff',
      desc: 'Проложить 1 секцию узкого ручья (можно вести с зажатой ЛКМ). Остужает соседние клетки и запитывает кольца.'
    },
    delete_stream: {
      id: 'delete_stream', name: 'Снос ручья', short: 'Снос',
      cost: { wood: 0, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isDeleteStream: true,
      spanW: 1, spanH: 1, color: '#ef4444',
      desc: 'Удалить секцию рукотворного ручья (возвращает 1 🪵).'
    },
    bridge: {
      id: 'bridge', name: 'Деревянный мост', short: 'Мост',
      cost: { wood: 4, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isBridge: true,
      spanW: 1, spanH: 1, color: '#b45309',
      desc: 'Переправа через залитое водой широкое кольцо (2, 3 или 4). Без моста залитый канал перекрывает проход людям!'
    },
    hut: {
      id: 'hut', name: 'Жилая хижина', short: 'Хижина',
      cost: { wood: 10, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 2, needsWater: false, buildable: true,
      spanW: 3, spanH: 2, color: '#b47b48',
      desc: '2 спальных места (2×1). Базовое укрытие у Пирамиды; позже откроются Дома 2×2 на дальние кольца.'
    },
    healer_hut: {
      id: 'healer_hut', name: 'Хижина Знахаря', short: 'Знахарь',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: false, buildable: true,
      spanW: 4, spanH: 4, color: '#10b981',
      desc: 'До 3 коек (2×2, 1–2 лекаря). Лечит ожоги, укусы змей и отравление дождём в 3× быстрее за счёт Копала (без Копала — 1.6×).'
    },
    sawmill: {
      id: 'sawmill', name: 'Лесопилка', short: 'Лесоп.',
      cost: { wood: 12, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_forestry',
      prodPerWorkerHour: 2.6,
      spanW: 4, spanH: 4, color: '#7c5e3c',
      desc: 'Ставится рядом с лесным массивом (4×4). Прорубает просеки и освобождает место под город.'
    },
    copal_collector: {
      id: 'copal_collector', name: 'Сборщик копала', short: 'Смола',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_copal_harvest',
      prodPerWorkerHour: 1.5,
      crystalChancePerHour: 0.03,
      spanW: 4, spanH: 4, color: '#ca8a04',
      desc: 'Ставится рядом со Священной Сейбой (3×2). Собирает смолу, пока дерево не иссякнет и не вскроет Разлом.'
    },
    copal_mine: {
      id: 'copal_mine', name: 'Шахта копала', short: 'Шахта',
      cost: { wood: 22, copal: 6, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_deep_copal',
      onFissureOnly: true,
      prodPerWorkerHour: 2.3,
      crystalChancePerHour: 0.05,
      spanW: 4, spanH: 4, color: '#b45309',
      desc: 'Строится строго поверх Янтарного разлома под усохшей Сейбой (2×2). Бесконечная добыча копала!'
    },
    farm: {
      id: 'farm', name: 'Ферма маиса', short: 'Ферма',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 5, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_agriculture',
      prodPerWorkerHour: 2.2,
      spanW: 4, spanH: 3, color: '#4d9a3e',
      desc: 'Центр земледелия (до 5 рабочих · 4×3). Работает за счёт орошённых Полей маиса (2×2) в радиусе: 1 поле = 1 рабочий!'
    },
    field: {
      id: 'field', name: 'Поле маиса', short: 'Поле',
      cost: { wood: 2, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: true, buildable: true, isField: true,
      requiredTech: 'tech_agriculture',
      spanW: 2, spanH: 2, color: '#65a30d',
      desc: 'Участок посевов (2×2). Кладётся на орошённую землю в радиусе Фермы.'
    },
    kitchen: {
      id: 'kitchen', name: 'Кухня', short: 'Кухня',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: true, buildable: true,
      requiredTech: 'tech_kitchen',
      rawInPerWorkerHour: 2.4,
      rationsOutMultiplier: 2.0,
      spanW: 4, spanH: 4, color: '#c25938',
      desc: 'Превращает 1 сырую кукурузу в 2 пайка (удвоение еды! · 2×2). Требует воду.'
    },
    bathhouse: {
      id: 'bathhouse', name: 'Баня', short: 'Баня',
      cost: { wood: 16, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, bathCapacity: 10, bathCoolBuffHours: 16,
      needsWater: true, buildable: true,
      requiredTech: 'tech_bathhouse',
      moraleBonus: 18,
      spanW: 4, spanH: 4, color: '#2d9cdb',
      desc: 'Общественная баня (без рабочих · до 10 чел.). Вечером жители сами приходят остудиться, сбрасывают жар и получают баф (−55% перегрева) + Довольство. Требует воду!'
    },
    shaman_hut: {
      id: 'shaman_hut', name: 'Дом Шамана', short: 'Шаман',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      spanW: 4, spanH: 4, color: '#0f766e',
      desc: 'Центр знаний (до 3 шаманов · 2×2). Исследования идут только пока здесь кто-то работает в дневную смену!'
    },
    idol: {
      id: 'idol', name: 'Малый Идол', short: 'Идол',
      cost: { wood: 8, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true,
      favorOnBuild: 18, favorDecayReduction: 0.12, demolishFavorPenalty: 26, demolishMoralePenalty: 12,
      spanW: 2, spanH: 2, color: '#a855f7',
      desc: 'Дешёвый временный идол (2×2): сразу даёт +18 Милости и тормозит её падение (−0.12/ч), чтобы пережить старт до Алтаря. Внимание: снос Идола = святотатство (−26 Милости, −12 Морали)!'
    },
    altar: {
      id: 'altar', name: 'Алтарь даров', short: 'Алтарь',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_altars',
      onPedestalOnly: true,
      spanW: 6, spanH: 6, color: '#9b51e0',
      desc: 'Открывается через Манускрипты («Древние Алтари»). Ставится на Священный постамент (🏛️ · 6×6) и питает Ядро Пирамиды Энергией!'
    },
    crystal_bank: {
      id: 'crystal_bank', name: 'Кристалл-накопитель', short: 'Накоп.',
      cost: { wood: 16, copal: 6, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true,
      requiredTech: 'tech_energy_crystals',
      energyCapBonus: 800,
      spanW: 2, spanH: 2, color: '#00d4ff',
      desc: 'Увеличивает максимум хранимой Энергии на +800⚡.'
    },
    shield_crystal: {
      id: 'shield_crystal', name: 'Защитный кристалл', short: 'Защ.кр',
      cost: { wood: 14, copal: 4, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: true, buildable: true,
      requiredTech: 'tech_shields_1',
      shieldRadius: 48,
      spanW: 2, spanH: 2, color: '#06b6d4',
      desc: 'Ставится на орошённой земле у ручьёв. При включённой поддержке Щита в Пирамиде тянет Энергию по воде (+16⚡/ч) и поднимает локальный мини-купол.'
    },
    atlas: {
      id: 'atlas', name: '???', short: '???',
      cost: { wood: 60, copal: 25, energy: 1400 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isAtlas: true,
      requiredTech: 'tech_atlas_blueprint',
      spanW: 1, spanH: 1, color: '#00f5d4',
      desc: 'Древний чертёж Атлантиды. Требует 1400⚡ (больше базового лимита Пирамиды 1200⚡ — нужен Кристалл-накопитель!).'
    }
  },

  // 3 вкладки древа древних технологий: Пирамида | Ресурсы | Внешний мир (по 4 сквозных ветки в каждой)
  TECH_TABS: [
    { id: 'pyramid',   icon: '🔺', name: 'Пирамида',    cols: 4 },
    { id: 'resources', icon: '🪵', name: 'Ресурсы',     cols: 4 },
    { id: 'world',     icon: '🧭', name: 'Внешний мир', cols: 4 }
  ],

  // Уровень 0 + 5 Тиров (в рамках демо открывается максимум Тир I; Тиры II–V — витрина полной версии)
  TECH_TIERS: [
    {
      tier: 0,
      name: 'Уровень 0 · Глифы подножия',
      unlockedByDefault: true,
      demoLocked: false
    },
    {
      tier: 1,
      name: 'Тир I · Древние скрижали',
      unlockedByDefault: false,
      demoLocked: false,
      unlockTech: {
        id: 'tier_unlock_1',
        isTierUnlock: true,
        unlocksTier: 1,
        name: 'Древние скрижали (Тир I)',
        icon: '📜',
        durationHours: 6,
        cost: { wood: 20, copal: 0, energy: 0 },
        desc: 'Расшифровка жреческих табличек открывает Тир I во всех 3 вкладках технологий.'
      }
    },
    {
      tier: 2,
      name: 'Тир II · Кодекс Атлантиды',
      unlockedByDefault: false,
      demoLocked: true,
      unlockTech: {
        id: 'tier_unlock_2',
        isTierUnlock: true,
        unlocksTier: 2,
        demoLocked: true,
        name: 'Кодекс Атлантиды (Тир II)',
        icon: '📘',
        durationHours: 8,
        cost: { wood: 35, copal: 14, energy: 0 },
        desc: 'Глубокий пласт наследия Предтеч — открывается в полной версии после выхода за пределы плато.'
      }
    },
    {
      tier: 3,
      name: 'Тир III · Чертежи Зодчих',
      unlockedByDefault: false,
      demoLocked: true,
      unlockTech: {
        id: 'tier_unlock_3',
        isTierUnlock: true,
        unlocksTier: 3,
        demoLocked: true,
        name: 'Чертежи Зодчих (Тир III)',
        icon: '📐',
        durationHours: 10,
        cost: { wood: 55, copal: 24, energy: 0 },
        desc: 'Инженерные кодексы великих строителей Атлантиды.'
      }
    },
    {
      tier: 4,
      name: 'Тир IV · Сердце Обсидиана',
      unlockedByDefault: false,
      demoLocked: true,
      unlockTech: {
        id: 'tier_unlock_4',
        isTierUnlock: true,
        unlocksTier: 4,
        demoLocked: true,
        name: 'Сердце Обсидиана (Тир IV)',
        icon: '🖤',
        durationHours: 12,
        cost: { wood: 80, copal: 36, energy: 0 },
        desc: 'Тайны оживления камня, глубинных забоев Бездны и перестройки ядра Пирамиды.'
      }
    },
    {
      tier: 5,
      name: 'Тир V · Воля Предтеч',
      unlockedByDefault: false,
      demoLocked: true,
      unlockTech: {
        id: 'tier_unlock_5',
        isTierUnlock: true,
        unlocksTier: 5,
        demoLocked: true,
        name: 'Воля Предтеч (Тир V)',
        icon: '👑',
        durationHours: 15,
        cost: { wood: 110, copal: 50, energy: 0 },
        desc: 'Вершина древней цивилизации — технологии для выживания в финальном Апокалипсисе.'
      }
    }
  ],

  // Древо древних технологий (52 узла: Ур. 0 + Тир I работают в демо; Тиры II–V — витрина полной игры)
  TECHS: [
    // =========================================================================
    // ВКЛАДКА 1: 🔺 ПИРАМИДА (Кол.0 Энергия | Кол.1 Вода | Кол.2 Щиты | Кол.3 Алтари)
    // =========================================================================
    // Ур. 0
    {
      id: 'tech_energy_crystals', tab: 'pyramid', tier: 0, col: 0,
      name: 'Сосуды Атлантиды', icon: '💎', durationHours: 6, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['crystal_bank'],
      desc: 'Древние конденсаторы: открывает Кристалл-накопитель (+80 к лимиту Энергии Пирамиды).'
    },
    {
      id: 'tech_water_pressure_1', tab: 'pyramid', tier: 0, col: 1,
      name: 'Шлюзы напора I', icon: '🌊', durationHours: 6, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: [], effectLabel: 'Напор воды Пирамиды: ур. 2–3',
      desc: 'Схемы древних шлюзов: открывает Уровни воды 2 и 3 на Пирамиде (Кольца 3 и 4).'
    },
    {
      id: 'tech_altars', tab: 'pyramid', tier: 0, col: 3,
      name: 'Древние Алтари', icon: '🏛️', durationHours: 4, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['altar'],
      desc: 'Расшифровка ритуалов Предтеч: открывает Большой Алтарь на постаментах П3 для восполнения Энергии Пирамиды и Милости богов.'
    },
    // Тир I (граница демо)
    {
      id: 'tech_core_efficiency', tab: 'pyramid', tier: 1, col: 0,
      name: 'КПД ядра', icon: '⚡', durationHours: 7, cost: { wood: 14, copal: 4, energy: 0 },
      prereqs: ['tech_energy_crystals'], unlocks: [], effectLabel: 'Расход воды −25% · Алтари +20%⚡',
      desc: 'Снижает трату Энергии на подачу воды на 25% и повышает выработку Энергии в Алтарях на 20%.'
    },
    {
      id: 'tech_water_pressure_2', tab: 'pyramid', tier: 1, col: 1,
      name: 'Шлюзы напора II', icon: '🌊', durationHours: 8, cost: { wood: 16, copal: 6, energy: 0 },
      prereqs: ['tech_water_pressure_1'], unlocks: [], effectLabel: 'Напор воды Пирамиды: ур. 4 (водопады)',
      desc: 'Полная мощность гидросистемы: открывает Уровень воды 4 (5-е кольцо и водопады пара в лаву).'
    },
    {
      id: 'tech_shields_1', tab: 'pyramid', tier: 1, col: 2,
      name: 'Щит Пирамиды I', icon: '🛡️', durationHours: 7, cost: { wood: 16, copal: 6, energy: 0 },
      prereqs: [], unlocks: ['shield_crystal'], effectLabel: 'Купол Пояса 1 (⚡2.5/ч) + Защитный кристалл (+⚡1.4/ч)',
      desc: 'Открывает в Пирамиде вкл/выкл поддержки Щита (базовый купол на внутренний Пояс 1) и «Защитный кристалл» у водяных ручьёв для создания малых куполов на внешних кольцах. Не остужает землю.'
    },
    {
      id: 'tech_sacred_resonance', tab: 'pyramid', tier: 1, col: 3,
      name: 'Резонанс Алтарей', icon: '✨', durationHours: 7, cost: { wood: 14, copal: 6, energy: 0 },
      prereqs: [], unlocks: [], effectLabel: 'Алтари +30%⚡ и +30% Милости',
      desc: 'Рунная разметка жертвенников усиливает отдачу всех подношений в Алтарях на 30%.'
    },
    // Тир II (полная версия)
    {
      id: 'tech_storm_capacitors', tab: 'pyramid', tier: 2, col: 0, demoLocked: true,
      name: 'Грозовые батареи', icon: '🔋', durationHours: 9, cost: { wood: 24, copal: 10, energy: 0 },
      prereqs: ['tech_core_efficiency'], unlocks: [], effectLabel: 'Крупные накопители (+200⚡)',
      desc: 'Массивные кристаллические обелиски, удерживающие колоссальный запас Энергии перед бурями.'
    },
    {
      id: 'tech_aqueducts', tab: 'pyramid', tier: 2, col: 1, demoLocked: true,
      name: 'Напорные акведуки', icon: '💧', durationHours: 9, cost: { wood: 24, copal: 10, energy: 0 },
      prereqs: ['tech_water_pressure_2'], unlocks: [], effectLabel: 'Вода без потери давления до Пояса 4',
      desc: 'Каменные желоба Предтеч доводят воду до дальних колец при меньшей мощности насосов.'
    },
    {
      id: 'tech_deflector_obelisks', tab: 'pyramid', tier: 2, col: 2, demoLocked: true,
      name: 'Усиленные кристаллы', icon: '🗼', durationHours: 9, cost: { wood: 26, copal: 12, energy: 0 },
      prereqs: ['tech_shields_1'], unlocks: [], effectLabel: 'Радиус мини-куполов +35% · расход Щита −20%',
      desc: 'Огранка Защитных кристаллов расширяет их купола и снижает расход Энергии Пирамиды.'
    },
    {
      id: 'tech_grand_altar', tab: 'pyramid', tier: 2, col: 3, demoLocked: true,
      name: 'Великий Алтарь', icon: '🔥', durationHours: 9, cost: { wood: 24, copal: 12, energy: 0 },
      prereqs: ['tech_sacred_resonance'], unlocks: [], effectLabel: 'Сжигание 2 ресурсов одновременно',
      desc: 'Монументальное святилище с двойной бригадой носильщиков для быстрой подпитки Пирамиды.'
    },
    // Тир III (полная версия)
    {
      id: 'tech_shard_resonator', tab: 'pyramid', tier: 3, col: 0, demoLocked: true,
      name: 'Резонатор Осколков', icon: '💠', durationHours: 11, cost: { wood: 34, copal: 18, energy: 0 },
      prereqs: ['tech_storm_capacitors'], unlocks: [], effectLabel: 'Осколки Сердца дают ×2 Энергии',
      desc: 'Позволяет извлекать вдвое больше мощности из редчайших Осколков Сердца Атлантиды.'
    },
    {
      id: 'tech_deep_springs', tab: 'pyramid', tier: 3, col: 1, demoLocked: true,
      name: 'Глубинные родники', icon: '⛲', durationHours: 11, cost: { wood: 32, copal: 16, energy: 0 },
      prereqs: ['tech_aqueducts'], unlocks: [], effectLabel: 'Колодцы охлаждения без ручьёв',
      desc: 'Локальные источники холодной воды в глубине островов — спасают сухие участки плато.'
    },
    {
      id: 'tech_atlantis_dome', tab: 'pyramid', tier: 3, col: 2, demoLocked: true,
      name: 'Купол Атлантиды', icon: '🌐', durationHours: 12, cost: { wood: 40, copal: 22, energy: 0 },
      prereqs: ['tech_deflector_obelisks'], unlocks: [], effectLabel: 'Режим щита на всё плато (огромный расход ⚡)',
      desc: 'Открывает в Пирамиде режим сплошного купола на всё плато для кульминации кампании: сжигает колоссальный объём Энергии, но закрывает всю скалу целиком.'
    },
    {
      id: 'tech_priest_roads', tab: 'pyramid', tier: 3, col: 3, demoLocked: true,
      name: 'Жреческие тропы', icon: '⚡', durationHours: 10, cost: { wood: 30, copal: 14, energy: 0 },
      prereqs: ['tech_grand_altar'], unlocks: [], effectLabel: 'Доставка дани быстрее на +60%',
      desc: 'Каменные мостовые к Пирамиде сокращают задержку доставки жертв перед дедлайнами эр.'
    },
    // Тир IV (полная версия)
    {
      id: 'tech_golem_grid', tab: 'pyramid', tier: 4, col: 0, demoLocked: true,
      name: 'Энергосеть Големов', icon: '🤖', durationHours: 13, cost: { wood: 46, copal: 26, energy: 0 },
      prereqs: ['tech_shard_resonator'], unlocks: [], effectLabel: 'Содержание Големов −35%⚡',
      desc: 'Беспроводная подпитка каменных стражей от ядра Пирамиды снижает нагрузку на сеть.'
    },
    {
      id: 'tech_steam_curtain', tab: 'pyramid', tier: 4, col: 1, demoLocked: true,
      name: 'Паровой заслон', icon: '☁️', durationHours: 13, cost: { wood: 44, copal: 24, energy: 0 },
      prereqs: ['tech_deep_springs'], unlocks: [], effectLabel: 'Волна жара слабее на 50%',
      desc: 'Стена пара от водопадов 5-го кольца окутывает плато прохладным облачным щитом.'
    },
    {
      id: 'tech_wrath_absorber', tab: 'pyramid', tier: 4, col: 2, demoLocked: true,
      name: 'Поглотитель гнева', icon: '☄️', durationHours: 14, cost: { wood: 52, copal: 30, energy: 0 },
      prereqs: ['tech_atlantis_dome'], unlocks: [], effectLabel: 'Удары катаклизмов заряжают Ядро',
      desc: 'Часть разрушительной силы отбитых метеоритов и молний перенаправляется в Энергию Пирамиды.'
    },
    {
      id: 'tech_temple_atonement', tab: 'pyramid', tier: 4, col: 3, demoLocked: true,
      name: 'Храм Искупления', icon: '🏛️', durationHours: 13, cost: { wood: 46, copal: 24, energy: 0 },
      prereqs: ['tech_priest_roads'], unlocks: [], effectLabel: 'Шок от жертв снижен на 40%',
      desc: 'Торжественные ритуалы превращают ужас жертвоприношений в фанатичную стойкость племени.'
    },
    // Тир V (полная версия)
    {
      id: 'tech_supercore', tab: 'pyramid', tier: 5, col: 0, demoLocked: true,
      name: 'Сверхъядро Предтеч', icon: '🌟', durationHours: 16, cost: { wood: 70, copal: 40, energy: 0 },
      prereqs: ['tech_golem_grid'], unlocks: [], effectLabel: 'Лимит Энергии ×2 · нет перегрузок',
      desc: 'Пробуждение истинной мощности Пирамиды — город больше не зависит от хрупкого баланса батарей.'
    },
    {
      id: 'tech_eternal_flow', tab: 'pyramid', tier: 5, col: 1, demoLocked: true,
      name: 'Вечный поток', icon: '♾️', durationHours: 16, cost: { wood: 65, copal: 38, energy: 0 },
      prereqs: ['tech_steam_curtain'], unlocks: [], effectLabel: 'Расход Энергии на воду −75%',
      desc: 'Замкнутый гидроцикл Атлантиды питает все пять колец почти без затрат Энергии.'
    },
    {
      id: 'tech_godslayer_aegis', tab: 'pyramid', tier: 5, col: 2, demoLocked: true,
      name: 'Эгида Богоборцев', icon: '⚔️', durationHours: 18, cost: { wood: 85, copal: 50, energy: 0 },
      prereqs: ['tech_wrath_absorber'], unlocks: [], effectLabel: 'Выдерживает Апокалипсис при 0% Милости',
      desc: 'Бросает вызов самим богам: технологический щит позволяет выжить без единой жертвы.'
    },
    {
      id: 'tech_fiery_covenant', tab: 'pyramid', tier: 5, col: 3, demoLocked: true,
      name: 'Огненный завет', icon: '👑', durationHours: 16, cost: { wood: 70, copal: 42, energy: 0 },
      prereqs: ['tech_temple_atonement'], unlocks: [], effectLabel: 'Любой дар даёт Милость богов',
      desc: 'Высшая сделка с пантеоном: боги принимают любые подношения на Алтарях как священные.'
    },

    // =========================================================================
    // ВКЛАДКА 2: 🪵 РЕСУРСЫ (Кол.0 Дерево | Кол.1 Копал | Кол.2 Поля | Кол.3 Кухня/Обсидиан/Големы)
    // =========================================================================
    // Ур. 0
    {
      id: 'tech_forestry', tab: 'resources', tier: 0, col: 0,
      name: 'Глифы лесорубов', icon: '🌲', durationHours: 6, cost: { wood: 8, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['sawmill'],
      desc: 'Открывает Лесопилку для вырубки бесшовных лесных рощ и расчистки места под город.'
    },
    {
      id: 'tech_copal_harvest', tab: 'resources', tier: 0, col: 1,
      name: 'Ритуал смолы', icon: '🌳', durationHours: 6, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['copal_collector'],
      desc: 'Открывает Сборщик копала — ставится рядом со Священной Сейбой для сбора смолы.'
    },
    {
      id: 'tech_agriculture', tab: 'resources', tier: 0, col: 2,
      name: 'Схемы орошения', icon: '🌽', durationHours: 6, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['farm', 'field'],
      desc: 'Открывает Ферму маиса и Поля (1×1 в радиусе фермы) — стабильный урожай вместо дикого сбора.'
    },
    {
      id: 'tech_kitchen', tab: 'resources', tier: 0, col: 3,
      name: 'Каменный очаг', icon: '🔥', durationHours: 6, cost: { wood: 8, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['kitchen'],
      desc: 'Открывает Кухню! Без неё люди едят сырой маис 1:1 и запасы тают; Кухня превращает 1 маис в 2 пайка.'
    },
    // Тир I (граница демо)
    {
      id: 'tech_sharp_saws', tab: 'resources', tier: 1, col: 0,
      name: 'Острые пилы', icon: '🪚', durationHours: 7, cost: { wood: 14, copal: 4, energy: 0 },
      prereqs: ['tech_forestry'], unlocks: [], effectLabel: 'Лесопилки +35% к добыче',
      desc: 'Ускоряет вырубку лесных массивов и выработку древесины в Лесопилках на 35%.'
    },
    {
      id: 'tech_deep_copal', tab: 'resources', tier: 1, col: 1,
      name: 'Глубинные копи', icon: '⛏️', durationHours: 8, cost: { wood: 16, copal: 6, energy: 0 },
      prereqs: ['tech_copal_harvest'], unlocks: ['copal_mine'],
      desc: 'Открывает Шахту копала — строится поверх Янтарного разлома под усохшей Сейбой (бесконечная добыча).'
    },
    {
      id: 'tech_fertile_silt', tab: 'resources', tier: 1, col: 2,
      name: 'Плодородный ил', icon: '🌾', durationHours: 7, cost: { wood: 14, copal: 4, energy: 0 },
      prereqs: ['tech_agriculture'], unlocks: [], effectLabel: 'Урожай Ферм +35%',
      desc: 'Обогащение орошаемых грядок повышает сбор сырой кукурузы на всех Фермах на 35%.'
    },
    {
      id: 'tech_feasts', tab: 'resources', tier: 1, col: 3,
      name: 'Сытные пайки', icon: '🍞', durationHours: 7, cost: { wood: 14, copal: 4, energy: 0 },
      prereqs: ['tech_kitchen'], unlocks: [], effectLabel: 'Кухня +25% пайков из маиса',
      desc: 'Экономная готовка на пару: Кухни выдают на 25% больше готовых пайков из того же урожая.'
    },
    // Тир II (полная версия)
    {
      id: 'tech_obsidian_axes', tab: 'resources', tier: 2, col: 0, demoLocked: true,
      name: 'Обсидиановые топоры', icon: '🪓', durationHours: 9, cost: { wood: 22, copal: 10, energy: 0 },
      prereqs: ['tech_sharp_saws'], unlocks: [], effectLabel: 'Вырубка +60% · +30% дерева с рощи',
      desc: 'Бритвенные лезвия из вулканического стекла выжимают максимум брёвен из каждой рощи.'
    },
    {
      id: 'tech_horizon_2', tab: 'resources', tier: 2, col: 1, demoLocked: true,
      name: 'Горизонт II: Крепи', icon: '🪜', durationHours: 10, cost: { wood: 26, copal: 12, energy: 0 },
      prereqs: ['tech_deep_copal'], unlocks: [], effectLabel: 'Шахта ×2.5 добычи (жрёт дерево на крепи)',
      desc: 'Рискованное углубление шахты: огромный поток копала ценой постоянного расхода дерева и риска обвалов.'
    },
    {
      id: 'tech_cascade_terraces', tab: 'resources', tier: 2, col: 2, demoLocked: true,
      name: 'Каскадные террасы', icon: '🌿', durationHours: 9, cost: { wood: 24, copal: 10, energy: 0 },
      prereqs: ['tech_fertile_silt'], unlocks: [], effectLabel: '1 поле = 2 фермера · стойкость к жаре',
      desc: 'Ступенчатые грядки удваивают отдачу каждого орошённого поля на тесном плато.'
    },
    {
      id: 'tech_obsidian_cut', tab: 'resources', tier: 2, col: 3, demoLocked: true,
      name: 'Резка обсидиана', icon: '⬛', durationHours: 10, cost: { wood: 26, copal: 12, energy: 0 },
      prereqs: ['tech_feasts'], unlocks: [], effectLabel: 'Вулканические карьеры на Поясе 4',
      desc: 'Открывает добычу вулканического обсидиана у кромки лавы (травмоопасно для обычных рабочих).'
    },
    // Тир III (полная версия)
    {
      id: 'tech_cliff_winches', tab: 'resources', tier: 3, col: 0, demoLocked: true,
      name: 'Скальные лебёдки', icon: '🏗️', durationHours: 11, cost: { wood: 34, copal: 16, energy: 0 },
      prereqs: ['tech_obsidian_axes'], unlocks: [], effectLabel: 'Бесконечный подъём леса со склонов',
      desc: 'Канатные подъёмники на краю плато вытягивают стволы из нижних джунглей без вырубки города.'
    },
    {
      id: 'tech_shaft_ventilation', tab: 'resources', tier: 3, col: 1, demoLocked: true,
      name: 'Вентиляция стволов', icon: '💨', durationHours: 11, cost: { wood: 34, copal: 18, energy: 0 },
      prereqs: ['tech_horizon_2'], unlocks: [], effectLabel: 'Риск газа и обвалов в шахтах −50%',
      desc: 'Паровые вытяжки откачивают ядовитый вулканический газ из глубоких янтарных забоев.'
    },
    {
      id: 'tech_atlantean_greenhouses', tab: 'resources', tier: 3, col: 2, demoLocked: true,
      name: 'Оранжереи Атлантов', icon: '🏡', durationHours: 12, cost: { wood: 38, copal: 18, energy: 0 },
      prereqs: ['tech_cascade_terraces'], unlocks: [], effectLabel: 'Теплицы работают даже в катаклизм',
      desc: 'Стеклянные купола с автополивом защищают посевы от каменного дождя и волн жара.'
    },
    {
      id: 'tech_blade_forge', tab: 'resources', tier: 3, col: 3, demoLocked: true,
      name: 'Кузница обсидиана', icon: '🗡️', durationHours: 12, cost: { wood: 36, copal: 20, energy: 0 },
      prereqs: ['tech_obsidian_cut'], unlocks: [], effectLabel: 'Обсидиановые инструменты +25% ко всему',
      desc: 'Мастерская обсидиановых лезвий для врачей, шахтёров и ритуальных ножей жрецов.'
    },
    // Тир IV (полная версия)
    {
      id: 'tech_steam_sawmills', tab: 'resources', tier: 4, col: 0, demoLocked: true,
      name: 'Паровые лесопилки', icon: '⚙️', durationHours: 13, cost: { wood: 48, copal: 24, energy: 0 },
      prereqs: ['tech_cliff_winches'], unlocks: [], effectLabel: 'Выработка дерева ×2 за счёт Энергии',
      desc: 'Механизированная распиловка покрывает прожорливый расход крепей на глубоких горизонтах.'
    },
    {
      id: 'tech_horizon_3', tab: 'resources', tier: 4, col: 1, demoLocked: true,
      name: 'Горизонт III: Бездна', icon: '🌋', durationHours: 14, cost: { wood: 54, copal: 28, energy: 0 },
      prereqs: ['tech_shaft_ventilation'], unlocks: [], effectLabel: 'Колоссальный копал + добыча Осколков',
      desc: 'Смертельно опасный третий горизонт разлома — идеальное место работы для бессмертных Големов.'
    },
    {
      id: 'tech_butchery', tab: 'resources', tier: 4, col: 2, demoLocked: true,
      name: 'Мясницкие дворы', icon: '🥩', durationHours: 13, cost: { wood: 46, copal: 22, energy: 0 },
      prereqs: ['tech_atlantean_greenhouses'], unlocks: [], effectLabel: 'Забой скота и мясные рецепты Кухни',
      desc: 'Переработка мяса вместе с кукурузой даёт калорийные пайки и останавливает болезни.'
    },
    {
      id: 'tech_golem_foundry', tab: 'resources', tier: 4, col: 3, demoLocked: true,
      name: 'Литейная Големов', icon: '🗿', durationHours: 15, cost: { wood: 60, copal: 32, energy: 0 },
      prereqs: ['tech_blade_forge'], unlocks: [], effectLabel: 'Сборка Обсидиановых Големов (автоматизация)',
      desc: 'Оживление каменных стражей из обсидиана и Осколка Сердца — не боятся газа, жара и бунтов.'
    },
    // Тир V (полная версия)
    {
      id: 'tech_golem_loggers', tab: 'resources', tier: 5, col: 0, demoLocked: true,
      name: 'Авто-добыча Големов', icon: '🦾', durationHours: 16, cost: { wood: 72, copal: 40, energy: 0 },
      prereqs: ['tech_steam_sawmills'], unlocks: [], effectLabel: 'Големы на лебёдках и карьерах 24/7',
      desc: 'Полная автоматизация лесоповала и обсидиановых карьеров без риска человеческих жизней.'
    },
    {
      id: 'tech_amber_refining', tab: 'resources', tier: 5, col: 1, demoLocked: true,
      name: 'Янтарный перегон', icon: '🧪', durationHours: 16, cost: { wood: 70, copal: 42, energy: 0 },
      prereqs: ['tech_horizon_3'], unlocks: [], effectLabel: 'Очищенный копал даёт ×2 Энергии',
      desc: 'Алхимическая очистка глубинной смолы превращает каждую единицу копала в чистое топливо.'
    },
    {
      id: 'tech_feast_abundance', tab: 'resources', tier: 5, col: 2, demoLocked: true,
      name: 'Пир изобилия', icon: '🍲', durationHours: 16, cost: { wood: 68, copal: 36, energy: 0 },
      prereqs: ['tech_butchery'], unlocks: [], effectLabel: 'Комбо-пайки ×3 сытности + Мораль',
      desc: 'Сочетание кукурузы и мяса полностью побеждает голод даже при перенаселённом плато.'
    },
    {
      id: 'tech_awakened_legion', tab: 'resources', tier: 5, col: 3, demoLocked: true,
      name: 'Пробуждённый Легион', icon: '⚡', durationHours: 18, cost: { wood: 85, copal: 48, energy: 0 },
      prereqs: ['tech_golem_foundry'], unlocks: [], effectLabel: 'Големы +50% скорости · сами тушат пожары',
      desc: 'Вершина механики Атлантиды: каменные стражи заменяют людей на самых гибельных рубежах.'
    },

    // =========================================================================
    // ВКЛАДКА 3: 🧭 ВНЕШНИЙ МИР (Кол.0 Врата/Материк | Кол.1 Быт/Защита | Кол.2 Пленники/Порядок | Кол.3 Охота/Племена)
    // =========================================================================
    // Ур. 0
    {
      id: 'tech_gate_study', tab: 'world', tier: 0, col: 0,
      name: 'Загадка Врат', icon: '🔎', durationHours: 6, cost: { wood: 10, copal: 0, energy: 0 },
      prereqs: [], unlocks: [], effectLabel: 'Приоткрывает смысл тайного глифа «???»',
      desc: 'На северном краю плато в камень вросли древние Врата, смотрящие прямо в бездну лавы. Шаманы уверены: за ними скрыт замысел Предтеч.'
    },
    {
      id: 'tech_bathhouse', tab: 'world', tier: 0, col: 1,
      name: 'Паровые купальни', icon: '♨️', durationHours: 6, cost: { wood: 12, copal: 0, energy: 0 },
      prereqs: [], unlocks: ['bathhouse'],
      desc: 'Открывает Баню — помогает племени справляться со стрессом жизни над лавой и жертвами.'
    },
    {
      id: 'tech_faster_gathering', tab: 'world', tier: 0, col: 2,
      name: 'Разведка плато', icon: '🗺️', durationHours: 4, cost: { wood: 8, copal: 0, energy: 0 },
      prereqs: [], unlocks: [], effectLabel: 'Сбор находок на плато +35%',
      desc: 'Организованные вылазки к диким кучам и кристаллам ускоряют ручной сбор на 35%.'
    },
    // Тир I (граница демо)
    {
      id: 'tech_atlas_blueprint', tab: 'world', tier: 1, col: 0, isMystery: true,
      name: '???', icon: '✦', durationHours: 8, cost: { wood: 16, copal: 8, energy: 0 },
      prereqs: ['tech_gate_study'], unlocks: ['atlas'],
      lockedDesc: 'Неведомый символ, высеченный глубже всех остальных скрижалей. Его смысл скрыт — сначала изучи северные Врата.',
      desc: 'Символы у Врат отзываются глухим эхом из-под кипящей лавы. Никто не знает, что скрыто в бездне — но древние возвели Пирамиду именно ради этого.'
    },
    {
      id: 'tech_sturdy_roofs', tab: 'world', tier: 1, col: 1,
      name: 'Крепкие кровли', icon: '🏠', durationHours: 7, cost: { wood: 16, copal: 4, energy: 0 },
      prereqs: ['tech_bathhouse'], unlocks: [], effectLabel: 'Хижины: 8 мест · пожар −50%',
      desc: 'Укрытия от внешнего мира плато: хижины вмещают по 8 человек и горят вдвое медленнее от камней.'
    },
    // Тир II (полная версия)
    {
      id: 'tech_forward_camp', tab: 'world', tier: 2, col: 0, demoLocked: true,
      name: 'Запредельный берег', icon: '⛺', durationHours: 9, cost: { wood: 26, copal: 10, energy: 0 },
      prereqs: ['tech_atlas_blueprint'], unlocks: [], effectLabel: 'Первый аванпост на большой земле',
      desc: 'Передовой лагерь за пределами лавового кольца — отправная точка для дальних экспедиций.'
    },
    {
      id: 'tech_fire_station', tab: 'world', tier: 2, col: 1, demoLocked: true,
      name: 'Пожарный пост', icon: '🧯', durationHours: 9, cost: { wood: 24, copal: 10, energy: 0 },
      prereqs: ['tech_sturdy_roofs'], unlocks: [], effectLabel: 'Дежурные бригады мгновенно тушат пожары',
      desc: 'Выделенные пожарные расчёты с запасом воды спасают кварталы во время Каменного дождя.'
    },
    {
      id: 'tech_captive_cages', tab: 'world', tier: 2, col: 2, demoLocked: true,
      name: 'Клетки пленных', icon: '⛓️', durationHours: 10, cost: { wood: 28, copal: 12, energy: 0 },
      prereqs: ['tech_faster_gathering'], unlocks: [], effectLabel: 'Содержание пленников для работ и жертв',
      desc: 'Позволяет держать захваченных в походах пленников: дешёвый труд, но риск кровавого бунта.'
    },
    {
      id: 'tech_wild_hunting', tab: 'world', tier: 2, col: 3, demoLocked: true,
      name: 'Загонная охота', icon: '🏹', durationHours: 9, cost: { wood: 24, copal: 10, energy: 0 },
      prereqs: [], unlocks: [], effectLabel: 'Отлов диких кабанов и пекари в джунглях',
      desc: 'Охотничьи отряды приносят с большой земли дичь и живой скот для разведения.'
    },
    // Тир III (полная версия)
    {
      id: 'tech_jungle_pathfinders', tab: 'world', tier: 3, col: 0, demoLocked: true,
      name: 'Следопыты джунглей', icon: '🧭', durationHours: 11, cost: { wood: 34, copal: 16, energy: 0 },
      prereqs: ['tech_forward_camp'], unlocks: [], effectLabel: '+1 отряд разведки · скорость +40%',
      desc: 'Опытные проводники прокладывают безопасные тропы вглубь материка и быстрее находят руины.'
    },
    {
      id: 'tech_infirmary', tab: 'world', tier: 3, col: 1, demoLocked: true,
      name: 'Лазарет травников', icon: '⚕️', durationHours: 11, cost: { wood: 34, copal: 16, energy: 0 },
      prereqs: ['tech_fire_station'], unlocks: [], effectLabel: 'Лечение ожогов, укусов и газа ×3 быстрее',
      desc: 'Специализированная лечебница спасает рабочих после аварий в шахтах и ночных набегов змей.'
    },
    {
      id: 'tech_watchtowers', tab: 'world', tier: 3, col: 2, demoLocked: true,
      name: 'Дозорные башни', icon: '👁️', durationHours: 11, cost: { wood: 36, copal: 18, energy: 0 },
      prereqs: ['tech_captive_cages'], unlocks: [], effectLabel: 'Подавление бунтов пленных и охрана складов',
      desc: 'Вооружённые стражи удерживают переполненные клетки от восстаний и поджогов.'
    },
    {
      id: 'tech_livestock_pens', tab: 'world', tier: 3, col: 3, demoLocked: true,
      name: 'Стойла скота', icon: '🦙', durationHours: 11, cost: { wood: 36, copal: 16, energy: 0 },
      prereqs: ['tech_wild_hunting'], unlocks: [], effectLabel: 'Разведение скота на плато (корм маисом)',
      desc: 'Живой резерв пищи и самое желанное подношение богам в Эру Плодородия.'
    },
    // Тир IV (полная версия)
    {
      id: 'tech_ruins_excavation', tab: 'world', tier: 4, col: 0, demoLocked: true,
      name: 'Раскопки Атлантиды', icon: '🏺', durationHours: 14, cost: { wood: 50, copal: 26, energy: 0 },
      prereqs: ['tech_jungle_pathfinders'], unlocks: [], effectLabel: 'Добыча Осколков Сердца в руинах',
      desc: 'Тяжёлые археологические экспедиции в затопленные храмы Предтеч за редчайшими Осколками.'
    },
    {
      id: 'tech_stone_houses', tab: 'world', tier: 4, col: 1, demoLocked: true,
      name: 'Каменные дома', icon: '🏛️', durationHours: 13, cost: { wood: 48, copal: 24, energy: 0 },
      prereqs: ['tech_infirmary'], unlocks: [], effectLabel: 'Дома на 10 человек · не горят · +Мораль',
      desc: 'Монументальная каменная кладка превращает палаточный лагерь в неприступную крепость.'
    },
    {
      id: 'tech_shaman_tribunal', tab: 'world', tier: 4, col: 2, demoLocked: true,
      name: 'Суд Шаманов', icon: '⚖️', durationHours: 13, cost: { wood: 48, copal: 24, energy: 0 },
      prereqs: ['tech_watchtowers'], unlocks: [], effectLabel: 'Снижает риск бунта граждан против богов',
      desc: 'Жреческий совет и книга эдиктов удерживают расколотое общество от анархии.'
    },
    {
      id: 'tech_diplomacy_raids', tab: 'world', tier: 4, col: 3, demoLocked: true,
      name: 'Послы и набеги', icon: '🚩', durationHours: 14, cost: { wood: 52, copal: 26, energy: 0 },
      prereqs: ['tech_livestock_pens'], unlocks: [], effectLabel: 'Торговля с сёлами или рейды за пленными',
      desc: 'Выбор пути во внешнем мире: принимать добровольцев союзом или брать дань силой.'
    },
    // Тир V (полная версия)
    {
      id: 'tech_mainland_caravans', tab: 'world', tier: 5, col: 0, demoLocked: true,
      name: 'Караваны материка', icon: '🐫', durationHours: 16, cost: { wood: 74, copal: 40, energy: 0 },
      prereqs: ['tech_ruins_excavation'], unlocks: [], effectLabel: 'Регулярные поставки с аванпостов на плато',
      desc: 'Непрерывный путь снабжения с большой земли питает столицу ресурсами материка.'
    },
    {
      id: 'tech_noble_palaces', tab: 'world', tier: 5, col: 1, demoLocked: true,
      name: 'Дворцы Солнца', icon: '☀️', durationHours: 16, cost: { wood: 70, copal: 38, energy: 0 },
      prereqs: ['tech_stone_houses'], unlocks: [], effectLabel: 'Высокая рождаемость и максимальный комфорт',
      desc: 'Возрождение величия цивилизации майя прямо над кипящим лавовым озером.'
    },
    {
      id: 'tech_iron_order', tab: 'world', tier: 5, col: 2, demoLocked: true,
      name: 'Абсолютный порядок', icon: '🦅', durationHours: 17, cost: { wood: 78, copal: 44, energy: 0 },
      prereqs: ['tech_shaman_tribunal'], unlocks: [], effectLabel: 'Город не бунтует даже в Апокалипсис',
      desc: 'Железная дисциплина храмовой стражи и единая воля перед лицом конца света.'
    },
    {
      id: 'tech_tribal_union', tab: 'world', tier: 5, col: 3, demoLocked: true,
      name: 'Союз Племён', icon: '🤝', durationHours: 17, cost: { wood: 76, copal: 42, energy: 0 },
      prereqs: ['tech_diplomacy_raids'], unlocks: [], effectLabel: 'Приток переселенцев и дань соседних сёл',
      desc: 'Все племена материка признают власть Пирамиды и шлют людей и дары на плато.'
    }
  ],

  ERAS: [
    { id: 1, name: 'Эра I: Пробуждение', startDay: 1, endDay: 3, favored: 'wood', favoredLabel: 'Дерево', judgmentFavor: 50, cataclysm: null, cataclysmLabel: 'Затишье' },
    { id: 2, name: 'Эра II: Дыхание лавы', startDay: 4, endDay: 5, favored: 'foodRaw', favoredLabel: 'Сырая еда', judgmentFavor: 60, cataclysm: 'heatwave', cataclysmLabel: 'Волна жара' },
    { id: 3, name: 'Эра III: Гнев неба', startDay: 6, endDay: 8, favored: 'copal', favoredLabel: 'Копал', judgmentFavor: 68, cataclysm: 'rockfall', cataclysmLabel: 'Каменный дождь' },
    { id: 4, name: 'Эра IV: Отравленный дождь', startDay: 9, endDay: 11, favored: 'copal', favoredLabel: 'Копал', judgmentFavor: 74, cataclysm: 'acid_rain', cataclysmLabel: 'Отравленный дождь' },
    { id: 5, name: 'Эра V: Испытание богов', startDay: 12, endDay: 99, favored: 'copal', favoredLabel: 'Копал', judgmentFavor: 80, cataclysm: 'rockfall', cataclysmLabel: 'Каменный дождь + Жар' }
  ]
};

// Подхватываем кастомные размеры зданий из редактора сетки (grid_lab.html -> localStorage.twd_map_cfg.buildingSizes)
try {
  const _savedCfg = JSON.parse(localStorage.getItem('twd_map_cfg') || 'null');
  if (_savedCfg && _savedCfg.schemaVer === 6 && Array.isArray(_savedCfg.editorCounts) && _savedCfg.buildingSizes && typeof _savedCfg.buildingSizes === 'object') {
    for (const [bId, pair] of Object.entries(_savedCfg.buildingSizes)) {
      if (window.TWD_CONFIG.BUILDINGS[bId] && Array.isArray(pair) && pair.length === 2) {
        const w = Math.max(1, Math.min(8, Math.round(Number(pair[0]) || 1)));
        const h = Math.max(1, Math.min(8, Math.round(Number(pair[1]) || 1)));
        window.TWD_CONFIG.BUILDINGS[bId].spanW = w;
        window.TWD_CONFIG.BUILDINGS[bId].spanH = h;
      }
    }
  }
} catch (_) {}
