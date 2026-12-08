// TWD Light v0.4 — Симуляция: 30 паломников, ручное назначение, посекционные ручьи, 2 раскладки карты, голод, ночь, боги и Атлант
window.TWDSim = (function () {
  const M = window.TWDMap;

  function createInitialState(mapLayout = 'even') {
    const C = window.TWD_CONFIG;
    const piles = M.createStarterPiles();
    const fernMask = M.createFernMask();

    // Стартовый лагерь в Поясе 1 (разведены по сторонам от 12 часов при любом числе секторов)
    const b1Count = M.BELTS[0].count;
    const tentGeom = M.getBuildingGeometry(1, (b1Count - 2 + b1Count) % b1Count, 0, 1, 1);
    const whGeom = M.getBuildingGeometry(1, 1 % b1Count, 0, 1, 1);

    const buildings = [
      { id: 'b-tent-0', typeId: 'tent', x: tentGeom.x, y: tentGeom.y, beltId: 1, geom: tentGeom, workers: 0, onFire: false, fireProgress: 0, hp: 100, constructing: false, buildProgress: 1, buildTime: 1 },
      { id: 'b-wh-0', typeId: 'warehouse', x: whGeom.x, y: whGeom.y, beltId: 1, geom: whGeom, workers: 0, onFire: false, fireProgress: 0, hp: 100, constructing: false, buildProgress: 1, buildTime: 1 }
    ];

    const citizens = [];
    for (let i = 0; i < C.START_POPULATION; i++) {
      const p = M.polar(58 + Math.random() * 28, Math.random() * 360);
      citizens.push({
        id: 'c-' + i, x: p.x, y: p.y, tx: p.x, ty: p.y,
        isChild: false, growTimer: 0, hungerDays: 0, sickTimer: 0, rioting: false,
        assignedBuildingId: null, targetPileId: null, buildTargetId: null, buildSegKey: null,
        state: 'idle', carryType: null, workTimer: Math.random() * 2, speed: 34 + Math.random() * 8
      });
    }

    const state = {
      timeSec: 0, day: 1, hour: 7.0, speed: 1, paused: false,
      gameOver: false, victory: false, endReason: '',
      atlasCutscene: { active: false, progress: 0 },

      mapLayout,                 // 'even' (Ровные кольца + 6 островов) | 'glyph' (3 дуги + Сюрикен 6)
      waterLevel: 0,             // 0..4 (старт с 0 — самотёк у Пирамиды)
      builtSegs: new Set(),      // Готовые посекционные ручьи "beltId:rayIdx:rowIdx"
      buildingSegs: new Map(),   // Строящиеся секции ручьёв (1 строитель на секцию)
      waterCache: null,

      res: {
        wood: C.START_WOOD, foodRaw: C.START_FOOD_RAW, rations: C.START_RATIONS,
        copal: C.START_COPAL, crystals: C.START_CRYSTALS,
        energy: C.START_ENERGY, maxEnergy: C.BASE_MAX_ENERGY
      },

      favor: C.START_FAVOR,
      morale: C.START_MORALE,

      buildings, piles, citizens, fernMask,
      rocks: [], particles: [], activeEvent: null,
      _rockTimer: 6, _wrathRockTimer: 12, _favorZeroWarned: false, _snakeTimerHours: 0, _birthTimerHours: 0, _trampleAccum: 0, _lastEraId: 1, _nextId: 100,

      stats: { deathsHunger: 0, deathsRock: 0, deathsSnake: 0, deathsSacrifice: 0, fledRiot: 0, births: 0, firesPutOut: 0, sacrificesMade: 0 },
      logs: [{ day: 1, text: '30 паломников у Пирамиды. Кликни по кучам дерева/еды и назначь собирателей!', tone: 'warn' }]
    };

    refreshWater(state);
    M.initCellTemps(state);
    return state;
  }

  function refreshWater(state) {
    state.waterCache = M.computeWaterState(state);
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

  function addLog(state, text, tone = 'info') {
    state.logs.unshift({ day: state.day, text, tone });
    if (state.logs.length > 18) state.logs.pop();
  }

  function getCurrentEra(state) {
    const eras = window.TWD_CONFIG.ERAS;
    for (const e of eras) { if (state.day >= e.startDay && state.day <= e.endDay) return e; }
    return eras[eras.length - 1];
  }

  function isNight(state) {
    const C = window.TWD_CONFIG;
    return state.hour >= C.NIGHT_START_HOUR || state.hour < C.NIGHT_END_HOUR;
  }

  function getHousingCapacity(state) {
    let cap = 0;
    for (const b of state.buildings) {
      if (b.constructing) continue;
      const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
      if (def.housing) cap += def.housing;
    }
    return cap;
  }

  function getAdults(state) { return state.citizens.filter(c => !c.isChild); }
  function getFreeAdults(state) { return state.citizens.filter(c => !c.isChild && !c.assignedBuildingId && !c.targetPileId && !c.buildTargetId && !c.buildSegKey && !c.rioting && c.sickTimer <= 0); }

  function isBuildingWatered(b, state) {
    const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
    if (!def.needsWater) return true;
    const g = b.geom;
    const belt = M.BELTS[g.beltId - 1];
    return M.isCellCooled(belt, g.colStart, g.rowStart, state);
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

  function canAfford(state, cost) {
    return state.res.wood >= (cost.wood || 0) && state.res.copal >= (cost.copal || 0) && state.res.energy >= (cost.energy || 0);
  }

  function spendCost(state, cost) {
    state.res.wood -= (cost.wood || 0);
    state.res.copal -= (cost.copal || 0);
    state.res.energy -= (cost.energy || 0);
  }

  function changeWorkers(state, building, delta) {
    const def = window.TWD_CONFIG.BUILDINGS[building.typeId];
    if (!def.maxWorkers) return;
    if (delta > 0) {
      if (building.workers >= def.maxWorkers) return;
      const free = getFreeAdults(state);
      if (free.length === 0) return;
      const c = free[0];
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
      const free = getFreeAdults(state);
      if (free.length === 0) return;
      const c = free[0];
      c.targetPileId = pile.id; c.state = 'gather';
      pile.workers++;
    } else if (delta < 0 && pile.workers > 0) {
      const assigned = state.citizens.find(c => c.targetPileId === pile.id);
      if (assigned) { assigned.targetPileId = null; assigned.state = 'idle'; }
      pile.workers--;
    }
  }

  function tryBuild(state, typeId, x, y) {
    if (state.gameOver || state.victory || state.atlasCutscene.active) return { ok: false, reason: 'Игра завершена' };
    const def = window.TWD_CONFIG.BUILDINGS[typeId];
    if (!def || !def.buildable) return { ok: false, reason: 'Недоступно' };

    if (def.isAtlas) {
      if (!canAfford(state, def.cost)) return { ok: false, reason: 'Не хватает ресурсов или Энергии!' };
      spendCost(state, def.cost);
      state.atlasCutscene.active = true; state.atlasCutscene.progress = 0;
      addLog(state, 'Пирамида вспыхнула! Бирюзовый луч бьёт в лаву за Вратами...', 'good');
      return { ok: true, isAtlas: true };
    }

    const check = M.canPlaceBuilding(typeId, x, y, state);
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

    if (def.isStream) {
      state.buildingSegs.set(check.seg.key, {
        key: check.seg.key, beltId: check.seg.b.id, rayIdx: check.seg.rayIdx, rowIdx: check.seg.rowIdx,
        x: check.seg.x, y: check.seg.y, p1: check.seg.p1, p2: check.seg.p2,
        progress: 0, buildTime: window.TWD_CONFIG.STREAM_BUILD_TIME, builderId: null
      });
      return { ok: true, streamChanged: true };
    }

    const g = check.geom;
    const bTime = 6 + (def.spanW || 1) * (def.spanH || 1) * 3;
    const b = {
      id: 'b-' + (++state._nextId), typeId,
      x: g.x, y: g.y, beltId: g.beltId, geom: g,
      workers: 0, onFire: false, fireProgress: 0, hp: 100,
      constructing: true, buildProgress: 0, buildTime: bTime,
      altarResource: typeId === 'altar' ? getCurrentEra(state).favored : null
    };
    state.buildings.push(b);
    addLog(state, `Заложена стройка: ${def.name} (до ${window.TWD_CONFIG.BUILDING_MAX_BUILDERS} строителей).`, 'info');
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

  function performHumanSacrifice(state) {
    if (state.gameOver || state.victory || state.atlasCutscene.active) return false;
    const C = window.TWD_CONFIG;
    const victim = state.citizens.find(c => !c.isChild);
    if (!victim) return false;
    removeCitizen(state, victim, 'sacrifice');
    state.favor = Math.min(100, state.favor + C.SACRIFICE_FAVOR_GAIN);
    state.morale = Math.max(0, state.morale - C.SACRIFICE_MORALE_DROP);
    state.stats.sacrificesMade++;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      state.particles.push({ x: M.CX, y: M.CY, vx: Math.cos(a) * (35 + Math.random() * 45), vy: Math.sin(a) * (35 + Math.random() * 45), life: 0.9, maxLife: 0.9, color: '#ef4444', size: 4 });
    }
    addLog(state, `Принесена человеческая жертва! Милость +${C.SACRIFICE_FAVOR_GAIN}, Довольство -${C.SACRIFICE_MORALE_DROP}.`, 'danger');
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
    const homes = state.buildings.filter(b => b.typeId !== 'warehouse');
    if (homes.length > 0 && Math.random() < 0.6) {
      const tb = homes[Math.floor(Math.random() * homes.length)];
      tx = tb.x + (Math.random() - 0.5) * 10; ty = tb.y + (Math.random() - 0.5) * 10;
    } else {
      const p = M.polar(60 + Math.random() * 140, Math.random() * 360);
      tx = p.x; ty = p.y;
    }
    state.rocks.push({ sx: start.x, sy: start.y, x: start.x, y: start.y, tx, ty, progress: 0, duration: 1.4 });
  }

  function moveCitizenToward(c, tx, ty, dt, state) {
    const dx = tx - c.x, dy = ty - c.y, dist = Math.hypot(dx, dy);
    if (dist < 2.5) return true;
    let spd = c.speed;
    const loc = M.getPointBeltAndRow(c.x, c.y);
    if (loc && !M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state)) spd *= 0.72;
    c.x += (dx / dist) * spd * dt;
    c.y += (dy / dist) * spd * dt;
    return false;
  }

  function step(state, realDt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i]; p.x += p.vx * realDt; p.y += p.vy * realDt; p.life -= realDt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    if (state.atlasCutscene.active) {
      state.atlasCutscene.progress += realDt / 5.2;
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
        state._lastEraId = era.id;
        addLog(state, `${era.name}! Боги требуют: ${era.favoredLabel}. Катаклизм: ${era.cataclysmLabel}.`, 'warn');
      }
    }

    const era = getCurrentEra(state), night = isNight(state);
    const wrathFactor = Math.max(0.15, 1.85 - (state.favor / 100) * 1.7);

    // 1. Расход Энергии на воду и термическая инерция земли (остывает быстро, нагревается медленнее)
    M.updateCellTemps(state, dt, era.cataclysm === 'heatwave' ? 1.8 : 1.0);
    state.res.energy -= (C.WATER_ENERGY_COST_PER_HOUR[state.waterLevel] || 0) * dtHours;
    if (state.res.energy <= 0) {
      state.res.energy = 0;
      if (state.waterLevel > 0) {
        setWaterLevel(state, 0);
        addLog(state, 'Энергия Пирамиды иссякла! Вода осталась только у подножия Пирамиды.', 'danger');
      }
    }

    // 2. Распад Милости и гнев богов на 0%
    state.favor = Math.max(0, state.favor - C.FAVOR_DECAY_PER_HOUR * dtHours);
    if (state.favor <= 0.01) {
      if (!state._favorZeroWarned) {
        state._favorZeroWarned = true;
        addLog(state, 'Боги в ярости (Милость 0%)! Принеси дары в Алтарь или соверши жертву!', 'danger');
      }
      if (C.ENABLE_ROCKS) {
        state._wrathRockTimer -= dt;
        if (state._wrathRockTimer <= 0) {
          state._wrathRockTimer = 11 + Math.random() * 5;
          spawnLavaRock(state);
        }
      }
    } else if (state.favor >= 10) {
      state._favorZeroWarned = false;
    }

    // 3. Производство в зданиях
    const heatPenalty = (era.cataclysm === 'heatwave') ? Math.max(0.35, 1 - 0.35 * wrathFactor) : 1.0;
    for (const b of state.buildings) {
      const def = C.BUILDINGS[b.typeId];
      if (b.onFire) {
        b.fireProgress += dt * 4.5;
        if (b.fireProgress >= 100) {
          addLog(state, `${def.name} сгорела дотла!`, 'danger');
          for (const c of state.citizens) { if (c.assignedBuildingId === b.id) { c.assignedBuildingId = null; c.state = 'idle'; } }
          b._destroyed = true;
        }
        continue;
      }
      if (b.constructing) continue;
      if (b.workers <= 0 || !isBuildingWatered(b, state)) continue;
      const activeWorkers = state.citizens.filter(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0).length;
      if (activeWorkers <= 0) continue;

      if (b.typeId === 'sawmill') state.res.wood += activeWorkers * def.prodPerWorkerHour * dtHours;
      else if (b.typeId === 'copal_mine') {
        state.res.copal += activeWorkers * def.prodPerWorkerHour * dtHours;
        if (Math.random() < activeWorkers * def.crystalChancePerHour * dtHours) {
          state.res.crystals += 1; addLog(state, 'В Копях копала найден древний Кристалл энергии!', 'good');
        }
      } else if (b.typeId === 'farm') state.res.foodRaw += activeWorkers * def.prodPerWorkerHour * heatPenalty * dtHours;
      else if (b.typeId === 'kitchen') {
        const used = Math.min(state.res.foodRaw, activeWorkers * def.rawInPerWorkerHour * dtHours);
        state.res.foodRaw -= used; state.res.rations += used * def.rationsOutMultiplier;
      }
    }
    if (state.buildings.some(b => b._destroyed)) { state.buildings = state.buildings.filter(b => !b._destroyed); recalcMaxEnergy(state); }

    // 4. Голод
    const totalFoodNeed = state.citizens.length * C.FOOD_PER_CITIZEN_PER_DAY * dtDays;
    let fedRatio = 1;
    if (state.res.rations >= totalFoodNeed) state.res.rations -= totalFoodNeed;
    else {
      let rem = totalFoodNeed - state.res.rations; state.res.rations = 0;
      if (state.res.foodRaw >= rem) state.res.foodRaw -= rem;
      else { const got = totalFoodNeed - (rem - state.res.foodRaw); state.res.foodRaw = 0; fedRatio = totalFoodNeed > 0 ? got / totalFoodNeed : 1; }
    }

    // 5. Довольство
    const housingCap = getHousingCapacity(state);
    const housingRatio = state.citizens.length > 0 ? Math.min(1, housingCap / state.citizens.length) : 1;
    const hasBath = state.buildings.some(b => b.typeId === 'bathhouse' && !b.onFire && b.workers > 0 && isBuildingWatered(b, state));
    let targetMorale = 30 + fedRatio * 35 + housingRatio * 25 + (hasBath ? C.BUILDINGS.bathhouse.moraleBonus : 0);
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
        state.citizens.push({ id: 'c-' + (++state._nextId), x: p.x, y: p.y, tx: p.x, ty: p.y, isChild: true, growTimer: 0, hungerDays: 0, sickTimer: 0, rioting: false, assignedBuildingId: null, targetPileId: null, state: 'idle', carryType: null, workTimer: 0, speed: 24 });
        state.stats.births++; addLog(state, 'В поселении родился ребёнок!', 'good');
      }
    }

    // 7. Камни и Змеи
    if (C.ENABLE_ROCKS && (night || era.cataclysm === 'rockfall')) {
      const dayEsc = 1 + (state.day - 1) * 0.12;
      const catMult = era.cataclysm === 'rockfall' ? (1.8 * wrathFactor) : (0.7 + 0.5 * wrathFactor);
      state._rockTimer -= dt;
      if (state._rockTimer <= 0) { state._rockTimer = Math.max(1.8, C.BASE_ROCK_INTERVAL_SEC / (dayEsc * catMult)) * (0.7 + Math.random() * 0.6); spawnLavaRock(state); }
    }
    if (C.ENABLE_SNAKES && !state.activeEvent && (night || era.cataclysm === 'snakes')) {
      state._snakeTimerHours += dtHours;
      if (state._snakeTimerHours >= C.SNAKE_CHECK_INTERVAL_HOURS) {
        state._snakeTimerHours = 0;
        const homeless = Math.max(0, state.citizens.length - housingCap);
        const snakeMult = era.cataclysm === 'snakes' ? (2.2 * wrathFactor) : 1.0;
        const targets = era.cataclysm === 'snakes' ? state.citizens : state.citizens.slice(0, homeless);
        for (const c of targets) {
          if (c.sickTimer > 0) continue;
          if (Math.random() < C.BASE_SNAKE_BITE_CHANCE * snakeMult) {
            c.sickTimer = 14;
            state.activeEvent = {
              id: 'snake-' + (++state._nextId),
              citizenId: c.id,
              title: '🐍 Змея укусила жителя!',
              text: era.cataclysm === 'snakes'
                ? 'В разгар нашествия змей гадюка пробралась в лагерь и ужалила одного из паломников. Он выбыл из строя, пока не спадёт жар.'
                : 'Ночью в папоротнике бездомного паломника укусила змея. Без крыши над головой люди беззащитны — он не сможет работать, пока яд не отпустит.'
            };
            addLog(state, '❗ Событие: змея укусила жителя (кликни по «!»).', 'warn');
            break;
          }
        }
      }
    }

    // 8. Полёт камней
    for (let i = state.rocks.length - 1; i >= 0; i--) {
      const r = state.rocks[i]; r.progress += dt / r.duration;
      r.x = r.sx + (r.tx - r.sx) * r.progress; r.y = r.sy + (r.ty - r.sy) * r.progress;
      if (r.progress >= 1) {
        for (let k = 0; k < 10; k++) { const a = Math.random() * Math.PI * 2; state.particles.push({ x: r.tx, y: r.ty, vx: Math.cos(a) * (25 + Math.random() * 35), vy: Math.sin(a) * (25 + Math.random() * 35), life: 0.6, maxLife: 0.6, color: '#f97316', size: 3 }); }
        const hitB = state.buildings.find(b => Math.hypot(b.x - r.tx, b.y - r.ty) < 22);
        if (hitB) {
          if (!hitB.onFire) { hitB.onFire = true; hitB.fireProgress = 15; addLog(state, `Лавовый камень поджёг ${C.BUILDINGS[hitB.typeId].name}!`, 'danger'); }
        } else {
          const victim = state.citizens.find(c => Math.hypot(c.x - r.tx, c.y - r.ty) < 22);
          if (victim && state.citizens.length > housingCap) { removeCitizen(state, victim, 'rock'); addLog(state, 'Лавовый камень убил жителя под открытым небом!', 'danger'); }
        }
        state.rocks.splice(i, 1);
      }
    }

    // 9. Авто-назначение свободных строителей на ручьи (1 чел) и дома (до 5 чел)
    for (const seg of state.buildingSegs.values()) {
      if (seg.builderId) {
        const bc = state.citizens.find(c => c.id === seg.builderId && !c.rioting && c.sickTimer <= 0 && c.buildSegKey === seg.key);
        if (!bc) seg.builderId = null;
      }
      if (!seg.builderId) {
        const free = getFreeAdults(state);
        if (free.length > 0) {
          const c = free[0];
          c.buildSegKey = seg.key; c.state = 'build';
          seg.builderId = c.id;
        }
      }
    }
    for (const b of state.buildings) {
      if (!b.constructing) continue;
      let cur = state.citizens.filter(c => c.buildTargetId === b.id && !c.rioting && c.sickTimer <= 0).length;
      while (cur < C.BUILDING_MAX_BUILDERS) {
        const free = getFreeAdults(state);
        if (free.length === 0) break;
        const c = free[0];
        c.buildTargetId = b.id; c.state = 'build';
        cur++;
      }
    }

    // 10. Агенты-паломники
    const burning = state.buildings.filter(b => b.onFire && !b.constructing);
    state._trampleAccum += dt; const doTrample = state._trampleAccum >= 0.18; if (doTrample) state._trampleAccum = 0;

    for (let i = state.citizens.length - 1; i >= 0; i--) {
      const c = state.citizens[i];
      if (c.isChild) { c.growTimer += dtDays; if (c.growTimer >= C.CHILD_GROW_DAYS) { c.isChild = false; c.speed = 36; addLog(state, 'Ребёнок вырос и готов к работе!', 'good'); } }
      if (fedRatio < 0.85) {
        c.hungerDays += dtDays * (1 - fedRatio);
        if (c.hungerDays >= C.STARVATION_DAYS_TO_DIE) { removeCitizen(state, c, 'hunger'); addLog(state, 'Житель умер от голода!', 'danger'); continue; }
      } else c.hungerDays = Math.max(0, c.hungerDays - dtDays * 2);

      if (c.sickTimer > 0) {
        c.sickTimer -= dtHours;
        if (c.hungerDays > 0.7 && Math.random() < 0.03 * dtHours) { removeCitizen(state, c, 'snake'); addLog(state, 'Житель умер от укуса змеи.', 'danger'); continue; }
      }
      if (!c.isChild && state.morale < C.RIOT_MORALE_THRESHOLD) {
        if (!c.rioting && Math.random() < 0.06 * dtHours) { c.rioting = true; addLog(state, 'Житель взбунтовался против богов!', 'danger'); }
        if (c.rioting && state.morale < 12 && Math.random() < 0.04 * dtHours) { removeCitizen(state, c, 'riot'); addLog(state, 'Бунтующий житель сбежал с плато!', 'danger'); continue; }
      } else if (c.rioting && state.morale >= C.RIOT_MORALE_THRESHOLD + 8) c.rioting = false;

      // (приминание папоротника отключено в лайт-тестах)

      if (c.isChild || c.sickTimer > 0 || c.rioting) {
        c.workTimer -= dt;
        if (c.workTimer <= 0) { c.workTimer = 2 + Math.random() * 3; const p = M.polar(58 + Math.random() * 30, Math.random() * 360); c.tx = p.x; c.ty = p.y; }
        moveCitizenToward(c, c.tx, c.ty, dt, state); continue;
      }

      if (burning.length > 0 && (!c.assignedBuildingId || Math.random() < 0.02)) {
        const fb = burning.find(b => b.onFire);
        if (fb) {
          if (moveCitizenToward(c, fb.x, fb.y, dt, state)) {
            fb.fireProgress -= dt * 16;
            if (fb.fireProgress <= 0 && fb.onFire) { fb.onFire = false; fb.fireProgress = 0; state.stats.firesPutOut++; addLog(state, `Пожар потушен (${C.BUILDINGS[fb.typeId].name})!`, 'good'); }
          }
          continue;
        }
      }

      if (c.buildSegKey) {
        const seg = state.buildingSegs.get(c.buildSegKey);
        if (!seg) { c.buildSegKey = null; c.state = 'idle'; continue; }
        if (moveCitizenToward(c, seg.x, seg.y, dt, state)) {
          seg.progress += dt;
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
        if (moveCitizenToward(c, b.x + Math.sin(i * 1.3) * 6, b.y + Math.cos(i * 1.3) * 6, dt, state)) {
          b.buildProgress += dt;
          if (b.buildProgress >= b.buildTime) {
            b.constructing = false;
            b.buildProgress = b.buildTime;
            for (const x of state.citizens) { if (x.buildTargetId === b.id) { x.buildTargetId = null; x.state = 'idle'; } }
            recalcMaxEnergy(state);
            const bDef = C.BUILDINGS[b.typeId];
            addLog(state, `Построено: ${bDef.name}!${bDef.maxWorkers > 0 ? ' Кликни, чтобы назначить рабочих.' : ''}`, 'good');
          }
        }
        continue;
      }

      if (c.assignedBuildingId) {
        const b = state.buildings.find(x => x.id === c.assignedBuildingId);
        if (!b) { c.assignedBuildingId = null; continue; }
        if (b.typeId === 'altar') {
          const rType = b.altarResource || 'wood', offer = C.ALTAR_OFFERINGS[rType];
          if (c.state === 'haul_to_pyramid') {
            const pTarget = M.polar(M.PYRAMID_RADIUS + 4, M.toPolar(c.x, c.y).deg);
            if (moveCitizenToward(c, pTarget.x, pTarget.y, dt, state)) {
              state.res.energy = Math.min(state.res.maxEnergy, state.res.energy + offer.energy);
              if (rType === era.favored) state.favor = Math.min(100, state.favor + offer.favorIfFavored);
              c.carryType = null; c.state = 'work';
            }
          } else if (moveCitizenToward(c, b.x, b.y, dt, state) && state.res[rType] >= offer.amountPerTrip) {
            state.res[rType] -= offer.amountPerTrip; c.carryType = rType; c.state = 'haul_to_pyramid';
          }
        } else {
          if (moveCitizenToward(c, b.x + Math.sin(state.timeSec + i) * 7, b.y + Math.cos(state.timeSec + i) * 7, dt, state)) c.state = 'work';
        }
        continue;
      }

      if (c.targetPileId) {
        const pile = state.piles.find(p => p.id === c.targetPileId);
        if (!pile) { c.targetPileId = null; c.state = 'idle'; continue; }
        if (moveCitizenToward(c, pile.x, pile.y, dt, state)) {
          const loc = M.getPointBeltAndRow(pile.x, pile.y);
          const cool = !loc || M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state);
          const rate = (cool ? 1.0 : 0.55) * 1.9 * dtHours;
          if (pile.type === 'crystal') {
            pile.amount -= dtHours * 0.45;
            if (pile.amount <= 0) {
              state.res.crystals += 1; addLog(state, 'Собран древний Кристалл энергии! Рабочие свободны.', 'good');
              for (const x of state.citizens) { if (x.targetPileId === pile.id) { x.targetPileId = null; x.state = 'idle'; } }
              state.piles = state.piles.filter(x => x.id !== pile.id);
            }
          } else {
            const take = Math.min(pile.amount, rate); pile.amount -= take; state.res[pile.type] += take;
            if (pile.amount <= 0.1) {
              addLog(state, 'Куча ресурсов исчерпана. Рабочие свободны.', 'info');
              for (const x of state.citizens) { if (x.targetPileId === pile.id) { x.targetPileId = null; x.state = 'idle'; } }
              state.piles = state.piles.filter(x => x.id !== pile.id);
            }
          }
        }
      } else {
        c.workTimer -= dt;
        if (c.workTimer <= 0) { c.workTimer = 3 + Math.random() * 4; const p = M.polar(58 + Math.random() * 30, Math.random() * 360); c.tx = p.x; c.ty = p.y; }
        moveCitizenToward(c, c.tx, c.ty, dt, state);
      }
    }

    if (state.citizens.length <= 3) { state.gameOver = true; state.endReason = 'Племя вымерло на раскалённом плато под гневом богов.'; }
  }

  return {
    createInitialState, refreshWater, setMapLayout, setWaterLevel, step,
    getCurrentEra, isNight, getHousingCapacity, getAdults, getFreeAdults,
    isBuildingWatered, canAfford, tryBuild, changeWorkers, changePileWorkers,
    performHumanSacrifice, useCrystalInPyramid, addLog
  };
})();
