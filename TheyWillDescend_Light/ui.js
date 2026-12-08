// TWD Light v0.4 — Интерфейс, переключатель Глиф/Ровные, drag-рисование ручьёв, ручное назначение и баланс-дебаг
(function () {
  const M = window.TWDMap;
  const S = window.TWDSim;
  const R = window.TWDRenderer;

  let state = S.createInitialState('even');
  const uiState = {
    buildTool: null,
    pausedBeforeBuild: false,
    selectedPyramid: true,
    selectedBuildingId: null,
    selectedPileId: null,
    hoverPos: null,
    draggingStream: false,
    cam: { zoom: 1, x: 0, y: 0 },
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

  function setBuildTool(id) {
    const wasBuilding = uiState.buildTool !== null;
    const nextTool = id || null;
    uiState.buildTool = nextTool;

    if (!wasBuilding && nextTool) {
      uiState.pausedBeforeBuild = state.paused;
      state.paused = true;
      syncSpeedButtons();
    } else if (wasBuilding && !nextTool) {
      state.paused = uiState.pausedBeforeBuild;
      if (!state.paused && state.speed === 0) state.speed = 1;
      syncSpeedButtons();
    }

    if (nextTool) {
      uiState.selectedBuildingId = null;
      uiState.selectedPileId = null;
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

  function buildConstructionBar() {
    const bar = document.getElementById('build-bar');
    bar.innerHTML = '';
    const order = ['stream', 'delete_stream', 'hut', 'sawmill', 'copal_mine', 'farm', 'kitchen', 'bathhouse', 'altar', 'crystal_bank'];

    for (const id of order) {
      const def = window.TWD_CONFIG.BUILDINGS[id];
      const btn = document.createElement('button');
      btn.className = 'build-btn';
      btn.dataset.id = id;
      const costParts = [];
      if (def.cost.wood) costParts.push(`🪵${def.cost.wood}`);
      if (def.cost.copal) costParts.push(`🟡${def.cost.copal}`);
      if (def.cost.energy) costParts.push(`⚡${def.cost.energy}`);
      const sizeTxt = (def.isStream || def.isDeleteStream) ? '' : ` ${def.spanW}×${def.spanH}`;

      btn.innerHTML = `
        <div class="b-name">${def.isStream ? '💧 ' : def.isDeleteStream ? '🧹 ' : ''}${def.short}${def.needsWater ? ' 💧' : ''}</div>
        <div class="b-cost">${costParts.length ? costParts.join(' ') : '+1🪵'}${sizeTxt}</div>
      `;
      btn.title = def.desc;
      btn.addEventListener('click', () => {
        setBuildTool(uiState.buildTool === id ? null : id);
      });
      bar.appendChild(btn);
    }

    const sep = document.createElement('div');
    sep.className = 'build-sep';
    bar.appendChild(sep);

    const atlasDef = window.TWD_CONFIG.BUILDINGS.atlas;
    const atlasBtn = document.createElement('button');
    atlasBtn.id = 'atlas-btn';
    atlasBtn.className = 'atlas-circle-btn';
    atlasBtn.title = `${atlasDef.desc} (Нужно: 🪵${atlasDef.cost.wood}, 🟡${atlasDef.cost.copal}, ⚡${atlasDef.cost.energy})`;
    atlasBtn.innerHTML = `<span class="atlas-q">???</span><span class="atlas-cost">🪵${atlasDef.cost.wood} 🟡${atlasDef.cost.copal} ⚡${atlasDef.cost.energy}</span>`;
    atlasBtn.addEventListener('click', () => {
      const res = S.tryBuild(state, 'atlas', M.CX, M.CY);
      if (!res.ok) showToast(res.reason);
      updateUI();
    });
    bar.appendChild(atlasBtn);
  }

  function updateBuildBarHighlights() {
    document.querySelectorAll('.build-btn').forEach(btn => {
      const id = btn.dataset.id;
      const def = window.TWD_CONFIG.BUILDINGS[id];
      btn.classList.toggle('active', uiState.buildTool === id);
      btn.classList.toggle('cant-afford', !def.isDeleteStream && !S.canAfford(state, def.cost));
    });
    const atlasBtn = document.getElementById('atlas-btn');
    if (atlasBtn) atlasBtn.classList.toggle('ready', S.canAfford(state, window.TWD_CONFIG.BUILDINGS.atlas.cost));
  }

  function renderInspector() {
    const box = document.getElementById('inspector-body');
    const C = window.TWD_CONFIG;

    if (uiState.selectedPyramid) {
      const wCost = C.WATER_ENERGY_COST_PER_HOUR[state.waterLevel];
      box.innerHTML = `
        <div class="insp-title">🔺 Великая Пирамида</div>
        <div class="insp-desc">Управляет напором воды (открывает кольца и усиливает розлив) и экстренными ритуалами.</div>
        <div class="insp-section">
          <div class="insp-label">Мощность воды: <b id="insp-pyr-wl">${state.waterLevel}</b> · расход ⚡<span id="insp-pyr-cost">${wCost.toFixed(1)}</span>/ч</div>
          <div class="btn-row">
            ${[0, 1, 2, 3, 4].map(lvl => `<button class="mini-btn ${state.waterLevel === lvl ? 'primary' : ''}" data-water="${lvl}">${lvl}</button>`).join('')}
          </div>
        </div>
        <div class="insp-section">
          <div class="insp-label">Экстренные ритуалы</div>
          <button id="btn-sacrifice" class="action-btn danger-btn">
            🩸 Принести в жертву жителя<br/>
            <small>Милость +${C.SACRIFICE_FAVOR_GAIN} · Довольство -${C.SACRIFICE_MORALE_DROP} · -1 рабочий</small>
          </button>
          <button id="btn-crystal" class="action-btn cyan-btn" ${state.res.crystals < 1 ? 'disabled' : ''}>
            💎 Вложить Кристалл (есть: <span id="insp-pyr-cry">${state.res.crystals}</span>)<br/>
            <small>Мгновенно +${C.CRYSTAL_ENERGY_BURST} Энергии</small>
          </button>
        </div>
      `;
      box.querySelectorAll('[data-water]').forEach(btn => {
        btn.addEventListener('click', () => {
          const lvl = Number(btn.dataset.water);
          if (lvl > 0 && state.res.energy <= 1) { S.addLog(state, 'Нет Энергии для запуска воды!', 'warn'); return; }
          S.setWaterLevel(state, lvl);
          S.addLog(state, lvl === 0 ? 'Мощность воды: 0 (вода только у Пирамиды, ручьи до 1 секции).' : `Мощность воды: Уровень ${lvl}.`, 'info');
          renderInspector();
        });
      });
      document.getElementById('btn-sacrifice').addEventListener('click', () => { S.performHumanSacrifice(state); updateUI(); });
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
        const opts = [{ id: 'wood', lbl: '🪵 Дерево (+8⚡)' }, { id: 'foodRaw', lbl: '🌽 Еда (+10⚡)' }, { id: 'copal', lbl: '🟡 Копал (+22⚡)' }];
        altarHtml = `<div class="insp-section"><div class="insp-label">Ресурс дара (1 алтарь = 1 ресурс):</div><div class="btn-col">${opts.map(o => `<button class="mini-btn ${b.altarResource === o.id ? 'primary' : ''}" data-altar-res="${o.id}">${o.lbl}</button>`).join('')}</div></div>`;
      }

      const pct = b.constructing ? Math.min(100, Math.round((b.buildProgress / b.buildTime) * 100)) : 100;
      const buildersCount = b.constructing ? state.citizens.filter(c => c.buildTargetId === b.id).length : 0;

      box.innerHTML = `
        <div class="insp-title">${def.name} <small>(Пояс ${b.beltId})</small></div>
        <div class="insp-desc">${def.desc}</div>
        <div id="insp-b-build" class="badge-danger ${b.constructing ? '' : 'hidden'}" style="background:rgba(217,119,6,0.24); border-color:#f59e0b; color:#fde68a;">🔨 Строится: <b id="insp-b-pct">${pct}%</b> (строителей: <span id="insp-b-builders">${buildersCount}</span> / ${C.BUILDING_MAX_BUILDERS})</div>
        <div id="insp-b-fire" class="badge-danger ${b.onFire ? '' : 'hidden'}">🔥 ГОРИТ! Жители бегут тушить</div>
        <div id="insp-b-water" class="badge-danger ${(!b.constructing && lacksWater) ? '' : 'hidden'}">💧 Нет воды! Протяни ручей или подними напор</div>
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
      `;
      const wm = document.getElementById('w-minus'), wp = document.getElementById('w-plus'), wmax = document.getElementById('w-max');
      if (wm) wm.addEventListener('click', () => { S.changeWorkers(state, b, -1); updateInspectorValues(); updateUI(); });
      if (wp) wp.addEventListener('click', () => { S.changeWorkers(state, b, 1); updateInspectorValues(); updateUI(); });
      if (wmax) wmax.addEventListener('click', () => { while (b.workers < def.maxWorkers && S.getFreeAdults(state).length > 0) S.changeWorkers(state, b, 1); updateInspectorValues(); updateUI(); });
      box.querySelectorAll('[data-altar-res]').forEach(btn => btn.addEventListener('click', () => { b.altarResource = btn.dataset.altarRes; renderInspector(); }));
      return;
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
    } else if (uiState.selectedBuildingId) {
      const b = state.buildings.find(x => x.id === uiState.selectedBuildingId);
      if (!b) { uiState.selectedBuildingId = null; uiState.selectedPyramid = true; renderInspector(); return; }
      const def = C.BUILDINGS[b.typeId];
      const buildBadge = document.getElementById('insp-b-build');
      const wasShowingBuild = buildBadge && !buildBadge.classList.contains('hidden');
      if (wasShowingBuild && !b.constructing) { renderInspector(); return; }
      if (b.constructing) {
        const pctEl = document.getElementById('insp-b-pct');
        if (pctEl) pctEl.textContent = `${Math.min(100, Math.round((b.buildProgress / b.buildTime) * 100))}%`;
        const bldEl = document.getElementById('insp-b-builders');
        if (bldEl) bldEl.textContent = state.citizens.filter(c => c.buildTargetId === b.id).length;
      }
      const wEl = document.getElementById('insp-b-workers'); if (wEl) wEl.textContent = `${b.workers} / ${def.maxWorkers}`;
      const fEl = document.getElementById('insp-b-fire'); if (fEl) fEl.classList.toggle('hidden', !b.onFire);
      const waEl = document.getElementById('insp-b-water'); if (waEl) waEl.classList.toggle('hidden', b.constructing || S.isBuildingWatered(b, state));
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
    const era = S.getCurrentEra(state), night = S.isNight(state), housing = S.getHousingCapacity(state);
    const adults = S.getAdults(state).length, children = state.citizens.length - adults, free = S.getFreeAdults(state).length, rioting = state.citizens.filter(c => c.rioting).length;

    document.getElementById('hud-day').textContent = `День ${state.day} · ${String(Math.floor(state.hour)).padStart(2, '0')}:00 ${night ? '🌙' : '☀️'}`;
    document.getElementById('hud-era').textContent = `${era.name} · Дань: ${era.favoredLabel}`;
    const needle = document.getElementById('era-needle');
    if (needle) {
      const progressDays = (state.day - 1) + (state.hour / 24);
      needle.style.left = `${Math.max(0, Math.min(99, (progressDays / 15) * 100))}%`;
    }
    document.querySelectorAll('.era-seg').forEach(seg => {
      seg.classList.toggle('current', Number(seg.dataset.eraId) === era.id);
    });
    document.getElementById('res-wood').textContent = Math.floor(state.res.wood);
    document.getElementById('res-foodraw').textContent = Math.floor(state.res.foodRaw);
    document.getElementById('res-rations').textContent = Math.floor(state.res.rations);
    document.getElementById('res-copal').textContent = Math.floor(state.res.copal);
    const cryHud = document.getElementById('res-crystals');
    if (cryHud) cryHud.textContent = Math.floor(state.res.crystals);
    document.getElementById('res-energy').textContent = `${Math.floor(state.res.energy)}/${state.res.maxEnergy}`;
    document.getElementById('res-pop').textContent = `${state.citizens.length} (св.${free}${children ? `, дет.${children}` : ''}${rioting ? `, бунт.${rioting}` : ''})`;
    const housingEl = document.getElementById('res-housing');
    if (housingEl) housingEl.textContent = `${housing}`;

    document.getElementById('bar-favor').style.width = `${state.favor}%`;
    document.getElementById('val-favor').textContent = `${Math.round(state.favor)}%`;
    document.getElementById('bar-morale').style.width = `${state.morale}%`;
    document.getElementById('val-morale').textContent = `${Math.round(state.morale)}%`;

    document.getElementById('event-log').innerHTML = state.logs.slice(0, 8).map(l => `<div class="log-item log-${l.tone}"><b>Д${l.day}:</b> ${l.text}</div>`).join('');
    updateBuildBarHighlights();

    document.querySelectorAll('[data-layout]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === state.mapLayout);
    });

    const alertBtn = document.getElementById('event-alert-btn');
    if (alertBtn) alertBtn.classList.toggle('hidden', !state.activeEvent);

    const overlay = document.getElementById('end-overlay');
    if (state.gameOver || state.victory) {
      overlay.classList.remove('hidden');
      document.getElementById('end-title').textContent = state.victory ? '🌊 АТЛАНТ ПРОБУЖДЁН!' : '💀 ПЛЕМЯ ВЫМЕРЛО';
      document.getElementById('end-desc').textContent = state.endReason;
      const st = state.stats;
      document.getElementById('end-stats').innerHTML = `
        <div>Дней прожито: <b>${state.day}</b> · Выжило: <b>${state.citizens.length}</b> · Родилось: <b>${st.births}</b></div>
        <div>Смерти: голод <b>${st.deathsHunger}</b>, камни <b>${st.deathsRock}</b>, змеи <b>${st.deathsSnake}</b>, жертвы <b>${st.deathsSacrifice}</b>, сбежали <b>${st.fledRiot}</b></div>
        <div>Пожаров потушено: <b>${st.firesPutOut}</b></div>`;
    } else overlay.classList.add('hidden');
  }

  function getCanvasScreenPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      sx: ((evt.clientX - rect.left) / rect.width) * M.WORLD_SIZE,
      sy: ((evt.clientY - rect.top) / rect.height) * M.WORLD_SIZE
    };
  }

  function getCanvasWorldPos(evt) {
    const { sx, sy } = getCanvasScreenPos(evt);
    const cam = uiState.cam;
    return {
      x: M.CX + (sx - M.CX - cam.x) / cam.zoom,
      y: M.CY + (sy - M.CY - cam.y) / cam.zoom
    };
  }

  function clampCamera() {
    const cam = uiState.cam;
    if (cam.zoom <= 1.001) { cam.zoom = 1; cam.x = 0; cam.y = 0; return; }
    const maxPan = M.CX * (cam.zoom - 1);
    cam.x = Math.max(-maxPan, Math.min(maxPan, cam.x));
    cam.y = Math.max(-maxPan, Math.min(maxPan, cam.y));
  }

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { sx, sy } = getCanvasScreenPos(e);
    const cam = uiState.cam;
    const oldZoom = cam.zoom;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const newZoom = Math.max(1.0, Math.min(3.5, oldZoom * factor));
    const wx = M.CX + (sx - M.CX - cam.x) / oldZoom;
    const wy = M.CY + (sy - M.CY - cam.y) / oldZoom;
    cam.zoom = newZoom;
    cam.x = sx - M.CX - (wx - M.CX) * newZoom;
    cam.y = sy - M.CY - (wy - M.CY) * newZoom;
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
    if (uiState.draggingStream && (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream')) {
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y);
      if (res.ok) updateUI();
    }
  });
  canvas.addEventListener('mouseleave', () => { uiState.hoverPos = null; uiState.draggingStream = false; uiState.panning = false; });
  window.addEventListener('mouseup', () => { uiState.draggingStream = false; uiState.panning = false; });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (uiState.panDidMove) { uiState.panDidMove = false; return; }
    setBuildTool(null);
  });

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
    if (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream') {
      uiState.draggingStream = true;
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y);
      if (!res.ok && res.reason !== 'Ручей уже проложен' && res.reason !== 'Ручей уже строится' && res.reason !== 'Здесь нет ручья') showToast(res.reason);
      updateUI();
    }
  });

  canvas.addEventListener('click', (e) => {
    const pos = getCanvasWorldPos(e);
    if (uiState.buildTool === 'stream' || uiState.buildTool === 'delete_stream') return; // уже обработано в mousedown

    if (uiState.buildTool) {
      const res = S.tryBuild(state, uiState.buildTool, pos.x, pos.y);
      if (!res.ok) showToast(res.reason + ' (ПКМ / Esc — отмена)');
      else if (res.building) {
        uiState.selectedBuildingId = res.building.id;
        uiState.selectedPileId = null;
        uiState.selectedPyramid = false;
        if (!e.shiftKey) setBuildTool(null);
        renderInspector();
      }
      updateUI();
      return;
    }

    if (Math.hypot(pos.x - M.CX, pos.y - M.CY) <= M.PYRAMID_RADIUS) {
      uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null;
      renderInspector(); return;
    }
    const hitPile = state.piles.find(p => Math.hypot(pos.x - p.x, pos.y - p.y) <= 16);
    if (hitPile) {
      uiState.selectedPileId = hitPile.id; uiState.selectedBuildingId = null; uiState.selectedPyramid = false;
      renderInspector(); return;
    }
    const hitCell = M.getCellAt(pos.x, pos.y);
    if (hitCell) {
      const ck = M.keyCell(hitCell.belt.id, hitCell.colIdx, hitCell.rowIdx);
      const hitB = state.buildings.find(b => b.geom && b.geom.cellKeys.includes(ck));
      if (hitB) {
        uiState.selectedBuildingId = hitB.id; uiState.selectedPileId = null; uiState.selectedPyramid = false;
        renderInspector();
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
      uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null;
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
      if (uiState.buildTool) uiState.pausedBeforeBuild = state.paused;
      syncSpeedButtons();
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault(); state.paused = !state.paused; if (!state.paused && state.speed === 0) state.speed = 1;
      if (uiState.buildTool) uiState.pausedBeforeBuild = state.paused;
      syncSpeedButtons();
    } else if (e.code === 'Escape') { setBuildTool(null); }
    else if (e.code === 'Digit0' || e.code === 'Numpad0') { uiState.cam.zoom = 1; uiState.cam.x = 0; uiState.cam.y = 0; }
  });

  function restartGame() {
    state = S.createInitialState(state.mapLayout);
    uiState.buildTool = null; uiState.pausedBeforeBuild = false;
    uiState.selectedPyramid = true; uiState.selectedBuildingId = null; uiState.selectedPileId = null;
    syncSpeedButtons();
    renderInspector(); updateUI();
  }
  document.getElementById('btn-restart').addEventListener('click', restartGame);
  document.getElementById('btn-end-restart').addEventListener('click', restartGame);

  // Диалог события по клику на восклицательный знак «!»
  let _pausedBeforeEvent = false;
  function closeEventModal() {
    document.getElementById('event-modal').classList.add('hidden');
    state.activeEvent = null;
    if (!uiState.buildTool) {
      state.paused = _pausedBeforeEvent;
      syncSpeedButtons();
    }
    updateUI();
  }
  const eventAlertBtn = document.getElementById('event-alert-btn');
  if (eventAlertBtn) {
    eventAlertBtn.addEventListener('click', () => {
      const ev = state.activeEvent;
      if (!ev) return;
      _pausedBeforeEvent = state.paused;
      state.paused = true;
      syncSpeedButtons();
      document.getElementById('event-title').textContent = ev.title;
      document.getElementById('event-text').textContent = ev.text;
      const box = document.getElementById('event-choices');
      box.innerHTML = '';

      const btnRest = document.createElement('button');
      btnRest.className = 'action-btn cyan-btn';
      btnRest.innerHTML = '<b>Дать ему отлежаться</b><br/><small>Житель не работает ~14 часов, потом вернётся в строй</small>';
      btnRest.addEventListener('click', () => { closeEventModal(); });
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
        closeEventModal();
      });
      box.appendChild(btnFeed);

      document.getElementById('event-modal').classList.remove('hidden');
    });
  }

  document.getElementById('btn-debug-toggle').addEventListener('click', () => document.getElementById('debug-panel').classList.toggle('hidden'));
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

  buildConstructionBar(); buildEraTimeline(); renderInspector(); updateUI();
  let lastTs = performance.now(), uiAccum = 0;
  function loop(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
    S.step(state, dt); R.render(ctx, state, uiState);
    uiAccum += dt; if (uiAccum >= 0.15) { uiAccum = 0; updateUI(); updateInspectorValues(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
