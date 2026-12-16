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
    { id: 1, rows: 3, count: 18, step: 20,      rIn: 47,    rOut: 92    }, // 3*18 = 54
    { id: 2, rows: 3, count: 30, step: 12,      rIn: 100.5, rOut: 145.5 }, // 3*30 = 90
    { id: 3, rows: 4, count: 42, step: 360 / 42, rIn: 154,  rOut: 214   }, // 4*42 = 168 (6 островов × 7)
    { id: 4, rows: 4, count: 54, step: 360 / 54, rIn: 222.5, rOut: 282.5 } // 4*54 = 216 (итого 528)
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

  function applyBeltCounts(counts) {
    if (!Array.isArray(counts) || counts.length !== 4) return;
    for (let i = 0; i < 4; i++) {
      const n = Math.max(6, Math.min(84, Math.round(Number(counts[i]) / 6) * 6));
      if (!Number.isFinite(n)) continue;
      BELTS[i].count = n;
      BELTS[i].step = 360 / n;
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
    const steps = waterLevel - (ringNum - 1);
    if (steps < 0) return -1;
    return Math.min(180, (steps + 1) * 45);
  }

  // Полный расчёт водной сети по текущим builtSegs, waterLevel и mapLayout
  function computeWaterState(state) {
    const { builtSegs, waterLevel, mapLayout } = state;
    const wateredSegs = new Set();
    const b1 = BELTS[0], b2 = BELTS[1], b3 = BELTS[2], b4 = BELTS[3];

    if (waterLevel <= 0) {
      // На уровне 0 вода есть только у Пирамиды (ров) и пробивает ручьи максимум на 1 секцию (ряд 0 Пояса 1)
      for (let i = 0; i < b1.count; i++) {
        const k = keySeg(1, i, 0);
        if (builtSegs.has(k)) wateredSegs.add(k);
      }
      return {
        wateredSegs, fedArcs2: new Set(), fedBlades: new Set(),
        isR2At: () => false, isR3At: () => false, isR4At: () => false, isR5At: () => false
      };
    }

    // 1. Пояс 1 (от Кольца 1 наружу)
    for (let i = 0; i < b1.count; i++) {
      for (let r = 0; r < b1.rows; r++) {
        const k = keySeg(1, i, r);
        if (builtSegs.has(k)) wateredSegs.add(k); else break;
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

    // 3. Пояс 2
    const maxRow2 = waterLevel >= 2 ? b2.rows : 2;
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
        const maxR3 = waterLevel >= 3 ? b3.rows : 2;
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
    const maxRow4 = waterLevel >= 4 ? b4.rows : (waterLevel === 3 ? 2 : 0);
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

    return { wateredSegs, fedArcs2, fedBlades, isR2At, isR3At, isR4At, isR5At };
  }

  // Мгновенная проверка: остужается ли клетка водой прямо сейчас (целевая температура 0 или 1)
  function isCellWaterCooled(b, colIdx, rowIdx, state) {
    if (state.waterLevel <= 0) return b.id === 1 && rowIdx <= 1;
    if (b.id === 1) return true;
    const ws = state.waterCache;
    const ang = getCellAngles(b, colIdx, b.rIn + (rowIdx + 0.5) * ROW_H);
    const midDeg = (ang.a0 + ang.a1) / 2;

    // 1. Остужение от соседнего залитого ручья
    const leftIdx = colIdx;
    const rightIdx = (colIdx + 1) % b.count;
    const prevIdx = (colIdx - 1 + b.count) % b.count;
    const nextIdx = (colIdx + 2) % b.count;
    if (
      ws.wateredSegs.has(keySeg(b.id, leftIdx, rowIdx)) ||
      ws.wateredSegs.has(keySeg(b.id, rightIdx, rowIdx)) ||
      ws.wateredSegs.has(keySeg(b.id, prevIdx, rowIdx)) ||
      ws.wateredSegs.has(keySeg(b.id, nextIdx, rowIdx))
    ) return true;

    // 2. Остужение от древних колец/глифов
    if (state.mapLayout === 'even') {
      if (b.id === 2) return ws.isR2At(midDeg);
      if (b.id === 3) return rowIdx < 2 ? ws.isR3At(midDeg) : ws.isR4At(midDeg);
      if (b.id === 4) return rowIdx < 2 ? ws.isR4At(midDeg) : ws.isR5At(midDeg);
      return false;
    }

    if (b.id === 2) {
      return RING2_ARCS.some(a => ws.fedArcs2.has(a.id) && inArc(midDeg, a.a0 - 7.5, a.a1 + 7.5));
    }
    if (b.id === 3) {
      if (rowIdx < 2) return SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.inA0 - 5, bl.stepDeg + 5));
      return state.waterLevel >= 3 && SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.stepDeg - 5, bl.outA1 + 5));
    }
    if (b.id === 4) {
      if (rowIdx < 2) return state.waterLevel >= 3 && SHURIKEN_BLADES.some(bl => ws.fedBlades.has(bl.id) && inArc(midDeg, bl.stepDeg - 5, bl.outA1 + 5));
      return ws.isR5At(midDeg);
    }
    return false;
  }

  function initCellTemps(state) {
    state.cellTemp = {};
    for (const b of BELTS) {
      for (let r = 0; r < b.rows; r++) {
        for (let c = 0; c < b.count; c++) {
          state.cellTemp[keyCell(b.id, c, r)] = isCellWaterCooled(b, c, r, state) ? 0 : 1;
        }
      }
    }
  }

  function updateCellTemps(state, dt, heatMult = 1.0) {
    if (!state.cellTemp) initCellTemps(state);
    const C = window.TWD_CONFIG;
    const coolStep = dt / (C.GROUND_COOL_SEC || 4.0);
    const heatStep = (dt * heatMult) / (C.GROUND_HEAT_SEC || 18.0);
    for (const b of BELTS) {
      for (let r = 0; r < b.rows; r++) {
        for (let c = 0; c < b.count; c++) {
          const k = keyCell(b.id, c, r);
          const cur = state.cellTemp[k] ?? 1;
          const target = isCellWaterCooled(b, c, r, state) ? 0 : 1;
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
        const rowIdx = Math.min(b.rows - 1, Math.floor((r - b.rIn) / ROW_H));
        const rMid = b.rIn + (rowIdx + 0.5) * ROW_H;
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
        const rowIdx = Math.max(0, Math.min(b.rows - 1, Math.floor((r - b.rIn) / ROW_H)));
        const r0 = b.rIn + rowIdx * ROW_H;
        const r1 = r0 + ROW_H;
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

  // Геометрия дугового здания (spanW × spanH ячеек)
  function getBuildingGeometry(beltId, colStart, rowStart, spanW, spanH) {
    const b = BELTS[beltId - 1];
    const rIn = b.rIn + rowStart * ROW_H + 1.5;
    const rOut = b.rIn + (rowStart + spanH) * ROW_H - 1.5;
    const midR = (rIn + rOut) / 2;
    const ang0 = getCellAngles(b, colStart, midR);
    const ang1 = getCellAngles(b, (colStart + spanW - 1) % b.count, midR);
    const a0 = ang0.a0 + 0.5;
    let a1 = ang1.a1 - 0.5;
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

  // Природные объекты карты: бесшовные лесные массивы, 2 Священные Сейбы (Копал) и 3 залежи Обсидиана (тизер Пояса 4)
  function createMapFeatures() {
    const C = window.TWD_CONFIG;
    const woodPerCell = (C && C.FOREST_WOOD_PER_CELL) || 24;
    const innerCeibaAmt = (C && C.INNER_CEIBA_COPAL_AMOUNT) || 32;
    const ceibaAmt = (C && C.CEIBA_COPAL_AMOUNT) || 90;

    const b1 = BELTS[0], b2 = BELTS[1], b3 = BELTS[2], b4 = BELTS[3];
    const occupied = new Set();

    // Резерв Главного стартового склада (палаток со старта нет, как во Frostpunk)
    occupied.add(keyCell(1, 1 % b1.count, 0));

    // 1. Священные Сейбы (2×2 клетки): ближняя надломленная в Поясе 2 (32 копала — быстро вскроет Янтарный разлом в демо!), дальняя великая в Поясе 3 (90 копала)
    const c1Col = Math.round(b2.count * 0.23) % b2.count;
    const perIsl3 = b3.count / 6;
    const c2Col = Math.floor(3 * perIsl3) + Math.min(2, Math.max(0, perIsl3 - 2)); // Остров №4 (~8-9 часов)
    const ceibaSpecs = [
      { id: 'ceiba-1', name: 'Надломленная Сейба', beltId: 2, colStart: c1Col, rowStart: 0, amount: innerCeibaAmt, isOldCeiba: true },
      { id: 'ceiba-2', name: 'Великая Сейба',      beltId: 3, colStart: c2Col, rowStart: 0, amount: ceibaAmt, isOldCeiba: false }
    ];
    const ceibas = ceibaSpecs.map(s => {
      const geom = getBuildingGeometry(s.beltId, s.colStart, s.rowStart, 2, 2);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return {
        id: s.id, name: s.name, beltId: s.beltId, geom, x: geom.x, y: geom.y,
        phase: 'tree', // 'tree' -> 'fissure' -> mineBuilt: true
        amount: s.amount, maxAmount: s.amount, mineBuilt: false, isOldCeiba: Boolean(s.isOldCeiba)
      };
    });

    // 2. Тизер залежей Обсидиана на Поясе 4 у самого края лавы (2×1 клетки)
    const obsAngles = [0.16, 0.50, 0.84];
    const obsidianNodes = obsAngles.map((frac, idx) => {
      const colStart = Math.floor(b4.count * frac) % b4.count;
      const geom = getBuildingGeometry(4, colStart, 2, 2, 1);
      for (const ck of geom.cellKeys) occupied.add(ck);
      return {
        id: 'obs-' + idx, name: 'Залежь обсидиана', beltId: 4, geom, x: geom.x, y: geom.y
      };
    });

    // 3. Бесшовные лесные массивы (кластеры клеток в Поясах 1, 2 и 3)
    const forestCells = new Map();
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
    // Пояс 1: 2 компактные рощи (рядом со стартом, чтобы быстро поставить первую Лесопилку)
    addGrove(1, 0.28, 3, 1, 2);
    addGrove(1, 0.64, 3, 1, 2);
    // Пояс 2: 2 средние рощи
    addGrove(2, 0.04, 4, 0, 1);
    addGrove(2, 0.54, 4, 1, 2);
    // Пояс 3: 2 богатые рощи на островах
    addGrove(3, 0.19, 4, 0, 2);
    addGrove(3, 0.85, 4, 1, 2);

    return { forestCells, ceibas, obsidianNodes };
  }

  // Проверка размещения здания со снэппингом к 528-ячеечной сетке (18/30/42/54)
  function canPlaceBuilding(typeId, x, y, state) {
    const def = window.TWD_CONFIG.BUILDINGS[typeId];
    if (!def || !def.buildable) return { ok: false, reason: 'Нельзя построить' };
    if (def.isAtlas) return { ok: true, reason: 'Активировать древний чертёж' };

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
      // Запрет тянуть ручей сквозь центр уже стоящего 2×1 / 2×2 здания
      if (def.isStream) {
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
    if (def.onFissureOnly) {
      const fissure = findNearestCeiba(state, x, y, 'fissure', 38);
      if (!fissure) return { ok: false, reason: 'Ставится только на Янтарный разлом под усохшей Сейбой!' };
      if (fissure.mineBuilt) return { ok: false, geom: fissure.geom, reason: 'На этом разломе уже стоит Шахта!' };
      const b = BELTS[fissure.beltId - 1];
      const g = fissure.geom;
      for (let dr = 0; dr < g.spanH; dr++) {
        for (let dc = 0; dc < g.spanW; dc++) {
          if (!isCellCooled(b, (g.colStart + dc) % b.count, g.rowStart + dr, state)) {
            return { ok: false, geom: g, reason: 'На разломе жарко! Протяни сюда воду' };
          }
        }
      }
      return { ok: true, geom: g, fissureId: fissure.id };
    }

    const hit = getCellAt(x, y);
    if (!hit) return { ok: false, reason: 'Наведи на ячейку сетки' };

    const b = hit.belt;
    const spanW = def.spanW || 1;
    const spanH = def.spanH || 1;

    // Сдвигаем rowStart внутрь, если не влезает к внешнему краю пояса
    let rowStart = hit.rowIdx;
    if (rowStart + spanH > b.rows) rowStart = b.rows - spanH;
    let colStart = hit.colIdx;

    // В Поясе 3 (6 островов × 7 ячеек) сдвигаем colStart внутрь острова, чтобы не перепрыгнуть жирную перегородку
    if (b.id === 3 && spanW > 1) {
      const perIsland = b.count / 6;
      const localCol = colStart % perIsland;
      if (localCol + spanW > perIsland) {
        colStart = Math.floor(colStart / perIsland) * perIsland + (perIsland - spanW);
      }
    }

    const geom = getBuildingGeometry(b.id, colStart, rowStart, spanW, spanH);

    // Проверка прохлады всех требуемых ячеек
    for (let dr = 0; dr < spanH; dr++) {
      for (let dc = 0; dc < spanW; dc++) {
        if (!isCellCooled(b, (colStart + dc) % b.count, rowStart + dr, state)) {
          return { ok: false, geom, reason: 'Жарко! Протяни сюда ручей или подними воду' };
        }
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
    if (state.forestCells) {
      for (const ck of geom.cellKeys) {
        if (state.forestCells.has(ck)) {
          return { ok: false, geom, reason: 'Здесь лес — сначала выруби его Лесопилкой' };
        }
      }
    }
    if (state.ceibas) {
      for (const cb of state.ceibas) {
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

    return { ok: true, geom };
  }

  // Стартовые природные кучи (поваленные стволы, дикий маис и 2 древних кристалла — копал теперь добывается с Сейбы!)
  function createStarterPiles() {
    const specs = [
      // Пояс 1 (рядом со стартом — поваленные деревья и дикий маис для Дня 1)
      { type: 'wood',    amount: 42, r: 68,  deg: -135 },
      { type: 'wood',    amount: 38, r: 72,  deg: -32 },
      { type: 'foodRaw', amount: 28, r: 66,  deg: -60 },
      { type: 'wood',    amount: 35, r: 75,  deg: 185 },
      // Пояс 2 (дополнительные поваленные стволы и дикий маис)
      { type: 'wood',    amount: 48, r: 122, deg: -115 },
      { type: 'foodRaw', amount: 30, r: 120, deg: 75 },
      // Пояс 3 и 4 (древние кристаллы Атлантиды)
      { type: 'crystal', amount: 1,  r: 188, deg: -155 },
      { type: 'crystal', amount: 1,  r: 254, deg: 105 }
    ];
    return specs.map((s, i) => {
      const p = polar(s.r, s.deg);
      return { id: 'pile-' + i, ...s, maxAmount: s.amount, x: p.x, y: p.y, workers: 0, maxWorkers: s.type === 'crystal' ? 2 : 5 };
    });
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
        if (owner === NAV_FREE && state.forestCells && state.forestCells.size > 0) {
          const hit = getCellAt(wx, wy);
          if (hit && state.forestCells.has(keyCell(hit.belt.id, hit.colIdx, hit.rowIdx))) {
            owner = NAV_FOREST;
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

    if (!found) return [{ x: tx, y: ty }];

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
