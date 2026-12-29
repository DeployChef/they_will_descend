// TWD Light v0.4 — 5-кольцевое плато (3/3/4/4 ряда = 396 секций), 2 раскладки (Глиф Сюрикен / Ровные кольца + 6 островов) и посекционные ручьи
window.TWDMap = (function () {
  const WORLD_SIZE = 720;
  const CX = 360;
  const CY = 360;

  // Масштаб под 720×720 (коэффициент ~1.28 от 600×600 стенда)
  const PYRAMID_RADIUS = 38;
  const MOAT_W = 9;
  const ROW_H = 15.0;
  const CANAL_W = 8.5;
  const RING5_W = 18.0; // Жирное 5-е финальное кольцо перед лавой!

  const BELTS = [
    { id: 1, rows: 6, rowH: 7.5, count: 36,  step: 10,       rIn: 47,    rOut: 92    }, // 6*36 = 216
    { id: 2, rows: 6, rowH: 7.5, count: 60,  step: 6,        rIn: 100.5, rOut: 145.5 }, // 6*60 = 360
    { id: 3, rows: 8, rowH: 7.5, count: 84,  step: 360 / 84, rIn: 154,   rOut: 214   }, // 8*84 = 672 (6 островов × 14)
    { id: 4, rows: 8, rowH: 7.5, count: 108, step: 360 / 108,rIn: 222.5, rOut: 282.5 }  // 8*108 = 864 (итого 2112)
  ];

  const C2_IN = 92,    C2_OUT = 100.5;
  const C3_IN = 145.5, C3_OUT = 154;
  const C4_IN = 214,   C4_OUT = 222.5;
  const C5_IN = 282.5, C5_OUT = 300.5;
  const PLATEAU_RADIUS = C5_OUT;
  const LAVA_RADIUS = 352;
  const GRID_START_DEG = -90;

  // Древние глифы (режим 'glyph'): 3 дуги (подстраиваются под шаг Пояса 2) + 6 Z-лопастей Сюрикена
  const RING2_ARCS = [
    { id: 0, a0: -78, a1: 18 },
    { id: 1, a0: 42,  a1: 138 },
    { id: 2, a0: 162, a1: 258 }
  ];

  function applyBeltCounts(counts, rows) {
    if (Array.isArray(counts) && counts.length === 4) {
      for (let i = 0; i < 4; i++) {
        const n = Math.max(6, Math.min(120, Math.round(Number(counts[i]) / 6) * 6));
        if (!Number.isFinite(n)) continue;
        BELTS[i].count = n;
        BELTS[i].step = 360 / n;
      }
    }
    if (Array.isArray(rows) && rows.length === 4) {
      for (let i = 0; i < 4; i++) {
        const r = Math.max(2, Math.min(12, Math.round(Number(rows[i]))));
        if (!Number.isFinite(r)) continue;
        BELTS[i].rows = r;
        BELTS[i].rowH = (BELTS[i].rOut - BELTS[i].rIn) / r;
      }
    }
    const step2 = BELTS[1].step;
    const gapCells = Math.max(1, Math.round(24 / step2));
    const arcSpan = 120 - gapCells * step2;
    for (let k = 0; k < 3; k++) {
      const a0 = -90 + k * 120 + (gapCells * step2) / 2;
      RING2_ARCS[k].a0 = a0;
      RING2_ARCS[k].a1 = a0 + arcSpan;
    }
  }
  const SHURIKEN_BLADES = Array.from({ length: 6 }, (_, k) => {
    const base = -90 + k * 60;
    return { id: k, inA0: base, stepDeg: base + 30, outA1: base + 60 };
  });

  // 6 жирных древних канав-островов между 3 и 4 кольцом (режим 'even')
  const ISLAND_CANALS = [-60, 0, 60, 120, 180, 240];

  function degToRad(d) { return (d * Math.PI) / 180; }
  function radToDeg(r) { return (r * 180) / Math.PI; }
  function normDeg(d) { let a = d % 360; if (a > 180) a -= 360; if (a < -180) a += 360; return a; }
  function angleDiff(a, b) { return Math.abs(normDeg(a - b)); }
  function inArc(deg, a0, a1) { let rel = (deg - a0) % 360; if (rel < 0) rel += 360; return rel <= (a1 - a0) + 0.01; }
  function polar(r, deg) { const a = degToRad(deg); return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }; }
  function toPolar(x, y) { const dx = x - CX, dy = y - CY; return { r: Math.hypot(dx, dy), deg: radToDeg(Math.atan2(dy, dx)) }; }

  function keySeg(bId, rayIdx, rowIdx) { return `${bId}:${rayIdx}:${rowIdx}`; }
  function keyCell(bId, colIdx, rowIdx) { return `${bId}:${colIdx}:${rowIdx}`; }

  // Углы ячейки (a0, a1) с раздвижкой 6 островов Пояса 3 под жирные радиальные перегородки
  function getCellAngles(b, colIdx, rMid) {
    const r = rMid || ((b.rIn + b.rOut) / 2);
    if (b.id === 3) {
      const perIsland = b.count / 6; // 7
      const islandIdx = Math.floor(colIdx / perIsland);
      const localCol = colIdx % perIsland;
      const halfGapDeg = radToDeg(((CANAL_W + 2.5) / 2) / r);
      const islStart = -60 + islandIdx * 60 + halfGapDeg;
      const islEnd = -60 + (islandIdx + 1) * 60 - halfGapDeg;
      const localStep = (islEnd - islStart) / perIsland;
      return {
        a0: islStart + localCol * localStep,
        a1: islStart + (localCol + 1) * localStep
      };
    }
    return {
      a0: GRID_START_DEG + colIdx * b.step,
      a1: GRID_START_DEG + (colIdx + 1) * b.step
    };
  }

  function getRayDeg(b, rayIdx, rMid) {
    return getCellAngles(b, rayIdx, rMid).a0;
  }

  function isOnAncientRadialCanal(mapLayout, bId, deg, rayIdx) {
    if (bId !== 3) return false;
    if (rayIdx !== undefined && rayIdx % (BELTS[2].count / 6) === 0) return true;
    if (mapLayout === 'glyph') return SHURIKEN_BLADES.some(bl => angleDiff(deg, bl.stepDeg) < 2.2);
    return ISLAND_CANALS.some(cDeg => angleDiff(deg, cDeg) < 2.2);
  }

  function getHalfSpanDeg(waterLevel, ringNum) {
    // Кольцо 2 плавно разливается при подходе к Ур. 1 (0.65 → 1.0 = 0° → 45°), Ур. 2 = 90°, Ур. 3 = 135°, Ур. 4 = 180°
    const startLvl = ringNum - 1.35;
    if (waterLevel <= startLvl) return -1;
    if (waterLevel < ringNum - 1) {
      return ((waterLevel - startLvl) / 0.35) * 45;
    }
    return Math.min(180, (waterLevel - (ringNum - 1) + 1) * 45);
  }

  // Полный расчёт водной сети по текущим builtSegs, плавному waterFlowLevel и mapLayout
  function computeWaterState(state) {
    const { builtSegs, mapLayout } = state;
    const effLevel = (state.waterFlowLevel != null) ? state.waterFlowLevel : (state.waterLevel || 0);
    const waterLevel = effLevel;
    const waterFlowR = PYRAMID_RADIUS + MOAT_W + 10 + effLevel * 72;
    const wateredSegs = new Set();
    const b1 = BELTS[0], b2 = BELTS[1], b3 = BELTS[2], b4 = BELTS[3];

    if (effLevel <= 0.01) {
      // На уровне 0 вода есть только у Пирамиды (ров) и пробивает ручьи максимум на 1 секцию (ряд 0 Пояса 1)
      for (let i = 0; i < b1.count; i++) {
        const k = keySeg(1, i, 0);
        if (builtSegs.has(k)) wateredSegs.add(k);
      }
      return {
        wateredSegs, fedArcs2: new Set(), fedBlades: new Set(), effLevel, waterFlowR,
        isR2At: () => false, isR3At: () => false, isR4At: () => false, isR5At: () => false
      };
    }

    // 1. Пояс 1 (от Кольца 1 наружу; под 4 каменными мостами Пирамиды вода проходит свободно, даже если row 0 пропущен под мостом!)
    const maxR1 = effLevel >= 0.98 ? b1.rows : Math.max(1, Math.ceil(effLevel * b1.rows));
    for (let i = 0; i < b1.count; i++) {
      const rayD = getRayDeg(b1, i);
      const underPyrBridge = [-90, 0, 90, 180].some(bd => angleDiff(rayD, bd) <= 8);
      for (let r = 0; r < maxR1; r++) {
        const k = keySeg(1, i, r);
        if (builtSegs.has(k)) wateredSegs.add(k);
        else if (r === 0 && underPyrBridge && builtSegs.has(keySeg(1, i, 1))) continue;
        else break;
      }
    }

    // 2. Кольцо 2
    const fedArcs2 = new Set();
    let isR2At;
    if (mapLayout === 'glyph') {
      for (const arc of RING2_ARCS) {
        for (let i = 0; i < b1.count; i++) {
          if (!wateredSegs.has(keySeg(1, i, b1.rows - 1))) continue;
          if (inArc(getRayDeg(b1, i), arc.a0 - 1, arc.a1 + 1)) { fedArcs2.add(arc.id); break; }
        }
      }
      isR2At = (deg) => RING2_ARCS.some(a => fedArcs2.has(a.id) && inArc(deg, a.a0 - 1, a.a1 + 1));
    } else {
      const half2 = getHalfSpanDeg(waterLevel, 2);
      isR2At = (deg) => {
        if (half2 < 0) return false;
        for (let i = 0; i < b1.count; i++) {
          if (wateredSegs.has(keySeg(1, i, b1.rows - 1)) && angleDiff(deg, getRayDeg(b1, i)) <= half2 + 0.01) return true;
        }
        return false;
      };
    }

    // 3. Пояс 2 (на Ур. 1 вода проходит половину пояса, на Ур. 2+ — весь пояс!)
    const maxRow2 = waterLevel >= 1.98 ? b2.rows : Math.ceil(b2.rows * 0.5);
    for (let i = 0; i < b2.count; i++) {
      const deg = getRayDeg(b2, i);
      let directFromB1 = false;
      for (let j = 0; j < b1.count; j++) {
        if (wateredSegs.has(keySeg(1, j, b1.rows - 1)) && angleDiff(deg, getRayDeg(b1, j)) < 1.5) { directFromB1 = true; break; }
      }
      if (!isR2At(deg) && !directFromB1) continue;
      for (let r = 0; r < maxRow2; r++) {
        const k = keySeg(2, i, r);
        if (builtSegs.has(k)) wateredSegs.add(k); else break;
      }
    }

    // 4. Кольцо 3 и Кольцо 4
    const fedBlades = new Set();
    let isR3At, isR4At;
    if (mapLayout === 'glyph') {
      if (waterLevel >= 2) {
        for (const bl of SHURIKEN_BLADES) {
          for (let i = 0; i < b2.count; i++) {
            if (!wateredSegs.has(keySeg(2, i, b2.rows - 1))) continue;
            if (inArc(getRayDeg(b2, i), bl.inA0 - 1, bl.stepDeg + 1)) { fedBlades.add(bl.id); break; }
          }
        }
      }
      isR3At = (deg) => SHURIKEN_BLADES.some(bl => fedBlades.has(bl.id) && inArc(deg, bl.inA0 - 1, bl.stepDeg + 1));
      isR4At = (deg) => (waterLevel >= 3) && SHURIKEN_BLADES.some(bl => fedBlades.has(bl.id) && inArc(deg, bl.stepDeg - 1, bl.outA1 + 1));
    } else {
      const half3 = getHalfSpanDeg(waterLevel, 3);
      isR3At = (deg) => {
        if (half3 < 0) return false;
        for (let i = 0; i < b2.count; i++) {
          if (wateredSegs.has(keySeg(2, i, b2.rows - 1)) && angleDiff(deg, getRayDeg(b2, i)) <= half3 + 0.01) return true;
        }
        return false;
      };
    }

    // 5. Пояс 3 (рукотворные отростки внутри 6 островов)
    for (let i = 0; i < b3.count; i++) {
      if (i % (b3.count / 6) === 0) continue; // край острова у жирной древней канавы
      const deg = getRayDeg(b3, i);
      let directFromB2 = false;
      if (waterLevel >= 2) {
        for (let j = 0; j < b2.count; j++) {
          if (wateredSegs.has(keySeg(2, j, b2.rows - 1)) && angleDiff(deg, getRayDeg(b2, j)) < 1.5) { directFromB2 = true; break; }
        }
      }
      if (isR3At(deg) || directFromB2) {
        const maxR3 = waterLevel >= 2.98 ? b3.rows : Math.ceil(b3.rows * 0.5);
        for (let r = 0; r < maxR3; r++) {
          const k = keySeg(3, i, r);
          if (builtSegs.has(k)) wateredSegs.add(k); else break;
        }
      }
      if (mapLayout === 'glyph' && isR4At(deg)) {
        for (let r = b3.rows - 1; r >= 0; r--) {
          const k = keySeg(3, i, r);
          if (builtSegs.has(k)) wateredSegs.add(k); else break;
        }
      }
    }

    if (mapLayout === 'even') {
      const half4 = getHalfSpanDeg(waterLevel, 4);
      isR4At = (deg) => {
        if (half4 < 0) return false;
        for (const cDeg of ISLAND_CANALS) {
          if (isR3At(cDeg) && angleDiff(deg, cDeg) <= half4 + 0.01) return true;
        }
        for (let i = 0; i < b3.count; i++) {
          if (wateredSegs.has(keySeg(3, i, b3.rows - 1)) && angleDiff(deg, getRayDeg(b3, i)) <= half4 + 0.01) return true;
        }
        return false;
      };
    }

    // 6. Пояс 4
    const maxRow4 = waterLevel >= 3.98 ? b4.rows : (waterLevel >= 2.98 ? Math.ceil(b4.rows * 0.5) : 0);
    for (let i = 0; i < b4.count; i++) {
      const deg = getRayDeg(b4, i);
      let directFromB3 = false;
      if (waterLevel >= 3) {
        for (let j = 0; j < b3.count; j++) {
          if (wateredSegs.has(keySeg(3, j, b3.rows - 1)) && angleDiff(deg, getRayDeg(b3, j)) < 1.5) { directFromB3 = true; break; }
        }
      }
      if ((!isR4At(deg) && !directFromB3) || maxRow4 === 0) continue;
      for (let r = 0; r < maxRow4; r++) {
        const k = keySeg(4, i, r);
        if (builtSegs.has(k)) wateredSegs.add(k); else break;
      }
    }

    // 7. Цельное жирное 5-е кольцо
    const isR5At = (deg) => {
      if (waterLevel < 4) return false;
      for (let i = 0; i < b4.count; i++) {
        if (!wateredSegs.has(keySeg(4, i, b4.rows - 1))) continue;
        if (angleDiff(deg, getRayDeg(b4, i)) <= 45.01) return true;
      }
      return false;
    };

    return { wateredSegs, fedArcs2, fedBlades, effLevel, waterFlowR, isR2At, isR3At, isR4At, isR5At };
  }

  // Мгновенная проверка: остужается ли клетка водой прямо сейчас (целевая температура 0 или 1)
  function isCellWaterCooled(b, colIdx, rowIdx, state) {
    const effLevel = (state.waterFlowLevel != null) ? state.waterFlowLevel : (state.waterLevel || 0);
    if (effLevel <= 0.01) return b.id === 1 && rowIdx < 2;
    if (b.id === 1) {
      if (effLevel >= 0.98) return true;
      const openRows = 2 + Math.floor(effLevel * (b.rows - 2));
      return rowIdx < openRows;
    }
    const ws = state.waterCache;
    const ang = getCellAngles(b, colIdx, b.rIn + (rowIdx + 0.5) * b.rowH);
    const midDeg = (ang.a0 + ang.a1) / 2;

    // 1. Остужение от соседнего залитого ручья (физическая ширина полосы масштабируется под плотность сетки!)
    const coolReach = Math.max(1, Math.round(b.count / [18, 30, 42, 54][b.id - 1]));
    for (let dc = -coolReach; dc <= coolReach + 1; dc++) {
      const ray = (colIdx + dc + b.count) % b.count;
      if (ws.wateredSegs.has(keySeg(b.id, ray, rowIdx))) return true;
    }

    const halfRows = Math.ceil(b.rows / 2);
    // 2. Остужение от древних колец/глифов
    if (state.mapLayout === 'even') {
      if (b.id === 2) return ws.isR2At(midDeg);
      if (b.id === 3) return rowIdx < halfRows ? ws.isR3At(midDeg) : ws.isR4At(midDeg);
      if (b.id === 4) return rowIdx < halfRows ? ws.isR4At(midDeg) : ws.isR5At(midDeg);
      return false;
    }

    if (b.id === 2) {
      return RING2_ARCS.some(a => ws.fedArcs2.has(a.id) && inArc(midDeg, a.a0 - 7.5, a.a1 + 7.5));
    }
    if (b.id === 3) {
      if (rowIdx < halfRows) return SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.inA0 - 5, bl.stepDeg + 5));
      return state.waterLevel >= 3 && SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.stepDeg - 5, bl.outA1 + 5));
    }
    if (b.id === 4) {
      if (rowIdx < halfRows) return state.waterLevel >= 3 && SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.stepDeg - 5, bl.outA1 + 5));
      return ws.isR5At(midDeg);
    }
    return false;
  }

  function initCellTemps(state) {
    state.cellTemp = {};
    const isFreshStart = (state.totalHours || 0) < 0.1 && (state.waterLevel || 0) === 0;
    for (const b of BELTS) {
      for (let r = 0; r < b.rows; r++) {
        for (let c = 0; c < b.count; c++) {
          if (isFreshStart) {
            // На старте Дня 1 плато ещё хранит прохладу, а жар только начинает подступать от самого края лавы!
            const rMid = b.rIn + (r + 0.5) * b.rowH;
            const edgeFactor = Math.max(0, (rMid - BELTS[2].rOut) / (PLATEAU_RADIUS - BELTS[2].rOut));
            state.cellTemp[keyCell(b.id, c, r)] = b.id === 4 ? edgeFactor * 0.55 : 0;
          } else {
            state.cellTemp[keyCell(b.id, c, r)] = isCellWaterCooled(b, c, r, state) ? 0 : 1;
          }
        }
      }
    }
  }

  function updateCellTemps(state, dt, heatMult = 1.0, forceCoolAll = false) {
    if (!state.cellTemp) initCellTemps(state);
    const C = window.TWD_CONFIG;
    const coolStep = dt / (C.GROUND_COOL_SEC || 3.5);
    const heatStep = (dt * heatMult) / 10.0;
    // В первые ~4.8 часа Дня 1 (07:00 → 11:50) волна жара бодро наползает от лавового края к центру!
    const introProgress = Math.min(1, (state.totalHours || 0) / 4.8);
    const innerSafeR = BELTS[0].rIn + 2 * BELTS[0].rowH;
    const heatFrontR = PLATEAU_RADIUS - introProgress * (PLATEAU_RADIUS - innerSafeR);
    for (const b of BELTS) {
      for (let r = 0; r < b.rows; r++) {
        const rMid = b.rIn + (r + 0.5) * b.rowH;
        const reachedByIntroWave = introProgress >= 1 || rMid >= heatFrontR;
        for (let c = 0; c < b.count; c++) {
          const k = keyCell(b.id, c, r);
          const cur = state.cellTemp[k] ?? 1;
          const target = (forceCoolAll || !reachedByIntroWave || isCellWaterCooled(b, c, r, state)) ? 0 : 1;
          if (cur > target) state.cellTemp[k] = Math.max(target, cur - coolStep);
          else if (cur < target) state.cellTemp[k] = Math.min(target, cur + heatStep);
        }
      }
    }
  }

  function getCellTemp(b, colIdx, rowIdx, state) {
    if (!state.cellTemp) return isCellWaterCooled(b, colIdx, rowIdx, state) ? 0 : 1;
    const v = state.cellTemp[keyCell(b.id, colIdx, rowIdx)];
    return v === undefined ? 1 : v;
  }

  // Проверка, достаточно ли остыла ячейка для стройки/работы (порог температуры земли)
  function isCellCooled(b, colIdx, rowIdx, state) {
    const thresh = (window.TWD_CONFIG && window.TWD_CONFIG.GROUND_COOL_THRESHOLD) || 0.55;
    return getCellTemp(b, colIdx, rowIdx, state) < thresh;
  }

  // Ячейка по координатам мира (x, y) -> { belt, colIdx, rowIdx }
  function getCellAt(x, y) {
    const { r, deg } = toPolar(x, y);
    for (const b of BELTS) {
      if (r >= b.rIn && r < b.rOut) {
        const rowIdx = Math.min(b.rows - 1, Math.floor((r - b.rIn) / b.rowH));
        const rMid = b.rIn + (rowIdx + 0.5) * b.rowH;
        if (b.id === 3) {
          const perIsland = b.count / 6;
          let rel = (deg - (-60)) % 360;
          if (rel < 0) rel += 360;
          const islandIdx = Math.floor(rel / 60) % 6;
          const halfGapDeg = radToDeg(((CANAL_W + 2.5) / 2) / rMid);
          const inIsl = rel - islandIdx * 60;
          if (inIsl < halfGapDeg || inIsl > 60 - halfGapDeg) return null; // клик в жирную перегородку
          const localStep = (60 - 2 * halfGapDeg) / perIsland;
          const localCol = Math.min(perIsland - 1, Math.floor((inIsl - halfGapDeg) / localStep));
          return { belt: b, colIdx: islandIdx * perIsland + localCol, rowIdx };
        }
        let rel = (deg - GRID_START_DEG) % 360;
        if (rel < 0) rel += 360;
        const colIdx = Math.floor(rel / b.step) % b.count;
        return { belt: b, colIdx, rowIdx };
      }
    }
    return null;
  }

  // Поиск ближайшего радиального сегмента ручья под курсором (для инструментов Ручей / Снос)
  function findNearestStreamSeg(x, y, state) {
    const { r, deg } = toPolar(x, y);
    for (const b of BELTS) {
      if (r >= b.rIn - 4 && r <= b.rOut + 4) {
        const rowIdx = Math.max(0, Math.min(b.rows - 1, Math.floor((r - b.rIn) / b.rowH)));
        const r0 = b.rIn + rowIdx * b.rowH;
        const r1 = r0 + b.rowH;
        const rMid = (r0 + r1) / 2;

        // Проверяем попадание в жирную древнюю канаву в Поясе 3
        if (b.id === 3 && ISLAND_CANALS.some(cDeg => (angleDiff(deg, cDeg) * Math.PI / 180) * r <= 12)) {
          return { blocked: true, reason: 'Здесь древняя канава — ручей строить нельзя', b, rayIdx: 0, rowIdx, rayDeg: deg };
        }

        let bestIdx = 0, bestDiff = 999, bestDeg = 0;
        for (let i = 0; i < b.count; i++) {
          if (b.id === 3 && i % (b.count / 6) === 0) continue; // край острова — не луч
          const rd = getRayDeg(b, i, rMid);
          const d = angleDiff(deg, rd);
          if (d < bestDiff) { bestDiff = d; bestIdx = i; bestDeg = rd; }
        }
        const arcDist = (bestDiff * Math.PI / 180) * r;
        if (arcDist > 22) return null;
        if (isOnAncientRadialCanal(state.mapLayout, b.id, bestDeg, bestIdx)) {
          return { blocked: true, reason: 'Здесь древняя канава — ручей строить нельзя', b, rayIdx: bestIdx, rowIdx, rayDeg: bestDeg };
        }
        const p1 = polar(r0, bestDeg), p2 = polar(r1, bestDeg);
        return {
          blocked: false, b, rayIdx: bestIdx, rowIdx, rayDeg: bestDeg,
          key: keySeg(b.id, bestIdx, rowIdx),
          p1, p2, x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2
        };
      }
    }
    return null;
  }

  // Геометрия дугового здания (spanW × spanH ячеек) с аккуратными улочками под ручьи и дороги
  function getBuildingGeometry(beltId, colStart, rowStart, spanW, spanH) {
    const b = BELTS[beltId - 1];
    const padR = spanH >= 2 ? 2.4 : 1.4;
    const rIn = b.rIn + rowStart * b.rowH + padR;
    const rOut = b.rIn + (rowStart + spanH) * b.rowH - padR;
    const midR = (rIn + rOut) / 2;
    const ang0 = getCellAngles(b, colStart, midR);
    const ang1 = getCellAngles(b, (colStart + spanW - 1) % b.count, midR);
    const padArcPx = spanW >= 2 ? 2.6 : 1.5;
    let rawSpanDeg = ang1.a1 - ang0.a0;
    if (rawSpanDeg < 0) rawSpanDeg += 360;
    const padDeg = Math.min(radToDeg(padArcPx / Math.max(20, midR)), rawSpanDeg * 0.24);
    const a0 = ang0.a0 + padDeg;
    let a1 = ang1.a1 - padDeg;
    if (a1 < a0) a1 += 360;
    const midDeg = (a0 + a1) / 2;
    const center = polar(midR, midDeg);

    const cellKeys = [];
    for (let dr = 0; dr < spanH; dr++) {
      for (let dc = 0; dc < spanW; dc++) {
        cellKeys.push(keyCell(beltId, (colStart + dc) % b.count, rowStart + dr));
      }
    }
    return { beltId, colStart, rowStart, spanW, spanH, a0, a1, rIn, rOut, midR, midDeg, x: center.x, y: center.y, cellKeys };
  }

  // Хелперы пространственных ресурсов (рощи леса, Сейбы, радиусы ферм)
  function getForestInRadius(state, x, y, radius) {
    const C = window.TWD_CONFIG;
    const rad = radius != null ? radius : (C.SAWMILL_RADIUS || 62);
    const out = [];
    if (!state.forestCells) return out;
    for (const fc of state.forestCells.values()) {
      const d = Math.hypot(fc.x - x, fc.y - y);
      if (d <= rad) out.push({ cell: fc, dist: d });
    }
    out.sort((a, b) => a.dist - b.dist);
    return out;
  }

  function findNearestCeiba(state, x, y, phase, radius) {
    if (!state.ceibas) return null;
    let best = null, bestD = radius != null ? radius : Infinity;
    for (const cb of state.ceibas) {
      if (phase && cb.phase !== phase) continue;
      const d = Math.hypot(cb.x - x, cb.y - y);
      if (d <= bestD) { best = cb; bestD = d; }
    }
    return best;
  }

  function isWithinAnyFarmRadius(state, x, y) {
    const rad = (window.TWD_CONFIG && window.TWD_CONFIG.FARM_RADIUS) || 58;
    for (const b of state.buildings) {
      if (b.typeId === 'farm' && Math.hypot(b.x - x, b.y - y) <= rad) return true;
    }
    return false;
  }

  // Каноничный дефолт карты (1-в-1 совпадает с 6-м вариантом в grid_lab.html — чистый П1, органический лес мазками, 6 Големов, 4 Руины, Разломы и Сухостой!)
  let _cachedDefaultEd = null, _cachedDefaultKey = '';
  function buildDefaultEditorMap() {
    const counts = BELTS.map(b => b.count);
    const rows = BELTS.map(b => b.rows);
    const key = counts.join(',') + '|' + rows.join(',');
    if (_cachedDefaultEd && _cachedDefaultKey === key) return _cachedDefaultEd;

    const c1 = counts[0], c2 = counts[1], c3 = counts[2], c4 = counts[3];
    const perIsl3 = c3 / 6;
    const altDef = window.TWD_CONFIG && window.TWD_CONFIG.BUILDINGS && window.TWD_CONFIG.BUILDINGS.altar;
    const altW = (altDef && altDef.spanW) || 6;
    const altH = (altDef && altDef.spanH) || 6;
    const centerOffset = Math.max(0, Math.floor((perIsl3 - altW) / 2));
    const kW = c2 / 30, kH = rows[1] / 3;
    const featW = Math.max(2, Math.round(2 * kW));
    const featH = Math.max(2, Math.round(2 * kH));
    const pedRow = Math.max(0, Math.floor((rows[2] - Math.min(altH, rows[2])) / 2));

    const pedestals = [0, 2, 4].map(isl => ({ beltId: 3, col: (isl * perIsl3 + centerOffset) % c3, row: pedRow }));
    const cRow3 = Math.max(0, Math.floor((rows[2] - Math.min(featH, rows[2])) / 2));
    const ceibas = [
      { beltId: 2, col: Math.round(c2 * 0.93) % c2, row: 0, w: featW, h: Math.min(featH, rows[1]), hasFissure: false },
      { beltId: 3, col: Math.round(c3 * 0.21) % c3, row: cRow3, w: featW, h: featH, hasFissure: true },
      { beltId: 3, col: Math.round(c3 * 0.55) % c3, row: cRow3, w: featW, h: featH, hasFissure: true },
      { beltId: 3, col: Math.round(c3 * 0.88) % c3, row: cRow3, w: featW, h: featH, hasFissure: false }
    ];

    const r4Last = rows[3] - 1;
    const obsidian = [];
    const obsMultW = Math.max(1, Math.round(c4 / 54));
    const obsMultH = Math.max(1, Math.round(rows[3] / 4));
    const addObsCluster = (frac, pieces) => {
      const c0 = Math.round(c4 * frac) % c4;
      for (const [dc, fromEdge, w] of pieces) {
        for (let dh = 0; dh < obsMultH; dh++) {
          const r = r4Last - fromEdge * obsMultH - dh;
          if (r < 0) continue;
          for (let dw = 0; dw < (w || 1) * obsMultW; dw++) {
            if (fromEdge > 0 && dh > 0 && dw === 0) continue;
            obsidian.push({ beltId: 4, col: (c0 + dc * obsMultW + dw + c4) % c4, row: r, w: 1, h: 1 });
          }
        }
      }
    };
    addObsCluster(0.09, [[0,0,2], [2,0,1], [1,1,1]]);
    addObsCluster(0.31, [[0,0,1], [1,0,2], [2,1,1]]);
    addObsCluster(0.56, [[0,0,2], [2,0,2], [1,1,1]]);
    addObsCluster(0.79, [[0,0,1], [1,0,1], [3,0,2]]);
    addObsCluster(0.93, [[0,0,2], [1,1,1]]);

    const sockH = Math.min(3, Math.max(2, rows[3] - 2));
    const sockRow = Math.min(Math.round(kH), Math.max(0, rows[3] - sockH - 1));
    const sockets = [0, 1, 2, 3, 4, 5].map(i => ({ beltId: 4, col: (Math.round(c4 * ((i + 0.5) / 6)) - 1 + c4) % c4, row: sockRow, w: 2, h: sockH }));
    const ruins = [0.00, 0.33, 0.50, 0.83].map(fr => ({ beltId: 4, col: Math.round(c4 * fr) % c4, row: 0, w: featW, h: Math.min(featH, rows[3]) }));

    const fumaroles = [];
    const addFissureShape = (bId, frac, shapeFromEdge) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1];
      const c0 = Math.round(cnt * frac) % cnt;
      const stepH = Math.max(1, Math.round(bRows / 4));
      const stepW = Math.max(1, Math.round(cnt / (bId === 4 ? 54 : 42)));
      for (const [dc, drFromEdge] of shapeFromEdge) {
        for (let s = 0; s < stepH; s++) {
          const r = bRows - 1 - (drFromEdge * stepH + s);
          const col = (c0 + dc * stepW + (s % 2) + cnt) % cnt;
          if (r >= 0 && r < bRows) fumaroles.push({ beltId: bId, col, row: r, w: 1, h: 1 });
        }
      }
    };
    addFissureShape(4, 0.21, [[0,0],[0,1],[1,1],[1,2]]);
    addFissureShape(4, 0.45, [[0,1],[1,1],[2,1],[1,2]]);
    addFissureShape(4, 0.71, [[0,0],[1,0],[1,1],[2,1]]);
    addFissureShape(3, 0.58, [[0,0],[1,0],[1,1]]);

    const blocked = new Set();
    const markRect = (bId, col, row, w, h) => {
      const cnt = counts[bId - 1];
      for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) blocked.add(`${bId}:${(col + dc + cnt) % cnt}:${row + dr}`);
    };
    const whW = rows[0] >= 4 ? Math.min(4, c1) : 2;
    const whH = Math.min(4, Math.max(1, rows[0] - 1));
    const whCol = (c1 - Math.floor(whW / 2)) % c1;
    markRect(1, (whCol - 1 + c1) % c1, 0, whW + 2, Math.min(rows[0], whH + 2));
    pedestals.forEach(p => markRect(p.beltId, p.col, p.row, altW, Math.min(altH, rows[p.beltId - 1])));
    ceibas.forEach(c => markRect(c.beltId, c.col, c.row, c.w || 2, c.h || 2));
    obsidian.forEach(o => markRect(o.beltId, o.col, o.row, 1, 1));
    sockets.forEach(s => markRect(s.beltId, s.col, s.row, s.w || 2, s.h || 3));
    ruins.forEach(r => markRect(r.beltId, r.col, r.row, r.w || 2, r.h || 2));
    fumaroles.forEach(f => markRect(f.beltId, f.col, f.row, 1, 1));

    const forestSet = new Set();
    const detHash = (bId, c, r) => {
      let h = (bId * 73856093) ^ (c * 19349663) ^ (r * 83492791);
      h = ((h >>> 16) ^ h) * 0x45d9f3b;
      return ((h >>> 0) % 1000) / 1000;
    };
    const putTree = (bId, col, r) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1];
      if (r < 0 || r >= bRows) return;
      const c = ((col % cnt) + cnt) % cnt;
      const k = `${bId}:${c}:${r}`;
      if (!blocked.has(k)) { forestSet.add(k); blocked.add(k); }
    };
    const encaseCeiba = (cb) => {
      const cnt = counts[cb.beltId - 1], bRows = rows[cb.beltId - 1];
      const cw = cb.w || 2, ch = cb.h || 2;
      const padW = Math.max(1, Math.round(kW)), padH = Math.max(1, Math.round(kH));
      const perIsl = cnt / 6, islIdx = Math.floor(cb.col / perIsl);
      for (let dc = -padW - 1; dc < cw + padW + 1; dc++) {
        const col = (cb.col + dc + cnt) % cnt;
        if (cb.beltId === 3 && Math.floor(col / perIsl) !== islIdx) continue;
        for (let dr = -padH - 1; dr < ch + padH + 1; dr++) {
          const r = cb.row + dr;
          if (r < 0 || r >= bRows) continue;
          const inCore = dc >= -padW && dc < cw + padW && dr >= -padH && dr < ch + padH;
          if (inCore || detHash(cb.beltId, col, r) < 0.36) putTree(cb.beltId, col, r);
        }
      }
    };
    const addForestRibbon = (bId, fracStart, baseLen, baseRow, waveAmp, thickBase) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1];
      const sw = cnt / [18, 30, 42, 54][bId - 1], sh = bRows / [3, 3, 4, 4][bId - 1];
      const len = Math.max(2, Math.round(baseLen * sw)), thick = Math.max(1, Math.round(thickBase * sh));
      const c0 = Math.round(cnt * fracStart) % cnt, perIsl = cnt / 6, isl0 = Math.floor(c0 / perIsl);
      for (let i = 0; i < len; i++) {
        const col = (c0 + i) % cnt;
        if (bId === 3 && Math.floor(col / perIsl) !== isl0) continue;
        const hVal = detHash(bId, col, i);
        if (i > 1 && i < len - 1 && hVal > 0.86) continue;
        const wave = Math.round(Math.sin((i / Math.max(2, len - 1)) * Math.PI * 1.4) * waveAmp * sh);
        const rCenter = Math.max(0, Math.min(bRows - 1, Math.round(baseRow * sh) + wave));
        for (let dt = 0; dt < thick; dt++) {
          if (dt === thick - 1 && hVal > 0.68) continue;
          putTree(bId, col, rCenter + dt);
        }
      }
    };
    const addForestBrush = (bId, fracStart, baseSpan, baseR0, baseR1) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1];
      const sw = cnt / [18, 30, 42, 54][bId - 1], sh = bRows / [3, 3, 4, 4][bId - 1];
      const span = Math.max(2, Math.round(baseSpan * sw));
      const rStart = Math.round(baseR0 * sh), rEnd = Math.min(bRows - 1, Math.round((baseR1 + 1) * sh) - 1);
      const c0 = Math.round(cnt * fracStart) % cnt;
      const midC = (span - 1) / 2, midR = (rStart + rEnd) / 2;
      const rx = Math.max(1, span / 2), ry = Math.max(0.8, (rEnd - rStart + 1) / 2);
      for (let dc = -1; dc <= span; dc++) {
        const col = (c0 + dc + cnt) % cnt;
        for (let r = rStart - 1; r <= rEnd + 1; r++) {
          if (r < 0 || r >= bRows) continue;
          const dist = Math.hypot((dc - midC) / rx, (r - midR) / ry);
          const hVal = detHash(bId, col, r);
          if (dist < 0.72 || (dist < 1.12 && hVal < 0.62) || (dist < 1.42 && hVal < 0.22)) putTree(bId, col, r);
        }
      }
    };
    const addScatter = (bId, frac, baseRow, countBase) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1];
      const sw = cnt / [18, 30, 42, 54][bId - 1], sh = bRows / [3, 3, 4, 4][bId - 1];
      const c0 = Math.round(cnt * frac) % cnt, r0 = Math.min(bRows - 1, Math.round(baseRow * sh));
      const n = Math.max(2, Math.round(countBase * Math.sqrt(sw * sh)));
      for (let i = 0; i < n; i++) {
        const dc = Math.round((detHash(bId, c0 + i, 1) - 0.35) * 3 * sw);
        const dr = Math.round((detHash(bId, c0 + i, 2) - 0.5) * 1.8 * sh);
        putTree(bId, c0 + dc, r0 + dr);
      }
    };

    encaseCeiba(ceibas[1]);
    encaseCeiba(ceibas[3]);
    // Пояс 2: компактные рощи с чёткими проходами-разрывами (не запирают кольцо!)
    addForestBrush(2, 0.15, 3.2, 0.4, 1.8);
    addForestRibbon(2, 0.54, 3.0, 1.0, 0.5, 1.1);
    addForestRibbon(2, 0.72, 3.2, 1.2, 0.5, 1.1);
    addForestRibbon(2, 0.85, 2.6, 0.4, 0.4, 1.0);
    addScatter(2, 0.36, 0.8, 3);
    addForestBrush(3, 0.49, 4.5, 0.2, 2.4);
    addScatter(3, 0.08, 2.2, 4);
    addScatter(3, 0.72, 0.5, 4);
    addForestRibbon(4, 0.03, 7.5, 0.5, 0.7, 1.2);
    addForestBrush(4, 0.39, 5.5, 0.0, 1.8);
    addForestRibbon(4, 0.67, 8.2, 0.8, 0.8, 1.2);
    addScatter(4, 0.27, 0.6, 4);
    addScatter(4, 0.89, 1.0, 4);

    const piles = [];
    const addPileShape = (bId, frac, rBaseFrac, shape, type) => {
      const cnt = counts[bId - 1], bRows = rows[bId - 1], perIsl = cnt / 6;
      const c0 = Math.round(cnt * frac) % cnt, isl0 = Math.floor(c0 / perIsl);
      const mw = Math.max(1, Math.round(cnt / [18, 30, 42, 54][bId - 1]));
      const mh = Math.max(1, Math.round(bRows / [3, 3, 4, 4][bId - 1]));
      const rBase = Math.round(rBaseFrac * mh);
      for (const [dc, dr] of shape) {
        for (let dh = 0; dh < mh; dh++) for (let dw = 0; dw < mw; dw++) {
          const r = rBase + dr * mh + dh, col = (c0 + dc * mw + dw + cnt) % cnt;
          if (r < 0 || r >= bRows || (bId === 3 && Math.floor(col / perIsl) !== isl0)) continue;
          const k = `${bId}:${col}:${r}`;
          if (blocked.has(k)) continue;
          blocked.add(k);
          piles.push({ beltId: bId, col, row: r, w: 1, h: 1, type });
        }
      }
    };
    addPileShape(2, 0.08, 1, [[0,0],[1,0],[2,0],[2,1]], 'wood');
    addPileShape(2, 0.76, 0, [[0,0],[1,0],[1,1],[2,1]], 'wood');
    addPileShape(3, 0.60, 0, [[0,0],[1,0],[0,1],[1,1]], 'wood');
    addPileShape(4, 0.50, 0, [[0,0],[1,0],[2,0],[1,1]], 'wood');
    addPileShape(1, 0.44, 2, [[0,0],[1,0]], 'wood');
    // +5 дополнительных 1×1 секций к стартовому завалу под Пирамидой (итого 13 секций, ~117 дерева)
    {
      const cnt1 = counts[0], r1Max = rows[0] - 1;
      const cBase = Math.round(cnt1 * 0.44) % cnt1;
      const mw1 = Math.max(1, Math.round(cnt1 / 18));
      const extraSouthWood = [
        [-1, r1Max], [-1, Math.max(0, r1Max - 1)],
        [2 * mw1, r1Max], [2 * mw1, Math.max(0, r1Max - 1)],
        [mw1, Math.max(0, r1Max - 2)]
      ];
      for (const [dc, r] of extraSouthWood) {
        const col = (cBase + dc + cnt1) % cnt1;
        const k = `1:${col}:${r}`;
        if (!blocked.has(k)) {
          blocked.add(k);
          piles.push({ beltId: 1, col, row: r, w: 1, h: 1, type: 'wood' });
        }
      }
    }
    addPileShape(2, 0.94, 1, [[0,0],[0,1]], 'wood');
    addPileShape(3, 0.14, 2, [[0,0],[1,0]], 'wood');
    addPileShape(4, 0.13, 1, [[0,0],[1,0]], 'wood');
    addPileShape(4, 0.80, 1, [[0,0],[0,1]], 'wood');
    addPileShape(1, 0.80, 1, [[0,1],[1,1],[1,0]], 'foodRaw');
    addPileShape(2, 0.27, 0, [[0,0],[1,0],[2,0]], 'foodRaw');
    addPileShape(2, 0.48, 1, [[0,0],[1,0],[2,0],[1,1]], 'foodRaw');

    _cachedDefaultKey = key;
    _cachedDefaultEd = { pedestals, forest: Array.from(forestSet), ceibas, obsidian, ruins, sockets, fumaroles, piles };
    return _cachedDefaultEd;
  }

  function getSavedEditorMap() {
    try {
      const saved = JSON.parse(localStorage.getItem('twd_map_cfg') || 'null');
      if (saved && saved.schemaVer === 6 && saved.editor && typeof saved.editor === 'object') {
        const curC = BELTS.map(b => b.count).join(',');
        const curR = BELTS.map(b => b.rows).join(',');
        const edC = Array.isArray(saved.editorCounts) ? saved.editorCounts.join(',') : '';
        const edR = Array.isArray(saved.editorRows) ? saved.editorRows.join(',') : '';
        if (edC === curC && edR === curR) return saved.editor;
      }
    } catch (_) {}
    return buildDefaultEditorMap();
  }

  // Природные объекты карты: бесшовные лесные массивы, 2 Священные Сейбы (Копал), 3 Священных постамента Алтарей и 3 залежи Обсидиана
  function createMapFeatures() {
    const C = window.TWD_CONFIG;
    const baseWoodPerCell = (C && C.FOREST_WOOD_PER_CELL) || 24;
    const densityFactor = Math.max(1, (BELTS[0].rows / 3) * (BELTS[0].count / 18));
    const woodPerCell = Math.max(6, Math.round(baseWoodPerCell / densityFactor));
    const innerCeibaAmt = (C && C.INNER_CEIBA_COPAL_AMOUNT) || 32;
    const ceibaAmt = (C && C.CEIBA_COPAL_AMOUNT) || 90;
    const ed = getSavedEditorMap();

    const b1 = BELTS[0], b2 = BELTS[1], b3 = BELTS[2], b4 = BELTS[3];
    const occupied = new Set();

    // Резерв Главного стартового склада (палаток со старта нет, как во Frostpunk)
    occupied.add(keyCell(1, 1 % b1.count, 0));

    // 0. Священные постаменты под Алтари (живой размер Алтаря, по умолчанию 3×3): из редактора или канон Шефа (col 2/16/30, row 1 на Поясе 3)
    const altDef = C && C.BUILDINGS && C.BUILDINGS.altar;
    const altW = (altDef && altDef.spanW) || 3;
    const altH = (altDef && altDef.spanH) || 3;
    const perIsl3Def = b3.count / 6;
    const centerOff3 = Math.max(0, Math.floor((perIsl3Def - altW) / 2));
    const defaultPedSpecs = (b3.count === 42)
      ? [{ beltId: 3, col: 2, row: 1 }, { beltId: 3, col: 16, row: 1 }, { beltId: 3, col: 30, row: 1 }]
      : [0, 2, 4].map(isl => ({ beltId: 3, col: (isl * perIsl3Def + centerOff3) % b3.count, row: Math.max(0, Math.floor((b3.rows - Math.min(altH, b3.rows)) / 2)) }));
    const rawPeds = (ed && Array.isArray(ed.pedestals) && ed.pedestals.length > 0) ? ed.pedestals : defaultPedSpecs;
    const pedestals = rawPeds.map((p, idx) => {
      const b = BELTS[Math.max(0, Math.min(3, (p.beltId || 3) - 1))];
      const colStart = ((p.col || 0) % b.count + b.count) % b.count;
      const hClamped = Math.min(altH, b.rows);
      const rowStart = Math.max(0, Math.min(b.rows - hClamped, p.row || 0));
      const geom = getBuildingGeometry(b.id, colStart, rowStart, altW, hClamped);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return { id: 'ped-' + idx, name: `Священный постамент ${idx + 1}`, beltId: b.id, geom, x: geom.x, y: geom.y, altarBuilt: false };
    });

    // 1. Священные Сейбы (2×2 клетки): из редактора или дефолт
    let ceibaSpecs;
    if (ed && Array.isArray(ed.ceibas) && ed.ceibas.length > 0) {
      ceibaSpecs = ed.ceibas.map((c, idx) => {
        const b = BELTS[Math.max(0, Math.min(3, (c.beltId || 2) - 1))];
        return {
          id: 'ceiba-' + (idx + 1),
          name: c.hasFissure === true ? (idx === 0 ? 'Надломленная Сейба+' : 'Великая Сейба+') : 'Священная Сейба',
          beltId: b.id,
          colStart: ((c.col || 0) % b.count + b.count) % b.count,
          rowStart: Math.max(0, Math.min(b.rows - Math.min(c.h || 2, b.rows), c.row || 0)),
          w: c.w || 2,
          h: Math.min(c.h || 2, b.rows),
          amount: idx === 0 ? innerCeibaAmt : ceibaAmt,
          isOldCeiba: idx === 0,
          hasFissure: c.hasFissure !== undefined ? Boolean(c.hasFissure) : true
        };
      });
    } else {
      const kW = Math.max(1, Math.round(b2.count / 30));
      const kH = Math.max(1, Math.round(b2.rows / 3));
      const cw = 2 * kW, ch = Math.min(2 * kH, b3.rows);
      const r3 = Math.max(0, Math.floor((b3.rows - ch) / 2));
      ceibaSpecs = [
        { id: 'ceiba-1', name: 'Священная Сейба', beltId: 2, colStart: Math.round(b2.count * 0.93) % b2.count, rowStart: 0, w: cw, h: Math.min(ch, b2.rows), amount: innerCeibaAmt, isOldCeiba: true, hasFissure: false },
        { id: 'ceiba-2', name: 'Великая Сейба+', beltId: 3, colStart: Math.round(b3.count * 0.21) % b3.count, rowStart: r3, w: cw, h: ch, amount: ceibaAmt, isOldCeiba: false, hasFissure: true },
        { id: 'ceiba-3', name: 'Великая Сейба+', beltId: 3, colStart: Math.round(b3.count * 0.55) % b3.count, rowStart: r3, w: cw, h: ch, amount: ceibaAmt, isOldCeiba: false, hasFissure: true },
        { id: 'ceiba-4', name: 'Священная Сейба', beltId: 3, colStart: Math.round(b3.count * 0.88) % b3.count, rowStart: r3, w: cw, h: ch, amount: ceibaAmt, isOldCeiba: false, hasFissure: false }
      ];
    }
    const ceibas = ceibaSpecs.map(s => {
      const geom = getBuildingGeometry(s.beltId, s.colStart, s.rowStart, s.w || 2, s.h || 2);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return {
        id: s.id, name: s.name, beltId: s.beltId, geom, x: geom.x, y: geom.y,
        phase: 'tree', // 'tree' -> 'fissure' (если hasFissure) | 'depleted' -> mineBuilt: true
        amount: s.amount, maxAmount: s.amount, mineBuilt: false, isOldCeiba: Boolean(s.isOldCeiba),
        hasFissure: s.hasFissure !== false
      };
    });

    // 2. Россыпи Обсидиана на Поясе 4 у самого края лавы (из редактора или скопления 1×1 / 2×1 по кромке)
    let obsidianNodes;
    if (ed && Array.isArray(ed.obsidian) && ed.obsidian.length > 0) {
      obsidianNodes = ed.obsidian.map((o, idx) => {
        const b = BELTS[Math.max(0, Math.min(3, (o.beltId || 4) - 1))];
        const colStart = ((o.col || 0) % b.count + b.count) % b.count;
        const ow = o.w || 1, oh = o.h || 1;
        const rowStart = Math.max(0, Math.min(b.rows - oh, o.row != null ? o.row : 3));
        const geom = getBuildingGeometry(b.id, colStart, rowStart, ow, oh);
        for (const ck of geom.cellKeys) occupied.add(ck);
        return { id: 'obs-' + idx, name: 'Выход обсидиана', beltId: b.id, geom, x: geom.x, y: geom.y, amount: 15, maxAmount: 15 };
      });
    } else {
      const obsSpecs = [
        [0.09, 0, 3, 2], [0.09, 2, 3, 1], [0.09, 1, 2, 1],
        [0.31, 0, 3, 1], [0.31, 1, 3, 2], [0.56, 0, 3, 2],
        [0.56, 2, 3, 2], [0.79, 0, 3, 1], [0.79, 2, 3, 2]
      ];
      obsidianNodes = obsSpecs.map(([frac, dc, row, w], idx) => {
        const colStart = (Math.floor(b4.count * frac) + dc) % b4.count;
        const geom = getBuildingGeometry(4, colStart, row, w, 1);
        for (const ck of geom.cellKeys) occupied.add(ck);
        return { id: 'obs-' + idx, name: 'Выход обсидиана', beltId: 4, geom, x: geom.x, y: geom.y };
      });
    }

    // 2б. Руины Предтеч, 6 Пьедесталов Защитных Големов (2×3) и Серные разломы (из редактора или 6-й канон по дефолту!)
    const defFeat = Math.max(2, Math.round(2 * (b2.count / 30)));
    const rawRuins = (ed && Array.isArray(ed.ruins) && ed.ruins.length > 0) ? ed.ruins
      : [0.00, 0.33, 0.50, 0.83].map(fr => ({ beltId: 4, col: Math.round(b4.count * fr) % b4.count, row: 0, w: defFeat, h: Math.min(defFeat, b4.rows) }));
    const ruins = rawRuins.map((rn, idx) => {
      const b = BELTS[Math.max(0, Math.min(3, (rn.beltId || 4) - 1))];
      const rw = rn.w || 2, rh = Math.min(rn.h || 2, b.rows);
      const colStart = ((rn.col || 0) % b.count + b.count) % b.count;
      const rowStart = Math.max(0, Math.min(b.rows - rh, rn.row || 0));
      const geom = getBuildingGeometry(b.id, colStart, rowStart, rw, rh);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return { id: 'ruin-' + idx, name: 'Руины Предтеч', beltId: b.id, geom, x: geom.x, y: geom.y };
    });
    const rawSockets = (ed && Array.isArray(ed.sockets) && ed.sockets.length > 0) ? ed.sockets
      : [0, 1, 2, 3, 4, 5].map(i => ({ beltId: 4, col: (Math.round(b4.count * ((i + 0.5) / 6)) - 1 + b4.count) % b4.count, row: Math.min(2, Math.max(0, b4.rows - 3)), w: 2, h: Math.min(3, b4.rows) }));
    const sockets = rawSockets.map((sk, idx) => {
      const b = BELTS[Math.max(0, Math.min(3, (sk.beltId || 4) - 1))];
      const sw = sk.w || 2, sh = Math.min(sk.h || 3, b.rows);
      const colStart = ((sk.col || 0) % b.count + b.count) % b.count;
      const rowStart = Math.max(0, Math.min(b.rows - sh, sk.row || 0));
      const geom = getBuildingGeometry(b.id, colStart, rowStart, sw, sh);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return { id: 'sock-' + idx, name: 'Пьедестал Защитного Голема', beltId: b.id, geom, x: geom.x, y: geom.y };
    });
    const fumaroles = (ed && Array.isArray(ed.fumaroles) ? ed.fumaroles : []).map((fm, idx) => {
      const b = BELTS[Math.max(0, Math.min(3, (fm.beltId || 4) - 1))];
      const fw = fm.w || 1, fh = Math.min(fm.h || 1, b.rows);
      const colStart = ((fm.col || 0) % b.count + b.count) % b.count;
      const rowStart = Math.max(0, Math.min(b.rows - fh, fm.row || 0));
      const geom = getBuildingGeometry(b.id, colStart, rowStart, fw, fh);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return { id: 'fum-' + idx, name: 'Серный разлом', beltId: b.id, geom, x: geom.x, y: geom.y };
    });

    // Резервируем клетки стартового Главного склада (ровно над Пирамидой, отступ 1 кл.)
    {
      const b0 = BELTS[0];
      const dw = b0.rows >= 4 ? Math.min(4, b0.count) : 2;
      const dh = Math.min(4, Math.max(1, b0.rows - 1));
      const r0 = b0.rows >= 2 ? 1 : 0;
      const c0 = (b0.count - Math.floor(dw / 2)) % b0.count;
      for (let dr = 0; dr < dh; dr++) for (let dc = 0; dc < dw; dc++) occupied.add(keyCell(1, (c0 + dc) % b0.count, r0 + dr));
    }

    // 3. Бесшовные лесные массивы: из редактора grid_lab.html или дефолт
    const forestCells = new Map();
    if (ed && Array.isArray(ed.forest) && ed.forest.length > 0) {
      for (const rawKey of ed.forest) {
        const [bId, col, row] = String(rawKey).split(':').map(Number);
        const b = BELTS[bId - 1];
        if (!b || row < 0 || row >= b.rows) continue;
        const colIdx = ((col % b.count) + b.count) % b.count;
        const ck = keyCell(b.id, colIdx, row);
        if (occupied.has(ck) || forestCells.has(ck)) continue;
        const geom = getBuildingGeometry(b.id, colIdx, row, 1, 1);
        forestCells.set(ck, { key: ck, beltId: b.id, colIdx, rowIdx: row, wood: woodPerCell, maxWood: woodPerCell, geom, x: geom.x, y: geom.y });
        occupied.add(ck);
      }
    } else {
      function addGrove(beltId, fracStart, colSpan, rowStart, rowEnd) {
        const b = BELTS[beltId - 1];
        let startCol = Math.floor(b.count * fracStart) % b.count;
        for (let dc = 0; dc < colSpan; dc++) {
          const colIdx = (startCol + dc) % b.count;
          for (let rowIdx = rowStart; rowIdx <= Math.min(b.rows - 1, rowEnd); rowIdx++) {
            const ck = keyCell(beltId, colIdx, rowIdx);
            if (occupied.has(ck) || forestCells.has(ck)) continue;
            const geom = getBuildingGeometry(beltId, colIdx, rowIdx, 1, 1);
            forestCells.set(ck, {
              key: ck, beltId, colIdx, rowIdx,
              wood: woodPerCell, maxWood: woodPerCell,
              geom, x: geom.x, y: geom.y
            });
            occupied.add(ck);
          }
        }
      }
      addGrove(1, 0.28, 3, 1, 2);
      addGrove(1, 0.64, 3, 1, 2);
      addGrove(2, 0.04, 4, 0, 1);
      addGrove(2, 0.54, 4, 1, 2);
      addGrove(3, 0.19, 4, 0, 2);
      addGrove(3, 0.85, 4, 1, 2);
    }

    return { forestCells, ceibas, obsidianNodes, pedestals, ruins, sockets, fumaroles };
  }

  // Проверка размещения здания со снэппингом к сетке (поддерживает поворот rotated = true!)
  function canPlaceBuilding(typeId, x, y, state, rotated = false) {
    const def = window.TWD_CONFIG.BUILDINGS[typeId];
    if (!def || !def.buildable) return { ok: false, reason: 'Нельзя построить' };
    if (def.isAtlas) return { ok: true, reason: 'Активировать древний чертёж' };

    if (def.isBridge) {
      const rings = [
        { id: 2, rIn: C2_IN, rOut: C2_OUT, belt: BELTS[0] },
        { id: 3, rIn: C3_IN, rOut: C3_OUT, belt: BELTS[1] },
        { id: 4, rIn: C4_IN, rOut: C4_OUT, belt: BELTS[2] }
      ];
      const p = toPolar(x, y);
      let best = null, bestDist = 20;
      for (const rg of rings) {
        const rMid = (rg.rIn + rg.rOut) / 2;
        const d = Math.abs(p.r - rMid);
        if (d < bestDist) { bestDist = d; best = { ringId: rg.id, rIn: rg.rIn, rOut: rg.rOut, rMid, belt: rg.belt }; }
      }
      if (!best) return { ok: false, reason: 'Наведи на широкое водное кольцо (2, 3 или 4)' };

      // Привязка (снэппинг) моста ровно к ближайшему радиальному лучу сетки
      const b = best.belt;
      let bestRayIdx = -1, bestDiff = 999, bestDeg = p.deg;
      for (let i = 0; i < b.count; i++) {
        if (b.id === 3 && i % (b.count / 6) === 0) continue; // край острова Пояса 3 — не луч
        const rd = getRayDeg(b, i, best.rMid);
        if ((best.ringId === 3 || best.ringId === 4) && ISLAND_CANALS.some(cDeg => angleDiff(rd, cDeg) < 2.2)) {
          continue; // не упираем мост прямо в древнюю радиальную канаву-перегородку
        }
        const diff = angleDiff(p.deg, rd);
        if (diff < bestDiff) { bestDiff = diff; bestRayIdx = i; bestDeg = rd; }
      }
      if (bestRayIdx < 0) return { ok: false, reason: 'Здесь нет луча для моста' };

      const bridges = state.bridges || [];
      const minGapDeg = Math.max(b.step * 0.9, 6);
      if (bridges.some(br => br.ringId === best.ringId && (br.rayIdx === bestRayIdx || angleDiff(br.deg, bestDeg) < minGapDeg))) {
        return { ok: false, reason: 'На этом луче уже стоит мост' };
      }
      const pt = polar(best.rMid, bestDeg);
      return {
        ok: true,
        bridge: {
          ringId: best.ringId, rIn: best.rIn, rOut: best.rOut, rMid: best.rMid,
          beltId: b.id, rayIdx: bestRayIdx, deg: bestDeg, x: pt.x, y: pt.y
        }
      };
    }

    if (def.isStream || def.isDeleteStream) {
      const seg = findNearestStreamSeg(x, y, state);
      if (!seg) return { ok: false, reason: 'Наведи на радиальную линию сетки' };
      if (seg.blocked) return { ok: false, seg, reason: seg.reason };
      if (def.isStream && (state.builtSegs.has(seg.key) || state.buildingSegs.has(seg.key))) {
        return { ok: false, seg, reason: state.builtSegs.has(seg.key) ? 'Ручей уже проложен' : 'Ручей уже строится' };
      }
      if (def.isDeleteStream && !state.builtSegs.has(seg.key) && !state.buildingSegs.has(seg.key)) {
        return { ok: false, seg, reason: 'Здесь нет ручья' };
      }
      // Запрет тянуть ручей сквозь центр уже стоящего 2×1 / 2×2 здания, сквозь лес или Сейбу
      if (def.isStream) {
        if (state.forestCells && state.forestCells.size > 0) {
          const colLeft = (seg.rayIdx - 1 + seg.b.count) % seg.b.count;
          const colRight = seg.rayIdx;
          const hasLeft = state.forestCells.has(keyCell(seg.b.id, colLeft, seg.rowIdx));
          const hasRight = state.forestCells.has(keyCell(seg.b.id, colRight, seg.rowIdx));
          if (hasLeft && hasRight) {
            return { ok: false, seg, reason: 'Мешает лес — сначала выруби просеку Лесопилкой' };
          }
        }
        const blockedRects = [
          ...(state.ceibas || []).map(x => ({ geom: x.geom, msg: 'Мешает древняя Сейба' })),
          ...(state.pedestals || []).map(x => ({ geom: x.geom, msg: 'Мешает Священный постамент' })),
          ...(state.sockets || []).map(x => ({ geom: x.geom, msg: 'Мешает пьедестал Защитного голема' })),
          ...(state.ruins || []).map(x => ({ geom: x.geom, msg: 'Мешают Руины Предтеч' })),
          ...(state.obsidianNodes || []).map(x => ({ geom: x.geom, msg: 'Мешают залежи обсидиана' })),
          ...(state.fumaroles || []).map(x => ({ geom: x.geom, msg: 'Мешает Серный разлом' }))
        ];
        for (const item of blockedRects) {
          if (!item.geom || item.geom.beltId !== seg.b.id) continue;
          const g = item.geom;
          if (seg.rowIdx < g.rowStart || seg.rowIdx >= g.rowStart + (g.spanH || 1)) continue;
          for (let dc = 1; dc < (g.spanW || 1); dc++) {
            if (((g.colStart + dc) % seg.b.count) === seg.rayIdx) {
              return { ok: false, seg, reason: item.msg };
            }
          }
        }
        for (const other of state.buildings) {
          if (!other.geom || other.beltId !== seg.b.id || (other.geom.spanW || 1) < 2) continue;
          const g = other.geom;
          if (seg.rowIdx < g.rowStart || seg.rowIdx >= g.rowStart + g.spanH) continue;
          for (let dc = 1; dc < g.spanW; dc++) {
            if (((g.colStart + dc) % seg.b.count) === seg.rayIdx) {
              return { ok: false, seg, reason: 'Мешает постройка' };
            }
          }
        }
        // Тултип-подсказка, если в этой секции пока нет подвода воды (сухой отросток)
        const ws = state.waterCache;
        let hasFeed = (seg.b.id === 1 && seg.rowIdx === 0);
        if (!hasFeed && seg.rowIdx > 0) {
          const prevKey = keySeg(seg.b.id, seg.rayIdx, seg.rowIdx - 1);
          if (state.builtSegs.has(prevKey) || state.buildingSegs.has(prevKey)) hasFeed = true;
        }
        if (!hasFeed && seg.rowIdx === 0 && ws) {
          if (seg.b.id === 2 && ws.isR2At(seg.rayDeg)) hasFeed = true;
          else if (seg.b.id === 3 && ws.isR3At(seg.rayDeg)) hasFeed = true;
          else if (seg.b.id === 4 && ws.isR4At(seg.rayDeg)) hasFeed = true;
        }
        if (!hasFeed) {
          return { ok: true, seg, dryHint: 'Нет тока воды — начни ручей от рва Пирамиды (Пояс 1)' };
        }
      }
      return { ok: true, seg };
    }

    // Шахта копала: ставится строго поверх Янтарного разлома под усохшей Сейбой!
    if (def.onPedestalOnly) {
      const peds = state.pedestals || [];
      let best = null, bestD = 58;
      for (const p of peds) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (!best) return { ok: false, reason: 'Алтарь ставится только на Священный постамент (🏛️)!' };
      if (best.altarBuilt) return { ok: false, geom: best.geom, reason: 'На этом постаменте уже стоит Алтарь!' };
      return { ok: true, geom: best.geom, pedestalId: best.id };
    }

    if (def.onFissureOnly) {
      const fissure = findNearestCeiba(state, x, y, 'fissure', 38);
      if (!fissure) return { ok: false, reason: 'Ставится только на Янтарный разлом под усохшей Сейбой!' };
      if (fissure.mineBuilt) return { ok: false, geom: fissure.geom, reason: 'На этом разломе уже стоит Шахта!' };
      const b = BELTS[fissure.beltId - 1];
      const g = fissure.geom;
      let hasHot = false;
      for (let dr = 0; dr < g.spanH; dr++) {
        for (let dc = 0; dc < g.spanW; dc++) {
          if (!isCellCooled(b, (g.colStart + dc) % b.count, g.rowStart + dr, state)) hasHot = true;
        }
      }
      return { ok: true, geom: g, fissureId: fissure.id, hotHint: hasHot ? '🔥 Жарко: стройка дольше и риск ожога!' : null };
    }

    const hit = getCellAt(x, y);
    if (!hit) return { ok: false, reason: 'Наведи на ячейку сетки' };

    const b = hit.belt;
    const rawW = def.spanW || 1;
    const rawH = def.spanH || 1;
    const spanW = rotated ? rawH : rawW;
    const spanH = rotated ? rawW : rawH;
    if (spanH > b.rows) return { ok: false, reason: 'Здание не влезает по глубине пояса (нажми R для поворота)' };

    // Центрируем здание ровно под курсором мыши (а не держим за угол!)
    let rowStart = Math.max(0, Math.min(b.rows - spanH, hit.rowIdx - Math.floor(spanH / 2)));
    let colStart = ((hit.colIdx - Math.floor(spanW / 2)) % b.count + b.count) % b.count;

    // В Поясе 3 удерживаем здание внутри того же острова, на который наведён курсор!
    if (b.id === 3 && spanW > 1) {
      const perIsland = b.count / 6;
      const hitIsl = Math.floor(hit.colIdx / perIsland);
      const islBase = hitIsl * perIsland;
      const localCenter = (hit.colIdx % perIsland) - Math.floor(spanW / 2);
      const clampedLocal = Math.max(0, Math.min(perIsland - spanW, localCenter));
      colStart = islBase + clampedLocal;
    }

    const geom = getBuildingGeometry(b.id, colStart, rowStart, spanW, spanH);

    // Разрешаем стройку на горячей земле (без запрета!), но с предупреждением о долгой стройке и перегреве
    let hasHotCell = false;
    for (let dr = 0; dr < spanH && !hasHotCell; dr++) {
      for (let dc = 0; dc < spanW && !hasHotCell; dc++) {
        if (!isCellCooled(b, (colStart + dc) % b.count, rowStart + dr, state)) hasHotCell = true;
      }
    }

    // Проверка занятости ячеек постройками, ручьями, лесом, Сейбами и обсидианом
    for (const other of state.buildings) {
      if (!other.geom) continue;
      for (const ck of geom.cellKeys) {
        if (other.geom.cellKeys.includes(ck)) {
          return { ok: false, geom, reason: 'Ячейка уже занята постройкой' };
        }
      }
    }
    if (spanW >= 2) {
      for (let dr = 0; dr < spanH; dr++) {
        for (let dc = 1; dc < spanW; dc++) {
          const sk = keySeg(b.id, (colStart + dc) % b.count, rowStart + dr);
          if (state.builtSegs.has(sk) || state.buildingSegs.has(sk)) {
            return { ok: false, geom, reason: 'Мешает ручей — сначала снеси его' };
          }
        }
      }
    }
    if (state.pedestals) {
      for (const ped of state.pedestals) {
        if (!ped.geom) continue;
        for (const ck of geom.cellKeys) {
          if (ped.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: 'Священный постамент — здесь можно строить только Алтарь даров!' };
          }
        }
      }
    }
    if (state.sockets) {
      for (const skt of state.sockets) {
        if (!skt.geom) continue;
        for (const ck of geom.cellKeys) {
          if (skt.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: 'Древнее гнездо — зарезервировано под Защитного голема' };
          }
        }
      }
    }
    if (state.forestCells) {
      for (const ck of geom.cellKeys) {
        if (state.forestCells.has(ck)) {
          return { ok: false, geom, reason: 'Здесь лес — сначала выруби его Лесопилкой' };
        }
      }
    }
    if (state.piles && state.piles.length > 0) {
      for (const p of state.piles) {
        if (p.cells && p.cells.length > 0) {
          for (const cl of p.cells) {
            if (geom.cellKeys.includes(keyCell(cl.beltId, cl.col, cl.row))) {
              const msg = p.type === 'wood'
                ? 'Мешает завал валежника — сначала разбери его'
                : p.type === 'foodRaw'
                  ? 'Мешают заросли маиса — сначала собери их'
                  : 'Мешает куча ресурсов — сначала забери её';
              return { ok: false, geom, reason: msg };
            }
          }
        } else if (isPointInBuilding(p.x, p.y, geom, 2)) {
          return { ok: false, geom, reason: p.type === 'wood' ? 'Мешает завал валежника' : 'Мешают заросли маиса' };
        }
      }
    }
    if (state.ceibas) {
      for (const cb of state.ceibas) {
        if (cb.phase === 'depleted') continue;
        for (const ck of geom.cellKeys) {
          if (cb.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: cb.phase === 'tree' ? 'Занято Священной Сейбой' : 'Здесь Янтарный разлом (только под Шахту)' };
          }
        }
      }
    }
    if (state.obsidianNodes) {
      for (const obs of state.obsidianNodes) {
        for (const ck of geom.cellKeys) {
          if (obs.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: 'Занято залежами обсидиана' };
          }
        }
      }
    }
    if (state.ruins) {
      for (const rn of state.ruins) {
        for (const ck of geom.cellKeys) {
          if (rn.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: 'Занято Руинами Предтеч' };
          }
        }
      }
    }
    if (state.fumaroles) {
      for (const fm of state.fumaroles) {
        for (const ck of geom.cellKeys) {
          if (fm.geom.cellKeys.includes(ck)) {
            return { ok: false, geom, reason: 'Здесь Серный разлом — строить нельзя!' };
          }
        }
      }
    }

    // Пространственные условия для Лесопилки, Сборщика копала и Поля маиса
    if (typeId === 'sawmill') {
      if (getForestInRadius(state, geom.x, geom.y).length === 0) {
        return { ok: false, geom, reason: 'Ставь Лесопилку рядом с лесным массивом!' };
      }
    }
    if (typeId === 'copal_collector') {
      const rad = (window.TWD_CONFIG && window.TWD_CONFIG.COPAL_COLLECTOR_RADIUS) || 68;
      if (!findNearestCeiba(state, geom.x, geom.y, 'tree', rad)) {
        return { ok: false, geom, reason: 'Ставь Сборщик рядом со Священной Сейбой!' };
      }
    }
    if (def.isField) {
      if (!isWithinAnyFarmRadius(state, geom.x, geom.y)) {
        return { ok: false, geom, reason: 'Клади Поле в радиусе от Фермы маиса!' };
      }
    }

    return { ok: true, geom, hotHint: hasHotCell ? '🔥 Жарко: стройка дольше (0.55×) и выше риск ожога!' : null };
  }

  // Стартовые природные кучи (из редактора grid_lab.html: соседние 1×1 клетки объединяются в один юнит-кластер!)
  function createStarterPiles() {
    const ed = getSavedEditorMap();
    const out = [];
    if (ed && Array.isArray(ed.piles) && ed.piles.length > 0) {
      // Раскладываем все элементы в 1×1 клетки и склеиваем смежные по стороне одного типа в единые юниты (BFS)
      const cellMap = new Map();
      for (const pl of ed.piles) {
        const b = BELTS[Math.max(0, Math.min(3, (pl.beltId || 1) - 1))];
        const pw = pl.w || 1, ph = pl.h || 1;
        const type = pl.type || 'wood';
        for (let dr = 0; dr < ph; dr++) {
          for (let dc = 0; dc < pw; dc++) {
            const col = (((pl.col || 0) + dc) % b.count + b.count) % b.count;
            const row = Math.max(0, Math.min(b.rows - 1, (pl.row || 0) + dr));
            const k = `${type}:${b.id}:${col}:${row}`;
            if (!cellMap.has(k)) cellMap.set(k, { key: k, type, beltId: b.id, b, col, row });
          }
        }
      }
      const visited = new Set();
      let clusterIdx = 0;
      for (const item of cellMap.values()) {
        if (visited.has(item.key)) continue;
        const queue = [item];
        visited.add(item.key);
        const group = [];
        while (queue.length > 0) {
          const cur = queue.shift();
          group.push(cur);
          const cnt = cur.b.count;
          const perIsl = cnt / 6;
          const isl0 = Math.floor(cur.col / perIsl);
          const neighs = [
            [(cur.col + 1) % cnt, cur.row],
            [(cur.col - 1 + cnt) % cnt, cur.row],
            [cur.col, cur.row + 1],
            [cur.col, cur.row - 1]
          ];
          for (const [nc, nr] of neighs) {
            if (nr < 0 || nr >= cur.b.rows) continue;
            if (cur.beltId === 3 && Math.floor(nc / perIsl) !== isl0) continue;
            const nk = `${cur.type}:${cur.beltId}:${nc}:${nr}`;
            if (!visited.has(nk) && cellMap.has(nk)) {
              visited.add(nk);
              queue.push(cellMap.get(nk));
            }
          }
        }
        const cells = group.map(gItem => {
          const geom = getBuildingGeometry(gItem.beltId, gItem.col, gItem.row, 1, 1);
          return { beltId: gItem.beltId, col: gItem.col, row: gItem.row, geom, x: geom.x, y: geom.y };
        });
        const cx = cells.reduce((s, c) => s + c.x, 0) / cells.length;
        const cy = cells.reduce((s, c) => s + c.y, 0) / cells.length;
        // Сортируем секции от центра кластера к краям — при сборе .pop() всегда будет откусывать крайнюю секцию!
        cells.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
        const dFact = Math.max(1, (BELTS[0].rows / 3) * (BELTS[0].count / 18));
        const unitWeight = (item.type === 'foodRaw' ? 22 : 36) / dFact;
        const amt = Math.max(24, Math.round(unitWeight * cells.length));
        const maxW = Math.min(8, Math.max(3, Math.round(cells.length / Math.sqrt(dFact)) + 1));
        out.push({
          id: 'pile-' + (clusterIdx++),
          type: item.type,
          amount: amt,
          maxAmount: amt,
          x: cx,
          y: cy,
          cells,
          initialCellCount: cells.length,
          workers: 0,
          maxWorkers: maxW
        });
      }
    } else {
      const specs = [
        // Край Пояса 1 и Пояс 2 — подальше от Главного склада, чтобы ощущалась логистика
        { type: 'wood',    amount: 65, r: 84,  deg: -145 },
        { type: 'wood',    amount: 60, r: 84,  deg: 165 },
        { type: 'wood',    amount: 62, r: 118, deg: -30 },
        { type: 'wood',    amount: 70, r: 126, deg: 60 },
        { type: 'foodRaw', amount: 30, r: 84,  deg: -65 },
        { type: 'foodRaw', amount: 34, r: 122, deg: 115 }
      ];
      specs.forEach((s, i) => {
        const p = polar(s.r, s.deg);
        out.push({ id: 'pile-' + i, ...s, maxAmount: s.amount, x: p.x, y: p.y, workers: 0, maxWorkers: 5 });
      });
    }
    return out;
  }

  function getPointBeltAndRow(x, y) {
    const hit = getCellAt(x, y);
    return hit ? { b: hit.belt, colIdx: hit.colIdx, rowIdx: hit.rowIdx } : null;
  }

  function createFernMask() {
    const c = document.createElement('canvas'); c.width = 180; c.height = 180;
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, 180, 180);
    return { canvas: c, ctx };
  }

  function trampleFern(fernMask, wx, wy) {
    const mx = (wx / WORLD_SIZE) * 180, my = (wy / WORLD_SIZE) * 180;
    fernMask.ctx.fillStyle = 'rgba(20, 14, 10, 0.05)';
    fernMask.ctx.beginPath(); fernMask.ctx.arc(mx, my, 2.0, 0, Math.PI * 2); fernMask.ctx.fill();
  }

  // Навигационная сетка и A* обход построек + Пирамиды (шаг 4px, 180×180 — между соседними домами всегда остаётся проулок)
  const NAV_STEP = 4;
  const NAV_N = Math.ceil(WORLD_SIZE / NAV_STEP);
  const NAV_SIZE = NAV_N * NAV_N;
  const NAV_WALL_OUTSIDE = -3;
  const NAV_WALL_PYRAMID = -2;
  const NAV_WALL_NATURE = -4;
  const NAV_FOREST = -5;
  const NAV_FREE = -1;

  // Переиспользуемые буферы для A* без аллокаций на каждый поиск
  const _gScore = new Float32Array(NAV_SIZE);
  const _cameFrom = new Int32Array(NAV_SIZE);
  const _seenStamp = new Uint32Array(NAV_SIZE);
  const _closedStamp = new Uint32Array(NAV_SIZE);
  let _curStamp = 0;

  function isPointInBuilding(x, y, g, pad) {
    const { r, deg } = toPolar(x, y);
    const rMin = g.rIn - pad, rMax = g.rOut + pad;
    if (rMin >= rMax || r < rMin || r > rMax) return false;
    const padDeg = radToDeg(pad / Math.max(20, r));
    const aStart = g.a0 - padDeg, aEnd = g.a1 + padDeg;
    if (aStart >= aEnd) return false;
    return inArc(deg, aStart, aEnd);
  }

  function isPointInPyramid(x, y) {
    const dx = Math.abs(x - CX), dy = Math.abs(y - CY);
    return dx < 29.5 && dy < 29.5 && (dx * dx + dy * dy) < (38.5 * 38.5);
  }

  function rebuildNavGrid(state) {
    const grid = (state.navGrid && state.navGrid.length === NAV_SIZE) ? state.navGrid : new Int16Array(NAV_SIZE);
    const idToIdx = new Map();
    const bList = state.buildings || [];
    for (let i = 0; i < bList.length; i++) idToIdx.set(bList[i].id, i);
    const woodPileCells = new Set();
    if (state.piles && state.piles.length > 0) {
      for (const p of state.piles) {
        if (p.type !== 'wood' || !p.cells) continue;
        for (const cl of p.cells) woodPileCells.add(keyCell(cl.beltId, cl.col, cl.row));
      }
    }

    for (let gy = 0; gy < NAV_N; gy++) {
      const wy = (gy + 0.5) * NAV_STEP;
      for (let gx = 0; gx < NAV_N; gx++) {
        const wx = (gx + 0.5) * NAV_STEP;
        const idx = gy * NAV_N + gx;
        const dist = Math.hypot(wx - CX, wy - CY);
        if (dist > PLATEAU_RADIUS - 2) {
          grid[idx] = NAV_WALL_OUTSIDE;
          continue;
        }
        if (isPointInPyramid(wx, wy)) {
          grid[idx] = NAV_WALL_PYRAMID;
          continue;
        }
        let owner = NAV_FREE;
        for (let bi = 0; bi < bList.length; bi++) {
          const bld = bList[bi];
          if (!bld.geom || bld.typeId === 'field') continue; // По полям маиса можно спокойно ходить!
          // Отрицательный pad (-2.2px) блокирует только центр здания, оставляя проулок между соседними домами
          if (isPointInBuilding(wx, wy, bld.geom, -2.2)) {
            owner = bi;
            break;
          }
        }
        if (owner === NAV_FREE && dist >= PYRAMID_RADIUS + 0.5 && dist <= PYRAMID_RADIUS + MOAT_W - 0.5) {
          const deg = radToDeg(Math.atan2(wy - CY, wx - CX));
          const onPyrBridge = [-90, 0, 90, 180].some(bd => angleDiff(deg, bd) <= 13);
          if (!onPyrBridge) owner = NAV_WALL_OUTSIDE; // Ров Пирамиды непроходим без моста!
        }
        if (owner === NAV_FREE && state.waterCache) {
          const ws = state.waterCache;
          const deg = radToDeg(Math.atan2(wy - CY, wx - CX));
          let floodedRing = 0;
          if (dist >= C2_IN + 1 && dist <= C2_OUT - 1 && ws.isR2At(deg)) floodedRing = 2;
          else if (dist >= C3_IN + 1 && dist <= C3_OUT - 1 && ws.isR3At(deg)) floodedRing = 3;
          else if (dist >= C4_IN + 1 && dist <= C4_OUT - 1 && ws.isR4At(deg)) floodedRing = 4;
          if (floodedRing > 0) {
            const bridges = state.bridges || [];
            const hasBridge = bridges.some(br => br.ringId === floodedRing && angleDiff(br.deg, deg) <= 8.0);
            if (!hasBridge) owner = NAV_WALL_OUTSIDE; // По залитому кольцу ходить НЕЛЬЗЯ — только через мост!
          }
        }
        if (owner === NAV_FREE && state.ceibas) {
          for (const cb of state.ceibas) {
            if (cb.phase === 'tree' && isPointInBuilding(wx, wy, cb.geom, 2.2)) { owner = NAV_WALL_NATURE; break; }
          }
        }
        if (owner === NAV_FREE && state.obsidianNodes) {
          for (const obs of state.obsidianNodes) {
            if (isPointInBuilding(wx, wy, obs.geom, 2.0)) { owner = NAV_WALL_NATURE; break; }
          }
        }
        if (owner === NAV_FREE && ((state.forestCells && state.forestCells.size > 0) || woodPileCells.size > 0)) {
          const hit = getCellAt(wx, wy);
          if (hit) {
            const ck = keyCell(hit.belt.id, hit.colIdx, hit.rowIdx);
            if (woodPileCells.has(ck)) owner = NAV_WALL_NATURE;
            else if (state.forestCells && state.forestCells.has(ck)) owner = NAV_FOREST;
          }
        }
        grid[idx] = owner;
      }
    }
    state.navGrid = grid;
    state.navIdToIdx = idToIdx;
    state.navVersion = (state.navVersion || 0) + 1;
  }

  function getNavOwnerAt(state, x, y) {
    if (!state.navGrid) return NAV_FREE;
    const gx = Math.max(0, Math.min(NAV_N - 1, Math.floor(x / NAV_STEP)));
    const gy = Math.max(0, Math.min(NAV_N - 1, Math.floor(y / NAV_STEP)));
    return state.navGrid[gy * NAV_N + gx];
  }

  function isCellWalkableFree(owner, ignoreIdx) {
    return owner === NAV_FREE || (ignoreIdx >= 0 && owner === ignoreIdx);
  }

  function isSegmentClear(state, x1, y1, x2, y2, ignoreIdx) {
    if (!state.navGrid) return true;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(dist / 3.5));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const owner = getNavOwnerAt(state, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      if (!isCellWalkableFree(owner, ignoreIdx)) return false;
    }
    return true;
  }

  function findFreePointNear(state, x, y) {
    if (!state.navGrid || getNavOwnerAt(state, x, y) === NAV_FREE) return { x, y };
    for (let rad = 6; rad <= 42; rad += 6) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const nx = x + Math.cos(ang) * rad;
        const ny = y + Math.sin(ang) * rad;
        if (getNavOwnerAt(state, nx, ny) === NAV_FREE) return { x: nx, y: ny };
      }
    }
    return { x, y };
  }

  // Быстрый A* с мягкими штрафами за препятствия (всегда обходит дома/Пирамиду, но никогда не зависает в тупике)
  const _DIRS = [
    [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [1, 1, 1.4142]
  ];

  function findPath(state, sx, sy, tx, ty, ignoreBuildingId) {
    if (!state.navGrid) rebuildNavGrid(state);
    const ignoreIdx = (ignoreBuildingId && state.navIdToIdx && state.navIdToIdx.has(ignoreBuildingId))
      ? state.navIdToIdx.get(ignoreBuildingId)
      : -1;

    // Быстрый путь: если отрезок полностью чистый — A* не нужен
    if (isSegmentClear(state, sx, sy, tx, ty, ignoreIdx)) {
      return [{ x: tx, y: ty }];
    }

    const sgx = Math.max(0, Math.min(NAV_N - 1, Math.floor(sx / NAV_STEP)));
    const sgy = Math.max(0, Math.min(NAV_N - 1, Math.floor(sy / NAV_STEP)));
    const tgx = Math.max(0, Math.min(NAV_N - 1, Math.floor(tx / NAV_STEP)));
    const tgy = Math.max(0, Math.min(NAV_N - 1, Math.floor(ty / NAV_STEP)));
    const startIdx = sgy * NAV_N + sgx;
    const goalIdx = tgy * NAV_N + tgx;
    if (startIdx === goalIdx) return [{ x: tx, y: ty }];

    const grid = state.navGrid;
    _curStamp++;
    if (_curStamp >= 0xFFFFFFF0) { _seenStamp.fill(0); _closedStamp.fill(0); _curStamp = 1; }
    const stamp = _curStamp;

    // Минимальная бинарная куча (индекс узла + fScore)
    const heapNodes = [startIdx];
    const heapF = [Math.hypot(tgx - sgx, tgy - sgy)];
    _seenStamp[startIdx] = stamp;
    _gScore[startIdx] = 0;
    _cameFrom[startIdx] = -1;

    function heapPush(node, f) {
      let i = heapNodes.length;
      heapNodes.push(node);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        const tn = heapNodes[p]; heapNodes[p] = heapNodes[i]; heapNodes[i] = tn;
        const tf = heapF[p]; heapF[p] = heapF[i]; heapF[i] = tf;
        i = p;
      }
    }
    function heapPop() {
      const top = heapNodes[0];
      const lastN = heapNodes.pop();
      const lastF = heapF.pop();
      if (heapNodes.length > 0) {
        heapNodes[0] = lastN;
        heapF[0] = lastF;
        let i = 0, len = heapNodes.length;
        while (true) {
          let l = i * 2 + 1, r = l + 1, s = i;
          if (l < len && heapF[l] < heapF[s]) s = l;
          if (r < len && heapF[r] < heapF[s]) s = r;
          if (s === i) break;
          const tn = heapNodes[i]; heapNodes[i] = heapNodes[s]; heapNodes[s] = tn;
          const tf = heapF[i]; heapF[i] = heapF[s]; heapF[s] = tf;
          i = s;
        }
      }
      return top;
    }

    let found = false;
    let iter = 0;
    const MAX_ITER = 4500;

    while (heapNodes.length > 0 && iter < MAX_ITER) {
      const cur = heapPop();
      if (_closedStamp[cur] === stamp) continue;
      _closedStamp[cur] = stamp;
      if (cur === goalIdx) { found = true; break; }
      iter++;

      const cx = cur % NAV_N;
      const cy = (cur / NAV_N) | 0;
      const curG = _gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = cx + _DIRS[d][0];
        const ny = cy + _DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= NAV_N || ny >= NAV_N) continue;
        const nIdx = ny * NAV_N + nx;
        if (_closedStamp[nIdx] === stamp) continue;

        const owner = grid[nIdx];
        if (owner === NAV_WALL_OUTSIDE) continue;

        // Запрещаем срезать угол по диагонали через стенку здания/Пирамиды
        let stepMult = 1;
        if (d >= 4) {
          const o1 = grid[cy * NAV_N + nx];
          const o2 = grid[ny * NAV_N + cx];
          if (!isCellWalkableFree(o1, ignoreIdx) || !isCellWalkableFree(o2, ignoreIdx)) {
            stepMult = 14;
          }
        }

        let cellCost = 1;
        if (owner === NAV_WALL_PYRAMID) cellCost = 85;
        else if (owner === NAV_WALL_NATURE) cellCost = 50;
        else if (owner === NAV_FOREST) cellCost = 6;
        else if (owner !== NAV_FREE && owner !== ignoreIdx) cellCost = 42;

        const ng = curG + _DIRS[d][2] * cellCost * stepMult;
        if (_seenStamp[nIdx] !== stamp || ng < _gScore[nIdx]) {
          _seenStamp[nIdx] = stamp;
          _gScore[nIdx] = ng;
          _cameFrom[nIdx] = cur;
          const h = Math.hypot(tgx - nx, tgy - ny);
          heapPush(nIdx, ng + h);
        }
      }
    }

    if (!found) return null;

    // Восстанавливаем цепочку точек
    const raw = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const gx = cur % NAV_N;
      const gy = (cur / NAV_N) | 0;
      raw.push({ x: (gx + 0.5) * NAV_STEP, y: (gy + 0.5) * NAV_STEP });
      cur = _cameFrom[cur];
    }
    raw.reverse();
    if (raw.length > 0) raw[raw.length - 1] = { x: tx, y: ty };
    else raw.push({ x: tx, y: ty });

    // Сглаживание пути (string pulling) — убираем зигзаги сетки
    const smooth = [];
    let anchorX = sx, anchorY = sy;
    let i = 0;
    while (i < raw.length) {
      let furthest = i;
      for (let j = raw.length - 1; j > i; j--) {
        if (isSegmentClear(state, anchorX, anchorY, raw[j].x, raw[j].y, ignoreIdx)) {
          furthest = j;
          break;
        }
      }
      smooth.push(raw[furthest]);
      anchorX = raw[furthest].x;
      anchorY = raw[furthest].y;
      i = furthest + 1;
    }
    return smooth;
  }

  return {
    WORLD_SIZE, CX, CY, PYRAMID_RADIUS, MOAT_W, ROW_H, CANAL_W, RING5_W,
    BELTS, C2_IN, C2_OUT, C3_IN, C3_OUT, C4_IN, C4_OUT, C5_IN, C5_OUT,
    PLATEAU_RADIUS, LAVA_RADIUS, GRID_START_DEG,
    RING2_ARCS, SHURIKEN_BLADES, ISLAND_CANALS,
    degToRad, radToDeg, normDeg, angleDiff, inArc, polar, toPolar,
    keySeg, keyCell, applyBeltCounts, getCellAngles, getRayDeg, isOnAncientRadialCanal, computeWaterState,
    isCellWaterCooled, initCellTemps, updateCellTemps, getCellTemp, isCellCooled,
    getCellAt, findNearestStreamSeg, getBuildingGeometry, canPlaceBuilding,
    createMapFeatures, getForestInRadius, findNearestCeiba, isWithinAnyFarmRadius,
    createStarterPiles, getPointBeltAndRow, createFernMask, trampleFern,
    rebuildNavGrid, isSegmentClear, findPath, findFreePointNear
  };
})();
