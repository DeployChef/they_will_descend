// TWD Light — Режиссёр нарратива, диалогов и квестов-обещаний (декларативная база для переноса в Unity)
window.TWDNarrative = (function () {
  const SPEAKERS = {
    tlaloc: { id: 'tlaloc', name: 'Тлалок',   role: 'Старый разведчик', color: '#f59e0b', icon: '🧭' },
    ahkin:  { id: 'ahkin',  name: 'Ах-Кин',   role: 'Жрец из Шкарета',  color: '#f87171', icon: '🔥' },
    ixchel: { id: 'ixchel', name: 'Иш-Чель',  role: 'Резчица камня',    color: '#2dd4bf', icon: '🔷' },
    kana:   { id: 'kana',   name: 'Кана',     role: 'Старейшина',       color: '#a3e635', icon: '🌾' }
  };

  // Квесты-обещания с живым прогрессом и таймером (как во Frostpunk)
  const QUEST_DEFS = {
    q_turn_on_water: {
      id: 'q_turn_on_water',
      title: 'Остуди плато водой',
      speaker: 'tlaloc',
      durationHours: 18,
      goalText: 'Кликни на Пирамиду и подними подачу воды до Уровня 1+',
      progress: (s) => {
        const wl = s.waterLevel || 0;
        return { cur: Math.min(1, wl), target: 1, done: wl >= 1, label: `Вода Пирамиды: Ур. ${wl} / 1` };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 8); S.addLog(s, '✅ Поток воды хлынул по первому кольцу — камень остывает! (+8 Довольства)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 8); S.addLog(s, '❌ Люди изнемогают от жара без воды из Пирамиды (−8 Довольства).', 'warn'); }
    },
    q_first_roof: {
      id: 'q_first_roof',
      title: 'Крыша до первой ночи',
      speaker: 'kana',
      durationHours: 22,
      goalText: 'Построить 3 жилые хижины',
      progress: (s) => {
        const n = s.buildings.filter(b => b.typeId === 'hut' && !b.constructing).length;
        return { cur: n, target: 3, done: n >= 3, label: `Хижины: ${n} / 3` };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 10); S.addLog(s, '✅ Обещание выполнено: крыши готовы! (+10 Довольства)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 12); S.addLog(s, '❌ Обещание сорвано: люди снова ночуют на камне (−12 Довольства).', 'danger'); }
    },
    q_shaman_and_idol: {
      id: 'q_shaman_and_idol',
      title: 'Расшифровка знаков',
      speaker: 'ixchel',
      durationHours: 28,
      goalText: 'Построить Дом Шамана и назначить хотя бы 1 шамана',
      progress: (s) => {
        const active = s.buildings.some(b => b.typeId === 'shaman_hut' && !b.constructing && b.workers > 0);
        const built = s.buildings.some(b => b.typeId === 'shaman_hut' && !b.constructing);
        return { cur: active ? 2 : built ? 1 : 0, target: 2, done: active, label: `${built ? 'Дом Шамана ✓' : 'Нужен Дом Шамана'} · ${active ? 'Шаман на смене ✓' : 'Назначь шамана'}` };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 8); s.favor = Math.min(100, s.favor + 5); S.addLog(s, '✅ Шаманы приступили к расшифровке Манускриптов! (+8 Довольства, +5 Милости)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 6); S.addLog(s, '❌ Без Дома Шамана мы слепы перед древними механизмами (−6 Довольства).', 'warn'); }
    },
    q_first_altar: {
      id: 'q_first_altar',
      title: 'Дым на ступенях',
      speaker: 'ahkin',
      durationHours: 56,
      goalText: 'Изучить «Древние Алтари» и построить Большой Алтарь',
      progress: (s) => {
        const hasA = s.buildings.some(b => b.typeId === 'altar' && !b.constructing);
        const fav = Math.round(s.favor);
        return { cur: hasA ? 1 : 0, target: 1, done: hasA, label: `${hasA ? 'Алтарь ✓' : 'Нужен Алтарь (П3)'} · Милость ${fav}%` };
      },
      onSuccess: (s, S) => { s.favor = Math.min(100, s.favor + 12); s.morale = Math.min(100, s.morale + 6); S.addLog(s, '✅ Обещание жрецу выполнено: сердце Пирамиды снова питается (+12 Милости, +6 Довольства).', 'good'); },
      onFail:    (s, S) => { s.favor = Math.max(0, s.favor - 8); s.morale = Math.max(0, s.morale - 6); S.addLog(s, '❌ Обещание жрецу сорвано (−8 Милости, −6 Довольства).', 'danger'); }
    },
    q_build_kitchen: {
      id: 'q_build_kitchen',
      title: 'Горячая похлёбка',
      speaker: 'kana',
      durationHours: 44,
      goalText: 'Построить Кухню (изучить «Каменный очаг»)',
      progress: (s) => {
        const n = s.buildings.filter(b => b.typeId === 'kitchen' && !b.constructing).length;
        return { cur: n, target: 1, done: n >= 1, label: `Кухня: ${n} / 1` };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 12); s.res.rations += 10; S.addLog(s, '✅ Кухня запущена! Горячая еда подняла дух (+12 Довольства, +10 пайков).', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 10); S.addLog(s, '❌ Люди всё ещё жуют сырое зерно (−10 Довольства).', 'danger'); }
    },
    q_build_healer: {
      id: 'q_build_healer',
      title: 'Помощь пострадавшим',
      speaker: 'kana',
      durationHours: 24,
      goalText: 'Построить Хижину Знахаря и назначить лекаря',
      progress: (s) => {
        const active = s.buildings.some(b => b.typeId === 'healer_hut' && !b.constructing && b.workers > 0);
        const built = s.buildings.some(b => b.typeId === 'healer_hut' && !b.constructing);
        return { cur: active ? 2 : built ? 1 : 0, target: 2, done: active, label: active ? 'Лекарь на посту ✓' : built ? 'Назначь лекаря!' : 'Знахарь: 0 / 1' };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 8); s.res.copal += 4; S.addLog(s, '✅ Хижина Знахаря открыта! (+8 Довольства, +4 Копала)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 10); S.addLog(s, '❌ Раненые остались без помощи (−10 Довольства).', 'danger'); }
    },
    q_cool_rings: {
      id: 'q_cool_rings',
      title: 'Пробить второе кольцо',
      speaker: 'ixchel',
      durationHours: 30,
      goalText: 'Подать воду (ур. 1+) и проложить 4 секции ручья',
      progress: (s) => {
        const segs = s.builtSegs ? s.builtSegs.size : 0;
        const okW = s.waterLevel >= 1;
        return { cur: Math.min(4, segs), target: 4, done: okW && segs >= 4, label: `Вода ур.${s.waterLevel} · Ручьи: ${segs} / 4` };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 8); s.res.energy = Math.min(s.res.maxEnergy, s.res.energy + 15); S.addLog(s, '✅ Каналы Зодчих ожили! (+8 Довольства, +15⚡)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 6); S.addLog(s, '❌ Вода так и не дошла до второго кольца (−6 Довольства).', 'warn'); }
    },
    q_shield_rain: {
      id: 'q_shield_rain',
      title: 'Купол от отравленного дождя',
      speaker: 'ixchel',
      durationHours: 18,
      goalText: 'Включить Щит Пирамиды, чтобы спасти склад',
      progress: (s) => {
        const on = Boolean(s.shieldActive);
        return { cur: on ? 1 : 0, target: 1, done: on, label: on ? 'Купол поднят ✓' : 'Щит выключен' };
      },
      onSuccess: (s, S) => { s.morale = Math.min(100, s.morale + 12); s.res.rations += 12; S.addLog(s, '✅ Бирюзовый купол закрыл запасы от яда! (+12 Довольства, +12 пайков)', 'good'); },
      onFail:    (s, S) => { s.morale = Math.max(0, s.morale - 10); S.addLog(s, '❌ Кислотный дождь прожёг открытые мешки (−10 Довольства).', 'danger'); }
    },
    q_hold_judgment: {
      id: 'q_hold_judgment',
      title: 'Утихомирить бурю',
      speaker: 'ahkin',
      durationHours: 20,
      goalText: 'Поднять Милость богов до 60%',
      progress: (s) => {
        const fav = Math.round(s.favor);
        return { cur: fav, target: 60, done: fav >= 60, label: `Милость: ${fav}% / 60%` };
      },
      onSuccess: (s, S) => { s.favor = Math.min(100, s.favor + 10); s.morale = Math.min(100, s.morale + 6); S.addLog(s, '✅ Милость восстановлена без крови! (+10 Милости, +6 Довольства)', 'good'); },
      onFail:    (s, S) => { s.favor = Math.max(0, s.favor - 10); S.addLog(s, '❌ Буря не утихла — жрец требует жертв (−10 Милости).', 'danger'); }
    },
    q_charge_gates: {
      id: 'q_charge_gates',
      title: 'Залп Северных Врат',
      speaker: 'ixchel',
      durationHours: 0, // Бессрочная сюжетная цель
      goalText: 'Накопить 1400⚡ (нужен Кристалл-накопитель) и активировать «???»',
      progress: (s) => {
        const en = Math.floor(s.res.energy || 0);
        return { cur: Math.min(1400, en), target: 1400, done: Boolean(s.victory || s.atlasCutscene.active), label: `Энергия: ${en} / 1400⚡ (лимит ${s.res.maxEnergy})` };
      },
      onSuccess: (s, S) => { S.addLog(s, '✅ Пусковой импульс ушёл в лаву!', 'good'); },
      onFail:    () => {}
    }
  };

  // Сцены-диалоги (сюжетные вехи + кризисы + законы Скрижали + отложенные последствия)
  const SCENES = [
    {
      id: 'sc_act1_shaman',
      priority: 100,
      category: 'story',
      anchor: 'pyramid',
      title: 'Древние знаки на Пирамиде',
      condition: (s) => (s.day === 1 && s.hour >= 7.3) || s.day >= 2,
      dialogue: [
        { speaker: 'ixchel', text: 'Вождь, смотри на барельефы у подножия! В Ядре Пирамиды ещё тлеет остаток энергии, но без расшифровки этих знаков мы не откроем технологии и не узнаем, как возвести Алтари.' },
        { speaker: 'ahkin',  text: 'Поставь первым делом Дом Шамана и посади туда писца. А если небо начнёт хмуриться раньше — всегда можно поставить дешёвого Малого Идола, чтобы выиграть время.' }
      ],
      choices: [
        { label: 'Построить Дом Шамана и начать расшифровку (28 ч)', desc: 'Первый квест (28 ч) · Успех: +8 Довольства, +5 Милости', questId: 'q_shaman_and_idol', morale: 2 },
        { label: '«Понял, займусь этим сам»', desc: 'Без таймера', morale: 0 }
      ]
    },
    {
      id: 'sc_act1_heat_creep',
      priority: 94,
      category: 'story',
      anchor: 'pyramid',
      title: '🔥 Жар ползёт от лавы к центру!',
      condition: (s) => ((s.day === 1 && s.hour >= 12.0) || s.day >= 2) && (s.waterLevel || 0) === 0,
      dialogue: [
        { speaker: 'tlaloc', text: 'Смотри на камень под ногами! Прохлада отступила от краёв, и раскалённый жар уже подполз прямо к нашему лагерю — людям очень жарко, стройка замедлилась.' },
        { speaker: 'ixchel', text: 'Кликни по центральной Пирамиде и включи подачу воды на Уровень 1! В Ядре ещё есть запас энергии — поток остудит всё первое кольцо и даст воду ручьям.' }
      ],
      choices: [
        { label: 'Включить подачу воды на Пирамиде (18 ч)', desc: 'Квест: поднять воду до Ур. 1+ · Успех: +8 Довольства', questId: 'q_turn_on_water', morale: 2 },
        { label: '«Потерпим, пока экономим энергию»', desc: 'Без квеста · −4 Довольства', morale: -4 }
      ]
    },
    {
      id: 'sc_act1_roof',
      priority: 96,
      category: 'story',
      anchor: 'warehouse',
      title: 'Первая ночь на голом камне',
      condition: (s) => s.day === 1 && s.hour >= 9.5 && s.buildings.filter(b => b.typeId === 'hut' && !b.constructing).length < 3,
      dialogue: [
        { speaker: 'kana',   text: 'Двадцать два человека сидят у мешков под открытым небом. К девяти вечера из папоротника выползут пепельные гадюки.' },
        { speaker: 'tlaloc', text: 'Не трать всё дерево на дальние тропы. Дай людям хотя бы три хижины до завтрашнего утра — и они пойдут за тобой куда угодно.' }
      ],
      choices: [
        { label: 'Пообещать 3 хижины за 22 часа', desc: 'Квест: 3 хижины · Успех: +10 Довольства · Провал: −12', questId: 'q_first_roof', morale: 3 },
        { label: '«Обещать не стану, но начнём стройку»', desc: 'Без штрафа за срок · −2 Довольства', morale: -2 }
      ]
    },
    {
      id: 'sc_act1_altar',
      priority: 82,
      category: 'story',
      title: 'Голодное небо над Пирамидой',
      condition: (s) => (s.day >= 3) || (s.day >= 2 && s.hour >= 16.0 && s.buildings.some(b => b.typeId === 'shaman_hut' && !b.constructing)),
      dialogue: [
        { speaker: 'ahkin',  text: 'В Шкарете молодые охотники посмеялись над чашей. К полудню с неба посыпались камни размером с быка. Малых Идолов надолго не хватит!' },
        { speaker: 'ixchel', text: 'Изучи в Доме Шамана «Древние Алтари» и возведи Большой Алтарь на одном из постаментов 3-го кольца — только он сможет пополнять Энергию Пирамиды.' }
      ],
      choices: [
        { label: 'Пообещать Большой Алтарь (56 ч)', desc: 'Квест на 56 ч · Успех: +12 Милости, +6 Довольства', questId: 'q_first_altar', favor: 4 },
        { label: '«Сначала укрепим лагерь — небо подождёт»', desc: '+4 Довольства · −5 Милости', morale: 4, favor: -5 }
      ]
    },
    {
      id: 'sc_snake_healer',
      priority: 92,
      category: 'crisis',
      anchor: 'sick',
      manualOnly: true,
      responseHours: 8,
      title: '🐍 Укус змеи: нужна лечебница',
      condition: () => false,
      dialogue: [
        { speaker: 'kana',   text: 'Вождь, в траве змея ужалила нашего паломника! Пока яд не смертелен, но без лечебницы он будет очень долго отлёживаться и не сможет работать.' },
        { speaker: 'ixchel', text: 'Нужна Хижина Знахаря. Лекарь быстро поставит его на ноги — а когда придёт Эра ядовитых змей, без знахаря такие укусы станут смертельными!' }
      ],
      choices: [
        { label: 'Построим Хижину Знахаря (24 ч)', desc: 'Квест: Хижина Знахаря · Успех: +8 Довольства и +4 Копала', questId: 'q_build_healer', morale: 2 },
        { label: 'Пусть отлёживается сам', desc: '−3 Довольства · Без лекаря больной не работает очень долго', morale: -3 }
      ]
    },
    {
      id: 'sc_crisis_raw_food',
      priority: 75,
      category: 'crisis',
      title: 'Сырой маис режет животы',
      condition: (s) => s.day >= 2 && s.res.rations < 2 && !s.buildings.some(b => b.typeId === 'kitchen'),
      dialogue: [
        { speaker: 'kana',   text: 'Вдова Ицмна ночами вытирает глаза, чтобы не пугать близнецов. От сырого зерна из рва у людей скручивает животы.' },
        { speaker: 'ixchel', text: 'В Доме Шамана на нулевом уровне есть чертёж «Каменного очага». С Кухней из одного мешка маиса выйдет вдвое больше пайков.' }
      ],
      choices: [
        { label: 'Пообещать построить Кухню (36 ч)', desc: 'Квест: Кухня · Успех: +12 Довольства и +10 пайков', questId: 'q_build_kitchen', morale: 4 },
        { label: '«Потерпят, пока крепнут стены»', desc: '−5 Довольства', morale: -5 }
      ]
    },
    {
      id: 'sc_crisis_altar_shifts',
      priority: 72,
      category: 'chronicle',
      anchor: 'altar',
      title: '📜 Скрижаль: Ночные смены у Алтарей',
      condition: (s) => s.day >= 2 && s.buildings.some(b => b.typeId === 'altar' && !b.constructing),
      dialogue: [
        { speaker: 'ahkin', text: 'С шести вечера носильщики бросают корзины и уходят спать. К рассвету чаши остывают, а туча над плато сгущается!' },
        { speaker: 'kana',  text: 'Если выгонишь людей на ночную тропу, змеи и усталость сделают своё дело. Решай сам, что тебе дороже.' }
      ],
      choices: [
        {
          label: 'Ввести две смены (24/7)',
          desc: 'Закон Скрижали: Алтари работают и ночью · −8 Довольства · Отложенное последствие',
          chronicleId: 'chr_altar_shifts', effect: 'altarNightShift', morale: -8, favor: 5,
          followUp: { id: 'sc_followup_night_shift', delayHours: 22 }
        },
        {
          label: 'Беречь людей ночью',
          desc: 'Закон Скрижали: Алтари только днём · +6 Довольства',
          chronicleId: 'chr_altar_shifts', effect: 'altarDayOnly', morale: 6, favor: 0
        }
      ]
    },
    {
      id: 'sc_followup_night_shift',
      priority: 95,
      category: 'followup',
      manualOnly: true,
      title: 'Юный Коатль на ступенях',
      dialogue: [
        { speaker: 'tlaloc', text: 'Семнадцатилетний Коатль приполз к нижней ступени на локтях — нога распухла от ночного укуса, но корзину он не бросил.' },
        { speaker: 'kana',   text: 'Вот цена твоих ночных смен. Ещё пара таких ночей — и племя встанет против тебя.' }
      ],
      choices: [
        { label: 'Отменить ночные смены на Алтарях', desc: 'Снимает закон 24/7 · +10 Довольства · −5 Милости', clearEffect: 'altarNightShift', morale: 10, favor: -5 },
        { label: 'Оставить 24/7 и наградить Коатля пайком (−3 🍞)', desc: '+8 Милости · −4 Довольства', morale: -4, favor: 8, resDelta: { rations: -3 } }
      ]
    },
    {
      id: 'sc_crisis_burn',
      priority: 78,
      category: 'chronicle',
      anchor: 'sick',
      title: '📜 Скрижаль: Цена раскалённого камня',
      condition: (s) => Boolean(s._hadHeatBurn),
      dialogue: [
        { speaker: 'tlaloc', text: 'Подошвы сандалий тлеют прямо на ходу! Рабочие повалились с тепловыми ожогами на сухой земле.' },
        { speaker: 'ixchel', text: 'Мы можем сначала подводить ручьи и ждать остывания, либо гнать бригады сквозь жар — но тогда без Хижины Знахаря люди начнут гибнуть.' }
      ],
      choices: [
        {
          label: 'Гнать смены через жар',
          desc: 'Закон Скрижали: стройка в жаре быстрее · перегрев +25% · −7 Довольства',
          chronicleId: 'chr_heat_push', effect: 'forcedHeatWork', morale: -7, favor: 0,
          questIfNoHealer: 'q_build_healer'
        },
        {
          label: 'Остужать камень прежде стройки',
          desc: 'Закон Скрижали: перегрев −30% · +6 Довольства · Квест на Знахаря',
          chronicleId: 'chr_heat_push', effect: 'carefulHeat', morale: 6, favor: 0,
          questIfNoHealer: 'q_build_healer'
        }
      ]
    },
    {
      id: 'sc_act2_ceiba',
      priority: 88,
      category: 'story',
      anchor: 'ceiba',
      title: 'Под корнями Надломленной Сейбы',
      condition: (s) => (s.ceibas && s.ceibas.some(c => c.phase === 'fissure')) || (s.day >= 3 && s.hour >= 10),
      dialogue: [
        { speaker: 'ixchel', text: 'Иди посмотри на корни Сейбы! Под ней нет земли — в скалу уходит идеально ровный шестигранный колодец из позеленевшей меди!' },
        { speaker: 'ahkin',  text: 'Сейба никогда не держала небо... Она просто выросла поверх лопнувшей трубы Зодчих Первого Солнца и веками пила их смолу.' }
      ],
      choices: [
        { label: 'Открыть правду и пробить 2-е кольцо водой', desc: '+6 Довольства · −4 Милости · Квест на ручьи (+15⚡)', questId: 'q_cool_rings', morale: 6, favor: -4 },
        { label: 'Сохранить тайну ради спокойствия жрецов', desc: '+8 Милости · +4 Копала', favor: 8, resDelta: { copal: 4 } }
      ]
    },
    {
      id: 'sc_crisis_copal_triage',
      priority: 74,
      category: 'chronicle',
      title: '📜 Скрижаль: Смола для живых или для неба',
      condition: (s) => s.day >= 3 && (s.res.copal >= 1 || s.citizens.some(c => c.sickTimer > 0)),
      dialogue: [
        { speaker: 'ahkin',  text: 'Положи черепок на место, девчонка! Эту смолу собрали для утренней чаши. Погасишь алтарь ради одного — завтра сгорят все тридцать.' },
        { speaker: 'ixchel', text: 'У Балама нога почернела от укуса. Без горячей смолы в Хижине Знахаря он до утра не дотянет!' }
      ],
      choices: [
        { label: 'Отдать приоритет Знахарям', desc: 'Закон Скрижали: расход Копала на лечение −50% · +8 Довольства · −6 Милости', chronicleId: 'chr_copal_triage', effect: 'copalHealers', morale: 8, favor: -6 },
        { label: 'Всё золото смолы — в Алтари', desc: 'Закон Скрижали: +12 Милости · −6 Довольства', chronicleId: 'chr_copal_triage', effect: 'copalAltars', morale: -6, favor: 12 }
      ]
    },
    {
      id: 'sc_crisis_food_low',
      priority: 70,
      category: 'chronicle',
      title: '📜 Скрижаль: Голодный паёк',
      condition: (s) => (s.day >= 4) || ((s.res.foodRaw || 0) + (s.res.rations || 0) < 16),
      dialogue: [
        { speaker: 'kana',   text: 'Мешки на Главном складе просели до дна. Если не урежем порции прямо сейчас, через пару суток начнём хоронить людей.' },
        { speaker: 'tlaloc', text: 'Вода из рва да горсть маиса — протянем. Только люди запомнят, как им урезали миску.' }
      ],
      choices: [
        { label: 'Ввести урезанный паёк', desc: 'Закон Скрижали: расход еды −25% · −8 Довольства', chronicleId: 'chr_food_law', effect: 'thinRations', morale: -8, favor: 0 },
        { label: 'Оставить полную чашу', desc: 'Закон Скрижали: +10 Довольства · обычный расход', chronicleId: 'chr_food_law', effect: 'fullRations', morale: 10, favor: 0 }
      ]
    },
    {
      id: 'sc_crisis_low_favor',
      priority: 82,
      category: 'crisis',
      title: 'Тень обсидианового ножа',
      condition: (s) => s.day >= 2 && s.favor < 38,
      dialogue: [
        { speaker: 'ahkin',  text: 'Небо темнеет, камни уже бьют по внешним поясам! Одна жизнь на вершине сейчас погасит бурю — или к закату мы похороним всех.' },
        { speaker: 'tlaloc', text: 'Не давай им, вождь. Если они сегодня положат своего на камень, завтра им уже не захочется быть людьми.' }
      ],
      choices: [
        { label: 'Запретить кровь — поднять Милость дарами (20 ч)', desc: 'Квест: Милость до 60% · +6 Довольства', questId: 'q_hold_judgment', morale: 6 },
        { label: 'Отложить спор (решать через Пирамиду)', desc: '−4 Довольства · −4 Милости', morale: -4, favor: -4 }
      ]
    },
    {
      id: 'sc_act3_skeletons',
      priority: 92,
      category: 'chronicle',
      title: '📜 Скрижаль: Две воли Астлана',
      condition: (s, S) => s.day >= 5 || S.hasTech(s, 'tech_shields_1'),
      dialogue: [
        { speaker: 'ixchel', text: 'Под подошвой Пирамиды мы нашли двух окаменевших жрецов Первого Солнца. Их пальцы до сих пор сжимают один рычаг — но тянули они его в разные стороны.' },
        { speaker: 'ahkin',  text: '«Гора не выдержала двух воль»... Значит, не было судей в тучах. Только древняя машина, которую наши предки кормили, как умели.' }
      ],
      choices: [
        {
          label: 'Опора на Купол и Машину',
          desc: 'Закон Скрижали: расход Щита −20% · −10 Милости · Открывает тайну Врат',
          chronicleId: 'chr_two_wills', effect: 'machinePath', morale: 5, favor: -10,
          followUp: { id: 'sc_act4_gates', delayHours: 14 }
        },
        {
          label: 'Союз с Небом и лучом вершины',
          desc: 'Закон Скрижали: распад Милости −25% · +10 Милости · Открывает тайну Врат',
          chronicleId: 'chr_two_wills', effect: 'godsPath', morale: -4, favor: 10,
          followUp: { id: 'sc_act4_gates', delayHours: 14 }
        }
      ]
    },
    {
      id: 'sc_act4_gates',
      priority: 96,
      category: 'story',
      condition: (s, S) => S.hasTech(s, 'tech_gate_riddle'),
      title: 'Стук на дне лавового озера',
      dialogue: [
        { speaker: 'ixchel', text: 'Я расчистила Северные Врата на пятом кольце. Каменная дорога там вытерта тысячами ног и обрывается в пустоту — а в притолоку вбито бронзовое причальное кольцо.' },
        { speaker: 'ahkin',  text: 'Что может причалить к скале посреди кипящей лавы?!' },
        { speaker: 'ixchel', text: 'Приложи ухо к камню. Там, на дне, под коркой магмы, что-то стучит раз в минуту — как сердце во сне. Нужно 140 единиц энергии для пускового залпа.' }
      ],
      choices: [
        { label: 'Готовить пусковой залп (140⚡)', desc: 'Сюжетная цель: накопить 140⚡ и активировать «???»', questId: 'q_charge_gates', morale: 8 }
      ]
    },
    {
      id: 'sc_crisis_acid_rain',
      priority: 94,
      category: 'crisis',
      title: 'Отравленный дождь над плато',
      condition: (s, S) => S.getCurrentEra(s).cataclysm === 'acid_rain',
      dialogue: [
        { speaker: 'kana',   text: 'С неба пошла ядовитая морось! Мешки на открытом складе уже чернеют, а посевы замерли!' },
        { speaker: 'ixchel', text: 'Но посмотри на дальние кольца — дождь остудил весь базальт до самой лавы! Подними Купол над складом, а пока камень холодный — мы можем прорваться к краю плато!' }
      ],
      choices: [
        { label: 'Пообещать поднять Купол Щита (18 ч)', desc: 'Квест: включить Щит · Успех: +12 Довольства и +12 пайков', questId: 'q_shield_rain' },
        { label: '«Используем холод — рвёмся на дальние кольца!»', desc: '+12🪵 · Без штрафа за купол', resDelta: { wood: 12 } }
      ]
    },
    {
      id: 'sc_crisis_first_death',
      priority: 86,
      category: 'crisis',
      title: 'Первая могила в базальте',
      condition: (s) => {
        const st = s.stats || {};
        return ((st.deathsHunger || 0) + (st.deathsRock || 0) + (st.deathsSnake || 0) + (st.deathsSacrifice || 0)) >= 1;
      },
      dialogue: [
        { speaker: 'tlaloc', text: 'Мы потеряли первого из тридцати. Люди стоят у Главного склада молча и смотрят в землю.' },
        { speaker: 'kana',   text: 'Сложим погребальный костёр из брёвен, как положено — или сэкономим дерево и вернём всех к работе?' }
      ],
      choices: [
        { label: 'Сложить погребальный костёр (−6 🪵)', desc: '+10 Довольства', morale: 10, resDelta: { wood: -6 } },
        { label: '«Каждое бревно нужно живым»', desc: '−5 Довольства · +4 Милости', morale: -5, favor: 4 }
      ]
    }
  ];

  function startQuest(state, questId, S) {
    const def = QUEST_DEFS[questId];
    if (!def) return;
    if (!state.activeQuests) state.activeQuests = [];
    if (state.activeQuests.some(q => q.id === questId)) return;
    if (state.activeQuests.length >= 2 && def.durationHours > 0) return;
    state.activeQuests.push({
      id: def.id,
      title: def.title,
      speaker: def.speaker,
      goalText: def.goalText,
      remainingHours: def.durationHours,
      totalHours: def.durationHours
    });
    S.addLog(state, `📌 Новое задание: «${def.title}» (${def.goalText}).`, 'info');
  }

  function applySceneChoice(state, scene, choice, S) {
    if (!state.chronicleFlags) state.chronicleFlags = {};
    if (!state.chronicleLaws) state.chronicleLaws = [];
    if (choice.effect) state.chronicleFlags[choice.effect] = true;
    if (choice.clearEffect) delete state.chronicleFlags[choice.clearEffect];
    if (choice.morale) state.morale = Math.max(0, Math.min(100, state.morale + choice.morale));
    if (choice.favor) state.favor = Math.max(0, Math.min(100, state.favor + choice.favor));
    if (choice.resDelta) {
      for (const [k, v] of Object.entries(choice.resDelta)) {
        if (state.res[k] != null) state.res[k] = Math.max(0, state.res[k] + v);
      }
    }
    if (choice.chronicleId) {
      state.chronicleLaws.push({ id: choice.chronicleId, title: scene.title, label: choice.label, desc: choice.desc });
      S.addLog(state, `📜 Скрижаль: принято «${choice.label}».`, 'info');
    } else {
      S.addLog(state, `💬 Решение: «${choice.label}».`, 'info');
    }
    if (choice.questId) startQuest(state, choice.questId, S);
    if (choice.questIfNoHealer && !state.buildings.some(b => b.typeId === 'healer_hut')) {
      startQuest(state, choice.questIfNoHealer, S);
    }
    if (choice.followUp) {
      if (!state.scheduledEvents) state.scheduledEvents = [];
      state.scheduledEvents.push({
        sceneId: choice.followUp.id,
        triggerTotalHours: (state.totalHours || 0) + choice.followUp.delayHours
      });
    }
    const haz = getHazardsCfg();
    state.narrativeCooldownHours = (state.day <= 1) ? (haz.cooldownDay1 || 2.0) : (haz.cooldownDay2 || 4.5);
  }

  function getSavedEventsCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem('twd_events_cfg') || 'null');
      return (raw && typeof raw === 'object') ? raw : null;
    } catch (_) { return null; }
  }

  function getHazardsCfg() {
    const saved = getSavedEventsCfg();
    return {
      snakeFirstNight: true,
      snakeFirstNightMax: 1,
      snakeSickHours: 5,
      cooldownDay1: 2.0,
      cooldownDay2: 4.5,
      ...((saved && saved.hazards) || {})
    };
  }

  function applySavedEventOverrides() {
    const saved = getSavedEventsCfg();
    if (!saved) return;
    if (saved.questOverrides) {
      for (const [qid, ov] of Object.entries(saved.questOverrides)) {
        if (!QUEST_DEFS[qid]) continue;
        if (ov.title != null) QUEST_DEFS[qid].title = ov.title;
        if (ov.durationHours != null) QUEST_DEFS[qid].durationHours = Number(ov.durationHours);
        if (ov.goalText != null) QUEST_DEFS[qid].goalText = ov.goalText;
      }
    }
    if (saved.sceneOverrides) {
      for (const sc of SCENES) {
        const ov = saved.sceneOverrides[sc.id];
        if (!ov) continue;
        if (ov.title != null) sc.title = ov.title;
        if (ov.category != null) sc.category = ov.category;
        if (ov.priority != null) sc.priority = Number(ov.priority);
        if (ov.anchor != null) sc.anchor = ov.anchor;
        if (ov.responseHours != null) sc.responseHours = Number(ov.responseHours);
        if (ov.forceOpenOnExpire != null) sc.forceOpenOnExpire = Boolean(ov.forceOpenOnExpire);
        if (Array.isArray(ov.dialogue)) sc.dialogue = ov.dialogue;
        if (Array.isArray(ov.choices)) sc.choices = ov.choices;
        if (ov.triggerDay != null) {
          const td = Number(ov.triggerDay), th = Number(ov.triggerHour || 8);
          sc.condition = (s) => (s.day > td) || (s.day === td && s.hour >= th);
        }
      }
    }
    if (Array.isArray(saved.customScenes)) {
      for (const cs of saved.customScenes) {
        if (SCENES.some(x => x.id === cs.id)) continue;
        const td = Number(cs.triggerDay || 2), th = Number(cs.triggerHour || 10);
        SCENES.push({
          ...cs,
          condition: (s) => (s.day > td) || (s.day === td && s.hour >= th)
        });
      }
    }
  }
  applySavedEventOverrides();

  function makeDialogueEvent(sc) {
    // Важные сюжетные и Законы Скрижали — по истечении таймера открывают диалог ФОРСОМ; кризисы/последствия — автоматом выбирают негативный исход!
    const isImportant = sc.forceOpenOnExpire != null
      ? Boolean(sc.forceOpenOnExpire)
      : (sc.category === 'story' || sc.category === 'chronicle');
    const hrs = sc.responseHours || (isImportant ? 10 : 7);
    return {
      kind: 'dialogue',
      autoOpen: false,
      scene: sc,
      title: sc.title,
      responseRemainingHours: hrs,
      responseTotalHours: hrs,
      forceOpenOnExpire: isImportant
    };
  }

  function stepNarrative(state, dtHours, S) {
    state.totalHours = (state.totalHours || 0) + dtHours;
    if (state.narrativeCooldownHours > 0) {
      state.narrativeCooldownHours = Math.max(0, state.narrativeCooldownHours - dtHours);
    }

    // 0. Таймер ожидания решения по текущему входящему событию (! / ✦ на карте)
    if (state.activeEvent && state.activeEvent.kind !== 'intro' && state.activeEvent.responseRemainingHours != null && !state.activeEvent.forcedExpired) {
      const ev = state.activeEvent;
      ev.responseRemainingHours -= dtHours;
      if (ev.responseRemainingHours <= 0) {
        ev.responseRemainingHours = 0;
        if (ev.forceOpenOnExpire) {
          // Важный квест/Закон Скрижали — принудительно открываем диалог!
          ev.forcedExpired = true;
          ev.autoOpen = true;
          S.addLog(state, `⏰ Время на раздумье вышло — «${ev.title}» требует немедленного решения!`, 'warn');
        } else if (ev.scene && Array.isArray(ev.scene.choices) && ev.scene.choices.length > 0) {
          // Обычный кризис/событие — автоматически выбирается худший (негативный) исход!
          const negChoice = ev.scene.choices[ev.scene.choices.length - 1];
          S.addLog(state, `⏰ Вы не успели ответить на «${ev.title}» — принят негативный исход: «${negChoice.label}».`, 'danger');
          applySceneChoice(state, ev.scene, negChoice, S);
          state.activeEvent = null;
          if (S.promotePendingStory) S.promotePendingStory(state);
        } else {
          // Прочие уведомления (например, укус змеи без ответа) — лёгкий штраф за игнор и закрытие
          state.morale = Math.max(0, state.morale - 4);
          S.addLog(state, `⏰ Событие «${ev.title}» осталось без внимания (−4 Довольства).`, 'warn');
          state.activeEvent = null;
          if (S.promotePendingStory) S.promotePendingStory(state);
        }
      }
    }

    // 1. Проверяем прогресс и таймеры активных квестов
    if (state.activeQuests && state.activeQuests.length > 0) {
      for (let i = state.activeQuests.length - 1; i >= 0; i--) {
        const q = state.activeQuests[i];
        const def = QUEST_DEFS[q.id];
        if (!def) { state.activeQuests.splice(i, 1); continue; }
        const prog = def.progress(state);
        if (prog.done) {
          def.onSuccess(state, S);
          state.activeQuests.splice(i, 1);
          continue;
        }
        if (q.totalHours > 0) {
          q.remainingHours -= dtHours;
          if (q.remainingHours <= 0) {
            def.onFail(state, S);
            state.activeQuests.splice(i, 1);
          }
        }
      }
    }

    if (state.activeEvent || state.gameOver || state.victory || state.atlasCutscene.active) return;

    const seen = state.triggeredScenes || (state.triggeredScenes = new Set());

    // 2. Сначала проверяем созревшие отложенные последствия (followUps)
    if (state.scheduledEvents && state.scheduledEvents.length > 0) {
      const idx = state.scheduledEvents.findIndex(se => state.totalHours >= se.triggerTotalHours);
      if (idx >= 0) {
        const se = state.scheduledEvents.splice(idx, 1)[0];
        const sc = SCENES.find(x => x.id === se.sceneId);
        if (sc && !seen.has(sc.id)) {
          seen.add(sc.id);
          const ev = makeDialogueEvent(sc);
          state.activeEvent = ev;
          S.addLog(state, `❗ Новое событие: «${sc.title}» (⏳ ${ev.responseTotalHours} ч) — кликни по знаку ! на карте.`, 'warn');
          return;
        }
      }
    }

    // 3. Проверяем обычные триггеры с учётом кулдауна темпа
    if (state.narrativeCooldownHours > 0) return;

    const candidates = SCENES.filter(sc => !sc.manualOnly && !seen.has(sc.id) && sc.condition && sc.condition(state, S));
    if (candidates.length > 0) {
      candidates.sort((a, b) => (b.priority || 0) - (a.priority || 0));
      const pick = candidates[0];
      seen.add(pick.id);
      const ev = makeDialogueEvent(pick);
      state.activeEvent = ev;
      S.addLog(state, `❗ Новое событие: «${pick.title}» (⏳ ${ev.responseTotalHours} ч) — кликни по знаку ! на карте.`, 'warn');
    }
  }

  function triggerSceneById(state, sceneId, extraFields, S) {
    const seen = state.triggeredScenes || (state.triggeredScenes = new Set());
    if (seen.has(sceneId)) return false;
    const sc = SCENES.find(x => x.id === sceneId);
    if (!sc) return false;
    seen.add(sc.id);
    const ev = makeDialogueEvent(sc);
    if (extraFields && typeof extraFields === 'object') Object.assign(ev, extraFields);
    state.activeEvent = ev;
    if (S && S.addLog) S.addLog(state, `❗ Новое событие: «${sc.title}» — кликни по знаку ! на карте.`, 'warn');
    return true;
  }

  function triggerNextSceneDebug(state, S) {
    const seen = state.triggeredScenes || (state.triggeredScenes = new Set());
    const next = SCENES.find(sc => !seen.has(sc.id));
    if (!next) return false;
    seen.add(next.id);
    state.activeEvent = { kind: 'dialogue', autoOpen: true, scene: next, title: next.title };
    return true;
  }

  function getActiveQuestsView(state) {
    return (state.activeQuests || []).map(q => {
      const def = QUEST_DEFS[q.id];
      const sp = SPEAKERS[q.speaker] || SPEAKERS.kana;
      const prog = def ? def.progress(state) : { cur: 0, target: 1, label: '' };
      return {
        ...q,
        speakerName: sp.name,
        speakerIcon: sp.icon,
        speakerColor: sp.color,
        progressLabel: prog.label,
        pct: Math.min(100, Math.round((prog.cur / Math.max(1, prog.target)) * 100))
      };
    });
  }

  return { SPEAKERS, QUEST_DEFS, SCENES, getHazardsCfg, startQuest, applySceneChoice, stepNarrative, triggerSceneById, triggerNextSceneDebug, getActiveQuestsView };
})();
