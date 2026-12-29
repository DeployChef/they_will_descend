// TWD Light v0.4 — Топдаун рендерер на Canvas 2D (5 колец, 396 ячеек, Глиф/Ровные, ручьи, водопады и Атлант)
window.TWDRenderer = (function () {
  const M = window.TWDMap;
  const S = window.TWDSim;

  function lerpRgb(a, b, t) {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r},${g},${bl})`;
  }

  function cellTempColor(temp, beltId) {
    // 0 = сочный зелёный, 0.5 = тёплый оливково-жёлтый, 1 = выжженный терракотовый
    const cool = beltId % 2 === 1 ? [45, 106, 79] : [37, 89, 66];
    const warm = [126, 118, 52];
    const hot = beltId === 4 ? [110, 52, 28] : [122, 69, 38];
    if (temp <= 0.5) return lerpRgb(cool, warm, temp * 2);
    return lerpRgb(warm, hot, (temp - 0.5) * 2);
  }

  function traceArcSector(ctx, rIn, rOut, a0Deg, a1Deg) {
    const a0 = M.degToRad(a0Deg), a1 = M.degToRad(a1Deg);
    ctx.beginPath();
    ctx.arc(M.CX, M.CY, rOut, a0, a1, false);
    ctx.arc(M.CX, M.CY, rIn, a1, a0, true);
    ctx.closePath();
  }

  function render(ctx, state, uiState) {
    const CX = M.CX, CY = M.CY;
    const t = performance.now() / 1000;
    const ws = state.waterCache;

    const v = (uiState && uiState.view) || { w: M.WORLD_SIZE, h: M.WORLD_SIZE, dpr: 1, baseScale: 1 };
    const cam = (uiState && uiState.cam) || { zoom: 1, x: 0, y: 0 };
    const scale = v.baseScale * cam.zoom;

    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.clearRect(0, 0, v.w, v.h);

    // Полноэкранная трансформация камеры (зум колёсиком + свободный пан без круглой обрезки)
    ctx.save();
    ctx.translate(v.w / 2 + cam.x, (v.h - 14) / 2 + cam.y);
    ctx.scale(scale, scale);
    ctx.translate(-CX, -CY);

    // 1. Внешнее лавовое озеро с пульсацией
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    const lavaGrad = ctx.createRadialGradient(CX, CY, M.PLATEAU_RADIUS - 6, CX, CY, M.LAVA_RADIUS + 8);
    lavaGrad.addColorStop(0, '#991b1b');
    lavaGrad.addColorStop(0.45, pulse > 0.5 ? '#ea580c' : '#f97316');
    lavaGrad.addColorStop(0.85, '#b91c1c');
    lavaGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath(); ctx.arc(CX, CY, M.LAVA_RADIUS + 6, 0, Math.PI * 2); ctx.fill();

    // 2. Водопады и пар с залитых участков ЦЕЛЬНОГО жирного 5-го кольца в лаву (Уровень 4)
    if (state.waterLevel >= 4) {
      for (let a = -90; a < 270; a += 10) {
        const midA = a + 5;
        if (!ws.isR5At(midA)) continue;
        const pIn = M.polar(M.PLATEAU_RADIUS - 2, midA);
        const pOut = M.polar(M.PLATEAU_RADIUS + 20, midA);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pIn.x, pIn.y); ctx.lineTo(pOut.x, pOut.y); ctx.stroke();

        const pSteam = M.polar(M.PLATEAU_RADIUS + 24 + Math.sin(t * 3 + a) * 2, midA);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
        ctx.beginPath(); ctx.arc(pSteam.x, pSteam.y, 10, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Подложка плато
    ctx.fillStyle = '#5c3d28';
    ctx.beginPath(); ctx.arc(CX, CY, M.PLATEAU_RADIUS, 0, Math.PI * 2); ctx.fill();

    // 3. ЦЕЛЬНОЕ ЖИРНОЕ 5-е кольцо у лавы
    for (let c = 0; c < 36; c++) {
      const a0 = -90 + c * 10, a1 = a0 + 10;
      traceArcSector(ctx, M.C5_IN, M.C5_OUT, a0, a1);
      ctx.fillStyle = ws.isR5At(a0 + 5) ? '#00d4ff' : '#38322e';
      ctx.fill();
    }

    // 4. Все 396 строительных ячеек (4 пояса × 3/3/4/4 ряда)
    const placingAnything = Boolean(uiState.buildTool && !window.TWD_CONFIG.BUILDINGS[uiState.buildTool].isAtlas);
    for (let bi = M.BELTS.length - 1; bi >= 0; bi--) {
      const b = M.BELTS[bi];
      for (let r = 0; r < b.rows; r++) {
        const r0 = b.rIn + r * b.rowH, r1 = r0 + b.rowH;
        for (let c = 0; c < b.count; c++) {
          const { a0, a1 } = M.getCellAngles(b, c, (r0 + r1) / 2);
          const temp = M.getCellTemp(b, c, r, state);
          const cool = temp < ((window.TWD_CONFIG && window.TWD_CONFIG.GROUND_COOL_THRESHOLD) || 0.55);
          traceArcSector(ctx, r0, r1, a0, a1);
          ctx.fillStyle = cellTempColor(temp, b.id);
          ctx.fill();
          ctx.strokeStyle = placingAnything
            ? (cool ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)')
            : (cool ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)');
          ctx.lineWidth = placingAnything ? 0.9 : 0.6;
          ctx.stroke();
        }
      }
    }

    // 5. (Маска приминания папоротника отключена для чистой читаемости карты в тестах)

    // 6. Кольца 2, 3, 4 (мелкий шаг 3° для идеально плавного разлива воды по окружности!)
    for (let c = 0; c < 120; c++) {
      const a0 = -90 + c * 3, a1 = a0 + 3.2;
      const w2 = ws.isR2At(a0 + 1.5), w3 = ws.isR3At(a0 + 1.5), w4 = ws.isR4At(a0 + 1.5);
      traceArcSector(ctx, M.C2_IN, M.C2_OUT, a0, a1);
      ctx.fillStyle = state.mapLayout === 'even' ? (w2 ? '#00d4ff' : '#38322e') : (w2 ? '#255942' : '#7a4526');
      ctx.fill();
      traceArcSector(ctx, M.C3_IN, M.C3_OUT, a0, a1);
      ctx.fillStyle = state.mapLayout === 'even' ? (w3 ? '#00d4ff' : '#38322e') : (w3 ? '#2d6a4f' : '#7a4526');
      ctx.fill();
      traceArcSector(ctx, M.C4_IN, M.C4_OUT, a0, a1);
      ctx.fillStyle = state.mapLayout === 'even' ? (w4 ? '#00d4ff' : '#38322e') : (w4 ? '#255942' : '#7a4526');
      ctx.fill();
    }

    if (state.mapLayout === 'glyph') {
      // 3 рваные дуги Кольца 2
      for (const arc of M.RING2_ARCS) {
        const fed = ws.fedArcs2.has(arc.id);
        traceArcSector(ctx, M.C2_IN, M.C2_OUT, arc.a0, arc.a1);
        ctx.fillStyle = fed ? '#00d4ff' : '#38322e';
        ctx.fill();
        ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      // 6 Z-лезвий Сюрикена (3↔4)
      const r3Mid = (M.C3_IN + M.C3_OUT) / 2, r4Mid = (M.C4_IN + M.C4_OUT) / 2;
      for (const bl of M.SHURIKEN_BLADES) {
        const fed = ws.fedBlades.has(bl.id);
        const aIn0 = M.degToRad(bl.inA0), aStep = M.degToRad(bl.stepDeg), aOut1 = M.degToRad(bl.outA1);
        const pStepOut = M.polar(r4Mid, bl.stepDeg);
        const pStepHalf = M.polar((r3Mid + r4Mid) / 2, bl.stepDeg);

        ctx.save();
        ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.arc(CX, CY, r3Mid, aIn0, aStep, false);
        ctx.lineTo(pStepOut.x, pStepOut.y);
        ctx.arc(CX, CY, r4Mid, aStep, aOut1, false);
        ctx.strokeStyle = '#241f1c'; ctx.lineWidth = M.CANAL_W + 2.5; ctx.stroke();
        ctx.strokeStyle = '#3d3530'; ctx.lineWidth = M.CANAL_W; ctx.stroke();

        if (fed && state.waterLevel >= 3) {
          ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = M.CANAL_W - 0.8; ctx.stroke();
        } else if (fed && state.waterLevel === 2) {
          ctx.beginPath();
          ctx.arc(CX, CY, r3Mid, aIn0, aStep, false);
          ctx.lineTo(pStepHalf.x, pStepHalf.y);
          ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = M.CANAL_W - 0.8; ctx.lineCap = 'round'; ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      // Режим Ровные кольца: 6 жирных древних канав между 3 и 4 кольцом (острова!)
      for (const cDeg of M.ISLAND_CANALS) {
        const p1 = M.polar(M.C3_OUT - 2, cDeg), p2 = M.polar(M.C4_IN + 2, cDeg);
        const hasSource = ws.isR3At(cDeg);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#241f1c'; ctx.lineWidth = M.CANAL_W + 2.5;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        ctx.strokeStyle = '#3d3530'; ctx.lineWidth = M.CANAL_W;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        if (hasSource && state.waterLevel >= 3) {
          ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = M.CANAL_W - 0.6;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        } else if (hasSource && state.waterLevel === 2) {
          const pHalf = M.polar(M.C3_OUT + (M.C4_IN - M.C3_OUT) * 0.5, cDeg);
          ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = M.CANAL_W - 0.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(pHalf.x, pHalf.y); ctx.stroke();
        }
      }
    }

    // 7. Посекционные рукотворные ручьи
    for (const k of state.builtSegs) {
      const [bIdStr, rayStr, rowStr] = k.split(':');
      const b = M.BELTS[Number(bIdStr) - 1];
      const rayIdx = Number(rayStr), rowIdx = Number(rowStr);
      const r0 = b.rIn + rowIdx * b.rowH - (rowIdx === 0 ? 2 : 0);
      const r1 = b.rIn + (rowIdx + 1) * b.rowH + (rowIdx === b.rows - 1 ? 2 : 0);
      const deg = M.getRayDeg(b, rayIdx, (r0 + r1) / 2);
      const p1 = M.polar(r0, deg), p2 = M.polar(r1, deg);
      const watered = ws.wateredSegs.has(k);

      ctx.strokeStyle = '#292524'; ctx.lineWidth = 5.2; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      if (watered) {
        const flowR = ws.waterFlowR != null ? ws.waterFlowR : 9999;
        const frac = Math.max(0, Math.min(1, (flowR - r0) / Math.max(1, r1 - r0)));
        if (frac > 0.02) {
          const px2 = p1.x + (p2.x - p1.x) * frac;
          const py2 = p1.y + (p2.y - p1.y) * frac;
          ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(px2, py2); ctx.stroke();
        }
      }
    }

    // 7б. Строящиеся секции ручьёв (1 строитель на секцию)
    if (state.buildingSegs) {
      for (const seg of state.buildingSegs.values()) {
        const pct = Math.min(1, seg.progress / seg.buildTime);
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 4.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(seg.p1.x, seg.p1.y); ctx.lineTo(seg.p2.x, seg.p2.y); ctx.stroke();
        ctx.setLineDash([]);
        if (pct > 0.02) {
          const mx = seg.p1.x + (seg.p2.x - seg.p1.x) * pct;
          const my = seg.p1.y + (seg.p2.y - seg.p1.y) * pct;
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(seg.p1.x, seg.p1.y); ctx.lineTo(mx, my); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 8. Кольцо 1 (ров Пирамиды — на уровне 0 слабый самотёк, с 1-го уровня полный напор)
    ctx.strokeStyle = state.waterLevel >= 1 ? '#00e5ff' : '#0284c7';
    ctx.lineWidth = M.MOAT_W;
    ctx.beginPath(); ctx.arc(CX, CY, M.PYRAMID_RADIUS + M.MOAT_W / 2, 0, Math.PI * 2); ctx.stroke();

    // 9. Скрытые Врата на 12 часах
    const gate = M.polar(M.PLATEAU_RADIUS + 2, -90);
    ctx.save(); ctx.translate(gate.x, gate.y);
    ctx.fillStyle = '#292524'; ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2.2;
    ctx.fillRect(-18, -8, 36, 16); ctx.strokeRect(-18, -8, 36, 16);
    ctx.fillStyle = '#00f5d4'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 9б. Бесшовные лесные массивы (соседние клетки леса сливаются в единый блок)
    if (state.forestCells && state.forestCells.size > 0) {
      // Подложка бесшовного массива (точные границы ячейки без зазоров)
      for (const fc of state.forestCells.values()) {
        const b = M.BELTS[fc.beltId - 1];
        const r0 = b.rIn + fc.rowIdx * b.rowH, r1 = r0 + b.rowH;
        const { a0, a1 } = M.getCellAngles(b, fc.colIdx, (r0 + r1) / 2);
        traceArcSector(ctx, r0 - 0.3, r1 + 0.3, a0 - 0.2, a1 + 0.2);
        ctx.fillStyle = '#0b2e19';
        ctx.fill();
      }
      // Кроны деревьев (уменьшаются по мере вырубки клетки)
      for (const fc of state.forestCells.values()) {
        const ratio = Math.max(0.28, fc.wood / fc.maxWood);
        const bF = M.BELTS[fc.beltId - 1];
        const cellScale = Math.min(1, (bF ? bF.rowH : 15) / 14);
        const seed = fc.colIdx * 7 + fc.rowIdx * 13 + fc.beltId * 31;
        const rCrown = 5.4 * cellScale * ratio;
        ctx.fillStyle = '#166534';
        ctx.beginPath(); ctx.arc(fc.x, fc.y, rCrown + 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(fc.x + Math.sin(seed) * 2.2, fc.y + Math.cos(seed) * 2.2, rCrown * 0.72, 0, Math.PI * 2);
        ctx.fill();
        if (ratio > 0.55) {
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(fc.x - Math.cos(seed) * 2.5, fc.y + Math.sin(seed) * 2.0, rCrown * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 9в. Священные Сейбы (Копал -> Янтарный разлом под Шахту)
    if (state.ceibas) {
      for (const cb of state.ceibas) {
        if (cb.mineBuilt) continue; // Поверх разлома уже стоит Шахта
        const g = cb.geom;
        const isSel = uiState.selectedFeatureId === cb.id;
        if (cb.phase === 'tree') {
          traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
          ctx.fillStyle = '#365314'; ctx.fill();
          ctx.strokeStyle = isSel ? '#ffffff' : '#d97706'; ctx.lineWidth = isSel ? 2.5 : 1.6; ctx.stroke();

          ctx.save(); ctx.translate(cb.x, cb.y);
          // Крона гигантской Сейбы с янтарными каплями смолы
          ctx.fillStyle = '#14532d';
          ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#4d7c0f';
          ctx.beginPath(); ctx.arc(-4, -3, 8.5, 0, Math.PI * 2); ctx.arc(5, -2, 8, 0, Math.PI * 2); ctx.arc(0, 5, 8.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fef3c7';
          ctx.font = 'bold 7.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('СЕЙБА', 0, -14);
          if (cb.amount < cb.maxAmount) {
            const pct = Math.max(0, cb.amount / cb.maxAmount);
            ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(-13, 10, 26, 4);
            ctx.fillStyle = '#fbbf24'; ctx.fillRect(-12, 11, 24 * pct, 2);
          }
          ctx.restore();
        } else {
          // Янтарный разлом (готов под постройку Шахты Копала!)
          traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
          ctx.fillStyle = '#1c1917'; ctx.fill();
          ctx.strokeStyle = isSel ? '#ffffff' : '#f59e0b'; ctx.lineWidth = isSel ? 2.8 : 2.0; ctx.stroke();
          ctx.save(); ctx.translate(cb.x, cb.y);
          const glow = 0.65 + 0.35 * Math.sin(t * 4);
          ctx.strokeStyle = `rgba(251, 191, 36, ${glow})`; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(-1, 1); ctx.lineTo(10, -4); ctx.moveTo(-1, 1); ctx.lineTo(3, 9); ctx.stroke();
          ctx.fillStyle = '#fde68a'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('⛏ РАЗЛОМ', 0, -12);
          ctx.restore();
        }
      }
    }

    // 9г. Бесшовные выходы Обсидиана на Поясе 4 у лавы (сливаются в единые скальные массивы, как лес!)
    if (state.obsidianNodes && state.obsidianNodes.length > 0) {
      // 1. Сплошная бесшовная подложка без зазоров между соседними клетками
      for (const obs of state.obsidianNodes) {
        const g = obs.geom;
        const b = M.BELTS[g.beltId - 1];
        const r0 = b.rIn + g.rowStart * b.rowH;
        const r1 = b.rIn + (g.rowStart + g.spanH) * b.rowH;
        const ang0 = M.getCellAngles(b, g.colStart, (r0 + r1) / 2);
        const ang1 = M.getCellAngles(b, (g.colStart + g.spanW - 1) % b.count, (r0 + r1) / 2);
        let a1 = ang1.a1;
        if (a1 < ang0.a0) a1 += 360;
        traceArcSector(ctx, r0 - 0.35, r1 + 0.35, ang0.a0 - 0.25, a1 + 0.25);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      }
      // 2. Острые грани вулканического стекла поверх массива
      for (const obs of state.obsidianNodes) {
        const g = obs.geom;
        const b = M.BELTS[g.beltId - 1];
        const sc = Math.min(1, (b ? b.rowH : 15) / 13);
        const isSel = uiState.selectedFeatureId === obs.id;
        const seed = g.colStart * 11 + g.rowStart * 17;
        ctx.save(); ctx.translate(obs.x, obs.y);
        ctx.fillStyle = '#312e81';
        ctx.beginPath();
        ctx.moveTo(-5.2 * sc, 3.2 * sc);
        ctx.lineTo(-1.2 * sc + Math.sin(seed) * 1.4 * sc, -4.8 * sc);
        ctx.lineTo(4.6 * sc, 2.8 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(129, 140, 248, 0.72)';
        ctx.lineWidth = isSel ? 1.8 : 0.9;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 9г-2. Руины Предтеч, Пьедесталы Защитных Големов и Серные разломы (иконками, как в сетке!)
    if (state.ruins) {
      for (const rn of state.ruins) {
        const g = rn.geom;
        traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
        ctx.fillStyle = '#44403c'; ctx.fill();
        ctx.strokeStyle = '#a8a29e'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🏚️', rn.x, rn.y);
      }
    }
    if (state.fumaroles) {
      for (const fm of state.fumaroles) {
        const g = fm.geom;
        const b = M.BELTS[g.beltId - 1];
        const r0 = b.rIn + g.rowStart * b.rowH, r1 = b.rIn + (g.rowStart + g.spanH) * b.rowH;
        const ang0 = M.getCellAngles(b, g.colStart, (r0 + r1) / 2);
        const ang1 = M.getCellAngles(b, (g.colStart + g.spanW - 1) % b.count, (r0 + r1) / 2);
        let a1 = ang1.a1; if (a1 < ang0.a0) a1 += 360;
        traceArcSector(ctx, r0 - 0.35, r1 + 0.35, ang0.a0 - 0.25, a1 + 0.25);
        ctx.fillStyle = 'rgba(153, 27, 27, 0.92)'; ctx.fill();
      }
      for (const fm of state.fumaroles) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath(); ctx.arc(fm.x, fm.y, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (state.sockets) {
      for (const sk of state.sockets) {
        const g = sk.geom;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(sk.x, sk.y, 74, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
        ctx.fillStyle = '#0369a1'; ctx.fill();
        ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🗿', sk.x, sk.y);
      }
    }

    // 9д. Подсветка радиусов действия (для выбранного здания или активного инструмента)
    const C = window.TWD_CONFIG;
    function drawRadiusCircle(cx, cy, rad, color, fill) {
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }
    if (uiState.buildTool === 'field') {
      for (const fb of state.buildings) {
        if (fb.typeId === 'farm') drawRadiusCircle(fb.x, fb.y, C.FARM_RADIUS || 58, 'rgba(132, 204, 22, 0.85)', 'rgba(132, 204, 22, 0.08)');
      }
    }
    if (uiState.buildTool === 'altar' && state.pedestals) {
      for (const ped of state.pedestals) {
        if (!ped.altarBuilt) {
          drawRadiusCircle(ped.x, ped.y, 24 + Math.sin(t * 5) * 2, '#c084fc', 'rgba(192, 132, 252, 0.16)');
        }
      }
    }
    if (uiState.buildTool === 'copal_mine' && state.ceibas) {
      for (const cb of state.ceibas) {
        if (cb.phase === 'fissure' && !cb.mineBuilt) {
          drawRadiusCircle(cb.x, cb.y, 24 + Math.sin(t * 5) * 2, '#fbbf24', 'rgba(251, 191, 36, 0.14)');
        }
      }
    }
    if (uiState.buildTool === 'shield_crystal') {
      const sNet = S.getShieldNetworkStatus(state);
      for (const d of sNet.previewDomes) {
        drawRadiusCircle(d.x, d.y, d.r, 'rgba(0, 245, 212, 0.5)', 'rgba(0, 245, 212, 0.05)');
      }
    }
    if (uiState.selectedBuildingId) {
      const selB = state.buildings.find(x => x.id === uiState.selectedBuildingId);
      if (selB) {
        if (selB.typeId === 'farm') drawRadiusCircle(selB.x, selB.y, C.FARM_RADIUS || 58, 'rgba(132, 204, 22, 0.85)', 'rgba(132, 204, 22, 0.08)');
        else if (selB.typeId === 'sawmill') drawRadiusCircle(selB.x, selB.y, C.SAWMILL_RADIUS || 62, 'rgba(74, 222, 128, 0.85)', 'rgba(74, 222, 128, 0.08)');
        else if (selB.typeId === 'copal_collector') drawRadiusCircle(selB.x, selB.y, C.COPAL_COLLECTOR_RADIUS || 68, 'rgba(251, 191, 36, 0.85)', 'rgba(251, 191, 36, 0.08)');
        else if (selB.typeId === 'shield_crystal') drawRadiusCircle(selB.x, selB.y, C.SHIELD_CRYSTAL_RADIUS || 48, 'rgba(0, 245, 212, 0.9)', 'rgba(0, 245, 212, 0.10)');

        // Логистическое плечо («скорость интернета»): анимированный пунктирный маршрут от здания к цели
        const logi = S.getLogisticsEstimate ? S.getLogisticsEstimate(selB, state) : null;
        if (logi) {
          ctx.save();
          ctx.strokeStyle = logi.color;
          ctx.lineWidth = 2.0;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -(t * 28);
          ctx.beginPath();
          ctx.moveTo(selB.x, selB.y);
          ctx.lineTo(logi.tx, logi.ty);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = logi.color;
          ctx.beginPath();
          ctx.arc(logi.tx, logi.ty, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (uiState.selectedPyramid && S.hasTech(state, 'tech_shields_1') && !state.shieldActive) {
      const sNet = S.getShieldNetworkStatus(state);
      for (const d of sNet.previewDomes) {
        drawRadiusCircle(d.x, d.y, d.r, 'rgba(0, 245, 212, 0.36)', null);
      }
    }

    // 10. Стартовые кучи ресурсов (кликабельные юниты-кластеры 1×1 с общей ховер-подсветкой)
    for (const p of state.piles) {
      const isSel = uiState.selectedPileId === p.id;
      const isHover = !uiState.buildTool && uiState.hoverPos && (
        Math.hypot(uiState.hoverPos.x - p.x, uiState.hoverPos.y - p.y) <= 16 ||
        (p.cells && p.cells.some(c => Math.hypot(uiState.hoverPos.x - c.x, uiState.hoverPos.y - c.y) <= 12))
      );
      if (p.cells && p.cells.length > 0) {
        const fillCol = p.type === 'wood' ? 'rgba(46, 28, 16, 0.96)' : 'rgba(77, 124, 15, 0.94)';
        const strokeCol = isSel ? '#ffffff' : isHover ? '#fde68a' : (p.type === 'wood' ? '#d9a55b' : '#bef264');
        const ratio = Math.max(0.28, p.amount / p.maxAmount);
        // Бесшовная заливка всего кластера единым блоком с контрастной светлой обводкой, чтобы не сливался с горячей землёй!
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.45 * ratio;
        for (const c of p.cells) {
          const g = c.geom;
          const b = M.BELTS[g.beltId - 1];
          const r0 = b.rIn + g.rowStart * b.rowH, r1 = b.rIn + (g.rowStart + g.spanH) * b.rowH;
          const ang = M.getCellAngles(b, g.colStart, (r0 + r1) / 2);
          traceArcSector(ctx, r0 - 0.65, r1 + 0.65, ang.a0 - 0.45, ang.a1 + 0.45);
          ctx.fillStyle = strokeCol;
          ctx.fill();
        }
        for (const c of p.cells) {
          const g = c.geom;
          const b = M.BELTS[g.beltId - 1];
          const r0 = b.rIn + g.rowStart * b.rowH, r1 = b.rIn + (g.rowStart + g.spanH) * b.rowH;
          const ang = M.getCellAngles(b, g.colStart, (r0 + r1) / 2);
          traceArcSector(ctx, r0 - 0.15, r1 + 0.15, ang.a0 - 0.1, ang.a1 + 0.1);
          ctx.fillStyle = fillCol;
          ctx.fill();
        }
        ctx.restore();
        ctx.save(); ctx.translate(p.x, p.y);
        ctx.fillStyle = 'rgba(20, 17, 15, 0.82)';
        ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isSel ? '#ffffff' : strokeCol; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.type === 'wood' ? '🪵' : '🌽', 0, 0.5);
        if (p.workers > 0) {
          ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px monospace';
          ctx.fillText(`${p.workers}/${p.maxWorkers}`, 0, 15);
        }
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(p.x, p.y);
        const rad = (p.type === 'crystal' ? 9 : 11) * Math.max(0.55, p.amount / p.maxAmount);
        ctx.fillStyle = p.type === 'wood' ? '#854d0e' : p.type === 'foodRaw' ? '#84cc16' : p.type === 'copal' ? '#f59e0b' : '#00f5d4';
        ctx.beginPath(); ctx.arc(0, 0, rad + (isHover ? 1.5 : 0), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isSel ? '#ffffff' : isHover ? '#fde68a' : 'rgba(0,0,0,0.65)'; ctx.lineWidth = isSel ? 2.5 : isHover ? 2.0 : 1.5; ctx.stroke();
        ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.type === 'wood' ? '🪵' : p.type === 'foodRaw' ? '🌽' : p.type === 'copal' ? '🟡' : '💎', 0, 0.5);
        if (p.workers > 0) {
          ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px monospace';
          ctx.fillText(`${p.workers}/${p.maxWorkers}`, 0, rad + 7);
        }
        ctx.restore();
      }
    }

    // 10b. 4 стартовых каменных моста через ров Пирамиды (Кольцо 1: север, восток, юг, запад)
    for (const deg of [-90, 0, 90, 180]) {
      const pt = M.polar(M.PYRAMID_RADIUS + M.MOAT_W / 2, deg);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate((deg * Math.PI) / 180);
      const w = M.MOAT_W + 5;
      ctx.fillStyle = '#78716c';
      ctx.fillRect(-w / 2, -7, w, 14);
      ctx.strokeStyle = '#d6d3d1';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-w / 2, -7, w, 14);
      ctx.restore();
    }

    // Деревянные мосты через залитые кольца 2 / 3 / 4
    if (state.bridges && state.bridges.length > 0) {
      for (const br of state.bridges) {
        ctx.save();
        ctx.translate(br.x, br.y);
        ctx.rotate((br.deg * Math.PI) / 180);
        const w = (br.rOut - br.rIn) + 6;
        const h = 13;
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-w / 2, -h / 2, w, h);
        // Поперечные доски настила
        ctx.strokeStyle = 'rgba(28, 25, 23, 0.55)';
        ctx.lineWidth = 1;
        for (let px = -w / 2 + 3; px < w / 2 - 2; px += 3.5) {
          ctx.beginPath(); ctx.moveTo(px, -h / 2); ctx.lineTo(px, h / 2); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 10c. Священные постаменты под Алтари (2×1, если Алтарь ещё не построен)
    if (state.pedestals && state.pedestals.length > 0) {
      for (const ped of state.pedestals) {
        if (ped.altarBuilt) continue;
        const g = ped.geom;
        traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
        ctx.fillStyle = 'rgba(88, 28, 135, 0.55)';
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.save(); ctx.translate(ped.x, ped.y);
        ctx.fillStyle = '#e9d5ff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🏛️', 0, 0.5);
        ctx.restore();
      }
    }

    // 11. Дуговые здания (1×1, 2×1, 2×2)
    for (const b of state.buildings) {
      const def = window.TWD_CONFIG.BUILDINGS[b.typeId];
      const isSelected = uiState.selectedBuildingId === b.id;
      const lacksWater = !S.isBuildingWatered(b, state);
      const g = b.geom;

      traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
      if (b.constructing) {
        ctx.save();
        ctx.globalAlpha = 0.48;
        ctx.fillStyle = def.color; ctx.fill();
        ctx.globalAlpha = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = isSelected ? '#ffffff' : '#fbbf24'; ctx.lineWidth = isSelected ? 2.6 : 1.8; ctx.stroke();
        ctx.restore();

        const pct = Math.min(99, Math.floor((b.buildProgress / Math.max(0.01, b.buildTime)) * 100));
        const hasBuilders = state.citizens.some(c => c.buildTargetId === b.id && !c.rioting && c.sickTimer <= 0);
        ctx.save(); ctx.translate(b.x, b.y);
        ctx.fillStyle = 'rgba(28, 25, 23, 0.85)'; ctx.fillRect(-18, -6, 36, 12);
        ctx.fillStyle = hasBuilders ? '#fde047' : '#fdba74';
        ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${hasBuilders ? '🔨' : '⏸'}${pct}%`, 0, 0.5);
        ctx.restore();
        continue;
      }
      if (b.typeId === 'field') {
        ctx.fillStyle = b.onFire ? '#dc2626' : (lacksWater ? '#854d0e' : '#65a30d');
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#ffffff' : (lacksWater ? '#f59e0b' : '#365314');
        ctx.lineWidth = isSelected ? 2.2 : 1.0; ctx.stroke();
        // Грядки маиса
        ctx.save(); ctx.translate(b.x, b.y);
        ctx.fillStyle = lacksWater ? '#fde68a' : '#bef264';
        ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(b.onFire ? '🔥' : (lacksWater ? '💧!' : '🌾'), 0, 0.5);
        ctx.restore();
        continue;
      }

      ctx.fillStyle = b.onFire ? '#dc2626' : def.color; ctx.fill();
      ctx.strokeStyle = isSelected ? '#ffffff' : '#1c1917'; ctx.lineWidth = isSelected ? 2.6 : 1.5; ctx.stroke();

      ctx.save(); ctx.translate(b.x, b.y);
      const B_ICONS = {
        warehouse: '📦', depot: '📦', hut: '🏠', healer_hut: '🩹', sawmill: '🪵',
        copal_collector: '🟡', copal_mine: '⛏️', farm: '🌾', field: '🌱', kitchen: '🍲',
        bathhouse: '♨️', shaman_hut: '🔮', idol: '🗿', altar: '🏛️', crystal_bank: '💎', shield_crystal: '🛡️'
      };
      const bIcon = B_ICONS[b.typeId] || def.short.slice(0, 3);
      ctx.fillStyle = '#ffffff'; ctx.font = (b.typeId === 'field' ? '9px' : '12px') + ' sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(bIcon, 0, def.maxWorkers > 0 ? -4 : 0);
      if (def.maxWorkers > 0) {
        ctx.font = 'bold 8.5px monospace'; ctx.fillStyle = '#fef08a';
        ctx.fillText(`${b.workers}/${def.maxWorkers}`, 0, 7);
      }
      const tInfo = (!b.constructing && S.getBuildingTempInfo) ? S.getBuildingTempInfo(b, state) : null;
      if (b.onFire) { ctx.font = '13px sans-serif'; ctx.fillText('🔥', 0, -13); }
      else if (tInfo && tInfo.tooHot) {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
        ctx.fillRect(-16, -20, 32, 11);
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 8px monospace';
        ctx.fillText(`🔥${tInfo.tempC}°`, 0, -14.5);
      }
      else if (lacksWater) { ctx.fillStyle = '#ef4444'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('💧!', 0, -12); }
      else if (b.typeId === 'sawmill' && S.getSawmillStatus(b, state).cellsCount === 0) {
        ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('🌲!', 0, -12);
      }
      else if (b.typeId === 'copal_collector' && !S.getCopalCollectorStatus(b, state).ceiba) {
        ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('🌳!', 0, -12);
      }
      else if (b.typeId === 'farm') {
        const fs = S.getFarmFieldsStatus(b, state);
        ctx.fillStyle = fs.watered > 0 ? '#bef264' : '#fbbf24';
        ctx.font = 'bold 8.5px monospace';
        ctx.fillText(fs.watered > 0 ? `🌾${fs.watered}` : '🌾!', 0, -12);
      }
      else if (def.housing > 0 && S.getDayPhase(state) === 'sleep') {
        const sleepers = state.citizens.filter(c => c.sleepingInside && c.homeBuildingId === b.id).length;
        if (sleepers > 0) {
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 8.5px monospace';
          ctx.fillText(`💤${sleepers}`, 0, -12);
        }
      }
      else if (b.typeId === 'healer_hut') {
        const hs = S.getHealerStatus ? S.getHealerStatus(b, state) : { patientsCount: 0, capacity: 0 };
        ctx.fillStyle = hs.patientsCount > 0 ? '#6ee7b7' : '#a7f3d0';
        ctx.font = 'bold 8.5px monospace';
        ctx.fillText(`🩹${hs.patientsCount}/${hs.capacity}`, 0, -12);
      }
      else if (b.typeId === 'bathhouse') {
        const bs = S.getBathhouseStatus ? S.getBathhouseStatus(b, state) : { visitors: 0, capacity: 10 };
        ctx.fillStyle = bs.visitors > 0 ? '#7dd3fc' : '#93c5fd';
        ctx.font = 'bold 8.5px monospace';
        ctx.fillText(`♨️${bs.visitors}/${bs.capacity}`, 0, -12);
      }
      else if (b.typeId === 'altar') { ctx.font = '10px sans-serif'; ctx.fillText(b.altarResource === 'wood' ? '🪵' : b.altarResource === 'foodRaw' ? '🌽' : '🟡', 0, -12); }
      else if (b.typeId === 'depot') {
        const dIco = { wood: '🪵', copal: '🟡', foodRaw: '🌽', rations: '🍞' }[b.depotResource || 'wood'] || '🪵';
        ctx.font = '10px sans-serif'; ctx.fillText(dIco, 0, -12);
      }
      else if (b.typeId === 'shield_crystal') {
        const scOn = state.shieldActive && S.hasTech(state, 'tech_shields_1') && b.shieldEnabled !== false && !lacksWater;
        ctx.font = 'bold 9.5px sans-serif';
        ctx.fillStyle = scOn ? '#5eead4' : (b.shieldEnabled === false ? '#9ca3af' : '#fde68a');
        ctx.fillText(scOn ? '🛡️' : (b.shieldEnabled === false ? '⏸' : '◇'), 0, -12);
      }
      else if (b.typeId === 'shaman_hut' && state.research) {
        if (state.research.activeId) {
          const activeTech = S.getTech(state.research.activeId);
          if (activeTech) {
            const rPct = Math.min(99, Math.floor((state.research.progressHours / activeTech.durationHours) * 100));
            const hasStaff = state.citizens.some(c => c.assignedBuildingId === b.id && !c.rioting && c.sickTimer <= 0);
            const workTime = S.isWorkHours(state);
            ctx.fillStyle = !workTime ? '#93c5fd' : (hasStaff ? '#5eead4' : '#fbbf24');
            ctx.font = 'bold 8.5px monospace';
            ctx.fillText(!workTime ? '🌙' : (hasStaff ? `🔮${rPct}%` : '🔮⏸'), 0, -12);
          }
        } else {
          const techs = (window.TWD_CONFIG.TECHS || []).filter(t => !t.comingSoon && !t.demoLocked);
          const hasRemaining = techs.some(t => !state.research.completed.has(t.id));
          if (hasRemaining) {
            const bob = Math.sin(Date.now() * 0.006) * 2.2;
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 10px sans-serif';
            ctx.fillText('🔮!', 0, -13 + bob);
          }
        }
      }
      ctx.restore();
    }

    // 12. Центральная Великая Пирамида с Каменным Колесом и живым цветом Кристалла
    const wInfo = S.getWheelInfo(state);
    ctx.save(); ctx.translate(CX, CY);
    ctx.fillStyle = '#4a433d'; ctx.strokeStyle = uiState.selectedPyramid ? wInfo.color : '#c9b896'; ctx.lineWidth = uiState.selectedPyramid ? 3 : 1.8;
    ctx.fillRect(-26, -26, 52, 52); ctx.strokeRect(-26, -26, 52, 52);
    ctx.fillStyle = '#635950'; ctx.fillRect(-17, -17, 34, 34); ctx.strokeRect(-17, -17, 34, 34);
    if (state.waterLevel >= 1) {
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)'; ctx.lineWidth = 3.5;
      for (const d of [0, 90, 180, 270]) { const a = M.degToRad(d); ctx.beginPath(); ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); ctx.stroke(); }
    }
    // Вращающееся Каменное Колесо (спицы поворачиваются вместе с wheelCurrent)
    ctx.save();
    ctx.rotate(-Math.PI / 2 + wInfo.current * Math.PI);
    ctx.strokeStyle = wInfo.turning ? '#fde68a' : '#a8a29e';
    ctx.lineWidth = wInfo.turning ? 2.2 : 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, Math.PI * 2); ctx.stroke();
    for (let s = 0; s < 4; s++) {
      const sa = s * (Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(Math.cos(sa) * 7, Math.sin(sa) * 7); ctx.lineTo(Math.cos(sa) * 15, Math.sin(sa) * 15); ctx.stroke();
    }
    ctx.restore();
    // Кристалл на вершине — цвет плавно меняется от золото-алого (Богам) до бирюзового (В Ядро)
    ctx.save();
    ctx.shadowColor = wInfo.color;
    ctx.shadowBlur = wInfo.turning ? (14 + Math.sin(t * 9) * 4) : 11;
    ctx.fillStyle = wInfo.color;
    ctx.beginPath();
    ctx.moveTo(0, -8.5); ctx.lineTo(8.5, 0); ctx.lineTo(0, 8.5); ctx.lineTo(-8.5, 0); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
    ctx.restore();

    if ((state.wrathTimerHours || 0) > 0) {
      const wp = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + wp * 0.4})`;
      ctx.lineWidth = 5 + wp * 3;
      ctx.beginPath(); ctx.arc(CX, CY, M.PLATEAU_RADIUS + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // 13. Жители
    for (const c of state.citizens) {
      if (c.sleepingInside) continue; // Спит внутри дома
      ctx.beginPath();
      const isSleepOut = c.state === 'sleep_outside';
      const isRest = c.state === 'rest';
      ctx.fillStyle = c.rioting ? '#ef4444'
        : c.sickTimer > 0 ? '#a3e635'
        : isSleepOut ? '#93c5fd'
        : isRest ? '#fed7aa'
        : (c.buildTargetId || c.buildSegKey) ? '#fbbf24'
        : c.state === 'haul_to_pyramid' ? '#c084fc'
        : c.isChild ? '#fde68a'
        : '#f8fafc';
      ctx.arc(c.x, c.y, c.isChild ? 2.2 : 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 0.9; ctx.stroke();
      // Визуальный груз в руках носильщика (бревно / кукуруза / копал)
      if (c.carryType && (c.state === 'haul_to_depot' || c.state === 'haul_to_sawmill' || c.state === 'haul_to_copal' || c.state === 'haul_to_pyramid')) {
        ctx.fillStyle = c.carryType === 'wood' ? '#b45309' : c.carryType === 'foodRaw' ? '#84cc16' : c.carryType === 'copal' ? '#f59e0b' : '#c084fc';
        ctx.beginPath();
        ctx.arc(c.x + 2.8, c.y - 2.6, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      if (isSleepOut) {
        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 7.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('z', c.x + 4, c.y - 3);
      }
    }

    // 14. Камни и частицы
    for (const r of state.rocks) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(r.tx, r.ty, 10 * (1 - r.progress * 0.5), 0, Math.PI * 2); ctx.stroke();
      const lift = Math.sin(r.progress * Math.PI) * 32;
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(r.x, r.y - lift, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(r.x, r.y - lift, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of state.particles) { ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;

    // 14б. Активная сеть Щита Пирамиды: купол строго на Пояс 1 (до Кольца 2) + локальные мини-купола Защитных кристаллов у ручьёв
    const shieldNet = S.getShieldNetworkStatus(state);
    if (shieldNet.active) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      ctx.save();
      for (const d of shieldNet.domes) {
        const isCore = d.kind === 'pyramid';
        const innerR = isCore ? M.PYRAMID_RADIUS * 0.8 : 4;
        const grad = ctx.createRadialGradient(d.x, d.y, innerR, d.x, d.y, d.r);
        grad.addColorStop(0, 'rgba(0, 245, 212, 0.03)');
        grad.addColorStop(0.7, 'rgba(0, 229, 255, 0.09)');
        grad.addColorStop(1, `rgba(0, 245, 212, ${0.22 + pulse * 0.09})`);
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = isCore
          ? `rgba(0, 245, 212, ${0.75 + pulse * 0.2})`
          : `rgba(56, 189, 248, ${0.72 + pulse * 0.22})`;
        ctx.lineWidth = isCore ? (2.6 + pulse * 0.7) : (2.0 + pulse * 0.5);
        ctx.shadowColor = '#00f5d4'; ctx.shadowBlur = isCore ? 12 : 8;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;

        if (isCore) {
          ctx.save();
          ctx.setLineDash([7, 7]);
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = `rgba(253, 230, 138, ${0.38 + pulse * 0.25})`;
          ctx.beginPath(); ctx.arc(CX, CY, M.PYRAMID_RADIUS + 10 + pulse * 2.5, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    const dayPhase = S.getDayPhase(state);
    if (!state.atlasCutscene.active) {
      if (dayPhase === 'sleep') {
        ctx.fillStyle = 'rgba(10, 15, 38, 0.36)';
        ctx.beginPath(); ctx.arc(CX, CY, M.LAVA_RADIUS + 14, 0, Math.PI * 2); ctx.fill();
      } else if (dayPhase === 'rest') {
        ctx.fillStyle = 'rgba(120, 45, 18, 0.14)';
        ctx.beginPath(); ctx.arc(CX, CY, M.LAVA_RADIUS + 14, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 15. Снэп-превью строительства (ручей, снос ручья или дуговое здание)
    if (uiState.buildTool && uiState.hoverPos && !window.TWD_CONFIG.BUILDINGS[uiState.buildTool].isAtlas) {
      const { x, y } = uiState.hoverPos;
      const def = window.TWD_CONFIG.BUILDINGS[uiState.buildTool];
      const check = M.canPlaceBuilding(uiState.buildTool, x, y, state, Boolean(uiState.buildRotated));
      const afford = def.isDeleteStream || S.canAfford(state, def.cost);
      const ok = check.ok && afford;

      if (def.isBridge) {
        if (check.bridge) {
          const br = check.bridge;
          ctx.save();
          ctx.translate(br.x, br.y);
          ctx.rotate((br.deg * Math.PI) / 180);
          const w = (br.rOut - br.rIn) + 6;
          // Направляющая луча, к которому привязан мост
          ctx.strokeStyle = ok ? 'rgba(253, 230, 138, 0.7)' : 'rgba(248, 113, 113, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(-w / 2 - 12, 0);
          ctx.lineTo(w / 2 + 12, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = ok ? 'rgba(217, 119, 6, 0.75)' : 'rgba(239, 68, 68, 0.52)';
          ctx.fillRect(-w / 2, -6.5, w, 13);
          ctx.strokeStyle = ok ? '#fde68a' : '#f87171';
          ctx.lineWidth = 2;
          ctx.strokeRect(-w / 2, -6.5, w, 13);
          ctx.restore();
        } else if (!ok && check.reason) {
          ctx.save(); ctx.translate(x, y);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-135, -24, 270, 17);
          ctx.fillStyle = '#fca5a5'; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(check.reason, 0, -12);
          ctx.restore();
        }
      } else if (def.isStream || def.isDeleteStream) {
        if (check.seg && !check.seg.blocked) {
          ctx.strokeStyle = !ok ? '#ef4444' : def.isDeleteStream ? '#f87171' : check.dryHint ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(check.seg.p1.x, check.seg.p1.y); ctx.lineTo(check.seg.p2.x, check.seg.p2.y); ctx.stroke();
          if (!ok && check.reason) {
            ctx.save(); ctx.translate(check.seg.x, check.seg.y);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-145, -24, 290, 17);
            ctx.fillStyle = '#fca5a5'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(check.reason, 0, -12);
            ctx.restore();
          } else if (check.dryHint && ok) {
            ctx.save(); ctx.translate(check.seg.x, check.seg.y);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-132, -24, 264, 17);
            ctx.fillStyle = '#fde68a'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(check.dryHint, 0, -12);
            ctx.restore();
          }
        }
      } else if (check.geom) {
        const g = check.geom;
        if (uiState.buildTool === 'sawmill') drawRadiusCircle(g.x, g.y, C.SAWMILL_RADIUS || 62, ok ? '#4ade80' : '#f87171', null);
        else if (uiState.buildTool === 'copal_collector') drawRadiusCircle(g.x, g.y, C.COPAL_COLLECTOR_RADIUS || 68, ok ? '#fbbf24' : '#f87171', null);
        else if (uiState.buildTool === 'farm') drawRadiusCircle(g.x, g.y, C.FARM_RADIUS || 58, ok ? '#bef264' : '#f87171', null);
        else if (uiState.buildTool === 'shield_crystal') drawRadiusCircle(g.x, g.y, C.SHIELD_CRYSTAL_RADIUS || 48, ok ? '#00f5d4' : '#f87171', ok ? 'rgba(0, 245, 212, 0.12)' : null);
        traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
        ctx.fillStyle = !ok ? 'rgba(239, 68, 68, 0.42)' : check.hotHint ? 'rgba(245, 158, 11, 0.46)' : 'rgba(34, 197, 94, 0.48)'; ctx.fill();
        ctx.strokeStyle = !ok ? '#f87171' : check.hotHint ? '#fbbf24' : '#4ade80'; ctx.lineWidth = 2.2; ctx.stroke();
        if (!ok) {
          ctx.save(); ctx.translate(g.x, g.y);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-125, -24, 250, 17);
          ctx.fillStyle = '#fca5a5'; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(!afford ? 'Нет ресурсов' : check.reason, 0, -12);
          ctx.restore();
        } else if (check.hotHint) {
          ctx.save(); ctx.translate(g.x, g.y);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-145, -24, 290, 17);
          ctx.fillStyle = '#fde68a'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(check.hotHint, 0, -12);
          ctx.restore();
        }
      } else if (!ok && check.reason) {
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-130, -24, 260, 17);
        ctx.fillStyle = '#fca5a5'; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(check.reason, 0, -12);
        ctx.restore();
      }
    }

    // 15b. Пульсирующий маркер ! / ✦ прямо над челиком или зданием для активного события / квеста / укуса
    const evPin = S.getActiveEventWorldPos ? S.getActiveEventWorldPos(state) : null;
    if (evPin) {
      const bob = Math.sin(t * 6) * 3.5;
      const pulseR = 13 + ((t * 24) % 18);
      const pulseAlpha = Math.max(0, 1 - ((t * 24) % 18) / 18);
      const px = evPin.x;
      const py = evPin.y - 20 + bob;

      ctx.save();
      // Кольцевая волна вокруг самого объекта/челика
      ctx.strokeStyle = evPin.color;
      ctx.globalAlpha = pulseAlpha * 0.85;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(evPin.x, evPin.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Указатель-кружок с восклицательным знаком над головой + круговой таймер ожидания!
      const ev = state.activeEvent;
      const hasTimer = ev && ev.responseTotalHours > 0 && ev.responseRemainingHours != null;
      const timerRatio = hasTimer ? Math.max(0, Math.min(1, ev.responseRemainingHours / ev.responseTotalHours)) : 1;
      const urgent = hasTimer && timerRatio < 0.28;
      const pinColor = urgent ? '#ef4444' : evPin.color;

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1c1917';
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Круговая дуга оставшегося времени (тает по часовой стрелке, без лишнего текста)
      ctx.strokeStyle = pinColor;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(px, py, 12.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timerRatio, false);
      ctx.stroke();

      ctx.fillStyle = pinColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(evPin.symbol || '!', px, py + 0.5);
      ctx.restore();
    }

    // 16. Катсцена пробуждения Атланта (завершается к p=0.72, затем ~2с пауза полюбоваться до модалки)
    if (state.atlasCutscene.active || state.victory) {
      const p = state.victory ? 1 : Math.min(1, state.atlasCutscene.progress / 0.72);
      const beamEnd = M.polar(M.LAVA_RADIUS + 14, -90);
      ctx.save();
      ctx.strokeStyle = `rgba(0, 245, 212, ${Math.min(1, p * 2.5)})`;
      ctx.lineWidth = 10 + Math.sin(t * 25) * 3; ctx.shadowColor = '#00f5d4'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.moveTo(CX, CY);
      ctx.lineTo(CX + (beamEnd.x - CX) * Math.min(1, p * 2.2), CY + (beamEnd.y - CY) * Math.min(1, p * 2.2));
      ctx.stroke(); ctx.restore();
      if (p > 0.35) {
        const rise = Math.min(1, (p - 0.35) / 0.55);
        ctx.save(); ctx.translate(CX, 22); ctx.globalAlpha = rise;
        ctx.fillStyle = '#57534e'; ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 2.5;
        const span = 24 + rise * 48;
        ctx.fillRect(-span, -10, span * 2, 20); ctx.strokeRect(-span, -10, span * 2, 20);
        ctx.fillStyle = '#78716c'; ctx.beginPath(); ctx.arc(0, 0, 14 * rise + 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#00f5d4'; ctx.fillRect(-6, -2, 4, 3); ctx.fillRect(2, -2, 4, 3);
        ctx.restore();
      }
    }

    ctx.restore();

    // Косой зелёно-серый Отравленный дождь поверх всего экрана во время acid_rain
    const curEra = S.getCurrentEra ? S.getCurrentEra(state) : null;
    if (curEra && curEra.cataclysm === 'acid_rain') {
      ctx.save();
      ctx.fillStyle = 'rgba(22, 48, 36, 0.14)';
      ctx.fillRect(0, 0, v.w, v.h);
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.28)';
      ctx.lineWidth = 1.1;
      const dropCount = 85;
      const speedY = state.paused ? 0 : (t * 420);
      const speedX = state.paused ? 0 : (t * 95);
      ctx.beginPath();
      for (let d = 0; d < dropCount; d++) {
        const rx = ((d * 97.3 - speedX + cam.x * 1.4) % (v.w + 80) + (v.w + 80)) % (v.w + 80) - 40;
        const ry = ((d * 61.7 + speedY + cam.y * 1.4) % (v.h + 60) + (v.h + 60)) % (v.h + 60) - 30;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 18);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (cam.zoom > 1.02) {
      ctx.save();
      ctx.fillStyle = 'rgba(28, 25, 23, 0.82)';
      ctx.fillRect(12, v.h - 62, 76, 22);
      ctx.fillStyle = '#d6d3d1';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🔍 ${cam.zoom.toFixed(1)}x`, 50, v.h - 47);
      ctx.restore();
    }
  }

  return { render };
})();
