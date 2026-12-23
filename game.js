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
  const HIST_LEN = 60;           // 株価の履歴（短期グラフの点の数）
  const LONG_LEN = 120;          // 長期グラフの点の数
  const LONG_EVERY = 15;         // 長期グラフに記録する間隔（秒）
  const DIV_EVERY = 30;          // 配当の間隔（秒）
  const COMBO_WINDOW = 1000;     // コンボが続く猶予（ミリ秒）
  const COMBO_MAX = 50;          // コンボの上限（+1%ずつ、最大+50%）
  const GOLD_GAP = [50, 110];    // 金のコインが出る間隔（秒）

  /* 株の銘柄
   *  vol : 1秒ごとの値動きの大きさ（大きいほど激しい）
   *  g   : 1秒あたりの成長率（長期的に右肩上がりになる力）
   *  div : 配当（30秒ごとに評価額のこの割合がもらえる）
   * 値動きはランダムですが、「成長する基準価格」に引き戻されるので、
   * 短期的には荒れても、長い目で見れば上がっていきます。 */
  const STOCK_DEFS = [
    { name: '安定商事',       sector: '商社', base: 2000, vol: 0.007, g: 0.00010, div: 0.0008 },
    { name: '屋台フーズ',     sector: '食品', base: 1200, vol: 0.012, g: 0.00013, div: 0.0005 },
    { name: '黒川グループ',   sector: '大手', base: 3000, vol: 0.02,  g: 0.00016, div: 0.0003 },
    { name: 'ゆめ鉱業',       sector: '鉱山', base: 800,  vol: 0.035, g: 0.00022, div: 0 },
    { name: '月面ツーリズム', sector: '宇宙', base: 500,  vol: 0.05,  g: 0.00030, div: 0 },
  ];
  const PULL = 0.01;             // 基準価格へ引き戻す強さ
  const NEWS_CHANCE = 0.01;      // 1秒あたりにニュースが出る確率
  const NEWS_UP = 0.62;          // ニュースが好材料である確率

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

  // 海外の街「ベイ・シティ」：通貨はクラウン（Ⓒ）。物価は本拠地の1000倍（稼ぎの単位はⒸ）
  const BAY = [
    { n: '海辺のカフェ',   s: 'カフェ',   i: '🥤', c: '#8fd6e8', cost: 0,    b: 1 },
    { n: 'シーフード食堂', s: '食堂',     i: '🦐', c: '#f7b7a3', cost: 8e5,  b: 3 },
    { n: 'ヨット教室',     s: 'ヨット',   i: '⛵', c: '#9fd4f5', cost: 8e6,  b: 10 },
    { n: 'サーフショップ', s: 'サーフ',   i: '🏄', c: '#7fc8d8', cost: 8e7,  b: 30 },
    { n: '水族館',         s: '水族館',   i: '🐠', c: '#a8e6e0', cost: 8e8,  b: 90 },
    { n: 'マリーナ',       s: 'マリーナ', i: '🛥️', c: '#b3c6f2', cost: 8e9,  b: 300 },
    { n: '高級リゾート',   s: 'リゾート', i: '🏝️', c: '#f5d58a', cost: 8e10, b: 1000 },
    { n: 'カジノホテル',   s: 'カジノ',   i: '🎰', c: '#e8a6d6', cost: 8e11, b: 4000 },
    { n: '国際空港',       s: '空港',     i: '🛫', c: '#c2cbd6', cost: 8e12, b: 2e4 },
    { n: '超高層タワー',   s: 'タワー',   i: '🏙️', c: '#aee0f0', cost: 8e13, b: 1e5 },
    { n: '海上都市',       s: '海上都市', i: '🚢', c: '#9ad0ff', cost: 8e14, b: 6e5 },
  ];
  let SH = SHOPS;               // いま地図に出している街の店データ
  const BAY_UNLOCK = 1e15;      // 通算1,000兆円（大富豪）で海外進出
  const RATE_BASE = 2e4;        // 初期の為替：1Ⓒ＝2万円
  const RATE_MIN = 2000, RATE_MAX = 5e7;
  const RATE_VOL = 0.003;       // 1秒あたりの為替の揺れ
  const RATE_DRIFT = 0.00002;   // 1秒あたりの上昇（約1時間で×1.07。インフレ）
  const RATE_NEWS = 0.004;      // 1秒あたりに為替ニュースが出る確率
  const FEE = 0.02;             // 両替の手数料（2%）

  // 今の街の通貨まわり。所持金 S.money は「いま表示している街の通貨」、もう一方は S.other に入る
  const isBay = () => S.city === 'b';
  const U = () => (isBay() ? 'Ⓒ' : '円');
  const priceMul = () => (isBay() ? 1000 : 1);
  const yen = () => (isBay() ? S.other.money : S.money);
  const crown = () => (isBay() ? S.money : S.other.money);
  function setPools(y, c) {
    if (isBay()) { S.other.money = y; S.money = c; } else { S.money = y; S.other.money = c; }
  }
  const addYen = (x) => setPools(yen() + x, crown());
  const toYen = (x) => (isBay() ? x * S.rate : x);
  // 稼ぎは「いまの通貨」で入り、通算・ランクは円に換算して数える
  function addIncome(x) {
    if (!(x > 0)) return;
    S.money += x;
    const y = toYen(x);
    S.run += y;
    S.total += y;
  }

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
  const AVATARS = ['🧑‍🍳', '🧑‍🍳', '🕴️', '🧑‍💼', '🤝', '🏥', '✈️', '👑'];

  const TUT = [
    ['店をタップしよう', '開店している店をタップすると、作業をしてお金が手に入ります。すばやく連打すると「コンボ」でさらに稼げます。'],
    ['店を育てよう', '店の角の⚙を押すと管理画面が開きます。「拡張」でレベルが上がり、作業と毎秒の収入が増えます。×5やMAXでまとめ買いもできます。'],
    ['従業員を雇おう', `店のレベルが${HIRE_LV}以上になると「雇う」ができます。従業員は、あなたが何もしなくても毎秒お金を稼いでくれます。`],
    ['店を増やそう', '価格の書いてある区画をタップすると、お店を開けます。貯まったお金で、好きな店から順に開店しましょう。'],
    ['金のコインを探せ', '画面を横切る「金のコイン」をタップするとボーナス！ 見逃さないでね。株の配当や実績ボーナスもあります。'],
    ['決算書で確認', '下の「決算書」では、店ごとの売上・投資・差引が見られます。どの店が稼いでいるか確認して、次の投資を決めましょう。'],
    ['大富豪を目指そう', '「事業再編」で名声を得ると、全収入が上がります。株は長い目で見ると上がっていきます。最後は大富豪です！'],
  ];

  /* =====================================================
   * 小さな道具
   * ===================================================== */
  const $ = (s) => document.querySelector(s);
  const nf = (v) => v.toLocaleString('ja-JP');
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const randRange = (r) => r[0] + Math.random() * (r[1] - r[0]);

  // 金額の表示：4桁ごとに区切り、万・億・兆…と単位を付ける（例：1059177 → 105万9,177）
  // 単位は万(10^4)から無量大数(10^68)まで。無量大数を超えたら「無量大数」を重ねて表示する
  const KUNIT = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極',
    '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];
  // bi: 0以上の整数（BigInt）。lowK: これより小さい単位（万未満など）は表示しない
  function kanji(bi, lowK) {
    const BIG = 10n ** 68n;
    if (bi >= BIG) {
      const top = kanji(bi / BIG, 0);
      const rest = bi % BIG;
      return top + '無量大数' + (rest > 0n ? kanji(rest, lowK) : '');
    }
    const str = bi.toString();
    const len = str.length;
    let out = '';
    for (let end = len, k = 0; end > 0; end -= 4, k++) {
      const v = parseInt(str.slice(Math.max(0, end - 4), end), 10);
      if (v === 0 || k < lowK) continue;
      out = nf(v) + KUNIT[k] + out;
    }
    return out;
  }
  // 数値を整数のBigIntにする。JSの数値は表記（例 1e68）が短く、そのまま展開すると下の桁が0になる
  function toBI(n) {
    const [mant, ex] = String(n).split('e');
    const [ip, fp = ''] = mant.split('.');
    const shift = (ex ? +ex : 0) - fp.length;
    const digits = BigInt(ip + fp);
    return shift >= 0 ? digits * 10n ** BigInt(shift) : digits / 10n ** BigInt(-shift);
  }
  function fmt(n) {
    n = Math.floor(n);
    if (!isFinite(n)) return '∞';
    if (n < 1e4) return nf(n);
    return kanji(toBI(n), 0) || '0';    // 下の桁まで全部見せる
  }
  // 略表示：万までの概数（例 1億2345万）
  function fmtShort(n) {
    n = Math.floor(n);
    if (!isFinite(n)) return '∞';
    if (n < 1e4) return nf(n);
    return kanji(toBI(n), 1) || '0';
  }
  const signed = (v, round) => {
    const a = Math.abs(round ? Math.round(v) : v);
    return (v >= 0 ? '+' : '−') + fmt(a);
  };
  // 同じ内容なら書き換えない（スクロールやちらつきを防ぐ）
  function setHtml(el, html) {
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }

  /* =====================================================
   * セーブデータ（各店の売上・投資を期ごとに記録）
   * ===================================================== */
  const newShop = (open) => ({ open: !!open, lv: 1, staff: 0, tap: 0, auto: 0, spend: 0 });

  function makeStocks() {
    return STOCK_DEFS.map((d, k) => ({ id: k, price: d.base, hist: [d.base], lh: [d.base], n: 0, avg: 0 }));
  }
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
      stockT: keep.stockT || 0,      // 株式市場の経過秒数（成長する基準価格に使う）
      stockPL: 0,                    // 今期の株の実現損益
      divTotal: keep.divTotal || 0,  // 受け取った配当の合計
      miniPL: 0,                     // 今期のミニゲーム収支
      miniBest: keep.miniBest || 0,  // ミニゲームの最高配当
      miniWins: keep.miniWins || 0,
      offerAt: keep.offerAt || 0,    // 次に怪しい男が来る時刻
      dealsSeen: keep.dealsSeen || 0,
      taps: keep.taps || 0,
      maxCombo: keep.maxCombo || 0,
      goldCount: keep.goldCount || 0,
      achv: keep.achv || [],
      last: Date.now(),
      shops: SHOPS.map((_, i) => newShop(i === 0)),
      city: 'h',
      other: keep.other || { money: 0, shops: BAY.map((_, i) => newShop(i === 0)) },
      bayOn: !!keep.bayOn,
      rate: keep.rate || RATE_BASE,
      rateHist: keep.rateHist || [],
      exchN: keep.exchN || 0,
      crew: (keep.crew || []).map((e) => Object.assign({}, e, { at: -1, task: null, leader: false, disc: false, fresh: 0 })),
      cand: [], candAt: 0, nextEmp: keep.nextEmp || 1,
      policy: keep.policy || 'normal', buffs: [], feeFree: 0,
      talkN: keep.talkN || 0, trainN: keep.trainN || 0,
    };
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (v && Array.isArray(v.shops) && v.shops.length === SH.length) return v;
    } catch (e) { /* 壊れたデータは新規扱い */ }
    return null;
  }
  function save() {
    S.last = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 保存不可なら無視 */ }
  }

  let S = load() || freshState();
  S.shops = S.shops.map((s) => ({
    open: !!s.open, lv: s.lv || 1, staff: s.staff || 0,
    tap: +s.tap || 0, auto: +s.auto || 0, spend: +s.spend || 0,
  }));
  S.hist = Array.isArray(S.hist) ? S.hist : [];
  S.inv = Array.isArray(S.inv) ? S.inv : [];
  S.achv = Array.isArray(S.achv) ? S.achv : [];
  ['invPL', 'offerAt', 'dealsSeen', 'stockPL', 'stockT', 'divTotal', 'miniPL', 'miniBest', 'miniWins', 'taps', 'maxCombo', 'goldCount']
    .forEach((k) => { S[k] = +S[k] || 0; });
  S.stocks = Array.isArray(S.stocks) && S.stocks.length === STOCK_DEFS.length
    ? S.stocks.map((st, k) => ({
        id: k,
        price: +st.price || STOCK_DEFS[k].base,
        hist: Array.isArray(st.hist) && st.hist.length ? st.hist.slice(-HIST_LEN) : [STOCK_DEFS[k].base],
        lh: Array.isArray(st.lh) && st.lh.length ? st.lh.slice(-LONG_LEN) : [+st.price || STOCK_DEFS[k].base],
        n: +st.n || 0,
        avg: +st.avg || 0,
      }))
    : makeStocks();
  if (typeof S.snd !== 'boolean') S.snd = true;
  // 海外の街（古いセーブにはない項目を補う）
  S.city = S.city === 'b' ? 'b' : 'h';
  S.bayOn = !!S.bayOn;
  S.rate = +S.rate || RATE_BASE;
  S.rateHist = Array.isArray(S.rateHist) && S.rateHist.length ? S.rateHist.slice(-LONG_LEN) : [S.rate];
  S.exchN = +S.exchN || 0;
  const normShops = (arr) => arr.map((s) => ({
    open: !!s.open, lv: s.lv || 1, staff: s.staff || 0, tap: +s.tap || 0, auto: +s.auto || 0, spend: +s.spend || 0,
  }));
  const oth = S.other;
  S.other = oth && Array.isArray(oth.shops) && oth.shops.length === SHOPS.length
    ? { money: +oth.money || 0, shops: normShops(oth.shops) }
    : { money: 0, shops: BAY.map((_, i) => newShop(i === 0)) };
  // 社員（古いセーブにはない項目を補う）
  S.crew = (Array.isArray(S.crew) ? S.crew : []).map((e) => ({
    id: +e.id || 0, name: e.name || '社員', ic: e.ic || '🧑‍🍳', trait: e.trait || 'serious',
    sk: Array.isArray(e.sk) && e.sk.length === 4 ? e.sk.map((v) => Math.max(1, Math.min(10, +v || 1))) : [3, 3, 3, 3],
    xp: Array.isArray(e.xp) && e.xp.length === 4 ? e.xp.map((v) => +v || 0) : [0, 0, 0, 0],
    pot: e.pot || 1, lv: e.lv || 1, exp: +e.exp || 0, mood: e.mood == null ? 60 : +e.mood, bond: e.bond || 0, bondXp: +e.bondXp || 0,
    at: e.at === 'sales' || e.at === 'acct' ? e.at : (Number.isInteger(e.at) ? e.at : -1),
    task: e.task && e.task.endAt ? e.task : null, fresh: +e.fresh || 0, talkAt: +e.talkAt || 0, quitT: +e.quitT || 0,
    leader: !!e.leader, disc: !!e.disc,
  }));
  S.nextEmp = Math.max(+S.nextEmp || 1, S.crew.reduce((a, e) => Math.max(a, e.id + 1), 1));
  S.cand = Array.isArray(S.cand) ? S.cand : [];
  S.candAt = +S.candAt || 0;
  S.policy = ['hard', 'normal', 'white'].includes(S.policy) ? S.policy : 'normal';
  S.buffs = Array.isArray(S.buffs) ? S.buffs : [];
  S.feeFree = +S.feeFree || 0;
  S.talkN = +S.talkN || 0;
  S.trainN = +S.trainN || 0;
  SH = S.city === 'b' ? BAY : SHOPS;

  /* =====================================================
   * 経済
   * ===================================================== */
  const mult = () => 1 + FAME_BONUS * S.fame;
  const perTap = (i) => SH[i].b * S.shops[i].lv * TAP_MULT * mult() * (isBay() ? salesMult() : 1);
  const perStaff = (i) => SH[i].b * STAFF_RATE * S.shops[i].lv * mult();
  const shopPerSec = (i) => (!S.shops[i].open ? 0 : isBay() ? bayShopRate(i) : S.shops[i].staff * perStaff(i));
  const perSec = () => SH.reduce((a, _, i) => a + shopPerSec(i), 0);
  const lvUnit = (i, lv) => Math.ceil(SH[i].b * 15 * priceMul() * Math.pow(LV_GROWTH, lv - 1) * costFac());
  const costFac = () => (isBay() ? 1 - costCut() / 100 : 1);
  const openCost = (i) => Math.ceil(SH[i].cost * costFac());
  const hireUnit = (i, st) => Math.ceil(SH[i].b * 40 * priceMul() * Math.pow(HIRE_GROWTH, st));
  const lvCost = (i) => lvUnit(i, S.shops[i].lv);
  const hireCost = (i) => hireUnit(i, S.shops[i].staff);
  const prestigeGain = () => Math.floor(Math.sqrt(S.run / PRESTIGE_AT));
  const shopSales = (s) => (s.tap || 0) + (s.auto || 0);
  const maxTapNow = () => S.shops.reduce((a, s, i) => (s.open ? Math.max(a, perTap(i)) : a), 0);

  // まとめ買い（×1 / ×5 / MAX）
  let buyMode = '1';
  function calcLv(i) {
    let cost = 0, n = 0, lv = S.shops[i].lv;
    const want = buyMode === 'max' ? 500 : +buyMode;
    while (n < want) {
      const c = lvUnit(i, lv);
      if (buyMode === 'max' && cost + c > S.money) break;
      cost += c; lv++; n++;
    }
    if (n === 0) { cost = lvUnit(i, lv); n = 1; }
    return { n, cost };
  }
  function calcHire(i) {
    const s = S.shops[i];
    const room = MAX_STAFF - s.staff;
    let cost = 0, n = 0;
    const want = Math.min(room, buyMode === 'max' ? MAX_STAFF : +buyMode);
    while (n < want) {
      const c = hireUnit(i, s.staff + n);
      if (buyMode === 'max' && cost + c > S.money) break;
      cost += c; n++;
    }
    if (n === 0 && room > 0) { cost = hireUnit(i, s.staff); n = 1; }
    return { n, cost };
  }

  // 売上を店ごとに記録する（kind は 'tap' か 'auto'）
  function gainShop(i, x, kind) {
    if (!(x > 0)) return;
    addIncome(x);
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
  function beep(freq, dur, type, vol, delay) {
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
      const t = audio.currentTime + (delay || 0);
      o.start(t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.stop(t + dur);
    } catch (e) { /* 音が使えない環境では無視 */ }
  }
  function coinSound() {
    beep(1320, 0.07, 'triangle', 0.06);
    setTimeout(() => beep(1760, 0.09, 'triangle', 0.05), 50);
  }
  // 小さなファンファーレ
  function chime(notes, step) {
    (notes || [660, 880, 1320]).forEach((f, k) => beep(f, 0.18, 'triangle', 0.055, k * (step || 0.09)));
  }

  /* =====================================================
   * 演出（数字・コイン・きらきら・紙吹雪・トースト）
   * ===================================================== */
  function pt(e) {
    return { x: (e && e.clientX) || innerWidth / 2, y: (e && e.clientY) || innerHeight / 2 };
  }
  function floatAt(x, y, txt, cls) {
    const layer = $('#fx');
    if (layer.childElementCount > 70) return;
    const d = document.createElement('div');
    d.className = 'fl ' + (cls || '');
    d.textContent = txt;
    d.style.left = Math.max(70, Math.min(innerWidth - 70, x)) + 'px';   // 画面の端で切れないように
    d.style.top = y + 'px';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 1400);
  }
  function burst(x, y, items, n, spread) {
    const layer = $('#fx');
    if (layer.childElementCount > 260) return;   // 大当たりの演出が途切れないように上限を広げる
    spread = spread || 80;
    for (let k = 0; k < n; k++) {
      const d = document.createElement('span');
      d.className = 'pt';
      d.textContent = pick(items);
      d.style.left = x + 'px';
      d.style.top = y + 'px';
      layer.appendChild(d);
      const ang = Math.random() * Math.PI * 2;
      const dist = spread * 0.4 + Math.random() * spread;
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist - 30;
      d.animate([
        { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + 70}px)) scale(0.7)`, opacity: 0 },
      ], { duration: 750 + Math.random() * 350, easing: 'ease-out' }).onfinish = () => d.remove();
    }
  }
  function confetti(big) {
    const items = ['🎉', '✨', '⭐', '🪙', '🎊', '💛'];
    const n = big ? 5 : 3;
    for (let k = 0; k < n; k++) {
      setTimeout(() => burst(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.2 + Math.random() * 0.2), items, big ? 10 : 7, 120), k * 140);
    }
  }
  function toast(icon, title, sub) {
    const wrap = $('#toasts');
    while (wrap.childElementCount >= 3) wrap.firstElementChild.remove();
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span class="ti">${icon}</span><div><b>${title}</b><small>${sub || ''}</small></div>`;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 3500);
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
    if (layer.childElementCount > 70) return;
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
    el.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
    ], { duration: 550, easing: 'cubic-bezier(.5,0,.8,.4)' }).onfinish = () => el.remove();
  }
  function ripple(i, e) {
    const el = plots[i].el;
    const r = el.getBoundingClientRect();
    const p = pt(e);
    const d = document.createElement('span');
    d.className = 'rip';
    d.style.left = (p.x - r.left) + 'px';
    d.style.top = (p.y - r.top) + 'px';
    el.appendChild(d);
    d.animate([{ transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(4.2)', opacity: 0 }],
      { duration: 480, easing: 'ease-out' }).onfinish = () => d.remove();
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
      modal(isEnd ? '🎉 大団円' : `第${S.chapter}章`, STORY[S.chapter][1]);
      chime(isEnd ? [660, 880, 1100, 1320, 1760] : [660, 990], 0.1);
      confetti(isEnd);
    }
  }
  function rankIndex() {
    let r = 0;
    RANKS.forEach((x, k) => { if (S.total >= x[0]) r = k; });
    return r;
  }
  const rankOf = () => RANKS[rankIndex()];

  /* =====================================================
   * 実績（達成すると自動で解除、ボーナスがもらえる）
   * ===================================================== */
  const openCount = () => S.shops.filter((s) => s.open).length;
  const staffCount = () => S.shops.reduce((a, s) => a + s.staff, 0);
  const ACH = [
    { id: 'tap1',    ic: '👆', n: 'はじめの一歩',   d: '店を初めてタップする',       ok: () => S.taps >= 1 },
    { id: 'tap100',  ic: '🖐️', n: '働き者',         d: '作業を100回する',           ok: () => S.taps >= 100 },
    { id: 'tap1000', ic: '💪', n: '屋台の鬼',       d: '作業を1,000回する',         ok: () => S.taps >= 1000 },
    { id: 'combo',   ic: '🔥', n: '連打の達人',     d: '30コンボを出す',            ok: () => S.maxCombo >= 30 },
    { id: 'open3',   ic: '🏪', n: '商店街デビュー', d: '3店を開店する',             ok: () => openCount() >= 3 },
    { id: 'open6',   ic: '🏬', n: '街の人気者',     d: '6店を開店する',             ok: () => openCount() >= 6 },
    { id: 'open11',  ic: '🌆', n: '街のオーナー',   d: '全店を開店する',            ok: () => openCount() >= SH.length },
    { id: 'lv10',    ic: '⬆️', n: '名店への道',     d: 'どれかの店をLv10にする',    ok: () => S.shops.some((s) => s.lv >= 10) },
    { id: 'staff10', ic: '👥', n: '仲間たち',       d: '従業員が合計10人',          ok: () => staffCount() >= 10 },
    { id: 'staff50', ic: '🧑‍🤝‍🧑', n: '大所帯',     d: '従業員が合計50人',          ok: () => staffCount() >= 50 },
    { id: 'crew1',  ic: '🤝', n: '初めての社員',   d: 'ベイ・シティで社員を採用',  ok: () => S.crew.length >= 1 },
    { id: 'crew8',  ic: '🏢', n: '大所帯の経営者', d: '社員が8人',                 ok: () => S.crew.length >= 8 },
    { id: 'train5', ic: '🎓', n: '人を育てる',     d: '研修を5回終える',           ok: () => S.trainN >= 5 },
    { id: 'talk10', ic: '💬', n: '聞き上手',       d: '社員の話を10回聞く',        ok: () => S.talkN >= 10 },
    { id: 'bond5',  ic: '💖', n: '固い絆',         d: '社員と絆MAXになる',         ok: () => S.crew.some((e) => e.bond >= 5) },
    { id: 'sk10',   ic: '🌟', n: 'エキスパート',   d: '能力を10にした社員が出る',  ok: () => S.crew.some((e) => e.sk.some((v) => v >= 10)) },
    { id: 'rich6',   ic: '💴', n: '百万長者',       d: '通算の売上が100万円',       ok: () => S.total >= 1e6 },
    { id: 'rich9',   ic: '💰', n: '十億の男',       d: '通算の売上が10億円',        ok: () => S.total >= 1e9 },
    { id: 'rich12',  ic: '🏦', n: '兆の世界',       d: '通算の売上が1兆円',         ok: () => S.total >= 1e12 },
    { id: 'gold1',   ic: '🪙', n: '金のコイン発見', d: '金のコインを取る',          ok: () => S.goldCount >= 1 },
    { id: 'gold10',  ic: '✨', n: 'コインハンター', d: '金のコインを10枚取る',      ok: () => S.goldCount >= 10 },
    { id: 'stock',   ic: '📈', n: '株で一儲け',     d: '今期の株の実現益が1万円',   ok: () => S.stockPL >= 1e4 },
    { id: 'div',     ic: '💹', n: '配当生活',       d: '配当を合計1,000円もらう',   ok: () => S.divTotal >= 1000 },
    { id: 'deal3',   ic: '🕴️', n: '怪しい常連',     d: '運用を3回する',             ok: () => S.dealsSeen >= 3 },
    { id: 'mini1',   ic: '🎰', n: 'ビギナーズラック', d: 'ミニゲームで勝つ',        ok: () => S.miniWins >= 1 },
    { id: 'mini2',   ic: '🎯', n: '一攫千金',       d: 'ミニゲームで10万円以上の配当', ok: () => S.miniBest >= 1e5 },
    { id: 'fame',    ic: '🔄', n: '再出発',         d: '事業再編をする',            ok: () => S.fame >= 1 },
    { id: 'bay',  ic: '🌊', n: '海を越えて',   d: 'ベイ・シティに進出する', ok: () => S.bayOn },
    { id: 'exch', ic: '💱', n: '為替の達人',   d: '両替を10回する',         ok: () => S.exchN >= 10 },
  ];
  // 実績ボーナスは円換算で決め、いまの通貨に直して加える（ベイ・シティでⒸが膨らみすぎないように）
  const achReward = () => Math.max(300, Math.floor((toYen(perSec()) * 180 + S.total * 0.002) / (isBay() ? S.rate : 1)));
  function checkAch() {
    ACH.forEach((a) => {
      if (S.achv.includes(a.id) || !a.ok()) return;
      S.achv.push(a.id);
      const r = achReward();
      addIncome(r);
      toast(a.ic, `実績解除：${a.n}`, `ボーナス +${fmt(r)}${U()}`);
      chime([784, 1047, 1319], 0.08);
    });
  }
  function renderAchv() {
    const html =
      `<p class="iv-note">条件を満たすと自動で解除され、ボーナスがもらえます。（${S.achv.length} / ${ACH.length}）</p>` +
      '<div class="achv-grid">' +
      ACH.map((a) => {
        const got = S.achv.includes(a.id);
        return `<div class="ach ${got ? 'got' : ''}"><span class="ai">${got ? a.ic : '🔒'}</span><b>${a.n}</b><small>${a.d}</small></div>`;
      }).join('') + '</div>';
    setHtml($('#achBody'), html);
  }

  /* =====================================================
   * 目標（次にやることを1つだけ出す）
   * ===================================================== */
  function goal() {
    const sh = S.shops;
    const low = sh.findIndex((s) => s.open && s.lv < HIRE_LV);
    if (low >= 0) {
      const c = lvCost(low);
      return { t: `「${SH[low].s}」をレベル${HIRE_LV}に`, s: `⚙ →「拡張」${fmt(c)}${U()}`, r: S.money / c, done: false };
    }
    const hireI = sh.findIndex((s) => s.open && s.lv >= HIRE_LV);
    if (isBay() && !S.crew.length && hireI >= 0) {
      const c = recruitBase();
      return { t: '最初の社員を採用しよう', s: '👥 社員ボタン →「採用」', r: S.money / c, done: false };
    }
    if (!isBay() && sh.every((s) => s.staff === 0) && hireI >= 0) {
      const c = hireCost(hireI);
      return { t: '従業員を1人雇おう', s: `「${SH[hireI].s}」の⚙ →「雇う」${fmt(c)}${U()}`, r: S.money / c, done: false };
    }
    const nx = sh.findIndex((s) => !s.open);
    if (nx >= 0) {
      const c = openCost(nx);
      return { t: `「${SH[nx].s}」を開店しよう`, s: `開店費用 ${fmt(c)}${U()}`, r: S.money / c, done: false };
    }
    return { t: '全店開店！ おめでとう', s: '事業再編で名声を得て、さらに稼ごう', r: 1, done: true };
  }
  const nextPlotIndex = () => S.shops.findIndex((s) => !s.open);

  /* =====================================================
   * 地図（3列×4行の区画）
   * ===================================================== */
  const map = $('#map');
  const plots = [];

  SH.forEach((d, i) => {
    const p = document.createElement('div');
    p.className = 'plot closed';
    p.style.setProperty('--c', d.c);
    p.innerHTML =
      '<div class="bld"><div class="roof"></div></div>' +
      '<div class="ic"></div>' +
      '<div class="info"><span class="nm"></span><span class="sub"></span><span class="crew"></span><span class="price"></span></div>' +
      '<span class="lvb"></span>' +
      '<button class="gear" aria-label="管理">⚙</button>' +
      '<span class="crown">👑</span>' +
      '<span class="hand">👆</span>' +
      '<div class="earn"><i></i></div>';
    map.appendChild(p);

    plots.push({
      i, el: p,
      ic: p.querySelector('.ic'),
      nm: p.querySelector('.nm'),
      sub: p.querySelector('.sub'),
      crew: p.querySelector('.crew'),
      earn: p.querySelector('.earn i'),
      crown: p.querySelector('.crown'),
      price: p.querySelector('.price'),
      gear: p.querySelector('.gear'),
      lvb: p.querySelector('.lvb'),
    });
    const r = plots[i];
    p.addEventListener('click', (e) => {
      if (e.target.closest('.gear')) return;
      onBuild(i, e);
    });
    r.gear.addEventListener('click', (e) => { e.stopPropagation(); openSheet(i); });
  });

  const park = document.createElement('div');
  park.className = 'plot park';
  park.innerHTML = '<div class="ic">🌳</div><span class="butterfly">🦋</span><div class="info"><span class="nm">公園</span></div>';
  map.appendChild(park);

  /* =====================================================
   * 操作（タップ・コンボ）
   * ===================================================== */
  let combo = 0;
  let lastTap = 0;
  const comboMult = () => 1 + Math.min(combo, COMBO_MAX) * 0.01;

  function onBuild(i, e) {
    const s = S.shops[i];
    if (!s.open) { openSheet(i); return; }
    const now = performance.now();
    combo = (now - lastTap < COMBO_WINDOW) ? combo + 1 : 1;
    lastTap = now;
    if (combo > S.maxCombo) S.maxCombo = combo;
    S.taps++;
    const amt = perTap(i) * comboMult();
    gainShop(i, amt, 'tap');
    flash(i, 'pop');
    ripple(i, e);
    coinSound();
    coinFly(e);
    const p = pt(e);
    floatAt(p.x, p.y - 24, '+' + fmt(amt), combo >= 20 ? 'big' : '');
    if (combo % 5 === 0) burst(p.x, p.y, ['✨', '🪙', '⭐'], 5, 60);
    updateCombo();
    bumpMoney();
    chapterCheck();
    render();
  }
  function updateCombo() {
    const el = $('#combo');
    if (combo < 5) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = `🔥 ${combo}コンボ  +${Math.min(combo, COMBO_MAX)}%`;
    el.classList.toggle('hot', combo >= 20);
  }

  /* =====================================================
   * 金のコイン（ときどき画面を横切る。タップでボーナス）
   * ===================================================== */
  let goldAt = performance.now() + randRange(GOLD_GAP) * 1000;
  let goldEl = null;
  function spawnGold() {
    if (goldEl) return;
    const el = document.createElement('button');
    el.className = 'gcoin';
    el.setAttribute('aria-label', '金のコイン');
    el.textContent = '¥';
    $('#fx').appendChild(el);
    goldEl = el;
    const y0 = innerHeight * (0.2 + Math.random() * 0.35);
    const W = innerWidth;
    const fromLeft = Math.random() < 0.5;
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t, k) => {
      const x = fromLeft ? -70 + t * (W + 140) : W + 10 - t * (W + 140);
      return { transform: `translate(${x}px, ${y0 + (k % 2 ? -1 : 1) * 26}px)` };
    });
    const anim = el.animate(pts, { duration: 8500, easing: 'linear' });
    anim.onfinish = () => { el.remove(); goldEl = null; };
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const bonus = Math.max(100, perSec() * 45, maxTapNow() * 25);
      addIncome(bonus);
      S.goldCount++;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      anim.onfinish = null;
      el.remove();
      goldEl = null;
      floatAt(x, y, `💰 +${fmt(bonus)}${U()}！`, 'big');
      burst(x, y, ['🪙', '✨', '💛', '⭐'], 14, 110);
      chime([988, 1319, 1760], 0.07);
      bumpMoney();
      render();
    });
  }
  function maybeGold() {
    if (!S.tut || modalOpen || panel || document.hidden || goldEl) return;
    if (performance.now() < goldAt) return;
    spawnGold();
    goldAt = performance.now() + randRange(GOLD_GAP) * 1000;
  }

  /* =====================================================
   * パネル（管理シート・決算書・資産運用・実績・ミニゲーム）
   * 同時に開くのは1つだけ
   * ===================================================== */
  const PANEL_EL = { sheet: '#sheet', ledger: '#ledger', invest: '#invest', achv: '#achv', games: '#games', exch: '#exch', crew: '#crew' };
  let panel = '';
  let sheetI = -1;

  function showPanel(name) {
    if (panel === name) return;
    hidePanel(true);
    panel = name;
    $(PANEL_EL[name]).classList.add('show');
    $('#scrim').classList.add('show');
  }
  function hidePanel(keepScrim) {
    if (!panel) return;
    const was = panel;
    if (was === 'games') gmAbort();
    $(PANEL_EL[was]).classList.remove('show');
    panel = '';
    if (was === 'sheet') sheetI = -1;
    if (!keepScrim) $('#scrim').classList.remove('show');
  }
  $('#scrim').addEventListener('click', () => hidePanel());
  ['#shClose', '#lgClose', '#ivClose', '#acClose', '#gmClose', '#exClose', '#crClose'].forEach((s) => $(s).addEventListener('click', () => hidePanel()));

  function openSheet(i) {
    sheetI = i;
    showPanel('sheet');
    $('#sheet').style.setProperty('--c', SH[i].c);
    renderSheet();
  }
  function openLedger() { showPanel('ledger'); renderLedger(); }
  function openAchv() { showPanel('achv'); renderAchv(); }
  $('#btnLedger').addEventListener('click', openLedger);
  $('#btnAchv').addEventListener('click', openAchv);

  $('#shMode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    buyMode = b.dataset.n;
    $('#shMode').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    renderSheet();
  });

  $('#shOpen').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0) return;
    const d = SH[i];
    if (!S.shops[i].open && S.money >= openCost(i)) {
      spend(i, openCost(i));
      S.shops[i].open = true;
      flash(i, 'lvup');
      chime([523, 659, 880], 0.08);
      const c = centerOf(i);
      floatAt(c.x, c.y, '✨ 開店！', 'gold');
      burst(c.x, c.y, ['🎉', '✨', '⭐', '🌸'], 12, 100);
      render();
    }
  });
  $('#shUp').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0 || !S.shops[i].open) return;
    const q = calcLv(i);
    if (S.money >= q.cost) {
      spend(i, q.cost);
      S.shops[i].lv += q.n;
      flash(i, 'lvup');
      beep(990, 0.12, 'triangle', 0.05);
      const p = centerOf(i);
      floatAt(p.x, p.y, `Lv${S.shops[i].lv}`, 'gold');
      burst(p.x, p.y, ['⬆️', '✨'], 6, 70);
      render();
    }
  });
  $('#shHire').addEventListener('click', () => {
    const i = sheetI;
    if (i < 0 || !S.shops[i].open) return;
    if (isBay()) { crSel = null; crTab = S.crew.length ? 'list' : 'hire'; openCrew(); return; }
    const s = S.shops[i];
    if (s.lv < HIRE_LV || s.staff >= MAX_STAFF) return;
    const q = calcHire(i);
    if (S.money >= q.cost) {
      spend(i, q.cost);
      s.staff += q.n;
      flash(i, 'pop');
      beep(1100, 0.12, 'triangle', 0.05);
      const p = centerOf(i);
      floatAt(p.x, p.y, `👤 +${q.n}`, 'gold');
      burst(p.x, p.y, ['🧑', '✨'], 6, 70);
      render();
    }
  });

  function renderSheet() {
    if (sheetI < 0) return;
    const i = sheetI, s = S.shops[i], d = SH[i];
    $('#shIco').textContent = d.i;
    $('#shIco').style.background = `linear-gradient(160deg, #fff, ${d.c})`;
    $('#shTitle').textContent = d.n;
    const op = $('#shOpen'), up = $('#shUp'), hire = $('#shHire');
    const info = $('#shInfo'), note = $('#shNote'), sub = $('#shSub');

    if (!s.open) {
      op.classList.remove('done');
      sub.textContent = '未開店';
      setHtml(info, '<p class="sub-info">この区画はまだ開店していません。</p>');
      op.hidden = false;
      op.textContent = `開店する（${fmt(openCost(i))}${U()}）`;
      op.disabled = S.money < openCost(i);
      up.hidden = true;
      hire.hidden = true;
      $('#shModeRow').hidden = true;
      note.textContent = '貯まったお金で、好きな順番に開店できます。';
      return;
    }

    $('#shModeRow').hidden = false;
    sub.textContent = `Lv${s.lv} ・ 営業中`;
    op.hidden = false;
    op.textContent = '✓ 開店済み';
    op.disabled = true;
    op.classList.add('done');
    up.hidden = false;
    hire.hidden = false;
    const top = Math.max(1, ...S.shops.map(shopSales));
    setHtml(info,
      `<div class="stats">` +
      `<div class="stat"><small>レベル</small><b>${s.lv}</b></div>` +
      `<div class="stat"><small>従業員</small><b>${isBay() ? crewAt(i).length + '/' + shopCap(i) : s.staff + '/' + MAX_STAFF}</b></div>` +
      `<div class="stat"><small>毎秒</small><b>+${fmt(shopPerSec(i))}</b></div>` +
      `</div>` +
      `<p class="sub-info">作業1回 <b>+${fmt(perTap(i))}${U()}</b>　｜　今期の売上 <b>${fmt(shopSales(s))}${U()}</b></p>` +
      `<div class="share"><i style="width:${(shopSales(s) / top * 100).toFixed(1)}%"></i></div>` +
      `<p class="share-note">店の中で一番の売上を100%としたときの割合</p>`);

    const ql = calcLv(i);
    up.textContent = `拡張 Lv${s.lv} → ${s.lv + ql.n}（${fmt(ql.cost)}${U()}）`;
    up.disabled = S.money < ql.cost;

    if (isBay()) {
      hire.disabled = false;
      hire.textContent = '👥 社員を配置・育成する';
      note.textContent = `この店で働く社員 ${crewAt(i).length}/${shopCap(i)}人。向いている能力：${BAY_W[i].map((w, k) => [w, k]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => SK[x[1]]).join('・')}。拡張すると枠が増えます。`;
    } else if (s.lv < HIRE_LV) {
      hire.disabled = true;
      hire.textContent = `雇う（レベル${HIRE_LV}から）`;
      note.textContent = `あと${HIRE_LV - s.lv}回拡張すると、従業員を雇えます。`;
    } else if (s.staff >= MAX_STAFF) {
      hire.disabled = true;
      hire.textContent = '従業員は満員です';
      note.textContent = '';
    } else {
      const qh = calcHire(i);
      hire.disabled = S.money < qh.cost;
      hire.textContent = `従業員を雇う +${qh.n}人（${fmt(qh.cost)}${U()}）`;
      note.textContent = `1人雇うと毎秒 +${fmt(perStaff(i))}${U()} 増えます（作業の収入は変わりません）。`;
    }
  }

  /* 決算書 */
  function renderLedger() {
    let sales = 0, spent = 0, best = -1, bestV = -1;
    const maxS = Math.max(1, ...S.shops.map(shopSales));
    const rows = SH.map((d, i) => {
      const s = S.shops[i];
      if (!s.open) {
        return `<tr><td class="name mute">${d.i} ${d.s}</td><td colspan="3" class="mute">未開店</td></tr>`;
      }
      const sl = shopSales(s);
      sales += sl;
      spent += s.spend;
      if (sl > bestV) { bestV = sl; best = i; }
      const diff = sl - s.spend;
      return `<tr>` +
        `<td class="name">${d.i} ${d.s}<span class="sub2">Lv${s.lv} ・ 👤${staffAt(i)}</span></td>` +
        `<td>${fmt(sl)}${U()}<span class="bar"><i style="width:${(sl / maxS * 100).toFixed(1)}%"></i></span><span class="sub2">作業 ${fmt(s.tap)} ／ 自動 ${fmt(s.auto)}</span></td>` +
        `<td>${fmt(s.spend)}${U()}</td>` +
        `<td class="${diff >= 0 ? 'pos' : 'neg'}">${signed(diff)}${U()}</td>` +
        `</tr>`;
    }).join('');

    const total = sales - spent;
    const hist = S.hist.length
      ? '<ul class="hist">' + S.hist.map((h, k) =>
          `<li><h4>第${k + 1}期</h4>売上 ${fmt(h.sales)}円 ／ 投資 ${fmt(h.spend)}円 ／ 名声 +${h.fame}</li>`
        ).reverse().join('') + '</ul>'
      : '';
    const stockVal = S.stocks.reduce((a, st) => a + st.n * st.price, 0);
    const dealVal = S.inv.reduce((a, d) => a + d.amt, 0);

    $('#lgSub').textContent = `第${S.hist.length + 1}期 ・ 名声 ★${S.fame}`;
    setHtml($('#lgBody'),
      `<div class="sumgrid">` +
      `<div class="sumcard"><small>今期の売上</small><b>${fmt(sales)}${U()}</b></div>` +
      `<div class="sumcard"><small>今期の投資</small><b>${fmt(spent)}${U()}</b></div>` +
      `<div class="sumcard"><small>現在の残高</small><b>${fmt(S.money)}${U()}</b></div>` +
      `<div class="sumcard"><small>毎秒の収入</small><b>+${fmt(perSec())}${U()}</b></div>` +
      `</div>` +
      `<p class="lg-note">${best >= 0 ? `一番稼いでいる店：<b>${SH[best].n}</b>（${fmt(bestV)}${U()}）` : '店を開店すると、ここに売上が表示されます。'}</p>` +
      `<div class="lg-wrap"><table class="lg">` +
      `<thead><tr><th>店</th><th>売上</th><th>投資</th><th>差引</th></tr></thead>` +
      `<tbody>${rows}</tbody>` +
      `<tfoot><tr><td>合計</td><td>${fmt(sales)}${U()}</td><td>${fmt(spent)}${U()}</td>` +
      `<td class="${total >= 0 ? 'pos' : 'neg'}">${signed(total)}${U()}</td></tr></tfoot>` +
      `</table></div>` +
      `<p class="lg-note">売上は作業と従業員の収入の合計、投資は開店・拡張・雇用の費用です。</p>` +
      `<p class="lg-note">怪しい男の投資損益（今期）：<b class="${S.invPL >= 0 ? 'pos' : 'neg'}">${signed(S.invPL, true)}円</b>　運用中 ${S.inv.length}件</p>` +
      `<p class="lg-note">総資産（所持金＋株＋運用中の額）：<b>${fmt(Math.round(yen() + stockVal + dealVal))}円</b></p>` +
      `<p class="lg-note">ミニゲームの収支（今期）：<b class="${S.miniPL >= 0 ? 'pos' : 'neg'}">${signed(S.miniPL, true)}${U()}</b></p>` +
      `<p class="lg-note">株の実現損益（今期）：<b class="${S.stockPL >= 0 ? 'pos' : 'neg'}">${signed(S.stockPL, true)}円</b>　配当の累計：<b class="pos">+${fmt(S.divTotal)}円</b></p>` +
      (hist ? `<h4 style="margin:14px 0 0;font-size:13px">過去の期</h4>${hist}` : ''));
  }

  /* =====================================================
   * 事業再編（やり込み）
   * ===================================================== */
  function doPrestige() {
    const g = prestigeGain();
    if (g < 1) return;
    // 両方の街の売上・投資を円に換算して記録する
    const homeS = isBay() ? S.other.shops : S.shops, bayS = isBay() ? S.shops : S.other.shops;
    const sales = homeS.reduce((a, s) => a + shopSales(s), 0) + bayS.reduce((a, s) => a + shopSales(s) * S.rate, 0);
    const spent = homeS.reduce((a, s) => a + s.spend, 0) + bayS.reduce((a, s) => a + s.spend * S.rate, 0);
    const hist = S.hist.concat([{ sales, spend: spent, fame: g, pl: S.invPL }]).slice(-20);
    S = freshState({
      total: S.total, fame: S.fame + g, chapter: S.chapter, tut: true, snd: S.snd, hist,
      inv: S.inv, offerAt: S.offerAt, dealsSeen: S.dealsSeen, stocks: S.stocks, stockT: S.stockT,
      divTotal: S.divTotal, miniBest: S.miniBest, miniWins: S.miniWins,
      taps: S.taps, maxCombo: S.maxCombo, goldCount: S.goldCount, achv: S.achv,
      bayOn: S.bayOn, rate: S.rate, rateHist: S.rateHist, exchN: S.exchN,
      crew: S.crew, nextEmp: S.nextEmp, policy: S.policy, talkN: S.talkN, trainN: S.trainN,
    });
    SH = SHOPS;
    hidePanel();
    combo = 0;
    updateCombo();
    save();
    render();
    confetti(true);
    chime([523, 659, 784, 1047], 0.1);
  }
  $('#btnPre').addEventListener('click', () => {
    const g = prestigeGain();
    if (g < 1) {
      modal('事業再編', `今期の売上が${fmt(PRESTIGE_AT)}${U()}に届くと使えます。店を育てて、大きく稼いでみましょう。`);
      return;
    }
    modal('事業再編',
      `両方の街の店と現金をすべてリセットして、名声 <b>+${g}</b> を得ます。<br>` +
      `名声1につき、全収入が+${Math.round(FAME_BONUS * 100)}%になります。<br>` +
      `株や運用中の投資は引き継がれます。<br>` +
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
  let pendingDeal = null;

  function scheduleOffer() {
    S.offerAt = Date.now() + randRange(OFFER_GAP) * 1000;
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
      const amt = Math.floor(yen() * (+b.dataset.p));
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
    const amt = Math.floor(yen() * pct);
    if (amt < INVEST_MIN || amt > yen() || S.inv.length >= MAX_DEALS) return false;
    const t = DEAL_TIERS[p.tier];
    const o = drawOutcome(p.tier);
    addYen(-amt);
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

  /* =====================================================
   * 海外進出（ベイ・シティ）・為替・両替所
   * ===================================================== */
  function checkBay() {
    if (S.bayOn || S.total < BAY_UNLOCK) return;
    S.bayOn = true;
    modal('🌊 海を越えて',
      'ついに大富豪。すると、海の向こうのベイ・シティから出店の話が届いた。現地の通貨はクラウン（Ⓒ）。物価は桁違いに高いけれど、稼ぎもまた大きい。「両替所」で円とクラウンを交換しながら、新しい街を育てよう。');
    chime([523, 659, 784, 1047], 0.1);
    confetti(true);
    save();
  }
  function switchCity(to) {
    if (!S.bayOn || (to === 'b') === isBay()) return;
    const m = S.money, sh = S.shops;
    S.money = S.other.money; S.shops = S.other.shops;
    S.other = { money: m, shops: sh };
    S.city = to;
    SH = to === 'b' ? BAY : SHOPS;
    hidePanel();
    combo = 0;
    updateCombo();
    chime(to === 'b' ? [784, 988] : [660, 523], 0.08);
    toast(to === 'b' ? '🌊' : '🏯', to === 'b' ? 'ベイ・シティに移動' : '本拠地に戻りました', to === 'b' ? '通貨はクラウン（Ⓒ）' : '通貨は円');
    save();
    render();
  }
  // 為替：1Ⓒ あたりの円。毎秒少しずつ動き、ときどき大きく跳ねる。全体として少しずつ上がる（インフレ）
  function tickRate(withNews) {
    const anchor = RATE_BASE * Math.exp(RATE_DRIFT * S.stockT);
    let ret = RATE_VOL * gauss() + RATE_DRIFT - 0.01 * Math.log(S.rate / anchor);
    if (withNews !== false && Math.random() < RATE_NEWS) {
      const up = Math.random() < 0.5;
      const jump = (up ? 1 : -1) * (0.08 + Math.random() * 0.12);
      ret += jump;
      newsLog.unshift(`💱 Ⓒが${up ? '急騰' : '急落'}（${up ? '+' : '−'}${Math.round(Math.abs(jump) * 100)}%）`);
      newsLog = newsLog.slice(0, 5);
    }
    S.rate = Math.min(RATE_MAX, Math.max(RATE_MIN, S.rate * Math.exp(ret)));
    if (S.stockT % LONG_EVERY === 0) {
      S.rateHist.push(S.rate);
      if (S.rateHist.length > LONG_LEN) S.rateHist.shift();
    }
  }
  function exchange(buy, pct) {
    let y = yen(), c = crown();
    if (buy) {
      const spend = Math.floor(y * pct);
      const got = Math.floor(spend / (S.rate * (1 + feeNow())));
      if (spend < 100 || got < 1) return;
      y -= spend; c += got;
      floatAt(innerWidth / 2, innerHeight * 0.4, `💱 ${fmt(got)}Ⓒ を買いました`, 'small');
    } else {
      const sell = Math.floor(c * pct);
      const got = Math.floor(sell * S.rate * (1 - feeNow()));
      if (sell < 1 || got < 1) return;
      c -= sell; y += got;
      floatAt(innerWidth / 2, innerHeight * 0.4, `💱 ${fmt(got)}円 を受け取りました`, 'small');
    }
    setPools(y, c);
    S.exchN++;
    beep(740, 0.08, 'triangle', 0.05);
    checkAch();
    save();
    render();
  }
  function renderExch() {
    if (panel !== 'exch') return;
    const r = S.rate;
    const first = S.rateHist[0] || r;
    const chg = (r - first) / first * 100;
    const yb = yen(), cb = crown();
    const hist = S.rateHist.length >= 2 ? S.rateHist : [r, r];
    const mn = Math.min(...hist), mx = Math.max(...hist), span = (mx - mn) || 1;
    const pts = hist.map((v, j) => (j / (hist.length - 1) * 100).toFixed(1) + ',' + (33 - (v - mn) / span * 30).toFixed(1));
    const btns = (buy) => [0.25, 0.5, 1].map((p) => {
      const amt = buy ? Math.floor(yb * p) : Math.floor(cb * p);
      const out = buy ? Math.floor(amt / (r * (1 + feeNow()))) : Math.floor(amt * r * (1 - feeNow()));
      const off = out < 1 || (buy && amt < 100);
      return `<button class="btn ghost ex-b" data-act="${buy ? 'buy' : 'sell'}" data-p="${p}" ${off ? 'disabled' : ''}>` +
        `${Math.round(p * 100)}%<small>${buy ? '→ ' + fmtShort(out) + 'Ⓒ' : '→ ' + fmtShort(out) + '円'}</small></button>`;
    }).join('');
    setHtml($('#exBody'),
      `<div class="ex-hero"><small>今のレート</small><b>1Ⓒ ＝ ${fmt(Math.round(r))}円</b>` +
      `<span class="lst${chg >= 0 ? '' : ' dn'}">${chg >= 0 ? '+' : '−'}${Math.abs(chg).toFixed(1)}%（直近の推移）</span></div>` +
      `<svg class="spark ${chg >= 0 ? 'up' : 'down'}" viewBox="0 0 100 36" preserveAspectRatio="none"><polygon points="0,36 ${pts.join(' ')} 100,36"/><polyline points="${pts.join(' ')}"/></svg>` +
      `<div class="pf"><div><small>所持（円）</small><b>${fmtShort(yb)}円</b></div>` +
      `<div><small>所持（Ⓒ）</small><b>${fmtShort(cb)}Ⓒ</b></div>` +
      `<div><small>両替回数</small><b>${S.exchN}回</b></div></div>` +
      `<p class="iv-note">手数料は2%（社員の情報で0%になることも）。レートは毎秒少しずつ動き、ときどき大きく跳ねます。全体としては少しずつ上がっています。</p>` +
      `<div class="ex-sec"><h4>円 → Ⓒ で買う</h4><div class="ex-grid">${btns(true)}</div></div>` +
      `<div class="ex-sec"><h4>Ⓒ → 円 で売る</h4><div class="ex-grid">${btns(false)}</div></div>`);
  }
  $('#btnExch').addEventListener('click', () => { showPanel('exch'); renderExch(); });
  $('#citySeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) switchCity(b.dataset.c);
  });
  $('#exBody').addEventListener('click', (e) => {
    const b = e.target.closest('.ex-b');
    if (b && !b.disabled) exchange(b.dataset.act === 'buy', +b.dataset.p);
  });

  /* =====================================================
   * 社員（ベイ・シティ）
   *  ・能力は4つ：接客 / 技術 / 営業 / 経理（得意★・苦手▽）
   *  ・配置（店・営業部・経理部）で収入が変わる。店ごとに「向いている能力」が違う
   *  ・研修に出すと収入が止まるが、帰ると成長して好調になる
   *  ・面談で話を聞くと、やる気・絆・経営（企画・休暇・情報・退職）が変わる
   *  ・経営方針（成果主義 / ふつう / ホワイト）と社員旅行
   * ===================================================== */
  const SK = ['接客', '技術', '営業', '経理'];
  const SK_IC = ['🤝', '🔧', '📣', '🧮'];
  // 店ごとに求められる力 [接客, 技術, 営業, 経理]（合計1）
  const BAY_W = [
    [0.6, 0.3, 0.1, 0], [0.4, 0.5, 0.1, 0], [0.4, 0.4, 0.2, 0], [0.3, 0.2, 0.5, 0],
    [0.3, 0.5, 0.1, 0.1], [0.2, 0.4, 0.2, 0.2], [0.5, 0.1, 0.3, 0.1], [0.3, 0.1, 0.2, 0.4],
    [0.2, 0.4, 0.1, 0.3], [0.2, 0.2, 0.3, 0.3], [0.25, 0.25, 0.25, 0.25],
  ];
  // xp：能力ごとの伸びやすさ。up / down：やる気が上がる・下がる強さ
  const TRAITS = {
    serious: { n: 'まじめ',     ic: '📘', d: '何でもコツコツ。研修の吸収が早い',     xp: [1.2, 1.2, 1.2, 1.2], up: 1,   down: 1 },
    spirit:  { n: '負けず嫌い', ic: '🔥', d: '苦しくても折れにくい',                 xp: [1, 1, 1.1, 1],       up: 1,   down: 0.55 },
    cheery:  { n: 'お調子者',   ic: '🎈', d: '営業向き。気分の上下が大きい',         xp: [1.1, 0.9, 1.5, 0.9], up: 1.5, down: 1.5 },
    craft:   { n: '職人気質',   ic: '🛠️', d: '技術に一途。接客は少し苦手',           xp: [0.8, 1.5, 0.9, 1],   up: 1,   down: 1 },
    careful: { n: '慎重派',     ic: '🧐', d: '数字に強い。決断は遅め',               xp: [1, 1, 0.8, 1.5],     up: 1,   down: 1 },
    gentle:  { n: 'やさしい',   ic: '🌷', d: '人当たりが良く、接客が伸びる',         xp: [1.5, 0.9, 1, 0.9],   up: 1.2, down: 1.2 },
  };
  const TRAIT_KEYS = Object.keys(TRAITS);
  const SURNAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '松本', '井上', '木村'];
  const GIVENS = ['ハルト', 'ユイ', 'ソウタ', 'ミオ', 'レン', 'サクラ', 'ダイ', 'アオイ', 'ケンジ', 'ナナ', 'リク', 'ミサキ', 'タクミ', 'ヒナ', 'ショウ', 'カナ'];
  const EMP_ICONS = ['🧑‍🍳', '👩‍🍳', '👨‍💼', '👩‍💼', '🧑‍🔧', '👩‍🔧', '🧑‍💻', '👩‍🎤', '🧑‍✈️', '👩‍✈️', '🧑‍🎨', '👨‍🏫'];
  const TRAIN = [
    { id: 's', n: '基礎研修', ic: '📖', dur: 45,  pts: 3,  mood: 5 },
    { id: 'm', n: '集中研修', ic: '🏫', dur: 120, pts: 8,  mood: 8 },
    { id: 'l', n: '海外研修', ic: '✈️', dur: 300, pts: 22, mood: 20 },
  ];
  const POLICIES = {
    hard:   { n: '成果主義',   ic: '📈', mult: 1.15, drift: -0.035, d: '収入 +15%。ただしやる気が下がり続けます' },
    normal: { n: 'ふつう',     ic: '⚖️', mult: 1,    drift: 0,      d: '収入はそのまま。やる気は安定' },
    white:  { n: 'ホワイト経営', ic: '🌿', mult: 0.92, drift: 0.03,   d: '収入 −8%。やる気が少しずつ上がります' },
  };
  const TALK_CD = 40000;          // 面談の間隔（ミリ秒）
  const CAND_EVERY = 150000;      // 採用候補の入れ替え（ミリ秒）
  const LEAD_MULT = 1.1;          // リーダーがいる店の収入

  const empById = (id) => S.crew.find((e) => e.id === id);
  const working = (e) => !e.task && e.at !== -1;
  const crewAt = (i) => S.crew.filter((e) => !e.task && e.at === i);
  const staffAt = (i) => (isBay() ? crewAt(i).length : S.shops[i].staff);
  const shopCap = (i) => Math.min(12, 3 + Math.floor(S.shops[i].lv / 4));
  const crewCap = () => 6 + 2 * S.shops.filter((s) => s.open).length;
  const moodEmoji = (m) => (m >= 75 ? '😄' : m >= 50 ? '🙂' : m >= 30 ? '😐' : m >= 15 ? '😟' : '😫');
  const fitOf = (e, i) => { const w = BAY_W[i]; let a = 0; for (let k = 0; k < 4; k++) a += w[k] * e.sk[k]; return 0.5 + a / 10; };
  const moodMult = (e) => 0.6 + 0.7 * e.mood / 100;
  const bondMult = (e) => 1 + 0.02 * e.bond + (e.bond >= 5 ? 0.1 : 0);
  const lvMult = (e) => 1 + 0.05 * (e.lv - 1);
  const freshMult = (e) => (Date.now() < e.fresh ? 1.25 : 1);
  const expNeed = (lv) => 240 * Math.pow(1.5, lv - 1);
  const skNeed = (v) => 2 + v;
  // 1人ぶんの基本収入（Ⓒ/秒）。店の収入×適性×やる気×経験×絆×研修帰りの好調
  function empRate(e, i) {
    return SH[i].b * STAFF_RATE * S.shops[i].lv * mult() * fitOf(e, i) * moodMult(e) * lvMult(e) * bondMult(e) * freshMult(e);
  }
  function refRate() {
    let r = 0.6;
    S.shops.forEach((s, i) => { if (s.open) r = Math.max(r, SH[i].b * STAFF_RATE * s.lv * mult()); });
    return r;
  }
  function empWorth(e) {
    if (working(e) && typeof e.at === 'number') return empRate(e, e.at);
    let t = 0, n = 0;
    S.shops.forEach((s, i) => { if (s.open) { t += empRate(e, i); n++; } });
    return n ? t / n : refRate();
  }
  const policyMult = () => POLICIES[S.policy].mult;
  function salesPct() {
    let p = 0;
    S.crew.forEach((e) => { if (!e.task && e.at === 'sales') p += e.sk[2] * 0.8 * moodMult(e) * lvMult(e); });
    return Math.min(80, p);
  }
  const salesMult = () => 1 + salesPct() / 100;
  function costCut() {
    let p = 0;
    S.crew.forEach((e) => { if (!e.task && e.at === 'acct') p += e.sk[3] * 0.6 * moodMult(e) * lvMult(e); });
    return Math.min(45, p);
  }
  function buffMult(i) {
    const now = Date.now();
    let m = 1;
    S.buffs.forEach((b) => { if (b.endAt > now && (b.shop === i || b.shop === -1)) m *= b.mult; });
    return m;
  }
  function bayShopRate(i) {
    let sum = 0;
    const list = crewAt(i);
    if (!list.length) return 0;
    list.forEach((e) => { sum += empRate(e, i); });
    const lead = list.some((e) => e.leader) ? LEAD_MULT : 1;
    return sum * lead * buffMult(i) * policyMult() * salesMult();
  }
  function recruitBase() { return Math.ceil(Math.max(300, refRate() * 900)); }
  function recruitCost(c) {
    const q = (c.sk[0] + c.sk[1] + c.sk[2] + c.sk[3]) / 40;
    return Math.ceil(recruitBase() * Math.pow(1.3, S.crew.length) * (0.7 + 0.7 * q) * (1 + 0.2 * (c.pot - 1)) * (1 - costCut() / 100));
  }
  const rerollCost = () => Math.ceil(Math.max(100, refRate() * 40));
  const trainCost = (e, p) => Math.ceil(Math.max(refRate() * 20, empWorth(e) * p.dur * 0.8) * (e.disc ? 0.5 : 1));
  const feeNow = () => (Date.now() < S.feeFree ? 0 : FEE);

  /* ---------- 候補・採用 ---------- */
  function makeCand() {
    const trait = pick(TRAIT_KEYS);
    const idx = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    const sk = [0, 0, 0, 0];
    sk[idx[0]] = randInt(6, 9); sk[idx[1]] = randInt(1, 3); sk[idx[2]] = randInt(3, 6); sk[idx[3]] = randInt(3, 6);
    const bias = { gentle: [0, 1], craft: [1, 1], cheery: [2, 1], careful: [3, 1] }[trait];
    if (bias) sk[bias[0]] = Math.min(10, sk[bias[0]] + bias[1]);
    if (trait === 'craft') sk[0] = Math.max(1, sk[0] - 1);
    const r = Math.random();
    return {
      id: S.nextEmp++, name: pick(SURNAMES) + ' ' + pick(GIVENS), ic: pick(EMP_ICONS), trait, sk, xp: [0, 0, 0, 0],
      pot: r < 0.5 ? 1 : r < 0.85 ? 2 : 3, lv: 1, exp: 0, mood: 60, bond: 0, bondXp: 0,
      at: -1, task: null, fresh: 0, talkAt: 0, quitT: 0, leader: false, disc: false,
    };
  }
  function ensureCands(force) {
    if (force || S.cand.length < 3 || Date.now() > S.candAt) {
      S.cand = [makeCand(), makeCand(), makeCand()];
      S.candAt = Date.now() + CAND_EVERY;
    }
  }
  function bestShopFor(e) {
    let best = -1, bf = 0;
    S.shops.forEach((s, i) => { if (s.open && crewAt(i).length < shopCap(i)) { const f = fitOf(e, i); if (f > bf) { bf = f; best = i; } } });
    return best;
  }
  function hireCand(id) {
    const c = S.cand.find((x) => x.id === id);
    if (!c || S.crew.length >= crewCap()) return;
    const cost = recruitCost(c);
    if (S.money < cost) return;
    S.money -= cost;
    S.cand = S.cand.filter((x) => x.id !== id);
    const at = bestShopFor(c);
    c.at = at;
    S.crew.push(c);
    const msg = at >= 0 ? `${SH[at].s}に配置（適性${Math.round(fitOf(c, at) * 100)}%）` : '待機中（配置してください）';
    toast(c.ic, `${c.name}さんが入社！`, msg);
    chime([660, 880, 1100], 0.08);
    checkAch(); save(); render(); renderCrew(true);
  }

  /* ---------- 成長（能力・やる気・絆・経験） ---------- */
  function giveXp(e, k, pts) {
    const t = TRAITS[e.trait];
    let p = pts * t.xp[k] * (1 + 0.25 * (e.pot - 1));
    if (e.sk[k] >= 7) p *= 1.15; else if (e.sk[k] <= 3) p *= 0.8;
    e.xp[k] += p;
    const before = e.sk[k];
    while (e.sk[k] < 10 && e.xp[k] >= skNeed(e.sk[k])) { e.xp[k] -= skNeed(e.sk[k]); e.sk[k]++; }
    if (e.sk[k] >= 10) e.xp[k] = 0;
    return e.sk[k] - before;
  }
  function addMood(e, d) {
    const t = TRAITS[e.trait];
    e.mood = Math.max(0, Math.min(100, e.mood + d * (d > 0 ? t.up : t.down)));
  }
  function addBond(e, n) {
    if (e.bond >= 5) return;
    e.bondXp += n;
    while (e.bondXp >= 3 && e.bond < 5) {
      e.bondXp -= 3; e.bond++;
      toast('💖', `${e.name}さんとの絆が深まった`, '♥'.repeat(e.bond) + '♡'.repeat(5 - e.bond));
    }
    if (e.bond >= 5) e.bondXp = 0;
  }
  function addBuff(shop, m, sec, label) { S.buffs.push({ shop, mult: m, endAt: Date.now() + sec * 1000, label }); }
  function removeEmp(e) {
    S.crew = S.crew.filter((x) => x !== e);
    if (crSel === e.id) crSel = null;
  }

  // 1秒ごとの変化：やる気・経験。やる気が0のまま続くと退職する
  function tickCrew(dt) {
    if (!isBay() || !S.crew.length) return;
    const pol = POLICIES[S.policy];
    const quit = [];
    S.crew.forEach((e) => {
      const t = TRAITS[e.trait];
      if (!e.task) {
        let d = 0;
        if (e.at === -1) d = -0.01;
        else {
          if (typeof e.at === 'number') { const f = fitOf(e, e.at); if (f >= 1.05) d += 0.025 * t.up; else if (f < 0.85) d -= 0.03 * t.down; }
          d += pol.drift * (pol.drift > 0 ? t.up : t.down);
          e.exp += dt;
          const need = expNeed(e.lv);
          if (e.exp >= need && e.lv < 30) {
            e.exp -= need; e.lv++; addMood(e, 5);
            toast('⬆️', `${e.name}さんがLv${e.lv}に成長`, '収入が+5%ずつ増えます');
          }
        }
        e.mood = Math.max(0, Math.min(100, e.mood + d * dt));
        if (e.mood <= 0) e.quitT += dt; else e.quitT = Math.max(0, e.quitT - dt);
        if (e.quitT >= 90) quit.push(e);
      }
    });
    quit.forEach((e) => {
      removeEmp(e);
      toast('👋', `${e.name}さんが退職しました`, 'やる気が尽きてしまいました…');
    });
  }
  // 研修・休暇の終了をまとめて処理（留守中に終わった分も）
  function settleCrew() {
    const now = Date.now();
    S.buffs = S.buffs.filter((b) => b.endAt > now);
    S.crew.forEach((e) => {
      const t = e.task;
      if (!t || now < t.endAt) return;
      e.task = null;
      if (t.k === 'rest') {
        addMood(e, t.mood);
      } else if (t.k === 'train') {
        const old = e.sk[t.skill];
        const up = giveXp(e, t.skill, t.pts);
        addMood(e, t.mood);
        e.exp += t.dur * 0.5;
        e.fresh = now + (t.prog === 'l' ? 360000 : 180000);
        S.trainN++;
        toast('🎓', `${e.name}さんが研修から帰還`, up > 0 ? `${SK[t.skill]} ${old}→${e.sk[t.skill]}！ しばらく好調（収入×1.25）` : `${SK[t.skill]}の経験を積みました。しばらく好調（収入×1.25）`);
        chime([784, 988, 1319], 0.07);
      }
    });
  }
  function startRest(e, sec, moodGain) {
    e.task = { k: 'rest', endAt: Date.now() + sec * 1000, dur: sec, mood: moodGain };
  }
  function startTrain(e, p, k, free) {
    if (e.task) return false;
    const cost = free ? 0 : trainCost(e, p);
    if (S.money < cost) return false;
    S.money -= cost;
    e.task = { k: 'train', prog: p.id, skill: k, endAt: Date.now() + p.dur * 1000, dur: p.dur, pts: p.pts, mood: p.mood };
    if (!free) e.disc = false;
    return true;
  }

  /* ---------- 面談（社員の話を聞く） ---------- */
  const FLAVOR = {
    serious: ['最近、仕事のマニュアルを自分で作り直しているんです。', '毎朝、開店前に掃除をするのが日課です。', '休みの日も、つい店のことを考えてしまいます。'],
    spirit:  ['昨日のミスが悔しくて、夜に練習しました！', '誰にも負けたくないんです。社長にも！', 'きついほど燃えるタイプなんです。'],
    cheery:  ['聞いてくださいよ社長、お客さんと盛り上がっちゃって！', '今日は朝から絶好調です！ 何でもできそう！', '実はこっそり、新しいダジャレを考えてて…'],
    craft:   ['道具の手入れをしてると、時間を忘れるんですよね。', 'もう少しだけ、納得いくまで仕上げさせてください。', 'お客さんの顔より、手元の仕事が気になります…'],
    careful: ['先月の数字を見返したんですが、気になる点が三つ…', '急ぐより、確かめてから動きたいんです。', '為替のグラフを毎日つけているんです。'],
    gentle:  ['お客さんの子どもに、折り紙をあげたら喜んでくれて。', 'みんなが笑顔だと、私も嬉しいんです。', '社長こそ、ちゃんと休めてますか？'],
  };
  const here = (e) => (typeof e.at === 'number' && e.at >= 0 ? SH[e.at] : null);
  const TALKS = [
    { id: 'resign', w: 10, prio: true, ok: (e) => e.mood < 20 || e.quitT > 30,
      say: (e) => `社長…実は、辞めようかと思っています。最近、ここで頑張る意味が分からなくなって…`,
      ch: [
        ['昇給を約束する', (e) => { const c = Math.ceil(refRate() * 300); if (S.money >= c) { S.money -= c; e.mood = 70; e.quitT = 0; addBond(e, 2); return `昇給を約束した。${e.name}さんは涙ぐんで「頑張ります」と言った。（費用 ${fmt(c)}Ⓒ）`; } addMood(e, 10); return 'お金が足りず、気持ちだけ伝えた。少し持ち直したようだ。'; }],
        ['じっくり話し合う', (e) => { if (Math.random() < 0.6) { addMood(e, 35); e.quitT = 0; addBond(e, 1); return '本音を聞けた。「もう少し頑張ってみます」とのこと。'; } addMood(e, 10); return '迷っているようだ。もう少し気にかけよう。'; }],
        ['引き止めない', (e) => { removeEmp(e); return `${e.name}さんは静かに去っていった。`; }],
      ] },
    { id: 'idea', w: 3, ok: (e) => working(e) && here(e) && e.mood >= 35,
      say: (e) => `社長、${here(e).s}の新しい看板企画を思いつきました！ 聞いてもらえませんか？`,
      ch: [
        ['企画を採用する', (e) => { const c = Math.ceil(refRate() * 120); if (S.money < c) { addMood(e, -2); return 'お金が足りず、今回は見送りに…。'; } S.money -= c; addBuff(e.at, 1.5, 120, `${e.name}の企画`); addMood(e, 6); addBond(e, 1); return `企画を採用！ ${here(e).s}の収入が2分間 ×1.5 に。（費用 ${fmt(c)}Ⓒ）`; }],
        ['少し試してみて', (e) => { addBuff(e.at, 1.2, 90, `${e.name}の試作`); addMood(e, 2); return `試作が始まった。${here(e).s}の収入が90秒間 ×1.2 に。`; }],
        ['今は忙しい', (e) => { addMood(e, -5); return '「そうですか…」と少し肩を落とした。'; }],
      ] },
    { id: 'tired', w: 4, ok: (e) => !e.task && e.mood < 55,
      say: (e) => `社長…最近ちょっと疲れてしまって。集中が続かないんです。`,
      ch: [
        ['休暇を取らせる（1分）', (e) => { startRest(e, 60, 25); return `${e.name}さんは1分間の休暇へ。戻ったら元気になるはず。（その間は収入が止まります）`; }],
        ['励ます', (e) => { addMood(e, 8); addBond(e, 1); return '「ありがとうございます、頑張ります」と笑顔が戻った。'; }],
        ['踏ん張ってもらう', (e) => { addMood(e, S.policy === 'hard' ? -15 : -10); return '無言でうなずいたが、表情は晴れない。'; }],
      ] },
    { id: 'mismatch', w: 4, ok: (e) => working(e) && here(e) && fitOf(e, e.at) < 0.95,
      say: (e) => `${here(e).s}の仕事、正直あまり向いていない気がして…。得意なことを活かせる場所はありませんか？`,
      ch: [
        ['配置転換を考える', (e) => { addMood(e, 3); talkThen = 'place'; return '話し合いの結果、配置を見直すことになった。'; }],
        ['得意を伸ばす研修を約束', (e) => { addMood(e, 3); e.disc = true; return '次の研修は半額で受けさせると約束した。'; }],
        ['慣れれば大丈夫', (e) => { addMood(e, -6); return '「…はい」と答えたが、納得はしていない様子。'; }],
      ] },
    { id: 'wantTrain', w: 2, ok: (e) => !e.task,
      say: (e) => `社長、研修に行かせてもらえませんか？ もっと上手くなりたいんです。`,
      ch: [
        ['行っておいで（基礎研修は無料）', (e) => {
          let k = 0; e.sk.forEach((v, j) => { if (v > e.sk[k]) k = j; });
          if (startTrain(e, TRAIN[0], k, true)) { addMood(e, 8); return `${SK[k]}の基礎研修へ送り出した。（45秒・費用なし）`; }
          return '今は出せないようだ。'; }],
        ['また今度', (e) => { addMood(e, -3); return '「分かりました…」と少し残念そう。'; }],
      ] },
    { id: 'praise', w: 3, ok: (e) => working(e) && e.mood >= 40,
      say: (e) => `社長！ さっきお客さんに「ここのスタッフは最高」って褒めてもらえました！`,
      ch: [
        ['よくやった！', (e) => { addMood(e, 8); addBond(e, 1); return '「えへへ…」と照れている。'; }],
        ['臨時ボーナスを渡す', (e) => { const c = Math.ceil(refRate() * 60); if (S.money < c) { addMood(e, 3); return 'お金が足りず、言葉だけ贈った。'; } S.money -= c; addMood(e, 15); addBond(e, 1); if (here(e)) addBuff(e.at, 1.25, 60, `${e.name}のやる気`); return `ボーナスで大喜び！ 店が1分間 ×1.25 に。（費用 ${fmt(c)}Ⓒ）`; }],
      ] },
    { id: 'tip', w: 2, ok: (e) => !e.task && (e.trait === 'cheery' || e.trait === 'careful' || e.sk[2] >= 6),
      say: (e) => e.trait === 'careful' ? '取引先の帳簿を見て気づいたんですが、今は両替がお得な時期かもしれません。' : '仕入れ先で面白い噂を聞きました。両替の手数料を負けてくれる業者がいるそうです。',
      ch: [
        ['詳しく聞く', (e) => { S.feeFree = Date.now() + 120000; addMood(e, 2); return '情報をもとに交渉成功！ 2分間、両替の手数料が0%になった。'; }],
        ['聞き流す', () => '「そうですか」と話はそこで終わった。'],
      ] },
    { id: 'mentor', w: 2, ok: (e) => working(e) && e.lv >= 4 && typeof e.at === 'number' && e.at >= 0 && crewAt(e.at).length >= 2,
      say: (e) => `社長、後輩たちに自分の仕事を教えさせてください。みんなの力になりたいんです。`,
      ch: [
        ['任せる', (e) => { const mates = crewAt(e.at).filter((x) => x !== e); mates.forEach((x) => giveXp(x, randInt(0, 3), 2)); addMood(e, 5); e.exp += 120; addBond(e, 1); return `同じ店の${mates.length}人が少し成長した。`; }],
        ['自分の仕事を優先', (e) => { addMood(e, -3); return '「分かりました」とうなずいた。'; }],
      ] },
    { id: 'lead', w: 3, ok: (e) => e.bond >= 3 && !e.leader && e.lv >= 3 && working(e) && typeof e.at === 'number',
      say: (e) => `社長、もしよければ…この店のリーダーとして、みんなをまとめさせてください。`,
      ch: [
        ['リーダーに任命する', (e) => { crewAt(e.at).forEach((x) => { x.leader = false; }); e.leader = true; addMood(e, 15); addBond(e, 1); return `${e.name}さんがリーダーに！ ${here(e).s}の収入が +10% になった。`; }],
        ['もう少し様子を見る', (e) => { addMood(e, -2); return '「はい、頑張ります」と気を引き締めた。'; }],
      ] },
    { id: 'story', w: 4, ok: () => true,
      say: (e) => pick(FLAVOR[e.trait]),
      ch: [
        ['じっくり聞く', (e) => { addMood(e, 4); if (Math.random() < 0.5) addBond(e, 1); return '話せて気持ちが軽くなったようだ。'; }],
        ['手短に切り上げる', (e) => { addMood(e, -1); return '「あ、すみません、つい…」と仕事に戻った。'; }],
      ] },
  ];
  let talkEmp = null, talkEv = null, talkOpen = false, talkThen = '';

  function openTalk(e) {
    if (!isBay() || talkOpen) return;
    const left = e.talkAt - Date.now();
    if (left > 0) { toast('⏳', `${e.name}さんは今は忙しそう`, `あと${Math.ceil(left / 1000)}秒`); return; }
    const list = TALKS.filter((t) => t.ok(e));
    const prio = list.filter((t) => t.prio);
    const src = prio.length ? prio : list;
    let r = Math.random() * src.reduce((a, t) => a + t.w, 0), ev = src[0];
    for (const t of src) { r -= t.w; if (r <= 0) { ev = t; break; } }
    talkEmp = e; talkEv = ev; talkOpen = true; talkThen = '';
    e.talkAt = Date.now() + TALK_CD;
    $('#tkIc').textContent = e.ic;
    $('#tkName').textContent = e.name;
    $('#tkSub').textContent = `${TRAITS[e.trait].n} ・ Lv${e.lv} ・ やる気 ${moodEmoji(e.mood)}`;
    $('#tkSay').textContent = ev.say(e);
    $('#tkCh').innerHTML = ev.ch.map((c, k) => `<button class="btn ghost row tk-c" data-k="${k}">${c[0]}</button>`).join('');
    $('#talk').classList.add('show');
  }
  function closeTalk() {
    $('#talk').classList.remove('show');
    talkOpen = false;
    const then = talkThen, e = talkEmp;
    talkThen = ''; talkEmp = null; talkEv = null;
    if (then === 'place' && e && empById(e.id)) { crSel = e.id; crTab = 'list'; showPanel('crew'); }
    renderCrew(true);
  }
  $('#tkCh').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.id === 'tkOk') { closeTalk(); return; }
    if (!talkEv || !talkEmp) return;
    const res = talkEv.ch[+b.dataset.k][1](talkEmp);
    S.talkN++;
    $('#tkSay').textContent = res;
    $('#tkCh').innerHTML = '<button class="btn ok row" id="tkOk">OK</button>';
    checkAch(); save(); render();
  });

  /* ---------- 社員パネル ---------- */
  let crTab = 'list', crSel = null, crSkill = 0, lastCrewR = 0;
  const skillBars = (e, detail) => SK.map((n, k) => {
    const v = e.sk[k];
    const need = skNeed(v);
    return `<div class="sk${v >= 7 ? ' hi' : v <= 3 ? ' lo' : ''}"><span>${SK_IC[k]}${n}</span>` +
      `<i><b style="width:${v * 10}%"></b></i><em>${v}${v >= 7 ? '★' : v <= 3 ? '▽' : ''}</em>` +
      (detail ? `<u>${v >= 10 ? 'MAX' : `次まで ${Math.max(0, need - e.xp[k]).toFixed(1)}`}</u>` : '') + `</div>`;
  }).join('');
  function statusOf(e) {
    const now = Date.now();
    if (e.task) {
      const left = fmtTime(e.task.endAt - now);
      return e.task.k === 'train' ? `🎓 研修中（${SK[e.task.skill]}）残り ${left}` : `🏖️ 休暇中 残り ${left}`;
    }
    if (e.at === -1) return '💤 待機中（配置してください）';
    if (e.at === 'sales') return '📣 営業部';
    if (e.at === 'acct') return '🧮 経理部';
    return `📍 ${SH[e.at].n}`;
  }
  function earnText(e) {
    if (working(e) && typeof e.at === 'number') return `毎秒 +${fmt(empRate(e, e.at) * policyMult())}Ⓒ`;
    if (!e.task && e.at === 'sales') return `全店の収入 +${(e.sk[2] * 0.8 * moodMult(e) * lvMult(e)).toFixed(1)}%`;
    if (!e.task && e.at === 'acct') return `費用 −${(e.sk[3] * 0.6 * moodMult(e) * lvMult(e)).toFixed(1)}%`;
    return '収入なし';
  }
  const heartStr = (e) => '♥'.repeat(e.bond) + '♡'.repeat(5 - e.bond);
  const starStr = (p) => '★'.repeat(p) + '☆'.repeat(3 - p);
  const moodBar = (e) => `<div class="mood"><span>${moodEmoji(e.mood)} やる気</span><i><b class="${e.mood < 30 ? 'lowm' : ''}" style="width:${Math.round(e.mood)}%"></b></i><em>${Math.round(e.mood)}</em></div>`;

  function empCard(e) {
    const warn = e.quitT > 30 ? '<span class="warn-tag">退職を考えている…</span>' : e.mood < 25 ? '<span class="warn-tag">やる気が低い</span>' : '';
    return `<button class="emp" data-act="emp" data-id="${e.id}">` +
      `<div class="emp-h"><span class="emp-ic">${e.ic}</span><div><b>${e.name}${e.leader ? ' 🎖️' : ''}</b>` +
      `<small>${TRAITS[e.trait].ic}${TRAITS[e.trait].n} ・ Lv${e.lv} ・ ${heartStr(e)}</small></div>` +
      `<span class="emp-mood">${moodEmoji(e.mood)}</span></div>` +
      `<div class="emp-st">${statusOf(e)}<em>${earnText(e)}</em></div>` +
      `<div class="sks">${skillBars(e, false)}</div>${warn}</button>`;
  }
  function crewSummary() {
    const n = S.crew.length;
    const avg = n ? S.crew.reduce((a, e) => a + e.mood, 0) / n : 0;
    return `<div class="pf"><div><small>社員</small><b>${n}/${crewCap()}人</b></div>` +
      `<div><small>営業の効果</small><b class="pos">+${salesPct().toFixed(1)}%</b></div>` +
      `<div><small>経理の効果</small><b class="pos">費用 −${costCut().toFixed(1)}%</b></div></div>` +
      `<p class="iv-note">平均やる気 ${n ? moodEmoji(avg) + ' ' + Math.round(avg) : '—'} ・ 経営方針：${POLICIES[S.policy].ic}${POLICIES[S.policy].n}</p>`;
  }
  function listHtml() {
    if (!S.crew.length) return crewSummary() + '<p class="iv-note">まだ社員がいません。上の「採用」タブから、最初の仲間を迎えましょう。社員は一人ずつ得意・苦手が違います。</p>';
    return crewSummary() + '<div class="emp-list">' + S.crew.map(empCard).join('') + '</div>';
  }
  function hireHtml() {
    ensureCands(false);
    const full = S.crew.length >= crewCap();
    const left = fmtTime(S.candAt - Date.now());
    return `<p class="iv-note">候補は${left}後に入れ替わります。能力は入社後に研修で伸ばせます。社員数 ${S.crew.length}/${crewCap()}（店を開くと枠が増えます）</p>` +
      '<div class="emp-list">' + S.cand.map((c) => {
        const cost = recruitCost(c);
        const ok = S.money >= cost && !full;
        return `<div class="emp cand"><div class="emp-h"><span class="emp-ic">${c.ic}</span><div><b>${c.name}</b>` +
          `<small>${TRAITS[c.trait].ic}${TRAITS[c.trait].n} ・ 伸びしろ ${starStr(c.pot)}</small></div></div>` +
          `<p class="trait-d">${TRAITS[c.trait].d}</p><div class="sks">${skillBars(c, false)}</div>` +
          `<button class="btn ${ok ? 'ok' : 'ghost'} row" data-act="hire" data-id="${c.id}" ${ok ? '' : 'disabled'}>採用する（${fmt(cost)}Ⓒ）</button></div>`;
      }).join('') + '</div>' +
      `<button class="btn ghost row" data-act="reroll" ${S.money >= rerollCost() ? '' : 'disabled'}>🔄 候補を入れ替える（${fmt(rerollCost())}Ⓒ）</button>`;
  }
  function detailHtml(e) {
    const t = TRAITS[e.trait];
    const cd = Math.ceil((e.talkAt - Date.now()) / 1000);
    const tasked = !!e.task;
    const chips = [];
    S.shops.forEach((s, i) => {
      if (!s.open) return;
      const cur = !tasked && e.at === i || (tasked && e.at === i);
      const cnt = S.crew.filter((x) => x.at === i).length;
      const full = cnt >= shopCap(i) && e.at !== i;
      const f = Math.round(fitOf(e, i) * 100);
      const top = BAY_W[i].map((w, k) => [w, k]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => SK[x[1]]).join('・');
      chips.push(`<button class="pl${cur ? ' on' : ''}${f >= 110 ? ' good' : f < 90 ? ' bad' : ''}" data-act="place" data-at="${i}" ${full ? 'disabled' : ''}>` +
        `<span>${SH[i].i}</span><b>${SH[i].s}</b><small>適性 ${f}%</small><small>${cnt}/${shopCap(i)}人 ・ ${top}</small></button>`);
    });
    const salesN = S.crew.filter((x) => x.at === 'sales').length, acctN = S.crew.filter((x) => x.at === 'acct').length;
    chips.push(`<button class="pl${e.at === 'sales' ? ' on' : ''}" data-act="place" data-at="sales" ${salesN >= 4 && e.at !== 'sales' ? 'disabled' : ''}><span>📣</span><b>営業部</b><small>全店の収入 +${(e.sk[2] * 0.8).toFixed(1)}%</small><small>${salesN}/4人 ・ 営業</small></button>`);
    chips.push(`<button class="pl${e.at === 'acct' ? ' on' : ''}" data-act="place" data-at="acct" ${acctN >= 4 && e.at !== 'acct' ? 'disabled' : ''}><span>🧮</span><b>経理部</b><small>費用 −${(e.sk[3] * 0.6).toFixed(1)}%</small><small>${acctN}/4人 ・ 経理</small></button>`);
    chips.push(`<button class="pl${e.at === -1 ? ' on' : ''}" data-act="place" data-at="-1"><span>💤</span><b>待機</b><small>仕事なし</small></button>`);
    const prog = TRAIN.map((p) => {
      const c = trainCost(e, p);
      const ok = !tasked && S.money >= c;
      return `<button class="prog" data-act="train" data-p="${p.id}" ${ok ? '' : 'disabled'}><span>${p.ic}</span><b>${p.n}</b><small>${p.dur >= 60 ? Math.round(p.dur / 60) + '分' : p.dur + '秒'} ・ ${fmt(c)}Ⓒ</small><small>${SK[crSkill]} +${p.pts}pt</small></button>`;
    }).join('');
    const skSel = SK.map((n, k) => `<button class="${crSkill === k ? 'on' : ''}" data-act="tskill" data-k="${k}">${SK_IC[k]}${n}</button>`).join('');
    const expP = e.lv >= 30 ? 100 : Math.min(100, e.exp / expNeed(e.lv) * 100);
    return `<div class="emp big"><div class="emp-h"><span class="emp-ic">${e.ic}</span><div><b>${e.name}${e.leader ? ' 🎖️リーダー' : ''}</b>` +
      `<small>${t.ic}${t.n} ・ 伸びしろ ${starStr(e.pot)}</small></div><span class="emp-mood">${moodEmoji(e.mood)}</span></div>` +
      `<p class="trait-d">${t.d}</p>` +
      `<div class="emp-st">${statusOf(e)}<em>${earnText(e)}</em></div>` +
      (Date.now() < e.fresh ? '<p class="fresh">✨ 研修帰りで好調（収入 ×1.25）</p>' : '') +
      (e.quitT > 30 ? '<p class="warn-line">⚠ 退職を考えているようです。話を聞いてあげてください。</p>' : '') +
      moodBar(e) +
      `<div class="mood"><span>⭐ Lv${e.lv}</span><i><b class="exp" style="width:${expP.toFixed(0)}%"></b></i><em>収入+${(e.lv - 1) * 5}%</em></div>` +
      `<div class="mood"><span>${heartStr(e)}</span><i><b class="bd" style="width:${e.bond * 20 + e.bondXp / 3 * 20}%"></b></i><em>絆 収入+${e.bond * 2 + (e.bond >= 5 ? 10 : 0)}%</em></div>` +
      `<div class="sks">${skillBars(e, true)}</div></div>` +
      `<div class="act-row"><button class="btn ok" data-act="talk">💬 話を聞く${cd > 0 ? `<small>あと${cd}秒</small>` : ''}</button>` +
      `<button class="btn ghost" data-act="rest" ${tasked ? 'disabled' : ''}>🏖️ 休ませる<small>1分・やる気+25</small></button>` +
      (e.lv >= 3 && typeof e.at === 'number' && e.at >= 0 ? `<button class="btn ghost" data-act="leader">${e.leader ? '🎖️ 解任' : '🎖️ リーダーに'}<small>店の収入+10%</small></button>` : '') + '</div>' +
      `<h4 class="ex-h">📍 配置を変える <small>適性＝その店が求める能力との相性</small></h4><div class="pl-grid">${chips.join('')}</div>` +
      `<h4 class="ex-h">🎓 研修に出す <small>出ている間は収入が止まり、帰ると成長して好調に</small></h4>` +
      `<div class="seg tsk">${skSel}</div><div class="prog-grid">${prog}</div>` +
      (e.disc ? '<p class="fresh">🏷️ 次の研修は半額</p>' : '') +
      `<button class="btn ghost row fire" data-act="fire">退職してもらう</button>`;
  }
  function policyHtml() {
    const now = Date.now();
    const buffs = S.buffs.filter((b) => b.endAt > now);
    const tripCost = Math.ceil(S.crew.reduce((a, e) => a + empWorth(e) * 90 * 0.5, 0) + refRate() * 100);
    return crewSummary() +
      '<h4 class="ex-h">🧭 経営方針</h4>' +
      Object.keys(POLICIES).map((k) => {
        const p = POLICIES[k];
        return `<button class="pol${S.policy === k ? ' on' : ''}" data-act="policy" data-p="${k}"><span>${p.ic}</span><div><b>${p.n}</b><small>${p.d}</small></div></button>`;
      }).join('') +
      '<h4 class="ex-h">🎉 社員旅行</h4>' +
      `<p class="iv-note">全員が90秒お休みして、やる気が大きく上がり絆も深まります。（その間、収入は止まります）</p>` +
      `<button class="btn ok row" data-act="trip" ${S.crew.length && S.money >= tripCost ? '' : 'disabled'}>社員旅行に行く（${fmt(tripCost)}Ⓒ）</button>` +
      '<h4 class="ex-h">✨ いまの経営バフ</h4>' +
      (buffs.length ? '<div class="buffs">' + buffs.map((b) => `<div><b>${b.shop >= 0 ? SH[b.shop].i + ' ' : '🌐 '}${b.label}</b><span>×${b.mult} ・ 残り ${fmtTime(b.endAt - now)}</span></div>`).join('') + '</div>' : '<p class="iv-note">いまはありません。面談で社員の企画を採用すると付きます。</p>') +
      (now < S.feeFree ? `<p class="fresh">💱 両替手数料 0%（残り ${fmtTime(S.feeFree - now)}）</p>` : '');
  }
  function renderCrew(force) {
    if (panel !== 'crew') return;
    const t = performance.now();
    if (!force && t - lastCrewR < 350) return;
    lastCrewR = t;
    const e = crSel ? empById(crSel) : null;
    if (crSel && !e) crSel = null;
    $('#crBack').hidden = !crSel;
    $('#crTabs').hidden = !!crSel;
    $('#crTitle').textContent = crSel ? `${e.name}` : '社員';
    $('#crSub').textContent = crSel ? '配置・研修・面談' : '一人ひとりの得意を活かそう';
    $('#crTabs').querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.t === crTab));
    const html = crSel ? detailHtml(e) : crTab === 'list' ? listHtml() : crTab === 'hire' ? hireHtml() : policyHtml();
    setHtml($('#crBody'), html);
  }
  function openCrew() {
    if (!isBay()) return;
    ensureCands(false);
    showPanel('crew');
    renderCrew(true);
  }
  $('#btnCrew').addEventListener('click', () => { crSel = null; openCrew(); });
  $('#crBack').addEventListener('click', () => { crSel = null; renderCrew(true); });
  $('#crTabs').addEventListener('click', (ev) => {
    const b = ev.target.closest('.tab');
    if (!b) return;
    crTab = b.dataset.t; crSel = null; renderCrew(true);
  });
  $('#crBody').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act;
    const e = crSel ? empById(crSel) : null;
    if (a === 'emp') { crSel = +b.dataset.id; }
    else if (a === 'hire') { hireCand(+b.dataset.id); return; }
    else if (a === 'reroll') { const c = rerollCost(); if (S.money >= c) { S.money -= c; ensureCands(true); } }
    else if (a === 'tskill') { crSkill = +b.dataset.k; }
    else if (a === 'policy') { S.policy = b.dataset.p; toast(POLICIES[S.policy].ic, `経営方針：${POLICIES[S.policy].n}`, POLICIES[S.policy].d); }
    else if (a === 'trip') {
      const cost = Math.ceil(S.crew.reduce((x, m) => x + empWorth(m) * 90 * 0.5, 0) + refRate() * 100);
      if (S.money >= cost) {
        S.money -= cost;
        S.crew.forEach((m) => { if (!m.task) { startRest(m, 90, 30); addBond(m, 1); } });
        toast('🎉', '社員旅行へ出発！', '90秒後に、みんな元気に帰ってきます');
        chime([660, 880, 1100, 1320], 0.08);
      }
    }
    else if (e) {
      if (a === 'place') {
        const raw = b.dataset.at;
        const to = raw === 'sales' || raw === 'acct' ? raw : +raw;
        if (to !== e.at) {
          if (typeof to === 'number' && to >= 0 && typeof e.at === 'number' && e.at >= 0) { const d = fitOf(e, to) - fitOf(e, e.at); if (d > 0.1) addMood(e, 3); else if (d < -0.1) addMood(e, -3); }
          e.at = to; e.leader = false;
        }
      }
      else if (a === 'train') {
        const p = TRAIN.find((x) => x.id === b.dataset.p);
        if (p && startTrain(e, p, crSkill, false)) { toast(p.ic, `${e.name}さんが${p.n}へ`, `${SK[crSkill]}を伸ばしに出発（収入は一時停止）`); beep(600, 0.1, 'triangle', 0.05); }
      }
      else if (a === 'rest') { if (!e.task) startRest(e, 60, 25); }
      else if (a === 'leader') {
        if (e.leader) e.leader = false;
        else { crewAt(e.at).forEach((x) => { x.leader = false; }); e.leader = true; addBond(e, 0.5); }
      }
      else if (a === 'talk') { openTalk(e); return; }
      else if (a === 'fire') {
        modal('退職してもらう', `${e.name}さんに退職してもらいます。育てた能力は戻りません。よろしいですか？`,
          { ok: 'お願いする', cancel: 'やめる', cb: (ok) => { if (ok && empById(e.id)) { removeEmp(e); save(); render(); renderCrew(true); } } });
        return;
      }
    }
    save(); render(); renderCrew(true);
  });

  /* ---------- 株式市場 ---------- */
  let newsLog = [];
  let stocksBuilt = false;
  let ivBuilt = false;
  let stockAcc = 0;
  let stkRange = 's';     // 's' 短期 / 'l' 長期
  let divPending = 0;

  function gauss() {
    const u = 1 - Math.random(), v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  // 配当：DIV_EVERY 秒ごとに、持ち株の評価額の一部がもらえる
  function payDividends() {
    let tot = 0;
    S.stocks.forEach((st, k) => {
      const r = STOCK_DEFS[k].div;
      if (r > 0 && st.n > 0) tot += st.n * st.price * r;
    });
    if (tot >= 1) {
      addYen(tot);
      S.divTotal += tot;
      divPending += tot;
    }
  }
  // 1秒ぶんの値動き。「成長する基準価格」に引き戻されるので、長期的には上がる。
  // ときどき大きなニュースで急騰・急落する（好材料のほうがやや多い）
  function tickStocks(withNews) {
    S.stockT++;
    S.stocks.forEach((st, k) => {
      const d = STOCK_DEFS[k];
      const anchor = d.base * Math.exp(d.g * S.stockT);
      let ret = d.vol * gauss() + d.g - PULL * Math.log(st.price / anchor);
      if (withNews !== false && Math.random() < NEWS_CHANCE) {
        const up = Math.random() < NEWS_UP;
        const jump = (up ? 1 : -1) * (0.12 + Math.random() * 0.2);
        ret += jump;
        newsLog.unshift(`📰 ${d.name}が${up ? '急騰' : '急落'}（${up ? '+' : '−'}${Math.round(Math.abs(jump) * 100)}%）`);
        newsLog = newsLog.slice(0, 5);
      }
      st.price = Math.max(10, st.price * Math.exp(ret));
      st.hist.push(st.price);
      if (st.hist.length > HIST_LEN) st.hist.shift();
      if (S.stockT % LONG_EVERY === 0) {
        st.lh.push(st.price);
        if (st.lh.length > LONG_LEN) st.lh.shift();
      }
    });
    if (S.stockT % DIV_EVERY === 0) payDividends();
  }
  function buyStock(k, pct) {
    const st = S.stocks[k];
    const n = Math.floor(yen() * pct / st.price);
    if (n < 1) return;
    const cost = n * st.price;
    addYen(-cost);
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
    addYen(got);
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
      '<div class="sec-row"><h4 class="sec">株式市場 <small>値動きは荒くても、長い目で見ると右肩上がり</small></h4>' +
      '<div class="seg mini" id="stRange"><button data-r="s" class="on">短期</button><button data-r="l">長期</button></div></div>' +
      '<div id="stSum"></div><div class="alloc" id="stAlloc"></div>' +
      '<div class="news" id="stNews"></div>' +
      STOCK_DEFS.map((d, k) =>
        `<div class="stk" data-k="${k}">` +
        `<div class="stk-h"><div><b>${d.name}</b><small>${d.sector}${d.div > 0 ? ` ・ 配当 ${(d.div * 100).toFixed(2)}%/${DIV_EVERY}秒` : ' ・ 無配'}</small><br><span class="lst"></span></div>` +
        `<div class="stk-px"><b class="px"></b><span class="chg"></span></div></div>` +
        `<svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none"><polygon points=""/><polyline points=""/></svg>` +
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
    $('#stRange').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      stkRange = b.dataset.r;
      $('#stRange').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      renderStocks();
    });
  }
  const STOCK_COLORS = ['#e8b25a', '#8fd08f', '#7fb6ec', '#e89ab8', '#b9a7ea'];
  function renderStocks() {
    if (!stocksBuilt) return;
    let mv = 0, cost = 0;
    S.stocks.forEach((st) => { mv += st.n * st.price; cost += st.n * st.avg; });
    const upl = mv - cost;
    setHtml($('#stSum'),
      `<div class="pf"><div><small>株の評価額</small><b>${fmt(Math.round(mv))}円</b></div>` +
      `<div><small>含み損益</small><b class="${upl >= 0 ? 'pos' : 'neg'}">${signed(upl, true)}円</b></div>` +
      `<div><small>配当の累計</small><b class="pos">+${fmt(S.divTotal)}円</b></div></div>`);
    const allocHtml = mv > 0
      ? S.stocks.map((st, k) => st.n > 0
          ? `<i title="${STOCK_DEFS[k].name}" style="width:${(st.n * st.price / mv * 100).toFixed(1)}%;background:${STOCK_COLORS[k]}"></i>`
          : '').join('')
      : '<span class="mute">まだ株を持っていません</span>';
    setHtml($('#stAlloc'), allocHtml);

    S.stocks.forEach((st, k) => {
      const card = document.querySelector(`#ivStocks .stk[data-k="${k}"]`);
      if (!card) return;
      const d = STOCK_DEFS[k];
      const arr = (stkRange === 'l' && st.lh.length >= 2) ? st.lh.concat([st.price]) : st.hist;
      const first = arr[0] || st.price;
      const chg = (st.price - first) / first * 100;
      const up = chg >= 0;
      card.querySelector('.px').textContent = fmt(Math.round(st.price)) + '円';
      const c = card.querySelector('.chg');
      c.textContent = (up ? '+' : '−') + Math.abs(chg).toFixed(1) + '%';
      c.className = 'chg ' + (up ? 'pos' : 'neg');
      const life = (st.price / d.base - 1) * 100;
      const ls = card.querySelector('.lst');
      ls.textContent = `上場来 ${life >= 0 ? '+' : '−'}${Math.abs(life).toFixed(0)}%`;
      ls.className = 'lst' + (life >= 0 ? '' : ' dn');
      const svg = card.querySelector('.spark');
      svg.classList.toggle('up', up);
      svg.classList.toggle('down', !up);
      const mn = Math.min(...arr), mx = Math.max(...arr), span = (mx - mn) || 1;
      const pts = arr.map((v, j) => {
        const x = arr.length > 1 ? (j / (arr.length - 1)) * 100 : 50;
        const y = 33 - ((v - mn) / span) * 30;
        return x.toFixed(1) + ',' + y.toFixed(1);
      });
      card.querySelector('polyline').setAttribute('points', pts.join(' '));
      card.querySelector('polygon').setAttribute('points', '0,36 ' + pts.join(' ') + ' 100,36');

      const own = card.querySelector('.own');
      if (st.n > 0) {
        const val = st.n * st.price;
        const pl = (st.price - st.avg) * st.n;
        const pct = st.avg > 0 ? (st.price - st.avg) / st.avg * 100 : 0;
        const cls = pl >= 0 ? 'pos' : 'neg';
        const sign = pl >= 0 ? '+' : '−';
        const x = Math.min(50, Math.abs(pct) / 2);   // 損益バーは±100%で振り切れる
        const bar = pl >= 0
          ? `left:50%;width:${x.toFixed(1)}%`
          : `left:${(50 - x).toFixed(1)}%;width:${x.toFixed(1)}%`;
        setHtml(own,
          `<div class="hold">` +
          `<div><small>保有</small><b>${fmt(st.n)}株</b></div>` +
          `<div><small>平均取得</small><b>${fmt(Math.round(st.avg))}円</b></div>` +
          `<div><small>評価額</small><b>${fmt(Math.round(val))}円</b></div>` +
          `</div>` +
          `<div class="plline"><span class="${cls}">含み損益 ${sign}${fmt(Math.round(Math.abs(pl)))}円（${sign}${Math.abs(pct).toFixed(1)}%）</span></div>` +
          `<div class="plbar"><i class="${cls === 'pos' ? 'gain' : 'loss'}" style="${bar}"></i></div>`);
      } else {
        setHtml(own, '<span class="mute">保有なし。下のボタンで買えます</span>');
      }

      const bb = card.querySelectorAll('.sb');
      [0.1, 0.5].forEach((p, j) => {
        const n = Math.floor(yen() * p / st.price);
        bb[j].textContent = `買 ${p * 100}%（${fmt(n)}株）`;
        bb[j].disabled = n < 1;
      });
      const sellHalf = Math.floor(st.n * 0.5);
      bb[2].textContent = `売 半分（${fmt(sellHalf)}株）`;
      bb[2].disabled = sellHalf < 1;
      bb[3].textContent = `全売却（${fmt(st.n)}株）`;
      bb[3].disabled = st.n < 1;
    });
    setHtml($('#stNews'), newsLog.length ? newsLog.map((t) => `<div>${t}</div>`).join('') : '<div class="mute">ニュースはまだありません</div>');
  }

  function openInvest() {
    showPanel('invest');
    if (!ivBuilt) buildInvest();
    if (!stocksBuilt) buildStocks();
    renderInvest();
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
      b.addEventListener('click', () => invest(DEAL_PITCH[+b.dataset.k], +b.dataset.p));
    });
  }
  function renderInvest() {
    if (panel !== 'invest') return;
    renderStocks();
    if (!ivBuilt) return;
    const full = S.inv.length >= MAX_DEALS;
    document.querySelectorAll('.iv-amt').forEach((b) => {
      const pc = +b.dataset.p;
      const amt = Math.floor(yen() * pc);
      b.textContent = `${Math.round(pc * 100)}%（${fmt(amt)}円）`;
      b.disabled = amt < INVEST_MIN || full;
    });
    const note = $('#ivBody .iv-note');
    if (note) note.textContent = full
      ? `運用は最大${MAX_DEALS}件までです。結果が出るまでお待ちください。`
      : `いつでも運用できます（いま${S.inv.length}件 / 最大${MAX_DEALS}件）。結果は運用が終わるまでわかりません。`;
  }
  $('#ivOpen').addEventListener('click', openInvest);
  $('#ivTabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    $('#ivTabs').querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === b));
    $('#ivStocks').hidden = b.dataset.t !== 'stocks';
    $('#ivBody').hidden = b.dataset.t !== 'deals';
  });

  function checkOffer() {
    if (pendingDeal || $('#deal').classList.contains('show')) return;
    if (!S.tut || modalOpen || modalQ.length) return;
    if (yen() < OFFER_MIN_MONEY || S.inv.length >= MAX_DEALS) return;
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
      addYen(back);
      S.invPL += diff;
      const title = d.mult >= 2 ? '大成功！' : d.mult >= 1 ? '運用成功' : d.mult > 0 ? '運用失敗…' : '全額損失…';
      modal(title,
        `<b>${d.name}</b>：${d.label}<br>` +
        `投資 ${fmt(d.amt)}円 → 戻り ${fmt(back)}円<br>` +
        `差引 <b class="${diff >= 0 ? 'pos' : 'neg'}">${signed(diff)}円</b>`);
      if (diff >= 0) { chime([660, 990], 0.1); if (d.mult >= 2) confetti(false); } else beep(220, 0.25, 'triangle', 0.05);
    });
    save();
  }

  function renderInv() {
    $('#ivSub').textContent = S.inv.length ? `運用中 ${S.inv.length}件 ・ タップで一覧` : 'いつでも投資できます';
    const html = S.inv.map((d) => {
      const total = DEAL_TIERS[d.tier].dur * 1000;
      const left = Math.max(0, d.endAt - Date.now());
      const pct = (100 * (1 - left / total)).toFixed(1);
      return `<div class="deal-row"><span class="dn">💼 ${d.name}</span>` +
        `<span class="dt">${fmtTime(left)}</span>` +
        `<div class="dbar"><i style="width:${pct}%"></i></div>` +
        `<span class="da">${fmt(d.amt)}円</span></div>`;
    }).join('');
    setHtml($('#ivList'), html);
  }

  /* =====================================================
   * ミニゲーム（暇つぶし・一攫千金）
   * 賭け金は所持金の一部。少し勝ちやすい設定（期待値はおよそ1.05倍）
   * ===================================================== */
  const GM_LIST = [
    { id: 'slot',    ic: '🎰', name: 'スロット',       desc: '3つの絵柄を揃えよう。7が3つで最大×100！', tag: '最大×100' },
    { id: 'scratch', ic: '🎟️', name: 'スクラッチ',     desc: '9マスをめくって、同じ絵柄を3つ揃えよう。', tag: '最大×100' },
    { id: 'timing',  ic: '🎯', name: 'ドンピシャ停止', desc: '動く印を、中央のど真ん中で止めよう。',       tag: '最大×30' },
    { id: 'high',    ic: '🃏', name: 'ハイ＆ロー',     desc: '次の数字が高いか低いかを当てて、連勝で増やそう。', tag: '連勝で大きく' },
  ];
  const BET_PCTS = [0.01, 0.05, 0.2];
  const SLOT_SYMS = ['7️⃣', '💎', '🔔', '🍋', '🍒'];
  // 当たりやすさ：何かしら戻る確率は約35%（以前は約20%）。期待値は約1.05倍
  const SLOT_TABLE = [
    { p: 0.003, m: 100, name: '7が3つ！ 大当たり' },
    { p: 0.007, m: 25,  name: '💎が3つ！' },
    { p: 0.02,  m: 8,   name: '🔔が3つ！' },
    { p: 0.04,  m: 4,   name: '🍋が3つ！' },
    { p: 0.08,  m: 2,   name: '🍒が3つ！' },
    { p: 0.20,  m: 0.5, name: '🍒が2つ（半額）' },
  ];
  // 期待値は約1.03倍。9マスのうち3つ揃えばOK
  const SCR_TABLE = [
    { p: 0.004, m: 100, sym: '💎', name: '💎が3つ！ 大当たり' },
    { p: 0.06,  m: 5,   sym: '🍀', name: '🍀が3つ揃った！' },
    { p: 0.22,  m: 1.5, sym: '🪙', name: '🪙が3つ揃った' },
  ];
  const SCR_LOSE = ['🍎', '⭐', '🌙', '🔥', '🎲'];
  // ドンピシャ停止：ゾーンを広げ、印の動きもゆっくりに
  const TIM_SPEED = 1.1;
  const TIM_ZONES = [[1, 30, 'ドンピシャ！ ×30'], [4, 4, 'ほぼ中央 ×4'], [12, 1.5, 'まずまず ×1.5']];
  // ハイ＆ロー：次のカードは今のカード以外の12枚から等しく出る（同じ数字は出ない）
  // 倍率は「1.02 ÷ 勝つ確率」。どの数字からでも1手の期待値が約1.02倍になる
  const HL_EDGE = 1.02;
  const cardLabel = (n) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[n] || String(n));

  let gm = null;          // 進行中の1回ぶん
  let gmId = '';          // 開いているゲーム
  let gmSel = 0.05;       // 賭けの割合
  let gmRaf = 0;
  const gmOpen = () => panel === 'games';

  const pickSym = pick;
  const betNow = () => Math.max(INVEST_MIN, Math.floor(S.money * gmSel));
  const later = (fn, ms) => setTimeout(fn, ms);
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
    if (v) v.textContent = fmt(betNow()) + U();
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
      `<p class="gm-best">これまでの最高配当：<b>${fmt(S.miniBest)}${U()}</b></p>` +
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
    let area = '';
    if (id === 'slot') {
      area = `<div class="reels" id="reels"><span class="reel" id="rl0">${SLOT_SYMS[0]}</span><span class="reel" id="rl1">${SLOT_SYMS[0]}</span><span class="reel" id="rl2">${SLOT_SYMS[0]}</span></div>` +
        `<div class="paytable">${SLOT_TABLE.map((t) => `<div><span>${t.name}</span><b>×${t.m}</b></div>`).join('')}</div>`;
    } else if (id === 'scratch') {
      area = `<div class="scr" id="scrGrid" hidden>${Array.from({ length: 9 }, (_, i) =>
        `<button class="sc" data-act="scr" data-i="${i}"><span class="sc-face">？</span><span class="sc-sym"></span></button>`).join('')}</div>` +
        `<button class="btn ghost row ctl" id="scrAll" data-act="scr-all" hidden>全部めくる</button>`;
    } else if (id === 'timing') {
      area = `<div class="tbar" id="tbar" hidden data-act="stop"><div class="tz good"></div><div class="tz great"></div><div class="tz perfect"></div><div class="tmark" id="tmark"></div></div>` +
        `<div class="tlegend" id="tlegend"><span><i style="background:#fbe7a6"></i>まずまず ×1.5</span><span><i style="background:#f6b77a"></i>ほぼ中央 ×4</span><span><i style="background:#f08a2c"></i>ど真ん中 ×30</span></div>` +
        `<button class="btn ok row ctl" id="tStop" data-act="stop" hidden>止める！</button>`;
    } else if (id === 'high') {
      area = `<div class="hcard" id="hCard" hidden>?</div><div class="hinfo" id="hInfo" hidden></div>` +
        `<div class="ctl-row" id="hCtl" hidden>` +
        `<button class="btn ok" data-act="hi" data-h="1">高い ▲</button>` +
        `<button class="btn ok" data-act="hi" data-h="0">低い ▼</button>` +
        `<button class="btn ghost" data-act="cash">回収</button></div>`;
    }
    $('#gmBody').innerHTML =
      betBarHtml() +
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
    if (ret > g.bet) S.miniWins++;
    if (ret > S.miniBest) S.miniBest = ret;
    save();
    if (gm === g) {
      gmMsg(text + (ret > g.bet ? `　+${fmt(ret - g.bet)}${U()}` : ret > 0 ? '　賭け金が戻りました' : ''));
      setPlay('もう一度遊ぶ', false);
      // ピタ止めは金の演出を見せたまま次の挑戦へ行けるように、バーは隠さない
      showCtl(g.id === 'timing' ? ['tStop', 'scrAll', 'hCtl', 'hCard', 'hInfo'] : ['tStop', 'scrAll', 'hCtl', 'hCard', 'hInfo', 'tbar'], false);
      refreshBet();
    }
    if (ret > g.bet) {
      chime(ret >= g.bet * 5 ? [784, 1047, 1319, 1568] : [784, 1047], 0.08);
      if (ret >= g.bet * 3) { burst(innerWidth / 2, innerHeight * 0.4, ['🪙', '✨', '⭐', '💛'], 12, 120); }
    }
    if (ret >= g.bet * 20) {
      confetti(true);
      // ピタ止めは連続で挑戦できるよう、モーダルで止めずにトーストで知らせる
      if (g.id === 'timing') toast('🎯', '大当たり！', `${text}　払い戻し ${fmt(ret)}${U()}`);
      else modal('大当たり！', `${text}<br>払い戻し <b>${fmt(ret)}${U()}</b>`);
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
  const slotIsWin = (a) => (a[0] === a[1] && a[1] === a[2]) || a.filter((x) => x === '🍒').length === 2;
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
    $('#reels').classList.remove('win');
    document.querySelectorAll('.reel').forEach((r) => r.classList.add('spin'));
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
        if (el) { el.textContent = fin[i]; el.classList.remove('spin'); }
        beep(500 + i * 120, 0.07, 'square', 0.03);
      }, 900 + i * 350);
    }
    later(() => {
      clearInterval(iv);
      const rs = $('#reels');
      if (k >= 0 && rs && SLOT_TABLE[k].m >= 1) rs.classList.add('win');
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
    beep(600 + g.opened * 40, 0.05, 'triangle', 0.03);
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
      const ph = (sec * TIM_SPEED) % 2;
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
    for (const z of TIM_ZONES) {
      if (d <= z[0]) { m = z[1]; text = z[2]; break; }
    }
    // 演出は画面側で続けて再生し、精算はすぐ行う（次の挑戦をすぐ始められるように）
    if (m > 0) timWin(m);
    settle(g, g.bet * m, text);
  }

  // ピタ止め成功時の演出（倍率が高いほど派手に）
  // 戻り値：演出の長さ（ms）。精算はこの後に行う
  function timWin(m) {
    const tier = m >= 30 ? 2 : m >= 4 ? 1 : 0;
    const bar = $('#tbar');
    const layer = $('#fx');
    const T = tier === 2 ? 2800 : tier === 1 ? 1500 : 900;
    if (bar) {
      bar.classList.remove('twin');
      void bar.offsetWidth;          // アニメーションを毎回最初から
      bar.classList.add('twin');
      setTimeout(() => bar.classList.remove('twin'), T);
    }
    // 画面全体の金色フラッシュ（×30は二回）
    const flashes = tier === 2 ? 2 : 1;
    for (let k = 0; k < flashes; k++) {
      setTimeout(() => {
        const fl = document.createElement('div');
        fl.className = 'tflash';
        fl.style.setProperty('--a', tier === 2 ? '0.95' : tier === 1 ? '0.6' : '0.35');
        layer.appendChild(fl);
        setTimeout(() => fl.remove(), 1000);
      }, k * 700);
    }
    // ×30：光線と衝撃リング
    if (tier === 2) {
      const rays = document.createElement('div');
      rays.className = 'trays';
      layer.appendChild(rays);
      setTimeout(() => rays.remove(), 2000);
      [0, 350, 700].forEach((d) => setTimeout(() => {
        const r = document.createElement('div');
        r.className = 'tring';
        layer.appendChild(r);
        setTimeout(() => r.remove(), 1000);
      }, d));
      const sub = document.createElement('div');
      sub.className = 'tsub';
      sub.textContent = 'ドンピシャ！！';
      layer.appendChild(sub);
      setTimeout(() => sub.remove(), 2200);
    }
    // 倍率のドーン表示
    const big = document.createElement('div');
    big.className = 'tbig t' + tier;
    big.textContent = `×${m}`;
    layer.appendChild(big);
    setTimeout(() => big.remove(), T);
    const items = ['🪙', '✨', '⭐', '💛', '🎉', '💰', '🌟'];
    if (tier === 2) {
      // ×30：上限に引っかからない金のシャワー（コインが上から降り注ぐ＋中心から弾ける）
      const goldItems = ['🪙', '💰', '✨', '⭐', '🌟', '💛'];
      const sparkAt = (x, y, n, spread) => {
        for (let k = 0; k < n; k++) {
          const d = document.createElement('span');
          d.className = 'pt tcoin';
          d.textContent = pick(goldItems);
          d.style.left = x + 'px';
          d.style.top = y + 'px';
          layer.appendChild(d);
          const ang = Math.random() * Math.PI * 2;
          const dist = spread * 0.5 + Math.random() * spread;
          const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
          d.animate([
            { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 1 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.3) rotate(160deg)`, opacity: 1, offset: 0.5 },
            { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + 120}px)) scale(0.8) rotate(300deg)`, opacity: 0 },
          ], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)' }).onfinish = () => d.remove();
        }
      };
      for (let k = 0; k < 4; k++) {
        setTimeout(() => sparkAt(innerWidth / 2 + (Math.random() - 0.5) * 120, innerHeight * 0.38, 26, 260), k * 350);
      }
      for (let k = 0; k < 60; k++) {
        setTimeout(() => {
          const d = document.createElement('span');
          d.className = 'pt tcoin';
          d.textContent = pick(goldItems);
          d.style.left = (Math.random() * 100) + '%';
          d.style.top = '-60px';
          layer.appendChild(d);
          const sway = (Math.random() - 0.5) * 200;
          d.animate([
            { transform: 'translate(-50%, 0) rotate(0deg) scale(0.7)', opacity: 1 },
            { transform: `translate(calc(-50% + ${sway}px), ${innerHeight * 0.6}px) rotate(220deg) scale(1.3)`, opacity: 1, offset: 0.7 },
            { transform: `translate(calc(-50% + ${sway * 1.3}px), ${innerHeight + 80}px) rotate(400deg) scale(0.9)`, opacity: 0 },
          ], { duration: 1700 + Math.random() * 900, easing: 'ease-in' }).onfinish = () => d.remove();
        }, k * 45);
      }
    } else {
      const waves = tier === 1 ? 7 : 3;
      const count = tier === 1 ? 11 : 6;
      for (let k = 0; k < waves; k++) {
        setTimeout(() => {
          const x = innerWidth * (0.08 + Math.random() * 0.84);
          const y = innerHeight * (0.2 + Math.random() * 0.45);
          burst(x, y, items, count, 140);
        }, k * 160);
      }
    }
    // 揺れ・ファンファーレ
    if (tier > 0) {
      const app = $('.app');
      app.classList.remove('shake');
      void app.offsetWidth;
      app.classList.add('shake');
      setTimeout(() => app.classList.remove('shake'), 900);
    }
    if (tier === 2) chime([784, 988, 1175, 1568, 1976, 2349, 2637], 0.07);
    else if (tier === 1) chime([784, 988, 1319, 1568], 0.08);
    else chime([784, 1047], 0.08);
    return T;
  }

  // --- ハイ＆ロー ---
  // 次のカードは、今のカード以外の12枚から等しい確率で出る
  // 例：12のとき「高い」の勝ちは13の1枚（1/12 ≈ 8%）、「低い」の勝ちは1〜11の11枚（11/12 ≈ 92%）
  function hlChance(cur) {
    return { hi: (13 - cur) / 12, lo: (cur - 1) / 12 };
  }
  function hlDraw(cur) {
    const n = randInt(1, 12);
    return n >= cur ? n + 1 : n;
  }
  const hlMult = (p) => HL_EDGE / p;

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
    gmMsg('次の数字は高い？ 低い？（1=A … 13=K）');
  }
  function hiRender(g) {
    const c = $('#hCard');
    c.textContent = cardLabel(g.cur);
    c.classList.remove('flip');
    void c.offsetWidth;
    c.classList.add('flip');
    const ch = hlChance(g.cur);
    const hiB = document.querySelector('[data-act="hi"][data-h="1"]');
    const loB = document.querySelector('[data-act="hi"][data-h="0"]');
    const lab = (p) => `勝率${Math.round(p * 100)}% ・ ×${hlMult(p).toFixed(2)}`;
    hiB.innerHTML = `高い ▲<small>${ch.hi > 0 ? lab(ch.hi) : '—'}</small>`;
    loB.innerHTML = `低い ▼<small>${ch.lo > 0 ? lab(ch.lo) : '—'}</small>`;
    hiB.disabled = ch.hi === 0;
    loB.disabled = ch.lo === 0;
    $('#hInfo').textContent = `連勝 ${g.streak} ・ 回収できる額 ${fmt(Math.floor(g.pot))}${U()}`;
  }
  function hiGuess(higher) {
    const g = gm;
    if (!g || !g.running || g.id !== 'high') return;
    const ch = hlChance(g.cur);
    const p = higher ? ch.hi : ch.lo;
    if (p <= 0) return;
    const next = hlDraw(g.cur);
    const win = higher ? next > g.cur : next < g.cur;
    g.cur = next;
    if (win) {
      g.streak++;
      g.pot = g.pot * hlMult(p);
      hiRender(g);
      gmMsg(`的中！ 連勝 ${g.streak}。回収するか、続けるか`);
      beep(990, 0.1, 'triangle', 0.05);
    } else {
      hiRender(g);
      settle(g, 0, `はずれ…（次の数字は${cardLabel(next)}）`);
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
      else if (g.id === 'high') settle(g, g.bet, 'やめたので賭け金が戻りました');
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
    showPanel('games');
    gmMenu();
  }
  $('#btnGames').addEventListener('click', openGames);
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
    $('#money').textContent = money;
    fitMoney(money);
    $('#rate').textContent = `毎秒 +${fmt(perSec())}${U()}`;
    $('#btnSound').textContent = S.snd ? '🔊' : '🔇';
    document.body.dataset.city = S.city;
    $('#coinSym').textContent = isBay() ? 'Ⓒ' : '¥';
    $('#moneyUnit').textContent = U() + (moneyFull ? ' ▸略す' : ' ▸全桁');
    $('#cityBar').hidden = !S.bayOn;
    $('#btnCrew').hidden = !(S.bayOn && isBay());
    document.querySelectorAll('#citySeg button').forEach((b) => b.classList.toggle('on', b.dataset.c === S.city));

    const ri = rankIndex();
    const rk = RANKS[ri];
    $('#rankIcon').textContent = rk[1];
    $('#rankName').textContent = rk[2] + (S.fame ? `  ★${S.fame}` : '');
    if (document.body.dataset.sky !== String(ri)) document.body.dataset.sky = String(ri);

    const g = goal();
    const ratio = Math.max(0, Math.min(1, g.r));
    $('#gT').textContent = g.t;
    $('#gP').textContent = Math.floor(ratio * 100) + '%';
    $('#gBar').style.width = (ratio * 100).toFixed(1) + '%';
    $('#gS').textContent = (ratio >= 1 && !g.done) ? g.s + '　▶ 今すぐ達成できます！' : g.s;

    const lastCh = STORY.length - 1;
    $('#chap').textContent = S.chapter === lastCh ? '大団円' : (S.chapter === 0 ? '序章' : `第${S.chapter}章`);
    $('#story').textContent = STORY[S.chapter][1];
    $('#avatar').textContent = AVATARS[S.chapter] || '🧑‍🍳';

    const pg = prestigeGain();
    $('#btnPre').disabled = pg < 1;
    $('#preSub').textContent = pg < 1 ? `${fmt(PRESTIGE_AT)}${U()}で解放` : `名声 +${pg}`;
    $('#achvSub').textContent = `実績 ${S.achv.length}/${ACH.length}`;

    const nx = nextPlotIndex();
    const maxS = Math.max(1, ...S.shops.map(shopSales));
    let bestI = -1, bestSales = 0;
    S.shops.forEach((s, i) => { if (s.open && shopSales(s) > bestSales) { bestSales = shopSales(s); bestI = i; } });
    plots.forEach((r, i) => {
      const s = S.shops[i], d = SH[i];
      r.el.style.setProperty('--c', d.c);
      r.el.classList.toggle('closed', !s.open);
      r.el.classList.toggle('work', s.open && staffAt(i) > 0);
      r.el.classList.toggle('next', !s.open && i === nx);
      r.el.classList.toggle('ready', !s.open && S.money >= openCost(i));
      r.el.classList.toggle('hint', i === 0 && S.taps < 3 && s.open);
      r.ic.textContent = s.open ? d.i : '🔒';
      r.nm.textContent = s.open ? d.s : '';
      const inc = shopPerSec(i);
      r.sub.textContent = s.open ? (inc > 0 ? `毎秒+${fmt(inc)}${U()}` : '') : '';
      r.lvb.textContent = s.open ? `Lv${s.lv}` : '';
      r.lvb.className = 'lvb' + (s.lv >= 50 ? ' t3' : s.lv >= 25 ? ' t2' : s.lv >= 10 ? ' t1' : '');
      const sc = staffAt(i);
      r.crew.textContent = s.open && sc > 0
        ? (isBay() ? crewAt(i).slice(0, 6).map((e) => e.ic).join('') : '🧑'.repeat(Math.min(sc, 6))) + (sc > 6 ? `+${sc - 6}` : '')
        : '';
      r.price.textContent = s.open ? '' : fmt(openCost(i)) + U();
      r.gear.hidden = !s.open;
      r.earn.style.width = ((s.open ? shopSales(s) / maxS : 0) * 100).toFixed(1) + '%';
      r.crown.hidden = i !== bestI || bestSales <= 0;
    });

    renderSheet();
    renderInv();
    renderInvest();
    if (panel === 'ledger') renderLedger();
    if (panel === 'achv') renderAchv();
    if (panel === 'exch') renderExch();
  }

  /* =====================================================
   * ゲームループ
   * ===================================================== */
  let last = performance.now();
  let shownMoney = S.money;
  let moneyFull = false;
  $('#moneyBox').addEventListener('click', () => {
    moneyFull = !moneyFull;
    render();
  });
  const pendingEarn = SH.map(() => 0);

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
  // 所持金の文字サイズ：枠に収まるまで縮める。桁数が変わったときと、はみ出したときだけ再計算
  // （毎回変えると画面がぴょこぴょこ動くため）
  let moneyLen = -1;
  function fitMoney(text) {
    const el = $('#money');
    if (text.length === moneyLen && el.scrollWidth <= el.clientWidth + 1) return;
    moneyLen = text.length;
    let size = 22;
    el.style.fontSize = size + 'px';
    while (el.scrollWidth > el.clientWidth + 1 && size > 10) {
      size--;
      el.style.fontSize = size + 'px';
    }
  }

  // 従業員の稼ぎを店ごとにまとめて「+○○」と表示。配当もここで表示
  function flushEarn() {
    if (panel) { pendingEarn.fill(0); divPending = 0; return; }
    pendingEarn.forEach((v, i) => {
      if (v <= 0 || !S.shops[i].open) return;
      const c = centerOf(i);
      floatAt(c.x, c.y - 26, '+' + fmt(v), 'small');
      pendingEarn[i] = 0;
    });
    if (divPending >= 1) {
      floatAt(innerWidth / 2, innerHeight * 0.3, `💹 配当 +${fmt(divPending)}${U()}`, 'small');
      divPending = 0;
    }
  }
  let uiAcc = 0, saveAcc = 0, idleAcc = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1);
    last = now;
    if (perSec() > 0) {
      S.shops.forEach((s, i) => {
        if (s.open && shopPerSec(i) > 0) {
          const x = shopPerSec(i) * dt;
          gainShop(i, x, 'auto');
          pendingEarn[i] += x;
        }
      });
    }
    stockAcc += dt;
    while (stockAcc >= 1) { stockAcc -= 1; tickStocks(true); tickRate(true); tickCrew(1); }
    if (combo > 0 && now - lastTap > COMBO_WINDOW) { combo = 0; updateCombo(); }
    shownMoney += (S.money - shownMoney) * Math.min(1, dt * 6);
    if (Math.abs(S.money - shownMoney) < 1 || S.money < shownMoney) shownMoney = S.money;
    uiAcc += dt;
    saveAcc += dt;
    idleAcc += dt;
    if (uiAcc > 0.1) { uiAcc = 0; chapterCheck(); checkBay(); settleDeals(); checkAch(); checkOffer(); maybeGold(); settleCrew(); render(); renderCrew(); }
    if (saveAcc > 3) { saveAcc = 0; save(); }
    if (idleAcc > 1.2) { idleAcc = 0; flushEarn(); }
    requestAnimationFrame(frame);
  }

  /* =====================================================
   * 起動
   * ===================================================== */
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const away = Math.min((Date.now() - (S.last || Date.now())) / 1000, AWAY_MAX);
  const divBefore = S.divTotal;
  for (let k = 0, n = Math.floor(away); k < n; k++) { tickStocks(false); tickRate(false); }   // 留守中も株は動いていた
  const divAway = S.divTotal - divBefore;
  divPending = 0;
  if (S.tut && away > 60 && perSec() > 0) {
    const x = perSec() * away * AWAY_RATE;
    S.shops.forEach((s, i) => {
      if (s.open && shopPerSec(i) > 0) gainShop(i, shopPerSec(i) * away * AWAY_RATE, 'auto');
    });
    modal('おかえりなさい',
      `留守の間に <b>${fmt(x)}${U()}</b> 稼ぎました。<br>` +
      (divAway >= 1 ? `配当も <b>${fmt(divAway)}円</b> 受け取りました。<br>` : '') +
      `<small>離れている間は半分の効率で、最大4時間まで。</small>`);
  }
  if (!S.tut) {
    showTutorial();
    S.tut = true;
  }

  if (!S.offerAt) scheduleOffer();
  chapterCheck();
  settleDeals();
  checkAch();
  render();
  save();
  requestAnimationFrame(frame);
})();
