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
        const r0 = b.rIn + r * M.ROW_H, r1 = r0 + M.ROW_H;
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

    // 6. Кольца 2, 3, 4 (либо Ровные замкнутые + 6 островов, либо Глиф: 3 дуги + Сюрикен 6)
    for (let c = 0; c < 24; c++) {
      const a0 = -90 + c * 15, a1 = a0 + 15, w2 = ws.isR2At(a0 + 7.5);
      traceArcSector(ctx, M.C2_IN, M.C2_OUT, a0, a1);
      ctx.fillStyle = state.mapLayout === 'even' ? (w2 ? '#00d4ff' : '#38322e') : (w2 ? '#255942' : '#7a4526');
      ctx.fill();
    }
    for (let c = 0; c < 36; c++) {
      const a0 = -90 + c * 10, a1 = a0 + 10, w3 = ws.isR3At(a0 + 5), w4 = ws.isR4At(a0 + 5);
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
      const r0 = b.rIn + rowIdx * M.ROW_H - (rowIdx === 0 ? 2 : 0);
      const r1 = b.rIn + (rowIdx + 1) * M.ROW_H + (rowIdx === b.rows - 1 ? 2 : 0);
      const deg = M.getRayDeg(b, rayIdx, (r0 + r1) / 2);
      const p1 = M.polar(r0, deg), p2 = M.polar(r1, deg);
      const watered = ws.wateredSegs.has(k);

      ctx.strokeStyle = '#292524'; ctx.lineWidth = 5.2; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      if (watered) {
        ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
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

    // 10. Стартовые кучи ресурсов (кликабельные)
    for (const p of state.piles) {
      const isSel = uiState.selectedPileId === p.id;
      ctx.save(); ctx.translate(p.x, p.y);
      const rad = (p.type === 'crystal' ? 9 : 11) * Math.max(0.55, p.amount / p.maxAmount);
      ctx.fillStyle = p.type === 'wood' ? '#854d0e' : p.type === 'foodRaw' ? '#84cc16' : p.type === 'copal' ? '#f59e0b' : '#00f5d4';
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(0,0,0,0.65)'; ctx.lineWidth = isSel ? 2.5 : 1.5; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.type === 'wood' ? 'Д' : p.type === 'foodRaw' ? 'Е' : p.type === 'copal' ? 'К' : '★', 0, 0.5);
      if (p.workers > 0) {
        ctx.fillStyle = '#fef08a'; ctx.font = 'bold 8.5px monospace';
        ctx.fillText(`${p.workers}/${p.maxWorkers}`, 0, rad + 7);
      }
      ctx.restore();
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

        const pct = Math.min(100, Math.round((b.buildProgress / b.buildTime) * 100));
        ctx.save(); ctx.translate(b.x, b.y);
        ctx.fillStyle = 'rgba(28, 25, 23, 0.85)'; ctx.fillRect(-16, -6, 32, 12);
        ctx.fillStyle = '#fde047'; ctx.font = 'bold 8.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`🔨${pct}%`, 0, 0.5);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = b.onFire ? '#dc2626' : def.color; ctx.fill();
      ctx.strokeStyle = isSelected ? '#ffffff' : '#1c1917'; ctx.lineWidth = isSelected ? 2.6 : 1.5; ctx.stroke();

      ctx.save(); ctx.translate(b.x, b.y);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(def.short.slice(0, 6), 0, def.maxWorkers > 0 ? -3.5 : 0);
      if (def.maxWorkers > 0) {
        ctx.font = '8.5px monospace'; ctx.fillStyle = '#fef08a';
        ctx.fillText(`${b.workers}/${def.maxWorkers}`, 0, 6);
      }
      if (b.onFire) { ctx.font = '13px sans-serif'; ctx.fillText('🔥', 0, -13); }
      else if (lacksWater) { ctx.fillStyle = '#ef4444'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('💧!', 0, -12); }
      else if (b.typeId === 'altar') { ctx.font = '10px sans-serif'; ctx.fillText(b.altarResource === 'wood' ? '🪵' : b.altarResource === 'foodRaw' ? '🌽' : '🟡', 0, -12); }
      ctx.restore();
    }

    // 12. Центральная Великая Пирамида
    ctx.save(); ctx.translate(CX, CY);
    ctx.fillStyle = '#4a433d'; ctx.strokeStyle = uiState.selectedPyramid ? '#00f5d4' : '#c9b896'; ctx.lineWidth = uiState.selectedPyramid ? 3 : 1.8;
    ctx.fillRect(-26, -26, 52, 52); ctx.strokeRect(-26, -26, 52, 52);
    ctx.fillStyle = '#635950'; ctx.fillRect(-17, -17, 34, 34); ctx.strokeRect(-17, -17, 34, 34);
    ctx.fillStyle = state.res.energy > 5 ? '#00e5ff' : '#475569'; ctx.fillRect(-7, -7, 14, 14);
    if (state.waterLevel >= 1) {
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)'; ctx.lineWidth = 3.5;
      for (const d of [0, 90, 180, 270]) { const a = M.degToRad(d); ctx.beginPath(); ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); ctx.stroke(); }
    }
    ctx.restore();

    // 13. Жители
    for (const c of state.citizens) {
      ctx.beginPath();
      ctx.fillStyle = c.rioting ? '#ef4444' : c.sickTimer > 0 ? '#a3e635' : (c.buildTargetId || c.buildSegKey) ? '#fbbf24' : c.state === 'haul_to_pyramid' ? '#c084fc' : c.isChild ? '#fde68a' : '#f8fafc';
      ctx.arc(c.x, c.y, c.isChild ? 2.2 : 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 0.9; ctx.stroke();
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

    if (S.isNight(state) && !state.atlasCutscene.active) {
      ctx.fillStyle = 'rgba(10, 15, 38, 0.34)';
      ctx.beginPath(); ctx.arc(CX, CY, M.LAVA_RADIUS + 14, 0, Math.PI * 2); ctx.fill();
    }

    // 15. Снэп-превью строительства (ручей, снос ручья или дуговое здание)
    if (uiState.buildTool && uiState.hoverPos && !window.TWD_CONFIG.BUILDINGS[uiState.buildTool].isAtlas) {
      const { x, y } = uiState.hoverPos;
      const def = window.TWD_CONFIG.BUILDINGS[uiState.buildTool];
      const check = M.canPlaceBuilding(uiState.buildTool, x, y, state);
      const afford = def.isDeleteStream || S.canAfford(state, def.cost);
      const ok = check.ok && afford;

      if (def.isStream || def.isDeleteStream) {
        if (check.seg && !check.seg.blocked) {
          ctx.strokeStyle = ok ? (def.isDeleteStream ? '#f87171' : '#38bdf8') : '#ef4444';
          ctx.lineWidth = 6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(check.seg.p1.x, check.seg.p1.y); ctx.lineTo(check.seg.p2.x, check.seg.p2.y); ctx.stroke();
        }
      } else if (check.geom) {
        const g = check.geom;
        traceArcSector(ctx, g.rIn, g.rOut, g.a0, g.a1);
        ctx.fillStyle = ok ? 'rgba(34, 197, 94, 0.48)' : 'rgba(239, 68, 68, 0.42)'; ctx.fill();
        ctx.strokeStyle = ok ? '#4ade80' : '#f87171'; ctx.lineWidth = 2.2; ctx.stroke();
        if (!ok) {
          ctx.save(); ctx.translate(g.x, g.y);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'; ctx.fillRect(-105, -24, 210, 17);
          ctx.fillStyle = '#fca5a5'; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(!afford ? 'Нет ресурсов' : check.reason, 0, -12);
          ctx.restore();
        }
      }
    }

    // 16. Катсцена пробуждения Атланта
    if (state.atlasCutscene.active || state.victory) {
      const p = state.victory ? 1 : state.atlasCutscene.progress;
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
