// TWD Light v0.4 — Интерфейс, переключатель Глиф/Ровные, drag-рисование ручьёв, ручное назначение и баланс-дебаг
(function () {
  const M = window.TWDMap;
  const S = window.TWDSim;
  const R = window.TWDRenderer;

  function loadMapConfig() {
    let layout = 'even', counts = [36, 60, 84, 108], rows = [6, 6, 8, 8], savedObj = {};
    try {
      const saved = JSON.parse(localStorage.getItem('twd_map_cfg') || 'null');
      if (saved && saved.schemaVer === 6 && typeof saved === 'object' && Array.isArray(saved.editorCounts)) {
        savedObj = saved;
        if (saved.layout === 'glyph' || saved.layout === 'even') layout = saved.layout;
        if (Array.isArray(saved.counts) && saved.counts.length === 4) counts = saved.counts.map(Number);
        if (Array.isArray(saved.rows) && saved.rows.length === 4) rows = saved.rows.map(Number);
      }
    } catch (_) {}
    const params = new URLSearchParams(window.location.search);
    const pLay = params.get('layout');
    if (pLay === 'glyph' || pLay === 'even') layout = pLay;
    const pCnt = params.get('counts');
    if (pCnt) {
      const arr = pCnt.split(',').map(Number).filter(n => Number.isFinite(n) && n >= 6);
      if (arr.length === 4) counts = arr;
    }
    const pRows = params.get('rows');
    if (pRows) {
      const arr = pRows.split(',').map(Number).filter(n => Number.isFinite(n) && n >= 2);
      if (arr.length === 4) rows = arr;
    }
    // НЕ стираем editor и buildingSizes при заходе в игру!
    try { localStorage.setItem('twd_map_cfg', JSON.stringify({ ...savedObj, layout, counts, rows })); } catch (_) {}
    return { layout, counts, rows };
  }

  const initialMapCfg = loadMapConfig();
  M.applyBeltCounts(initialMapCfg.counts, initialMapCfg.rows);
  let state = S.createInitialState(initialMapCfg.layout);

  const labLink = document.getElementById('link-grid-lab');
  if (labLink) {
    const baseHref = labLink.getAttribute('href').split('?')[0];
    labLink.setAttribute('href', `${baseHref}?layout=${initialMapCfg.layout}&counts=${M.BELTS.map(b => b.count).join(',')}&rows=${M.BELTS.map(b => b.rows).join(',')}`);
  }
  const uiState = {
    buildTool: null,
    buildRotated: false,
    pausedBeforeBuild: false,
    selectedPyramid: true,
    selectedBuildingId: null,
    selectedPileId: null,
    selectedFeatureId: null,
    activeTechTab: 'pyramid',
    selectedTechId: null,
    buildMenuOpen: false,
    buildCategory: 'all',
    hoverPos: null,
    draggingStream: false,
    cam: { zoom: 1, x: 0, y: 0 },
    view: { w: 720, h: 720, dpr: 1, baseScale: 1 },
    panning: false,
    panDidMove: false,
    panStart: { sx: 0, sy: 0, cx: 0, cy: 0 }
  };

  function syncSpeedButtons() {
    document.querySelectorAll('[data-speed]').forEach(b => {
      const sp = Number(b.dataset.speed);
      b.classList.toggle('active', state.paused ? sp === 0 : sp === state.speed);
    });
  }

  function setBuildMenuOpen(open) {
    const want = Boolean(open);
    if (want === uiState.buildMenuOpen) return;
    uiState.buildMenuOpen = want;
    const drawer = document.getElementById('build-drawer');
    if (drawer) drawer.classList.toggle('hidden', !want);

    if (want) {
      uiState.pausedBeforeBuild = state.paused;
      state.paused = true;
      syncSpeedButtons();
    } else {
      uiState.buildTool = null;
      state.paused = uiState.pausedBeforeBuild;
      if (!state.paused && state.speed === 0) state.speed = 1;
      syncSpeedButtons();
    }
    updateBuildBarHighlights();
  }

  function setBuildTool(id) {
    const nextTool = id || null;
    if (nextTool && !uiState.buildMenuOpen) {
      setBuildMenuOpen(true);
    }
    uiState.buildTool = nextTool;

    if (nextTool) {
      uiState.selectedBuildingId = null;
      uiState.selectedPileId = null;
      uiState.selectedFeatureId = null;
      uiState.selectedPyramid = false;
    }
    updateBuildBarHighlights();
  }

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  let _toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('canvas-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.remove('visible'), 2000);
  }

  const BUILD_CATS = {
    stream: 'water', delete_stream: 'water', bridge: 'water',
    hut: 'living', healer_hut: 'living', bathhouse: 'living', depot: 'living',
    sawmill: 'res', farm: 'res', field: 'res', kitchen: 'res', copal_collector: 'res', copal_mine: 'res',
    shaman_hut: 'pyramid', altar: 'pyramid', crystal_bank: 'pyramid', shield_crystal: 'pyramid'
  };

  function buildConstructionBar() {
    const bar = document.getElementById('build-bar');
    const grid = document.getElementById('build-drawer-grid');
    bar.innerHTML = '';
    if (grid) grid.innerHTML = '';

    // 1. Главная кнопка «🔨 Строительство» (открывает панель строительства и ставит игру на паузу)
    const buildToggleBtn = document.createElement('button');
    buildToggleBtn.id = 'btn-build-toggle';
    buildToggleBtn.className = 'dock-btn';
    buildToggleBtn.title = 'Открыть панель строительства (клавиша B · ставит игру на паузу)';
    buildToggleBtn.innerHTML = `
      <div class="dock-title">🔨 Строительство</div>
      <div class="dock-sub" id="btn-build-sub">Клавиша B · Пауза</div>
    `;
    buildToggleBtn.addEventListener('click', () => setBuildMenuOpen(!uiState.buildMenuOpen));
    bar.appendChild(buildToggleBtn);

    // 2. Кнопка «🔮 Технологии» (Древо знаний Шамана)
    const techBtn = document.createElement('button');
    techBtn.id = 'btn-tech';
    techBtn.className = 'tech-bar-btn';
    techBtn.title = 'Древо знаний Шамана (клавиша T)';
    techBtn.innerHTML = `
      <div class="tech-bar-title">🔮 Технологии</div>
      <div class="tech-bar-sub" id="btn-tech-sub">0 / ${(window.TWD_CONFIG.TECHS || []).length}</div>
    `;
    techBtn.addEventListener('click', () => openTechModal());
    bar.appendChild(techBtn);

    // 3. Кнопка «📜 Скрижаль» (принятые решения и активные законы текущей партии)
    const chrBtn = document.createElement('button');
    chrBtn.id = 'btn-chronicle-modal';
    chrBtn.className = 'dock-btn dock-chronicle';
    chrBtn.title = 'Открыть Скрижаль Истории текущей партии (клавиша L)';
    chrBtn.innerHTML = `
      <div class="dock-title">📜 Скрижаль</div>
      <div class="dock-sub" id="btn-chronicle-sub">Решений: 0</div>
    `;
    chrBtn.addEventListener('click', () => openChronicleModal());
    bar.appendChild(chrBtn);

    // Наполняем всплывающую панель строительства (#build-drawer-grid)
    const order = ['stream', 'delete_stream', 'bridge', 'hut', 'healer_hut', 'depot', 'shaman_hut', 'idol', 'altar', 'sawmill', 'farm', 'field', 'kitchen', 'copal_collector', 'copal_mine', 'bathhouse', 'crystal_bank', 'shield_crystal'];
    for (const id of order) {
      const def = window.TWD_CONFIG.BUILDINGS[id];
      const btn = document.createElement('button');
      btn.className = 'build-btn';
      btn.dataset.id = id;
      btn.dataset.cat = BUILD_CATS[id] || 'all';
      const costParts = [];
      if (def.cost.wood) costParts.push(`🪵${def.cost.wood}`);
      if (def.cost.copal) costParts.push(`🟡${def.cost.copal}`);
      if (def.cost.energy) costParts.push(`⚡${def.cost.energy}`);
      const sizeTxt = (def.isStream || def.isDeleteStream || def.isBridge) ? '' : ` ${def.spanW}×${def.spanH}`;

      btn.innerHTML = `
        <div class="b-name">${def.isStream ? '💧 ' : def.isDeleteStream ? '🧹 ' : def.isBridge ? '🌉 ' : ''}${def.short}${def.needsWater ? ' 💧' : ''}</div>
        <div class="b-cost">${costParts.length ? costParts.join(' ') : '+1🪵'}${sizeTxt}</div>
      `;
      btn.title = def.desc;
      btn.addEventListener('click', () => {
        if (!S.isBuildingUnlocked(state, id)) {
          const req = S.getTech(def.requiredTech);
          showToast(`🔒 Нужна технология: «${req ? req.name : def.requiredTech}» (🔮 Наука)`);
          return;
        }
        setBuildTool(uiState.buildTool === id ? null : id);
      });
      if (grid) grid.appendChild(btn);
    }

    // Загадочный кружочек «🔒???» (активация Атланта) — внутри панели строительства (категория «Пирамида и наука»)
    const atlasDef = window.TWD_CONFIG.BUILDINGS.atlas;
    const atlasBtn = document.createElement('button');
    atlasBtn.id = 'atlas-btn';
    atlasBtn.className = 'atlas-circle-btn';
    atlasBtn.dataset.cat = 'pyramid';
    atlasBtn.title = `${atlasDef.desc} (Нужно: 🪵${atlasDef.cost.wood}, 🟡${atlasDef.cost.copal}, ⚡${atlasDef.cost.energy})`;
    atlasBtn.innerHTML = `<span class="atlas-q">???</span><span class="atlas-cost">🪵${atlasDef.cost.wood} 🟡${atlasDef.cost.copal} ⚡${atlasDef.cost.energy}</span>`;
    atlasBtn.addEventListener('click', () => {
      const res = S.tryBuild(state, 'atlas', M.CX, M.CY);
      if (!res.ok) showToast(res.reason);
      else setBuildMenuOpen(false);
      updateUI();
    });
    if (grid) grid.appendChild(atlasBtn);

    // Вкладки категорий и кнопка закрытия панели строительства
    document.querySelectorAll('.drawer-cat-btn').forEach(cBtn => {
      cBtn.onclick = () => {
        uiState.buildCategory = cBtn.dataset.cat || 'all';
        document.querySelectorAll('.drawer-cat-btn').forEach(x => x.classList.toggle('active', x === cBtn));
        updateBuildBarHighlights();
      };
    });
    const closeDrawerBtn = document.getElementById('btn-drawer-close');
    if (closeDrawerBtn) closeDrawerBtn.onclick = () => setBuildMenuOpen(false);
  }

  function updateBuildBarHighlights() {
    const toggleBtn = document.getElementById('btn-build-toggle');
    const toggleSub = document.getElementById('btn-build-sub');
    if (toggleBtn) toggleBtn.classList.toggle('active', uiState.buildMenuOpen);
    if (toggleSub) {
      toggleSub.textContent = uiState.buildMenuOpen
        ? (uiState.buildTool ? `Выбрано: ${window.TWD_CONFIG.BUILDINGS[uiState.buildTool]?.short || ''}` : 'Панель открыта · ⏸')
        : 'Клавиша B · Пауза';
    }
    const chrSub = document.getElementById('btn-chronicle-sub');
    if (chrSub) {
      const lawsN = (state.chronicleLaws || []).length;
      const questsN = (state.activeQuests || []).length;
      chrSub.textContent = questsN > 0 ? `Решений: ${lawsN} · Квестов: ${questsN}` : `Решений: ${lawsN}`;
    }

    document.querySelectorAll('.build-btn').forEach(btn => {
      const id = btn.dataset.id;
      const def = window.TWD_CONFIG.BUILDINGS[id];
      const unlocked = S.isBuildingUnlocked(state, id);
      const catMatch = uiState.buildCategory === 'all' || btn.dataset.cat === uiState.buildCategory;
      btn.style.display = catMatch ? '' : 'none';
      const nameEl = btn.querySelector('.b-name');
      if (nameEl) {
        const prefix = !unlocked ? '🔒 ' : (def.isStream ? '💧 ' : def.isDeleteStream ? '🧹 ' : def.isBridge ? '🌉 ' : '');
        nameEl.textContent = `${prefix}${def.short}${def.needsWater ? ' 💧' : ''}`;
      }
      if (!unlocked) {
        const req = S.getTech(def.requiredTech);
        btn.title = `🔒 Требуется технология: «${req ? req.name : def.requiredTech}». ${def.desc}`;
      } else {
        btn.title = def.desc;
      }
      btn.classList.toggle('locked', !unlocked);
      btn.classList.toggle('active', unlocked && uiState.buildTool === id);
      btn.classList.toggle('cant-afford', unlocked && !def.isDeleteStream && !S.canAfford(state, def.cost));
    });
    const atlasDef = window.TWD_CONFIG.BUILDINGS.atlas;
    const atlasBtn = document.getElementById('atlas-btn');
    if (atlasBtn) {
      const atlasCatMatch = uiState.buildCategory === 'all' || uiState.buildCategory === 'pyramid';
      atlasBtn.style.display = atlasCatMatch ? '' : 'none';
      const atlasUnlocked = S.isBuildingUnlocked(state, 'atlas');
      atlasBtn.classList.toggle('locked', !atlasUnlocked);
      atlasBtn.classList.toggle('ready', atlasUnlocked && S.canAfford(state, atlasDef.cost));
      const qEl = atlasBtn.querySelector('.atlas-q');
      if (qEl) qEl.textContent = atlasUnlocked ? '???' : '🔒???';
      const req = S.getTech(atlasDef.requiredTech);
      atlasBtn.title = atlasUnlocked
        ? `${atlasDef.desc} (Нужно: 🪵${atlasDef.cost.wood}, 🟡${atlasDef.cost.copal}, ⚡${atlasDef.cost.energy})`
        : `🔒 Требуется технология: «${req ? req.name : atlasDef.requiredTech}»`;
    }
  }

  function renderInspector() {
    const box = document.getElementById('inspector-body');
    const C = window.TWD_CONFIG;

    if (uiState.selectedPyramid) {
      const wCost = S.getWaterEnergyCost(state, state.waterLevel);
      const maxWL = S.getMaxWaterLevel(state);
      const sNet = S.getShieldNetworkStatus(state);
      const shieldUnlocked = sNet.unlocked;
      const shieldOn = sNet.active;
      const sacModes = C.SACRIFICE_MODES || {
        volunteer: { favorGain: 26, moraleDrop: 10 },
        forced: { favorGain: 42, moraleDrop: 24 }
      };
      const wInfo = S.getWheelInfo(state);
      const wheelBtns = [
        { v: 0,    lbl: '100🙏', title: '100% Богам · 0% Энергии (Золото-алый кристалл)' },
        { v: 0.25, lbl: '75/25', title: '75% Богам · 25% Энергии (Янтарный кристалл)' },
        { v: 0.5,  lbl: '50/50', title: '50% Богам · 50% Энергии (Равновесие)' },
        { v: 0.75, lbl: '25/75', title: '25% Богам · 75% Энергии (Небесный кристалл)' },
        { v: 1,    lbl: '100⚡', title: '0% Богам · 100% Энергии (Бирюзовый кристалл Атлантиды)' }
      ];
      const cryCostSum = (sNet.activeCrystalsCount * sNet.perCrystalCost).toFixed(1);
      box.innerHTML = `
        <div class="insp-title">🔺 Великая Пирамида</div>
        <div class="insp-desc">Каменное Колесо меняет цвет Кристалла (Богам ↔ В Ядро), напор воды, поддержку Щита и ритуалы.</div>
        <div class="insp-section">
          <div class="insp-label" style="display:flex; justify-content:space-between; align-items:center;">
            <span>⚙️ Колесо Кристалла</span>
            <b id="insp-wheel-readout" style="color:${wInfo.color};">${wInfo.favorPct}%🙏 / ${wInfo.energyPct}%⚡${wInfo.turning ? ` · ⚙️~${wInfo.etaHours.toFixed(1)}ч` : ''}</b>
          </div>
          <div class="wheel-track" title="Цвет и распределение даров: слева — Богам (🙏), справа — В Ядро (⚡)">
            <div id="insp-wheel-target" class="wheel-target-mark" style="left:${Math.round(wInfo.target * 100)}%"></div>
            <div id="insp-wheel-needle" class="wheel-needle" style="left:${(wInfo.current * 100).toFixed(1)}%; background:${wInfo.color};"></div>
          </div>
          <div class="wheel-btn-row">
            ${wheelBtns.map(wb => `<button class="wheel-btn ${Math.abs(wInfo.target - wb.v) < 0.01 ? 'active' : ''}" data-wheel="${wb.v}" title="${wb.title}">${wb.lbl}</button>`).join('')}
          </div>
          <div class="insp-desc" style="margin-top:4px; margin-bottom:0; font-size:10.5px;">Колесо крутится медленно (~${(C.WHEEL_FULL_TURN_HOURS || 6).toFixed(0)}ч на полный оборот). Излишки сверх лимита сгорают впустую!</div>
        </div>
        <div class="insp-section">
          <div class="insp-label">Мощность воды: <b id="insp-pyr-wl">${state.waterLevel}</b> · расход ⚡<span id="insp-pyr-cost">${wCost.toFixed(1)}</span>/ч</div>
          <div class="btn-row">
            ${[0, 1, 2, 3, 4].map(lvl => {
              const locked = lvl > maxWL;
              return `<button class="mini-btn ${state.waterLevel === lvl ? 'primary' : ''}" data-water="${lvl}" style="${locked ? 'opacity:0.45; border-style:dashed;' : ''}" title="${locked ? (lvl <= 3 ? 'Требуется: Шлюзы напора I (Уровень 0)' : 'Требуется: Шлюзы напора II (Тир I)') : `Уровень воды ${lvl}`}">${locked ? '🔒' : ''}${lvl}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="insp-section">
          <div class="insp-label">Поддержка Щита (Пояс 1 + Защ. кристаллы)</div>
          <button id="btn-shield-toggle" class="action-btn cyan-btn ${shieldOn ? 'shield-btn-on' : ''}" data-shield-on="${shieldOn ? '1' : '0'}" data-shield-sig="${sNet.activeCrystalsCount}:${sNet.totalCost.toFixed(1)}" style="${!shieldUnlocked ? 'opacity:0.55; border-style:dashed;' : ''}">
            ${!shieldUnlocked
              ? `🔒 Поддержка Щита (Тир I)<br/><small>Изучи «Щит Пирамиды I» в ветке Пирамиды</small>`
              : shieldOn
                ? `🛡️ Поддержка Щита: ВКЛЮЧЕНА (выкл.)<br/><small>Расход ⚡${sNet.totalCost.toFixed(1)}/ч (Пояс 1: ⚡${sNet.baseCost.toFixed(1)} + ${sNet.activeCrystalsCount} крист.: ⚡${cryCostSum})</small>`
                : `🛡️ Включить поддержку Щита<br/><small>Расход ⚡${sNet.totalCost.toFixed(1)}/ч (Пояс 1: ⚡${sNet.baseCost.toFixed(1)} + ${sNet.activeCrystalsCount}/${sNet.totalCrystals} крист.)</small>`}
          </button>
          ${shieldUnlocked ? `<div class="insp-desc" style="margin-top:4px; margin-bottom:0; font-size:10.5px;">Прикрывает Пояс 1 и мини-купола Защитных кристаллов у воды. Плато не остужает.</div>` : ''}
        </div>
        <div class="insp-section">
          <div class="insp-label">Экстренные ритуалы</div>
          <button id="btn-sacrifice" class="action-btn danger-btn">
            🩸 Принести в жертву жителя…<br/>
            <small>Выбор: Доброволец (+${sacModes.volunteer.favorGain}🙏/-${sacModes.volunteer.moraleDrop}😊) или Силой (+${sacModes.forced.favorGain}🙏/-${sacModes.forced.moraleDrop}😊)</small>
          </button>
          <button id="btn-crystal" class="action-btn cyan-btn" ${state.res.crystals < 1 ? 'disabled' : ''}>
            💎 Вложить Кристалл (есть: <span id="insp-pyr-cry">${state.res.crystals}</span>)<br/>
            <small>Мгновенно +${C.CRYSTAL_ENERGY_BURST} Энергии</small>
          </button>
        </div>
      `;
      box.querySelectorAll('[data-wheel]').forEach(btn => {
        btn.addEventListener('click', () => {
          S.setWheelTarget(state, Number(btn.dataset.wheel));
          renderInspector();
          updateUI();
        });
      });
      box.querySelectorAll('[data-water]').forEach(btn => {
        btn.addEventListener('click', () => {
          const lvl = Number(btn.dataset.water);
          if (lvl > S.getMaxWaterLevel(state)) {
            showToast(lvl <= 3 ? '🔒 Изучи «Шлюзы напора I» (Пирамида · Ур. 0)' : '🔒 Изучи «Шлюзы напора II» (Пирамида · Тир I)');
            return;
          }
          if (lvl > 0 && state.res.energy <= 1) { S.addLog(state, 'Нет Энергии для запуска воды!', 'warn'); return; }
          S.setWaterLevel(state, lvl);
          S.addLog(state, lvl === 0 ? 'Мощность воды: 0 (вода только у Пирамиды, ручьи до 1 секции).' : `Мощность воды: Уровень ${lvl}.`, 'info');
          renderInspector();
        });
      });
      document.getElementById('btn-shield-toggle').addEventListener('click', () => {
        const res = S.setShieldActive(state, !state.shieldActive);
        if (!res.ok) showToast(res.reason);
        renderInspector();
        updateUI();
      });
      document.getElementById('btn-sacrifice').addEventListener('click', () => { openSacrificeModal(); });
      document.getElementById('btn-crystal').addEventListener('click', () => { S.useCrystalInPyramid(state); renderInspector(); updateUI(); });
      return;
    }

    if (uiState.selectedBuildingId) {
      const b = state.buildings.find(x => x.id === uiState.selectedBuildingId);
      if (!b) { uiState.selectedBuildingId = null; uiState.selectedPyramid = true; renderInspector(); return; }
      const def = C.BUILDINGS[b.typeId];
      const freeCount = S.getFreeAdults(state).length;
      const lacksWater = !S.isBuildingWatered(b, state);

      let altarHtml = '';
      if (b.typeId === 'altar') {
        const curEra = S.getCurrentEra(state);
        const ao = C.ALTAR_OFFERINGS;
        const opts = [
          { id: 'wood',    lbl: `🪵 Дерево (⚡${ao.wood.energy} / 🙏${ao.wood.favorBase}${curEra.favored === 'wood' ? ' ⭐×2' : ''})` },
          { id: 'foodRaw', lbl: `🌽 Маис (⚡${ao.foodRaw.energy} / 🙏${ao.foodRaw.favorBase}${curEra.favored === 'foodRaw' ? ' ⭐×2' : ''})` },
          { id: 'copal',   lbl: `🟡 Копал (⚡${ao.copal.energy} / 🙏${ao.copal.favorBase}${curEra.favored === 'copal' ? ' ⭐×2' : ''})` }
        ];
        altarHtml = `<div class="insp-section"><div class="insp-label">Ресурс дара (Колесо Пирамиды делит 🙏 / ⚡):</div><div class="btn-col">${opts.map(o => `<button class="mini-btn ${b.altarResource === o.id ? 'primary' : ''}" data-altar-res="${o.id}">${o.lbl}</button>`).join('')}</div></div>`;
      }

      let depotHtml = '';
      if (b.typeId === 'depot') {
        const bon = C.DEPOT_CAPACITY_BONUS || { wood: 120, copal: 60, foodRaw: 80, rations: 100 };
        const opts = [
          { id: 'wood',    lbl: `🪵 Дерево (+${bon.wood})` },
          { id: 'copal',   lbl: `🟡 Копал (+${bon.copal})` },
          { id: 'foodRaw', lbl: `🌽 Кукуруза (+${bon.foodRaw})` },
          { id: 'rations', lbl: `🍞 Пайки (+${bon.rations})` }
        ];
        depotHtml = `<div class="insp-section"><div class="insp-label">Хранимый ресурс (1 склад = 1 ресурс):</div><div class="btn-col">${opts.map(o => `<button class="mini-btn ${(b.depotResource || 'wood') === o.id ? 'primary' : ''}" data-depot-res="${o.id}">${o.lbl}</button>`).join('')}</div></div>`;
      }

      let warehouseHtml = '';
      if (b.typeId === 'bathhouse' && !b.constructing && S.getBathhouseStatus) {
        const bs = S.getBathhouseStatus(b, state);
        const vEl = document.getElementById('insp-bh-vis'); if (vEl) vEl.textContent = `${bs.visitors} / ${bs.capacity}`;
        const covEl = document.getElementById('insp-bh-cov'); if (covEl) covEl.textContent = `${Math.min(state.citizens.length, bs.totalCapacity)} / ${state.citizens.length}`;
      }
      if (b.typeId === 'warehouse') {
        const caps = S.getStorageCaps(state);
        warehouseHtml = `
          <div class="insp-section">
            <div class="insp-label">🔒 Неразрушимый стартовый склад</div>
            <div class="insp-desc" id="insp-wh-caps" style="margin-bottom:0;">
              🪵 Дерево: <b>${Math.floor(state.res.wood)} / ${caps.wood}</b><br/>
              🟡 Копал: <b>${Math.floor(state.res.copal)} / ${caps.copal}</b><br/>
              🌽 Кукуруза: <b>${Math.floor(state.res.foodRaw)} / ${caps.foodRaw}</b><br/>
              🍞 Пайки: <b>${Math.floor(state.res.rations)} / ${caps.rations}</b>
            </div>
          </div>
        `;
      }

      let shieldCrystalHtml = '';
      if (b.typeId === 'shield_crystal') {
        const sNet = S.getShieldNetworkStatus(state);
        const enabled = b.shieldEnabled !== false;
        const powered = !lacksWater && enabled && sNet.active;
        const statusTxt = lacksWater
          ? '💧 Нет воды — ручей не проводит Энергию Пирамиды'
          : !enabled
            ? '⏸ Отключён вручную (не тратит Энергию)'
            : sNet.active
              ? `🛡️ Мини-купол активен (+⚡${sNet.perCrystalCost.toFixed(1)}/ч)`
              : `⚡ Готов (+⚡${sNet.perCrystalCost.toFixed(1)}/ч при включении Щита в Пирамиде)`;
        shieldCrystalHtml = `
          <div class="insp-section">
            <div class="insp-label">Статус мини-купола</div>
            <div id="insp-sc-status" class="insp-desc" style="margin-bottom:6px; color:${powered ? '#5eead4' : '#fde68a'};">${statusTxt}</div>
            <button id="btn-sc-toggle" class="action-btn cyan-btn ${enabled ? 'shield-btn-on' : ''}" style="text-align:center;">
              ${enabled ? '🛡️ Подключён к сети Щита (отключить)' : '⏸ Отключён от сети (подключить)'}
            </button>
          </div>
        `;
      }

      let shamanHtml = '';
      if (b.typeId === 'shaman_hut') {
        const rs = S.getShamanHutsStatus(state);
        const activeTech = state.research.activeId ? S.getTech(state.research.activeId) : null;
        const pct = activeTech ? Math.min(100, Math.round((state.research.progressHours / activeTech.durationHours) * 100)) : 0;
        const speedTxt = rs.isWorkTime
          ? `${Math.round(rs.speed * 100)}%`
          : `0% (днём ${Math.round(rs.rawSpeed * 100)}%)`;
        shamanHtml = `
          <div class="insp-section">
            <div class="insp-label">Скорость науки: <b id="insp-shaman-speed">${speedTxt}</b></div>
            <div id="insp-shaman-warn" class="badge-danger ${rs.rawSpeed <= 0 ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">⏸ Назначь рабочих, чтобы шли исследования</div>
            <div id="insp-shaman-prog" class="insp-desc" style="margin-bottom:6px;">${activeTech ? `Изучаем: <b>${activeTech.icon} ${activeTech.name}</b> (${pct}%)` : 'Сейчас ничего не изучается.'}</div>
            ${activeTech ? `<div class="tech-prog-track" style="margin-bottom:8px;"><div id="insp-shaman-fill" class="tech-prog-fill" style="width:${pct}%"></div></div>` : ''}
            <button id="btn-insp-open-tech" class="action-btn cyan-btn" style="text-align:center; font-weight:700;">🔮 Открыть древо знаний</button>
          </div>
        `;
      }

      const pct = b.constructing ? Math.min(99, Math.floor((b.buildProgress / Math.max(0.01, b.buildTime)) * 100)) : 100;
      const buildersCount = b.constructing ? state.citizens.filter(c => c.buildTargetId === b.id).length : 0;
      box.dataset.bConstructing = b.constructing ? '1' : '0';
      const phase = S.getDayPhase(state);
      const offHours = (!b.constructing && def.maxWorkers > 0 && phase !== 'work');
      const offHoursTxt = phase === 'rest'
        ? '🌆 Отдых (18:00–21:00) · смена с 06:00'
        : '🌙 Сон (21:00–06:00) · смена с 06:00';
      const residentsCount = def.housing > 0 ? state.citizens.filter(c => c.homeBuildingId === b.id).length : 0;
      const sleepersCount = def.housing > 0 ? state.citizens.filter(c => c.homeBuildingId === b.id && c.sleepingInside).length : 0;
      const tempInfo = S.getBuildingTempInfo ? S.getBuildingTempInfo(b, state) : { tempC: 26, refuseC: 55, tooHot: false };
      const tempColor = tempInfo.tempC >= tempInfo.refuseC ? '#fca5a5' : (tempInfo.tempC >= 42 ? '#fde68a' : '#6ee7b7');

      box.innerHTML = `
        <div class="insp-title">${def.name} <small>(Пояс ${b.beltId})</small></div>
        <div class="insp-desc">${def.desc}</div>
        <div class="insp-desc" style="margin-top:-2px;">🌡️ Температура: <b id="insp-b-temp" style="color:${tempColor}">${tempInfo.tempC}°C</b>${def.maxWorkers > 0 && b.typeId !== 'altar' ? ` <span style="opacity:.7">(отказ от работы ≥${tempInfo.refuseC}°C)</span>` : ''}</div>
        <div id="insp-b-build" class="badge-danger ${b.constructing ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">🔨 Строится: <b id="insp-b-pct">${pct}%</b> (строителей: <span id="insp-b-builders">${buildersCount}</span> / ${C.BUILDING_MAX_BUILDERS})</div>
        <div id="insp-b-fire" class="badge-danger ${b.onFire ? '' : 'hidden'}">🔥 ГОРИТ! Жители бегут тушить</div>
        <div id="insp-b-toohot" class="badge-danger ${(!b.constructing && tempInfo.tooHot) ? '' : 'hidden'}">🔥 Слишком жарко (${tempInfo.tempC}°C)! Рабочие отказываются работать — подведи воду</div>
        <div id="insp-b-water" class="badge-danger ${(!b.constructing && lacksWater) ? '' : 'hidden'}">💧 Нет воды! Протяни ручей или подними напор</div>
        <div id="insp-b-offhours" class="badge-danger ${offHours ? '' : 'hidden'}" style="background:rgba(30,58,138,0.28); border-color:#60a5fa; color:#bfdbfe;">${offHoursTxt}</div>
        ${(!b.constructing && def.housing > 0) ? `
          <div class="insp-section">
            <div class="insp-label">Жильцы: <b id="insp-b-residents">${residentsCount} / ${S.getBuildingHousing(b, state)}</b>${phase === 'sleep' ? ` · спят внутри: <b id="insp-b-sleepers">${sleepersCount}</b>` : ''}</div>
          </div>
        ` : ''}
        ${(!b.constructing && b.typeId === 'healer_hut') ? (() => {
          const hs = S.getHealerStatus ? S.getHealerStatus(b, state) : { patientsCount: 0, capacity: 0 };
          const hasCopal = state.res.copal >= 0.2;
          return `<div class="insp-section">
            <div class="insp-label">🩹 Пациенты: <b id="insp-hh-beds">${hs.patientsCount} / ${hs.capacity}</b> коек · ${hasCopal ? '<span style="color:#6ee7b7">Копал (×3.0)</span>' : '<span style="color:#fde68a">Без Копала (×1.6)</span>'}</div>
          </div>`;
        })() : ''}
        ${(!b.constructing && b.typeId === 'bathhouse') ? (() => {
          const bs = S.getBathhouseStatus ? S.getBathhouseStatus(b, state) : { visitors: 0, capacity: 10, totalCapacity: 10 };
          return `<div class="insp-section">
            <div class="insp-label">♨️ Сейчас отдыхают: <b id="insp-bh-vis">${bs.visitors} / ${bs.capacity}</b> чел.</div>
            <div class="insp-desc">Охват всех бань: <b id="insp-bh-cov">${Math.min(state.citizens.length, bs.totalCapacity)} / ${state.citizens.length}</b> чел. · Вечером (18:00–21:00) снимает жар и даёт баф <b>−55% перегрева</b> на 16 ч.</div>
          </div>`;
        })() : ''}
        ${(!b.constructing && (b.typeId === 'sawmill' || b.typeId === 'copal_collector' || b.typeId === 'altar')) ? (() => {
          const logi = S.getLogisticsEstimate ? S.getLogisticsEstimate(b, state) : null;
          if (!logi) return '';
          return `<div class="insp-section">
            <div class="insp-label">📡 Логистика: плечо <b>~${logi.distPx} м</b> · выработка <b>~${logi.perHour} ${logi.unit}</b> <span style="opacity:.7">(${logi.perWorkerHour}/раб)</span></div>
          </div>`;
        })() : ''}
        ${(!b.constructing && b.typeId === 'sawmill') ? (() => {
          const sm = S.getSawmillStatus(b, state);
          return `<div class="insp-section">
            <div class="insp-label">🌲 Леса в радиусе: <b id="insp-sm-cells">${sm.cellsCount}</b> кл. (~<span id="insp-sm-wood">${Math.ceil(sm.totalWood)}</span> 🪵)</div>
            <div id="insp-sm-empty" class="badge-danger ${sm.cellsCount === 0 ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">🌲 Весь лес рядом вырублен! Строй новую Лесопилку у другой рощи.</div>
          </div>`;
        })() : ''}
        ${(!b.constructing && b.typeId === 'copal_collector') ? (() => {
          const cs = S.getCopalCollectorStatus(b, state);
          return `<div class="insp-section">
            <div class="insp-label">🌳 Источник: <b id="insp-cc-amt">${cs.ceiba ? `${cs.ceiba.name} (~${Math.ceil(cs.ceiba.amount)} 🟡)` : 'Нет живой Сейбы'}</b></div>
            <div id="insp-cc-empty" class="badge-danger ${!cs.ceiba ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">🌳 Сейба иссякла! Построй Шахту копала поверх Разлома.</div>
          </div>`;
        })() : ''}
        ${(!b.constructing && b.typeId === 'farm') ? (() => {
          const fs = S.getFarmFieldsStatus(b, state);
          const eff = Math.min(b.workers, fs.watered);
          return `<div class="insp-section">
            <div class="insp-label">🌾 Полей в радиусе: <b id="insp-fm-fields">${fs.watered} / ${fs.total}</b> орош. · Работает: <b id="insp-fm-eff">${eff}</b> раб.</div>
            <div id="insp-fm-empty" class="badge-danger ${fs.watered === 0 ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">🌾 Нет орошённых полей! Положи Поля маиса в радиусе фермы.</div>
            <button id="btn-insp-place-field" class="action-btn cyan-btn" style="text-align:center; font-weight:700;">🌾 Разложить Поля маиса (1🪵)</button>
          </div>`;
        })() : ''}
        ${(!b.constructing && def.maxWorkers > 0) ? `
          <div class="insp-section">
            <div class="insp-label">Рабочие: <b id="insp-b-workers">${b.workers} / ${def.maxWorkers}</b> (свободно: <span id="insp-free">${freeCount}</span>)</div>
            <div class="btn-row">
              <button class="mini-btn" id="w-minus">−1</button>
              <button class="mini-btn primary" id="w-plus">+1</button>
              <button class="mini-btn" id="w-max">Макс</button>
            </div>
          </div>
        ` : ''}
        ${!b.constructing ? altarHtml : ''}
        ${!b.constructing ? depotHtml : ''}
        ${!b.constructing ? shieldCrystalHtml : ''}
        ${warehouseHtml}
        ${!b.constructing ? shamanHtml : ''}
        ${!def.indestructible ? `<div class="insp-section"><button id="btn-demolish" class="mini-btn" style="width:100%; border-color:#7f1d1d; color:#fca5a5;">🗑 Снести постройку${def.cost && def.cost.wood ? ` (+${Math.floor(def.cost.wood * 0.5)}🪵)` : ''}</button></div>` : ''}
      `;
      const wm = document.getElementById('w-minus'), wp = document.getElementById('w-plus'), wmax = document.getElementById('w-max');
      if (wm) wm.addEventListener('click', () => { S.changeWorkers(state, b, -1); updateInspectorValues(); updateUI(); });
      if (wp) wp.addEventListener('click', () => { S.changeWorkers(state, b, 1); updateInspectorValues(); updateUI(); });
      if (wmax) wmax.addEventListener('click', () => { while (b.workers < def.maxWorkers && S.getFreeAdults(state).length > 0) S.changeWorkers(state, b, 1); updateInspectorValues(); updateUI(); });
      box.querySelectorAll('[data-altar-res]').forEach(btn => btn.addEventListener('click', () => { b.altarResource = btn.dataset.altarRes; renderInspector(); }));
      box.querySelectorAll('[data-depot-res]').forEach(btn => btn.addEventListener('click', () => { b.depotResource = btn.dataset.depotRes; renderInspector(); updateUI(); }));
      const scToggleBtn = document.getElementById('btn-sc-toggle');
      if (scToggleBtn) scToggleBtn.addEventListener('click', () => {
        b.shieldEnabled = (b.shieldEnabled === false);
        renderInspector();
        updateUI();
      });
      const demoBtn = document.getElementById('btn-demolish');
      if (demoBtn) demoBtn.addEventListener('click', () => {
        const res = S.demolishBuilding(state, b.id);
        if (!res.ok) showToast(res.reason);
        else { uiState.selectedBuildingId = null; uiState.selectedPyramid = true; renderInspector(); updateUI(); }
      });
      const openTechBtn = document.getElementById('btn-insp-open-tech');
      if (openTechBtn) openTechBtn.addEventListener('click', () => openTechModal());
      const placeFieldBtn = document.getElementById('btn-insp-place-field');
      if (placeFieldBtn) placeFieldBtn.addEventListener('click', () => {
        if (S.isBuildingUnlocked(state, 'field')) setBuildTool('field');
        else showToast('🔒 Нужна технология «Земледелие и очаг»');
      });
      return;
    }

    if (uiState.selectedFeatureId) {
      const cb = (state.ceibas || []).find(x => x.id === uiState.selectedFeatureId);
      if (cb) {
        if (cb.phase === 'tree') {
          box.innerHTML = `
            <div class="insp-title">🌳 ${cb.name} <small>(Пояс ${cb.beltId})</small></div>
            <div class="insp-desc">Священное смоляное дерево Мезоамерики. Остаток копала: <b id="insp-feat-amt">${Math.ceil(cb.amount)} / ${cb.maxAmount}</b> 🟡.</div>
            <div class="insp-section">
              <div class="insp-desc">Построй рядом <b>Сборщик копала</b> (технология «Сбор смолы»). Когда дерево иссякнет, под корнями вскроется <b>Янтарный разлом</b> под бесконечную Шахту!</div>
            </div>
          `;
        } else {
          box.innerHTML = `
            <div class="insp-title">⛏️ Янтарный разлом <small>(Пояс ${cb.beltId})</small></div>
            <div class="insp-desc">Глубокая жила смолы под корнями усохшей Сейбы. Бесконечный запас копала!</div>
            <div class="insp-section">
              <div class="insp-desc">Изучи <b>«Глубинные копи»</b> в Доме Шамана и поставь <b>Шахту копала</b> прямо поверх этого разлома.</div>
            </div>
          `;
        }
        return;
      }
      const obs = (state.obsidianNodes || []).find(x => x.id === uiState.selectedFeatureId);
      if (obs) {
        box.innerHTML = `
          <div class="insp-title">⬛ Вулканический обсидиан <small>(Пояс 4)</small></div>
          <div class="insp-desc">Острое вулканическое стекло у самой кромки лавового озера.</div>
          <div class="insp-section">
            <div class="badge-danger" style="background:rgba(49,46,129,0.4); border-color:#818cf8; color:#c7d2fe;">🔒 Закрыто в вертикальном срезе</div>
            <div class="insp-desc">Добыча обсидиана (для каменных големов и поздних технологий) откроется в полной версии игры после выхода на материк.</div>
          </div>
        `;
        return;
      }
      const fc = state.forestCells && state.forestCells.get(uiState.selectedFeatureId);
      if (fc) {
        box.innerHTML = `
          <div class="insp-title">🌲 Лесной массив <small>(Пояс ${fc.beltId})</small></div>
          <div class="insp-desc">Древесины в этой клетке: <b id="insp-feat-amt">${Math.ceil(fc.wood)} / ${fc.maxWood}</b> 🪵.</div>
          <div class="insp-section">
            <div class="insp-desc">Поставь рядом <b>Лесопилку</b> (технология «Лесозаготовка»). Когда лес будет вырублен, земля освободится под строительство города.</div>
          </div>
        `;
        return;
      }
      uiState.selectedFeatureId = null;
    }

    if (uiState.selectedPileId) {
      const p = state.piles.find(x => x.id === uiState.selectedPileId);
      if (!p) { uiState.selectedPileId = null; uiState.selectedPyramid = true; renderInspector(); return; }
      const freeCount = S.getFreeAdults(state).length;
      const loc = M.getPointBeltAndRow(p.x, p.y);
      const inHeat = loc && !M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state);
      const names = { wood: '🪵 Поваленное дерево', foodRaw: '🌽 Дикий маис', copal: '🟡 Залежь копала', crystal: '💎 Древний кристалл' };

      box.innerHTML = `
        <div class="insp-title">${names[p.type] || 'Ресурс'}</div>
        <div class="insp-desc">Остаток: <b id="insp-p-amount">${p.type === 'crystal' ? Math.round(p.amount * 100) + '%' : Math.ceil(p.amount)}</b>. Исчезнет после полного сбора.</div>
        <div id="insp-p-heat" class="badge-danger ${inHeat ? '' : 'hidden'}">🔥 Жаркая зона: добыча замедлена (55%)</div>
        <div class="insp-section">
          <div class="insp-label">Собиратели: <b id="insp-p-workers">${p.workers} / ${p.maxWorkers}</b> (свободно: <span id="insp-free">${freeCount}</span>)</div>
          <div class="btn-row">
            <button class="mini-btn" id="p-minus">−1</button>
            <button class="mini-btn primary" id="p-plus">+1</button>
            <button class="mini-btn" id="p-max">Макс</button>
          </div>
        </div>
      `;
      document.getElementById('p-minus').addEventListener('click', () => { S.changePileWorkers(state, p, -1); updateInspectorValues(); updateUI(); });
      document.getElementById('p-plus').addEventListener('click', () => { S.changePileWorkers(state, p, 1); updateInspectorValues(); updateUI(); });
      document.getElementById('p-max').addEventListener('click', () => { while (p.workers < p.maxWorkers && S.getFreeAdults(state).length > 0) S.changePileWorkers(state, p, 1); updateInspectorValues(); updateUI(); });
      return;
    }

    box.innerHTML = '<div class="insp-desc">Кликни по Пирамиде, зданию или куче ресурсов, чтобы назначить рабочих.</div>';
  }

  function updateInspectorValues() {
    const C = window.TWD_CONFIG;
    const freeEl = document.getElementById('insp-free');
    if (freeEl) freeEl.textContent = S.getFreeAdults(state).length;

    if (uiState.selectedPyramid) {
      const cryEl = document.getElementById('insp-pyr-cry');
      if (cryEl) cryEl.textContent = state.res.crystals;
      const cryBtn = document.getElementById('btn-crystal');
      if (cryBtn) cryBtn.disabled = state.res.crystals < 1;
      const wInfo = S.getWheelInfo(state);
      const wNeedle = document.getElementById('insp-wheel-needle');
      if (wNeedle) {
        wNeedle.style.left = `${(wInfo.current * 100).toFixed(1)}%`;
        wNeedle.style.background = wInfo.color;
      }
      const wRead = document.getElementById('insp-wheel-readout');
      if (wRead) {
        wRead.style.color = wInfo.color;
        wRead.textContent = `${wInfo.favorPct}%🙏 / ${wInfo.energyPct}%⚡${wInfo.turning ? ` · ⚙️~${wInfo.etaHours.toFixed(1)}ч` : ''}`;
      }
      const wlEl = document.getElementById('insp-pyr-wl');
      const shBtn = document.getElementById('btn-shield-toggle');
      const sNet = S.getShieldNetworkStatus(state);
      const shNow = sNet.active ? '1' : '0';
      const shSig = `${sNet.activeCrystalsCount}:${sNet.totalCost.toFixed(1)}`;
      if ((wlEl && Number(wlEl.textContent) !== state.waterLevel) || (shBtn && (shBtn.dataset.shieldOn !== shNow || shBtn.dataset.shieldSig !== shSig))) {
        renderInspector();
        return;
      }
    } else if (uiState.selectedBuildingId) {
      const box = document.getElementById('inspector-body');
      const b = state.buildings.find(x => x.id === uiState.selectedBuildingId);
      if (!b) { uiState.selectedBuildingId = null; uiState.selectedPyramid = true; renderInspector(); return; }
      const def = C.BUILDINGS[b.typeId];
      const buildBadge = document.getElementById('insp-b-build');
      const wasShowingBuild = (buildBadge && !buildBadge.classList.contains('hidden')) || (box && box.dataset.bConstructing === '1');
      if (wasShowingBuild && !b.constructing) {
        if (box) box.dataset.bConstructing = '0';
        renderInspector();
        return;
      }
      if (box) box.dataset.bConstructing = b.constructing ? '1' : '0';
      if (b.constructing) {
        const pctEl = document.getElementById('insp-b-pct');
        if (pctEl) pctEl.textContent = `${Math.min(99, Math.floor((b.buildProgress / Math.max(0.01, b.buildTime)) * 100))}%`;
        const bldEl = document.getElementById('insp-b-builders');
        if (bldEl) bldEl.textContent = state.citizens.filter(c => c.buildTargetId === b.id).length;
      }
      const wEl = document.getElementById('insp-b-workers'); if (wEl) wEl.textContent = `${b.workers} / ${def.maxWorkers}`;
      const fEl = document.getElementById('insp-b-fire'); if (fEl) fEl.classList.toggle('hidden', !b.onFire);
      const waEl = document.getElementById('insp-b-water'); if (waEl) waEl.classList.toggle('hidden', b.constructing || S.isBuildingWatered(b, state));
      const tInfo = S.getBuildingTempInfo ? S.getBuildingTempInfo(b, state) : null;
      if (tInfo) {
        const tmpEl = document.getElementById('insp-b-temp');
        if (tmpEl) {
          tmpEl.textContent = `${tInfo.tempC}°C`;
          tmpEl.style.color = tInfo.tempC >= tInfo.refuseC ? '#fca5a5' : (tInfo.tempC >= 42 ? '#fde68a' : '#6ee7b7');
        }
        const thEl = document.getElementById('insp-b-toohot');
        if (thEl) {
          thEl.classList.toggle('hidden', b.constructing || !tInfo.tooHot);
          if (tInfo.tooHot) thEl.textContent = `🔥 Слишком жарко (${tInfo.tempC}°C)! Рабочие отказываются работать — подведи воду`;
        }
      }
      const ohEl = document.getElementById('insp-b-offhours');
      if (ohEl) {
        const phase = S.getDayPhase(state);
        const showOff = !b.constructing && def.maxWorkers > 0 && phase !== 'work';
        ohEl.classList.toggle('hidden', !showOff);
        if (showOff) {
          ohEl.textContent = phase === 'rest'
            ? '🌆 Отдых (18:00–21:00) · смена с 06:00'
            : '🌙 Сон (21:00–06:00) · смена с 06:00';
        }
      }
      const resEl = document.getElementById('insp-b-residents');
      if (resEl && def.housing > 0) {
        const residentsCount = state.citizens.filter(c => c.homeBuildingId === b.id).length;
        resEl.textContent = `${residentsCount} / ${S.getBuildingHousing(b, state)}`;
        const slEl = document.getElementById('insp-b-sleepers');
        if (slEl) slEl.textContent = state.citizens.filter(c => c.homeBuildingId === b.id && c.sleepingInside).length;
      }
      if (b.typeId === 'sawmill' && !b.constructing) {
        const sm = S.getSawmillStatus(b, state);
        const cEl = document.getElementById('insp-sm-cells'); if (cEl) cEl.textContent = sm.cellsCount;
        const woEl = document.getElementById('insp-sm-wood'); if (woEl) woEl.textContent = Math.ceil(sm.totalWood);
        const emEl = document.getElementById('insp-sm-empty'); if (emEl) emEl.classList.toggle('hidden', sm.cellsCount > 0);
      }
      if (b.typeId === 'copal_collector' && !b.constructing) {
        const cs = S.getCopalCollectorStatus(b, state);
        const aEl = document.getElementById('insp-cc-amt');
        if (aEl) aEl.textContent = cs.ceiba ? `${cs.ceiba.name} (~${Math.ceil(cs.ceiba.amount)} 🟡)` : 'Нет живой Сейбы';
        const emEl = document.getElementById('insp-cc-empty'); if (emEl) emEl.classList.toggle('hidden', Boolean(cs.ceiba));
      }
      if (b.typeId === 'farm' && !b.constructing) {
        const fs = S.getFarmFieldsStatus(b, state);
        const flEl = document.getElementById('insp-fm-fields'); if (flEl) flEl.textContent = `${fs.watered} / ${fs.total}`;
        const efEl = document.getElementById('insp-fm-eff'); if (efEl) efEl.textContent = Math.min(b.workers, fs.watered);
        const emEl = document.getElementById('insp-fm-empty'); if (emEl) emEl.classList.toggle('hidden', fs.watered > 0);
      }
      if (b.typeId === 'bathhouse' && !b.constructing && S.getBathhouseStatus) {
        const bs = S.getBathhouseStatus(b, state);
        const vEl = document.getElementById('insp-bh-vis'); if (vEl) vEl.textContent = `${bs.visitors} / ${bs.capacity}`;
        const covEl = document.getElementById('insp-bh-cov'); if (covEl) covEl.textContent = `${Math.min(state.citizens.length, bs.totalCapacity)} / ${state.citizens.length}`;
      }
      if (b.typeId === 'warehouse') {
        const whEl = document.getElementById('insp-wh-caps');
        if (whEl) {
          const caps = S.getStorageCaps(state);
          whEl.innerHTML = `
            🪵 Дерево: <b>${Math.floor(state.res.wood)} / ${caps.wood}</b><br/>
            🟡 Копал: <b>${Math.floor(state.res.copal)} / ${caps.copal}</b><br/>
            🌽 Кукуруза: <b>${Math.floor(state.res.foodRaw)} / ${caps.foodRaw}</b><br/>
            🍞 Пайки: <b>${Math.floor(state.res.rations)} / ${caps.rations}</b>
          `;
        }
      }
      if (b.typeId === 'shaman_hut' && !b.constructing) {
        const rs = S.getShamanHutsStatus(state);
        const spEl = document.getElementById('insp-shaman-speed');
        if (spEl) spEl.textContent = rs.isWorkTime ? `${Math.round(rs.speed * 100)}%` : `0% (днём ${Math.round(rs.rawSpeed * 100)}%)`;
        const wnEl = document.getElementById('insp-shaman-warn');
        if (wnEl) wnEl.classList.toggle('hidden', rs.rawSpeed > 0);
        const activeTech = state.research.activeId ? S.getTech(state.research.activeId) : null;
        const fillEl = document.getElementById('insp-shaman-fill');
        const progEl = document.getElementById('insp-shaman-prog');
        if (activeTech && !fillEl) { renderInspector(); return; }
        if (!activeTech && fillEl) { renderInspector(); return; }
        if (activeTech && progEl) {
          const rPct = Math.min(100, Math.round((state.research.progressHours / activeTech.durationHours) * 100));
          progEl.innerHTML = `Изучаем: <b>${activeTech.icon} ${activeTech.name}</b> (${rPct}%)`;
          if (fillEl) fillEl.style.width = `${rPct}%`;
        }
      }
    } else if (uiState.selectedFeatureId) {
      const cb = (state.ceibas || []).find(x => x.id === uiState.selectedFeatureId);
      if (cb) {
        const amtEl = document.getElementById('insp-feat-amt');
        if (cb.phase === 'fissure' && amtEl) { renderInspector(); return; }
        if (amtEl) amtEl.textContent = `${Math.ceil(cb.amount)} / ${cb.maxAmount}`;
      } else if (state.forestCells && state.forestCells.has(uiState.selectedFeatureId)) {
        const fc = state.forestCells.get(uiState.selectedFeatureId);
        const amtEl = document.getElementById('insp-feat-amt');
        if (amtEl) amtEl.textContent = `${Math.ceil(fc.wood)} / ${fc.maxWood}`;
      } else if (!(state.obsidianNodes || []).some(x => x.id === uiState.selectedFeatureId)) {
        uiState.selectedFeatureId = null; uiState.selectedPyramid = true; renderInspector();
      }
    } else if (uiState.selectedPileId) {
      const p = state.piles.find(x => x.id === uiState.selectedPileId);
      if (!p) { uiState.selectedPileId = null; uiState.selectedPyramid = true; renderInspector(); return; }
      const aEl = document.getElementById('insp-p-amount'); if (aEl) aEl.textContent = p.type === 'crystal' ? Math.round(p.amount * 100) + '%' : Math.ceil(p.amount);
      const pwEl = document.getElementById('insp-p-workers'); if (pwEl) pwEl.textContent = `${p.workers} / ${p.maxWorkers}`;
      const loc = M.getPointBeltAndRow(p.x, p.y);
      const hEl = document.getElementById('insp-p-heat'); if (hEl) hEl.classList.toggle('hidden', !(loc && !M.isCellCooled(loc.b, loc.colIdx, loc.rowIdx, state)));
    }
  }

  function buildEraTimeline() {
    const bar = document.getElementById('era-timeline');
    if (!bar) return;
    bar.innerHTML = '';
    const eras = window.TWD_CONFIG.ERAS;
    const totalDays = 15;
    const roman = ['I', 'II', 'III', 'IV', 'V'];
    const icons = { null: '☀️', heatwave: '🔥', rockfall: '☄️', snakes: '🐍' };

    eras.forEach((e, idx) => {
      const end = Math.min(totalDays, e.endDay);
      const span = Math.max(1, end - e.startDay + 1);
      const seg = document.createElement('div');
      const cls = idx === eras.length - 1 ? 'final' : (e.cataclysm || 'calm');
      seg.className = `era-seg ${cls}`;
      seg.dataset.eraId = e.id;
      seg.style.flex = String(span);
      seg.title = `${e.name} (Дни ${e.startDay}–${e.endDay >= 99 ? '∞' : e.endDay}) · Дань: ${e.favoredLabel} · ${e.cataclysmLabel}`;
      seg.textContent = `${roman[idx] || e.id} ${idx === eras.length - 1 ? '💀' : (icons[e.cataclysm] || '☀️')} Д${e.startDay}`;
      bar.appendChild(seg);
    });

    const needle = document.createElement('div');
    needle.id = 'era-needle';
    bar.appendChild(needle);
  }

  function updateUI() {
    const era = S.getCurrentEra(state), phase = S.getDayPhase(state), housing = S.getHousingCapacity(state);
    const adults = S.getAdults(state).length, children = state.citizens.length - adults, free = S.getFreeAdults(state).length, rioting = state.citizens.filter(c => c.rioting).length;
    const phaseLabel = phase === 'work' ? '☀️ Смена' : phase === 'rest' ? '🌆 Отдых' : '🌙 Сон';

    const hh = String(Math.floor(state.hour)).padStart(2, '0');
    const mm = String(Math.floor((state.hour % 1) * 60)).padStart(2, '0');
    document.getElementById('hud-day').textContent = `День ${state.day} · ${hh}:${mm} ${phaseLabel}`;
    document.getElementById('hud-era').textContent = `${era.name} · Дар: ${era.favoredLabel}`;
    const nextEraEl = document.getElementById('hud-next-era');
    if (nextEraEl) {
      const nextInfo = S.getNextEraInfo(state);
      if (nextInfo) {
        const catIco = { null: '☀️', heatwave: '🔥', rockfall: '☄️', snakes: '🐍' }[nextInfo.era.cataclysm] || '💀';
        const favIco = { wood: '🪵', foodRaw: '🌽', copal: '🟡' }[nextInfo.era.favored] || '🎁';
        const tStr = nextInfo.remDays > 0 ? `${nextInfo.remDays}д ${nextInfo.remHoursPart}ч` : `${nextInfo.remHoursPart}ч`;
        nextEraEl.textContent = `→ Через ${tStr}: ${catIco} ${nextInfo.era.cataclysmLabel} · Дар: ${favIco} ${nextInfo.era.favoredLabel}`;
        nextEraEl.classList.toggle('soon', nextInfo.totalRemHours <= 24);
      } else {
        nextEraEl.textContent = '💀 Финальная Эра демо';
        nextEraEl.classList.add('soon');
      }
    }
    const shieldBadge = document.getElementById('shield-hud-badge');
    if (shieldBadge) shieldBadge.classList.toggle('hidden', !(state.shieldActive && S.hasTech(state, 'tech_shields_1')));
    const wInfo = S.getWheelInfo(state);
    const wDot = document.getElementById('hud-wheel-dot');
    const wTxt = document.getElementById('hud-wheel-txt');
    if (wDot) { wDot.style.background = wInfo.color; wDot.style.boxShadow = `0 0 7px ${wInfo.color}`; }
    if (wTxt) wTxt.textContent = `${wInfo.turning ? '⚙️ ' : ''}${wInfo.favorPct}🙏/${wInfo.energyPct}⚡`;
    const needle = document.getElementById('era-needle');
    if (needle) {
      const progressDays = (state.day - 1) + (state.hour / 24);
      needle.style.left = `${Math.max(0, Math.min(99, (progressDays / 15) * 100))}%`;
    }
    document.querySelectorAll('.era-seg').forEach(seg => {
      seg.classList.toggle('current', Number(seg.dataset.eraId) === era.id);
    });
    const caps = S.getStorageCaps(state);
    function setResPill(elId, val, cap) {
      const el = document.getElementById(elId);
      if (!el) return;
      el.textContent = `${Math.floor(val)}/${cap}`;
      const pill = el.closest('.res-pill');
      if (pill) pill.classList.toggle('full', val >= cap - 0.05);
    }
    setResPill('res-wood', state.res.wood, caps.wood);
    setResPill('res-foodraw', state.res.foodRaw, caps.foodRaw);
    setResPill('res-rations', state.res.rations, caps.rations);
    setResPill('res-copal', state.res.copal, caps.copal);
    const cryHud = document.getElementById('res-crystals');
    if (cryHud) cryHud.textContent = Math.floor(state.res.crystals);
    document.getElementById('res-energy').textContent = `${Math.floor(state.res.energy)}/${state.res.maxEnergy}`;
    document.getElementById('res-pop').textContent = `${state.citizens.length} (св.${free} · 🏠${housing}${children ? `, дет.${children}` : ''}${rioting ? `, бунт.${rioting}` : ''})`;
    const housingEl = document.getElementById('res-housing');
    if (housingEl) housingEl.textContent = `${housing}`;

    document.getElementById('bar-favor').style.width = `${state.favor}%`;
    document.getElementById('val-favor').textContent = `${Math.round(state.favor)}%`;
    const reqF = era.judgmentFavor != null ? era.judgmentFavor : 50;
    const jMark = document.getElementById('favor-judgment-mark');
    if (jMark) {
      jMark.style.left = `${reqF}%`;
      jMark.title = `Отметка Суда (${era.name}): удержи ≥ ${reqF}% до конца Эры, иначе 100%-й гнев!`;
    }
    const reqEl = document.getElementById('val-favor-req');
    if (reqEl) {
      if ((state.wrathTimerHours || 0) > 0) {
        reqEl.textContent = `🔥ГНЕВ ${Math.ceil(state.wrathTimerHours)}ч`;
        reqEl.style.color = '#f87171';
      } else {
        reqEl.textContent = `(≥${reqF}%)`;
        reqEl.style.color = state.favor >= reqF ? '#fde047' : '#f87171';
      }
    }
    document.getElementById('bar-morale').style.width = `${state.morale}%`;
    document.getElementById('val-morale').textContent = `${Math.round(state.morale)}%`;

    document.getElementById('event-log').innerHTML = state.logs.slice(0, 8).map(l => `<div class="log-item log-${l.tone}"><b>Д${l.day}:</b> ${l.text}</div>`).join('');
    updateBuildBarHighlights();

    const techBtn = document.getElementById('btn-tech');
    const techSub = document.getElementById('btn-tech-sub');
    if (techBtn && techSub) {
      const techs = (window.TWD_CONFIG.TECHS || []).filter(t => !t.comingSoon && !t.demoLocked);
      const doneTechCount = techs.filter(t => state.research.completed.has(t.id)).length;
      const rs = S.getShamanHutsStatus(state);
      const activeTech = state.research.activeId ? S.getTech(state.research.activeId) : null;
      if (activeTech) {
        const pct = Math.min(99, Math.floor((state.research.progressHours / activeTech.durationHours) * 100));
        techBtn.classList.remove('idle-ready');
        if (rs.rawSpeed <= 0) {
          techSub.textContent = `⏸ ${pct}% · нет шаманов`;
          techBtn.classList.remove('researching');
          techBtn.classList.add('stalled');
          techBtn.title = `«${activeTech.name}» на паузе — назначь рабочих в Дом Шамана!`;
        } else if (!rs.isWorkTime) {
          techSub.textContent = `🌙 ${pct}% · ждёт 06:00`;
          techBtn.classList.remove('researching', 'stalled');
          techBtn.title = `«${activeTech.name}» (${pct}%) — нерабочее время, шаманы продолжат в 06:00`;
        } else {
          techSub.textContent = `${activeTech.icon} ${pct}%`;
          techBtn.classList.add('researching');
          techBtn.classList.remove('stalled');
          techBtn.title = `Изучается «${activeTech.name}» (${pct}% · скорость ${Math.round(rs.speed * 100)}%)`;
        }
      } else if (rs.builtCount > 0 && doneTechCount < techs.length) {
        techBtn.classList.remove('researching');
        if (rs.rawSpeed > 0) {
          techSub.textContent = '✨ Выбери технологию!';
          techBtn.classList.remove('stalled');
          techBtn.classList.add('idle-ready');
          techBtn.title = 'Дом Шамана простаивает — пора выбрать новую технологию! (клавиша T)';
        } else {
          techSub.textContent = '⏸ Назначь шаманов';
          techBtn.classList.remove('idle-ready');
          techBtn.classList.add('stalled');
          techBtn.title = 'Дом Шамана построен, но без рабочих — назначь шаманов и выбери технологию (клавиша T)';
        }
      } else {
        techSub.textContent = `Изучено ${doneTechCount} / ${techs.length}`;
        techBtn.classList.remove('researching', 'stalled', 'idle-ready');
        techBtn.title = 'Древо знаний Шамана (клавиша T)';
      }
    }

    document.querySelectorAll('[data-layout]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === state.mapLayout);
    });

    const alertBtn = document.getElementById('event-alert-btn');
    if (alertBtn) {
      alertBtn.classList.toggle('hidden', !state.activeEvent);
      if (state.activeEvent) {
        alertBtn.textContent = (state.activeEvent.kind === 'story' || state.activeEvent.kind === 'dialogue') ? '✦' : '!';
        alertBtn.title = state.activeEvent.title || 'Новое событие на плато!';
      }
    }
    renderQuestTracker();
    if (state.techNotice) {
      showTechToast(state.techNotice);
      state.techNotice = null;
    }
    if (state.activeEvent && state.activeEvent.autoOpen && !state.gameOver && !state.victory && !state.atlasCutscene.active) {
      const evModal = document.getElementById('event-modal');
      const techModal = document.getElementById('tech-modal');
      if (evModal && evModal.classList.contains('hidden') && (!techModal || techModal.classList.contains('hidden'))) {
        state.activeEvent.autoOpen = false;
        openActiveEventModal();
      }
    }

    const overlay = document.getElementById('end-overlay');
    if (state.gameOver || state.victory) {
      overlay.classList.remove('hidden');
      document.getElementById('end-title').textContent = state.victory ? '🌊 АТЛАНТ ПРОБУЖДЁН!' : '💀 ПЛЕМЯ ВЫМЕРЛО';
      document.getElementById('end-desc').textContent = state.endReason;
      const st = state.stats;
      document.getElementById('end-stats').innerHTML = `
        <div>Дней прожито: <b>${state.day}</b> · Выжило: <b>${state.citizens.length}</b> · Родилось: <b>${st.births}</b></div>
        <div>Смерти: голод <b>${st.deathsHunger}</b>, камни <b>${st.deathsRock}</b>, змеи <b>${st.deathsSnake}</b>, жертвы <b>${st.deathsSacrifice}</b>, сбежали <b>${st.fledRiot}</b></div>
        <div>Пожаров потушено: <b>${st.firesPutOut}</b> · Камней сбито Щитом: <b>${st.rocksBlocked || 0}</b></div>`;
    } else overlay.classList.add('hidden');
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    uiState.view.w = rect.width;
    uiState.view.h = rect.height;
    uiState.view.dpr = dpr;
    uiState.view.baseScale = (Math.min(rect.width, Math.max(120, rect.height - 32)) / M.WORLD_SIZE) * 0.96;
    clampCamera();
  }
  window.addEventListener('resize', () => {
    resizeCanvas();
    const tm = document.getElementById('tech-modal');
    if (tm && !tm.classList.contains('hidden')) renderTechModal();
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resizeCanvas).observe(canvas);

  function getCanvasScreenPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      sx: evt.clientX - rect.left,
      sy: evt.clientY - rect.top
    };
  }

  function getCanvasWorldPos(evt) {
    const { sx, sy } = getCanvasScreenPos(evt);
    const cam = uiState.cam, v = uiState.view;
    const scale = v.baseScale * cam.zoom;
    return {
      x: M.CX + (sx - v.w / 2 - cam.x) / scale,
      y: M.CY + (sy - (v.h - 14) / 2 - cam.y) / scale
    };
  }

  function clampCamera() {
    const cam = uiState.cam, v = uiState.view;
    if (cam.zoom <= 1.001) { cam.zoom = 1; cam.x = 0; cam.y = 0; return; }
    const worldHalfPx = M.LAVA_RADIUS * v.baseScale * cam.zoom;
    const maxPanX = Math.max(60, worldHalfPx - v.w * 0.25);
    const maxPanY = Math.max(60, worldHalfPx - v.h * 0.25);
    cam.x = Math.max(-maxPanX, Math.min(maxPanX, cam.x));
    cam.y = Math.max(-maxPanY, Math.min(maxPanY, cam.y));
  }

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { sx, sy } = getCanvasScreenPos(e);
    const cam = uiState.cam, v = uiState.view;
    const oldScale = v.baseScale * cam.zoom;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const newZoom = Math.max(1.0, Math.min(4.0, cam.zoom * factor));
    const newScale = v.baseScale * newZoom;
    const wx = M.CX + (sx - v.w / 2 - cam.x) / oldScale;
    const wy = M.CY + (sy - (v.h - 14) / 2 - cam.y) / oldScale;
    cam.zoom = newZoom;
    cam.x = sx - v.w / 2 - (wx - M.CX) * newScale;
    cam.y = sy - (v.h - 14) / 2 - (wy - M.CY) * newScale;
    clampCamera();
    uiState.hoverPos = getCanvasWorldPos(e);
  }, { passive: false });

  canvas.addEventListener('mousemove', (e) => {
    if (uiState.panning) {
      const { sx, sy } = getCanvasScreenPos(e);
      const dx = sx - uiState.panStart.sx, dy = sy - uiState.panStart.sy;
      if (Math.hypot(dx, dy) > 4) uiState.panDidMove = true;
      uiState.cam.x = uiState.panStart.cx + dx;
      uiState.cam.y = uiState.panStart.cy + dy;
      clampCamera();
      uiState.hoverPos = getCanvasWorldPos(e);
      return;
    }
    const pos = getCanvasWorldPos(e);
    uiState.hoverPos = pos;
    if (uiState.draggingStream && (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream' || uiState.buildTool === 'field')) {
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y);
      if (res.ok) updateUI();
    }
  });
  canvas.addEventListener('mouseleave', () => { uiState.hoverPos = null; uiState.draggingStream = false; uiState.panning = false; });
  window.addEventListener('mouseup', () => { uiState.draggingStream = false; uiState.panning = false; });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (uiState.panDidMove) { uiState.panDidMove = false; return; }
    if (uiState.buildMenuOpen || uiState.buildTool) setBuildMenuOpen(false);
  });
  const drawerEl = document.getElementById('build-drawer');
  if (drawerEl) {
    drawerEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (uiState.buildMenuOpen) setBuildMenuOpen(false);
    });
  }

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1 || (e.button === 2 && uiState.cam.zoom > 1.02)) {
      e.preventDefault();
      const { sx, sy } = getCanvasScreenPos(e);
      uiState.panning = true;
      uiState.panDidMove = false;
      uiState.panStart = { sx, sy, cx: uiState.cam.x, cy: uiState.cam.y };
      return;
    }
    if (e.button !== 0) return;
    const pos = getCanvasWorldPos(e);
    if (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream' || uiState.buildTool === 'field') {
      uiState.draggingStream = true;
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y);
      if (!res.ok && res.reason !== 'Ручей уже проложен' && res.reason !== 'Ручей уже строится' && res.reason !== 'Здесь нет ручья' && res.reason !== 'Ячейка уже занята постройкой') showToast(res.reason);
      updateUI();
    }
  });

  canvas.addEventListener('click', (e) => {
    const pos = getCanvasWorldPos(e);
    if (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream' || uiState.buildTool === 'field') return; // уже обработано в mousedown

    if (uiState.buildTool) {
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y, Boolean(uiState.buildRotated));
      if (!res.ok) showToast(res.reason + ' (ПКМ / Esc — отмена)');
      else if (res.building) {
        uiState.selectedBuildingId = res.building.id;
        uiState.selectedPileId = null;
        uiState.selectedFeatureId = null;
        uiState.selectedPyramid = false;
        if (!e.shiftKey) setBuildTool(null);
        renderInspector();
      }
      updateUI();
      return;
    }

    // Клик по пульсирующему маркеру ! / ✦ над челиком или зданием сразу открывает диалог
    const evPin = S.getActiveEventWorldPos ? S.getActiveEventWorldPos(state) : null;
    if (evPin && (Math.hypot(pos.x - evPin.x, pos.y - (evPin.y - 20)) <= 16 || Math.hypot(pos.x - evPin.x, pos.y - evPin.y) <= 14)) {
      openActiveEventModal();
      return;
    }

    if (Math.hypot(pos.x - M.CX, pos.y - M.CY) <= M.PYRAMID_RADIUS) {
      uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedFeatureId = null; uiState.selectedFeatureId = null;
      renderInspector(); return;
    }
    const hitPile = state.piles.find(p =>
      Math.hypot(pos.x - p.x, pos.y - p.y) <= 16 ||
      (p.cells && p.cells.some(c => Math.hypot(pos.x - c.x, pos.y - c.y) <= 13))
    );
    if (hitPile) {
      uiState.selectedPileId = hitPile.id; uiState.selectedBuildingId = null; uiState.selectedFeatureId = null; uiState.selectedPyramid = false;
      renderInspector(); return;
    }
    const hitCell = M.getCellAt(pos.x, pos.y);
    if (hitCell) {
      const ck = M.keyCell(hitCell.belt.id, hitCell.colIdx, hitCell.rowIdx);
      const hitB = state.buildings.find(b => b.geom && b.geom.cellKeys.includes(ck));
      if (hitB) {
        uiState.selectedBuildingId = hitB.id; uiState.selectedPileId = null; uiState.selectedFeatureId = null; uiState.selectedPyramid = false;
        renderInspector(); return;
      }
      const hitCeiba = (state.ceibas || []).find(cb => !cb.mineBuilt && cb.geom.cellKeys.includes(ck));
      if (hitCeiba) {
        uiState.selectedFeatureId = hitCeiba.id; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedPyramid = false;
        renderInspector(); return;
      }
      const hitObs = (state.obsidianNodes || []).find(obs => obs.geom.cellKeys.includes(ck));
      if (hitObs) {
        uiState.selectedFeatureId = hitObs.id; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedPyramid = false;
        renderInspector(); return;
      }
      if (state.forestCells && state.forestCells.has(ck)) {
        uiState.selectedFeatureId = ck; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedPyramid = false;
        renderInspector(); return;
      }
    }
  });

  // Переключатель раскладки карты (Глиф Сюрикен / Ровные кольца + 6 островов) — чистый старт на выбранной карте
  document.querySelectorAll('[data-layout]').forEach(btn => {
    btn.addEventListener('click', () => {
      const layout = btn.dataset.layout;
      if (state.mapLayout === layout) return;
      state = S.createInitialState(layout);
      uiState.buildTool = null; uiState.pausedBeforeBuild = false;
      uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedFeatureId = null;
      syncSpeedButtons();
      S.addLog(state, layout === 'glyph' ? 'Новая партия: Глиф (3 дуги + Сюрикен 6).' : 'Новая партия: Ровные кольца + 6 островов.', 'info');
      renderInspector();
      updateUI();
    });
  });

  document.querySelectorAll('[data-speed]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sp = Number(btn.dataset.speed);
      state.speed = sp; state.paused = (sp === 0);
      if (uiState.buildMenuOpen) uiState.pausedBeforeBuild = state.paused;
      syncSpeedButtons();
    });
  });

  window.addEventListener('keydown', (e) => {
    const techModal = document.getElementById('tech-modal');
    const techOpen = techModal && !techModal.classList.contains('hidden');
    const chrModal = document.getElementById('chronicle-modal');
    const chrOpen = chrModal && !chrModal.classList.contains('hidden');
    const evModal = document.getElementById('event-modal');
    const evOpen = evModal && !evModal.classList.contains('hidden');
    if (e.code === 'Space' && !techOpen && !evOpen && !chrOpen) {
      e.preventDefault(); state.paused = !state.paused; if (!state.paused && state.speed === 0) state.speed = 1;
      if (uiState.buildMenuOpen) uiState.pausedBeforeBuild = state.paused;
      syncSpeedButtons();
    } else if (e.code === 'Escape') {
      if (evOpen && _eventModalMode === 'sacrifice') closeEventModal(false);
      else if (evOpen && state.activeEvent && (state.activeEvent.kind === 'story' || state.activeEvent.kind === 'intro')) closeEventModal(true);
      else if (chrOpen) closeChronicleModal();
      else if (techOpen) closeTechModal();
      else if (uiState.buildTool) setBuildTool(null);
      else if (uiState.buildMenuOpen) setBuildMenuOpen(false);
    } else if (e.code === 'KeyR' && uiState.buildTool && !evOpen && !techOpen && !chrOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      uiState.buildRotated = !uiState.buildRotated;
      showToast(uiState.buildRotated ? '↻ Поворот здания: поперёк кольца' : '↻ Поворот здания: вдоль кольца');
    } else if (e.code === 'KeyB' && !evOpen && !techOpen && !chrOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      setBuildMenuOpen(!uiState.buildMenuOpen);
    } else if (e.code === 'KeyL' && !evOpen && !techOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (chrOpen) closeChronicleModal();
      else openChronicleModal();
    } else if (e.code === 'KeyT' && !evOpen && !chrOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (techOpen) closeTechModal();
      else openTechModal();
    } else if (e.code === 'Digit0' || e.code === 'Numpad0') { uiState.cam.zoom = 1; uiState.cam.x = 0; uiState.cam.y = 0; }
  });

  function restartGame() {
    closeTechModal(true);
    const evModal = document.getElementById('event-modal');
    if (evModal) evModal.classList.add('hidden');
    _eventModalMode = null;
    state = S.createInitialState(state.mapLayout);
    uiState.buildTool = null; uiState.pausedBeforeBuild = false;
    uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null; uiState.selectedFeatureId = null;
    syncSpeedButtons();
    renderInspector(); updateUI();
  }
  document.getElementById('btn-restart').addEventListener('click', restartGame);
  document.getElementById('btn-end-restart').addEventListener('click', restartGame);

  // Модальное окно древа технологий (Дом Шамана)
  let _pausedBeforeTech = false;
  function openTechModal() {
    const modal = document.getElementById('tech-modal');
    if (!modal || !modal.classList.contains('hidden')) return;
    if (uiState.buildTool) setBuildTool(null);
    _pausedBeforeTech = state.paused;
    state.paused = true;
    syncSpeedButtons();
    renderTechModal();
    modal.classList.remove('hidden');
  }
  function closeTechModal(skipRestore = false) {
    const modal = document.getElementById('tech-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    if (!skipRestore && !uiState.buildTool) {
      state.paused = _pausedBeforeTech;
      syncSpeedButtons();
    }
    renderInspector();
    updateUI();
  }
  function formatTechCost(cost) {
    const parts = [];
    if (cost && cost.wood) parts.push(`🪵${cost.wood}`);
    if (cost && cost.copal) parts.push(`🟡${cost.copal}`);
    if (cost && cost.energy) parts.push(`⚡${cost.energy}`);
    return parts.length ? parts.join(' ') : 'Бесплатно';
  }
  function renderTechModal() {
    const C = window.TWD_CONFIG;
    const statusBox = document.getElementById('tech-status-bar');
    const body = document.getElementById('tech-tree-body');
    if (!statusBox || !body) return;

    const rs = S.getShamanHutsStatus(state);
    const activeTech = state.research.activeId ? S.getTech(state.research.activeId) : null;
    const activePct = activeTech ? Math.min(100, Math.round((state.research.progressHours / activeTech.durationHours) * 100)) : 0;

    let hutMsg = '';
    if (rs.builtCount === 0) {
      hutMsg = rs.constructingCount > 0
        ? '<span style="color:#fde68a;">🔨 Дом Шамана строится — дождись завершения и назначь рабочих.</span>'
        : '<span style="color:#fca5a5;">⚠️ Построй <b>Дом Шамана</b> на нижней панели и назначь туда рабочих, чтобы изучать технологии.</span>';
    } else if (rs.rawSpeed <= 0) {
      hutMsg = `<span style="color:#fde68a;">⏸ Домов Шамана: <b>${rs.builtCount}</b> · Шаманов: <b>0 / ${rs.maxWorkers}</b> — назначь рабочих в Дом Шамана, иначе исследования не идут!</span>`;
    } else if (!rs.isWorkTime) {
      hutMsg = `<span style="color:#bfdbfe;">🌙 Нерабочее время (смена 06:00–18:00) · Шаманов: <b>${rs.activeWorkers} / ${rs.maxWorkers}</b> · Днём скорость: <b>${Math.round(rs.rawSpeed * 100)}%</b></span>`;
    } else {
      hutMsg = `<span style="color:#86efac;">✅ Домов Шамана: <b>${rs.builtCount}</b> · Активных шаманов: <b>${rs.activeWorkers} / ${rs.maxWorkers}</b> · Скорость науки: <b>${Math.round(rs.speed * 100)}%</b></span>`;
    }

    let activeHtml = '';
    if (activeTech) {
      const remHours = Math.max(0, activeTech.durationHours - state.research.progressHours);
      const etaTxt = rs.rawSpeed <= 0
        ? 'на паузе (нет шаманов)'
        : !rs.isWorkTime
          ? `продолжат в 06:00 (~${(remHours / rs.rawSpeed).toFixed(1)} раб.ч)`
          : `осталось ~${(remHours / rs.speed).toFixed(1)} ч`;
      activeHtml = `
        <div class="tech-status-top" style="margin-top:4px;">
          <span>Сейчас изучаем (1 слот): <b>${activeTech.icon} ${activeTech.name}</b> — <b>${activePct}%</b> (${etaTxt})</span>
          <button id="btn-tech-cancel" class="sp-btn" style="border-color:#ef4444; color:#fca5a5;" title="Прогресс сбросится, но повторно платить за эту технологию не придётся">Отменить (оплата сохранится)</button>
        </div>
        <div class="tech-prog-track"><div class="tech-prog-fill" style="width:${activePct}%"></div></div>
      `;
    }
    statusBox.innerHTML = `<div class="tech-status-top">${hutMsg}</div>${activeHtml}`;
    const cancelBtn = document.getElementById('btn-tech-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        S.cancelResearch(state);
        renderTechModal();
        updateUI();
      });
    }

    const techs = C.TECHS || [];
    const tabs = C.TECH_TABS || [{ id: 'all', icon: '🔮', name: 'Все технологии' }];
    if (!tabs.some(tb => tb.id === uiState.activeTechTab)) uiState.activeTechTab = tabs[0].id;

    // 3 вкладки в стиле Frostpunk (с прогрессом демо по каждой ветке и индикатором активного исследования)
    const tabsBox = document.getElementById('tech-tabs');
    if (tabsBox) {
      tabsBox.innerHTML = tabs.map(tb => {
        const tabDemoTechs = techs.filter(t => t.tab === tb.id && !t.comingSoon && !t.demoLocked);
        const tabAllCount = techs.filter(t => t.tab === tb.id).length;
        const doneCnt = tabDemoTechs.filter(t => state.research.completed.has(t.id)).length;
        const hasActive = Boolean(activeTech && activeTech.tab === tb.id);
        return `
          <button class="tech-tab ${uiState.activeTechTab === tb.id ? 'active' : ''}" data-tech-tab="${tb.id}" title="В демо: ${doneCnt}/${tabDemoTechs.length} · Всего в ветке: ${tabAllCount}">
            <span>${tb.icon} ${tb.name}</span>
            <span class="tech-tab-count">${hasActive ? '🔮 ' : ''}${doneCnt}/${tabDemoTechs.length} <small style="opacity:0.65;">(${tabAllCount})</small></span>
          </button>
        `;
      }).join('');
      tabsBox.querySelectorAll('[data-tech-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          uiState.activeTechTab = btn.dataset.techTab;
          renderTechModal();
        });
      });
    }

    const activeTabObj = tabs.find(tb => tb.id === uiState.activeTechTab) || tabs[0];
    const colCount = activeTabObj.cols || 4;
    const colIndices = Array.from({ length: colCount }, (_, i) => i);
    const tabTechs = techs.filter(t => !t.tab || t.tab === uiState.activeTechTab);
    const tierConfigs = (C.TECH_TIERS && C.TECH_TIERS.length)
      ? C.TECH_TIERS
      : [{ tier: 0, name: 'Уровень 0', unlockedByDefault: true }];

    // Если ничего не выбрано или выбранный узел с другой вкладки — подставляем активный или первый узел вкладки
    const validSelected = uiState.selectedTechId && (
      tabTechs.some(t => t.id === uiState.selectedTechId) ||
      tierConfigs.some(tr => tr.unlockTech && tr.unlockTech.id === uiState.selectedTechId)
    );
    if (!validSelected) {
      if (activeTech && (!activeTech.tab || activeTech.tab === uiState.activeTechTab)) {
        uiState.selectedTechId = activeTech.id;
      } else if (tabTechs.length > 0) {
        uiState.selectedTechId = tabTechs[0].id;
      }
    }

    const colTitlesMap = {
      pyramid:   ['Энергия и Ядро', 'Вода и Поток', 'Щиты и Защита', 'Алтари и Ритуалы'],
      resources: ['Дерево', 'Копал и Шахты', 'Поля и Еда', 'Кухня · Обсидиан · Големы'],
      world:     ['Врата и Материк', 'Быт и Медицина', 'Пленники и Порядок', 'Охота и Племена']
    };
    const colTitles = colTitlesMap[uiState.activeTechTab] || ['Ветка 1', 'Ветка 2', 'Ветка 3', 'Ветка 4'];
    const romanTier = ['0', 'I', 'II', 'III', 'IV', 'V'];
    const shortTierName = ['Глифы', 'Скрижали', 'Кодекс', 'Зодчие', 'Обсидиан', 'Предтечи'];

    let demoBannerShown = false;
    const headerRowHtml = `
      <div class="tech-col-headers">
        <div>Тиры</div>
        ${colIndices.map(ci => `<div>${colTitles[ci] || ('Ветка ' + (ci + 1))}</div>`).join('')}
      </div>
    `;

    const rowsHtml = tierConfigs.map(tr => {
      const tier = tr.tier;
      const isDemoTierLocked = Boolean(tr.demoLocked);
      const tierOpen = !isDemoTierLocked && S.isTierUnlocked(state, tier);
      const items = tabTechs.filter(t => (t.tier != null ? t.tier : 0) === tier);

      let bannerHtml = '';
      if (isDemoTierLocked && !demoBannerShown) {
        demoBannerShown = true;
        bannerHtml = `
          <div class="demo-wall-banner" style="position:relative; z-index:2; margin:8px 4px;">
            🔒 ГРАНИЦА ДЕМО-ВЕРСИИ · Тиры II–V откроются в полной версии They Will Descend
            <small>Кликай на любые узлы ниже, чтобы посмотреть будущие ветки — от Обсидиановых Големов до Купола Атлантиды</small>
          </div>
        `;
      }

      // Левая ячейка Тира на рельсе (как во Frostpunk: 0 -> I -> II -> III -> IV -> V)
      const ut = tr.unlockTech;
      let railCls = tierOpen ? 'open' : (isDemoTierLocked ? 'demo-locked' : '');
      let railStatus = tierOpen ? '<span style="color:#86efac;">🔓 Открыт</span>' : '<span style="color:#d8b4fe;">🔒 Полная</span>';
      let railClickAttr = '';
      if (ut) {
        const utActive = state.research.activeId === ut.id;
        const utCheck = S.canStartResearch(state, ut.id);
        const utSel = uiState.selectedTechId === ut.id;
        if (!tierOpen && !isDemoTierLocked) {
          if (utActive) {
            railCls = 'active';
            railStatus = `<span style="color:#5eead4;">🔮 ${activePct}%</span>`;
          } else if (utCheck.ok) {
            railCls = 'can-unlock';
            railStatus = `<span style="color:#fde68a;">🔓 Открыть</span>`;
          } else {
            railStatus = `<span style="color:#a8a29e;">🔒 ${formatTechCost(ut.cost)}</span>`;
          }
        }
        if (utSel) railCls += ' selected';
        railClickAttr = `data-select-tech="${ut.id}"`;
      }

      const railHtml = `
        <div class="tier-rail-node ${railCls}" data-rail-tier="${tier}" ${railClickAttr} title="${tr.name}">
          <div class="tier-rail-num">ТИР ${romanTier[tier] || tier}</div>
          <div class="tier-rail-name">${shortTierName[tier] || ''}</div>
          <div class="tier-rail-status">${railStatus}</div>
        </div>
      `;

      // 4 компактных узла-ноды на строке Тира
      const nodesHtml = colIndices.map(colIdx => {
        const t = items.find(x => (x.col != null ? x.col : 0) === colIdx);
        if (!t) return '<div class="tech-node-empty"></div>';

        const isDemoLocked = Boolean(t.demoLocked || isDemoTierLocked);
        const done = state.research.completed.has(t.id);
        const isActive = state.research.activeId === t.id;
        const paid = S.isTechPaid(state, t.id);
        const check = S.canStartResearch(state, t.id);
        const prereqs = t.prereqs || [];
        const prereqMissing = !tierOpen || prereqs.some(reqId => !state.research.completed.has(reqId));
        const isSel = uiState.selectedTechId === t.id;

        let nodeCls = isDemoLocked ? 'demo-locked'
          : t.comingSoon ? 'soon'
          : done ? 'done'
          : isActive ? 'active'
          : check.ok ? 'avail'
          : prereqMissing ? 'locked' : '';
        if (t.isMystery && !done) nodeCls += ' mystery';
        if (isSel) nodeCls += ' selected';

        const savedHrs = (!isActive && !done && state.research.progressMap) ? (state.research.progressMap[t.id] || 0) : 0;
        const savedPct = savedHrs > 0 ? Math.min(99, Math.floor((savedHrs / Math.max(0.1, t.durationHours)) * 100)) : 0;
        const rightTag = isDemoLocked ? '🔒'
          : t.comingSoon ? '⏳'
          : done ? '✅'
          : isActive ? `🔮${activePct}%`
          : savedPct > 0 ? `⏸${savedPct}%`
          : t.isMystery ? '✦'
          : paid ? '💰'
          : `⏱${t.durationHours}ч`;
        const leftTag = isDemoLocked ? 'Полная версия'
          : t.comingSoon ? 'Скоро в демо'
          : done ? (t.isMystery ? 'Открыто: ???' : 'Изучено')
          : (t.isMystery && prereqMissing) ? 'Тайный глиф'
          : savedPct > 0 ? `Пауза · ${savedPct}%`
          : paid ? 'Оплачено'
          : formatTechCost(t.cost);

        return `
          <div class="tech-node ${nodeCls}" data-node-id="${t.id}" data-select-tech="${t.id}" title="${t.name} — клик: детали, двойной клик: изучить">
            <div class="tech-node-top">
              <span class="tech-node-ico">${t.icon}</span>
              <span>${t.name}</span>
            </div>
            <div class="tech-node-meta">
              <span>${leftTag}</span>
              <span style="font-weight:700; color:#e7e5e4;">${rightTag}</span>
            </div>
            ${(isActive || savedPct > 0) ? `<div class="tech-node-bar"><div class="tech-node-bar-fill" style="width:${isActive ? activePct : savedPct}%; ${isActive ? '' : 'background:#f59e0b;'}"></div></div>` : ''}
          </div>
        `;
      }).join('');

      const rowCls = isDemoTierLocked ? 'row-demo-locked' : (!tierOpen ? 'row-locked' : '');
      return `
        ${bannerHtml}
        <div class="tech-tier-row ${rowCls}">
          ${railHtml}
          ${nodesHtml}
        </div>
      `;
    }).join('');

    body.innerHTML = `<svg id="tech-lines-svg" class="tech-lines-svg"></svg>${headerRowHtml}${rowsHtml}`;

    // Клик по узлу или Тиру выбирает его в правой панели; двойной клик сразу запускает изучение
    body.querySelectorAll('[data-select-tech]').forEach(el => {
      el.addEventListener('click', () => {
        uiState.selectedTechId = el.dataset.selectTech;
        renderTechModal();
      });
      el.addEventListener('dblclick', () => {
        const tid = el.dataset.selectTech;
        const res = S.startResearch(state, tid);
        if (!res.ok) showToast(res.reason);
        renderTechModal();
        renderInspector();
        updateUI();
      });
    });

    // Отрисовка SVG-ветвей (родитель -> потомок + вертикальная рельса Тиров) после layout
    requestAnimationFrame(() => drawTechTreeLines(body, tabTechs, tierConfigs));

    // Правая панель деталей выбранного узла / Тира
    renderTechDetailPane(rs, activePct);
  }

  function drawTechTreeLines(board, tabTechs, tierConfigs) {
    const svg = document.getElementById('tech-lines-svg');
    if (!svg || !board) return;
    const bRect = board.getBoundingClientRect();
    if (bRect.width < 10 || bRect.height < 10) return;

    svg.setAttribute('viewBox', `0 0 ${bRect.width} ${bRect.height}`);
    svg.setAttribute('width', String(bRect.width));
    svg.setAttribute('height', String(bRect.height));

    const parts = [];
    function relBox(el) {
      const r = el.getBoundingClientRect();
      return {
        x: r.left - bRect.left,
        y: r.top - bRect.top,
        w: r.width,
        h: r.height,
        cx: r.left - bRect.left + r.width / 2,
        top: r.top - bRect.top,
        bottom: r.top - bRect.top + r.height
      };
    }

    // 1. Вертикальная рельса Тиров слева (0 -> I -> II -> III -> IV -> V)
    for (let i = 0; i < tierConfigs.length - 1; i++) {
      const elA = board.querySelector(`[data-rail-tier="${tierConfigs[i].tier}"]`);
      const elB = board.querySelector(`[data-rail-tier="${tierConfigs[i + 1].tier}"]`);
      if (!elA || !elB) continue;
      const a = relBox(elA), b = relBox(elB);
      const demo = Boolean(tierConfigs[i + 1].demoLocked);
      const openB = !demo && S.isTierUnlocked(state, tierConfigs[i + 1].tier);
      const stroke = openB ? '#22c55e' : (demo ? 'rgba(168, 85, 247, 0.45)' : '#f59e0b');
      const dash = demo ? 'stroke-dasharray="4 4"' : '';
      parts.push(`<line x1="${a.cx}" y1="${a.bottom}" x2="${b.cx}" y2="${b.top}" stroke="${stroke}" stroke-width="2.5" ${dash} />`);
    }

    // 2. Ветви-линии между технологиями (родитель -> потомок)
    for (const t of tabTechs) {
      if (!t.prereqs || t.prereqs.length === 0) continue;
      const childEl = board.querySelector(`[data-node-id="${t.id}"]`);
      if (!childEl) continue;
      const cb = relBox(childEl);

      for (const reqId of t.prereqs) {
        const parentEl = board.querySelector(`[data-node-id="${reqId}"]`);
        if (!parentEl) continue;
        const pb = relBox(parentEl);

        const parentDone = state.research.completed.has(reqId);
        const childDone = state.research.completed.has(t.id);
        const isDemo = Boolean(t.demoLocked);

        const stroke = childDone ? '#22c55e'
          : parentDone && !isDemo ? '#2dd4bf'
          : isDemo ? 'rgba(168, 85, 247, 0.42)'
          : '#57534e';
        const sw = (childDone || (parentDone && !isDemo)) ? 2.6 : 1.8;
        const dash = isDemo ? 'stroke-dasharray="5 4"' : '';

        const x1 = pb.cx, y1 = pb.bottom;
        const x2 = cb.cx, y2 = cb.top;
        let d;
        if (Math.abs(x1 - x2) < 3) {
          d = `M ${x1} ${y1} L ${x2} ${y2}`;
        } else {
          const midY = (y1 + y2) / 2;
          d = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
        }
        parts.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" ${dash} />`);
        parts.push(`<circle cx="${x1}" cy="${y1}" r="3" fill="${stroke}" />`);
        parts.push(`<circle cx="${x2}" cy="${y2}" r="3" fill="${stroke}" />`);
      }
    }

    svg.innerHTML = parts.join('');
  }

  function renderTechDetailPane(rs, activePct) {
    const pane = document.getElementById('tech-detail-pane');
    if (!pane) return;
    const C = window.TWD_CONFIG;
    const t = uiState.selectedTechId ? S.getTech(uiState.selectedTechId) : null;
    if (!t) {
      pane.innerHTML = '<div class="td-desc" style="color:#a8a29e;">Кликни по любому узлу дерева или Тиру слева, чтобы увидеть описание и начать расшифровку.</div>';
      return;
    }

    const tierObj = t.isTierUnlock
      ? (C.TECH_TIERS || []).find(tr => tr.tier === t.unlocksTier)
      : (C.TECH_TIERS || []).find(tr => tr.tier === (t.tier != null ? t.tier : 0));
    const isDemoLocked = Boolean(t.demoLocked || (tierObj && tierObj.demoLocked));
    const done = state.research.completed.has(t.id) || (t.isTierUnlock && S.isTierUnlocked(state, t.unlocksTier));
    const isActive = state.research.activeId === t.id;
    const paid = S.isTechPaid(state, t.id);
    const check = S.canStartResearch(state, t.id);

    const prereqsMet = (t.prereqs || []).every(reqId => state.research.completed.has(reqId));
    const displayDesc = (t.isMystery && !prereqsMet && t.lockedDesc) ? t.lockedDesc : t.desc;
    const unlockNames = (t.unlocks || []).map(bid => (C.BUILDINGS[bid] ? C.BUILDINGS[bid].name : bid)).join(', ');
    const unlockBlock = (t.isMystery && !prereqsMet)
      ? `<div><span style="color:#a8a29e;">Назначение:</span><br/><b style="color:#00f5d4; letter-spacing:1.5px;">??? (Неизвестно)</b></div>`
      : unlockNames
        ? `<div><span style="color:#a8a29e;">Открывает:</span><br/><b style="color:#99f6e4;">${unlockNames}</b></div>`
        : (t.effectLabel ? `<div><span style="color:#a8a29e;">Эффект:</span><br/><b style="color:#99f6e4;">${t.effectLabel}</b></div>` : '');

    // Требования (Тир + родительские узлы)
    const reqLines = [];
    if (isDemoLocked) {
      reqLines.push('<div class="td-req-no">🔒 Только в полной версии They Will Descend (демо ограничено Тиром I)</div>');
    } else if (t.isTierUnlock) {
      const prevOpen = S.isTierUnlocked(state, t.unlocksTier - 1);
      reqLines.push(`<div class="${prevOpen ? 'td-req-ok' : 'td-req-no'}">${prevOpen ? '✓' : '✕'} Открыт предыдущий Тир</div>`);
    } else {
      const reqTier = t.tier != null ? t.tier : 0;
      if (reqTier > 0) {
        const tOpen = S.isTierUnlocked(state, reqTier);
        reqLines.push(`<div class="${tOpen ? 'td-req-ok' : 'td-req-no'}">${tOpen ? '✓' : '✕'} Открыт Тир ${reqTier}</div>`);
      }
      for (const reqId of (t.prereqs || [])) {
        const pObj = S.getTech(reqId);
        const met = state.research.completed.has(reqId);
        reqLines.push(`<div class="${met ? 'td-req-ok' : 'td-req-no'}">${met ? '✓' : '✕'} Ветка сверху: «${pObj ? pObj.name : reqId}»</div>`);
      }
    }
    if (!isDemoLocked && !t.comingSoon) {
      const hutOk = rs.builtCount > 0;
      reqLines.push(`<div class="${hutOk ? 'td-req-ok' : 'td-req-no'}">${hutOk ? '✓' : '✕'} Построен Дом Шамана</div>`);
    }

    let actionBtnHtml = '';
    if (isDemoLocked) {
      actionBtnHtml = '<button class="td-btn" disabled>🔒 Доступно в полной версии</button>';
    } else if (t.comingSoon) {
      actionBtnHtml = '<button class="td-btn" disabled>⏳ Скоро добавим в демо</button>';
    } else if (done) {
      actionBtnHtml = '<button class="td-btn" disabled style="border-color:#22c55e; color:#86efac;">✅ Уже расшифровано</button>';
    } else if (isActive) {
      actionBtnHtml = `
        <div class="tech-prog-track"><div class="tech-prog-fill" style="width:${activePct}%"></div></div>
        <div style="font-size:11px; color:#99f6e4; text-align:center;">Прогресс: <b>${activePct}%</b> ${rs.rawSpeed <= 0 ? '(нет шаманов ⏸)' : (!rs.isWorkTime ? '(ждёт 06:00 🌙)' : '')}</div>
        <button id="td-btn-cancel" class="td-btn danger">⏸ Приостановить (прогресс и оплата сохранятся)</button>
      `;
    } else {
      const savedHrs = (state.research.progressMap && state.research.progressMap[t.id]) || 0;
      const savedPct = savedHrs > 0 ? Math.min(99, Math.floor((savedHrs / Math.max(0.1, t.durationHours)) * 100)) : 0;
      const lbl = check.ok
        ? (savedPct > 0
            ? `▶ Продолжить с ${savedPct}%`
            : (state.research.activeId
                ? (paid ? '🔄 Переключиться (оплачено)' : '🔄 Переключиться на это')
                : (paid ? '🔮 Изучить (уже оплачено)' : '🔮 Начать расшифровку')))
        : check.reason;
      actionBtnHtml = `
        ${savedPct > 0 ? `<div class="tech-prog-track" style="margin-bottom:4px;"><div class="tech-prog-fill" style="width:${savedPct}%; background:#f59e0b;"></div></div><div style="font-size:11px; color:#fde68a; text-align:center; margin-bottom:4px;">⏸ Сохранено: <b>${savedPct}%</b></div>` : ''}
        <button id="td-btn-start" class="td-btn" ${check.ok ? '' : 'disabled'}>${lbl}</button>
      `;
    }

    const etaLine = (!isDemoLocked && !t.comingSoon && !done && rs.rawSpeed > 0)
      ? `<div style="font-size:11px; color:#a8a29e;">При ${rs.activeWorkers} шаманах (${Math.round(rs.rawSpeed * 100)}%): ~<b>${(t.durationHours / rs.rawSpeed).toFixed(1)} раб.ч</b></div>`
      : '';

    pane.innerHTML = `
      <div class="td-head">
        <div class="td-ico">${t.icon}</div>
        <div>
          <div class="td-title">${t.name}</div>
          <div class="td-tier">${tierObj ? tierObj.name : ''}</div>
        </div>
      </div>
      <div class="td-desc">${displayDesc}</div>
      ${unlockBlock ? `<div class="td-box">${unlockBlock}</div>` : ''}
      <div class="td-box">
        <div style="display:flex; justify-content:space-between;">
          <span style="color:#a8a29e;">Стоимость:</span>
          <b>${done ? '—' : (paid ? '<span class="tech-paid-tag">✅ Оплачено</span>' : formatTechCost(t.cost))}</b>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span style="color:#a8a29e;">Базовое время:</span>
          <b>⏱ ${t.durationHours} раб.ч</b>
        </div>
        ${etaLine}
      </div>
      ${reqLines.length ? `<div class="td-box"><div style="color:#a8a29e; font-weight:700;">Условия:</div>${reqLines.join('')}</div>` : ''}
      <div style="margin-top:auto; display:flex; flex-direction:column; gap:7px;">
        ${actionBtnHtml}
      </div>
    `;

    const startBtn = document.getElementById('td-btn-start');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        const res = S.startResearch(state, t.id);
        if (!res.ok) showToast(res.reason);
        renderTechModal();
        renderInspector();
        updateUI();
      });
    }
    const cancelBtn = document.getElementById('td-btn-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        S.cancelResearch(state);
        renderTechModal();
        updateUI();
      });
    }
  }

  // Модалка Скрижали Истории текущей партии (принятые законы + активные квесты)
  let _pausedBeforeChronicle = false;
  function openChronicleModal() {
    const modal = document.getElementById('chronicle-modal');
    if (!modal) return;
    _pausedBeforeChronicle = state.paused;
    state.paused = true;
    syncSpeedButtons();

    const body = document.getElementById('chronicle-modal-body');
    const laws = state.chronicleLaws || [];
    const quests = window.TWDNarrative ? window.TWDNarrative.getActiveQuestsView(state) : [];

    let html = `<div class="insp-label" style="font-weight:700; color:#fde68a; margin-bottom:8px;">⚖️ Принятые эдикты и шрамы (${laws.length})</div>`;
    if (laws.length === 0) {
      html += `<div style="font-size:12.5px; color:#a8a29e; padding:10px 12px; background:#241f1c; border-radius:6px; margin-bottom:14px;">
        Племя ещё не выбило ни одного закона на Скрижали. Решения будут появляться сами по ходу кризисов и диалогов (можно также нажать «📜 Диалог» в панели «⚙ Баланс»).
      </div>`;
    } else {
      html += laws.map(l => `
        <div class="chronicle-law-item">
          <div class="chronicle-law-title">📜 ${l.label} <span style="font-weight:400; color:#a8a29e; font-size:11px;">· ${l.title}</span></div>
          <div class="chronicle-law-desc">${l.desc}</div>
        </div>
      `).join('');
    }

    html += `<div class="insp-label" style="font-weight:700; color:#5eead4; margin:14px 0 8px;">📌 Активные задания и обещания (${quests.length})</div>`;
    if (quests.length === 0) {
      html += `<div style="font-size:12px; color:#a8a29e;">Сейчас нет активных обещаний.</div>`;
    } else {
      html += quests.map(q => `
        <div class="chronicle-law-item" style="border-left-color:${q.speakerColor};">
          <div class="chronicle-law-title">${q.speakerIcon} ${q.title} <span style="float:right; color:#fca5a5;">${q.totalHours > 0 ? '⏳ ' + Math.max(0, Math.ceil(q.remainingHours)) + 'ч' : '✦ Сюжет'}</span></div>
          <div class="chronicle-law-desc">${q.goalText} — <b>${q.progressLabel}</b></div>
        </div>
      `).join('');
    }

    body.innerHTML = html;
    modal.classList.remove('hidden');
  }

  function closeChronicleModal() {
    const modal = document.getElementById('chronicle-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    if (!uiState.buildMenuOpen) {
      state.paused = _pausedBeforeChronicle;
      if (!state.paused && state.speed === 0) state.speed = 1;
      syncSpeedButtons();
    }
    updateUI();
  }

  const btnChrClose = document.getElementById('btn-chronicle-close');
  if (btnChrClose) btnChrClose.addEventListener('click', () => closeChronicleModal());
  const chrModalEl = document.getElementById('chronicle-modal');
  if (chrModalEl) chrModalEl.addEventListener('click', e => { if (e.target === chrModalEl) closeChronicleModal(); });

  const btnTechClose = document.getElementById('btn-tech-close');
  if (btnTechClose) btnTechClose.addEventListener('click', () => closeTechModal());
  const techModalEl = document.getElementById('tech-modal');
  if (techModalEl) {
    techModalEl.addEventListener('click', (e) => {
      if (e.target === techModalEl) closeTechModal();
    });
  }

  // Диалоги событий (змея, «шёпот Врат» и дилемма жертвоприношения)
  let _pausedBeforeEvent = false;
  let _eventModalMode = null; // 'active' | 'sacrifice'

  function closeEventModal(clearActive = true) {
    document.getElementById('event-modal').classList.add('hidden');
    if (clearActive && _eventModalMode === 'active') {
      state.activeEvent = null;
      S.promotePendingStory(state);
    }
    _eventModalMode = null;
    if (!uiState.buildTool) {
      state.paused = _pausedBeforeEvent;
      syncSpeedButtons();
    }
    renderInspector();
    updateUI();
  }

  function openActiveEventModal() {
    const ev = state.activeEvent;
    if (!ev) return;
    _pausedBeforeEvent = state.paused;
    _eventModalMode = 'active';
    state.paused = true;
    syncSpeedButtons();
    const txtEl = document.getElementById('event-text');
    document.getElementById('event-title').textContent = ev.title;
    const box = document.getElementById('event-choices');
    box.innerHTML = '';

    if (ev.kind === 'dialogue' && ev.scene && window.TWDNarrative) {
      const sc = ev.scene;
      const speakers = window.TWDNarrative.SPEAKERS;
      txtEl.innerHTML = `<div class="dlg-thread">${sc.dialogue.map(line => {
        const sp = speakers[line.speaker] || speakers.kana;
        return `<div class="dlg-line" style="border-left-color:${sp.color};">
          <div class="dlg-head" style="color:${sp.color};">${sp.icon} ${sp.name} <span class="dlg-role">· ${sp.role}</span></div>
          <div class="dlg-body">«${line.text}»</div>
        </div>`;
      }).join('')}</div>`;
      for (const ch of sc.choices) {
        const btn = document.createElement('button');
        btn.className = 'action-btn cyan-btn';
        btn.innerHTML = `<b>${ch.label}</b><br/><small>${ch.desc}</small>`;
        btn.addEventListener('click', () => {
          window.TWDNarrative.applySceneChoice(state, sc, ch, S);
          renderChronicleLawsStrip();
          renderQuestTracker();
    if (state.techNotice) {
      showTechToast(state.techNotice);
      state.techNotice = null;
    }
          closeEventModal(true);
        });
        box.appendChild(btn);
      }
    } else if (ev.kind === 'story' || ev.kind === 'intro') {
      txtEl.textContent = ev.text || '';
      const btnOk = document.createElement('button');
      btnOk.className = 'action-btn cyan-btn';
      btnOk.style.textAlign = 'center';
      btnOk.innerHTML = `<b>${ev.cta || 'Продолжить'}</b>`;
      btnOk.addEventListener('click', () => {
        if (ev.kind === 'intro') _pausedBeforeEvent = false;
        closeEventModal(true);
      });
      box.appendChild(btnOk);
    } else if (ev.kind === 'chronicle' && Array.isArray(ev.choices)) {
      txtEl.textContent = ev.text || '';
      for (const ch of ev.choices) {
        const btn = document.createElement('button');
        btn.className = 'action-btn cyan-btn';
        btn.innerHTML = `<b>${ch.label}</b><br/><small>${ch.desc}</small>`;
        btn.addEventListener('click', () => {
          S.applyChronicleChoice(state, ev.chronicleId, ev.title, ch);
          renderChronicleLawsStrip();
          closeEventModal(true);
        });
        box.appendChild(btn);
      }
    } else {
      txtEl.textContent = ev.text || '';
      const btnRest = document.createElement('button');
      btnRest.className = 'action-btn cyan-btn';
      btnRest.innerHTML = '<b>Дать ему отлежаться</b><br/><small>Житель не работает ~14 часов, потом вернётся в строй</small>';
      btnRest.addEventListener('click', () => { closeEventModal(true); });
      box.appendChild(btnRest);

      const btnFeed = document.createElement('button');
      btnFeed.className = 'action-btn cyan-btn';
      btnFeed.disabled = state.res.rations < 2;
      btnFeed.innerHTML = '<b>Выдать 2 пайка и отвар (🍞 2)</b><br/><small>Выздоровеет вдвое быстрее (+3 Довольства)</small>';
      btnFeed.addEventListener('click', () => {
        if (state.res.rations >= 2) {
          state.res.rations -= 2;
          state.morale = Math.min(100, state.morale + 3);
          const c = state.citizens.find(x => x.id === ev.citizenId);
          if (c) c.sickTimer = Math.max(0, c.sickTimer * 0.45);
          S.addLog(state, 'Пострадавшему от укуса выдали пайки — скоро вернётся к работе.', 'good');
        }
        closeEventModal(true);
      });
      box.appendChild(btnFeed);
    }

    document.getElementById('event-modal').classList.remove('hidden');
  }

  function openSacrificeModal() {
    if (state.gameOver || state.victory || state.atlasCutscene.active) return;
    if (!state.citizens.some(c => !c.isChild)) {
      showToast('Нет взрослых паломников для ритуала!');
      return;
    }
    const C = window.TWD_CONFIG;
    const modes = C.SACRIFICE_MODES || {
      volunteer: { favorGain: 26, moraleDrop: 10 },
      forced: { favorGain: 42, moraleDrop: 24 }
    };
    _pausedBeforeEvent = state.paused;
    _eventModalMode = 'sacrifice';
    state.paused = true;
    syncSpeedButtons();

    document.getElementById('event-title').textContent = '🩸 Ритуал человеческой жертвы';
    document.getElementById('event-text').textContent = 'Вершина Пирамиды требует живой крови, чтобы умерить гнев богов. Как именно выбрать того, кто поднимется по ступеням?';
    const box = document.getElementById('event-choices');
    box.innerHTML = '';

    const btnVol = document.createElement('button');
    btnVol.className = 'action-btn cyan-btn';
    btnVol.innerHTML = `<b>🙏 Призвать добровольца (-1 рабочий)</b><br/><small>Милость +${modes.volunteer.favorGain} · Довольство -${modes.volunteer.moraleDrop} · мягче удар по племени</small>`;
    btnVol.addEventListener('click', () => {
      S.performHumanSacrifice(state, 'volunteer');
      closeEventModal(false);
    });
    box.appendChild(btnVol);

    const btnForce = document.createElement('button');
    btnForce.className = 'action-btn danger-btn';
    btnForce.innerHTML = `<b>🩸 Назначить силой (-1 рабочий)</b><br/><small>Милость +${modes.forced.favorGain} · Довольство -${modes.forced.moraleDrop} · экстренный стоп-кран в разгар катастрофы</small>`;
    btnForce.addEventListener('click', () => {
      S.performHumanSacrifice(state, 'forced');
      closeEventModal(false);
    });
    box.appendChild(btnForce);

    const btnCancel = document.createElement('button');
    btnCancel.className = 'mini-btn';
    btnCancel.style.padding = '7px';
    btnCancel.textContent = 'Отмена — пока без жертв';
    btnCancel.addEventListener('click', () => { closeEventModal(false); });
    box.appendChild(btnCancel);

    document.getElementById('event-modal').classList.remove('hidden');
  }

  const hudWheelBtn = document.getElementById('hud-wheel-btn');
  if (hudWheelBtn) {
    hudWheelBtn.addEventListener('click', () => {
      if (uiState.buildTool) setBuildTool(null);
      uiState.selectedPyramid = true;
      uiState.selectedBuildingId = null;
      uiState.selectedPileId = null;
      uiState.selectedFeatureId = null;
      renderInspector();
    });
  }

  const eventAlertBtn = document.getElementById('event-alert-btn');
  if (eventAlertBtn) {
    eventAlertBtn.addEventListener('click', () => { openActiveEventModal(); });
  }

  document.getElementById('btn-debug-toggle').addEventListener('click', () => document.getElementById('debug-panel').classList.toggle('hidden'));
  const btnCheatToggle = document.getElementById('btn-cheat-toggle');
  if (btnCheatToggle) {
    btnCheatToggle.addEventListener('click', () => document.getElementById('cheat-panel').classList.toggle('hidden'));
  }
  const btnCheatUnlock = document.getElementById('cheat-unlock-all');
  if (btnCheatUnlock) {
    btnCheatUnlock.addEventListener('click', () => {
      S.unlockAllTechs(state);
      showToast('🔓 Все технологии и здания (Тиры 0–V) открыты!');
      updateUI();
    });
  }
  const btnCheatFree = document.getElementById('cheat-free-build');
  if (btnCheatFree) {
    btnCheatFree.addEventListener('click', () => {
      state.cheatFreeBuild = !state.cheatFreeBuild;
      btnCheatFree.textContent = `💎 Бесплатная стройка: ${state.cheatFreeBuild ? 'ВКЛ ✅' : 'ВЫКЛ'}`;
      btnCheatFree.style.borderColor = state.cheatFreeBuild ? '#22c55e' : '';
      showToast(state.cheatFreeBuild ? '💎 Всё строительство и апгрейды теперь бесплатны!' : '💎 Бесплатная стройка выключена');
      updateUI();
    });
  }
  const btnCheatInst = document.getElementById('cheat-instant-build');
  if (btnCheatInst) {
    btnCheatInst.addEventListener('click', () => {
      state.cheatInstantBuild = !state.cheatInstantBuild;
      btnCheatInst.textContent = `⚡ Мгновенная стройка: ${state.cheatInstantBuild ? 'ВКЛ ✅' : 'ВЫКЛ'}`;
      btnCheatInst.style.borderColor = state.cheatInstantBuild ? '#22c55e' : '';
      // Сразу достраиваем уже стоящие стройки
      if (state.cheatInstantBuild) {
        for (const b of state.buildings) { if (b.constructing) { b.constructing = false; b.buildProgress = 1; } }
        for (const seg of state.buildingSegs.values()) state.builtSegs.add(seg.key);
        state.buildingSegs.clear();
        S.refreshWater(state);
      }
      showToast(state.cheatInstantBuild ? '⚡ Мгновенная стройка включена!' : '⚡ Мгновенная стройка выключена');
      updateUI();
    });
  }
  const btnCheatRes = document.getElementById('cheat-all-res');
  if (btnCheatRes) {
    btnCheatRes.addEventListener('click', () => {
      state.res.wood += 500; state.res.foodRaw += 500; state.res.rations += 500;
      state.res.copal += 500; state.res.crystals += 20;
      state.res.maxEnergy = Math.max(state.res.maxEnergy, 1000);
      state.res.energy = state.res.maxEnergy;
      state.favor = 100; state.morale = 100;
      showToast('📦 +500 всех ресурсов, полная энергия, 100% Милость и Мораль!');
      updateUI();
    });
  }
  const btnCheatWater = document.getElementById('cheat-max-water');
  if (btnCheatWater) {
    btnCheatWater.addEventListener('click', () => {
      S.unlockAllTechs(state);
      state.waterLevel = 4;
      S.refreshWater(state);
      M.initCellTemps(state);
      showToast('💧 Вода поднята до максимума (Ур. 4) — кольца залиты!');
      updateUI();
    });
  }
  const btnCheatPop = document.getElementById('cheat-add-pop');
  if (btnCheatPop) {
    btnCheatPop.addEventListener('click', () => {
      const C = window.TWD_CONFIG;
      for (let i = 0; i < 15; i++) {
        const p = M.polar(56 + Math.random() * 24, Math.random() * 360);
        const fp = M.findFreePointNear(state, p.x, p.y);
        state.citizens.push({
          id: 'c-ch-' + (++state._nextId), x: fp.x, y: fp.y, tx: fp.x, ty: fp.y,
          isChild: false, growTimer: 0, hungerDays: 0, sickTimer: 0, rioting: false,
          assignedBuildingId: null, targetPileId: null, buildTargetId: null, buildSegKey: null,
          homeBuildingId: null, sleepingInside: false, sleepSpot: null,
          state: 'idle', carryType: null, workTimer: 0,
          speed: (C.CITIZEN_SPEED_MIN || 22) + Math.random() * 4,
          heatExposure: 0, sawmillCarry: 0, sawmillChopTimer: 0
        });
      }
      showToast('👥 +15 новых жителей прибыли к Пирамиде!');
      updateUI();
    });
  }
  function bindRange(id, labelId, getter, setter, fmt) {
    const inp = document.getElementById(id), lbl = document.getElementById(labelId);
    inp.value = getter(); lbl.textContent = fmt(getter());
    inp.addEventListener('input', () => { const v = Number(inp.value); setter(v); lbl.textContent = fmt(v); });
  }
  bindRange('dbg-daysec', 'dbg-daysec-val', () => window.TWD_CONFIG.SECONDS_PER_DAY, v => { window.TWD_CONFIG.SECONDS_PER_DAY = v; }, v => `${v}с`);
  bindRange('dbg-food', 'dbg-food-val', () => window.TWD_CONFIG.FOOD_PER_CITIZEN_PER_DAY, v => { window.TWD_CONFIG.FOOD_PER_CITIZEN_PER_DAY = v; }, v => `${v.toFixed(1)}`);
  bindRange('dbg-favor-decay', 'dbg-favor-decay-val', () => window.TWD_CONFIG.FAVOR_DECAY_PER_HOUR, v => { window.TWD_CONFIG.FAVOR_DECAY_PER_HOUR = v; }, v => `${v.toFixed(2)}/ч`);
  bindRange('dbg-rock', 'dbg-rock-val', () => window.TWD_CONFIG.BASE_ROCK_INTERVAL_SEC, v => { window.TWD_CONFIG.BASE_ROCK_INTERVAL_SEC = v; }, v => `${v.toFixed(1)}с`);
  const dbgRocks = document.getElementById('dbg-enable-rocks');
  if (dbgRocks) {
    dbgRocks.checked = window.TWD_CONFIG.ENABLE_ROCKS;
    dbgRocks.addEventListener('change', () => {
      window.TWD_CONFIG.ENABLE_ROCKS = dbgRocks.checked;
      if (!dbgRocks.checked) state.rocks.length = 0;
    });
  }
  const dbgSnakes = document.getElementById('dbg-enable-snakes');
  if (dbgSnakes) {
    dbgSnakes.checked = window.TWD_CONFIG.ENABLE_SNAKES;
    dbgSnakes.addEventListener('change', () => {
      window.TWD_CONFIG.ENABLE_SNAKES = dbgSnakes.checked;
      if (!dbgSnakes.checked) { state.activeEvent = null; document.getElementById('event-modal').classList.add('hidden'); updateUI(); }
    });
  }
  document.getElementById('dbg-give-res').addEventListener('click', () => { state.res.wood += 80; state.res.copal += 40; state.res.rations += 40; state.res.energy = state.res.maxEnergy; S.addLog(state, '[ДЕБАГ] Выданы ресурсы + полная Энергия.', 'info'); updateUI(); });
  document.getElementById('dbg-next-day').addEventListener('click', () => { state.day += 1; state.hour = 7; S.addLog(state, `[ДЕБАГ] Промотка до Дня ${state.day}.`, 'info'); updateUI(); });
  const dbgTechs = document.getElementById('dbg-unlock-techs');
  if (dbgTechs) dbgTechs.addEventListener('click', () => { S.unlockAllTechs(state); renderInspector(); updateUI(); });

  function renderChronicleLawsStrip() {
    const el = document.getElementById('chronicle-laws-strip');
    if (!el) return;
    const laws = state.chronicleLaws || [];
    el.innerHTML = laws.map(l => `<span title="${l.desc}" style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(217,119,6,0.2); border:1px solid rgba(245,158,11,0.5); color:#fde68a;">📜 ${l.label}</span>`).join('');
  }

  let _techToastTimer = null;
  function showTechToast(notice) {
    const el = document.getElementById('tech-toast');
    if (!el || !notice) return;
    document.getElementById('tech-toast-title').textContent = `🔮 Расшифровано: «${notice.name}»`;
    document.getElementById('tech-toast-sub').textContent = notice.extra || '';
    el.classList.add('visible');
    clearTimeout(_techToastTimer);
    _techToastTimer = setTimeout(() => el.classList.remove('visible'), 5200);
  }

  function renderQuestTracker() {
    const el = document.getElementById('quest-tracker');
    if (!el || !window.TWDNarrative) return;
    const quests = window.TWDNarrative.getActiveQuestsView(state);
    if (!quests.length) { el.innerHTML = ''; return; }
    el.innerHTML = quests.map(q => {
      const timeStr = q.totalHours > 0 ? `⏳ ${Math.max(0, Math.ceil(q.remainingHours))}ч` : '✦ Цель';
      return `<div class="quest-card" style="border-left-color:${q.speakerColor};">
        <div class="quest-head"><span>${q.speakerIcon} ${q.title}</span><span class="quest-timer">${timeStr}</span></div>
        <div class="quest-prog">${q.progressLabel}</div>
        <div class="quest-bar"><div class="quest-bar-fill" style="width:${q.pct}%;"></div></div>
      </div>`;
    }).join('');
  }

  const dbgNextScene = document.getElementById('dbg-next-scene');
  if (dbgNextScene) {
    dbgNextScene.addEventListener('click', () => {
      if (window.TWDNarrative && window.TWDNarrative.triggerNextSceneDebug(state, S)) {
        openActiveEventModal();
      } else {
        showToast('Все 14 сюжетных и кризисных сцен уже просмотрены!');
      }
    });
  }

  document.querySelectorAll('.dbg-w-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.weatherOverride = btn.dataset.w || null;
      document.querySelectorAll('.dbg-w-btn').forEach(b => b.classList.toggle('primary', b === btn));
      S.addLog(state, `[ТЕСТ] Погода: ${S.getCurrentEra(state).cataclysmLabel}.`, 'info');
      updateUI();
    });
  });

  resizeCanvas(); buildConstructionBar(); buildEraTimeline(); renderChronicleLawsStrip(); renderInspector(); updateUI();
  let lastTs = performance.now(), uiAccum = 0;
  function loop(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
    S.step(state, dt); R.render(ctx, state, uiState);
    uiAccum += dt; if (uiAccum >= 0.15) { uiAccum = 0; updateUI(); updateInspectorValues(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
