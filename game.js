(() => {
  'use strict';

  /* =====================================================
   * 調整用の定数（ここを変えるとバランスが変わります）
   * ===================================================== */
  const KEY = 'yatai-tycoon-v3';
  const MAX_STAFF = 20;        // 1店あたりの従業員上限
  const HIRE_LV = 3;           // 従業員を雇える最低レベル
  const AWAY_MAX = 4 * 3600;   // 離れていた時間の上限（秒）
  const AWAY_RATE = 0.5;       // 離れている間の効率
  const TAP_MULT = 2;          // 作業1回の基本倍率
  const STAFF_RATE = 0.6;      // 従業員1人の毎秒倍率
  const LV_GROWTH = 1.55;      // 拡張コストの伸び率
  const HIRE_GROWTH = 1.5;     // 雇用コストの伸び率
  const PRESTIGE_AT = 1e8;     // 事業再編に必要な今期の稼ぎ（1億円）
  const FAME_BONUS = 0.25;     // 名声1につく収入ボーナス

  /* =====================================================
   * データ
   * ===================================================== */
  const SHOPS = [
    { n: '屋台コーヒー',       s: 'コーヒー',   i: '☕', c: '#f2b77c', cost: 0,    b: 1 },
    { n: 'パン屋さん',         s: 'パン屋',     i: '🥐', c: '#f6cf78', cost: 300,  b: 3 },
    { n: 'ケーキ屋さん',       s: 'ケーキ',     i: '🍰', c: '#f7a9c6', cost: 2500, b: 10 },
    { n: 'ハンバーガー屋さん', s: 'バーガー',   i: '🍔', c: '#eaa56e', cost: 2e4,  b: 30 },
    { n: '本屋さん',           s: '本屋',       i: '📚', c: '#9fc6ea', cost: 2e5,  b: 90 },
    { n: '楽器屋さん',         s: '楽器',       i: '🎸', c: '#b9a7ea', cost: 2e6,  b: 300 },
    { n: '花屋さん',           s: '花屋',       i: '💐', c: '#f5a6a6', cost: 2e7,  b: 1000 },
    { n: '私立幼稚園',         s: '幼稚園',     i: '🧸', c: '#ffd47e', cost: 2e8,  b: 4000 },
    { n: '病院',               s: '病院',       i: '🏥', c: '#9fe3d2', cost: 2e9,  b: 2e4 },
    { n: '老人ホーム',         s: '老人ホーム', i: '🏡', c: '#bfe6a0', cost: 2e10, b: 1e5 },
    { n: 'ホテル',             s: 'ホテル',     i: '🏨', c: '#93c9f2', cost: 2e11, b: 6e5 },
  ];
  SHOPS.forEach((d) => {
    d.d1 = shade(d.c, 0.82);
    d.d2 = shade(d.c, 0.66);
    d.d3 = shade(d.c, 0.5);
  });
  const CELLS = 12; // 11店 + 公園1マス

  const RANKS = [
    [0,    '🏪', '屋台主'],
    [1e5,  '🏬', '店長'],
    [1e9,  '🏢', '社長'],
    [1e12, '🏰', '財閥候補'],
    [1e15, '👑', '大富豪'],
  ];

  const STORY = [
    [0,    '祖父の屋台を継いだ。所持金はわずか。まずは店に立って、お客さんを呼ぼう。'],
    [1e3,  '屋台に行列ができはじめた。商店街の人が「パンも焼いてよ」と声をかけてくれた。'],
    [1e5,  'ライバルの黒川グループが街に進出した。「屋台なんて三日で潰れる」と笑っている。'],
    [1e7,  '従業員が店を回してくれるようになった。仲間と一緒に、店をもっと大きくしよう。'],
    [1e9,  '街一番の店に成長。黒川会長が「君には負けたよ」と認めてくれた。'],
    [1e11, '病院や幼稚園が街の誇りになった。ニュースで「屋台から立ち上がった経営者」と紹介された。'],
    [1e13, '海外からも投資の話が届きはじめた。大富豪への道が見えてきた。'],
    [1e15, 'ついに大富豪！ 祖父の屋台は今も本店として残っている。ありがとう、そして次の夢へ。'],
  ];

  const TUT = [
    ['店をタップしよう', '開店している店の建物をタップすると、作業をしてお金が手に入ります。まずは何度もタップして資金を貯めましょう。'],
    ['店を育てよう', '店の左上の⚙を押すと管理画面が開きます。「拡張」でレベルが上がり、作業で入るお金と毎秒の収入が増えます。'],
    ['従業員を雇おう', `店のレベルが${HIRE_LV}以上になると「雇う」ができます。従業員は、あなたが何もしなくても毎秒お金を稼いでくれます。`],
    ['店を増やそう', '🔒のマスをタップすると、お店を開けます。貯まったお金で、好きな店から順に開店しましょう。'],
    ['大富豪を目指そう', '画面下の「事業再編」で名声を得ると、全収入が上がります。ストーリーが進むと、最後は大富豪です！'],
  ];

  /* =====================================================
   * ユーティリティ
   * ===================================================== */
  const $ = (s) => document.querySelector(s);

  // 日本の単位で表示：1万未満はそのまま、以上は「1億2345万」のように上の2単位まで
  const UNITS = [[1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
  function fmt(n) {
    n = Math.floor(n);
    if (!isFinite(n)) return '∞';
    if (n < 1e4) return n.toLocaleString('ja-JP');
    for (let k = 0; k < UNITS.length; k++) {
      const u = UNITS[k][0];
      if (n >= u) {
        const next = UNITS[k + 1];
        let s = Math.floor(n / u) + UNITS[k][1];
        const rest = n % u;
        if (next) {
          const lo = Math.floor(rest / next[0]);
          if (lo > 0) s += lo + next[1];
        } else if (rest > 0) {
          s += String(rest);
        }
        return s;
      }
    }
    return String(n);
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f);
    const g = Math.round(((n >> 8) & 255) * f);
    const b = Math.round((n & 255) * f);
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  /* =====================================================
   * セーブデータ
   * ===================================================== */
  function freshState(keep) {
    keep = keep || {};
    return {
      money: 0,
      run: 0,                       // 今期（事業再編以降）の稼ぎ
      total: keep.total || 0,       // 通算（ストーリー・ランク判定用）
      fame: keep.fame || 0,
      chapter: keep.chapter || 0,
      tut: !!keep.tut,
      snd: keep.snd !== false,
      last: Date.now(),
      shops: SHOPS.map((_, i) => ({ open: i === 0, lv: 1, staff: 0 })),
    };
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (v && Array.isArray(v.shops) && v.shops.length === SHOPS.length) return v;
    } catch (e) { /* 壊れたデータは無視して新規開始 */ }
    return null;
  }
  function save() {
    S.last = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 保存できない環境では無視 */ }
  }

  let S = load() || freshState();
  S.shops = S.shops.map((s) => ({ open: !!s.open, lv: s.lv || 1, staff: s.staff || 0 }));
  if (typeof S.snd !== 'boolean') S.snd = true;

  /* =====================================================
   * 経済
   * ===================================================== */
  const mult = () => 1 + FAME_BONUS * S.fame;
  const perTap = (i) => SHOPS[i].b * S.shops[i].lv * TAP_MULT * mult();
  const perStaff = (i) => SHOPS[i].b * STAFF_RATE * S.shops[i].lv * mult();
  const perSec = () => SHOPS.reduce((a, _, i) => a + (S.shops[i].open ? S.shops[i].staff * perStaff(i) : 0), 0);
  const lvCost = (i) => Math.ceil(SHOPS[i].b * 15 * Math.pow(LV_GROWTH, S.shops[i].lv - 1));
  const hireCost = (i) => Math.ceil(SHOPS[i].b * 40 * Math.pow(HIRE_GROWTH, S.shops[i].staff));
  const prestigeGain = () => Math.floor(Math.sqrt(S.run / PRESTIGE_AT));

  function gain(x) {
    if (!(x > 0)) return;
    S.money += x;
    S.run += x;
    S.total += x;
  }

  /* =====================================================
   * 効果音（Web Audio・ユーザー操作後のみ鳴る）
   * ===================================================== */
  let audio = null;
  function beep(freq, dur, type, vol) {
    if (!S.snd) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.value = vol || 0.05;
      o.connect(g);
      g.connect(audio.destination);
      const t = audio.currentTime;
      o.start(t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.stop(t + dur);
    } catch (e) { /* 音が使えない環境では無視 */ }
  }
  function coinSound() { beep(1320, 0.07, 'triangle', 0.06); setTimeout(() => beep(1760, 0.09, 'triangle', 0.05), 50); }

  /* =====================================================
   * モーダル（キュー式）
   * ===================================================== */
  const modalQ = [];
  let modalOpen = false;
  let modalCb = null;

  function modal(title, body, opt) {
    opt = opt || {};
    modalQ.push({ title, body, ok: opt.ok || 'OK', cancel: opt.cancel || null, cb: opt.cb || null });
    flushModal();
  }
  function flushModal() {
    if (modalOpen || modalQ.length === 0) return;
    const m = modalQ.shift();
    modalOpen = true;
    modalCb = m.cb;
    $('#mTitle').textContent = m.title;
    $('#mBody').innerHTML = m.body;
    $('#mOk').textContent = m.ok;
    const c = $('#mCancel');
    c.hidden = !m.cancel;
    if (m.cancel) c.textContent = m.cancel;
    $('#modal').classList.add('show');
  }
  function closeModal(ok) {
    $('#modal').classList.remove('show');
    modalOpen = false;
    const cb = modalCb;
    modalCb = null;
    if (cb) cb(ok);
    flushModal();
  }
  $('#mOk').addEventListener('click', () => closeModal(true));
  $('#mCancel').addEventListener('click', () => closeModal(false));

  /* =====================================================
   * ストーリー・ランク
   * ===================================================== */
  function chapterCheck() {
    while (S.chapter < STORY.length - 1 && S.total >= STORY[S.chapter + 1][0]) {
      S.chapter++;
      const isEnd = S.chapter === STORY.length - 1;
      modal(isEnd ? '大団円' : `第${S.chapter}章`, STORY[S.chapter][1]);
      beep(880, 0.2, 'triangle', 0.06);
    }
  }
  function rankOf() {
    let r = RANKS[0];
    for (const x of RANKS) if (S.total >= x[0]) r = x;
    return r;
  }

  /* =====================================================
   * 目標（次にやることを1つだけ出す）
   * ===================================================== */
  function goal() {
    const sh = S.shops;
    const low = sh.findIndex((s) => s.open && s.lv < HIRE_LV);
    if (low >= 0) {
      const c = lvCost(low);
      return { t: `目標：「${SHOPS[low].s}」をレベル${HIRE_LV}に`, s: `⚙→「拡張」${fmt(c)}円`, r: S.money / c };
    }
    const hireI = sh.findIndex((s) => s.open && s.lv >= HIRE_LV);
    if (sh.every((s) => s.staff === 0) && hireI >= 0) {
      const c = hireCost(hireI);
      return { t: '目標：従業員を1人雇おう', s: `「${SHOPS[hireI].s}」の⚙→「雇う」${fmt(c)}円`, r: S.money / c };
    }
    const nx = sh.findIndex((s) => !s.open);
    if (nx >= 0) {
      const c = SHOPS[nx].cost;
      return { t: `目標：「${SHOPS[nx].s}」を開店しよう`, s: `開店費用 ${fmt(c)}円`, r: S.money / c };
    }
    return { t: '全店開店！ おめでとうございます', s: '事業再編で名声を得て、さらに稼ごう', r: 1 };
  }

  /* =====================================================
   * 盤面の組み立て
   * ===================================================== */
  const board = $('#board');
  const labels = $('#labels');
  const cells = [];

  // 文字や⚙は、傾いた盤面の外（平面の層）に置く。傾きの影響を受けず読みやすい。
  function layout() {
    const base = labels.getBoundingClientRect();
    cells.forEach((r) => {
      const b = r.b.getBoundingClientRect();
      r.lbl.style.left = (b.left + b.width / 2 - base.left) + 'px';
      r.lbl.style.top = (b.bottom - base.top + 6) + 'px';
      r.gear.style.left = (b.left - base.left - 10) + 'px';
      r.gear.style.top = (b.top - base.top - 10) + 'px';
    });
  }
  window.addEventListener('resize', layout);

  SHOPS.forEach((d, i) => {
    const el = document.createElement('div');
    el.className = 'cell';
    const b = document.createElement('div');
    b.className = 'bld closed';
    b.innerHTML = '<span class="ic"></span>';
    el.appendChild(b);
    board.appendChild(el);

    const lbl = document.createElement('div');
    lbl.className = 'lbl';
    lbl.innerHTML = '<span class="nm"></span><span class="st"></span>';
    labels.appendChild(lbl);

    const gear = document.createElement('button');
    gear.className = 'gear-btn';
    gear.textContent = '⚙';
    gear.setAttribute('aria-label', '管理');
    labels.appendChild(gear);

    const r = {
      el, b, lbl, gear,
      ic: b.querySelector('.ic'),
      nm: lbl.querySelector('.nm'),
      st: lbl.querySelector('.st'),
    };
    cells.push(r);
    b.addEventListener('click', (e) => onBuild(i, e));
    gear.addEventListener('click', (e) => { e.stopPropagation(); openSheet(i); });
  });

  const park = document.createElement('div');
  park.className = 'cell park';
  park.innerHTML = '<div class="bld park"><span class="ic">🌳</span></div>';
  board.appendChild(park);

  /* =====================================================
   * 演出
   * ===================================================== */
  function pt(e) {
    return {
      x: (e && e.clientX) || innerWidth / 2,
      y: (e && e.clientY) || innerHeight / 2,
    };
  }
  function floatAt(x, y, txt, cls) {
    const layer = $('#fx');
    if (layer.childElementCount > 60) return;
    const d = document.createElement('div');
    d.className = 'fl ' + (cls || '');
    d.textContent = txt;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
  function cellCenter(i) {
    const r = cells[i].b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function flash(i, cls) {
    const b = cells[i].b;
    b.classList.remove('pop', 'lvup');
    void b.offsetWidth;
    b.classList.add(cls || 'pop');
  }
  function bumpMoney() {
    const m = $('#moneyBox');
    m.classList.remove('bump');
    void m.offsetWidth;
    m.classList.add('bump');
  }
  function coinFly(e) {
    const layer = $('#fx');
    if (layer.childElementCount > 60) return;
    const from = pt(e);
    const to = $('#moneyBox').getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'coin-fly';
    el.textContent = '🪙';
    el.style.left = from.x + 'px';
    el.style.top = from.y + 'px';
    layer.appendChild(el);
    const dx = to.left + to.width / 2 - from.x;
    const dy = to.top + to.height / 2 - from.y;
    const anim = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
      ],
      { duration: 550, easing: 'cubic-bezier(.5,0,.8,.4)' }
    );
    anim.onfinish = () => el.remove();
  }

  /* =====================================================
   * 操作
   * ===================================================== */
  function onBuild(i, e) {
    const s = S.shops[i];
    if (!s.open) { openSheet(i); return; }
    const amt = perTap(i);
    gain(amt);
    flash(i, 'pop');
    coinSound();
    coinFly(e);
    const p = pt(e);
    floatAt(p.x, p.y - 20, '+' + fmt(amt));
    bumpMoney();
    chapterCheck();
    render();
  }

  /* =====================================================
   * 管理シート
   * ===================================================== */
  let sheetI = -1;
  function openSheet(i) {
    sheetI = i;
    $('#sheet').classList.add('show');
    $('#scrim').classList.add('show');
    renderSheet();
  }
  function closeSheet() {
    sheetI = -1;
    $('#sheet').classList.remove('show');
    $('#scrim').classList.remove('show');
  }
  $('#shClose').addEventListener('click', closeSheet);
  $('#scrim').addEventListener('click', closeSheet);

  $('#shOpen').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0) return;
    const d = SHOPS[i];
    if (!S.shops[i].open && S.money >= d.cost) {
      S.money -= d.cost;
      S.shops[i].open = true;
      flash(i, 'lvup');
      beep(660, 0.15, 'triangle', 0.06);
      const c = cellCenter(i);
      floatAt(c.x, c.y, '✨ 開店！', 'gold');
      render();
    }
  });
  $('#shUp').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0 || !S.shops[i].open) return;
    const c = lvCost(i);
    if (S.money >= c) {
      S.money -= c;
      S.shops[i].lv++;
      flash(i, 'lvup');
      beep(990, 0.12, 'triangle', 0.05);
      const p = cellCenter(i);
      floatAt(p.x, p.y, `Lv${S.shops[i].lv}`, 'gold');
      render();
    }
  });
  $('#shHire').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0 || !S.shops[i].open) return;
    const c = hireCost(i);
    if (S.shops[i].lv >= HIRE_LV && S.shops[i].staff < MAX_STAFF && S.money >= c) {
      S.money -= c;
      S.shops[i].staff++;
      flash(i, 'pop');
      beep(1100, 0.12, 'triangle', 0.05);
      const p = cellCenter(i);
      floatAt(p.x, p.y, '👤 +1', 'gold');
      render();
    }
  });

  function renderSheet() {
    if (sheetI < 0) return;
    const i = sheetI, s = S.shops[i], d = SHOPS[i];
    $('#shTitle').textContent = d.i + ' ' + d.n;
    const op = $('#shOpen'), up = $('#shUp'), hire = $('#shHire');
    const info = $('#shInfo'), note = $('#shNote');

    if (!s.open) {
      info.textContent = 'この店はまだ開店していません。';
      op.hidden = false;
      op.textContent = `開店する（${fmt(d.cost)}円）`;
      op.disabled = S.money < d.cost;
      up.hidden = true;
      hire.hidden = true;
      note.textContent = '貯まったお金で、好きな順番に開店できます。';
      return;
    }

    op.hidden = true;
    up.hidden = false;
    hire.hidden = false;
    info.innerHTML =
      `レベル <b>${s.lv}</b>　従業員 <b>${s.staff}</b>/${MAX_STAFF}人<br>` +
      `作業1回 <b>+${fmt(perTap(i))}円</b>　毎秒 <b>+${fmt(s.staff * perStaff(i))}円</b>`;

    up.textContent = `拡張 レベル${s.lv}→${s.lv + 1}（${fmt(lvCost(i))}円）`;
    up.disabled = S.money < lvCost(i);

    if (s.lv < HIRE_LV) {
      hire.disabled = true;
      hire.textContent = `雇う（レベル${HIRE_LV}から）`;
      note.textContent = `あと${HIRE_LV - s.lv}回拡張すると、従業員を雇えます。`;
    } else if (s.staff >= MAX_STAFF) {
      hire.disabled = true;
      hire.textContent = '従業員は満員です';
      note.textContent = '';
    } else {
      hire.disabled = S.money < hireCost(i);
      hire.textContent = `従業員を雇う（${fmt(hireCost(i))}円）`;
      note.textContent = '従業員は、あなたが何もしなくても毎秒お金を稼ぎます。';
    }
  }

  /* =====================================================
   * 事業再編（やり込み）
   * ===================================================== */
  function doPrestige() {
    const g = prestigeGain();
    if (g < 1) return;
    S = freshState({ total: S.total, fame: S.fame + g, chapter: S.chapter, tut: true, snd: S.snd });
    closeSheet();
    save();
    render();
  }
  $('#btnPre').addEventListener('click', () => {
    const g = prestigeGain();
    if (g < 1) {
      modal('事業再編', `今期の稼ぎが${fmt(PRESTIGE_AT)}円に届くと使えます。店を育てて、大きく稼いでみましょう。`);
      return;
    }
    modal('事業再編',
      `今の店をすべてリセットして、名声 <b>+${g}</b> を得ます。<br>` +
      `名声1につき、全収入が+${Math.round(FAME_BONUS * 100)}%になります。よろしいですか？`,
      { ok: '再編する', cancel: 'やめる', cb: (ok) => { if (ok) doPrestige(); } });
  });

  $('#btnHelp').addEventListener('click', showTutorial);
  function showTutorial() {
    TUT.forEach((t, k) => modal(`遊び方 ${k + 1}/${TUT.length}：${t[0]}`, t[1],
      { ok: k < TUT.length - 1 ? '次へ' : 'はじめる' }));
  }

  $('#btnSound').addEventListener('click', () => {
    S.snd = !S.snd;
    save();
    render();
  });

  /* =====================================================
   * 描画
   * ===================================================== */
  function render() {
    $('#money').textContent = fmt(S.money);
    $('#rate').textContent = `毎秒 +${fmt(perSec())}円`;
    $('#btnSound').textContent = S.snd ? '🔊' : '🔇';

    const rk = rankOf();
    $('#rankIcon').textContent = rk[1];
    $('#rankName').textContent = rk[2] + (S.fame ? `  ★${S.fame}` : '');

    const g = goal();
    $('#gT').textContent = g.t;
    $('#gS').textContent = g.s;
    const ratio = Math.max(0, Math.min(1, g.r));
    $('#gP').textContent = Math.floor(ratio * 100) + '%';
    $('#gBar').style.width = (ratio * 100).toFixed(1) + '%';

    $('#story').textContent = '📖 ' + STORY[S.chapter][1];

    const pg = prestigeGain();
    const pre = $('#btnPre');
    pre.disabled = pg < 1;
    pre.textContent = pg < 1 ? `事業再編（今期${fmt(PRESTIGE_AT)}円で解放）` : `事業再編（名声+${pg}）`;

    cells.forEach((r, i) => {
      const s = S.shops[i], d = SHOPS[i];
      r.el.classList.toggle('lock', !s.open);
      r.b.classList.toggle('closed', !s.open);
      r.b.classList.toggle('work', s.open && s.staff > 0);
      if (s.open) {
        r.b.style.setProperty('--c', d.c);
        r.b.style.setProperty('--d1', d.d1);
        r.b.style.setProperty('--d2', d.d2);
        r.b.style.setProperty('--d3', d.d3);
      } else {
        r.b.style.removeProperty('--c');
        r.b.style.removeProperty('--d1');
        r.b.style.removeProperty('--d2');
        r.b.style.removeProperty('--d3');
      }
      r.ic.textContent = s.open ? d.i : '🔒';
      r.lbl.classList.toggle('closed', !s.open);
      r.nm.textContent = s.open ? `${d.s} ・ Lv${s.lv}` : `${fmt(d.cost)}円`;
      r.st.textContent = s.open ? `👤 ${s.staff}` : '';
      r.gear.hidden = !s.open;
    });

    layout();
    renderSheet();
  }

  /* =====================================================
   * ゲームループ
   * ===================================================== */
  let last = performance.now();
  let uiAcc = 0, saveAcc = 0, idleAcc = 0;

  function idleCoin() {
    const ids = [];
    S.shops.forEach((s, i) => { if (s.open && s.staff > 0) ids.push(i); });
    if (!ids.length) return;
    const i = ids[Math.floor(Math.random() * ids.length)];
    const c = cellCenter(i);
    floatAt(c.x, c.y - 10, '🪙', 'small');
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1);
    last = now;
    const r = perSec();
    if (r > 0) gain(r * dt);
    uiAcc += dt;
    saveAcc += dt;
    idleAcc += dt;
    if (uiAcc > 0.1) { uiAcc = 0; chapterCheck(); render(); }
    if (saveAcc > 3) { saveAcc = 0; save(); }
    if (idleAcc > 0.9) { idleAcc = 0; if (r > 0) idleCoin(); }
    requestAnimationFrame(frame);
  }

  /* =====================================================
   * 起動
   * ===================================================== */
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const away = Math.min((Date.now() - (S.last || Date.now())) / 1000, AWAY_MAX);
  if (S.tut && away > 60 && perSec() > 0) {
    const x = perSec() * away * AWAY_RATE;
    gain(x);
    modal('おかえりなさい',
      `留守の間に <b>${fmt(x)}円</b> 稼ぎました。<br><small>離れている間は半分の効率で、最大4時間まで。</small>`);
  }
  if (!S.tut) {
    showTutorial();
    S.tut = true;
  }

  chapterCheck();
  render();
  save();
  requestAnimationFrame(frame);
})();
