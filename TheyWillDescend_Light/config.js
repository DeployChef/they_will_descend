// TWD Light v0.4 — Центральный конфиг баланса (5 колец, 14 рядов, 396 секций, 2 раскладки карты)
window.TWD_CONFIG = {
  // Время: 1 игровой день = 60 реальных секунд на скорости 1x (15 дней = 15 минут)
  SECONDS_PER_DAY: 60,
  NIGHT_START_HOUR: 20,
  NIGHT_END_HOUR: 6,

  // Стартовые значения (30 паломников, 1 палатка, 1 склад)
  START_POPULATION: 30,
  START_WOOD: 48,
  START_FOOD_RAW: 12,
  START_RATIONS: 26,
  START_COPAL: 0,
  START_CRYSTALS: 0,
  START_ENERGY: 0,
  BASE_MAX_ENERGY: 120,
  START_FAVOR: 65,
  START_MORALE: 75,

  // Потребление и выживание
  FOOD_PER_CITIZEN_PER_DAY: 1.0,
  STARVATION_DAYS_TO_DIE: 1.6,
  CHILD_GROW_DAYS: 2.5,
  BIRTH_MORALE_THRESHOLD: 78,
  BIRTH_CHECK_INTERVAL_HOURS: 18,
  BIRTH_CHANCE: 0.22,

  // Мощность воды Пирамиды (уровни 0..4)
  WATER_ENERGY_COST_PER_HOUR: {
    0: 0,
    1: 0.9,
    2: 2.0,
    3: 3.6,
    4: 5.8
  },

  // Жертвы и Кристалл
  SACRIFICE_FAVOR_GAIN: 36,
  SACRIFICE_MORALE_DROP: 18,
  CRYSTAL_ENERGY_BURST: 90,

  // Милость богов
  FAVOR_DECAY_PER_HOUR: 0.55,

  // Ночные опасности
  ENABLE_ROCKS: true,
  ENABLE_SNAKES: true,
  BASE_ROCK_INTERVAL_SEC: 9.0,
  SNAKE_CHECK_INTERVAL_HOURS: 3,
  BASE_SNAKE_BITE_CHANCE: 0.08,

  // Температура земли (0 = прохладная, 1 = раскалённая; остывает быстрее, нагревается медленнее)
  GROUND_COOL_SEC: 4.0,
  GROUND_HEAT_SEC: 18.0,
  GROUND_COOL_THRESHOLD: 0.55,

  // Строительство
  STREAM_BUILD_TIME: 4.5,
  BUILDING_MAX_BUILDERS: 5,

  // Бунты
  RIOT_MORALE_THRESHOLD: 28,

  // Ценность ресурсов при сжигании в Алтаре
  ALTAR_OFFERINGS: {
    wood:    { energy: 8,  favorIfFavored: 9,  amountPerTrip: 4 },
    foodRaw: { energy: 10, favorIfFavored: 11, amountPerTrip: 4 },
    copal:   { energy: 22, favorIfFavored: 16, amountPerTrip: 3 }
  },

  // Каталог построек (spanW = ширина в ячейках, spanH = глубина в рядах)
  BUILDINGS: {
    tent: {
      id: 'tent', name: 'Стартовая палатка', short: 'Палатка',
      cost: { wood: 0, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 6, needsWater: false, buildable: false,
      spanW: 1, spanH: 1, color: '#a3825c',
      desc: 'Временное укрытие паломников (6 мест · 1×1).'
    },
    warehouse: {
      id: 'warehouse', name: 'Стартовый склад', short: 'Склад',
      cost: { wood: 0, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: false,
      spanW: 1, spanH: 1, color: '#8c6d46',
      desc: 'Место хранения собранных ресурсов (1×1).'
    },
    stream: {
      id: 'stream', name: 'Ручей (секция)', short: 'Ручей',
      cost: { wood: 2, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isStream: true,
      spanW: 1, spanH: 1, color: '#00d4ff',
      desc: 'Проложить 1 секцию узкого ручья (можно вести с зажатой ЛКМ). Остужает соседние клетки и запитывает кольца.'
    },
    delete_stream: {
      id: 'delete_stream', name: 'Снос ручья', short: 'Снос',
      cost: { wood: 0, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isDeleteStream: true,
      spanW: 1, spanH: 1, color: '#ef4444',
      desc: 'Удалить секцию рукотворного ручья (возвращает 1 🪵).'
    },
    hut: {
      id: 'hut', name: 'Жилая хижина', short: 'Хижина',
      cost: { wood: 12, copal: 0, energy: 0 },
      maxWorkers: 0, housing: 6, needsWater: false, buildable: true,
      spanW: 1, spanH: 1, color: '#b47b48',
      desc: '6 спальных мест (1×1). Спасает ночью от змей и лавовых камней.'
    },
    sawmill: {
      id: 'sawmill', name: 'Лесопилка', short: 'Лесоп.',
      cost: { wood: 12, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      prodPerWorkerHour: 2.2,
      spanW: 2, spanH: 2, color: '#7c5e3c',
      desc: 'Добывает Дерево (до 3 рабочих · 2×2).'
    },
    copal_mine: {
      id: 'copal_mine', name: 'Копи копала', short: 'Копал',
      cost: { wood: 18, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: false, buildable: true,
      prodPerWorkerHour: 1.4,
      crystalChancePerHour: 0.04,
      spanW: 2, spanH: 2, color: '#d99b26',
      desc: 'Добывает Копал и изредка находит Кристалл энергии (2×2).'
    },
    farm: {
      id: 'farm', name: 'Ферма маиса', short: 'Ферма',
      cost: { wood: 12, copal: 0, energy: 0 },
      maxWorkers: 3, housing: 0, needsWater: true, buildable: true,
      prodPerWorkerHour: 2.1,
      spanW: 2, spanH: 2, color: '#4d9a3e',
      desc: 'Выращивает сырую еду (2×2). Требует остуженную водой зону!'
    },
    kitchen: {
      id: 'kitchen', name: 'Кухня', short: 'Кухня',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: true, buildable: true,
      rawInPerWorkerHour: 2.2,
      rationsOutMultiplier: 2.0,
      spanW: 2, spanH: 1, color: '#c25938',
      desc: 'Превращает 1 сырую еду в 2 пайка (2×1). Требует воду!'
    },
    bathhouse: {
      id: 'bathhouse', name: 'Баня', short: 'Баня',
      cost: { wood: 16, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: true, buildable: true,
      moraleBonus: 18,
      spanW: 2, spanH: 2, color: '#2d9cdb',
      desc: 'Отдых и развлечение: поднимает Довольство живых (2×2). Требует воду!'
    },
    altar: {
      id: 'altar', name: 'Алтарь даров', short: 'Алтарь',
      cost: { wood: 14, copal: 0, energy: 0 },
      maxWorkers: 2, housing: 0, needsWater: false, buildable: true,
      spanW: 2, spanH: 1, color: '#9b51e0',
      desc: 'Носит 1 выбранный ресурс в Пирамиду → Энергия + Милость богов (2×1).'
    },
    crystal_bank: {
      id: 'crystal_bank', name: 'Кристалл-накопитель', short: 'Накоп.',
      cost: { wood: 16, copal: 6, energy: 0 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true,
      energyCapBonus: 80,
      spanW: 1, spanH: 1, color: '#00d4ff',
      desc: 'Увеличивает максимум хранимой Энергии на +80 (1×1).'
    },
    atlas: {
      id: 'atlas', name: '???', short: '???',
      cost: { wood: 60, copal: 25, energy: 140 },
      maxWorkers: 0, housing: 0, needsWater: false, buildable: true, isAtlas: true,
      spanW: 1, spanH: 1, color: '#00f5d4',
      desc: 'Древний чертёж Атлантиды. Накопи ресурсы и активируй, чтобы узнать, что спит под лавой.'
    }
  },

  ERAS: [
    { id: 1, name: 'Эра I: Пробуждение', startDay: 1, endDay: 3, favored: 'wood', favoredLabel: 'Дерево', cataclysm: null, cataclysmLabel: 'Затишье' },
    { id: 2, name: 'Эра II: Дыхание лавы', startDay: 4, endDay: 5, favored: 'foodRaw', favoredLabel: 'Сырая еда', cataclysm: 'heatwave', cataclysmLabel: 'Волна жара' },
    { id: 3, name: 'Эра III: Гнев неба', startDay: 6, endDay: 8, favored: 'copal', favoredLabel: 'Копал', cataclysm: 'rockfall', cataclysmLabel: 'Каменный дождь' },
    { id: 4, name: 'Эра IV: Ползучая тень', startDay: 9, endDay: 11, favored: 'copal', favoredLabel: 'Копал', cataclysm: 'snakes', cataclysmLabel: 'Нашествие змей' },
    { id: 5, name: 'Эра V: Испытание богов', startDay: 12, endDay: 99, favored: 'copal', favoredLabel: 'Копал', cataclysm: 'rockfall', cataclysmLabel: 'Каменный дождь + Жар' }
  ]
};
