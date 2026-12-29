// TWD Light v0.4 — Симуляция: 30 паломников, ручное назначение, посекционные ручьи, 2 раскладки карты, голод, ночь, боги и Атлант
window.TWDSim = (function () {
  const M = window.TWDMap;

  function createInitialState(mapLayout = 'even') {
    const C = window.TWD_CONFIG;
    const piles = M.createStarterPiles();
    const features = M.createMapFeatures();
    const fernMask = M.createFernMask();

    // Единственная стартовая постройка — неразрушимый Главный склад (4×4 ровно над Пирамидой на 12 часах, отступ 1 кл.)
    const b0 = M.BELTS[0];
    const whW = b0.rows >= 4 ? Math.min(4, b0.count) : 2;
    const whH = Math.min(4, Math.max(1, b0.rows - 1));
    const whRow = b0.rows >= 2 ? 1 : 0;
    const whCol = (b0.count - Math.floor(whW / 2)) % b0.count;
    const whGeom = M.getBuildingGeometry(1, whCol, whRow, whW, whH);

    const buildings = [
      { id: 'b-wh-0', typeId: 'warehouse', x: whGeom.x, y: whGeom.y, beltId: 1, geom: whGeom, workers: 0, onFire: false, fireProgress: 0, hp: 100, constructing: false, buildProgress: 1, buildTime: 1 }
    ];

    const citizens = [];
    for (let i = 0; i < C.START_POPULATION; i++) {
      const p = M.polar(58 + Math.random() * 28, Math.random() * 360);
      citizens.push({
        id: 'c-' + i, x: p.x, y: p.y, tx: p.x, ty: p.y,
        isChild: false, growTimer: 0, hungerDays: 0, sickTimer: 0, rioting: false,
        assignedBuildingId: null, targetPileId: null, buildTargetId: null, buildSegKey: null,
        homeBuildingId: null, sleepingInside: false, sleepSpot: null,
        state: 'idle', carryType: null, workTimer: Math.random() * 2,
        speed: (C.CITIZEN_SPEED_MIN || 22) + Math.random() * ((C.CITIZEN_SPEED_MAX || 26) - (C.CITIZEN_SPEED_MIN || 22)),
        heatExposure: 0, sawmillCarry: 0, sawmillChopTimer: 0
      });
    }

    const state = {
      timeSec: 0, day: 1, hour: 7.0, speed: 1, paused: false,
      gameOver: false, victory: false, endReason: '',
      atlasCutscene: { active: false, progress: 0 },

      mapLayout,                 // 'even' (Ровные кольца + 6 островов) | 'glyph' (3 дуги + Сюрикен 6)
      waterLevel: 0,             // 0..4 (старт с 0 — самотёк у Пирамиды)
      waterFlowLevel: 0,         // Плавный текущий уровень разлива воды (тянется к waterLevel)
      shieldActive: false,       // Активный энергетический купол Пирамиды (открывается через Щит Пирамиды I)
      wheelCurrent: C.WHEEL_START_POS != null ? C.WHEEL_START_POS : 0.5, // 0 = 100% Богам, 1 = 100% В Ядро (плавный поворот)
      wheelTarget: C.WHEEL_START_POS != null ? C.WHEEL_START_POS : 0.5,
      wrathTimerHours: 0,        // 100%-й гнев богов после проваленного Суда Эры
      builtSegs: new Set(),      // Готовые посекционные ручьи "beltId:rayIdx:rowIdx"
      buildingSegs: new Map(),   // Строящиеся секции ручьёв (1 строитель на секцию)
      bridges: [],               // Деревянные мосты через залитые кольца 2/3/4
      chronicleLaws: [],         // Принятые эдикты Скрижали Истории в текущей партии
      chronicleFlags: {},        // Активные модификаторы от эдиктов Скрижали
      triggeredChronicleIds: new Set(),
      activeQuests: [],          // Активные квесты-обещания с таймерами (макс 2)
      scheduledEvents: [],       // Отложенные последствия прошлых выборов
      triggeredScenes: new Set(),
      totalHours: 0,
      narrativeCooldownHours: 0.35,
      weatherOverride: null,     // null = авто по Эре | 'calm' | 'heatwave' | 'rockfall' | 'acid_rain'
      waterCache: null,

      res: {
        wood: C.START_WOOD, foodRaw: C.START_FOOD_RAW, rations: C.START_RATIONS,
        copal: C.START_COPAL, crystals: C.START_CRYSTALS,
        energy: C.START_ENERGY, maxEnergy: C.BASE_MAX_ENERGY
      },

      favor: C.START_FAVOR,
      morale: C.START_MORALE,

      research: {
        completed: new Set(),
        paid: new Set(),
        unlockedTiers: new Set([0]),
        activeId: null,
        progressHours: 0,
        progressMap: {}
      },

      buildings, piles, citizens, fernMask,
      forestCells: features.forestCells,
      ceibas: features.ceibas,
      obsidianNodes: features.obsidianNodes,
      pedestals: features.pedestals || [],
      ruins: features.ruins || [],
      sockets: features.sockets || [],
      fumaroles: features.fumaroles || [],
      rocks: [], particles: [],
      techNotice: null,
      activeEvent: {
        kind: 'intro',
        autoOpen: true,
        title: '🌋 Плато над лавой — День 1',
        text: 'Двадцать два беглеца нашли живую воду под древней Пирамидой. В Ядре тлеют последние 650⚡, а Милость богов полна (100%) — но обратный отсчёт уже пошёл! Стройте хижины от ночных змей, ставьте Малых Идолов, чтобы пережить старт, изучите «Древние Алтари» в Доме Шамана и запустите Большой Алтарь, пока энергия не иссякла.',
        cta: 'Начать выживание (ОК)'
      },
      pendingStoryEvents: [],
      _rockTimer: 6, _wrathRockTimer: 12, _favorZeroWarned: false, _overflowWarnCooldown: 0, _snakeTimerHours: 0, _birthTimerHours: 0, _trampleAccum: 0, _lastEraId: 1, _nextId: 100,

      stats: { deathsHunger: 0, deathsRock: 0, deathsSnake: 0, deathsSacrifice: 0, fledRiot: 0, births: 0, firesPutOut: 0, sacrificesMade: 0, rocksBlocked: 0, wastedOfferings: 0 },
      logs: [{ day: 1, text: '30 паломников у Пирамиды. Кликни по кучам дерева/еды и назначь собирателей!', tone: 'warn' }]
    };

    refreshWater(state);
    M.initCellTemps(state);
    M.rebuildNavGrid(state);
    for (const p of state.piles) {
      const fp = M.findFreePointNear(state, p.x, p.y);
      p.x = fp.x; p.y = fp.y;
    }
    for (const c of state.citizens) {
      const fp = M.findFreePointNear(state, c.x, c.y);
      c.x = fp.x; c.y = fp.y; c.tx = fp.x; c.ty = fp.y;
    }
    return state;
  }

  function refreshWater(state) {
    state.waterCache = M.computeWaterState(state);
    if (state.navGrid) M.rebuildNavGrid(state);
  }

  function setMapLayout(state, layout) {
    state.mapLayout = layout;
    // Чистим ручьи, если какие-то попали на древние канавы нового режима
    for (const k of Array.from(state.builtSegs)) {
      const [bIdStr, rayStr] = k.split(':');
      const bId = Number(bIdStr), rayIdx = Number(rayStr);
      const deg = M.GRID_START_DEG + rayIdx * M.BELTS[bId - 1].step;
      if (M.isOnAncientRadialCanal(layout, bId, deg)) state.builtSegs.delete(k);
    }
    refreshWater(state);
    addLog(state, layout === 'glyph' ? 'Карта: Глиф (3 дуги + Сюрикен 6).' : 'Карта: Ровные кольца + 6 островов.', 'info');
  }

  function setWaterLevel(state, lvl) {
    state.waterLevel = lvl;
    refreshWater(state);
  }

  // Каменное Колесо Пирамиды (как в Lost): плавный цвет Кристалла от золото-алого (Богам) к бирюзовому (В Ядро)
  const WHEEL_COLOR_STOPS = [
    [245, 110, 40],  // 0.00: 100% 🙏 Богам (багрово-золотой)
    [245, 178, 36],  // 0.25: 75% 🙏 / 25% ⚡ (янтарный)
    [196, 148, 252], // 0.50: 50% / 50% (фиолетово-белый баланс)
    [56, 189, 248],  // 0.75: 25% 🙏 / 75% ⚡ (небесно-синий)
    [0, 245, 212]    // 1.00: 100% ⚡ В Ядро (бирюза Атлантиды)
  ];

  function getCrystalColor(ratio) {
    const t = Math.max(0, Math.min(1, ratio != null ? ratio : 0.5));
    const scaled = t * (WHEEL_COLOR_STOPS.length - 1);
    const idx = Math.min(WHEEL_COLOR_STOPS.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const a = WHEEL_COLOR_STOPS[idx];
    const b = WHEEL_COLOR_STOPS[idx + 1];
    const r = Math.round(a[0] + (b[0] - a[0]) * frac);
    const g = Math.round(a[1] + (b[1] - a[1]) * frac);
    const bl = Math.round(a[2] + (b[2] - a[2]) * frac);
    return `rgb(${r}, ${g}, ${bl})`;
  }

  function getWheelInfo(state) {
    const cur = state && state.wheelCurrent != null ? state.wheelCurrent : 0.5;
    const tgt = state && state.wheelTarget != null ? state.wheelTarget : 0.5;
    const fullH = (window.TWD_CONFIG && window.TWD_CONFIG.WHEEL_FULL_TURN_HOURS) || 6.0;
    const diff = Math.abs(tgt - cur);
    const turning = diff > 0.004;
    const etaHours = diff * fullH;
    const energyPct = Math.round(cur * 100);
    const favorPct = 100 - energyPct;
    return {
      current: cur,
      target: tgt,
      turning,
      etaHours,
      energyPct,
      favorPct,
      color: getCrystalColor(cur),
      targetColor: getCrystalColor(tgt)
    };
  }

  function setWheelTarget(state, target) {
    const t = Math.max(0, Math.min(1, Number(target)));
    if (Math.abs(t - state.wheelTarget) < 0.001) return;
    state.wheelTarget = t;
    const ePct = Math.round(t * 100);
    const fPct = 100 - ePct;
    const info = getWheelInfo(state);
    addLog(state, `⚙️ Каменное Колесо Пирамиды разворачивается к ${fPct}% 🙏 / ${ePct}% ⚡ (~${info.etaHours.toFixed(1)} ч).`, 'info');
  }

  function deliverAltarOffering(state, rType, era) {
    const C = window.TWD_CONFIG;
    const offer = C.ALTAR_OFFERINGS[rType];
    if (!offer) return;
    const mults = getAltarMultipliers(state);
    const eRatio = state.wheelCurrent != null ? state.wheelCurrent : 0.5;
    const fRatio = 1 - eRatio;

    const rawE = offer.energy * mults.energyMult * eRatio;
    const isFav = (rType === era.favored);
    const baseF = offer.favorBase != null ? offer.favorBase : 6;
    const favMult = isFav ? (offer.favoredMult || 2.0) : 1.0;
    const rawF = baseF * favMult * mults.favorMult * fRatio;

    const roomE = Math.max(0, state.res.maxEnergy - state.res.energy);
    const roomF = Math.max(0, 100 - state.favor);
    const wastedE = Math.max(0, rawE - roomE);
    const wastedF = Math.max(0, rawF - roomF);

    state.res.energy = Math.min(state.res.maxEnergy, state.res.energy + rawE);
    state.favor = Math.min(100, state.favor + rawF);

    const overflowed = (wastedE > 0.4) || (wastedF > 0.4);
    if (overflowed) {
      state.stats.wastedOfferings = (state.stats.wastedOfferings || 0) + 1;
      for (let k = 0; k < 7; k++) {
        const a = Math.random() * Math.PI * 2;
        state.particles.push({
          x: M.CX, y: M.CY,
          vx: Math.cos(a) * (16 + Math.random() * 24),
          vy: -14 - Math.random() * 26,
          life: 0.75, maxLife: 0.75,
          color: k % 2 === 0 ? '#f97316' : '#a8a29e', size: 3.0
        });
      }
      if ((state._overflowWarnCooldown || 0) <= 0) {
        state._overflowWarnCooldown = 3.0;
        const what = (wastedE > 0.4 && wastedF > 0.4) ? 'Энергия и Милость полны'
          : wastedE > 0.4 ? 'бак Энергии полон'
          : 'Милость уже 100%';
        addLog(state, `⚠️ Переполнение (${what}) — дары с Алтаря сгорают впустую! Поверни Колесо или сними рабочих.`, 'warn');
      }
    } else {
      const col = getCrystalColor(eRatio);
      for (let k = 0; k < 5; k++) {
        const a = Math.random() * Math.PI * 2;
        state.particles.push({
          x: M.CX, y: M.CY,
          vx: Math.cos(a) * (18 + Math.random() * 22),
          vy: Math.sin(a) * (18 + Math.random() * 22),
          life: 0.5, maxLife: 0.5,
          color: col, size: 2.6
        });
      }
    }
  }

  function getShieldNetworkStatus(state) {
    const C = window.TWD_CONFIG || {};
    const unlocked = hasTech(state, 'tech_shields_1');
    const active = Boolean(state && state.shieldActive && unlocked);
    const effMult = (hasTech(state, 'tech_core_efficiency') ? 0.85 : 1.0) * (state && state.chronicleFlags && state.chronicleFlags.machinePath ? 0.8 : 1.0);
    const baseCost = (C.SHIELD_BASE_ENERGY_PER_HOUR != null ? C.SHIELD_BASE_ENERGY_PER_HOUR : 2.5) * effMult;
    const perCrystalCost = (C.SHIELD_CRYSTAL_ENERGY_PER_HOUR != null ? C.SHIELD_CRYSTAL_ENERGY_PER_HOUR : 1.4) * effMult;
    const crystalRadius = (C.SHIELD_CRYSTAL_RADIUS != null ? C.SHIELD_CRYSTAL_RADIUS : 48);

    const allCrystals = (state && state.buildings)
      ? state.buildings.filter(b => b.typeId === 'shield_crystal' && !b.constructing && !b.onFire)
      : [];
    const activeCrystals = allCrystals.filter(b => b.shieldEnabled !== false && isBuildingWatered(b, state));
    const totalCost = baseCost + activeCrystals.length * perCrystalCost;

    const previewDomes = [{ kind: 'pyramid', x: M.CX, y: M.CY, r: M.C2_IN }];
    for (const b of activeCrystals) {
      previewDomes.push({ kind: 'crystal', id: b.id, x: b.x, y: b.y, r: crystalRadius });
    }

    return {
      unlocked,
      active,
      baseCost,
      perCrystalCost,
      crystalRadius,
      totalCrystals: allCrystals.length,
      activeCrystalsCount: activeCrystals.length,
      activeCrystals,
      totalCost,
      currentCost: active ? totalCost : 0,
      domes: active ? previewDomes : [],
      previewDomes
    };
  }

  function getShieldEnergyCost(state) {
    return getShieldNetworkStatus(state).totalCost;
  }

  function isPointShielded(state, x, y) {
    const net = getShieldNetworkStatus(state);
    if (!net.active) return false;
    for (const d of net.domes) {
      if (Math.hypot(x - d.x, y - d.y) <= d.r + 2) return true;
    }
    return false;
  }

  function setShieldActive(state, active) {
    const want = Boolean(active);
    if (want) {
      if (!hasTech(state, 'tech_shields_1')) {
        return { ok: false, reason: '🔒 Изучи «Щит Пирамиды I» (Пирамида · Тир I)' };
      }
      if (state.res.energy <= 1) {
        return { ok: false, reason: 'Недостаточно Энергии для запуска поддержки Щита!' };
      }
      if (!state.shieldActive) {
        state.shieldActive = true;
        const net = getShieldNetworkStatus(state);
        const crTxt = net.activeCrystalsCount > 0 ? ` + ${net.activeCrystalsCount} Защ. кристал.` : '';
        addLog(state, `🛡️ Поддержка Щита Пирамиды включена (Пояс 1${crTxt} · ⚡${net.totalCost.toFixed(1)}/ч).`, 'good');
      }
      return { ok: true };
    } else {
      if (state.shieldActive) {
        state.shieldActive = false;
        addLog(state, '🛡️ Поддержка Щита Пирамиды выключена.', 'info');
      }
      return { ok: true };
    }
  }

  function queueStoryEvent(state, ev) {
    if (!state.pendingStoryEvents) state.pendingStoryEvents = [];
    const payload = Object.assign({ id: 'story-' + (++state._nextId), kind: 'story', autoOpen: true }, ev);
    if (!state.activeEvent) {
      state.activeEvent = payload;
    } else {
      state.pendingStoryEvents.push(payload);
    }
  }

  function promotePendingStory(state) {
    if (!state.activeEvent && state.pendingStoryEvents && state.pendingStoryEvents.length > 0) {
      state.activeEvent = state.pendingStoryEvents.shift();
    }
  }

  function addLog(state, text, tone = 'info') {
    state.logs.unshift({ day: state.day, text, tone });
    if (state.logs.length > 18) state.logs.pop();
  }

  function getCurrentEra(state) {
    const eras = window.TWD_CONFIG.ERAS;
    let base = eras[eras.length - 1];
    for (const e of eras) { if (state.day >= e.startDay && state.day <= e.endDay) { base = e; break; } }
    if (state && state.weatherOverride) {
      const ov = state.weatherOverride;
      const map = {
        calm: { cataclysm: null, cataclysmLabel: 'Затишье (тест)' },
        heatwave: { cataclysm: 'heatwave', cataclysmLabel: 'Волна жара (тест)' },
        rockfall: { cataclysm: 'rockfall', cataclysmLabel: 'Каменный дождь (тест)' },
        acid_rain: { cataclysm: 'acid_rain', cataclysmLabel: 'Отравленный дождь (тест)' }
      };
      if (map[ov]) return { ...base, ...map[ov] };
    }
    return base;
  }

  function getNextEraInfo(state) {
    const eras = window.TWD_CONFIG.ERAS || [];
    const cur = getCurrentEra(state);
    const idx = eras.findIndex(e => e.id === cur.id);
    if (idx === -1 || idx >= eras.length - 1) return null;
    const next = eras[idx + 1];
    const curTotalHours = (state.day - 1) * 24 + state.hour;
    const nextStartHours = (next.startDay - 1) * 24;
    const totalRemHours = Math.max(0, nextStartHours - curTotalHours);
    const remDays = Math.floor(totalRemHours / 24);
    const remHoursPart = Math.floor(totalRemHours % 24);
    return { era: next, remDays, remHoursPart, totalRemHours };
  }

  function getDayPhase(state) {
    const C = window.TWD_CONFIG;
    const ws = C.WORK_START_HOUR != null ? C.WORK_START_HOUR : 6;
    const we = C.WORK_END_HOUR != null ? C.WORK_END_HOUR : 18;
    const re = C.REST_END_HOUR != null ? C.REST_END_HOUR : 21;
    if (state.hour >= ws && state.hour < we) return 'work';
    if (state.hour >= we && state.hour < re) return 'rest';
    return 'sleep';
  }

  function isWorkHours(state) {
    return getDayPhase(state) === 'work';
  }

  function isNight(state) {
    return getDayPhase(state) === 'sleep';
  }

  function getBuildingHousing(b, state) {
    const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
    if (!def || !def.housing) return 0;
    if (b.typeId === 'hut') {
      if (hasTech(state, 'tech_stone_houses')) return def.housing + 4;
      if (hasTech(state, 'tech_sturdy_roofs')) return def.housing + 2;
    }
    return def.housing;
  }

  function updateHomeAssignments(state) {
    const homes = state.buildings.filter(b => !b.constructing && !b.onFire && getBuildingHousing(b, state) > 0);
    const homeMap = new Map();
    const usedSlots = new Map();
    for (const h of homes) {
      homeMap.set(h.id, getBuildingHousing(h, state));
      usedSlots.set(h.id, 0);
    }

    // Сохраняем жильё тем, чей дом ещё стоит и не горит
    for (const c of state.citizens) {
      if (c.homeBuildingId && homeMap.has(c.homeBuildingId) && usedSlots.get(c.homeBuildingId) < homeMap.get(c.homeBuildingId)) {
        usedSlots.set(c.homeBuildingId, usedSlots.get(c.homeBuildingId) + 1);
      } else {
        c.homeBuildingId = null;
        c.sleepingInside = false;
      }
    }

    // Раздаём свободные места (в первую очередь детям, потом взрослым)
    const homeless = state.citizens.filter(c => !c.homeBuildingId);
    homeless.sort((a, b) => (a.isChild === b.isChild ? 0 : a.isChild ? -1 : 1));
    let hIdx = 0;
    for (const c of homeless) {
      while (hIdx < homes.length && usedSlots.get(homes[hIdx].id) >= homeMap.get(homes[hIdx].id)) hIdx++;
      if (hIdx >= homes.length) break;
      const h = homes[hIdx];
      c.homeBuildingId = h.id;
      usedSlots.set(h.id, usedSlots.get(h.id) + 1);
    }
  }

  function getHousingCapacity(state) {
    let cap = 0;
    for (const b of state.buildings) {
      if (b.constructing) continue;
      cap += getBuildingHousing(b, state);
    }
    return cap;
  }

  function getAdults(state) { return state.citizens.filter(c => !c.isChild); }
  // Строители (buildTargetId / buildSegKey) ВСЕГДА считаются свободными — их можно в любой момент забрать на работу!
  function getFreeAdults(state) { return state.citizens.filter(c => !c.isChild && !c.assignedBuildingId && !c.targetPileId && !c.rioting && c.sickTimer <= 0); }

  function isBuildingWatered(b, state) {
    const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
    if (!def.needsWater) return true;
    const g = b.geom;
    const belt = M.BELTS[g.beltId - 1];
    return M.isCellCooled(belt, g.colStart, g.rowStart, state);
  }

  // Температура здания в °C и флаг отказа рабочих из-за жара (>= WORK_HEAT_REFUSE_C)
  function getBuildingTempInfo(b, state) {
    const C = window.TWD_CONFIG;
    const def = C.BUILDINGS[b.typeId] || {};
    const era = getCurrentEra(state);
    const refuseC = C.WORK_HEAT_REFUSE_C || 55;
    let avgTemp = 0;
    if (b.geom) {
      const belt = M.BELTS[b.geom.beltId - 1];
      let sum = 0, cnt = 0;
      for (let dc = 0; dc < (b.geom.spanW || 1); dc++) {
        for (let dr = 0; dr < (b.geom.spanH || 1); dr++) {
          const cIdx = (b.geom.colStart + dc) % belt.count;
          const rIdx = Math.min(belt.rows - 1, b.geom.rowStart + dr);
          sum += M.getCellTemp(belt, cIdx, rIdx, state);
          cnt++;
        }
      }
      avgTemp = cnt > 0 ? sum / cnt : 0;
    }
    const eraBonus = era.cataclysm === 'heat' ? 10 : 0;
    const tempC = Math.round(26 + avgTemp * 42 + eraBonus);
    const tooHot = Boolean(def.maxWorkers > 0 && b.typeId !== 'altar' && tempC >= refuseC);
    return { tempC, avgTemp, refuseC, tooHot };
  }

  function isBuildingTooHot(b, state) {
    return getBuildingTempInfo(b, state).tooHot;
  }

  // Ближайший работающий склад (Главный склад или Полевой склад; фолбэк — Пирамида)
  function findNearestStorage(state, x, y) {
    let best = null, bestD = Infinity;
    for (const b of state.buildings) {
      if ((b.typeId !== 'warehouse' && b.typeId !== 'depot') || b.constructing || b.onFire) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best) return { id: best.id, x: best.x, y: best.y };
    return { id: null, x: M.CX, y: M.CY };
  }

  function getFarmFieldsStatus(farm, state) {
    const rad = (window.TWD_CONFIG && window.TWD_CONFIG.FARM_RADIUS) || 58;
    const fields = [];
    let watered = 0;
    for (const f of state.buildings) {
      if (f.typeId !== 'field' || f.constructing || f.onFire) continue;
      if (Math.hypot(f.x - farm.x, f.y - farm.y) <= rad) {
        fields.push(f);
        if (isBuildingWatered(f, state)) watered++;
      }
    }
    return { total: fields.length, watered, fields };
  }

  function getSawmillStatus(b, state) {
    const list = M.getForestInRadius(state, b.x, b.y);
    let totalWood = 0;
    for (const item of list) totalWood += item.cell.wood;
    return { cellsCount: list.length, totalWood, nearestCell: list.length ? list[0].cell : null };
  }

  function getCopalCollectorStatus(b, state) {
    const rad = (window.TWD_CONFIG && window.TWD_CONFIG.COPAL_COLLECTOR_RADIUS) || 68;
    const ceiba = M.findNearestCeiba(state, b.x, b.y, 'tree', rad);
    return { ceiba };
  }

  function recalcMaxEnergy(state) {
    const C = window.TWD_CONFIG;
    let cap = C.BASE_MAX_ENERGY;
    for (const b of state.buildings) {
      if (b.constructing) continue;
      const def = C.BUILDINGS[b.typeId];
      if (def.energyCapBonus) cap += def.energyCapBonus;
    }
    state.res.maxEnergy = cap;
    if (state.res.energy > cap) state.res.energy = cap;
  }

  function getStorageCaps(state) {
    const C = window.TWD_CONFIG;
    const base = C.BASE_STORAGE_CAPS || { wood: 100, copal: 40, foodRaw: 50, rations: 60 };
    const bonus = C.DEPOT_CAPACITY_BONUS || { wood: 120, copal: 60, foodRaw: 80, rations: 100 };
    const caps = { wood: base.wood, copal: base.copal, foodRaw: base.foodRaw, rations: base.rations };
    for (const b of state.buildings) {
      if (b.typeId !== 'depot' || b.constructing || b.onFire) continue;
      const r = b.depotResource || 'wood';
      if (caps[r] != null) caps[r] += (bonus[r] || 0);
    }
    return caps;
  }

  function getFreeStorage(state, resType) {
    const caps = getStorageCaps(state);
    if (caps[resType] == null) return Infinity;
    return Math.max(0, caps[resType] - (state.res[resType] || 0));
  }

  function demolishBuilding(state, buildingId) {
    const idx = state.buildings.findIndex(b => b.id === buildingId);
    if (idx === -1) return { ok: false, reason: 'Постройка не найдена' };
    const b = state.buildings[idx];
    const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
    if (def && def.indestructible) return { ok: false, reason: 'Главный стартовый склад нельзя снести!' };
    if (b.typeId === 'idol' && !b.constructing) {
      const fPen = (def && def.demolishFavorPenalty) || 26;
      const mPen = (def && def.demolishMoralePenalty) || 12;
      state.favor = Math.max(0, state.favor - fPen);
      state.morale = Math.max(0, state.morale - mPen);
      addLog(state, `⚡ Святотатство! Снесён Малый Идол: −${fPen} Милости и −${mPen} Морали!`, 'danger');
    }

    for (const c of state.citizens) {
      if (c.assignedBuildingId === b.id) { c.assignedBuildingId = null; c.state = 'idle'; c.carryType = null; }
      if (c.buildTargetId === b.id) { c.buildTargetId = null; c.state = 'idle'; }
      if (c.homeBuildingId === b.id) { c.homeBuildingId = null; c.sleepingInside = false; }
    }
    if (b.fissureId && state.ceibas) {
      const f = state.ceibas.find(x => x.id === b.fissureId);
      if (f) f.mineBuilt = false;
    }
    state.buildings.splice(idx, 1);
    const refundWood = def && def.cost && def.cost.wood ? Math.floor(def.cost.wood * 0.5) : 0;
    if (refundWood > 0) state.res.wood += Math.min(refundWood, getFreeStorage(state, 'wood'));
    recalcMaxEnergy(state);
    M.rebuildNavGrid(state);
    addLog(state, `Снесено: ${def ? def.name : b.typeId}${refundWood > 0 ? ` (+${refundWood} 🪵)` : ''}.`, 'info');
    return { ok: true };
  }

  function canAfford(state, cost) {
    if (state && state.cheatFreeBuild) return true;
    return state.res.wood >= (cost.wood || 0) && state.res.copal >= (cost.copal || 0) && state.res.energy >= (cost.energy || 0);
  }

  function spendCost(state, cost) {
    if (state && state.cheatFreeBuild) return;
    state.res.wood -= (cost.wood || 0);
    state.res.copal -= (cost.copal || 0);
    state.res.energy -= (cost.energy || 0);
  }

  function getTech(techId) {
    const C = window.TWD_CONFIG || {};
    const list = C.TECHS || [];
    const found = list.find(t => t.id === techId);
    if (found) return found;
    const tiers = C.TECH_TIERS || [];
    for (const tr of tiers) {
      if (tr.unlockTech && tr.unlockTech.id === techId) return tr.unlockTech;
    }
    return null;
  }

  function hasTech(state, techId) {
    return Boolean(state && state.research && state.research.completed && state.research.completed.has(techId));
  }

  function isTierUnlocked(state, tier) {
    if (tier <= 0) return true;
    return Boolean(state.research && state.research.unlockedTiers && state.research.unlockedTiers.has(tier));
  }

  function isTechPaid(state, techId) {
    return Boolean(state.research && state.research.paid && state.research.paid.has(techId));
  }

  function getMaxWaterLevel(state) {
    if (hasTech(state, 'tech_water_pressure_2')) return 4;
    if (hasTech(state, 'tech_water_pressure_1')) return 3;
    return 1;
  }

  function getWaterEnergyCost(state, lvl) {
    const base = (window.TWD_CONFIG.WATER_ENERGY_COST_PER_HOUR[lvl] || 0);
    return base * (hasTech(state, 'tech_core_efficiency') ? 0.75 : 1.0);
  }

  function getAltarMultipliers(state) {
    const energyMult = 1 + (hasTech(state, 'tech_core_efficiency') ? 0.2 : 0) + (hasTech(state, 'tech_sacred_resonance') ? 0.3 : 0);
    const favorMult = 1 + (hasTech(state, 'tech_sacred_resonance') ? 0.3 : 0);
    return { energyMult, favorMult };
  }

  function isBuildingUnlocked(state, typeId) {
    const def = window.TWD_CONFIG.BUILDINGS[typeId];
    if (!def) return false;
    if (!def.requiredTech) return true;
    return Boolean(state.research && state.research.completed.has(def.requiredTech));
  }

  function getShamanHutsStatus(state) {
    const C = window.TWD_CONFIG;
    const workerRates = C.RESEARCH_WORKER_RATES || [0, 0.55, 0.8, 1.0];
    const hutMults = C.RESEARCH_EXTRA_HUT_MULTS || [1.0, 0.4, 0.2];
    let builtCount = 0;
    let constructingCount = 0;
    let activeWorkers = 0;
    let maxWorkers = 0;
    const hutRates = [];

    for (const b of state.buildings) {
      if (b.typeId !== 'shaman_hut') continue;
      if (b.constructing) { constructingCount++; continue; }
      builtCount++;
      const def = C.BUILDINGS.shaman_hut;
      maxWorkers += def.maxWorkers || 0;
      if (b.onFire || !isBuildingWatered(b, state) || isBuildingTooHot(b, state)) continue;
      const w = state.citizens.filter(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0).length;
      activeWorkers += w;
      if (w > 0) {
        const rate = workerRates[Math.min(w, workerRates.length - 1)] || 0;
        if (rate > 0) hutRates.push(rate);
      }
    }

    hutRates.sort((a, b) => b - a);
    let rawSpeed = 0;
    for (let i = 0; i < hutRates.length; i++) {
      const mult = hutMults[Math.min(i, hutMults.length - 1)];
      rawSpeed += hutRates[i] * mult;
    }

    const isWorkTime = isWorkHours(state);
    const speed = isWorkTime ? rawSpeed : 0;

    return { builtCount, constructingCount, activeWorkers, maxWorkers, speed, rawSpeed, isWorkTime };
  }

  function canStartResearch(state, techId) {
    const tech = getTech(techId);
    if (!tech) return { ok: false, reason: 'Неизвестная технология' };
    if (tech.demoLocked) return { ok: false, reason: 'Только в полной версии (демо до Тира I)' };
    if (tech.comingSoon) return { ok: false, reason: 'Скоро в демо' };
    if (state.research.completed.has(techId)) return { ok: false, reason: 'Уже изучено' };
    if (state.research.activeId === techId) return { ok: false, reason: 'Уже изучается' };
    const status = getShamanHutsStatus(state);
    if (status.builtCount < 1) {
      return { ok: false, reason: status.constructingCount > 0 ? 'Дождись постройки Дома Шамана' : 'Сначала построй Дом Шамана' };
    }
    if (tech.isTierUnlock) {
      if (isTierUnlocked(state, tech.unlocksTier)) return { ok: false, reason: 'Уровень уже открыт' };
      if (!isTierUnlocked(state, tech.unlocksTier - 1)) return { ok: false, reason: `Сначала открой Уровень ${tech.unlocksTier - 1}` };
    } else {
      const reqTier = tech.tier != null ? tech.tier : 0;
      if (!isTierUnlocked(state, reqTier)) {
        return { ok: false, reason: `Сначала открой Уровень ${reqTier}` };
      }
      for (const reqId of (tech.prereqs || [])) {
        if (!state.research.completed.has(reqId)) {
          const req = getTech(reqId);
          return { ok: false, reason: `Сначала изучи: «${req ? req.name : reqId}»` };
        }
      }
    }
    if (!isTechPaid(state, techId) && !canAfford(state, tech.cost)) {
      return { ok: false, reason: 'Не хватает ресурсов' };
    }
    return { ok: true };
  }

  function startResearch(state, techId) {
    const check = canStartResearch(state, techId);
    if (!check.ok) return check;
    const tech = getTech(techId);
    if (!state.research.progressMap) state.research.progressMap = {};
    // Если уже идёт другое исследование — сохраняем его прогресс (оплата не возвращается)
    if (state.research.activeId && state.research.activeId !== techId) {
      const prevId = state.research.activeId;
      state.research.progressMap[prevId] = state.research.progressHours || 0;
    }
    const alreadyPaid = isTechPaid(state, techId);
    if (!alreadyPaid) {
      spendCost(state, tech.cost);
      state.research.paid.add(techId);
    }
    state.research.activeId = techId;
    const savedHrs = state.research.progressMap[techId] || 0;
    state.research.progressHours = savedHrs;
    const savedPct = Math.min(99, Math.floor((savedHrs / Math.max(0.1, tech.durationHours)) * 100));
    const status = getShamanHutsStatus(state);
    const paidTag = savedPct > 0 ? ` (продолжаем с ${savedPct}%)` : (alreadyPaid ? ' (уже оплачено)' : '');
    if (status.rawSpeed <= 0) {
      addLog(state, `Выбрано исследование «${tech.name}»${paidTag}. Назначь рабочих в Дом Шамана, чтобы оно пошло!`, 'warn');
    } else if (!status.isWorkTime) {
      addLog(state, `Выбрано исследование «${tech.name}»${paidTag}. Шаманы начнут в 06:00.`, 'info');
    } else {
      addLog(state, `Шаманы начали изучать «${tech.name}»${paidTag} (${Math.round(status.speed * 100)}% скорости).`, 'info');
    }
    return { ok: true, tech };
  }

  function cancelResearch(state) {
    if (!state.research.activeId) return false;
    const activeId = state.research.activeId;
    const tech = getTech(activeId);
    if (!state.research.progressMap) state.research.progressMap = {};
    // Оплата не возвращается, но и оплата (paid), и накопленный прогресс (progressMap) сохраняются!
    state.research.progressMap[activeId] = state.research.progressHours || 0;
    const pct = tech ? Math.min(99, Math.floor((state.research.progressHours / Math.max(0.1, tech.durationHours)) * 100)) : 0;
    state.research.activeId = null;
    state.research.progressHours = 0;
    if (tech) addLog(state, `Исследование «${tech.name}» приостановлено на ${pct}% (прогресс и оплата сохранены).`, 'info');
    return true;
  }

  function unlockAllTechs(state) {
    const C = window.TWD_CONFIG || {};
    for (const tr of (C.TECH_TIERS || [])) {
      if (tr.demoLocked) continue;
      state.research.unlockedTiers.add(tr.tier);
      if (tr.unlockTech && !tr.unlockTech.demoLocked) {
        state.research.completed.add(tr.unlockTech.id);
        state.research.paid.add(tr.unlockTech.id);
      }
    }
    for (const t of (C.TECHS || [])) {
      if (t.comingSoon || t.demoLocked) continue;
      state.research.completed.add(t.id);
      state.research.paid.add(t.id);
    }
    state.research.activeId = null;
    state.research.progressHours = 0;
    addLog(state, '[ДЕБАГ] Все доступные в демо технологии (Ур. 0 + Тир I) открыты.', 'good');
  }

  function releaseFromBuild(state, c) {
    if (!c) return;
    if (c.buildSegKey && state.buildingSegs) {
      const seg = state.buildingSegs.get(c.buildSegKey);
      if (seg && seg.builderId === c.id) seg.builderId = null;
      c.buildSegKey = null;
    }
    c.buildTargetId = null;
  }

  function pickFreeAdultForJob(state) {
    const free = getFreeAdults(state);
    if (free.length === 0) return null;
    // Сначала берём совсем праздных; если все свободные заняты на стройке — снимаем со стройки!
    const idleOnly = free.find(c => !c.buildTargetId && !c.buildSegKey);
    const c = idleOnly || free[0];
    releaseFromBuild(state, c);
    return c;
  }

  function changeWorkers(state, building, delta) {
    const def = window.TWD_CONFIG.BUILDINGS[building.typeId];
    if (!def.maxWorkers) return;
    if (delta > 0) {
      if (building.workers >= def.maxWorkers) return;
      const c = pickFreeAdultForJob(state);
      if (!c) return;
      c.assignedBuildingId = building.id; c.state = 'work'; c.targetPileId = null;
      building.workers++;
    } else if (delta < 0 && building.workers > 0) {
      const assigned = state.citizens.find(c => c.assignedBuildingId === building.id);
      if (assigned) { assigned.assignedBuildingId = null; assigned.state = 'idle'; assigned.carryType = null; }
      building.workers--;
    }
  }

  function changePileWorkers(state, pile, delta) {
    if (!pile) return;
    if (delta > 0) {
      if (pile.workers >= pile.maxWorkers) return;
      const c = pickFreeAdultForJob(state);
      if (!c) return;
      c.targetPileId = pile.id; c.state = 'gather';
      pile.workers++;
    } else if (delta < 0 && pile.workers > 0) {
      const assigned = state.citizens.find(c => c.targetPileId === pile.id);
      if (assigned) { assigned.targetPileId = null; assigned.state = 'idle'; }
      pile.workers--;
    }
  }

  function tryBuild(state, typeId, x, y, rotated = false) {
    if (state.gameOver || state.victory || state.atlasCutscene.active) return { ok: false, reason: 'Игра завершена' };
    const def = window.TWD_CONFIG.BUILDINGS[typeId];
    if (!def || !def.buildable) return { ok: false, reason: 'Недоступно' };
    if (!isBuildingUnlocked(state, typeId)) {
      const req = getTech(def.requiredTech);
      return { ok: false, reason: `Нужна технология: «${req ? req.name : def.requiredTech}»` };
    }

    if (def.isAtlas) {
      if (state.res.maxEnergy < (def.cost.energy || 0)) {
        return { ok: false, reason: `Нужно ${def.cost.energy}⚡, а лимит Пирамиды ${state.res.maxEnergy}⚡ — построй Кристалл-накопитель (Ур. 0)!` };
      }
      if (!canAfford(state, def.cost)) return { ok: false, reason: 'Не хватает ресурсов или Энергии!' };
      spendCost(state, def.cost);
      state.atlasCutscene.active = true; state.atlasCutscene.progress = 0;
      addLog(state, 'Пирамида вспыхнула! Бирюзовый луч бьёт в лаву за Вратами...', 'good');
      return { ok: true, isAtlas: true };
    }

    const check = M.canPlaceBuilding(typeId, x, y, state, rotated);
    if (!check.ok) return check;

    if (def.isDeleteStream) {
      if (state.buildingSegs.has(check.seg.key)) {
        const seg = state.buildingSegs.get(check.seg.key);
        if (seg.builderId) {
          const bc = state.citizens.find(c => c.id === seg.builderId);
          if (bc) { bc.buildSegKey = null; bc.state = 'idle'; }
        }
        state.buildingSegs.delete(check.seg.key);
        state.res.wood += (window.TWD_CONFIG.BUILDINGS.stream.cost.wood || 2);
        return { ok: true, streamChanged: true };
      }
      state.builtSegs.delete(check.seg.key);
      state.res.wood += 1;
      refreshWater(state);
      return { ok: true, streamChanged: true };
    }

    if (!canAfford(state, def.cost)) return { ok: false, reason: 'Не хватает ресурсов!' };
    spendCost(state, def.cost);

    if (def.isBridge) {
      if (!state.bridges) state.bridges = [];
      state.bridges.push({ id: 'br-' + (++state._nextId), ...check.bridge });
      M.rebuildNavGrid(state);
      addLog(state, `🌉 Построен деревянный мост через Кольцо ${check.bridge.ringId}.`, 'good');
      return { ok: true };
    }

    if (def.isStream) {
      if (state.cheatInstantBuild) {
        state.builtSegs.add(check.seg.key);
        refreshWater(state);
        return { ok: true, streamChanged: true };
      }
      state.buildingSegs.set(check.seg.key, {
        key: check.seg.key, beltId: check.seg.b.id, rayIdx: check.seg.rayIdx, rowIdx: check.seg.rowIdx,
        x: check.seg.x, y: check.seg.y, p1: check.seg.p1, p2: check.seg.p2,
        progress: 0, buildTime: window.TWD_CONFIG.STREAM_BUILD_TIME, builderId: null
      });
      return { ok: true, streamChanged: true };
    }

    const g = check.geom;
    const secPerHour = (window.TWD_CONFIG.SECONDS_PER_DAY || 360) / 24;
    const densityFactor = Math.max(1, (M.BELTS[0].rows / 3) * (M.BELTS[0].count / 18));
    const area = Math.max(1, Math.round(((def.spanW || 1) * (def.spanH || 1)) / densityFactor));
    const hoursMap = window.TWD_CONFIG.BUILD_HOURS_BY_AREA || { 1: 10, 2: 15, 4: 22 };
    const bHours = hoursMap[area] || (5 + area * 2.0);
    const bTime = def.isField
      ? (window.TWD_CONFIG.FIELD_BUILD_TIME || 22.5)
      : (bHours * secPerHour);
    const b = {
      id: 'b-' + (++state._nextId), typeId,
      x: g.x, y: g.y, beltId: g.beltId, geom: g,
      workers: 0, onFire: false, fireProgress: 0, hp: 100,
      constructing: !state.cheatInstantBuild, buildProgress: state.cheatInstantBuild ? 1 : 0, buildTime: bTime,
      fissureId: check.fissureId || null,
      pedestalId: check.pedestalId || null,
      altarResource: typeId === 'altar' ? getCurrentEra(state).favored : null,
      depotResource: typeId === 'depot' ? 'wood' : null,
      shieldEnabled: typeId === 'shield_crystal' ? true : undefined
    };
    if (check.fissureId && state.ceibas) {
      const f = state.ceibas.find(x => x.id === check.fissureId);
      if (f) f.mineBuilt = true;
    }
    if (check.pedestalId && state.pedestals) {
      const p = state.pedestals.find(x => x.id === check.pedestalId);
      if (p) p.altarBuilt = true;
    }
    state.buildings.push(b);
    if (!def.isField) M.rebuildNavGrid(state);
    if (!def.isField) {
      addLog(state, `Заложена стройка: ${def.name} (до ${window.TWD_CONFIG.BUILDING_MAX_BUILDERS} строителей).`, 'info');
    }
    return { ok: true, building: b };
  }

  function removeCitizen(state, citizen, reason) {
    if (citizen.assignedBuildingId) {
      const b = state.buildings.find(x => x.id === citizen.assignedBuildingId);
      if (b && b.workers > 0) b.workers--;
    }
    if (citizen.targetPileId) {
      const p = state.piles.find(x => x.id === citizen.targetPileId);
      if (p && p.workers > 0) p.workers--;
    }
    if (citizen.buildSegKey) {
      const seg = state.buildingSegs.get(citizen.buildSegKey);
      if (seg && seg.builderId === citizen.id) seg.builderId = null;
    }
    const idx = state.citizens.indexOf(citizen);
    if (idx !== -1) state.citizens.splice(idx, 1);
    if (reason === 'hunger') state.stats.deathsHunger++;
    else if (reason === 'rock') state.stats.deathsRock++;
    else if (reason === 'snake') state.stats.deathsSnake++;
    else if (reason === 'sacrifice') state.stats.deathsSacrifice++;
    else if (reason === 'riot') state.stats.fledRiot++;
  }

  function performHumanSacrifice(state, mode = 'forced') {
    if (state.gameOver || state.victory || state.atlasCutscene.active) return false;
    const C = window.TWD_CONFIG;
    const victim = state.citizens.find(c => !c.isChild);
    if (!victim) return false;
    const cfg = (C.SACRIFICE_MODES && C.SACRIFICE_MODES[mode])
      ? C.SACRIFICE_MODES[mode]
      : { favorGain: C.SACRIFICE_FAVOR_GAIN, moraleDrop: C.SACRIFICE_MORALE_DROP };
    removeCitizen(state, victim, 'sacrifice');
    state.favor = Math.min(100, state.favor + cfg.favorGain);
    state.morale = Math.max(0, state.morale - cfg.moraleDrop);
    state.stats.sacrificesMade++;
    const pColor = mode === 'volunteer' ? '#f59e0b' : '#ef4444';
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      state.particles.push({ x: M.CX, y: M.CY, vx: Math.cos(a) * (35 + Math.random() * 45), vy: Math.sin(a) * (35 + Math.random() * 45), life: 0.9, maxLife: 0.9, color: pColor, size: 4 });
    }
    const prefix = mode === 'volunteer'
      ? 'Доброволец взошёл на алтарь Пирамиды!'
      : 'Жителя силой принесли в жертву богам!';
    addLog(state, `${prefix} Милость +${cfg.favorGain}, Довольство -${cfg.moraleDrop}.`, 'danger');
    return true;
  }

  function useCrystalInPyramid(state) {
    if (state.res.crystals < 1) return false;
    const C = window.TWD_CONFIG;
    state.res.crystals -= 1;
    state.res.energy = Math.min(state.res.maxEnergy, state.res.energy + C.CRYSTAL_ENERGY_BURST);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      state.particles.push({ x: M.CX, y: M.CY, vx: Math.cos(a) * (40 + Math.random() * 55), vy: Math.sin(a) * (40 + Math.random() * 55), life: 1.0, maxLife: 1.0, color: '#00f5d4', size: 4 });
    }
    addLog(state, `Кристалл вложен в Пирамиду! Энергия +${C.CRYSTAL_ENERGY_BURST}.`, 'good');
    return true;
  }

  function spawnLavaRock(state) {
    const start = M.polar(M.LAVA_RADIUS + 10, Math.random() * 360);
    let tx, ty;
    const homes = state.buildings.filter(b => b.typeId !== 'warehouse' && b.typeId !== 'field');
    if (homes.length > 0 && Math.random() < 0.6) {
      const tb = homes[Math.floor(Math.random() * homes.length)];
      tx = tb.x + (Math.random() - 0.5) * 10; ty = tb.y + (Math.random() - 0.5) * 10;
    } else {
      const p = M.polar(60 + Math.random() * 140, Math.random() * 360);
      tx = p.x; ty = p.y;
    }
    state.rocks.push({ sx: start.x, sy: start.y, x: start.x, y: start.y, tx, ty, progress: 0, duration: 1.4 });
  }

  function moveCitizenToward(c, tx, ty, dt, state, ignoreBuildingId = null) {
    const goalDist = Math.hypot(tx - c.x, ty - c.y);
    if (goalDist < 2.5) {
      c.path = null;
      return true;
    }

    const ign = ignoreBuildingId || null;
    const needRepath = !c.path || c.path.length === 0
      || c.pathNavVer !== state.navVersion
      || !c.pathGoal
      || c.pathGoal.ignore !== ign
      || Math.hypot(c.pathGoal.x - tx, c.pathGoal.y - ty) > 8;

    if (needRepath) {
      c.path = M.findPath(state, c.x, c.y, tx, ty, ign);
      c.pathGoal = { x: tx, y: ty, ignore: ign };
      c.pathNavVer = state.navVersion;
    } else if (c.path && c.path.length > 0) {
      // Точно держим финальную точку свежей (если цель слегка сдвинулась < 8px)
      c.path[c.path.length - 1].x = tx;
      c.path[c.path.length - 1].y = ty;
    }

    // Если путь перекрыт залитым кольцом воды — житель НЕ идёт вброд, а предупреждает игрока!
    if (c.path === null) {
      if ((state.timeSec - (state._lastWaterBlockWarnSec || -999)) >= 20) {
        state._lastWaterBlockWarnSec = state.timeSec;
        addLog(state, '🌉 Путь перекрыт водой! Построй деревянный мост (🌉) через залитое кольцо или временно опусти воду в Пирамиде.', 'warn');
      }
      return false;
    }

    let spd = c.speed;
    const loc = M.getPointBeltAndRow(c.x, c.y);
    if (loc && !M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state)) spd *= (window.TWD_CONFIG.HOT_WALK_SPEED_MULT || 0.65);
    let remStep = spd * dt;

    while (remStep > 0.001 && c.path && c.path.length > 0) {
      const wp = c.path[0];
      const dx = wp.x - c.x, dy = wp.y - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= remStep || dist < 1.5) {
        c.x = wp.x;
        c.y = wp.y;
        remStep -= dist;
        c.path.shift();
      } else {
        c.x += (dx / dist) * remStep;
        c.y += (dy / dist) * remStep;
        remStep = 0;
      }
    }

    return !c.path || c.path.length === 0 || Math.hypot(tx - c.x, ty - c.y) < 2.5;
  }

  function step(state, realDt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i]; p.x += p.vx * realDt; p.y += p.vy * realDt; p.life -= realDt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    if (state.atlasCutscene.active) {
      // 7.0с: луч и подъём Атланта завершаются к ~5с, оставляя ~2с полюбоваться финалом до модалки
      state.atlasCutscene.progress += realDt / 7.0;
      if (state.atlasCutscene.progress >= 1) {
        state.atlasCutscene.progress = 1; state.atlasCutscene.active = false; state.victory = true;
        state.endReason = 'Атлант пробуждён из-под лавы! Мост на материк открыт — племя спасено.';
      }
      return;
    }
    if (state.paused || state.speed === 0 || state.gameOver || state.victory) return;

    const C = window.TWD_CONFIG;
    const dt = realDt * state.speed, dtHours = (dt / C.SECONDS_PER_DAY) * 24, dtDays = dt / C.SECONDS_PER_DAY;
    state.timeSec += dt; state.hour += dtHours;
    if (state.hour >= 24) {
      state.hour -= 24; state.day += 1;
      const era = getCurrentEra(state);
      if (era.id !== state._lastEraId) {
        const prevEra = (C.ERAS || []).find(e => e.id === state._lastEraId);
        state._lastEraId = era.id;
        if (prevEra && prevEra.judgmentFavor != null) {
          const reqF = prevEra.judgmentFavor;
          if (state.favor >= reqF) {
            state.morale = Math.min(100, state.morale + 5);
            addLog(state, `⚖️ Суд Эры пройден! Милость ${Math.round(state.favor)}% ≥ ${reqF}% — боги благосклонны (+5 Довольства).`, 'good');
          } else {
            state.wrathTimerHours = Math.max(state.wrathTimerHours || 0, 18);
            addLog(state, `🔥 СУД ПРОВАЛЕН! Милость (${Math.round(state.favor)}%) ниже отметки (${reqF}%) — боги обрушили 100%-й гнев на плато!`, 'danger');
            if (C.ENABLE_ROCKS) {
              spawnLavaRock(state);
              spawnLavaRock(state);
            }
          }
        }
        addLog(state, `${era.name}! Дар: ${era.favoredLabel} (×2 🙏) · Суд: ≥${era.judgmentFavor || 50}% · ${era.cataclysmLabel}.`, 'warn');
      }
    }

    // 0. Медленный поворот Каменного Колеса Пирамиды и таймеры гнева/предупреждений
    const fullTurnH = C.WHEEL_FULL_TURN_HOURS || 6.0;
    const wheelStep = dtHours / fullTurnH;
    const wheelDiff = state.wheelTarget - state.wheelCurrent;
    if (Math.abs(wheelDiff) <= wheelStep) {
      state.wheelCurrent = state.wheelTarget;
    } else {
      state.wheelCurrent += Math.sign(wheelDiff) * wheelStep;
    }
    if (state._overflowWarnCooldown > 0) state._overflowWarnCooldown = Math.max(0, state._overflowWarnCooldown - dtHours);
    if (state.wrathTimerHours > 0) state.wrathTimerHours = Math.max(0, state.wrathTimerHours - dtHours);

    const era = getCurrentEra(state), phase = getDayPhase(state), workTime = (phase === 'work'), night = (phase === 'sleep');
    const wrathActive = (state.wrathTimerHours || 0) > 0;
    const wrathFactor = wrathActive ? 1.85 : Math.max(0.15, 1.85 - (state.favor / 100) * 1.7);
    const shieldNet = getShieldNetworkStatus(state);
    updateHomeAssignments(state);

    // 0. Плавный разлив/отток воды из Пирамиды (волна разливается по ручьям и кольцам!)
    const targetWL = state.waterLevel || 0;
    if (state.waterFlowLevel == null) state.waterFlowLevel = targetWL;
    if (Math.abs(state.waterFlowLevel - targetWL) > 0.002) {
      const flowStep = dt * 0.28; // ~3.5 сек на один уровень напора
      if (state.waterFlowLevel < targetWL) state.waterFlowLevel = Math.min(targetWL, state.waterFlowLevel + flowStep);
      else state.waterFlowLevel = Math.max(targetWL, state.waterFlowLevel - flowStep);
      state.waterCache = M.computeWaterState(state);
      if (Math.abs(state.waterFlowLevel - targetWL) <= 0.002) {
        state.waterFlowLevel = targetWL;
        refreshWater(state);
      }
    }

    // 1. Расход Энергии на воду и сеть Щита (Пояс 1 + каждый активный Защитный кристалл у воды). Щит НЕ остужает плато!
    const isAcidRain = (era.cataclysm === 'acid_rain');
    M.updateCellTemps(state, dt, era.cataclysm === 'heatwave' ? 1.8 : 1.0, isAcidRain);
    if (isAcidRain) {
      const wh = state.buildings.find(x => x.typeId === 'warehouse');
      const whShielded = wh ? isPointShielded(state, wh.x, wh.y) : false;
      if (!whShielded) {
        const spoil = (C.ACID_RAIN_FOOD_SPOIL_PER_HOUR || 1.6) * dtHours;
        if (state.res.foodRaw > 0) state.res.foodRaw = Math.max(0, state.res.foodRaw - spoil);
        if (state.res.rations > 0) state.res.rations = Math.max(0, state.res.rations - spoil * 0.65);
        state._rainWarnTimer = (state._rainWarnTimer || 0) - dtHours;
        if (state._rainWarnTimer <= 0) {
          state._rainWarnTimer = 6;
          addLog(state, '☣️ Отравленный дождь остудил плато, но без Купола Щита портит еду на складах!', 'warn');
        }
      }
    }
    state.res.energy -= (getWaterEnergyCost(state, state.waterLevel) + shieldNet.currentCost) * dtHours;
    if (state.res.energy <= 0) {
      state.res.energy = 0;
      if (state.shieldActive) {
        state.shieldActive = false;
        addLog(state, '⚡ Энергия иссякла! Все купола Щита погасли!', 'danger');
      }
      if (state.waterLevel > 0) {
        setWaterLevel(state, 0);
        addLog(state, 'Энергия Пирамиды иссякла! Вода осталась только у подножия Пирамиды.', 'danger');
      }
    }

    // 2. Распад Милости и гнев богов на 0%
    const favorDecayMult = (state.chronicleFlags && state.chronicleFlags.godsPath) ? 0.75 : 1.0;
    const idolsCount = state.buildings.filter(b => b.typeId === 'idol' && !b.constructing).length;
    const idolSlow = Math.min(0.48, idolsCount * ((C.BUILDINGS.idol && C.BUILDINGS.idol.favorDecayReduction) || 0.12));
    const effDecay = Math.max(0.25, C.FAVOR_DECAY_PER_HOUR * favorDecayMult - idolSlow);
    state.favor = Math.max(0, state.favor - effDecay * dtHours);
    if (state.favor <= 0.01) {
      if (!state._favorZeroWarned) {
        state._favorZeroWarned = true;
        addLog(state, 'Боги в ярости (Милость 0%)! Принеси дары в Алтарь или соверши жертву!', 'danger');
      }
      if (C.ENABLE_ROCKS) {
        state._wrathRockTimer -= dt;
        if (state._wrathRockTimer <= 0) {
          state._wrathRockTimer = 36 + Math.random() * 14;
          spawnLavaRock(state);
        }
      }
    } else if (state.favor >= 10) {
      state._favorZeroWarned = false;
    }

    // 3. Производство в зданиях
    const heatPenalty = (era.cataclysm === 'heatwave') ? Math.max(0.35, 1 - 0.35 * wrathFactor) : 1.0;
    let navDirty = false;
    for (const b of state.buildings) {
      const def = C.BUILDINGS[b.typeId];
      if (b.onFire) {
        const fireMult = (b.typeId === 'hut' && hasTech(state, 'tech_sturdy_roofs')) ? 0.5 : 1.0;
        b.fireProgress += (C.FIRE_GROW_PER_HOUR || 22) * dtHours * fireMult;
        if (b.fireProgress >= 100) {
          addLog(state, `${def.name} сгорела дотла!`, 'danger');
          for (const c of state.citizens) { if (c.assignedBuildingId === b.id) { c.assignedBuildingId = null; c.state = 'idle'; } }
          if (b.fissureId && state.ceibas) {
            const f = state.ceibas.find(x => x.id === b.fissureId);
            if (f) f.mineBuilt = false;
          }
          if (b.pedestalId && state.pedestals) {
            const p = state.pedestals.find(x => x.id === b.pedestalId);
            if (p) p.altarBuilt = false;
          }
          b._destroyed = true;
        }
        continue;
      }
      if (b.constructing) continue;
      if (!workTime) continue;
      if (b.workers <= 0 || !isBuildingWatered(b, state) || isBuildingTooHot(b, state)) continue;
      const activeWorkers = state.citizens.filter(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0).length;
      if (activeWorkers <= 0) continue;

      if (b.typeId === 'sawmill') {
        // Добыча в Лесопилке физическая: лесорубы рубят партию у дерева и несут её обратно в Лесопилку-хаб
      } else if (b.typeId === 'copal_collector') {
        // Добыча в Сборщике копала тоже физическая: рабочие собирают партию у Сейбы и несут её обратно в Сборщик-хаб
      } else if (b.typeId === 'copal_mine') {
        const freeC = getFreeStorage(state, 'copal');
        if (freeC > 0.001) {
          const mineMult = hasTech(state, 'tech_deep_shaft') ? 1.45 : 1.0;
          const cryMult = hasTech(state, 'tech_deep_shaft') ? 2.0 : 1.0;
          state.res.copal += Math.min(freeC, activeWorkers * def.prodPerWorkerHour * mineMult * dtHours);
          if (Math.random() < activeWorkers * def.crystalChancePerHour * cryMult * dtHours) {
            state.res.crystals += 1; addLog(state, 'В Шахте копала найден древний Кристалл энергии!', 'good');
          }
        }
      } else if (b.typeId === 'farm') {
        // Добыча на Ферме физическая: фермеры собирают урожай на политых полях и несут его в ближайший склад
      } else if (b.typeId === 'kitchen') {
        const feastMult = hasTech(state, 'tech_feasts') ? 1.25 : 1.0;
        const outMult = def.rationsOutMultiplier * feastMult;
        const freeR = getFreeStorage(state, 'rations');
        if (freeR > 0.001) {
          const maxRawByCap = freeR / outMult;
          const used = Math.min(state.res.foodRaw, activeWorkers * def.rawInPerWorkerHour * dtHours, maxRawByCap);
          state.res.foodRaw -= used; state.res.rations += used * outMult;
        }
      }
    }
    if (state.buildings.some(b => b._destroyed)) { state.buildings = state.buildings.filter(b => !b._destroyed); recalcMaxEnergy(state); navDirty = true; }
    if (navDirty) M.rebuildNavGrid(state);

    // 3б. Исследования в Доме Шамана (идут только пока в Доме Шамана есть активные рабочие)
    if (state.research && state.research.activeId) {
      const tech = getTech(state.research.activeId);
      if (tech) {
        const rs = getShamanHutsStatus(state);
        if (rs.speed > 0) {
          state.research.progressHours += dtHours * rs.speed;
          if (state.research.progressHours >= tech.durationHours) {
            state.research.completed.add(tech.id);
            if (state.research.progressMap) delete state.research.progressMap[tech.id];
            state.research.activeId = null;
            state.research.progressHours = 0;
            if (tech.isTierUnlock) {
              state.research.unlockedTiers.add(tech.unlocksTier);
              const extra = `Открыт Уровень ${tech.unlocksTier} технологий!`;
              addLog(state, `📜 ${extra} Новые чертежи доступны в древе знаний.`, 'good');
              state.techNotice = { id: tech.id, name: tech.name, extra };
            } else {
              const unlockedNames = (tech.unlocks || [])
                .map(bid => (C.BUILDINGS[bid] ? C.BUILDINGS[bid].name : bid))
                .join(', ');
              const extra = unlockedNames ? `Открыто: ${unlockedNames}` : (tech.effectLabel ? tech.effectLabel : 'Исследование завершено');
              addLog(state, `🔮 Расшифровано: «${tech.name}»! ${extra}.`, 'good');
              state.techNotice = { id: tech.id, name: tech.name, extra };
              if (tech.id === 'tech_gate_study') {
                queueStoryEvent(state, {
                  title: '🗿 Шёпот у северного обрыва',
                  text: 'Шаманы расчистили заросший барельеф у северного обрыва. Это не ворота — это древняя каменная арка причала. Под коркой лавы внизу что-то медленно и ритмично пульсирует.',
                  cta: 'Записать в хроники'
                });
              } else if (tech.id === 'tech_atlas_blueprint') {
                queueStoryEvent(state, {
                  title: '✦ Контур пробуждения',
                  text: 'Глифы сошлись в единый контур призыва. На нижней панели открылся неизвестный чертёж, но базового заряда Пирамиды (120⚡) не хватит, чтобы пробить толщу лавы одним лучом — понадобятся Сосуды Атлантиды.',
                  cta: 'Подготовить энергию'
                });
              }
            }
            for (const b of state.buildings) {
              if (b.typeId === 'shaman_hut' && !b.constructing) {
                for (let k = 0; k < 12; k++) {
                  const a = Math.random() * Math.PI * 2;
                  state.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * (25 + Math.random() * 35), vy: Math.sin(a) * (25 + Math.random() * 35), life: 0.9, maxLife: 0.9, color: '#2dd4bf', size: 3.5 });
                }
              }
            }
          }
        }
      }
    }

    // 4. Голод (приоритет: готовые пайки; если пайков нет — едят сырой маис 1:1, что невыгодно и снижает Довольство)
    const foodLawMult = (state.chronicleFlags && state.chronicleFlags.thinRations) ? 0.75 : 1.0;
    const totalFoodNeed = state.citizens.length * C.FOOD_PER_CITIZEN_PER_DAY * foodLawMult * dtDays;
    let fedRatio = 1;
    let eatingRaw = false;
    if (state.res.rations >= totalFoodNeed) state.res.rations -= totalFoodNeed;
    else {
      let rem = totalFoodNeed - state.res.rations; state.res.rations = 0;
      if (state.res.foodRaw >= rem) {
        state.res.foodRaw -= rem;
        eatingRaw = true;
      } else {
        const got = totalFoodNeed - (rem - state.res.foodRaw);
        if (state.res.foodRaw > 0.01) eatingRaw = true;
        state.res.foodRaw = 0;
        fedRatio = totalFoodNeed > 0 ? got / totalFoodNeed : 1;
      }
    }
    if (eatingRaw && !state._rawFoodWarned) {
      state._rawFoodWarned = true;
      addLog(state, '🌽 Пайки кончились! Люди едят сырую кукурузу (1:1) — изучи «Каменный очаг» и построй Кухню, чтобы удвоить еду!', 'warn');
    }

    // 5. Довольство (охват бань пропорционален вместимости: 1 баня = 10 чел., рабочие не нужны)
    const housingCap = getHousingCapacity(state);
    const housingRatio = state.citizens.length > 0 ? Math.min(1, housingCap / state.citizens.length) : 1;
    const bathCapPer = C.BUILDINGS.bathhouse.bathCapacity || 10;
    const totalBathCap = state.buildings.filter(b => b.typeId === 'bathhouse' && !b.constructing && !b.onFire && isBuildingWatered(b, state)).length * bathCapPer;
    const bathRatio = state.citizens.length > 0 ? Math.min(1, totalBathCap / state.citizens.length) : 0;
    let targetMorale = 30 + fedRatio * 35 + housingRatio * 25 + bathRatio * C.BUILDINGS.bathhouse.moraleBonus + (hasTech(state, 'tech_stone_houses') ? 6 : 0) - (eatingRaw ? 6 : 0);
    if (era.cataclysm === 'heatwave' && wrathFactor > 1.0) targetMorale -= 10;
    if (state.favor <= 0.01) targetMorale -= 15;
    targetMorale = Math.max(0, Math.min(100, targetMorale));
    state.morale = Math.max(0, Math.min(100, state.morale + (targetMorale - state.morale) * Math.min(1, dtHours * 0.12)));

    // 6. Рождаемость
    state._birthTimerHours += dtHours;
    if (state._birthTimerHours >= C.BIRTH_CHECK_INTERVAL_HOURS) {
      state._birthTimerHours = 0;
      if (state.morale >= C.BIRTH_MORALE_THRESHOLD && housingCap > state.citizens.length && Math.random() < C.BIRTH_CHANCE) {
        const home = state.buildings.find(b => C.BUILDINGS[b.typeId].housing > 0);
        const p = home ? { x: home.x, y: home.y } : M.polar(65, -90);
        state.citizens.push({
          id: 'c-' + (++state._nextId), x: p.x, y: p.y, tx: p.x, ty: p.y,
          isChild: true, growTimer: 0, hungerDays: 0, sickTimer: 0, rioting: false,
          assignedBuildingId: null, targetPileId: null, buildTargetId: null, buildSegKey: null,
          homeBuildingId: null, sleepingInside: false, sleepSpot: null,
          state: 'idle', carryType: null, workTimer: 0, speed: 24
        });
        state.stats.births++; addLog(state, 'В поселении родился ребёнок!', 'good');
      }
    }

    // 7. Камни и Змеи (при 100%-м гневе после проваленного Суда камни бьют даже днём!)
    // Лавовые камни вылетают только ДНЁМ (ночью люди спят — там работают змеи по бездомным!)
    if (C.ENABLE_ROCKS && !night && (era.cataclysm === 'rockfall' || wrathActive || state.favor < 55)) {
      const dayEsc = 1 + (state.day - 1) * 0.12;
      const catMult = (era.cataclysm === 'rockfall' || wrathActive) ? (1.8 * wrathFactor) : (0.7 + 0.5 * wrathFactor);
      state._rockTimer -= dt;
      if (state._rockTimer <= 0) { state._rockTimer = Math.max(1.8, C.BASE_ROCK_INTERVAL_SEC / (dayEsc * catMult)) * (0.7 + Math.random() * 0.6); spawnLavaRock(state); }
    }
    if (C.ENABLE_SNAKES && !state.activeEvent && (night || era.cataclysm === 'snakes')) {
      const evHaz = (window.TWDNarrative && window.TWDNarrative.getHazardsCfg) ? window.TWDNarrative.getHazardsCfg() : {};
      const allowFirstNight = evHaz.snakeFirstNight !== false;
      const firstNightLimitHit = state.day === 1 && (!allowFirstNight || (state._day1SnakeBites || 0) >= (evHaz.snakeFirstNightMax || 1));
      if (!firstNightLimitHit) {
        state._snakeTimerHours += dtHours;
        if (state._snakeTimerHours >= C.SNAKE_CHECK_INTERVAL_HOURS) {
          state._snakeTimerHours = 0;
          const snakeMult = era.cataclysm === 'snakes' ? (2.2 * wrathFactor) : 1.0;
          const targets = era.cataclysm === 'snakes'
            ? state.citizens
            : state.citizens.filter(c => !c.sleepingInside && !c.homeBuildingId);
          for (const c of targets) {
            if (c.sickTimer > 0) continue;
            if (Math.random() < C.BASE_SNAKE_BITE_CHANCE * snakeMult) {
              c.sickTimer = evHaz.snakeSickHours || C.SNAKE_BITE_SICK_HOURS || 5;
              if (state.day === 1) state._day1SnakeBites = (state._day1SnakeBites || 0) + 1;
              const hasHealer = state.buildings.some(b => b.typeId === 'healer_hut' && !b.constructing);
              const triggeredHealerScene = !hasHealer && window.TWDNarrative && window.TWDNarrative.triggerSceneById
                && window.TWDNarrative.triggerSceneById(state, 'sc_snake_healer', { citizenId: c.id }, api);
              if (!triggeredHealerScene) {
                state.activeEvent = {
                  id: 'snake-' + (++state._nextId),
                  citizenId: c.id,
                  responseRemainingHours: 6,
                  responseTotalHours: 6,
                  forceOpenOnExpire: false,
                  title: '🐍 Змея укусила жителя!',
                  text: era.cataclysm === 'snakes'
                    ? 'В Эру ядовитых змей гадюка ужалила паломника! Яд смертелен — без Хижины Знахаря он может погибнуть.'
                    : hasHealer
                      ? 'Ночью бездомного паломника укусила змея. Он не сможет работать, пока лекарь в Хижине Знахаря не поставит его на ноги.'
                      : 'Ночью бездомного паломника укусила змея. Без Хижины Знахаря он будет отлёживаться очень долго и выбыл из работы.'
                };
                addLog(state, '❗ Событие: змея укусила жителя (кликни по «!»).', 'warn');
              }
              break;
            }
          }
        }
      }
    }

    // 8. Полёт камней (купола Щита перехватывают камни ТОЛЬКО внутри Пояса 1 и активных мини-куполов Защитных кристаллов!)
    for (let i = state.rocks.length - 1; i >= 0; i--) {
      const r = state.rocks[i]; r.progress += dt / r.duration;
      r.x = r.sx + (r.tx - r.sx) * r.progress; r.y = r.sy + (r.ty - r.sy) * r.progress;
      if (shieldNet.active && r.progress >= 0.72 && isPointShielded(state, r.tx, r.ty)) {
        const lift = Math.sin(r.progress * Math.PI) * 32;
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * Math.PI * 2;
          state.particles.push({
            x: r.x, y: r.y - lift,
            vx: Math.cos(a) * (30 + Math.random() * 45),
            vy: Math.sin(a) * (30 + Math.random() * 45),
            life: 0.55, maxLife: 0.55,
            color: k % 2 === 0 ? '#00f5d4' : '#fde68a', size: 3.2
          });
        }
        state.stats.rocksBlocked = (state.stats.rocksBlocked || 0) + 1;
        if (state.stats.rocksBlocked === 1 || state.stats.rocksBlocked % 3 === 0) {
          addLog(state, `🛡️ Купол Щита перехватил лавовый камень (всего сбито: ${state.stats.rocksBlocked}).`, 'good');
        }
        state.rocks.splice(i, 1);
        continue;
      }
      if (r.progress >= 1) {
        for (let k = 0; k < 10; k++) { const a = Math.random() * Math.PI * 2; state.particles.push({ x: r.tx, y: r.ty, vx: Math.cos(a) * (25 + Math.random() * 35), vy: Math.sin(a) * (25 + Math.random() * 35), life: 0.6, maxLife: 0.6, color: '#f97316', size: 3 }); }
        const hitB = state.buildings.find(b => !C.BUILDINGS[b.typeId].indestructible && Math.hypot(b.x - r.tx, b.y - r.ty) < 22);
        if (hitB) {
          if (!hitB.onFire) { hitB.onFire = true; hitB.fireProgress = C.FIRE_START_PROGRESS || 35; addLog(state, `Лавовый камень поджёг ${C.BUILDINGS[hitB.typeId].name}!`, 'danger'); }
        } else {
          const victim = state.citizens.find(c => !c.sleepingInside && Math.hypot(c.x - r.tx, c.y - r.ty) < 22);
          if (victim) { removeCitizen(state, victim, 'rock'); addLog(state, 'Лавовый камень убил жителя под открытым небом!', 'danger'); }
        }
        state.rocks.splice(i, 1);
      }
    }
    promotePendingStory(state);

    // 9. Авто-назначение строителей на ручьи (1 чел) и здания/поля (до 5 чел) — днём свободные, а вечером (18:00–21:00) помогают все после смены как во Frostpunk!
    const canBuildTime = (phase === 'work' || phase === 'rest');
    function getAvailableBuilders() {
      if (phase === 'rest') {
        return state.citizens.filter(c => !c.isChild && !c.buildTargetId && !c.buildSegKey && !c.rioting && c.sickTimer <= 0 && c.state !== 'haul_to_pyramid');
      }
      return getFreeAdults(state).filter(c => !c.buildTargetId && !c.buildSegKey);
    }
    if (canBuildTime) {
      for (const seg of state.buildingSegs.values()) {
        if (seg.builderId) {
          const bc = state.citizens.find(c => c.id === seg.builderId && !c.rioting && c.sickTimer <= 0 && c.buildSegKey === seg.key);
          if (!bc) seg.builderId = null;
        }
        if (!seg.builderId) {
          const avail = getAvailableBuilders();
          if (avail.length > 0) {
            const c = avail[0];
            c.buildSegKey = seg.key; c.state = 'build';
            seg.builderId = c.id;
          }
        }
      }
      for (const b of state.buildings) {
        if (!b.constructing) continue;
        const maxB = b.typeId === 'field' ? 2 : C.BUILDING_MAX_BUILDERS;
        let cur = state.citizens.filter(c => c.buildTargetId === b.id && !c.rioting && c.sickTimer <= 0).length;
        while (cur < maxB) {
          const avail = getAvailableBuilders();
          if (avail.length === 0) break;
          const c = avail[0];
          c.buildTargetId = b.id; c.state = 'build';
          cur++;
        }
      }
    } else {
      // В сон снимаем вечерних помощников, у которых есть основная работа, чтобы утром вернулись на смену
      for (const c of state.citizens) {
        if ((c.assignedBuildingId || c.targetPileId) && (c.buildTargetId || c.buildSegKey)) {
          if (c.buildSegKey) {
            const seg = state.buildingSegs.get(c.buildSegKey);
            if (seg && seg.builderId === c.id) seg.builderId = null;
            c.buildSegKey = null;
          }
          c.buildTargetId = null;
        }
      }
    }

    // 10. Агенты-паломники
    const burning = state.buildings.filter(b => b.onFire && !b.constructing);
    const activeBaths = state.buildings.filter(b => b.typeId === 'bathhouse' && !b.constructing && !b.onFire && isBuildingWatered(b, state));
    state._trampleAccum += dt; const doTrample = state._trampleAccum >= 0.18; if (doTrample) state._trampleAccum = 0;

    for (let i = state.citizens.length - 1; i >= 0; i--) {
      const c = state.citizens[i];
      if (c.isChild) { c.growTimer += dtDays; if (c.growTimer >= C.CHILD_GROW_DAYS) { c.isChild = false; c.speed = C.CITIZEN_SPEED_MIN || 24; addLog(state, 'Ребёнок вырос и готов к работе!', 'good'); } }
      if (fedRatio < 0.85) {
        c.hungerDays += dtDays * (1 - fedRatio);
        if (c.hungerDays >= C.STARVATION_DAYS_TO_DIE) { removeCitizen(state, c, 'hunger'); addLog(state, 'Житель умер от голода!', 'danger'); continue; }
      } else c.hungerDays = Math.max(0, c.hungerDays - dtDays * 2);

      // Баф остужения после Бани (−55% скорости перегрева на 16 ч)
      if (c.bathBuffHours > 0) c.bathBuffHours = Math.max(0, c.bathBuffHours - dtHours);
      if (phase !== 'rest' && c.bathBuildingId) c.bathBuildingId = null;

      // Перегрев на раскалённой земле (вместо запрета стройки)
      if (!c.isChild && !c.sleepingInside && c.sickTimer <= 0) {
        const cLoc = M.getPointBeltAndRow(c.x, c.y);
        const onHotGround = cLoc && !M.isCellCooled(cLoc.b, cLoc.colIdx, cLoc.rowIdx, state);
        if (onHotGround) {
          const heatLawGain = (state.chronicleFlags && state.chronicleFlags.forcedHeatWork) ? 1.25 : (state.chronicleFlags && state.chronicleFlags.carefulHeat) ? 0.7 : 1.0;
          const bathCoolMult = (c.bathBuffHours > 0) ? 0.45 : 1.0;
          const isTransit = (c.state === 'walk' || c.state === 'idle' || c.state === 'carry');
          const actMult = isTransit ? (C.OVERHEAT_WALK_MULT || 0.42) : (c.state === 'build' ? 1.45 : 1.0);
          c.heatExposure = (c.heatExposure || 0) + (C.OVERHEAT_GAIN_PER_HOUR || 24) * actMult * heatLawGain * bathCoolMult * dtHours;
          if (c.heatExposure >= 100) {
            c.heatExposure = 0;
            c.sickTimer = C.OVERHEAT_BURN_SICK_HOURS || 6;
            state._hadHeatBurn = true;
            addLog(state, `🔥 Житель получил тепловой ожог на раскалённой земле (отлёживается ${c.sickTimer} ч).`, 'warn');
          }
        } else if (c.heatExposure > 0) {
          c.heatExposure = Math.max(0, c.heatExposure - (C.OVERHEAT_COOL_PER_HOUR || 60) * dtHours);
        }
      }

      if (c.sickTimer > 0) {
        // Ищем свободную койку в работающей Хижине Знахаря
        let hB = c.healerBuildingId ? state.buildings.find(b => b.id === c.healerBuildingId && !b.constructing && !b.onFire) : null;
        if (hB && getHealerStatus(hB, state).capacity <= 0) { c.healerBuildingId = null; hB = null; }
        if (!hB) {
          for (const hb of state.buildings) {
            if (hb.typeId !== 'healer_hut' || hb.constructing || hb.onFire) continue;
            const hs = getHealerStatus(hb, state);
            if (hs.patientsCount < hs.capacity) { c.healerBuildingId = hb.id; hB = hb; break; }
          }
        }
        let healRate = 0.25; // Без Хижины Знахаря больной отлёживается в 4 раза медленнее и не работает
        if (hB) {
          const atHealer = Math.hypot(c.x - hB.x, c.y - hB.y) < 16;
          if (atHealer) {
            const copalSaveMult = (state.chronicleFlags && state.chronicleFlags.copalHealers) ? 0.5 : 1.0;
            const needCopal = (C.HEALER_COPAL_PER_PATIENT_HOUR || 0.14) * copalSaveMult * dtHours;
            if (state.res.copal >= needCopal) {
              state.res.copal -= needCopal;
              healRate = C.HEALER_RATE_WITH_COPAL || 3.0;
            } else {
              healRate = C.HEALER_RATE_NO_COPAL || 1.6;
            }
            c.untreatedHours = 0;
          }
        } else {
          c.untreatedHours = (c.untreatedHours || 0) + dtHours;
          // Смерть от яда без лечебницы — только в Эру ядовитых змей! В обычные эры житель просто надолго выбывает из работы.
          if (era.cataclysm === 'snakes' && c.untreatedHours >= (C.UNTREATED_SICK_DEATH_HOURS || 10) && Math.random() < 0.05 * dtHours) {
            removeCitizen(state, c, 'snake');
            addLog(state, '💀 Житель погиб от смертельного яда без помощи Знахаря.', 'danger');
            continue;
          }
        }
        c.sickTimer -= dtHours * healRate;
        if (c.sickTimer <= 0) {
          c.sickTimer = 0;
          c.healerBuildingId = null;
          c.untreatedHours = 0;
        }
        if (era.cataclysm === 'snakes' && c.sickTimer > 0 && c.hungerDays > 0.7 && !hB && Math.random() < 0.03 * dtHours) {
          removeCitizen(state, c, 'snake');
          addLog(state, '💀 Житель умер от яда змеи и истощения.', 'danger');
          continue;
        }
      } else {
        c.healerBuildingId = null;
        c.untreatedHours = 0;
      }

      // Отравление кислотным дождём вне купола Щита
      if (isAcidRain && !c.isChild && !c.sleepingInside && c.sickTimer <= 0 && !isPointShielded(state, c.x, c.y)) {
        if (Math.random() < (C.ACID_RAIN_POISON_CHANCE_PER_HOUR || 0.075) * dtHours) {
          c.sickTimer = 6;
          addLog(state, '☣️ Житель отравился кислотным дождём вне Купола Щита (нужен Знахарь)!', 'warn');
        }
      }
      if (!c.isChild && state.morale < C.RIOT_MORALE_THRESHOLD) {
        if (!c.rioting && Math.random() < 0.06 * dtHours) { c.rioting = true; addLog(state, 'Житель взбунтовался против богов!', 'danger'); }
        if (c.rioting && state.morale < 12 && Math.random() < 0.04 * dtHours) { removeCitizen(state, c, 'riot'); addLog(state, 'Бунтующий житель сбежал с плато!', 'danger'); continue; }
      } else if (c.rioting && state.morale >= C.RIOT_MORALE_THRESHOLD + 8) c.rioting = false;

      // (приминание папоротника отключено в лайт-тестах)

      // Экстренное тушение пожаров в любое время суток (если здоров и не ребёнок/бунт)
      if (!c.isChild && c.sickTimer <= 0 && !c.rioting && burning.length > 0 && (!c.assignedBuildingId || !workTime || Math.random() < 0.02)) {
        const fb = burning.find(b => b.onFire);
        if (fb) {
          c.sleepingInside = false;
          if (moveCitizenToward(c, fb.x, fb.y, dt, state, fb.id)) {
            fb.fireProgress -= (C.FIRE_EXTINGUISH_PER_WORKER_HOUR || 30) * dtHours;
            if (fb.fireProgress <= 0 && fb.onFire) { fb.onFire = false; fb.fireProgress = 0; state.stats.firesPutOut++; addLog(state, `Пожар потушен (${C.BUILDINGS[fb.typeId].name})!`, 'good'); }
          }
          continue;
        }
      }

      // СОН (21:00–06:00): кто с жильём — идёт спать в дом, бездомные ложатся на улице (кроме ночной смены на Алтарях!)
      const isNightAltarWorker = (phase === 'sleep' && state.chronicleFlags && state.chronicleFlags.altarNightShift && c.assignedBuildingId && state.buildings.some(b => b.id === c.assignedBuildingId && b.typeId === 'altar' && !b.constructing && !b.onFire));
      if (phase === 'sleep' && !c.rioting && !isNightAltarWorker) {
        if (c.homeBuildingId) {
          const home = state.buildings.find(b => b.id === c.homeBuildingId);
          if (home) {
            if (moveCitizenToward(c, home.x, home.y, dt, state, home.id)) {
              c.sleepingInside = true;
              c.state = 'sleep_home';
            } else {
              c.sleepingInside = false;
              c.state = 'to_sleep';
            }
            continue;
          }
        }
        c.sleepingInside = false;
        if (!c.sleepSpot) {
          const ang = ((i * 37) % 360) + (Math.random() - 0.5) * 14;
          const rawSpot = M.polar(56 + (i % 4) * 7 + Math.random() * 4, ang);
          c.sleepSpot = M.findFreePointNear(state, rawSpot.x, rawSpot.y);
        }
        if (moveCitizenToward(c, c.sleepSpot.x, c.sleepSpot.y, dt, state)) {
          c.state = 'sleep_outside';
        } else {
          c.state = 'to_sleep';
        }
        continue;
      }

      // Если не сон — выходим из домов и очищаем уличную лежанку
      c.sleepingInside = false;
      if (phase !== 'sleep') c.sleepSpot = null;

      if (c.isChild || c.sickTimer > 0 || c.rioting) {
        if (c.sickTimer > 0 && c.healerBuildingId) {
          const hB = state.buildings.find(b => b.id === c.healerBuildingId && !b.constructing && !b.onFire);
          if (hB) {
            if (moveCitizenToward(c, hB.x + Math.sin(i) * 4, hB.y + Math.cos(i) * 4, dt, state, hB.id)) c.state = 'healing';
            continue;
          }
        }
        c.workTimer -= dt;
        if (c.workTimer <= 0) {
          c.workTimer = 2 + Math.random() * 3;
          const p = M.polar(58 + Math.random() * 30, Math.random() * 360);
          const fp = M.findFreePointNear(state, p.x, p.y);
          c.tx = fp.x; c.ty = fp.y;
        }
        moveCitizenToward(c, c.tx, c.ty, dt, state); continue;
      }

      // ОТДЫХ И ВЕЧЕРНЯЯ СТРОЙКА (18:00–21:00): если есть стройка — достраивают после смены, иначе гуляют и отдыхают
      if (phase === 'rest') {
        if (c.state === 'haul_to_pyramid' && c.carryType) {
          const cDeg = M.toPolar(c.x, c.y).deg;
          let bestDeg = -90, bestD = 999;
          for (const bd of [-90, 0, 90, 180]) { const d = M.angleDiff(cDeg, bd); if (d < bestD) { bestD = d; bestDeg = bd; } }
          const pTarget = M.polar(M.PYRAMID_RADIUS + 2, bestDeg);
          if (moveCitizenToward(c, pTarget.x, pTarget.y, dt, state)) {
            deliverAltarOffering(state, c.carryType, era);
            c.carryType = null; c.state = 'rest';
          }
          continue;
        }
        if (c.buildSegKey) {
          const seg = state.buildingSegs.get(c.buildSegKey);
          if (!seg) { c.buildSegKey = null; }
          else {
            if (moveCitizenToward(c, seg.x, seg.y, dt, state)) {
              const sLoc = M.getPointBeltAndRow(seg.x, seg.y);
              const sMult = (sLoc && !M.isCellCooled(sLoc.b, sLoc.colIdx, sLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
              seg.progress += dt * sMult;
              if (seg.progress >= seg.buildTime) {
                state.buildingSegs.delete(seg.key);
                state.builtSegs.add(seg.key);
                c.buildSegKey = null; c.state = 'rest';
                refreshWater(state);
              }
            }
            continue;
          }
        }
        if (c.buildTargetId) {
          const b = state.buildings.find(x => x.id === c.buildTargetId);
          if (!b || !b.constructing) { c.buildTargetId = null; }
          else {
            const reachR = (b.geom && Math.max(b.geom.spanW || 1, b.geom.spanH || 1) >= 4) ? 16 : 9;
            const reached = Math.hypot(b.x - c.x, b.y - c.y) <= reachR || moveCitizenToward(c, b.x + Math.sin(i * 1.3) * 6, b.y + Math.cos(i * 1.3) * 6, dt, state, b.id);
            if (reached) {
              const bLoc = M.getPointBeltAndRow(b.x, b.y);
              const bMult = (bLoc && !M.isCellCooled(bLoc.b, bLoc.colIdx, bLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
              b.buildProgress += dt * bMult;
              if (b.buildProgress >= b.buildTime - 0.05) {
                b.constructing = false;
                b.buildProgress = b.buildTime;
                for (const x of state.citizens) { if (x.buildTargetId === b.id) { x.buildTargetId = null; x.state = 'rest'; } }
                recalcMaxEnergy(state);
                const bDef = C.BUILDINGS[b.typeId];
                if (bDef && bDef.favorOnBuild) {
                  state.favor = Math.min(100, state.favor + bDef.favorOnBuild);
                  addLog(state, `🗿 Возведён Малый Идол: +${bDef.favorOnBuild} Милости богов!`, 'good');
                }
                if (!bDef.isField) {
                  addLog(state, `Построено: ${bDef.name}!${bDef.maxWorkers > 0 ? ' Кликни, чтобы назначить рабочих.' : ''}`, 'good');
                }
              }
            } else if (c.path === null) {
              // Не может добраться (например, вода без моста) — освобождаем строителя, прогресс стройки b.buildProgress сохранён!
              c.buildTargetId = null;
            }
            continue;
          }
        }
        c.state = 'rest';
        // Посещение Бани во время отдыха (18:00–21:00) с учётом вместимости (не на всех людей!)
        if (activeBaths.length > 0 && !c.isChild) {
          const bathCap = (C.BUILDINGS.bathhouse && C.BUILDINGS.bathhouse.bathCapacity) || 10;
          let myBath = c.bathBuildingId ? activeBaths.find(x => x.id === c.bathBuildingId) : null;
          if (!myBath && !(c.bathBuffHours > 12)) {
            let bestBath = null, bestD = Infinity;
            for (const bth of activeBaths) {
              const cnt = state.citizens.filter(x => x.bathBuildingId === bth.id).length;
              if (cnt >= bathCap) continue;
              const d = Math.hypot(bth.x - c.x, bth.y - c.y);
              if (d < bestD) { bestD = d; bestBath = bth; }
            }
            if (bestBath) { c.bathBuildingId = bestBath.id; myBath = bestBath; }
          }
          if (myBath) {
            if (moveCitizenToward(c, myBath.x + Math.sin(i * 1.7) * 6, myBath.y + Math.cos(i * 1.7) * 6, dt, state, myBath.id)) {
              c.heatExposure = Math.max(0, (c.heatExposure || 0) - 45 * dtHours);
              c.bathBuffHours = (C.BUILDINGS.bathhouse && C.BUILDINGS.bathhouse.bathCoolBuffHours) || 16;
            }
            continue;
          }
        }
        c.workTimer -= dt;
        if (c.workTimer <= 0) {
          c.workTimer = 2.5 + Math.random() * 3.5;
          let rawT;
          const home = c.homeBuildingId ? state.buildings.find(b => b.id === c.homeBuildingId) : null;
          if (home && Math.random() < 0.45) {
            rawT = { x: home.x + (Math.random() - 0.5) * 16, y: home.y + (Math.random() - 0.5) * 16 };
          } else {
            rawT = M.polar(56 + Math.random() * 28, Math.random() * 360);
          }
          const fp = M.findFreePointNear(state, rawT.x, rawT.y);
          c.tx = fp.x; c.ty = fp.y;
        }
        moveCitizenToward(c, c.tx, c.ty, dt, state);
        continue;
      }

      if (c.state === 'rest' || c.state === 'sleep_home' || c.state === 'sleep_outside' || c.state === 'to_sleep') {
        c.state = 'idle';
      }

      if (c.buildSegKey) {
        const seg = state.buildingSegs.get(c.buildSegKey);
        if (!seg) { c.buildSegKey = null; c.state = 'idle'; continue; }
        if (moveCitizenToward(c, seg.x, seg.y, dt, state)) {
          const sLoc = M.getPointBeltAndRow(seg.x, seg.y);
          const sMult = (sLoc && !M.isCellCooled(sLoc.b, sLoc.colIdx, sLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
          seg.progress += dt * sMult;
          if (seg.progress >= seg.buildTime) {
            state.buildingSegs.delete(seg.key);
            state.builtSegs.add(seg.key);
            c.buildSegKey = null; c.state = 'idle';
            refreshWater(state);
          }
        }
        continue;
      }

      if (c.buildTargetId) {
        const b = state.buildings.find(x => x.id === c.buildTargetId);
        if (!b || !b.constructing) { c.buildTargetId = null; c.state = 'idle'; continue; }
        const reachR = (b.geom && Math.max(b.geom.spanW || 1, b.geom.spanH || 1) >= 4) ? 16 : 9;
        const reached = Math.hypot(b.x - c.x, b.y - c.y) <= reachR || moveCitizenToward(c, b.x + Math.sin(i * 1.3) * 6, b.y + Math.cos(i * 1.3) * 6, dt, state, b.id);
        if (reached) {
          const bLoc = M.getPointBeltAndRow(b.x, b.y);
          const bMult = (bLoc && !M.isCellCooled(bLoc.b, bLoc.colIdx, bLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
          b.buildProgress += dt * bMult;
          if (b.buildProgress >= b.buildTime - 0.05) {
            b.constructing = false;
            b.buildProgress = b.buildTime;
            for (const x of state.citizens) { if (x.buildTargetId === b.id) { x.buildTargetId = null; x.state = 'idle'; } }
            recalcMaxEnergy(state);
            const bDef = C.BUILDINGS[b.typeId];
            if (bDef && bDef.favorOnBuild) {
              state.favor = Math.min(100, state.favor + bDef.favorOnBuild);
              addLog(state, `🗿 Возведён Малый Идол: +${bDef.favorOnBuild} Милости богов!`, 'good');
            }
            if (!bDef.isField) {
              addLog(state, `Построено: ${bDef.name}!${bDef.maxWorkers > 0 ? ' Кликни, чтобы назначить рабочих.' : ''}`, 'good');
            }
          }
        } else if (c.path === null) {
          // Не может добраться — освобождаем строителя, накопленный процент b.buildProgress сохранён!
          c.buildTargetId = null; c.state = 'idle';
        }
        continue;
      }

      if (c.assignedBuildingId) {
        const b = state.buildings.find(x => x.id === c.assignedBuildingId);
        if (!b) { c.assignedBuildingId = null; continue; }
        // Отказ от работы при превышении предела температуры здания (>= 55°C)
        if (!b.constructing && isBuildingTooHot(b, state)) {
          c.state = 'too_hot';
          c.workTimer -= dt;
          if (c.workTimer <= 0) {
            c.workTimer = 3 + Math.random() * 3;
            const p = M.polar(56 + Math.random() * 24, Math.random() * 360);
            const fp = M.findFreePointNear(state, p.x, p.y);
            c.tx = fp.x; c.ty = fp.y;
          }
          if (c.tx) moveCitizenToward(c, c.tx, c.ty, dt, state);
          continue;
        }
        if (b.typeId === 'altar') {
          const rType = b.altarResource || 'wood', offer = C.ALTAR_OFFERINGS[rType];
          if (c.altarCooldown > 0) c.altarCooldown = Math.max(0, c.altarCooldown - dtHours);
          if (c.state === 'haul_to_pyramid') {
            const cDeg = M.toPolar(c.x, c.y).deg;
            let bestDeg = -90, bestD = 999;
            for (const bd of [-90, 0, 90, 180]) { const d = M.angleDiff(cDeg, bd); if (d < bestD) { bestD = d; bestDeg = bd; } }
            const pTarget = M.polar(M.PYRAMID_RADIUS + 2, bestDeg);
            if (moveCitizenToward(c, pTarget.x, pTarget.y, dt, state)) {
              deliverAltarOffering(state, rType, era);
              c.carryType = null; c.state = 'work';
              c.altarCooldown = C.ALTAR_TRIP_COOLDOWN_HOURS != null ? C.ALTAR_TRIP_COOLDOWN_HOURS : 0.75;
            }
          } else if (moveCitizenToward(c, b.x, b.y, dt, state, b.id) && !(c.altarCooldown > 0) && state.res[rType] >= offer.amountPerTrip) {
            state.res[rType] -= offer.amountPerTrip; c.carryType = rType; c.state = 'haul_to_pyramid';
          }
        } else if (b.typeId === 'sawmill') {
          const sm = getSawmillStatus(b, state);
          if (c.sawmillCarry > 0) {
            c.state = 'haul_to_sawmill';
            c.carryType = 'wood';
            if (moveCitizenToward(c, b.x, b.y, dt, state, b.id)) {
              const freeW = getFreeStorage(state, 'wood');
              if (freeW > 0.001) state.res.wood += Math.min(freeW, c.sawmillCarry);
              c.sawmillCarry = 0;
              c.carryType = null;
              c.state = 'work';
            }
          } else if (sm.nearestCell && getFreeStorage(state, 'wood') > 0.001) {
            const fc = sm.nearestCell;
            if (moveCitizenToward(c, fc.x + Math.sin(i * 1.7) * 4, fc.y + Math.cos(i * 1.7) * 4, dt, state)) {
              c.state = 'work';
              const sawMult = hasTech(state, 'tech_sharp_saws') ? 1.35 : 1.0;
              const fLoc = M.getPointBeltAndRow(fc.x, fc.y);
              const fHeat = (fLoc && !M.isCellCooled(fLoc.b, fLoc.colIdx, fLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
              c.sawmillChopTimer = (c.sawmillChopTimer || 0) + dtHours * sawMult * fHeat;
              if (c.sawmillChopTimer >= (C.SAWMILL_CHOP_HOURS || 1.1)) {
                c.sawmillChopTimer = 0;
                const take = Math.min(fc.wood, C.SAWMILL_CARRY_AMOUNT || 5);
                fc.wood -= take;
                c.sawmillCarry = take;
                c.carryType = 'wood';
                if (fc.wood <= 0.05) {
                  state.forestCells.delete(fc.key);
                  navDirty = true;
                  for (let k = 0; k < 7; k++) {
                    const a = Math.random() * Math.PI * 2;
                    state.particles.push({ x: fc.x, y: fc.y, vx: Math.cos(a) * (18 + Math.random() * 24), vy: Math.sin(a) * (18 + Math.random() * 24), life: 0.7, maxLife: 0.7, color: '#a16207', size: 2.8 });
                  }
                  if (M.getForestInRadius(state, b.x, b.y).length === 0) {
                    addLog(state, '🌲 Лес вокруг Лесопилки полностью вырублен — место расчищено под застройку!', 'warn');
                  }
                }
              }
            }
          } else {
            if (moveCitizenToward(c, b.x + Math.sin(state.timeSec + i) * 6, b.y + Math.cos(state.timeSec + i) * 6, dt, state, b.id)) c.state = 'work';
          }
        } else if (b.typeId === 'copal_collector') {
          const cs = getCopalCollectorStatus(b, state);
          if (c.copalCarry > 0) {
            c.state = 'haul_to_copal';
            c.carryType = 'copal';
            if (moveCitizenToward(c, b.x, b.y, dt, state, b.id)) {
              const freeC = getFreeStorage(state, 'copal');
              if (freeC > 0.001) state.res.copal += Math.min(freeC, c.copalCarry);
              c.copalCarry = 0;
              c.carryType = null;
              c.state = 'work';
            }
          } else if (cs.ceiba && getFreeStorage(state, 'copal') > 0.001) {
            const cb = cs.ceiba;
            const ang = (i * 1.9 + state.timeSec * 0.4);
            const tx = cb.x + Math.cos(ang) * 14, ty = cb.y + Math.sin(ang) * 14;
            if (moveCitizenToward(c, tx, ty, dt, state)) {
              c.state = 'work';
              const cLoc = M.getPointBeltAndRow(cb.x, cb.y);
              const cHeat = (cLoc && !M.isCellCooled(cLoc.b, cLoc.colIdx, cLoc.rowIdx, state)) ? (C.HOT_WORK_SPEED_MULT || 0.55) : 1.0;
              c.copalHarvestTimer = (c.copalHarvestTimer || 0) + dtHours * cHeat;
              if (c.copalHarvestTimer >= (C.COPAL_HARVEST_HOURS || 1.4)) {
                c.copalHarvestTimer = 0;
                const take = Math.min(cb.amount, C.COPAL_CARRY_AMOUNT || 3);
                cb.amount -= take;
                c.copalCarry = take;
                c.carryType = 'copal';
                const cDef = C.BUILDINGS.copal_collector;
                if (Math.random() < (cDef.crystalChancePerHour || 0.03) * (C.COPAL_HARVEST_HOURS || 1.4)) {
                  state.res.crystals += 1; addLog(state, 'В корнях Сейбы найден древний Кристалл энергии!', 'good');
                }
                if (cb.amount <= 0.05) {
                  cb.amount = 0;
                  navDirty = true;
                  if (cb.hasFissure !== false) {
                    cb.phase = 'fissure';
                    for (let k = 0; k < 16; k++) {
                      const a = Math.random() * Math.PI * 2;
                      state.particles.push({ x: cb.x, y: cb.y, vx: Math.cos(a) * (25 + Math.random() * 40), vy: Math.sin(a) * (25 + Math.random() * 40), life: 1.0, maxLife: 1.0, color: '#f59e0b', size: 3.5 });
                    }
                    addLog(state, `🌟 ${cb.name} иссякла! Под ней вскрылся Янтарный разлом — изучи «Глубинные копи» и построй Шахту копала.`, 'warn');
                  } else {
                    cb.phase = 'depleted';
                    addLog(state, `🌳 ${cb.name} отдала всю смолу и усохла — под ней нет копи копала, земля свободна.`, 'info');
                  }
                }
              }
            }
          } else {
            if (moveCitizenToward(c, b.x, b.y, dt, state, b.id)) c.state = 'work';
          }
        } else if (b.typeId === 'farm') {
          const fs = getFarmFieldsStatus(b, state);
          if (c.farmCarry > 0) {
            c.state = 'haul_to_depot';
            c.carryType = 'foodRaw';
            const st = findNearestStorage(state, c.x, c.y);
            if (moveCitizenToward(c, st.x, st.y, dt, state, st.id)) {
              const freeF = getFreeStorage(state, 'foodRaw');
              if (freeF > 0.001) {
                state.res.foodRaw += Math.min(freeF, c.farmCarry);
                for (let k = 0; k < 3; k++) {
                  const a = Math.random() * Math.PI * 2;
                  state.particles.push({ x: st.x, y: st.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 0.45, maxLife: 0.45, color: '#a3e635', size: 2.2 });
                }
              }
              c.farmCarry = 0;
              c.carryType = null;
              c.state = 'work';
            }
          } else {
            const wateredFields = fs.fields.filter(f => isBuildingWatered(f, state));
            if (wateredFields.length > 0 && getFreeStorage(state, 'foodRaw') > 0.001) {
              const fld = wateredFields[i % wateredFields.length];
              if (moveCitizenToward(c, fld.x + Math.sin(state.timeSec + i) * 4, fld.y + Math.cos(state.timeSec + i) * 4, dt, state, fld.id)) {
                c.state = 'work';
                const fDef = C.BUILDINGS.farm;
                const farmMult = hasTech(state, 'tech_fertile_silt') ? 1.35 : 1.0;
                const rainFarmMult = (isAcidRain && !isPointShielded(state, b.x, b.y)) ? (C.ACID_RAIN_FARM_MULT || 0.2) : 1.0;
                const batch = C.FARM_CARRY_AMOUNT || 4;
                c.farmHarvestTimer = (c.farmHarvestTimer || 0) + dtHours * (fDef.prodPerWorkerHour || 1.9) * farmMult * heatPenalty * rainFarmMult;
                if (c.farmHarvestTimer >= batch) {
                  c.farmHarvestTimer = 0;
                  c.farmCarry = batch;
                  c.carryType = 'foodRaw';
                  c.state = 'haul_to_depot';
                }
              }
            } else {
              if (moveCitizenToward(c, b.x + Math.sin(state.timeSec + i) * 6, b.y + Math.cos(state.timeSec + i) * 6, dt, state, b.id)) c.state = 'work';
            }
          }
        } else {
          if (moveCitizenToward(c, b.x + Math.sin(state.timeSec + i) * 7, b.y + Math.cos(state.timeSec + i) * 7, dt, state, b.id)) c.state = 'work';
        }
        continue;
      }

      // Доставка собранной охапки валежника/маиса в ближайший склад (засчитывается ТОЛЬКО при сдаче на склад!)
      if (c.pileCarry > 0 && c.pileCarryType) {
        c.state = 'haul_to_depot';
        c.carryType = c.pileCarryType;
        const st = findNearestStorage(state, c.x, c.y);
        if (moveCitizenToward(c, st.x, st.y, dt, state, st.id)) {
          const freeCap = getFreeStorage(state, c.pileCarryType);
          if (freeCap > 0.001) {
            state.res[c.pileCarryType] += Math.min(freeCap, c.pileCarry);
            for (let k = 0; k < 3; k++) {
              const a = Math.random() * Math.PI * 2;
              state.particles.push({
                x: st.x, y: st.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14,
                life: 0.45, maxLife: 0.45,
                color: c.pileCarryType === 'wood' ? '#d9a55b' : '#a3e635', size: 2.2
              });
            }
          }
          c.pileCarry = 0;
          c.pileCarryType = null;
          c.carryType = null;
          c.state = c.targetPileId ? 'gather' : 'idle';
        }
        continue;
      }

      if (c.targetPileId) {
        const pile = state.piles.find(p => p.id === c.targetPileId);
        if (!pile) { c.targetPileId = null; c.state = 'idle'; continue; }
        let gx = pile.x, gy = pile.y;
        if (pile.type === 'wood') {
          if (!pile._approachPt || pile._approachNavVer !== state.navVersion) {
            pile._approachPt = M.findFreePointNear(state, pile.x, pile.y);
            pile._approachNavVer = state.navVersion;
          }
          gx = pile._approachPt.x; gy = pile._approachPt.y;
        }
        if (moveCitizenToward(c, gx, gy, dt, state)) {
          const loc = M.getPointBeltAndRow(pile.x, pile.y);
          const cool = !loc || M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state);
          const gatherMult = hasTech(state, 'tech_faster_gathering') ? 1.35 : 1.0;
          const rate = (cool ? 1.0 : 0.55) * 1.85 * gatherMult * dtHours;
          if (pile.type === 'crystal') {
            pile.amount -= dtHours * 0.45 * gatherMult;
            if (pile.amount <= 0) {
              state.res.crystals += 1; addLog(state, 'Собран древний Кристалл энергии! Рабочие свободны.', 'good');
              for (const x of state.citizens) { if (x.targetPileId === pile.id) { x.targetPileId = null; x.state = 'idle'; } }
              state.piles = state.piles.filter(x => x.id !== pile.id);
            }
          } else if (getFreeStorage(state, pile.type) > 0.001) {
            c.state = 'gather';
            const batchTarget = Math.min(pile.amount, C.PILE_CARRY_AMOUNT || 4);
            c.pileGatherTimer = (c.pileGatherTimer || 0) + rate;
            if (c.pileGatherTimer >= batchTarget) {
              const take = Math.min(pile.amount, batchTarget);
              c.pileGatherTimer = 0;
              if (take > 0) {
                pile.amount -= take;
                c.pileCarry = take;
                c.pileCarryType = pile.type;
                c.carryType = pile.type;
                c.state = 'haul_to_depot';
                // Валежник и маис тают по одной 1×1 секции с края кластера по мере сбора!
                if (pile.cells && pile.cells.length > 1) {
                  const initCnt = pile.initialCellCount || pile.cells.length;
                  const wantCells = Math.max(1, Math.ceil((pile.amount / pile.maxAmount) * initCnt));
                  let shrunk = false;
                  while (pile.cells.length > wantCells && pile.cells.length > 1) {
                    const removed = pile.cells.pop();
                    shrunk = true;
                    for (let k = 0; k < 5; k++) {
                      const a = Math.random() * Math.PI * 2;
                      state.particles.push({
                        x: removed.x, y: removed.y, vx: Math.cos(a) * 18, vy: Math.sin(a) * 18,
                        life: 0.55, maxLife: 0.55, color: pile.type === 'wood' ? '#d9a55b' : '#a3e635', size: 2.2
                      });
                    }
                  }
                  if (shrunk) {
                    pile.x = pile.cells.reduce((s, cl) => s + cl.x, 0) / pile.cells.length;
                    pile.y = pile.cells.reduce((s, cl) => s + cl.y, 0) / pile.cells.length;
                    navDirty = true;
                  }
                }
              }
              if (pile.amount <= 0.1) {
                addLog(state, 'Куча ресурсов исчерпана — сборщики несут последнюю охапку на склад.', 'info');
                for (const x of state.citizens) {
                  if (x.targetPileId === pile.id) {
                    x.targetPileId = null;
                    if (!(x.pileCarry > 0)) x.state = 'idle';
                  }
                }
                state.piles = state.piles.filter(x => x.id !== pile.id);
              }
            }
          }
        }
      } else {
        c.workTimer -= dt;
        if (c.workTimer <= 0) {
          c.workTimer = 3 + Math.random() * 4;
          const p = M.polar(58 + Math.random() * 30, Math.random() * 360);
          const fp = M.findFreePointNear(state, p.x, p.y);
          c.tx = fp.x; c.ty = fp.y;
        }
        moveCitizenToward(c, c.tx, c.ty, dt, state);
      }
    }

    // 10. Режиссёр нарратива, многоголосых диалогов и квестов-обещаний (narrative.js)
    if (window.TWDNarrative) {
      window.TWDNarrative.stepNarrative(state, dtHours, api);
    }

    if (state.citizens.length <= 3) { state.gameOver = true; state.endReason = 'Племя вымерло на раскалённом плато под гневом богов.'; }
  }

  function getHealerStatus(b, state) {
    const C = window.TWD_CONFIG || {};
    const bedsArr = C.HEALER_BEDS_BY_WORKERS || [0, 2, 3];
    const activeWorkers = state.citizens.filter(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0).length;
    const capacity = (b.constructing || b.onFire) ? 0 : (bedsArr[Math.min(activeWorkers, bedsArr.length - 1)] || 0);
    const patientsCount = state.citizens.filter(c => c.healerBuildingId === b.id && c.sickTimer > 0).length;
    return { activeWorkers, capacity, patientsCount };
  }

  function getBathhouseStatus(b, state) {
    const cap = (window.TWD_CONFIG.BUILDINGS.bathhouse && window.TWD_CONFIG.BUILDINGS.bathhouse.bathCapacity) || 10;
    const visitors = state.citizens.filter(c => c.bathBuildingId === b.id).length;
    const totalBaths = state.buildings.filter(x => x.typeId === 'bathhouse' && !x.constructing && !x.onFire && isBuildingWatered(x, state)).length;
    return { visitors, capacity: cap, totalCapacity: totalBaths * cap };
  }

  function getLogisticsEstimate(b, state) {
    if (!b || b.constructing) return null;
    const C = window.TWD_CONFIG || {};
    const secPerHour = (C.SECONDS_PER_DAY || 360) / 24;
    const avgSpeed = ((C.CITIZEN_SPEED_MIN || 22) + (C.CITIZEN_SPEED_MAX || 26)) * 0.5;
    const activeWorkers = Math.max(0, state.citizens.filter(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0).length);
    const wCount = Math.max(1, activeWorkers);

    if (b.typeId === 'sawmill') {
      const sm = getSawmillStatus(b, state);
      if (!sm.nearestCell) return null;
      const distPx = Math.hypot(sm.nearestCell.x - b.x, sm.nearestCell.y - b.y);
      const tripHours = (2 * distPx / avgSpeed) / secPerHour;
      const sawMult = hasTech(state, 'tech_sharp_saws') ? 1.35 : 1.0;
      const cycleHours = ((C.SAWMILL_CHOP_HOURS || 1.1) / sawMult) + tripHours;
      const perWorker = (C.SAWMILL_CARRY_AMOUNT || 5) / Math.max(0.2, cycleHours);
      return {
        distPx: Math.round(distPx),
        perHour: +(perWorker * (activeWorkers > 0 ? activeWorkers : 0)).toFixed(1),
        perWorkerHour: +perWorker.toFixed(1),
        tx: sm.nearestCell.x, ty: sm.nearestCell.y,
        color: '#4ade80', unit: '🪵/ч'
      };
    }
    if (b.typeId === 'copal_collector') {
      const cs = getCopalCollectorStatus(b, state);
      if (!cs.ceiba) return null;
      const distPx = Math.hypot(cs.ceiba.x - b.x, cs.ceiba.y - b.y);
      const tripHours = (2 * distPx / avgSpeed) / secPerHour;
      const cycleHours = (C.COPAL_HARVEST_HOURS || 1.4) + tripHours;
      const perWorker = (C.COPAL_CARRY_AMOUNT || 3) / Math.max(0.2, cycleHours);
      return {
        distPx: Math.round(distPx),
        perHour: +(perWorker * (activeWorkers > 0 ? activeWorkers : 0)).toFixed(1),
        perWorkerHour: +perWorker.toFixed(1),
        tx: cs.ceiba.x, ty: cs.ceiba.y,
        color: '#fbbf24', unit: '🟡/ч'
      };
    }
    if (b.typeId === 'altar') {
      const pol = M.toPolar(b.x, b.y);
      const pTarget = M.polar(M.PYRAMID_RADIUS + 4, pol.deg);
      const distPx = Math.hypot(pTarget.x - b.x, pTarget.y - b.y);
      const tripHours = (2 * distPx / avgSpeed) / secPerHour;
      const cycleHours = (C.ALTAR_TRIP_COOLDOWN_HOURS != null ? C.ALTAR_TRIP_COOLDOWN_HOURS : 0.5) + tripHours;
      const tripsPerWorker = 1 / Math.max(0.2, cycleHours);
      return {
        distPx: Math.round(distPx),
        perHour: +(tripsPerWorker * (activeWorkers > 0 ? activeWorkers : 0)).toFixed(1),
        perWorkerHour: +tripsPerWorker.toFixed(1),
        tx: pTarget.x, ty: pTarget.y,
        color: '#c084fc', unit: 'ходок/ч'
      };
    }
    return null;
  }

  function applyChronicleChoice(state, chronicleId, title, choice) {
    if (!state.chronicleFlags) state.chronicleFlags = {};
    if (!state.chronicleLaws) state.chronicleLaws = [];
    if (choice.effect) state.chronicleFlags[choice.effect] = true;
    if (choice.morale) state.morale = Math.max(0, Math.min(100, state.morale + choice.morale));
    if (choice.favor) state.favor = Math.max(0, Math.min(100, state.favor + choice.favor));
    state.chronicleLaws.push({ id: chronicleId, title, label: choice.label, desc: choice.desc });
    addLog(state, `📜 Скрижаль: принято «${choice.label}» (${choice.desc}).`, 'info');
  }

  function getActiveEventWorldPos(state) {
    const ev = state && state.activeEvent;
    if (!ev || ev.kind === 'intro') return null;
    if (ev.citizenId) {
      const c = state.citizens.find(x => x.id === ev.citizenId);
      if (c) return { x: c.x, y: c.y, symbol: '!', color: '#f87171', kind: 'citizen' };
    }
    if (ev.buildingId) {
      const b = state.buildings.find(x => x.id === ev.buildingId);
      if (b) return { x: b.x, y: b.y, symbol: '!', color: '#fbbf24', kind: 'building' };
    }
    const anchor = (ev.scene && ev.scene.anchor) || ev.anchor || 'pyramid';
    if (anchor === 'sick') {
      const sick = state.citizens.find(c => c.sickTimer > 0);
      if (sick) return { x: sick.x, y: sick.y, symbol: '!', color: '#f87171', kind: 'citizen' };
    }
    if (anchor === 'altar') {
      const a = state.buildings.find(b => b.typeId === 'altar' && !b.constructing);
      if (a) return { x: a.x, y: a.y, symbol: '!', color: '#fbbf24', kind: 'building' };
    }
    if (anchor === 'ceiba' && state.ceibas && state.ceibas.length > 0) {
      const cb = state.ceibas[0];
      return { x: cb.x, y: cb.y, symbol: '✦', color: '#2dd4bf', kind: 'feature' };
    }
    if (anchor === 'warehouse') {
      const wh = state.buildings.find(b => b.typeId === 'warehouse');
      if (wh) return { x: wh.x, y: wh.y, symbol: '!', color: '#fbbf24', kind: 'building' };
    }
    return { x: M.CX, y: M.CY, symbol: ev.kind === 'story' ? '✦' : '!', color: '#2dd4bf', kind: 'pyramid' };
  }

  const api = {
    createInitialState, refreshWater, setMapLayout, setWaterLevel,
    getCrystalColor, getWheelInfo, setWheelTarget,
    getShieldNetworkStatus, getShieldEnergyCost, isPointShielded, setShieldActive, promotePendingStory, applyChronicleChoice, getActiveEventWorldPos, step,
    getCurrentEra, getNextEraInfo, getDayPhase, isWorkHours, isNight, getBuildingHousing, getHousingCapacity, getAdults, getFreeAdults,
    isBuildingWatered, getBuildingTempInfo, isBuildingTooHot, findNearestStorage, getFarmFieldsStatus, getSawmillStatus, getCopalCollectorStatus, getHealerStatus, getBathhouseStatus, getLogisticsEstimate,
    getStorageCaps, getFreeStorage, demolishBuilding,
    canAfford, tryBuild, changeWorkers, changePileWorkers,
    performHumanSacrifice, useCrystalInPyramid, addLog,
    getTech, hasTech, isTierUnlocked, isTechPaid, isBuildingUnlocked, getShamanHutsStatus,
    getMaxWaterLevel, getWaterEnergyCost, getAltarMultipliers,
    canStartResearch, startResearch, cancelResearch, unlockAllTechs
  };
  return api;
})();
