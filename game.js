(() => {
  'use strict';

  /* =====================================================
   * 調整用の定数（ここを変えるとバランスが変わります）
   * ===================================================== */
  const KEY = 'yatai-tycoon-v3';   // 前の版の進行を引き継ぐためキーは据え置き
  const MAX_STAFF = 20;
  const HIRE_LV = 3;
  const AWAY_MAX = 4 * 3600;
  const AWAY_RATE = 0.5;
  const TAP_MULT = 2;
  const STAFF_RATE = 0.6;
  const LV_GROWTH = 1.55;
  const HIRE_GROWTH = 1.5;
  const PRESTIGE_AT = 1e8;
  const FAME_BONUS = 0.25;

  const COLS = 4, ROWS = 3, LABEL_PAD = 56;
  const ISL = { c0: -0.8, c1: COLS - 0.2, r0: -0.8, r1: ROWS - 0.2 };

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
    { n: '老人ホーム',         s: 'ホーム',     i: '🏡', c: '#bfe6a0', cost: 2e10, b: 1e5 },
    { n: 'ホテル',             s: 'ホテル',     i: '🏨', c: '#93c9f2', cost: 2e11, b: 6e5 },
  ];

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
    ['店をタップしよう', '開店している店をタップすると、作業をしてお金が手に入ります。まずは何度もタップして資金を貯めましょう。'],
    ['店を育てよう', '店の上の⚙を押すと管理画面が開きます。「拡張」でレベルが上がり、作業と毎秒の収入が増えます。'],
    ['従業員を雇おう', `店のレベルが${HIRE_LV}以上になると「雇う」ができます。従業員は、あなたが何もしなくても毎秒お金を稼いでくれます。`],
    ['店を増やそう', '🔒の区画をタップすると、お店を開けます。貯まったお金で、好きな店から順に開店しましょう。'],
    ['大富豪を目指そう', '下の「事業再編」で名声を得ると、全収入が上がります。ストーリーが進むと、最後は大富豪です！'],
  ];

  /* =====================================================
   * ユーティリティ
   * ===================================================== */
  const $ = (s) => document.querySelector(s);

  // 日本の単位表記：1万未満はそのまま、以上は「1億2,345万」のように上の2単位まで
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

  // f<1 で暗く、f>1 で白に寄せて明るくする
  function mix(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
      f <= 1 ? Math.round(v * f) : Math.round(v + (255 - v) * (f - 1)));
    return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  /* =====================================================
   * セーブデータ
   * ===================================================== */
  function freshState(keep) {
    keep = keep || {};
    return {
      money: 0,
      run: 0,
      total: keep.total || 0,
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
    } catch (e) { /* 壊れたデータは新規扱い */ }
    return null;
  }
  function save() {
    S.last = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 保存不可の環境では無視 */ }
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
   * 効果音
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
  function coinSound() {
    beep(1320, 0.07, 'triangle', 0.06);
    setTimeout(() => beep(1760, 0.09, 'triangle', 0.05), 50);
  }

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
      return { t: `「${SHOPS[low].s}」をレベル${HIRE_LV}に`, s: `⚙ →「拡張」${fmt(c)}円`, r: S.money / c };
    }
    const hireI = sh.findIndex((s) => s.open && s.lv >= HIRE_LV);
    if (sh.every((s) => s.staff === 0) && hireI >= 0) {
      const c = hireCost(hireI);
      return { t: '従業員を1人雇おう', s: `「${SHOPS[hireI].s}」の⚙ →「雇う」${fmt(c)}円`, r: S.money / c };
    }
    const nx = sh.findIndex((s) => !s.open);
    if (nx >= 0) {
      const c = SHOPS[nx].cost;
      return { t: `「${SHOPS[nx].s}」を開店しよう`, s: `開店費用 ${fmt(c)}円`, r: S.money / c };
    }
    return { t: '全店開店！ おめでとう', s: '事業再編で名声を得て、さらに稼ごう', r: 1 };
  }

  /* =====================================================
   * 島（アイソメトリック）の組み立て
   * 盤面は傾けず、座標計算で菱形に並べる。建物は立ったまま表示される。
   * ===================================================== */
  const stage = $('#stage');
  const board = $('#board');
  const isle = $('#isle');
  const isleSide = $('#isleSide');
  const cells = [];

  const SP = 1.2; // 区画どうしの間隔（大きいほど建物が重ならず見やすい）
  function isoPt(TW, c, r) {
    return { x: (c - r) * TW / 2 * SP, y: (c + r) * TW / 4 * SP };
  }
  function geom(TW) {
    const pts = [
      isoPt(TW, ISL.c0, ISL.r0), isoPt(TW, ISL.c1, ISL.r0),
      isoPt(TW, ISL.c1, ISL.r1), isoPt(TW, ISL.c0, ISL.r1),
    ];
    const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
    const top = TW * 0.85;
    return {
      W: maxX - minX,
      H: maxY - minY + top,
      ox: -minX,
      oy: -minY + top,
      corners: pts.map((p) => ({ x: p.x - minX, y: p.y - minY + top })),
    };
  }

  function fitBoard() {
    const g1 = geom(1);
    const sw = stage.clientWidth - 16;
    const sh = stage.clientHeight - LABEL_PAD;
    const TW = Math.max(44, Math.min(124, sw / g1.W, sh / g1.H));
    const g = geom(TW);
    const TH = TW / 2;

    board.style.width = g.W + 'px';
    board.style.height = (g.H + LABEL_PAD) + 'px';
    board.style.setProperty('--tw', TW + 'px');

    isle.style.clipPath = 'polygon(' + g.corners.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(',') + ')';
    isleSide.style.clipPath = 'polygon(' + g.corners.map((p) => `${p.x.toFixed(1)}px ${(p.y + TW * 0.16).toFixed(1)}px`).join(',') + ')';

    cells.forEach((r) => {
      const p = isoPt(TW, r.col, r.row);
      const cx = g.ox + p.x;
      const cy = g.oy + p.y;
      r.tile.style.left = (cx - TW / 2) + 'px';
      r.tile.style.top = (cy - TH / 2) + 'px';
      r.tile.style.width = TW + 'px';
      r.tile.style.height = TH + 'px';
      if (r.site) {
        const top = cy + TW * 0.06 - TW * 0.7;
        r.site.style.left = (cx - TW * 0.3) + 'px';
        r.site.style.top = top + 'px';
        r.site.style.zIndex = 10 + r.col + r.row;
        r.lbl.style.left = cx + 'px';
        r.lbl.style.top = (cy + TH / 2 + 8) + 'px';
        r.gear.style.left = (cx + TW * 0.3 - 16) + 'px';
        r.gear.style.top = (top - 10) + 'px';
      }
    });
  }

  function buildBoard() {
    for (let i = 0; i < COLS * ROWS; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const isPark = i === SHOPS.length;

      const tile = document.createElement('div');
      tile.className = 'tile' + (isPark ? ' park' : ((col + row) % 2 ? ' alt' : ''));
      board.appendChild(tile);

      const r = { i, col, row, tile, site: null, lbl: null, gear: null, nm: null, st: null, ic: null, painted: false };

      if (!isPark) {
        const site = document.createElement('div');
        site.className = 'site closed';
        site.innerHTML = '<div class="body"></div><span class="ic"></span><span class="price"></span><div class="shadow"></div>';
        board.appendChild(site);

        const lbl = document.createElement('div');
        lbl.className = 'lbl';
        lbl.innerHTML = '<span class="nm"></span><span class="st"></span>';
        board.appendChild(lbl);

        const gear = document.createElement('button');
        gear.className = 'gear';
        gear.textContent = '⚙';
        gear.setAttribute('aria-label', '管理');
        board.appendChild(gear);

        r.site = site;
        r.lbl = lbl;
        r.gear = gear;
        r.ic = site.querySelector('.ic');
        r.price = site.querySelector('.price');
        r.nm = lbl.querySelector('.nm');
        r.st = lbl.querySelector('.st');

        site.addEventListener('click', (e) => onBuild(i, e));
        gear.addEventListener('click', (e) => { e.stopPropagation(); openSheet(i); });
      } else {
        const park = document.createElement('div');
        park.className = 'site park';
        park.innerHTML = '<span class="ic">🌳</span>';
        board.appendChild(park);
        r.site = park;
        park.style.pointerEvents = 'none';
        r.lbl = { style: {}, classList: { toggle() {} } };
        r.gear = { style: {} };
      }
      cells.push(r);
    }
  }
  buildBoard();

  /* =====================================================
   * 演出
   * ===================================================== */
  function pt(e) {
    return { x: (e && e.clientX) || innerWidth / 2, y: (e && e.clientY) || innerHeight / 2 };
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
  function centerOf(i) {
    const r = cells[i].site.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
  }
  function flash(i, cls) {
    const el = cells[i].site;
    el.classList.remove('pop', 'lvup');
    void el.offsetWidth;
    el.classList.add(cls || 'pop');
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
    el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
      ],
      { duration: 550, easing: 'cubic-bezier(.5,0,.8,.4)' }
    ).onfinish = () => el.remove();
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
    floatAt(p.x, p.y - 24, '+' + fmt(amt));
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
      const c = centerOf(i);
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
      const p = centerOf(i);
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
      const p = centerOf(i);
      floatAt(p.x, p.y, '👤 +1', 'gold');
      render();
    }
  });

  function renderSheet() {
    if (sheetI < 0) return;
    const i = sheetI, s = S.shops[i], d = SHOPS[i];
    $('#shIco').textContent = d.i;
    $('#shTitle').textContent = d.n;
    const op = $('#shOpen'), up = $('#shUp'), hire = $('#shHire');
    const info = $('#shInfo'), note = $('#shNote'), sub = $('#shSub');

    if (!s.open) {
      op.classList.remove('done');
      sub.textContent = '未開店';
      info.innerHTML = '<p class="sub-info">この区画はまだ開店していません。</p>';
      op.hidden = false;
      op.textContent = `開店する（${fmt(d.cost)}円）`;
      op.disabled = S.money < d.cost;
      up.hidden = true;
      hire.hidden = true;
      note.textContent = '貯まったお金で、好きな順番に開店できます。';
      return;
    }

    sub.textContent = `Lv${s.lv} ・ 営業中`;
    op.hidden = false;
    op.textContent = '✓ 開店済み';
    op.disabled = true;
    op.classList.add('done');
    up.hidden = false;
    hire.hidden = false;
    info.innerHTML =
      `<div class="stats">` +
      `<div class="stat"><small>レベル</small><b>${s.lv}</b></div>` +
      `<div class="stat"><small>従業員</small><b>${s.staff}/${MAX_STAFF}</b></div>` +
      `<div class="stat"><small>毎秒</small><b>+${fmt(s.staff * perStaff(i))}</b></div>` +
      `</div>` +
      `<p class="sub-info">作業1回 <b>+${fmt(perTap(i))}円</b></p>`;

    up.textContent = `拡張 Lv${s.lv} → ${s.lv + 1}（${fmt(lvCost(i))}円）`;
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
    const ratio = Math.max(0, Math.min(1, g.r));
    $('#gT').textContent = g.t;
    $('#gP').textContent = Math.floor(ratio * 100) + '%';
    $('#gBar').style.width = (ratio * 100).toFixed(1) + '%';
    $('#gS').textContent = ratio >= 1 && g.r < 1e9 && g.t.indexOf('おめでとう') < 0
      ? g.s + '　▶ 今すぐ達成できます！'
      : g.s;

    const last = STORY.length - 1;
    $('#chap').textContent = S.chapter === last ? '大団円' : (S.chapter === 0 ? '序章' : `第${S.chapter}章`);
    $('#story').textContent = STORY[S.chapter][1];

    const pg = prestigeGain();
    $('#btnPre').disabled = pg < 1;
    $('#preSub').textContent = pg < 1 ? `今期${fmt(PRESTIGE_AT)}円で解放` : `名声 +${pg} を獲得`;

    cells.forEach((r, i) => {
      if (i === SHOPS.length) return; // 公園
      const s = S.shops[i], d = SHOPS[i];
      r.tile.classList.toggle('lock', !s.open);
      r.site.classList.toggle('closed', !s.open);
      r.site.classList.toggle('work', s.open && s.staff > 0);
      if (s.open && !r.painted) {
        r.site.style.setProperty('--c1', mix(d.c, 1.22));
        r.site.style.setProperty('--c2', d.c);
        r.site.style.setProperty('--d', mix(d.c, 0.7));
        r.painted = true;
      }
      r.ic.textContent = s.open ? d.i : '🔒';
      r.lbl.hidden = !s.open;
      r.price.textContent = s.open ? '' : `${fmt(d.cost)}円`;
      r.nm.textContent = s.open ? `${d.s} ・ Lv${s.lv}` : '';
      r.st.textContent = s.open ? `👤 ${s.staff}` : '';
      r.gear.hidden = !s.open;
    });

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
    const c = centerOf(i);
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
  window.addEventListener('resize', fitBoard);
  if (window.ResizeObserver) new ResizeObserver(fitBoard).observe(stage);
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

  fitBoard();
  chapterCheck();
  render();
  save();
  requestAnimationFrame(frame);
})();
