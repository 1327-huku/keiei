(() => {
  'use strict';

  /* =====================================================
   * 調整用の定数（ここを変えるとバランスが変わります）
   * ===================================================== */
  const KEY = 'yatai-tycoon-v3';   // 以前の進行を引き継ぐためキーは据え置き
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
  const INVEST_MIN = 100;        // 投資の最低額
  const OFFER_MIN_MONEY = 300;   // この所持金から怪しい男が来る
  const OFFER_GAP = [180, 360];  // 次の持ち込みまでの秒数（範囲）
  const MAX_DEALS = 2;           // 同時に運用できる件数
  const HIST_LEN = 60;           // 株価の履歴（グラフの点の数）

  // 株の銘柄。vol は1秒ごとの値動きの大きさ（大きいほど激しく動く）
  const STOCK_DEFS = [
    { name: '安定商事',       sector: '商社', base: 2000, vol: 0.007 },
    { name: '屋台フーズ',     sector: '食品', base: 1200, vol: 0.012 },
    { name: '黒川グループ',   sector: '大手', base: 3000, vol: 0.02 },
    { name: 'ゆめ鉱業',       sector: '鉱山', base: 800,  vol: 0.035 },
    { name: '月面ツーリズム', sector: '宇宙', base: 500,  vol: 0.05 },
  ];

  // 運用の結果パターン：[確率, 倍率, 表示名]。倍率0は全額損失
  const DEAL_TIERS = {
    low:  { risk: 1, dur: 60,  odds: [[0.1, 0.8, '少し損をした'], [0.6, 1.1, 'まずまずの利益'], [0.3, 1.3, '堅実に増えた']] },
    mid:  { risk: 2, dur: 120, odds: [[0.2, 0.4, '大きく減った'], [0.3, 0.9, 'ほぼ変わらず'], [0.3, 1.5, '利益が出た'], [0.15, 2.4, '大当たり'], [0.05, 0, '全額を失った']] },
    high: { risk: 3, dur: 180, odds: [[0.3, 0, '紙くずになった'], [0.25, 0.5, '半分になった'], [0.2, 1.2, '少し利益'], [0.15, 3, '大儲け'], [0.1, 5, '億万長者の夢']] },
  };
  const DEAL_PITCH = [
    { name: '幻の金鉱株',         tier: 'mid',  talk: 'この鉱山、まだ誰も掘っていないんです。今だけ権利が買えましてね…' },
    { name: '宇宙旅行ツアー券',   tier: 'high', talk: '来年、月に店を出す計画があるんです。先行出資は今しかありません。' },
    { name: '街角の安定ファンド', tier: 'low',  talk: '派手な話はしません。毎月コツコツ増える、地味で確かな運用ですよ。' },
    { name: '古美術の隠しルート', tier: 'high', talk: 'とある蔵から、本物の名画が出てきました。…詳しくは言えません。' },
    { name: '商店街の新事業',     tier: 'mid',  talk: '商店街の皆さんも出資してくれています。君も一口どうだい？' },
  ];

  /* =====================================================
   * データ（並び順＝地図上の配置。食→趣味→癒し→公共の順）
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
  const PARK = SHOPS.length; // 11番目の区画は公園（3列×4行に並ぶ）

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
    ['店を育てよう', '店の角の⚙を押すと管理画面が開きます。「拡張」でレベルが上がり、作業と毎秒の収入が増えます。'],
    ['従業員を雇おう', `店のレベルが${HIRE_LV}以上になると「雇う」ができます。従業員は、あなたが何もしなくても毎秒お金を稼いでくれます。`],
    ['店を増やそう', '価格の書いてある区画をタップすると、お店を開けます。貯まったお金で、好きな店から順に開店しましょう。'],
    ['決算書で確認', '下の「決算書」では、店ごとの売上・投資・差引が見られます。どの店が稼いでいるか確認して、次の投資を決めましょう。'],
    ['大富豪を目指そう', '「事業再編」で名声を得ると、全収入が上がります。ストーリーが進むと、最後は大富豪です！'],
  ];

  /* =====================================================
   * 金額の表示：万・億・兆と、下の桁まで全部見せる
   * 例：1059177 → 105万9,177 ／ 2000000000 → 20億
   * ===================================================== */
  const $ = (s) => document.querySelector(s);
  const nf = (v) => v.toLocaleString('ja-JP');
  function fmt(n) {
    n = Math.floor(n);
    if (!isFinite(n)) return '∞';
    if (n < 1e4) return nf(n);
    let r = n;
    const kei = Math.floor(r / 1e16); r -= kei * 1e16;
    const cho = Math.floor(r / 1e12); r -= cho * 1e12;
    const oku = Math.floor(r / 1e8);  r -= oku * 1e8;
    const man = Math.floor(r / 1e4);  r -= man * 1e4;
    const seg = (v, u) => (v > 0 ? nf(v) + u : '');
    let out = seg(kei, '京') + seg(cho, '兆') + seg(oku, '億') + seg(man, '万');
    if (r > 0 || out === '') out += nf(r);
    return out;
  }

  // f<1 で暗く、f>1 で白に寄せて明るくする
  function mix(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
      f <= 1 ? Math.round(v * f) : Math.round(v + (255 - v) * (f - 1)));
    return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  /* =====================================================
   * セーブデータ（各店の売上・投資を期ごとに記録）
   * ===================================================== */
  const newShop = (open) => ({ open: !!open, lv: 1, staff: 0, tap: 0, auto: 0, spend: 0 });

  function freshState(keep) {
    keep = keep || {};
    return {
      money: 0,
      run: 0,                        // 今期の売上（事業再編ごとにリセット）
      total: keep.total || 0,        // 通算（ストーリー・ランク用）
      fame: keep.fame || 0,
      chapter: keep.chapter || 0,
      tut: !!keep.tut,
      snd: keep.snd !== false,
      hist: keep.hist || [],         // 過去の期の記録
      inv: keep.inv || [],           // 運用中の投資
      invPL: 0,                      // 今期の投資損益
      stocks: keep.stocks || makeStocks(), // 株（事業再編後も保有を引き継ぐ）
      stockPL: 0,                    // 今期の株の実現損益
      miniPL: 0,                     // 今期のミニゲーム収支
      miniBest: keep.miniBest || 0,  // ミニゲームの最高配当
      offerAt: keep.offerAt || 0,    // 次に怪しい男が来る時刻
      dealsSeen: keep.dealsSeen || 0,
      last: Date.now(),
      shops: SHOPS.map((_, i) => newShop(i === 0)),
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
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 保存不可なら無視 */ }
  }

  let S = load() || freshState();
  S.shops = S.shops.map((s) => ({
    open: !!s.open,
    lv: s.lv || 1,
    staff: s.staff || 0,
    tap: +s.tap || 0,
    auto: +s.auto || 0,
    spend: +s.spend || 0,
  }));
  S.hist = Array.isArray(S.hist) ? S.hist : [];
  S.inv = Array.isArray(S.inv) ? S.inv : [];
  S.invPL = +S.invPL || 0;
  S.offerAt = +S.offerAt || 0;
  S.dealsSeen = +S.dealsSeen || 0;
  S.stockPL = +S.stockPL || 0;
  S.miniPL = +S.miniPL || 0;
  S.miniBest = +S.miniBest || 0;
  S.stocks = Array.isArray(S.stocks) && S.stocks.length === STOCK_DEFS.length
    ? S.stocks.map((st, k) => ({
        id: k,
        price: +st.price || STOCK_DEFS[k].base,
        hist: Array.isArray(st.hist) && st.hist.length ? st.hist.slice(-HIST_LEN) : [STOCK_DEFS[k].base],
        n: +st.n || 0,
        avg: +st.avg || 0,
      }))
    : makeStocks();
  if (typeof S.snd !== 'boolean') S.snd = true;

  /* =====================================================
   * 経済
   * ===================================================== */
  const mult = () => 1 + FAME_BONUS * S.fame;
  const perTap = (i) => SHOPS[i].b * S.shops[i].lv * TAP_MULT * mult();
  const perStaff = (i) => SHOPS[i].b * STAFF_RATE * S.shops[i].lv * mult();
  const shopPerSec = (i) => (S.shops[i].open ? S.shops[i].staff * perStaff(i) : 0);
  const perSec = () => SHOPS.reduce((a, _, i) => a + shopPerSec(i), 0);
  const lvCost = (i) => Math.ceil(SHOPS[i].b * 15 * Math.pow(LV_GROWTH, S.shops[i].lv - 1));
  const hireCost = (i) => Math.ceil(SHOPS[i].b * 40 * Math.pow(HIRE_GROWTH, S.shops[i].staff));
  const prestigeGain = () => Math.floor(Math.sqrt(S.run / PRESTIGE_AT));
  const shopSales = (s) => (s.tap || 0) + (s.auto || 0);

  // 売上を店ごとに記録する（kind は 'tap' か 'auto'）
  function gainShop(i, x, kind) {
    if (!(x > 0)) return;
    S.money += x;
    S.run += x;
    S.total += x;
    S.shops[i][kind] += x;
  }
  // 投資（開店・拡張・雇用）を店ごとに記録する
  function spend(i, x) {
    S.money -= x;
    S.shops[i].spend += x;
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
      return { t: `「${SHOPS[low].s}」をレベル${HIRE_LV}に`, s: `⚙ →「拡張」${fmt(c)}円`, r: S.money / c, done: false };
    }
    const hireI = sh.findIndex((s) => s.open && s.lv >= HIRE_LV);
    if (sh.every((s) => s.staff === 0) && hireI >= 0) {
      const c = hireCost(hireI);
      return { t: '従業員を1人雇おう', s: `「${SHOPS[hireI].s}」の⚙ →「雇う」${fmt(c)}円`, r: S.money / c, done: false };
    }
    const nx = sh.findIndex((s) => !s.open);
    if (nx >= 0) {
      const c = SHOPS[nx].cost;
      return { t: `「${SHOPS[nx].s}」を開店しよう`, s: `開店費用 ${fmt(c)}円`, r: S.money / c, done: false };
    }
    return { t: '全店開店！ おめでとう', s: '事業再編で名声を得て、さらに稼ごう', r: 1, done: true };
  }
  function nextPlotIndex() {
    return S.shops.findIndex((s) => !s.open);
  }

  /* =====================================================
   * 地図（3列×4行の区画）
   * ===================================================== */
  const map = $('#map');
  const plots = [];

  SHOPS.forEach((d, i) => {
    const p = document.createElement('div');
    p.className = 'plot closed';
    p.style.setProperty('--c', d.c);
    p.innerHTML =
      '<div class="roof"></div>' +
      '<div class="ic"></div>' +
      '<div class="info"><span class="nm"></span><span class="sub"></span><span class="crew"></span><span class="price"></span></div>' +
      '<button class="gear" aria-label="管理">⚙</button>' +
      '<span class="crown">👑</span>' +
      '<div class="earn"><i></i></div>';
    map.appendChild(p);

    const r = {
      i,
      el: p,
      ic: p.querySelector('.ic'),
      nm: p.querySelector('.nm'),
      sub: p.querySelector('.sub'),
      crew: p.querySelector('.crew'),
      earn: p.querySelector('.earn i'),
      crown: p.querySelector('.crown'),
      price: p.querySelector('.price'),
      gear: p.querySelector('.gear'),
    };
    plots.push(r);

    p.addEventListener('click', (e) => {
      if (e.target.closest('.gear')) return;
      onBuild(i, e);
    });
    r.gear.addEventListener('click', (e) => { e.stopPropagation(); openSheet(i); });
  });

  const park = document.createElement('div');
  park.className = 'plot park';
  park.innerHTML = '<div class="ic">🌳</div><div class="info"><span class="nm">公園</span></div>';
  map.appendChild(park);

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
    const r = plots[i].el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
  }
  function flash(i, cls) {
    const el = plots[i].el;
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
    gainShop(i, amt, 'tap');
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
   * 管理シート・決算書
   * ===================================================== */
  let sheetI = -1;
  let ledgerOpen = false;
  let ivOpen = false;
  let gmOpen = false;

  function openSheet(i) {
    closeLedger(false);
    closeInvest();
    sheetI = i;
    $('#sheet').classList.add('show');
    $('#scrim').classList.add('show');
    renderSheet();
  }
  function closeSheet() {
    sheetI = -1;
    $('#sheet').classList.remove('show');
    syncScrim();
  }
  function openLedger() {
    closeSheet();
    closeInvest();
    ledgerOpen = true;
    $('#ledger').classList.add('show');
    $('#scrim').classList.add('show');
    renderLedger();
  }
  function closeLedger(sync) {
    ledgerOpen = false;
    $('#ledger').classList.remove('show');
    if (sync !== false) syncScrim();
  }
  function syncScrim() {
    $('#scrim').classList.toggle('show', ledgerOpen || sheetI >= 0 || ivOpen || gmOpen);
  }
  $('#shClose').addEventListener('click', closeSheet);
  $('#lgClose').addEventListener('click', () => closeLedger());
  $('#scrim').addEventListener('click', () => { closeSheet(); closeLedger(); closeInvest(); closeGames(); });
  $('#btnLedger').addEventListener('click', openLedger);

  $('#shOpen').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0) return;
    const d = SHOPS[i];
    if (!S.shops[i].open && S.money >= d.cost) {
      spend(i, d.cost);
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
      spend(i, c);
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
      spend(i, c);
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
      `<div class="stat"><small>毎秒</small><b>+${fmt(shopPerSec(i))}</b></div>` +
      `</div>` +
      `<p class="sub-info">作業1回 <b>+${fmt(perTap(i))}円</b>　｜　今期の売上 <b>${fmt(shopSales(s))}円</b></p>` +
      `<div class="share"><i style="width:${(shopSales(s) / Math.max(1, ...S.shops.map(shopSales)) * 100).toFixed(1)}%"></i></div>` +
      `<p class="share-note">店の中で一番の売上を100%としたときの割合</p>`;

    up.textContent = `拡張 Lv${s.lv} → ${s.lv + 1}（${fmt(lvCost(i))}円）`;
    up.classList.add('up');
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
      note.textContent = `1人雇うと毎秒 +${fmt(perStaff(i))}円 増えます（作業の収入は変わりません）。`;
    }
  }

  /* 決算書 */
  function renderLedger() {
    let sales = 0, spent = 0, best = -1, bestV = -1;
    const maxS = Math.max(1, ...S.shops.map(shopSales));
    const rows = SHOPS.map((d, i) => {
      const s = S.shops[i];
      if (!s.open) {
        return `<tr><td class="name mute">${d.i} ${d.s}</td><td colspan="3" class="mute">未開店</td></tr>`;
      }
      const sl = shopSales(s);
      sales += sl;
      spent += s.spend;
      if (sl > bestV) { bestV = sl; best = i; }
      const diff = sl - s.spend;
      const cls = diff >= 0 ? 'pos' : 'neg';
      const sign = diff >= 0 ? '+' : '−';
      return `<tr>` +
        `<td class="name">${d.i} ${d.s}<span class="sub2">Lv${s.lv} ・ 👤${s.staff}</span></td>` +
        `<td>${fmt(sl)}円<span class="bar"><i style="width:${(sl / maxS * 100).toFixed(1)}%"></i></span><span class="sub2">作業 ${fmt(s.tap)} ／ 自動 ${fmt(s.auto)}</span></td>` +
        `<td>${fmt(s.spend)}円</td>` +
        `<td class="${cls}">${sign}${fmt(Math.abs(diff))}円</td>` +
        `</tr>`;
    }).join('');

    const total = sales - spent;
    const hist = S.hist.length
      ? '<ul class="hist">' + S.hist.map((h, k) =>
          `<li><h4>第${k + 1}期</h4>売上 ${fmt(h.sales)}円 ／ 投資 ${fmt(h.spend)}円 ／ 名声 +${h.fame}</li>`
        ).reverse().join('') + '</ul>'
      : '';

    $('#lgSub').textContent = `第${S.hist.length + 1}期 ・ 名声 ★${S.fame}`;
    $('#lgBody').innerHTML =
      `<div class="sumgrid">` +
      `<div class="sumcard"><small>今期の売上</small><b>${fmt(sales)}円</b></div>` +
      `<div class="sumcard"><small>今期の投資</small><b>${fmt(spent)}円</b></div>` +
      `<div class="sumcard"><small>現在の残高</small><b>${fmt(S.money)}円</b></div>` +
      `<div class="sumcard"><small>毎秒の収入</small><b>+${fmt(perSec())}円</b></div>` +
      `</div>` +
      `<p class="lg-note">${best >= 0 ? `一番稼いでいる店：<b>${SHOPS[best].n}</b>（${fmt(bestV)}円）` : '店を開店すると、ここに売上が表示されます。'}</p>` +
      `<div class="lg-wrap"><table class="lg">` +
      `<thead><tr><th>店</th><th>売上</th><th>投資</th><th>差引</th></tr></thead>` +
      `<tbody>${rows}</tbody>` +
      `<tfoot><tr><td>合計</td><td>${fmt(sales)}円</td><td>${fmt(spent)}円</td>` +
      `<td class="${total >= 0 ? 'pos' : 'neg'}">${total >= 0 ? '+' : '−'}${fmt(Math.abs(total))}円</td></tr></tfoot>` +
      `</table></div>` +
      `<p class="lg-note">売上は作業と従業員の収入の合計、投資は開店・拡張・雇用の費用です。</p>` +
      `<p class="lg-note">怪しい男の投資損益（今期）：<b class="${S.invPL >= 0 ? 'pos' : 'neg'}">${S.invPL >= 0 ? '+' : '−'}${fmt(Math.abs(S.invPL))}円</b>　運用中 ${S.inv.length}件</p>` +
      `<p class="lg-note">総資産（所持金＋株＋運用中の額）：<b>${fmt(Math.round(S.money + S.stocks.reduce((a, st) => a + st.n * st.price, 0) + S.inv.reduce((a, d) => a + d.amt, 0)))}円</b></p>` +
      `<p class="lg-note">ミニゲームの収支（今期）：<b class="${S.miniPL >= 0 ? 'pos' : 'neg'}">${S.miniPL >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(S.miniPL)))}円</b></p>` +
      `<p class="lg-note">株の実現損益（今期）：<b class="${S.stockPL >= 0 ? 'pos' : 'neg'}">${S.stockPL >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(S.stockPL)))}円</b></p>` +
      (hist ? `<h4 style="margin:14px 0 0;font-size:13px">過去の期</h4>${hist}` : '');
  }

  /* =====================================================
   * 事業再編（やり込み）
   * ===================================================== */
  function doPrestige() {
    const g = prestigeGain();
    if (g < 1) return;
    const sales = S.shops.reduce((a, s) => a + shopSales(s), 0);
    const spent = S.shops.reduce((a, s) => a + s.spend, 0);
    const hist = S.hist.concat([{ sales, spend: spent, fame: g, pl: S.invPL }]).slice(-20);
    S = freshState({
      total: S.total, fame: S.fame + g, chapter: S.chapter, tut: true, snd: S.snd, hist,
      inv: S.inv, offerAt: S.offerAt, dealsSeen: S.dealsSeen, stocks: S.stocks, miniBest: S.miniBest,
    });
    closeSheet();
    closeLedger();
    save();
    render();
  }
  $('#btnPre').addEventListener('click', () => {
    const g = prestigeGain();
    if (g < 1) {
      modal('事業再編', `今期の売上が${fmt(PRESTIGE_AT)}円に届くと使えます。店を育てて、大きく稼いでみましょう。`);
      return;
    }
    modal('事業再編',
      `今の店をすべてリセットして、名声 <b>+${g}</b> を得ます。<br>` +
      `名声1につき、全収入が+${Math.round(FAME_BONUS * 100)}%になります。<br>` +
      `今期の決算は「過去の期」として残ります。よろしいですか？`,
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
   * 怪しい男と資産運用（ハイリスク・ハイリターン）
   * 結果は運用の開始時に決まるが、終わるまで表示されない
   * ===================================================== */
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // 略表示：万までの概数（例 1億2345万）。詳細はタップで全桁表示
  function fmtShort(n) {
    n = Math.floor(n);
    if (n < 1e4) return nf(n);
    let r = n;
    const kei = Math.floor(r / 1e16); r -= kei * 1e16;
    const cho = Math.floor(r / 1e12); r -= cho * 1e12;
    const oku = Math.floor(r / 1e8);  r -= oku * 1e8;
    const man = Math.floor(r / 1e4);
    const seg = (v, u) => (v > 0 ? nf(v) + u : '');
    return seg(kei, '京') + seg(cho, '兆') + seg(oku, '億') + seg(man, '万');
  }
  function makeStocks() {
    return STOCK_DEFS.map((d, k) => ({ id: k, price: d.base, hist: [d.base], n: 0, avg: 0 }));
  }
  let pendingDeal = null;

  function scheduleOffer() {
    const sec = OFFER_GAP[0] + Math.random() * (OFFER_GAP[1] - OFFER_GAP[0]);
    S.offerAt = Date.now() + sec * 1000;
  }
  function drawOutcome(tier) {
    const r = Math.random();
    let acc = 0;
    const odds = DEAL_TIERS[tier].odds;
    for (const o of odds) {
      acc += o[0];
      if (r < acc) return o;
    }
    return odds[odds.length - 1];
  }
  function fmtTime(ms) {
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function showOffer() {
    const p = pick(DEAL_PITCH);
    const t = DEAL_TIERS[p.tier];
    pendingDeal = p;
    const first = S.dealsSeen === 0;
    $('#dName').textContent = p.name;
    $('#dTalk').textContent = (first ? 'はじめまして、怪しい者ではありません。' : '') + p.talk;
    $('#dRisk').textContent = `リスク ${'★'.repeat(t.risk)}${'☆'.repeat(3 - t.risk)}`;
    $('#dTime').textContent = `運用期間 ${t.dur}秒`;
    $('#dOdds').innerHTML = t.odds.map((o) =>
      `<div class="odd"><span>${o[2]}</span><b class="${o[1] >= 1 ? 'pos' : 'neg'}">${o[1] === 0 ? '全損' : '×' + o[1]}</b><em>${Math.round(o[0] * 100)}%</em></div>`
    ).join('');
    document.querySelectorAll('.amt').forEach((b) => {
      const amt = Math.floor(S.money * (+b.dataset.p));
      b.textContent = `${Math.round(b.dataset.p * 100)}%（${fmt(amt)}円）`;
      b.disabled = amt < INVEST_MIN || S.inv.length >= MAX_DEALS;
    });
    $('#dFull').hidden = S.inv.length < MAX_DEALS;
    $('#deal').classList.add('show');
  }
  function closeOffer() {
    $('#deal').classList.remove('show');
    pendingDeal = null;
  }
  $('#dNo').addEventListener('click', () => { closeOffer(); scheduleOffer(); });
  // 投資を実行する（怪しい男の話からでも、資産運用の一覧からでも同じ処理）
  function invest(p, pct) {
    const amt = Math.floor(S.money * pct);
    if (amt < INVEST_MIN || amt > S.money || S.inv.length >= MAX_DEALS) return false;
    const t = DEAL_TIERS[p.tier];
    const o = drawOutcome(p.tier);
    S.money -= amt;
    S.inv.push({ name: p.name, tier: p.tier, amt, mult: o[1], label: o[2], endAt: Date.now() + t.dur * 1000 });
    S.dealsSeen++;
    beep(520, 0.12, 'triangle', 0.05);
    floatAt(innerWidth / 2, innerHeight * 0.4, `💼 ${fmt(amt)}円を運用`, 'gold');
    save();
    render();
    return true;
  }
  document.querySelectorAll('.amt').forEach((b) => {
    b.addEventListener('click', () => {
      if (!pendingDeal) return;
      if (invest(pendingDeal, +b.dataset.p)) { closeOffer(); scheduleOffer(); }
    });
  });

  // 資産運用の一覧（いつでも開ける）
  let ivBuilt = false;
  /* ---------- 株式市場 ---------- */
  let newsLog = [];
  let stocksBuilt = false;
  let stockAcc = 0;

  function gauss() {
    const u = 1 - Math.random(), v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  // 1秒ぶんの値動き（ときどき大きなニュースで急騰・急落する）
  function tickStocks(withNews) {
    S.stocks.forEach((st, k) => {
      const d = STOCK_DEFS[k];
      const pull = -0.01 * Math.log(st.price / d.base);      // 基準価格へ少しずつ戻る
      let ret = d.vol * gauss() + pull;
      if (withNews !== false && Math.random() < 0.01) {
        const jump = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.2);
        ret += jump;
        newsLog.unshift(`📰 ${d.name}が${jump > 0 ? '急騰' : '急落'}（${jump > 0 ? '+' : ''}${Math.round(jump * 100)}%）`);
        newsLog = newsLog.slice(0, 5);
      }
      st.price = Math.max(10, st.price * Math.exp(ret));
      st.hist.push(st.price);
      if (st.hist.length > HIST_LEN) st.hist.shift();
    });
  }
  function buyStock(k, pct) {
    const st = S.stocks[k];
    const n = Math.floor(S.money * pct / st.price);
    if (n < 1) return;
    const cost = n * st.price;
    S.money -= cost;
    st.avg = (st.avg * st.n + cost) / (st.n + n);
    st.n += n;
    floatAt(innerWidth / 2, innerHeight * 0.35, `買 ${fmt(n)}株（−${fmt(cost)}円）`, 'small');
    beep(700, 0.08, 'triangle', 0.05);
    save();
    render();
  }
  function sellStock(k, pct) {
    const st = S.stocks[k];
    const n = pct >= 1 ? st.n : Math.floor(st.n * pct);
    if (n < 1) return;
    const got = n * st.price;
    S.money += got;
    S.stockPL += (st.price - st.avg) * n;
    st.n -= n;
    if (st.n === 0) st.avg = 0;
    floatAt(innerWidth / 2, innerHeight * 0.35, `売 ${fmt(n)}株（+${fmt(Math.round(got))}円）`, 'small');
    beep(880, 0.08, 'triangle', 0.05);
    save();
    render();
  }
  function buildStocks() {
    stocksBuilt = true;
    $('#ivStocks').innerHTML =
      '<h4 class="sec">株式市場 <small>値動きが大きい銘柄もあります</small></h4>' +
      '<div id="stSum"></div><div class="alloc" id="stAlloc"></div>' +
      '<div class="news" id="stNews"></div>' +
      STOCK_DEFS.map((d, k) =>
        `<div class="stk" data-k="${k}">` +
        `<div class="stk-h"><div><b>${d.name}</b><small>${d.sector}</small></div>` +
        `<div class="stk-px"><b class="px"></b><span class="chg"></span></div></div>` +
        `<svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none"><polyline points=""/></svg>` +
        `<div class="own"></div>` +
        `<div class="amt-row4">` +
        `<button class="btn ghost sb" data-a="buy" data-p="0.1"></button>` +
        `<button class="btn ghost sb" data-a="buy" data-p="0.5"></button>` +
        `<button class="btn ghost sb" data-a="sell" data-p="0.5"></button>` +
        `<button class="btn ghost sb" data-a="sell" data-p="1"></button>` +
        `</div></div>`
      ).join('');
    $('#ivStocks').querySelectorAll('.stk').forEach((card) => {
      const k = +card.dataset.k;
      card.querySelectorAll('.sb').forEach((b) => {
        b.addEventListener('click', () => {
          const p = +b.dataset.p;
          if (b.dataset.a === 'buy') buyStock(k, p); else sellStock(k, p);
        });
      });
    });
  }
  const STOCK_COLORS = ['#e8b25a', '#8fd08f', '#7fb6ec', '#e89ab8', '#b9a7ea'];
  function renderStocks() {
    if (!stocksBuilt) return;
    // ポートフォリオ全体
    let mv = 0, cost = 0;
    S.stocks.forEach((st) => { mv += st.n * st.price; cost += st.n * st.avg; });
    const upl = mv - cost;
    const sumHtml =
      `<div class="pf"><div><small>株の評価額</small><b>${fmt(Math.round(mv))}円</b></div>` +
      `<div><small>含み損益</small><b class="${upl >= 0 ? 'pos' : 'neg'}">${upl >= 0 ? '+' : '−'}${fmt(Math.round(Math.abs(upl)))}円</b></div>` +
      `<div><small>今期の実現損益</small><b class="${S.stockPL >= 0 ? 'pos' : 'neg'}">${S.stockPL >= 0 ? '+' : '−'}${fmt(Math.round(Math.abs(S.stockPL)))}円</b></div></div>`;
    const sumEl = $('#stSum');
    if (sumEl.dataset.h !== sumHtml) { sumEl.innerHTML = sumHtml; sumEl.dataset.h = sumHtml; }
    const allocHtml = mv > 0
      ? S.stocks.map((st, k) => st.n > 0
          ? `<i title="${STOCK_DEFS[k].name}" style="width:${(st.n * st.price / mv * 100).toFixed(1)}%;background:${STOCK_COLORS[k]}"></i>`
          : '').join('')
      : '';
    const allocEl = $('#stAlloc');
    const allocKey = allocHtml || 'empty';
    if (allocEl.dataset.h !== allocKey) {
      allocEl.innerHTML = allocHtml || '<span class="mute">まだ株を持っていません</span>';
      allocEl.dataset.h = allocKey;
    }

    S.stocks.forEach((st, k) => {
      const card = document.querySelector(`#ivStocks .stk[data-k="${k}"]`);
      if (!card) return;
      const first = st.hist[0] || st.price;
      const chg = (st.price - first) / first * 100;
      const up = chg >= 0;
      card.querySelector('.px').textContent = fmt(Math.round(st.price)) + '円';
      const c = card.querySelector('.chg');
      c.textContent = (up ? '+' : '') + chg.toFixed(1) + '%';
      c.className = 'chg ' + (up ? 'pos' : 'neg');
      const svg = card.querySelector('.spark');
      svg.classList.toggle('up', up);
      svg.classList.toggle('down', !up);
      const h = st.hist;
      const mn = Math.min(...h), mx = Math.max(...h), span = (mx - mn) || 1;
      const pts = h.map((v, j) => {
        const x = h.length > 1 ? (j / (h.length - 1)) * 100 : 50;
        const y = 33 - ((v - mn) / span) * 30;
        return x.toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
      card.querySelector('polyline').setAttribute('points', pts);

      const own = card.querySelector('.own');
      if (st.n > 0) {
        const val = st.n * st.price;
        const pl = (st.price - st.avg) * st.n;
        const pct = st.avg > 0 ? (st.price - st.avg) / st.avg * 100 : 0;
        const cls = pl >= 0 ? 'pos' : 'neg';
        const sign = pl >= 0 ? '+' : '−';
        const x = Math.min(50, Math.abs(pct) / 2);   // 損益バーは±50%で振り切れる
        const bar = pl >= 0
          ? `left:50%;width:${x.toFixed(1)}%`
          : `left:${(50 - x).toFixed(1)}%;width:${x.toFixed(1)}%`;
        own.innerHTML =
          `<div class="hold">` +
          `<div><small>保有</small><b>${fmt(st.n)}株</b></div>` +
          `<div><small>平均取得</small><b>${fmt(Math.round(st.avg))}円</b></div>` +
          `<div><small>評価額</small><b>${fmt(Math.round(val))}円</b></div>` +
          `</div>` +
          `<div class="plline"><span class="${cls}">含み損益 ${sign}${fmt(Math.round(Math.abs(pl)))}円（${sign}${Math.abs(pct).toFixed(1)}%）</span></div>` +
          `<div class="plbar"><i class="${cls === 'pos' ? 'gain' : 'loss'}" style="${bar}"></i></div>`;
      } else {
        own.innerHTML = '<span class="mute">保有なし。下のボタンで買えます</span>';
      }

      const bb = card.querySelectorAll('.sb');
      [0.1, 0.5].forEach((p, j) => {
        const n = Math.floor(S.money * p / st.price);
        bb[j].textContent = `買 ${p * 100}%（${n}株）`;
        bb[j].disabled = n < 1;
      });
      const sellHalf = Math.floor(st.n * 0.5);
      bb[2].textContent = `売 半分（${sellHalf}株）`;
      bb[2].disabled = sellHalf < 1;
      bb[3].textContent = `全売却（${st.n}株）`;
      bb[3].disabled = st.n < 1;
    });
    const nw = $('#stNews');
    const html = newsLog.length ? newsLog.map((t) => `<div>${t}</div>`).join('') : '<div class="mute">ニュースはまだありません</div>';
    if (nw && nw.dataset.h !== html) { nw.innerHTML = html; nw.dataset.h = html; }
  }

  function openInvest() {
    closeSheet();
    closeLedger(false);
    ivOpen = true;
    $('#invest').classList.add('show');
    $('#scrim').classList.add('show');
    if (!ivBuilt) buildInvest();
    if (!stocksBuilt) buildStocks();
    renderInvest();
  }
  function closeInvest() {
    ivOpen = false;
    $('#invest').classList.remove('show');
    syncScrim();
  }
  function buildInvest() {
    ivBuilt = true;
    $('#ivBody').innerHTML =
      '<p class="iv-note">いつでも運用できます。結果は運用が終わるまでわかりません。損をすることもあります。</p>' +
      DEAL_PITCH.map((p, k) => {
        const t = DEAL_TIERS[p.tier];
        const top = Math.max(...t.odds.map((o) => o[1]));
        const bust = t.odds.filter((o) => o[1] === 0).reduce((a, o) => a + o[0], 0);
        const avg = t.odds.reduce((a, o) => a + o[0] * o[1], 0);
        return `<div class="prod">` +
          `<div class="prod-h"><b>${p.name}</b><span class="risk">${'★'.repeat(t.risk)}${'☆'.repeat(3 - t.risk)}</span></div>` +
          `<p class="prod-t">${p.talk}</p>` +
          `<div class="prod-m"><span>運用 ${t.dur}秒</span><span>平均 ×${avg.toFixed(2)}</span><span>最大 ×${top}</span><span>全損 ${Math.round(bust * 100)}%</span></div>` +
          `<div class="amt-row">` +
          [0.1, 0.25, 0.5].map((pc) => `<button class="btn ghost iv-amt" data-k="${k}" data-p="${pc}"></button>`).join('') +
          `</div></div>`;
      }).join('');
    document.querySelectorAll('.iv-amt').forEach((b) => {
      b.addEventListener('click', () => {
        const pc = +b.dataset.p;
        invest(DEAL_PITCH[+b.dataset.k], pc);
      });
    });
  }
  function renderInvest() {
    if (!ivOpen) return;
    renderStocks();
    if (!ivBuilt) return;
    const full = S.inv.length >= MAX_DEALS;
    document.querySelectorAll('.iv-amt').forEach((b) => {
      const pc = +b.dataset.p;
      const amt = Math.floor(S.money * pc);
      b.textContent = `${Math.round(pc * 100)}%（${fmt(amt)}円）`;
      b.disabled = amt < INVEST_MIN || full;
    });
    const note = $('#ivBody .iv-note');
    if (note) note.textContent = full
      ? `運用は最大${MAX_DEALS}件までです。結果が出るまでお待ちください。`
      : `いつでも運用できます（いま${S.inv.length}件 / 最大${MAX_DEALS}件）。結果は運用が終わるまでわかりません。`;
  }
  $('#ivOpen').addEventListener('click', openInvest);
  $('#ivClose').addEventListener('click', closeInvest);

  function checkOffer() {
    if (pendingDeal || $('#deal').classList.contains('show')) return;
    if (!S.tut || modalOpen || modalQ.length) return;
    if (S.money < OFFER_MIN_MONEY || S.inv.length >= MAX_DEALS) return;
    if (Date.now() >= S.offerAt) showOffer();
  }

  // 運用が終わったものを精算する（オフライン中に終わっていた分も含む）
  function settleDeals() {
    if (!S.inv.length) return;
    const now = Date.now();
    const done = S.inv.filter((d) => now >= d.endAt);
    if (!done.length) return;
    S.inv = S.inv.filter((d) => now < d.endAt);
    done.forEach((d) => {
      const back = d.amt * d.mult;
      const diff = back - d.amt;
      S.money += back;
      S.invPL += diff;
      const title = d.mult >= 2 ? '大成功！' : d.mult >= 1 ? '運用成功' : d.mult > 0 ? '運用失敗…' : '全額損失…';
      modal(title,
        `<b>${d.name}</b>：${d.label}<br>` +
        `投資 ${fmt(d.amt)}円 → 戻り ${fmt(back)}円<br>` +
        `差引 <b class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : '−'}${fmt(Math.abs(diff))}円</b>`);
      beep(diff >= 0 ? 990 : 220, 0.25, 'triangle', 0.05);
    });
    save();
  }

  function renderInv() {
    $('#ivSub').textContent = S.inv.length ? `運用中 ${S.inv.length}件 ・ タップで一覧` : 'いつでも投資できます';
    const list = $('#ivList');
    const html = S.inv.map((d) => {
      const total = DEAL_TIERS[d.tier].dur * 1000;
      const left = Math.max(0, d.endAt - Date.now());
      const pct = (100 * (1 - left / total)).toFixed(1);
      return `<div class="deal-row"><span class="dn">💼 ${d.name}</span>` +
        `<span class="dt">${fmtTime(left)}</span>` +
        `<div class="dbar"><i style="width:${pct}%"></i></div>` +
        `<span class="da">${fmt(d.amt)}円</span></div>`;
    }).join('');
    if (list.dataset.h !== html) { list.innerHTML = html; list.dataset.h = html; }
  }

  /* =====================================================
   * ミニゲーム（暇つぶし・一攫千金）
   * 賭け金は所持金の一部。当たりは大きいが、平均すると少し損をする設定
   * ===================================================== */
  const GM_LIST = [
    { id: 'slot',    ic: '🎰', name: 'スロット',       desc: '3つの絵柄を揃えよう。7が3つで最大×100！', tag: '最大×100' },
    { id: 'scratch', ic: '🎟️', name: 'スクラッチ',     desc: '9マスをめくって、同じ絵柄を3つ揃えよう。', tag: '最大×100' },
    { id: 'timing',  ic: '🎯', name: 'ドンピシャ停止', desc: '動く印を、中央のど真ん中で止めよう。',       tag: '最大×30' },
    { id: 'high',    ic: '🃏', name: 'ハイ＆ロー',     desc: '次の数字が高いか低いかを当てて、連勝で増やそう。', tag: '連勝で大きく' },
  ];
  const BET_PCTS = [0.01, 0.05, 0.2];
  const SLOT_SYMS = ['7️⃣', '💎', '🔔', '🍋', '🍒'];
  const SLOT_TABLE = [
    { p: 0.003, m: 100, name: '7が3つ！ 大当たり' },
    { p: 0.006, m: 25,  name: '💎が3つ！' },
    { p: 0.015, m: 10,  name: '🔔が3つ！' },
    { p: 0.03,  m: 5,   name: '🍋が3つ！' },
    { p: 0.05,  m: 3,   name: '🍒が3つ！' },
    { p: 0.10,  m: 0.5, name: '🍒が2つ（半額）' },
  ];
  const SCR_TABLE = [
    { p: 0.004, m: 100, sym: '💎', name: '💎が3つ！ 大当たり' },
    { p: 0.05,  m: 5,   sym: '🍀', name: '🍀が3つ揃った！' },
    { p: 0.15,  m: 1.5, sym: '🪙', name: '🪙が3つ揃った' },
  ];
  const SCR_LOSE = ['🍎', '⭐', '🌙', '🔥', '🎲'];

  let gm = null;          // 進行中の1回ぶん
  let gmId = '';          // 開いているゲーム
  let gmSel = 0.05;       // 賭けの割合
  let gmRaf = 0;

  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pickSym = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const betNow = () => Math.max(INVEST_MIN, Math.floor(S.money * gmSel));
  function later(fn, ms) { return setTimeout(fn, ms); }
  function gmMsg(t) { const el = $('#gmMsg'); if (el) el.textContent = t; }
  function setPlay(label, disabled) {
    const b = $('#gmPlay');
    if (b) { b.textContent = label; b.disabled = !!disabled; }
  }
  function showCtl(ids, on) {
    ids.forEach((id) => { const el = $('#' + id); if (el) el.hidden = !on; });
  }

  function refreshBet() {
    document.querySelectorAll('.bet-b').forEach((b) => b.classList.toggle('on', +b.dataset.p === gmSel));
    const v = $('#betV');
    if (v) v.textContent = fmt(betNow()) + '円';
  }

  function gmMenu() {
    gm = null;
    gmId = '';
    if (gmRaf) cancelAnimationFrame(gmRaf);
    gmRaf = 0;
    $('#gmTitle').textContent = 'ミニゲーム';
    $('#gmBack').hidden = true;
    $('#gmBody').innerHTML =
      `<p class="gm-lead">ちょっと一息。賭けて一攫千金を狙おう。賭け金は所持金から払います。</p>` +
      `<p class="gm-best">これまでの最高配当：<b>${fmt(S.miniBest)}円</b></p>` +
      GM_LIST.map((g) =>
        `<button class="gm-card" data-act="open" data-id="${g.id}">` +
        `<span class="gi">${g.ic}</span>` +
        `<span><b>${g.name}</b><small>${g.desc}</small></span>` +
        `<span class="tag">${g.tag}</span></button>`
      ).join('');
  }

  function gmStart(id) {
    gm = null;
    gmId = id;
    if (gmRaf) cancelAnimationFrame(gmRaf);
    gmRaf = 0;
    const info = GM_LIST.find((g) => g.id === id);
    $('#gmTitle').textContent = `${info.ic} ${info.name}`;
    $('#gmBack').hidden = false;
    const bet = betBarHtml();
    let area = '';
    if (id === 'slot') {
      area = `<div class="reels"><span class="reel" id="rl0">${SLOT_SYMS[0]}</span><span class="reel" id="rl1">${SLOT_SYMS[0]}</span><span class="reel" id="rl2">${SLOT_SYMS[0]}</span></div>` +
        `<div class="paytable">${SLOT_TABLE.map((t) => `<div><span>${t.name}</span><b>×${t.m}</b></div>`).join('')}</div>`;
    } else if (id === 'scratch') {
      area = `<div class="scr" id="scrGrid" hidden>${Array.from({ length: 9 }, (_, i) =>
        `<button class="sc" data-act="scr" data-i="${i}"><span class="sc-face">？</span><span class="sc-sym"></span></button>`).join('')}</div>` +
        `<button class="btn ghost row ctl" id="scrAll" data-act="scr-all" hidden>全部めくる</button>`;
    } else if (id === 'timing') {
      area = `<div class="tbar" id="tbar" hidden data-act="stop"><div class="tz good"></div><div class="tz great"></div><div class="tz perfect"></div><div class="tmark" id="tmark"></div></div>` +
        `<div class="tlegend" id="tlegend"><span>まずまず ×1.2</span><span>ほぼ中央 ×4</span><span>ど真ん中 ×30</span></div>` +
        `<button class="btn ok row ctl" id="tStop" data-act="stop" hidden>止める！</button>`;
    } else if (id === 'high') {
      area = `<div class="hcard" id="hCard" hidden>?</div><div class="hinfo" id="hInfo" hidden></div>` +
        `<div class="ctl-row" id="hCtl" hidden>` +
        `<button class="btn ok" data-act="hi" data-h="1">高い ▲</button>` +
        `<button class="btn ok" data-act="hi" data-h="0">低い ▼</button>` +
        `<button class="btn ghost" data-act="cash">回収</button></div>`;
    }
    $('#gmBody').innerHTML =
      bet +
      `<div id="gmArea">${area}</div>` +
      `<p class="gm-msg" id="gmMsg">${info.desc}</p>` +
      `<button class="btn ok row" id="gmPlay" data-act="play">賭けて遊ぶ</button>`;
    refreshBet();
  }

  function betBarHtml() {
    return `<div class="bet-row"><span>賭け金</span>` +
      BET_PCTS.map((p) => `<button class="bet-b" data-act="bet" data-p="${p}">${Math.round(p * 100)}%</button>`).join('') +
      `<b class="bet-v" id="betV"></b></div>`;
  }

  // 1回ぶんの賭け金を払う
  function roundStart() {
    const b = betNow();
    if (S.money < b || b < INVEST_MIN) { gmMsg('所持金が足りません'); return null; }
    S.money -= b;
    gm = { id: gmId, bet: b, running: true };
    save();
    render();
    return gm;
  }

  // 払い戻しを行い、結果を表示する
  function settle(g, ret, text) {
    g.running = false;
    ret = Math.max(0, Math.floor(ret));
    S.money += ret;
    S.miniPL += ret - g.bet;
    if (ret > S.miniBest) S.miniBest = ret;
    save();
    if (gm === g) {
      gmMsg(text + (ret > g.bet ? `　+${fmt(ret - g.bet)}円` : ret > 0 ? '　賭け金が戻りました' : ''));
      setPlay('もう一度遊ぶ', false);
      showCtl(['tStop', 'scrAll', 'hCtl', 'hCard', 'hInfo', 'tbar'], false);
    }
    if (ret >= g.bet * 20) {
      beep(1200, 0.3, 'triangle', 0.06);
      modal('大当たり！', `${text}<br>払い戻し <b>${fmt(ret)}円</b>`);
    }
    render();
  }

  function gmPlay() {
    if (gm && gm.running) return;
    if (gmId === 'slot') slotPlay();
    else if (gmId === 'scratch') scrPlay();
    else if (gmId === 'timing') timPlay();
    else if (gmId === 'high') hiPlay();
  }

  // --- スロット ---
  function slotDraw() {
    const r = Math.random();
    let acc = 0;
    for (let k = 0; k < SLOT_TABLE.length; k++) {
      acc += SLOT_TABLE[k].p;
      if (r < acc) return k;
    }
    return -1;
  }
  function slotIsWin(a) {
    return (a[0] === a[1] && a[1] === a[2]) || a.filter((x) => x === '🍒').length === 2;
  }
  function slotReels(k) {
    if (k < 0) {
      let a;
      do { a = [0, 1, 2].map(() => pickSym(SLOT_SYMS)); } while (slotIsWin(a));
      return a;
    }
    if (k < 5) return [SLOT_SYMS[k], SLOT_SYMS[k], SLOT_SYMS[k]];
    const other = pickSym(['🔔', '🍋', '💎']);
    const a = ['🍒', '🍒', other];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function slotPlay() {
    const g = roundStart();
    if (!g) return;
    setPlay('回転中…', true);
    const k = slotDraw();
    const fin = slotReels(k);
    const stopped = [false, false, false];
    const iv = setInterval(() => {
      for (let i = 0; i < 3; i++) {
        const el = $('#rl' + i);
        if (el && !stopped[i]) el.textContent = pickSym(SLOT_SYMS);
      }
    }, 70);
    for (let i = 0; i < 3; i++) {
      later(() => {
        stopped[i] = true;
        const el = $('#rl' + i);
        if (el) el.textContent = fin[i];
      }, 900 + i * 350);
    }
    later(() => {
      clearInterval(iv);
      if (k < 0) settle(g, 0, 'ハズレ…');
      else settle(g, g.bet * SLOT_TABLE[k].m, SLOT_TABLE[k].name);
    }, 1900);
  }

  // --- スクラッチ ---
  function scrDraw() {
    const r = Math.random();
    let acc = 0;
    for (let k = 0; k < SCR_TABLE.length; k++) {
      acc += SCR_TABLE[k].p;
      if (r < acc) return k;
    }
    return -1;
  }
  function scrCountsOk(b, k) {
    const cnt = {};
    b.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; });
    for (const sym of Object.keys(cnt)) {
      if (cnt[sym] >= 3 && (k < 0 || SCR_TABLE[k].sym !== sym)) return false;
    }
    return k < 0 || cnt[SCR_TABLE[k].sym] >= 3;
  }
  function scrBoard(k) {
    let b = [];
    for (let tries = 0; tries < 300; tries++) {
      b = Array.from({ length: 9 }, () => pickSym(SCR_LOSE));
      if (k >= 0) {
        const idx = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5).slice(0, 3);
        idx.forEach((i) => { b[i] = SCR_TABLE[k].sym; });
      }
      if (scrCountsOk(b, k)) return b;
    }
    return b;
  }
  function scrPlay() {
    const g = roundStart();
    if (!g) return;
    const k = scrDraw();
    g.board = scrBoard(k);
    g.open = Array(9).fill(false);
    g.opened = 0;
    $('#scrGrid').hidden = false;
    document.querySelectorAll('.sc').forEach((c) => { c.classList.remove('open'); c.querySelector('.sc-sym').textContent = ''; });
    showCtl(['scrAll'], true);
    setPlay('めくっています', true);
    gmMsg('マスをタップしてめくろう（9マス）');
  }
  function scrOpen(g, i) {
    if (g.open[i]) return;
    g.open[i] = true;
    g.opened++;
    const cell = document.querySelector(`.sc[data-i="${i}"]`);
    if (cell) {
      cell.classList.add('open');
      cell.querySelector('.sc-sym').textContent = g.board[i];
    }
  }
  function scrSettle(g) {
    const cnt = {};
    g.board.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; });
    const win = Object.keys(cnt).find((x) => cnt[x] >= 3);
    const t = win ? SCR_TABLE.find((x) => x.sym === win) : null;
    if (t) settle(g, g.bet * t.m, t.name);
    else settle(g, 0, 'ハズレ…');
  }
  function scrReveal(i) {
    const g = gm;
    if (!g || !g.running || g.id !== 'scratch') return;
    scrOpen(g, i);
    if (g.opened >= 9) scrSettle(g);
    else gmMsg(`あと${9 - g.opened}マス`);
  }
  function scrRevealAll() {
    const g = gm;
    if (!g || !g.running || g.id !== 'scratch') return;
    for (let i = 0; i < 9; i++) scrOpen(g, i);
    scrSettle(g);
  }

  // --- ドンピシャ停止 ---
  function timPlay() {
    const g = roundStart();
    if (!g) return;
    g.stopped = false;
    g.pos = 0;
    g.t0 = performance.now();
    $('#tbar').hidden = false;
    showCtl(['tStop'], true);
    setPlay('プレイ中', true);
    gmMsg('印が中央に来たところで止めよう！');
    const loop = (now) => {
      if (g.stopped) return;
      const sec = (now - g.t0) / 1000;
      const ph = (sec * 1.6) % 2;
      g.pos = (ph < 1 ? ph : 2 - ph) * 100;
      const mk = $('#tmark');
      if (mk) mk.style.left = g.pos.toFixed(1) + '%';
      gmRaf = requestAnimationFrame(loop);
    };
    gmRaf = requestAnimationFrame(loop);
  }
  function timStop() {
    const g = gm;
    if (!g || !g.running || g.id !== 'timing' || g.stopped) return;
    g.stopped = true;
    if (gmRaf) cancelAnimationFrame(gmRaf);
    gmRaf = 0;
    const d = Math.abs(g.pos - 50);
    let m = 0, text = 'はずれ…';
    if (d <= 0.5) { m = 30; text = 'ドンピシャ！ ×30'; }
    else if (d <= 3) { m = 4; text = 'ほぼ中央 ×4'; }
    else if (d <= 8) { m = 1.2; text = 'まずまず ×1.2'; }
    settle(g, g.bet * m, text);
  }

  // --- ハイ＆ロー ---
  // 次の数字：当たり・はずれ・引き分けを確率で決める。端の数字では引き分けになる
  function hlNext(higher, cur) {
    const r = Math.random();
    if (r >= 0.47 && r < 0.94) {
      // はずれ
      return higher ? (cur > 1 ? randInt(1, cur - 1) : cur) : (cur < 13 ? randInt(cur + 1, 13) : cur);
    }
    if (r < 0.47) {
      // 当たり
      return higher ? (cur < 13 ? randInt(cur + 1, 13) : cur) : (cur > 1 ? randInt(1, cur - 1) : cur);
    }
    return cur;
  }
  function hiPlay() {
    const g = roundStart();
    if (!g) return;
    g.pot = g.bet;
    g.streak = 0;
    g.cur = randInt(1, 13);
    $('#hCard').hidden = false;
    $('#hInfo').hidden = false;
    $('#hCtl').hidden = false;
    setPlay('進行中', true);
    hiRender(g);
    gmMsg('次の数字は高い？ 低い？');
  }
  function hiRender(g) {
    $('#hCard').textContent = g.cur;
    $('#hInfo').textContent = `連勝 ${g.streak} ・ 回収できる額 ${fmt(Math.floor(g.pot))}円`;
  }
  function hiGuess(higher) {
    const g = gm;
    if (!g || !g.running || g.id !== 'high') return;
    const next = hlNext(higher, g.cur);
    if (next === g.cur) { settle(g, g.pot, '同じ数字で引き分け。賭け金は戻ります'); return; }
    const win = higher ? next > g.cur : next < g.cur;
    g.cur = next;
    if (win) {
      g.streak++;
      g.pot = g.pot * 1.9;
      hiRender(g);
      gmMsg(`的中！ 連勝 ${g.streak}。回収するか、続けるか`);
      beep(990, 0.1, 'triangle', 0.05);
    } else {
      hiRender(g);
      settle(g, 0, `はずれ…（次の数字は${next}）`);
    }
  }
  function hiCash() {
    const g = gm;
    if (!g || !g.running || g.id !== 'high') return;
    if (g.streak === 0) { gmMsg('まだ当てていません。1回当てると回収できます'); return; }
    settle(g, g.pot, `回収！ 連勝 ${g.streak}`);
  }

  // 画面を閉じるとき：進行中の勝負は安全な形で締める
  function gmAbort() {
    const g = gm;
    if (g && g.running) {
      if (g.id === 'timing') timStop();
      else if (g.id === 'high' && g.streak > 0) hiCash();
      else if (g.id === 'scratch') scrRevealAll();
    }
    if (gmRaf) cancelAnimationFrame(gmRaf);
    gmRaf = 0;
  }

  function gmAct(t) {
    const a = t.dataset.act;
    if (a === 'open') gmStart(t.dataset.id);
    else if (a === 'back') { gmAbort(); gmMenu(); }
    else if (a === 'bet') { gmSel = +t.dataset.p; refreshBet(); }
    else if (a === 'play') gmPlay();
    else if (a === 'scr') scrReveal(+t.dataset.i);
    else if (a === 'scr-all') scrRevealAll();
    else if (a === 'stop') timStop();
    else if (a === 'hi') hiGuess(t.dataset.h === '1');
    else if (a === 'cash') hiCash();
  }

  function openGames() {
    closeSheet();
    closeLedger(false);
    closeInvest();
    gmOpen = true;
    $('#games').classList.add('show');
    $('#scrim').classList.add('show');
    gmMenu();
  }
  function closeGames() {
    if (!gmOpen) return;
    gmAbort();
    gmOpen = false;
    $('#games').classList.remove('show');
    syncScrim();
  }
  $('#btnGames').addEventListener('click', openGames);
  $('#gmClose').addEventListener('click', closeGames);
  $('#games').addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t) gmAct(t);
  });

  /* =====================================================
   * 描画
   * ===================================================== */
  function render() {
    const money = fmtShort(shownMoney);
    const fullEl = $('#moneyFull');
    fullEl.hidden = !moneyFull;
    if (moneyFull) fitFull(nf(Math.floor(shownMoney)));
    const moneyEl = $('#money');
    moneyEl.textContent = money;
    fitMoney(money);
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
    $('#gS').textContent = (ratio >= 1 && !g.done) ? g.s + '　▶ 今すぐ達成できます！' : g.s;

    const lastCh = STORY.length - 1;
    $('#chap').textContent = S.chapter === lastCh ? '大団円' : (S.chapter === 0 ? '序章' : `第${S.chapter}章`);
    $('#story').textContent = STORY[S.chapter][1];

    const pg = prestigeGain();
    $('#btnPre').disabled = pg < 1;
    $('#preSub').textContent = pg < 1 ? `${fmt(PRESTIGE_AT)}円で解放` : `名声 +${pg}`;

    const nx = nextPlotIndex();
    const maxS = Math.max(1, ...S.shops.map(shopSales));
    let bestI = -1, bestSales = 0;
    S.shops.forEach((s, i) => { if (s.open && shopSales(s) > bestSales) { bestSales = shopSales(s); bestI = i; } });
    plots.forEach((r, i) => {
      const s = S.shops[i], d = SHOPS[i];
      r.el.classList.toggle('closed', !s.open);
      r.el.classList.toggle('work', s.open && s.staff > 0);
      r.el.classList.toggle('next', !s.open && i === nx);
      r.el.classList.toggle('ready', !s.open && S.money >= d.cost);
      r.ic.textContent = s.open ? d.i : '🔒';
      r.nm.textContent = s.open ? d.s : '';
      const inc = shopPerSec(i);
      r.sub.textContent = s.open ? (inc > 0 ? `Lv${s.lv} ・ 毎秒+${fmt(inc)}円` : `Lv${s.lv}`) : '';
      r.crew.textContent = s.open && s.staff > 0
        ? '🧑'.repeat(Math.min(s.staff, 6)) + (s.staff > 6 ? `+${s.staff - 6}` : '')
        : '';
      r.price.textContent = s.open ? '' : fmt(d.cost) + '円';
      r.gear.hidden = !s.open;
      const share = s.open ? shopSales(s) / maxS : 0;
      r.earn.style.width = (share * 100).toFixed(1) + '%';
      r.crown.hidden = i !== bestI || bestSales <= 0;
    });

    renderSheet();
    renderInv();
    renderInvest();
    if (ledgerOpen) renderLedger();
  }

  /* =====================================================
   * ゲームループ
   * ===================================================== */
  let last = performance.now();
  let shownMoney = S.money;
  let moneyFull = false;
  $('#moneyBox').addEventListener('click', () => {
    moneyFull = !moneyFull;
    $('#moneyUnit').textContent = moneyFull ? '円 ▸略す' : '円 ▸全桁';
    render();
  });
  const pendingEarn = SHOPS.map(() => 0);

  // 所持金の表示が全桁で収まるよう文字サイズを自動調整
  // 全桁表示は画面の幅に収まるまで文字を小さくする（折り返しはさせない）
  function fitFull(text) {
    const el = $('#moneyFull');
    if (el.dataset.t === text) return;
    el.dataset.t = text;
    let size = 26;
    el.style.fontSize = size + 'px';
    while (el.scrollWidth > el.clientWidth + 1 && size > 11) {
      size--;
      el.style.fontSize = size + 'px';
    }
  }
  // 文字サイズは桁数の段階でだけ切り替える（1桁ごとに変えると画面がぴょこぴょこ動くため）
  let moneySize = '';
  function fitMoney(text) {
    const len = text.length;
    const size = len <= 10 ? '22px' : len <= 13 ? '18px' : '15px';
    if (size === moneySize) return;
    moneySize = size;
    $('#money').style.fontSize = size;
  }

  // 従業員の稼ぎを店ごとにまとめて「+○○」と表示
  function flushEarn() {
    pendingEarn.forEach((v, i) => {
      if (v <= 0 || !S.shops[i].open) return;
      const c = centerOf(i);
      floatAt(c.x, c.y - 26, '+' + fmt(v), 'small');
      pendingEarn[i] = 0;
    });
  }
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
    if (perSec() > 0) {
      S.shops.forEach((s, i) => {
        if (s.open && s.staff > 0) {
          const x = shopPerSec(i) * dt;
          gainShop(i, x, 'auto');
          pendingEarn[i] += x;
        }
      });
    }
    stockAcc += dt;
    while (stockAcc >= 1) { stockAcc -= 1; tickStocks(true); }
    shownMoney += (S.money - shownMoney) * Math.min(1, dt * 6);
    if (Math.abs(S.money - shownMoney) < 1 || S.money < shownMoney) shownMoney = S.money;
    uiAcc += dt;
    saveAcc += dt;
    idleAcc += dt;
    if (uiAcc > 0.1) { uiAcc = 0; chapterCheck(); settleDeals(); checkOffer(); render(); }
    if (saveAcc > 3) { saveAcc = 0; save(); }
    if (idleAcc > 1.2) { idleAcc = 0; flushEarn(); }
    requestAnimationFrame(frame);
  }

  /* =====================================================
   * 起動
   * ===================================================== */
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const away = Math.min((Date.now() - (S.last || Date.now())) / 1000, AWAY_MAX);
  for (let k = 0, n = Math.min(Math.floor(away), 600); k < n; k++) tickStocks(false);
  if (S.tut && away > 60 && perSec() > 0) {
    const x = perSec() * away * AWAY_RATE;
    S.shops.forEach((s, i) => {
      if (s.open && s.staff > 0) gainShop(i, shopPerSec(i) * away * AWAY_RATE, 'auto');
    });
    modal('おかえりなさい',
      `留守の間に <b>${fmt(x)}円</b> 稼ぎました。<br><small>離れている間は半分の効率で、最大4時間まで。</small>`);
  }
  if (!S.tut) {
    showTutorial();
    S.tut = true;
  }

  if (!S.offerAt) scheduleOffer();
  chapterCheck();
  settleDeals();
  render();
  save();
  requestAnimationFrame(frame);
})();
