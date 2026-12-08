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
      return { ok: true, seg };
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

    // Проверка занятости ячеек
    for (const other of state.buildings) {
      if (!other.geom) continue;
      for (const ck of geom.cellKeys) {
        if (other.geom.cellKeys.includes(ck)) {
          return { ok: false, geom, reason: 'Ячейка уже занята постройкой' };
        }
      }
    }

    return { ok: true, geom };
  }

  // Стартовые природные кучи ресурсов по 4 поясам (с ручным назначением собирателей)
  function createStarterPiles() {
    const specs = [
      // Пояс 1 (рядом со стартом)
      { type: 'wood',    amount: 40, r: 70,  deg: -135 },
      { type: 'wood',    amount: 40, r: 72,  deg: 45 },
      { type: 'foodRaw', amount: 26, r: 68,  deg: -45 },
      { type: 'wood',    amount: 35, r: 75,  deg: 165 },
      // Пояс 2
      { type: 'wood',    amount: 50, r: 123, deg: -112 },
      { type: 'copal',   amount: 26, r: 124, deg: -22 },
      { type: 'foodRaw', amount: 30, r: 122, deg: 82 },
      { type: 'copal',   amount: 26, r: 125, deg: 158 },
      // Пояс 3
      { type: 'copal',   amount: 40, r: 184, deg: -75 },
      { type: 'copal',   amount: 40, r: 186, deg: 35 },
      { type: 'wood',    amount: 55, r: 185, deg: 145 },
      { type: 'crystal', amount: 1,  r: 188, deg: -155 },
      // Пояс 4 (у лавы — богатый копал и кристалл)
      { type: 'copal',   amount: 50, r: 252, deg: -15 },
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

  return {
    WORLD_SIZE, CX, CY, PYRAMID_RADIUS, MOAT_W, ROW_H, CANAL_W, RING5_W,
    BELTS, C2_IN, C2_OUT, C3_IN, C3_OUT, C4_IN, C4_OUT, C5_IN, C5_OUT,
    PLATEAU_RADIUS, LAVA_RADIUS, GRID_START_DEG,
    RING2_ARCS, SHURIKEN_BLADES, ISLAND_CANALS,
    degToRad, radToDeg, normDeg, angleDiff, inArc, polar, toPolar,
    keySeg, keyCell, applyBeltCounts, getCellAngles, getRayDeg, isOnAncientRadialCanal, computeWaterState,
    isCellWaterCooled, initCellTemps, updateCellTemps, getCellTemp, isCellCooled,
    getCellAt, findNearestStreamSeg, getBuildingGeometry, canPlaceBuilding,
    createStarterPiles, getPointBeltAndRow, createFernMask, trampleFern
  };
})();
