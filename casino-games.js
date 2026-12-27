/* =====================================================================
   casino-games.js — ৯টা লাইভ খেলার নিয়ম ও হিসাব (হোস্টের ফোনে চলে)
   প্রতিটা ইঞ্জিনের কাজ:
     create(seats, opts)  → নতুন রাউন্ডের state
     act(state, uid, a)   → একটা চাল বসাও  {ok, error?}
     auto(state)          → টাইমার শেষে নিরাপদ চাল
     view(state, uid, ctx)→ এই খেলোয়াড়ের বাটন/বার্তা
     pub(state)           → সবার জন্য নিরাপদ তথ্য (নিজের কার্ড বাদে)
     privateOf(state)     → {uid: শুধু তার নিজের গোপন কার্ড}
     counts(state)        → {uid: কতগুলো কার্ড হাতে}
   কার্ডের চিহ্ন: "A♠" "10♥" "K♦" "7♣"
   ===================================================================== */
(function () {
  "use strict";

  var SUITS = ["♠", "♥", "♦", "♣"];
  var RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  var TURN_MS = 30000;

  function rankOf(c) { return RANKS.indexOf(String(c).slice(0, -1)); }
  function suitOf(c) { return SUITS.indexOf(String(c).slice(-1)); }
  function clone(o) { return o === undefined ? null : JSON.parse(JSON.stringify(o)); }

  function freshDeck() {
    var d = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + s); }); });
    return d;
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function draw(st) {
    if (!st.deck || !st.deck.length) { st.deck = (st.deck || []).concat(shuffle(freshDeck())); }
    return st.deck.pop();
  }
  function setTurn(st, uid) {
    st.turn = uid || null;
    st.deadline = uid ? Date.now() + TURN_MS : null;
  }
  function idxAfter(seats, uid) {
    var i = seats.indexOf(uid);
    return i < 0 ? -1 : (i + 1) % seats.length;
  }
  function nextWhere(seats, fromUid, pred) {
    var n = seats.length, start = seats.indexOf(fromUid);
    for (var k = 1; k <= n; k++) {
      var u = seats[(start + k + n) % n];
      if (pred(u)) return u;
    }
    return null;
  }
  function V(prompt, actions, extra) {
    var o = { prompt: prompt || "", actions: actions || [] };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }
  function A(type, label, style, extra) {
    var o = { type: type, label: label, style: style || "" };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }
  function base(gameId, seats, opts) {
    return {
      gameId: gameId, seats: seats.slice(), opts: opts || {}, round: 0,
      phase: "idle", turn: null, deadline: null, msg: "", ready: {},
      deck: [], revealed: null, result: null
    };
  }
  function stripPrivate(st) {
    var o = {};
    Object.keys(st).forEach(function (k) {
      if (k === "deck" || k.charAt(0) === "_" || k === "hands") return;
      o[k] = clone(st[k]);
    });
    return o;
  }
  function makePub(eng) {
    return function (st) {
      var o = stripPrivate(st);
      o.handCounts = eng.counts ? eng.counts(st) : {};
      return o;
    };
  }
  function money(n) { return Math.round(n); }

  /* =====================================================================
     ১. ব্ল্যাকজ্যাক — ডিলার ১৭-তে থামে (সফট ১৭ সহ), BJ 3:2, ডাবল, স্প্লিট,
     বীমা নেই।
     ===================================================================== */
  function bjTotal(cards) {
    var t = 0, aces = 0;
    cards.forEach(function (c) {
      var r = rankOf(c);
      if (r === 12) { t += 11; aces++; }
      else if (r >= 8) t += 10;
      else t += r + 2;
    });
    while (t > 21 && aces > 0) { t -= 10; aces--; }
    return t;
  }
  var Blackjack = {
    id: "blackjack", name: "ব্ল্যাকজ্যাক", minP: 1, maxP: 7,
    tables: { normal: { minBet: 10, maxBet: 500, type: "normal" }, vip: { minBet: 100, maxBet: 2000, type: "vip" } },
    create: function (seats, opts) { var st = base("blackjack", seats, opts); Blackjack.start(st); return st; },
    start: function (st) {
      st.round++;
      st.phase = "bet"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck());
      st.dealer = []; st.bets = {}; st._meta = {};
      st.msg = "প্রত্যেকে বাজি বসান";
      setTurn(st, st.seats[0]);
    },
    counts: function (st) {
      var o = {};
      st.seats.forEach(function (u) {
        var m = st._meta && st._meta[u];
        o[u] = m ? m.hands.reduce(function (s, h) { return s + h.cards.length; }, 0) : 0;
      });
      return o;
    },
    privateOf: function (st) {
      var o = {};
      st.seats.forEach(function (u) {
        var m = st._meta && st._meta[u];
        o[u] = m ? { bet: m.bet, hands: m.hands, cur: m.cur } : null;
      });
      return o;
    },
    curHand: function (st, uid) {
      var m = st._meta[uid];
      if (!m) return null;
      while (m.cur < m.hands.length && m.hands[m.cur].done) m.cur++;
      return m.cur < m.hands.length ? m.hands[m.cur] : null;
    },
    nextBet: function (st, fromUid) {
      var u = nextWhere(st.seats, fromUid, function (x) { return !st.bets[x]; });
      if (u) { setTurn(st, u); return; }
      Blackjack.deal(st);
    },
    deal: function (st) {
      st.seats.forEach(function (u) {
        var b = st.bets[u];
        st._meta[u] = { bet: b, hands: [{ cards: [], bet: b, done: false, natural: false, doubled: false, isSplit: false }], cur: 0 };
        st._meta[u].hands[0].cards.push(draw(st), draw(st));
      });
      st.dealer = [draw(st), draw(st)]; // উপরের কার্ড আগে, নিচের (হোল) কার্ড পরে
      st.phase = "play";
      var dNat = bjTotal(st.dealer) === 21;
      st.seats.forEach(function (u) {
        var h = st._meta[u].hands[0];
        if (bjTotal(h.cards) === 21) { h.done = true; h.natural = true; }
      });
      if (dNat) { Blackjack.settle(st); return; }
      var first = nextWhere(st.seats, st.seats[st.seats.length - 1], function (u) { return !st._meta[u].hands[0].done; });
      if (!first) { Blackjack.settle(st); return; }
      st.turn = first; st._meta[first].cur = 0; setTurn(st, first);
      st.msg = "কার্ড নাও, থামো, ডাবল বা স্প্লিট";
    },
    afterHand: function (st, uid) {
      var h = Blackjack.curHand(st, uid);
      if (h) { setTurn(st, uid); return; }
      var nxt = nextWhere(st.seats, uid, function (u) {
        var m = st._meta[u];
        return m && m.hands.some(function (x) { return !x.done; });
      });
      if (nxt) { st._meta[nxt].cur = 0; Blackjack.curHand(st, nxt); setTurn(st, nxt); }
      else Blackjack.dealerPlay(st);
    },
    dealerPlay: function (st) {
      st.phase = "dealer"; setTurn(st, null);
      while (bjTotal(st.dealer) < 17) st.dealer.push(draw(st));
      Blackjack.settle(st);
    },
    settle: function (st) {
      var dT = bjTotal(st.dealer), dNat = st.dealer.length === 2 && dT === 21;
      var deltas = {}, details = [], winners = [], revealed = { dealer: st.dealer, players: {} };
      st.seats.forEach(function (u) {
        var m = st._meta[u], sum = 0, rows = [];
        m.hands.forEach(function (h) {
          var t = bjTotal(h.cards), delta = 0, txt = "";
          if (t > 21) { delta = -h.bet; txt = "বাস্ট (" + t + ")"; }
          else if (h.natural && dNat) { delta = 0; txt = "পুশ — দুজনেরই ব্ল্যাকজ্যাক"; }
          else if (h.natural) { delta = Math.floor(h.bet * 1.5); txt = "ব্ল্যাকজ্যাক! ৩:২"; }
          else if (dNat) { delta = -h.bet; txt = "ডিলারের ব্ল্যাকজ্যাক"; }
          else if (dT > 21) { delta = h.bet; txt = "ডিলার বাস্ট (" + dT + ")"; }
          else if (t > dT) { delta = h.bet; txt = t + " বনাম " + dT + " — জিতেছ"; }
          else if (t < dT) { delta = -h.bet; txt = t + " বনাম " + dT + " — হেরেছ"; }
          else { delta = 0; txt = t + " বনাম " + dT + " — পুশ"; }
          sum += delta; rows.push({ cards: h.cards, bet: h.bet, total: t, delta: delta, text: txt });
        });
        deltas[u] = sum; if (sum > 0) winners.push(u);
        details.push({ uid: u, rows: rows, delta: sum });
        revealed.players[u] = rows;
      });
      st.revealed = revealed;
      st.result = {
        deltas: deltas, winners: winners, details: details,
        text: "ডিলারের মোট " + dT + (dT > 21 ? " — বাস্ট!" : "")
      };
      st.phase = "result"; setTurn(st, null); st.ready = {};
      st.msg = st.result.text;
    },
    cost: function (st, uid, a) {
      if (a.type === "bet") return a.amount;
      var m = st._meta && st._meta[uid]; if (!m) return 0;
      var h = Blackjack.curHand(st, uid); if (!h) return 0;
      if (a.type === "double") return h.bet;
      if (a.type === "split") return h.bet;
      return 0;
    },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) Blackjack.start(st);
        return { ok: true };
      }
      if (st.phase === "bet") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        var amt = Math.floor(Number(a.amount) || 0);
        if (amt < st.opts.minBet || amt > st.opts.maxBet) return { ok: false, error: "বাজি " + st.opts.minBet + " থেকে " + st.opts.maxBet + " এর মধ্যে হতে হবে" };
        st.bets[uid] = amt;
        Blackjack.nextBet(st, uid);
        return { ok: true };
      }
      if (st.phase !== "play" || st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
      var m = st._meta[uid], h = Blackjack.curHand(st, uid);
      if (!h) return { ok: false, error: "খেলার কিছু নেই" };
      if (a.type === "hit") {
        h.cards.push(draw(st));
        var t = bjTotal(h.cards);
        if (t > 21 || t === 21) h.done = true;
        Blackjack.afterHand(st, uid); return { ok: true };
      }
      if (a.type === "stand") { h.done = true; Blackjack.afterHand(st, uid); return { ok: true }; }
      if (a.type === "double") {
        if (h.cards.length !== 2 || h.doubled) return { ok: false, error: "ডাবল শুধু প্রথম ২ কার্ডে" };
        h.bet *= 2; m.bet += h.bet / 2; h.doubled = true;
        h.cards.push(draw(st)); h.done = true;
        Blackjack.afterHand(st, uid); return { ok: true };
      }
      if (a.type === "split") {
        if (h.cards.length !== 2 || m.hands.length >= 2) return { ok: false, error: "স্প্লিট করা যাবে না" };
        if (bjTotal([h.cards[0]]) !== bjTotal([h.cards[1]])) return { ok: false, error: "একই মানের ২ কার্ড লাগবে" };
        var aces = rankOf(h.cards[0]) === 12;
        var h2 = { cards: [h.cards[1]], bet: h.bet, done: false, natural: false, doubled: false, isSplit: true };
        h.cards = [h.cards[0]]; h.isSplit = true;
        m.hands.splice(m.cur + 1, 0, h2); m.bet += h2.bet;
        h.cards.push(draw(st)); h2.cards.push(draw(st));
        if (aces) { h.done = true; h2.done = true; }
        m.cur = 0; Blackjack.afterHand(st, uid); return { ok: true };
      }
      return { ok: false, error: "চাল চেনা যায়নি" };
    },
    auto: function (st) {
      if (st.phase === "bet") return { type: "bet", amount: st.opts.minBet };
      if (st.phase === "play" && st.turn) return { type: "stand" };
      return null;
    },
    view: function (st, uid) {
      if (st.phase === "bet") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের বাজির অপেক্ষা…", []);
        var lo = st.opts.minBet, hi = st.opts.maxBet;
        var mid = Math.min(hi, lo * 5);
        var amts = [lo, mid, hi].filter(function (v, i, arr) { return arr.indexOf(v) === i; });
        return V("আপনার বাজি কত?", amts.map(function (v) { return A("bet", "৳ " + v, v === lo ? "primary" : "", { amount: v }); }));
      }
      if (st.phase === "play" && st.turn === uid) {
        var me = st.hands && st.hands[uid]; if (!me) return V("…", []);
        var m = { cur: me.cur }; var h = null;
        for (var i = 0; i < me.hands.length; i++) { if (!me.hands[i].done) { h = me.hands[i]; break; } }
        if (!h) return V("…", []);
        var t = bjTotal(h.cards);
        var acts = [A("hit", "কার্ড নাও", "primary"), A("stand", "থামো")];
        if (h.cards.length === 2 && !h.doubled) acts.push(A("double", "ডাবল"));
        if (h.cards.length === 2 && me.hands.length < 2 && bjTotal([h.cards[0]]) === bjTotal([h.cards[1]])) acts.push(A("split", "স্প্লিট"));
        return V("আপনার হাত " + t + " — কী করবেন?", acts);
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V("রাউন্ড শেষ", [A("next", "পরের রাউন্ড", "primary")]);
      return V("অন্য খেলোয়াড়ের পালা…", []);
    }
  };
  Blackjack.pub = function (st) {
    var o = makePub(Blackjack)(st);
    // ডিলারের গোপন (হোল) কার্ড রাউন্ড শেষ হওয়ার আগে ক্লায়েন্টে যায় না
    if (st.phase !== "result" && o.dealer && o.dealer.length > 1) o.dealer = [o.dealer[0], "?"];
    return o;
  };

  /* =====================================================================
     ২. ব্যাকারাট (Punto Banco) — ব্যাংকার জিতলে ৫% কমিশন, টাই ৮:১,
     স্ট্যান্ডার্ড থার্ড-কার্ড নিয়ম, বিড প্লেট রোডম্যাপ।
     ===================================================================== */
  function bacVal(c) { var r = rankOf(c); return r >= 8 ? 0 : (r === 12 ? 1 : r + 2); }
  function bacTotal(cards) { return cards.reduce(function (s, c) { return s + bacVal(c); }, 0) % 10; }
  var Baccarat = {
    id: "baccarat", name: "ব্যাকারাট", minP: 1, maxP: 14,
    tables: { normal: { minBet: 10, maxBet: 500, type: "normal" }, vip: { minBet: 100, maxBet: 2000, type: "vip" } },
    create: function (seats, opts) { var st = base("baccarat", seats, opts); st.road = []; Baccarat.start(st); return st; },
    start: function (st) {
      st.round++; st.phase = "bet"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st.bets = {};
      st.playerHand = []; st.bankerHand = []; st.pTotal = null; st.bTotal = null; st.outcome = null; st.commission = 0;
      st.msg = "প্লেয়ার, ব্যাংকার বা টাই — বাজি বসান";
      setTurn(st, st.seats[0]);
    },
    counts: function () { return {}; },
    privateOf: function () { return {}; },
    nextBet: function (st, fromUid) {
      var u = nextWhere(st.seats, fromUid, function (x) { return !st.bets[x]; });
      if (u) { setTurn(st, u); return; }
      Baccarat.deal(st);
    },
    deal: function (st) {
      var p = [draw(st), draw(st)], b = [draw(st), draw(st)];
      var pT = bacTotal(p), bT = bacTotal(b);
      if (pT < 8 && bT < 8) {
        var p3 = null;
        if (pT <= 5) { p.push(draw(st)); p3 = bacVal(p[2]); }
        var drawB = false;
        if (p3 === null) drawB = bT <= 5;
        else if (bT <= 2) drawB = true;
        else if (bT === 3) drawB = p3 !== 8;
        else if (bT === 4) drawB = p3 >= 2 && p3 <= 7;
        else if (bT === 5) drawB = p3 >= 4 && p3 <= 7;
        else if (bT === 6) drawB = p3 === 6 || p3 === 7;
        if (drawB) b.push(draw(st));
      }
      pT = bacTotal(p); bT = bacTotal(b);
      st.playerHand = p; st.bankerHand = b; st.pTotal = pT; st.bTotal = bT;
      st.outcome = pT > bT ? "player" : (bT > pT ? "banker" : "tie");
      st.road = (st.road || []).concat([{ o: st.outcome, p: pT, b: bT, nat: p.length === 2 && b.length === 2 && (pT >= 8 || bT >= 8) }]).slice(-40);
      var deltas = {}, winners = [], details = [];
      st.seats.forEach(function (u) {
        var bt = st.bets[u], d = 0, txt = "";
        if (st.outcome === "tie") {
          if (bt.side === "tie") { d = Math.floor(bt.amount * 8); txt = "টাই! ৮:১"; }
          else { d = 0; txt = "টাই — বাজি ফেরত"; }
        } else if (bt.side === st.outcome) {
          if (bt.side === "banker") { var c = Math.floor(bt.amount * 0.05); d = bt.amount - c; st.commission += c; txt = "ব্যাংকার জিতেছে — ৫% কমিশন " + c + " বাদে"; }
          else { d = bt.amount; txt = "প্লেয়ার জিতেছে — ১:১"; }
        } else { d = -bt.amount; txt = "হার"; }
        deltas[u] = d; if (d > 0) winners.push(u);
        details.push({ uid: u, delta: d, text: txt, side: bt.side, amount: bt.amount });
      });
      st.result = { deltas: deltas, winners: winners, details: details,
        text: (st.outcome === "player" ? "প্লেয়ার জিতেছে" : st.outcome === "banker" ? "ব্যাংকার জিতেছে" : "টাই") + " — প্লেয়ার " + pT + ", ব্যাংকার " + bT };
      st.phase = "result"; setTurn(st, null); st.ready = {}; st.msg = st.result.text;
    },
    cost: function (st, uid, a) { return a.type === "bet" ? a.amount : 0; },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) Baccarat.start(st);
        return { ok: true };
      }
      if (st.phase !== "bet" || st.turn !== uid) return { ok: false, error: "এখন বাজি বসানোর পালা নয়" };
      var amt = Math.floor(Number(a.amount) || 0);
      if (amt < st.opts.minBet || amt > st.opts.maxBet) return { ok: false, error: "বাজি " + st.opts.minBet + " থেকে " + st.opts.maxBet + " এর মধ্যে" };
      if (["player", "banker", "tie"].indexOf(a.side) < 0) return { ok: false, error: "সাইড বাছুন" };
      st.bets[uid] = { side: a.side, amount: amt };
      Baccarat.nextBet(st, uid);
      return { ok: true };
    },
    auto: function (st) { return st.phase === "bet" ? { type: "bet", side: "player", amount: st.opts.minBet } : null; },
    view: function (st, uid, ctx) {
      if (st.phase === "bet") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের বাজির অপেক্ষা…", []);
        return V("কোথায় বাজি?", [
          A("bet", "প্লেয়ার", "primary", { side: "player", amount: true }),
          A("bet", "ব্যাংকার", "", { side: "banker", amount: true }),
          A("bet", "টাই", "", { side: "tie", amount: true })
        ], { amounts: [st.opts.minBet, Math.min(st.opts.maxBet, st.opts.minBet * 5), st.opts.maxBet], amountLabel: "বাজির পরিমাণ" });
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("কার্ড বাঁটা হচ্ছে…", []);
    }
  };
  Baccarat.pub = makePub(Baccarat);

  /* =====================================================================
     ৩. রুলেট — ইউরোপীয় সিঙ্গেল জিরো (০–৩৬)। স্ট্যান্ডার্ড পেআউট।
     ===================================================================== */
  var REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  function rlWins(kind, n, num) {
    if (num === 0) return false;
    if (kind === "straight") return n === num;
    if (kind === "red") return REDS.indexOf(num) >= 0;
    if (kind === "black") return REDS.indexOf(num) < 0;
    if (kind === "odd") return num % 2 === 1;
    if (kind === "even") return num % 2 === 0;
    if (kind === "low") return num <= 18;
    if (kind === "high") return num >= 19;
    if (kind === "dozen") return Math.ceil(num / 12) === n;
    if (kind === "column") return ((num - 1) % 3) + 1 === n;
    return false;
  }
  function rlMult(kind) { return kind === "straight" ? 35 : (kind === "dozen" || kind === "column") ? 2 : 1; }
  var Roulette = {
    id: "roulette", name: "রুলেট", minP: 1, maxP: 14,
    tables: { normal: { minBet: 10, maxBet: 500, type: "normal", chips: [10, 50, 100] }, vip: { minBet: 100, maxBet: 2000, type: "vip", chips: [100, 500, 1000] } },
    create: function (seats, opts) { var st = base("roulette", seats, opts); st.history = []; Roulette.start(st); return st; },
    start: function (st) {
      st.round++; st.phase = "bet"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = []; st.bets = {}; st.done = {}; st.number = null; st.color = null;
      setTurn(st, null);
      st.msg = "বাজি বসান — সবাই তৈরি হলে স্পিন";
    },
    counts: function () { return {}; }, privateOf: function () { return {}; },
    spin: function (st) {
      var num = Math.floor(Math.random() * 37);
      st.number = num; st.color = num === 0 ? "green" : (REDS.indexOf(num) >= 0 ? "red" : "black");
      var deltas = {}, winners = [], details = [];
      st.seats.forEach(function (u) {
        var list = st.bets[u] || [], stake = 0, ret = 0, wins = [];
        list.forEach(function (b) {
          stake += b.amount;
          if (rlWins(b.kind, b.n, num)) { ret += b.amount + Math.floor(b.amount * rlMult(b.kind)); wins.push(b); }
        });
        var d = ret - stake; deltas[u] = d; if (d > 0) winners.push(u);
        details.push({ uid: u, delta: d, stake: stake, text: stake ? (wins.length ? "জিতেছে " + wins.length + "টা বাজি" : "হার") : "বাজি ছিল না" });
      });
      st.history = (st.history || []).concat([{ n: num, c: st.color }]).slice(-24);
      st.result = { deltas: deltas, winners: winners, details: details, text: "স্পিনে এসেছে " + num + " — " + (st.color === "red" ? "লাল" : st.color === "black" ? "কালো" : "সবুজ") };
      st.phase = "result"; setTurn(st, null); st.ready = {}; st.msg = st.result.text;
    },
    staked: function (st, uid) { return (st.bets[uid] || []).reduce(function (s, b) { return s + b.amount; }, 0); },
    cost: function (st, uid, a) { return a.type === "bet" ? a.amount : 0; },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) Roulette.start(st);
        return { ok: true };
      }
      if (st.phase !== "bet") return { ok: false, error: "এখন বাজি নেওয়ার সময় নয়" };
      if (a.type === "done") {
        st.done[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.done[u]; })) Roulette.spin(st);
        return { ok: true };
      }
      if (st.done[uid]) return { ok: false, error: "আপনি স্পিনের জন্য তৈরি হয়েছেন" };
      if (a.type === "bet") {
        var amt = Math.floor(Number(a.amount) || 0);
        if (amt < st.opts.minBet) return { ok: false, error: "সবচেয়ে কম বাজি " + st.opts.minBet };
        var kinds = ["straight", "red", "black", "odd", "even", "low", "high", "dozen", "column"];
        if (kinds.indexOf(a.kind) < 0) return { ok: false, error: "বাজি চেনা যায়নি" };
        if (a.kind === "straight" || a.kind === "dozen" || a.kind === "column") {
          a.n = Math.floor(Number(a.n));
          if (a.kind === "straight" && !(a.n >= 0 && a.n <= 36)) return { ok: false, error: "নম্বর ০–৩৬" };
          if (a.kind !== "straight" && !(a.n >= 1 && a.n <= 3)) return { ok: false, error: "১–৩ বাছুন" };
        }
        st.bets[uid] = (st.bets[uid] || []).concat([{ kind: a.kind, n: a.n, amount: amt }]);
        return { ok: true };
      }
      return { ok: false, error: "চাল চেনা যায়নি" };
    },
    auto: function (st) { return st.phase === "bet" ? { type: "done" } : null; },
    view: function (st, uid) {
      if (st.phase === "bet") {
        if (st.done[uid]) return V("স্পিনের অপেক্ষা…", []);
        return V(st.turn === uid ? "এখন আপনার বাজি" : "বাজি বসান, তারপর ‘স্পিনের জন্য তৈরি’ চাপুন", [A("done", "স্পিনের জন্য তৈরি ✔", "primary")], { roulette: true });
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("…", []);
    }
  };
  Roulette.pub = makePub(Roulette);

  /* =====================================================================
     ৪. ক্যাসিনো ওয়ার — বড় কার্ড জিতলে ১:১; টাই হলে আত্মসমর্পণ (অর্ধেক
     ফেরত) বা ওয়ার; ওয়ারে জিতলে মূল বাজি ১:১, ওয়ার বাজি ফেরত।
     ===================================================================== */
  var CasinoWar = {
    id: "casinowar", name: "ক্যাসিনো ওয়ার", minP: 1, maxP: 7,
    tables: { normal: { minBet: 10, maxBet: 500, type: "normal" }, vip: { minBet: 100, maxBet: 2000, type: "vip" } },
    create: function (seats, opts) { var st = base("casinowar", seats, opts); CasinoWar.start(st); return st; },
    start: function (st) {
      st.round++; st.phase = "bet"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st.bets = {}; st.cards = {}; st.dealerCard = null;
      st.warCards = {}; st.warDealer = null; st.ties = []; st.deltas = {}; st.decisions = {};
      st.msg = "বাজি বসান"; setTurn(st, st.seats[0]);
    },
    counts: function () { return {}; }, privateOf: function () { return {}; },
    nextBet: function (st, fromUid) {
      var u = nextWhere(st.seats, fromUid, function (x) { return !st.bets[x]; });
      if (u) { setTurn(st, u); return; }
      CasinoWar.deal(st);
    },
    deal: function (st) {
      st.cards = {}; st.dealerCard = draw(st); st.deltas = {}; st.ties = []; st.warCards = {}; st.warDealer = null;
      st.seats.forEach(function (u) { st.cards[u] = draw(st); });
      st.seats.forEach(function (u) {
        var pr = rankOf(st.cards[u]), dr = rankOf(st.dealerCard);
        if (pr > dr) st.deltas[u] = st.bets[u];
        else if (pr < dr) st.deltas[u] = -st.bets[u];
        else { st.ties.push(u); st.deltas[u] = null; }
      });
      if (st.ties.length) {
        st.phase = "choice"; st.turn = st.ties[0]; setTurn(st, st.turn);
        st.msg = "টাই! আত্মসমর্পণ (অর্ধেক ফেরত) নাকি ওয়ার?";
      } else CasinoWar.settle(st);
    },
    settle: function (st) {
      var details = [], winners = [];
      st.seats.forEach(function (u) {
        var d = st.deltas[u], txt;
        if (d === null) {
          if (st.warCards[u]) {
            var pr = rankOf(st.warCards[u]), dr = rankOf(st.warDealer);
            if (pr >= dr) { d = st.bets[u]; txt = "ওয়ার জিতেছে (মূল বাজি ১:১, ওয়ার বাজি ফেরত)"; }
            else { d = -st.bets[u] * 2; txt = "ওয়ারে হেরেছে"; }
          } else { d = 0; txt = "টাই — হিসাব হয়নি"; }
          st.deltas[u] = d;
        } else txt = d > 0 ? "বড় কার্ড — ১:১ জিতেছে" : "ছোট কার্ড — হেরেছে";
        if (d > 0) winners.push(u);
        details.push({ uid: u, delta: d, text: txt });
      });
      st.revealed = { dealer: st.dealerCard, players: st.cards, warDealer: st.warDealer, warPlayers: st.warCards };
      st.result = { deltas: st.deltas, winners: winners, details: details, text: "ডিলারের কার্ড " + st.dealerCard };
      st.phase = "result"; setTurn(st, null); st.ready = {}; st.msg = st.result.text;
    },
    cost: function (st, uid, a) { return a.type === "bet" ? a.amount : (a.type === "war" ? st.bets[uid] : 0); },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) CasinoWar.start(st);
        return { ok: true };
      }
      if (st.phase === "bet") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        var amt = Math.floor(Number(a.amount) || 0);
        if (amt < st.opts.minBet || amt > st.opts.maxBet) return { ok: false, error: "বাজি " + st.opts.minBet + "–" + st.opts.maxBet };
        st.bets[uid] = amt; CasinoWar.nextBet(st, uid); return { ok: true };
      }
      if (st.phase === "choice" && st.turn === uid) {
        if (a.type === "surrender") { st.decisions[uid] = "surrender"; st.deltas[uid] = -Math.ceil(st.bets[uid] / 2); }
        else if (a.type === "war") { st.decisions[uid] = "war"; st.warCards[uid] = true; st.deltas[uid] = null; }
        else return { ok: false, error: "আত্মসমর্পণ বা ওয়ার বাছুন" };
        var nextU = null;
        for (var k = 1; k <= st.ties.length; k++) {
          var u = st.ties[(st.ties.indexOf(uid) + k) % st.ties.length];
          if (!st.decisions[u]) { nextU = u; break; }
        }
        if (nextU) { setTurn(st, nextU); return { ok: true }; }
        // সব টাই খেলোয়াড় সিদ্ধান্ত নিয়েছে; কেউ ওয়ার চাইলে কার্ড বাঁটো
        var warPlayers = st.seats.filter(function (x) { return st.decisions[x] === "war"; });
        if (warPlayers.length) {
          for (var b = 0; b < 3; b++) draw(st); // পোড়ানো ৩ কার্ড
          st.warDealer = draw(st);
          warPlayers.forEach(function (x) { st.warCards[x] = draw(st); });
        }
        CasinoWar.settle(st); return { ok: true };
      }
      return { ok: false, error: "এখন আপনার পালা নয়" };
    },
    auto: function (st) {
      if (st.phase === "bet") return { type: "bet", amount: st.opts.minBet };
      if (st.phase === "choice") return { type: "surrender" };
      return null;
    },
    view: function (st, uid) {
      if (st.phase === "bet") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের বাজির অপেক্ষা…", []);
        var lo = st.opts.minBet, hi = st.opts.maxBet, mid = Math.min(hi, lo * 5);
        var amts = [lo, mid, hi].filter(function (v, i, arr) { return arr.indexOf(v) === i; });
        return V("আপনার বাজি কত?", amts.map(function (v) { return A("bet", "৳ " + v, v === lo ? "primary" : "", { amount: v }); }));
      }
      if (st.phase === "choice" && st.turn === uid) {
        return V("টাই হয়েছে! কী করবেন?", [A("war", "ওয়ার (আরও সমান বাজি)", "primary"), A("surrender", "আত্মসমর্পণ (অর্ধেক ফেরত)")]);
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("কার্ড খোলা হচ্ছে…", []);
    }
  };
  CasinoWar.pub = makePub(CasinoWar);

  /* =====================================================================
     ৫. তিন পাত্তি — বুট/অ্যান্টি, চাল, রেইজ, প্যাক, সাইড শো।
     ৩ কার্ডের হাত: ট্রেইল > পিওর সিকোয়েন্স > সিকোয়েন্স > কালার > পেয়ার > হাই কার্ড
     ===================================================================== */
  function eval3(cards) {
    var ranks = cards.map(rankOf).sort(function (a, b) { return b - a; });
    var suits = cards.map(suitOf);
    var flush = suits.every(function (s) { return s === suits[0]; });
    var u = ranks.filter(function (v, i) { return ranks.indexOf(v) === i; });
    var straight = false, high = ranks[0];
    if (u.length === 3) {
      if (ranks[0] - ranks[2] === 2) straight = true;
      else if (ranks[0] === 12 && ranks[1] === 1 && ranks[2] === 0) { straight = true; high = 1; }
    }
    var trail = ranks[0] === ranks[2], pair = u.length === 2, cat, name, tb;
    if (trail) { cat = 5; name = "ট্রেইল (তিন এক)"; tb = [ranks[0]]; }
    else if (straight && flush) { cat = 4; name = "পিওর সিকোয়েন্স"; tb = [high]; }
    else if (straight) { cat = 3; name = "সিকোয়েন্স"; tb = [high]; }
    else if (flush) { cat = 2; name = "কালার"; tb = ranks; }
    else if (pair) { var pr = ranks[0] === ranks[1] ? ranks[0] : ranks[1]; cat = 1; name = "পেয়ার"; tb = [pr, ranks.filter(function (r) { return r !== pr; })[0]]; }
    else { cat = 0; name = "হাই কার্ড"; tb = ranks; }
    return { cat: cat, tb: tb, name: name };
  }
  function cmpEval(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    for (var i = 0; i < Math.max(a.tb.length, b.tb.length); i++) {
      var x = a.tb[i] || 0, y = b.tb[i] || 0;
      if (x !== y) return x - y;
    }
    return 0;
  }
  var TeenPatti = {
    id: "teenpatti", name: "তিন পাত্তি", minP: 2, maxP: 10,
    tables: { normal: { ante: 20, maxStake: 640, type: "normal" }, vip: { ante: 100, maxStake: 3200, type: "vip" } },
    create: function (seats, opts) { var st = base("teenpatti", seats, opts); st.dealerIdx = 0; st.invested = {}; st._hands = {}; TeenPatti.start(st); return st; },
    start: function (st) {
      st.round++; st.phase = "ante"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st.pot = 0; st.stake = st.opts.ante; st.antes = {};
      st._hands = {}; st.seen = {}; st.packed = {}; st.invested = {};
      st.msg = "সবাই বুট (অ্যান্টি) বসান";
      setTurn(st, st.seats[st.dealerIdx % st.seats.length]);
    },
    counts: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] ? st._hands[u].length : 0; }); return o; },
    privateOf: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] || null; }); return o; },
    active: function (st) { return st.seats.filter(function (u) { return !st.packed[u] && st.antes[u]; }); },
    pay: function (st, uid, amt) { st.pot += amt; st.invested[uid] = (st.invested[uid] || 0) + amt; },
    nextTurn: function (st, fromUid) {
      var act = TeenPatti.active(st);
      if (act.length <= 1) { TeenPatti.finish(st, null); return; }
      var u = nextWhere(st.seats, fromUid, function (x) { return !st.packed[x]; });
      setTurn(st, u);
    },
    anteDone: function (st) {
      st.phase = "play"; st._hands = {}; st.stake = st.opts.ante; st.seen = {}; st.packed = {};   // বুটের টাকা পটে ও invested-এ থেকে যায়
      var first = st.seats[st.dealerIdx % st.seats.length];
      st.seats.forEach(function (u) { st._hands[u] = [draw(st), draw(st), draw(st)]; });
      setTurn(st, first);
      st.msg = "পালা করে কার্ড দেখো, চাল দাও, রেইজ করো বা প্যাক করো";
    },
    iface: function (st, uid) { return st.seen[uid] ? Math.max(1, st.stake) : Math.ceil(st.stake / 2); },
    finish: function (st, showdown) {
      var act = TeenPatti.active(st);
      var winner = null, ranked = [];
      if (showdown) {
        ranked = act.map(function (u) { return { uid: u, ev: eval3(st._hands[u]) }; }).sort(function (a, b) { return cmpEval(b.ev, a.ev); });
        winner = ranked[0].uid;
      } else winner = act[0];
      var deltas = {}, details = [];
      st.seats.forEach(function (u) {
        var inv = st.invested[u] || 0;
        var d = (u === winner ? st.pot : 0) - inv;
        deltas[u] = d;
        var txt = u === winner ? (showdown ? "সেরা হাত — " + eval3(st._hands[u]).name + " — পট নিয়েছে" : "বাকিরা প্যাক — পট নিয়েছে")
          : (inv ? "হেরেছে" : "অংশ নেয়নি");
        details.push({ uid: u, delta: d, text: txt, packed: !!st.packed[u] });
      });
      var rev = {};
      if (showdown) act.forEach(function (u) { rev[u] = st._hands[u]; }); else { rev[winner] = st._hands[winner]; }
      st.revealed = rev;
      st.result = { deltas: deltas, winners: [winner], details: details, text: "পট " + st.pot + " — " + (showdown ? eval3(st._hands[winner]).name + " জিতেছে" : "জিতেছে") };
      st.phase = "result"; setTurn(st, null); st.ready = {}; st.msg = st.result.text;
    },
    cost: function (st, uid, a) {
      if (a.type === "ante") return st.opts.ante;
      if (st.phase !== "play" || st.turn !== uid) return 0;
      if (a.type === "chaal") return TeenPatti.iface(st, uid);
      if (a.type === "raise") return TeenPatti.iface(st, uid) * 2;
      if (a.type === "sideshow") return TeenPatti.iface(st, uid);
      return 0;
    },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) { st.dealerIdx++; TeenPatti.start(st); }
        return { ok: true };
      }
      if (st.phase === "ante") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        st.antes[uid] = true; TeenPatti.pay(st, uid, st.opts.ante);
        var nxt = nextWhere(st.seats, uid, function (u) { return !st.antes[u]; });
        if (nxt) { setTurn(st, nxt); return { ok: true }; }
        TeenPatti.anteDone(st); return { ok: true };
      }
      if (st.phase !== "play" || st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
      if (a.type === "see") { st.seen[uid] = true; return { ok: true }; }
      if (a.type === "pack") {
        st.packed[uid] = true;
        var act = TeenPatti.active(st);
        if (act.length <= 1) { TeenPatti.finish(st, false); return { ok: true }; }
        TeenPatti.nextTurn(st, uid); return { ok: true };
      }
      if (a.type === "chaal") {
        TeenPatti.pay(st, uid, TeenPatti.iface(st, uid));
        TeenPatti.nextTurn(st, uid); return { ok: true };
      }
      if (a.type === "raise") {
        var cost = TeenPatti.iface(st, uid) * 2;
        TeenPatti.pay(st, uid, cost);
        var newStake = st.seen[uid] ? st.stake * 2 : st.stake * 2;
        st.stake = Math.min(newStake, st.opts.maxStake * 2);
        if (st.stake >= st.opts.maxStake) { TeenPatti.finish(st, true); return { ok: true }; }
        TeenPatti.nextTurn(st, uid); return { ok: true };
      }
      if (a.type === "sideshow") {
        if (!st.seen[uid]) return { ok: false, error: "সাইড শো-র আগে নিজের কার্ড দেখুন" };
        if (!a.target || a.target === uid || st.packed[a.target] || !st.seen[a.target] || !st._hands[a.target]) return { ok: false, error: "কার্ড দেখা অন্য খেলোয়াড় বাছুন" };
        TeenPatti.pay(st, uid, TeenPatti.iface(st, uid));
        var cmp = cmpEval(eval3(st._hands[uid]), eval3(st._hands[a.target]));
        var loser = cmp > 0 ? a.target : uid; // টাই হলে যিনি সাইড শো চেয়েছেন তিনি প্যাক
        st.packed[loser] = true;
        var act2 = TeenPatti.active(st);
        if (act2.length <= 1) { TeenPatti.finish(st, false); return { ok: true }; }
        TeenPatti.nextTurn(st, uid);
        return { ok: true };
      }
      return { ok: false, error: "চাল চেনা যায়নি" };
    },
    auto: function (st) {
      if (st.phase === "ante") return { type: "ante" };
      if (st.phase === "play" && st.turn) return { type: "pack" };
      return null;
    },
    view: function (st, uid, ctx) {
      if (st.phase === "ante") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের বুটের অপেক্ষা…", []);
        return V("বুট (অ্যান্টি) ৳" + st.opts.ante + " বসান", [A("ante", "বুট বসান ৳" + st.opts.ante, "primary")]);
      }
      if (st.phase === "play") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের পালা…", [], { stake: st.stake, pot: st.pot });
        var acts = [];
        if (!st.seen[uid]) acts.push(A("see", "কার্ড দেখো"));
        acts.push(A("chaal", (st.seen[uid] ? "চাল ৳" : "ব্লাইন্ড চাল ৳") + TeenPatti.iface(st, uid), "primary"));
        if (st.stake * 2 <= st.opts.maxStake) acts.push(A("raise", "রেইজ ৳" + TeenPatti.iface(st, uid) * 2));
        acts.push(A("pack", "প্যাক (ফোল্ড)"));
        st.seats.forEach(function (u) {
          if (u !== uid && st.seen[u] && !st.packed[u]) acts.push(A("sideshow", "সাইড শো", "", { target: u }));
        });
        return V("পট ৳" + st.pot + " · চাল ৳" + st.stake + (st.seen[uid] ? "" : " (তুমি ব্লাইন্ড)"), acts, { stake: st.stake, pot: st.pot, seen: !!st.seen[uid] });
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("…", []);
    }
  };
  TeenPatti.pub = makePub(TeenPatti);

  /* =====================================================================
     ৬. Texas Hold'em — নো-লিমিট, ব্লাইন্ড টেবিল অনুযায়ী, অল-ইন ও সাইড পট।
     ===================================================================== */
  function eval5(cards) {
    var ranks = cards.map(rankOf).sort(function (a, b) { return b - a; });
    var suits = cards.map(suitOf);
    var flush = suits.every(function (s) { return s === suits[0]; });
    var cnt = {}; ranks.forEach(function (r) { cnt[r] = (cnt[r] || 0) + 1; });
    var groups = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; });
    var uniq = ranks.filter(function (v, i) { return ranks.indexOf(v) === i; });
    var sh = -1;
    if (uniq.length === 5) {
      if (uniq[0] - uniq[4] === 4) sh = uniq[0];
      else if (uniq[0] === 12 && uniq[1] === 3 && uniq[4] === 0) sh = 3;
    }
    var cat, tb, name;
    if (sh >= 0 && flush) { cat = 8; tb = [sh]; name = "স্ট্রেট ফ্লাশ"; }
    else if (cnt[groups[0]] === 4) { cat = 7; tb = [groups[0], groups[1]]; name = "ফোর-অব-আ-কাইন্ড"; }
    else if (cnt[groups[0]] === 3 && cnt[groups[1]] === 2) { cat = 6; tb = [groups[0], groups[1]]; name = "ফুল হাউস"; }
    else if (flush) { cat = 5; tb = ranks; name = "ফ্লাশ"; }
    else if (sh >= 0) { cat = 4; tb = [sh]; name = "স্ট্রেট"; }
    else if (cnt[groups[0]] === 3) { cat = 3; tb = [groups[0]].concat(ranks.filter(function (r) { return r !== groups[0]; })); name = "থ্রি-অব-আ-কাইন্ড"; }
    else if (cnt[groups[0]] === 2 && cnt[groups[1]] === 2) { cat = 2; tb = [groups[0], groups[1], groups[2]]; name = "টু পেয়ার"; }
    else if (cnt[groups[0]] === 2) { cat = 1; tb = [groups[0]].concat(ranks.filter(function (r) { return r !== groups[0]; })); name = "ওয়ান পেয়ার"; }
    else { cat = 0; tb = ranks; name = "হাই কার্ড"; }
    return { cat: cat, tb: tb, name: name, cards: cards };
  }
  function bestOf(cards) {
    var best = null;
    for (var a = 0; a < cards.length - 4; a++)
      for (var b = a + 1; b < cards.length - 3; b++)
        for (var c = b + 1; c < cards.length - 2; c++)
          for (var d = c + 1; d < cards.length - 1; d++)
            for (var e = d + 1; e < cards.length; e++) {
              var ev = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
              if (!best || cmpEval(ev, best) > 0) best = ev;
            }
    return best;
  }
  var Holdem = {
    id: "holdem", name: "Texas Hold'em", minP: 2, maxP: 9,
    tables: { normal: { sb: 10, bb: 20, type: "normal" }, vip: { sb: 50, bb: 100, type: "vip" } },
    create: function (seats, opts, chips) { var st = base("holdem", seats, opts); st.chips = chips || {}; st.dealerIdx = -1; st._hands = {}; st._total = {}; Holdem.start(st); return st; },
    start: function (st) {
      st.round++; st.dealerIdx = (st.dealerIdx + 1) % st.seats.length;
      st.phase = "preflop"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st.community = []; st._hands = {}; st._total = {};
      var sb = st.opts.sb, bb = st.opts.bb;
      var n = st.seats.length;
      var di = st.dealerIdx;
      var sbIdx = n === 2 ? di : (di + 1) % n;
      var bbIdx = n === 2 ? (di + 1) % n : (di + 2) % n;
      st.players = {};
      st.seats.forEach(function (u) {
        st._hands[u] = [draw(st), draw(st)];
        st.players[u] = { folded: false, allIn: false, bet: 0, acted: false };
        st._total[u] = 0;
      });
      st.sbUid = st.seats[sbIdx]; st.bbUid = st.seats[bbIdx];
      Holdem.postBlind(st, st.sbUid, sb);
      Holdem.postBlind(st, st.bbUid, bb);
      st.currentBet = st.players[st.bbUid].bet;
      st.minRaise = bb; st.pot = st._total[st.sbUid] + st._total[st.bbUid];
      var first = n === 2 ? st.sbUid : nextWhere(st.seats, st.bbUid, function (u) { return !st.players[u].allIn; });
      setTurn(st, first);
      st.msg = "প্রি-ফ্লপ বাজি — ব্লাইন্ড " + sb + "/" + bb;
    },
    postBlind: function (st, uid, amt) {
      var chips = st.chips && st.chips[uid] != null ? st.chips[uid] : amt + 1;
      var pay = Math.min(amt, Math.max(0, chips));
      st.players[uid].bet = pay; st._total[uid] = pay;
      if (st.chips && st.chips[uid] != null) st.chips[uid] = chips - pay;
      if (pay < amt) st.players[uid].allIn = true;
    },
    counts: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] ? st._hands[u].length : 0; }); return o; },
    privateOf: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] || null; }); return o; },
    remaining: function (st, uid) { return st.chips && st.chips[uid] != null ? st.chips[uid] : 1e9; },
    canAct: function (st, uid) { var p = st.players[uid]; return p && !p.folded && !p.allIn; },
    needsAction: function (st, uid) { var p = st.players[uid]; return p && !p.folded && !p.allIn && (!p.acted || p.bet < st.currentBet); },
    put: function (st, uid, amt) {
      var p = st.players[uid], before = Holdem.remaining(st, uid);
      var pay = Math.min(amt, before);
      p.bet += pay; st._total[uid] = (st._total[uid] || 0) + pay; st.pot += pay;
      if (st.chips && st.chips[uid] != null) st.chips[uid] = before - pay;
      if (before - pay <= 0) p.allIn = true;
      return pay;
    },
    advance: function (st, fromUid) {
      var nxt = nextWhere(st.seats, fromUid, function (u) { return Holdem.needsAction(st, u); });
      if (nxt) { setTurn(st, nxt); return; }
      Holdem.endStreet(st);
    },
    endStreet: function (st) {
      var alive = st.seats.filter(function (u) { return Holdem.canAct(st, u); });
      var inHand = st.seats.filter(function (u) { return !st.players[u].folded; });
      if (inHand.length <= 1) { Holdem.showdown(st); return; }
      st.seats.forEach(function (u) { st.players[u].bet = 0; st.players[u].acted = false; });
      st.currentBet = 0; st.minRaise = st.opts.bb;
      if (alive.length <= 1) { // everyone else all-in: run out the board
        while (st.community.length < 5) st.community.push(draw(st));
        Holdem.showdown(st); return;
      }
      if (st.phase === "preflop") { st.phase = "flop"; st.community.push(draw(st), draw(st), draw(st)); }
      else if (st.phase === "flop") { st.phase = "turn"; st.community.push(draw(st)); }
      else if (st.phase === "turn") { st.phase = "river"; st.community.push(draw(st)); }
      else { Holdem.showdown(st); return; }
      var first = nextWhere(st.seats, st.seats[st.dealerIdx], function (u) { return Holdem.needsAction(st, u); });
      if (!first) { Holdem.endStreet(st); return; }
      setTurn(st, first);
      st.msg = st.phase === "flop" ? "ফ্লপ" : st.phase === "turn" ? "টার্ন" : "রিভার";
    },
    orderToUid: function (st, pred, fromUid) {
      var out = [], n = st.seats.length, start = st.seats.indexOf(fromUid);
      for (var k = 0; k < n; k++) {
        var u = st.seats[(start + k) % n];
        if (pred(u)) out.push(u);
      }
      return out;
    },
    showdown: function (st) {
      if (st.phase === "result") return;
      st.phase = "showdown"; setTurn(st, null);
      if (st.community.length < 5) while (st.community.length < 5) st.community.push(draw(st));
      var live = st.seats.filter(function (u) { return !st.players[u].folded; });
      var evals = {}, ranked = {};
      live.forEach(function (u) {
        evals[u] = bestOf(st._hands[u].concat(st.community));
        ranked[u] = evals[u];
      });
      // side pots
      var levels = st.seats.map(function (u) { return st._total[u] || 0; })
        .filter(function (v, i, arr) { return v > 0 && arr.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
      var winnings = {}, potInfo = [], prev = 0;
      levels.forEach(function (L) {
        var amount = 0;
        st.seats.forEach(function (u) { amount += Math.max(0, Math.min(st._total[u] || 0, L) - prev); });
        var elig = live.filter(function (u) { return (st._total[u] || 0) >= L; });
        if (amount > 0 && !elig.length) {
          // কেউ দাবি করেনি (যেমন বড় ব্লাইন্ড ফোল্ড করে দিয়েছে) — ওই টাকা ফেরত
          var payer = null;
          st.seats.forEach(function (u) { if ((st._total[u] || 0) > prev) payer = u; });
          if (payer) winnings[payer] = (winnings[payer] || 0) + amount;
          prev = L; return;
        }
        if (amount <= 0) { prev = L; return; }
        var best = null;
        elig.forEach(function (u) { if (!best || cmpEval(ranked[u], ranked[best]) > 0) best = u; });
        var winners = elig.filter(function (u) { return cmpEval(ranked[u], ranked[best]) === 0; });
        var share = Math.floor(amount / winners.length), rem = amount - share * winners.length;
        // odd chips: first winner left of dealer
        var order = Holdem.orderToUid(st, function (u) { return winners.indexOf(u) >= 0; }, st.seats[st.dealerIdx]);
        order.forEach(function (u, i) {
          var give = share + (i < rem ? 1 : 0);
          winnings[u] = (winnings[u] || 0) + give;
        });
        potInfo.push({ amount: amount, winners: winners, best: ranked[best].name });
        prev = L;
      });
      var deltas = {}, details = [], winList = [];
      st.seats.forEach(function (u) {
        var w = winnings[u] || 0, tot = st._total[u] || 0, d = w - tot;
        deltas[u] = d; if (w > 0) winList.push(u);
        details.push({
          uid: u, delta: d, text: st.players[u].folded ? "ফোল্ড" : (w > 0 ? (evals[u] ? evals[u].name + " — জিতেছে" : "জিতেছে") : (evals[u] ? evals[u].name + " — হেরেছে" : "হেরেছে")),
          won: w
        });
      });
      var rev = {};
      live.forEach(function (u) { rev[u] = st._hands[u]; });
      st.revealed = { community: st.community, players: rev, evals: live.map(function (u) { return { uid: u, name: evals[u].name, cards: evals[u].cards }; }) };
      var txt = winList.length ? winList.map(function (u) { return evals[u] ? evals[u].name : "ফোল্ডে জয়"; }).join(", ") : "—";
      st.result = { deltas: deltas, winners: winList, details: details, pots: potInfo, text: "পট " + st.pot + " — " + txt };
      st.phase = "result"; st.ready = {}; st.msg = st.result.text;
    },
    cost: function (st, uid, a) {
      if (st.phase === "result" || st.phase === "showdown" || !st.players || !st.turn) return 0;
      if (st.turn !== uid) return 0;
      var p = st.players[uid], chips = Holdem.remaining(st, uid);
      if (a.type === "call") return Math.min(st.currentBet - p.bet, chips);
      if (a.type === "raise") {
        var to = Math.floor(Number(a.amount) || 0);
        return Math.min(Math.max(0, to - p.bet), chips);
      }
      return 0;
    },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) Holdem.start(st);
        return { ok: true };
      }
      if (["preflop", "flop", "turn", "river"].indexOf(st.phase) < 0) return { ok: false, error: "এখন বাজির সময় নয়" };
      if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
      var p = st.players[uid], chips = Holdem.remaining(st, uid);
      if (a.type === "fold") {
        p.folded = true; p.acted = true;
      } else if (a.type === "check") {
        if (p.bet < st.currentBet) return { ok: false, error: "চেক করা যাবে না — কল বা ফোল্ড করুন" };
        p.acted = true;
      } else if (a.type === "call") {
        Holdem.put(st, uid, st.currentBet - p.bet); p.acted = true;
      } else if (a.type === "raise") {
        var to = Math.floor(Number(a.amount) || 0);
        var maxTo = p.bet + chips;
        if (to > maxTo) return { ok: false, error: "আপনার কাছে এত চিপস নেই" };
        if (to <= st.currentBet && to < maxTo) return { ok: false, error: "রেইজ কমপক্ষে ৳" + (st.currentBet + st.minRaise) + " হতে হবে" };
        var isAllIn = to === maxTo;
        if (!isAllIn && to < st.currentBet + st.minRaise) return { ok: false, error: "সর্বনিম্ন রেইজ ৳" + (st.currentBet + st.minRaise) };
        var inc = to - st.currentBet;
        Holdem.put(st, uid, to - p.bet); p.acted = true;
        if (inc >= st.minRaise) st.minRaise = inc;
        if (to > st.currentBet) st.currentBet = to;
      } else return { ok: false, error: "চাল চেনা যায়নি" };
      Holdem.advance(st, uid);
      return { ok: true };
    },
    auto: function (st) {
      if (st.phase === "result" || st.phase === "showdown") return null;
      var uid = st.turn; if (!uid) return null;
      var p = st.players[uid];
      return p.bet === st.currentBet ? { type: "check" } : { type: "fold" };
    },
    view: function (st, uid, ctx) {
      if (["preflop", "flop", "turn", "river"].indexOf(st.phase) >= 0) {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের পালা…", [], { pot: st.pot });
        var p = st.players[uid], chips = ctx && ctx.chips != null ? ctx.chips : 0;
        var toCall = Math.min(st.currentBet - p.bet, chips);
        var acts = [];
        if (p.bet === st.currentBet) acts.push(A("check", "চেক", "primary"));
        else acts.push(A("fold", "ফোল্ড"));
        if (toCall > 0) acts.push(A("call", "কল ৳" + toCall, p.bet === st.currentBet ? "" : "primary", { amount: toCall }));
        if (chips > toCall) {
          var minTo = st.currentBet + st.minRaise, maxTo = p.bet + chips;
          if (minTo <= maxTo) {
            acts.push(A("raise", "রেইজ ৳" + minTo, "", { amount: minTo }));
            var big = Math.min(maxTo, st.currentBet + st.minRaise * 2);
            if (big > minTo) acts.push(A("raise", "রেইজ ৳" + big, "", { amount: big }));
          }
          acts.push(A("raise", "অল-ইন ৳" + maxTo, "danger", { amount: maxTo }));
        }
        return V("পট ৳" + st.pot + " · কল করতে ৳" + toCall + " · আপনার চিপস ৳" + chips, acts, { pot: st.pot });
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("…", []);
    }
  };
  Holdem.pub = makePub(Holdem);

  /* =====================================================================
     ৭. থ্রি কার্ড পোকার — অ্যান্টি + পেয়ার প্লাস; ডিলার Q-6-4 বা তার ওপরে
     হলেই কোয়ালিফাই করে।
     ===================================================================== */
  function eval3p(cards) {
    var e = eval3(cards);
    var cat = e.cat === 4 ? 5 : e.cat === 5 ? 4 : e.cat; // SF(5) > trips(4) > straight(3) > flush(2) > pair(1) > high(0)
    var names = { 5: "স্ট্রেট ফ্লাশ", 4: "থ্রি-অব-আ-কাইন্ড", 3: "স্ট্রেট", 2: "ফ্লাশ", 1: "পেয়ার", 0: "হাই কার্ড" };
    return { cat: cat, tb: e.tb, name: names[cat] };
  }
  function p3Qualifies(ev) {
    if (ev.cat > 0) return true;
    if (ev.cat === 0) {
      var t = ev.tb; // [r1,r2,r3] desc; Q=10, 6=4, 4=2
      if (t[0] > 10) return true;
      if (t[0] < 10) return false;
      if (t[1] > 4) return true;
      if (t[1] < 4) return false;
      return t[2] >= 2;
    }
    return false;
  }
  function pairPlusPay(ev, stake) {
    var mult = [0, 1, 4, 6, 30, 40][ev.cat] || 0;
    return mult ? { profit: stake * mult, mult: mult } : { profit: -stake, mult: 0 };
  }
  var ThreeCard = {
    id: "threecard", name: "থ্রি কার্ড পোকার", minP: 1, maxP: 7,
    tables: { normal: { minBet: 10, maxBet: 500, type: "normal" }, vip: { minBet: 100, maxBet: 2000, type: "vip" } },
    create: function (seats, opts) { var st = base("threecard", seats, opts); st._hands = {}; ThreeCard.start(st); return st; },
    start: function (st) {
      st.round++; st.phase = "bet"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st.bets = {}; st._hands = {}; st.dealerHand = []; st.acted = {};
      st.msg = "অ্যান্টি বসান (পেয়ার প্লাস চাইলে বেছে নিন)"; setTurn(st, st.seats[0]);
    },
    counts: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] ? 3 : 0; }); return o; },
    privateOf: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] || null; }); return o; },
    nextBet: function (st, fromUid) {
      var u = nextWhere(st.seats, fromUid, function (x) { return !st.bets[x]; });
      if (u) { setTurn(st, u); return; }
      ThreeCard.deal(st);
    },
    deal: function (st) {
      st.dealerHand = [draw(st), draw(st), draw(st)];
      st.seats.forEach(function (u) { st._hands[u] = [draw(st), draw(st), draw(st)]; });
      st.phase = "play"; st.acted = {};
      setTurn(st, st.seats[0]);
      st.msg = "প্লে (অ্যান্টির সমান) নাকি ফোল্ড?";
    },
    settle: function (st) {
      var dEv = eval3p(st.dealerHand), dQual = p3Qualifies(dEv);
      var deltas = {}, details = [], winners = [], rev = {};
      st.seats.forEach(function (u) {
        var bt = st.bets[u], ev = eval3p(st._hands[u]), d = 0, parts = [];
        rev[u] = st._hands[u];
        if (bt.pairPlus) {
          var pp = pairPlusPay(ev, bt.ante);
          d += pp.profit;
          parts.push("পেয়ার প্লাস: " + (pp.profit >= 0 ? "+" + pp.profit : pp.profit));
        }
        if (!bt.played) {
          d -= bt.ante; parts.push("ফোল্ড — অ্যান্টি যায়");
        } else if (!dQual) {
          d += bt.ante; parts.push("ডিলার কোয়ালিফাই করেনি — অ্যান্টি ১:১, প্লে ফেরত");
        } else {
          var cmp = cmpEval(ev, dEv);
          if (cmp > 0) { d += bt.ante * 2; parts.push("জিতেছে — অ্যান্টি ও প্লে দুটোই ১:১"); }
          else if (cmp === 0) { parts.push("টাই — অ্যান্টি ও প্লে ফেরত"); }
          else { d -= bt.ante * 2; parts.push("হেরেছে — অ্যান্টি ও প্লে যায়"); }
        }
        deltas[u] = d; if (d > 0) winners.push(u);
        details.push({ uid: u, delta: d, text: parts.join(" · "), hand: ev.name, cards: st._hands[u] });
      });
      st.revealed = { dealer: st.dealerHand, players: rev, dealerHand: dEv.name, qualified: dQual };
      st.result = { deltas: deltas, winners: winners, details: details,
        text: "ডিলার: " + dEv.name + (dQual ? " — কোয়ালিফাই করেছে" : " — কোয়ালিফাই করেনি") };
      st.phase = "result"; setTurn(st, null); st.ready = {}; st.msg = st.result.text;
    },
    cost: function (st, uid, a) {
      if (st.phase === "bet" && a.type === "bet") return Math.floor(Number(a.amount) || 0) * (a.pairPlus ? 2 : 1);
      if (st.phase === "play" && st.turn === uid && a.type === "play") return st.bets[uid].ante;
      return 0;
    },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) ThreeCard.start(st);
        return { ok: true };
      }
      if (st.phase === "bet") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        var amt = Math.floor(Number(a.amount) || 0);
        if (amt < st.opts.minBet || amt > st.opts.maxBet) return { ok: false, error: "অ্যান্টি " + st.opts.minBet + "–" + st.opts.maxBet };
        st.bets[uid] = { ante: amt, pairPlus: !!a.pairPlus, played: false };
        ThreeCard.nextBet(st, uid); return { ok: true };
      }
      if (st.phase !== "play" || st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
      if (a.type === "play") st.bets[uid].played = true;
      else if (a.type === "fold") st.bets[uid].played = false;
      else return { ok: false, error: "প্লে বা ফোল্ড বাছুন" };
      var nxt = nextWhere(st.seats, uid, function (u) { return !st.acted[u]; });
      st.acted[uid] = true;
      if (nxt) { setTurn(st, nxt); return { ok: true }; }
      ThreeCard.settle(st); return { ok: true };
    },
    auto: function (st) {
      if (st.phase === "bet") return { type: "bet", amount: st.opts.minBet, pairPlus: false };
      if (st.phase === "play" && st.turn) return { type: "fold" };
      return null;
    },
    view: function (st, uid) {
      if (st.phase === "bet") {
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের অ্যান্টির অপেক্ষা…", []);
        var lo = st.opts.minBet, hi = st.opts.maxBet, mid = Math.min(hi, lo * 5);
        var amts = [lo, mid, hi].filter(function (v, i, arr) { return arr.indexOf(v) === i; });
        var acts = [];
        amts.forEach(function (v) {
          acts.push(A("bet", "অ্যান্টি ৳" + v, v === lo ? "primary" : "", { amount: v, pairPlus: false }));
          acts.push(A("bet", "অ্যান্টি + পেয়ার প্লাস ৳" + (v * 2), "", { amount: v, pairPlus: true }));
        });
        return V("অ্যান্টি বসান। চাইলে সমান অঙ্কের পেয়ার প্লাসও (জোড়া/রং/স্ট্রেটে বোনাস)।", acts);
      }
      if (st.phase === "play" && st.turn === uid) {
        var ante = st.bets[uid].ante;
        return V("প্লে করতে অ্যান্টির সমান ৳" + ante + " লাগবে, নাকি ফোল্ড?", [
          A("play", "প্লে ৳" + ante, "primary"), A("fold", "ফোল্ড")
        ]);
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("…", []);
    }
  };
  ThreeCard.pub = makePub(ThreeCard);

  /* =====================================================================
     ৮. কল ব্রিজ — বাংলাদেশি নিয়ম। ৪ জন, জুটি নেই, ১৩টা করে কার্ড।
     ইস্কাবন (♠) সবসময় তুরুপ। বাঁট ও খেলা ঘড়ির কাঁটার উল্টো দিকে।
     বাঁটদারের পরের জন প্রথমে কল দেয় (২–১২, পাস নেই) ও প্রথম চাল দেয়;
     পিঠ জিতলে সে-ই পরের চাল দেয় (ইস্কাবন দিয়েও চাল শুরু করা যায়)।
     কারও হাতে ইস্কাবন না থাকলে কলের আগেই আবার বাঁট, বাঁটদার একই।
     রঙ থাকলে রঙ (বড় কার্ডের বাধ্যবাধকতা নেই); রঙ না থাকলে ইস্কাবন,
     আগে ইস্কাবন পড়ে থাকলে তার চেয়ে বড় ইস্কাবন থাকলে সেটাই।
     পিঠ জেতে সবচেয়ে বড় ইস্কাবন; ইস্কাবন না পড়লে চালের রঙের সবচেয়ে বড় কার্ড।
     হিসাব: কলের সমান বা ১ বেশি পিঠ = পাস → +কল (৮+ কল হলে +১৩);
     কম বা ২ বেশি পিঠ = ভাঙা → −কল। প্রতি পয়েন্টে ১০ চিপস (মাইনাস চলে)।
     রাউন্ডের পর রাউন্ড মোট স্কোরে জমে; হোস্ট শেষ করলে মোট অনুযায়ী ফল।
     ===================================================================== */
  var CB = { MIN: 2, MAX: 12, CHIPS_PER_POINT: 10, BONUS: 13, BONUS_FROM: 8 };
  function cbPassed(callN, tricks) { return !!callN && (tricks === callN || tricks === callN + 1); }
  function cbPoints(callN, tricks) {
    if (!callN) return 0;
    return cbPassed(callN, tricks) ? (callN >= CB.BONUS_FROM ? CB.BONUS : callN) : -callN;
  }
  var CallBridge = {
    id: "callbridge", name: "কল ব্রিজ", minP: 4, maxP: 4, exact: true,
    tables: { normal: { ante: 20, type: "normal" }, vip: { ante: 100, type: "vip" } },
    create: function (seats, opts) {
      var st = base("callbridge", seats, opts);
      st.dealerIdx = 3; st._hands = {}; st.totals = {}; st.roundsPlayed = 0;
      seats.forEach(function (u) { st.totals[u] = 0; });
      CallBridge.start(st);
      return st;
    },
    start: function (st) {
      st.round++;
      st.dealerIdx = (st.dealerIdx + 1) % 4;          // বাঁট ঘড়ির কাঁটার উল্টো দিকে ঘোরে
      st.phase = "bid"; st.ready = {}; st.result = null; st.revealed = null; st.final = null;
      st.calls = {}; st.bidOrder = []; st.bidCount = 0; st.leader = null;
      st.trick = []; st.playerTricks = {}; st.history = []; st.lastTrick = null;
      st.seats.forEach(function (u) {
        if (st.totals[u] == null) st.totals[u] = 0;
        st.playerTricks[u] = 0;
      });
      CallBridge.deal(st);
      st.leader = CallBridge.firstSeat(st);
      setTurn(st, st.leader);
      st.msg = st.redealt
        ? "কারও হাতে ইস্কাবন ছিল না — আবার বাঁট হয়েছে (বাঁটদার একই)। এখন কলের পালা: ২ থেকে ১২, পাস নেই"
        : "নিলাম — প্রত্যেকে একবার নিজের কল দেবেন: ২ থেকে ১২, পাস নেই";
    },
    // বাঁটদারের পরের জন (ঘড়ির কাঁটার উল্টো দিকে) — প্রথমে কল দেয় ও প্রথম চাল দেয়
    firstSeat: function (st) { return st.seats[(st.dealerIdx + 1) % 4]; },
    nextSeat: function (st, uid) { return st.seats[(st.seats.indexOf(uid) + 1) % 4]; },
    deal: function (st) {
      var tries = 0;
      do {
        st.deck = shuffle(freshDeck()); st._hands = {}; tries++;
        st.seats.forEach(function (u) { st._hands[u] = []; });
        for (var k = 0; k < 13; k++) st.seats.forEach(function (u) { st._hands[u].push(draw(st)); });
      } while (tries < 400 && st.seats.some(function (u) {
        return !st._hands[u].some(function (c) { return suitOf(c) === 0; });   // কারও ইস্কাবন নেই → আবার বাঁট
      }));
      st.redealt = tries > 1;
    },
    counts: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] ? st._hands[u].length : 0; }); return o; },
    privateOf: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] || null; }); return o; },
    legal: function (st, uid, card) {
      var hand = (st.hands && st.hands[uid]) || (st._hands && st._hands[uid]);
      if (!hand || hand.indexOf(card) < 0) return "এই কার্ড আপনার হাতে নেই";
      if (st.trick && st.trick.length) {
        var led = suitOf(st.trick[0].card);
        if (suitOf(card) === led) return null;       // রং মিলিয়েছি — বড় কার্ড দিতেই হবে না
        if (hand.some(function (c) { return suitOf(c) === led; })) {
          return "রঙ মেলাতে হবে — আপনার কাছে " + SUITS[led] + " আছে, তাই " + SUITS[led] + " দিতে হবে";
        }
        var spades = st.trick.filter(function (p) { return suitOf(p.card) === 0; }).map(function (p) { return rankOf(p.card); });
        var topSpade = spades.length ? Math.max.apply(null, spades) : -1;
        if (hand.some(function (c) { return suitOf(c) === 0; })) {
          if (suitOf(card) !== 0) return "রঙ নেই — ইস্কাবন (♠) দিতেই হবে";
          if (topSpade >= 0 && rankOf(card) < topSpade &&
              hand.some(function (c) { return suitOf(c) === 0 && rankOf(c) > topSpade; })) {
            return "আগে " + RANKS[topSpade] + "♠ পড়েছে — তার চেয়ে বড় ইস্কাবন দিতে হবে";
          }
          return null;
        }
        return null;                                 // রঙও নেই, ইস্কাবনও নেই — যেকোনো কার্ড
      }
      return null;                                   // চাল শুরু: ইস্কাবন দিয়েও শুরু করা যায়
    },
    playCard: function (st, uid, card) {
      var err = CallBridge.legal(st, uid, card);
      if (err) return { ok: false, error: err };
      var hand = st._hands[uid];
      hand.splice(hand.indexOf(card), 1);
      st.trick.push({ uid: uid, card: card });
      if (st.trick.length < 4) { setTurn(st, CallBridge.nextSeat(st, uid)); return { ok: true }; }
      var best = st.trick[0];
      st.trick.forEach(function (p) {
        var ps = suitOf(p.card), bs = suitOf(best.card);
        if (ps === 0 && bs !== 0) best = p;
        else if (ps === bs && rankOf(p.card) > rankOf(best.card)) best = p;
      });
      st.playerTricks[best.uid] = (st.playerTricks[best.uid] || 0) + 1;
      st.lastTrick = { winner: best.uid, cards: st.trick.slice() };
      st.history = (st.history || []).concat([{ winner: best.uid, cards: st.trick.slice() }]);
      st.trick = [];
      if (st._hands[st.seats[0]].length === 0) { CallBridge.settle(st); return { ok: true }; }
      setTurn(st, best.uid); return { ok: true };
    },
    settle: function (st) {
      var points = {}, deltas = {}, details = [], totals = {}, rev = {}, winners = [];
      st.seats.forEach(function (u) {
        var callN = st.calls[u] || 0, tricks = st.playerTricks[u] || 0;
        var pts = cbPoints(callN, tricks);
        points[u] = pts;
        deltas[u] = pts * CB.CHIPS_PER_POINT;
        st.totals[u] = (st.totals[u] || 0) + pts;
        totals[u] = st.totals[u];
        rev[u] = st._hands[u];
        if (pts > 0) winners.push(u);
        details.push({ uid: u, call: callN, tricks: tricks, points: pts, delta: deltas[u], total: totals[u],
          text: cbPassed(callN, tricks)
            ? "কল " + callN + " পাস · " + tricks + " পিঠ · পয়েন্ট +" + pts + " · মোট " + totals[u]
            : "কল " + callN + " ভাঙা · " + tricks + " পিঠ · পয়েন্ট −" + callN + " · মোট " + totals[u] });
      });
      st.roundsPlayed = (st.roundsPlayed || 0) + 1;
      st.revealed = rev;
      st.score = { calls: clone(st.calls), points: points, tricks: clone(st.playerTricks), totals: clone(st.totals) };
      st.result = {
        deltas: deltas, points: points, winners: winners, details: details, totals: clone(st.totals),
        chipsPerPoint: CB.CHIPS_PER_POINT,
        text: "রাউন্ড " + st.round + " শেষ — প্রতি পয়েন্টে " + CB.CHIPS_PER_POINT + " চিপস যোগ/বিয়োগ হয়েছে"
      };
      st.phase = "result"; st.ready = {}; setTurn(st, null); st.msg = st.result.text;
    },
    finish: function (st) {
      var order = st.seats.slice().sort(function (a, b) { return (st.totals[b] || 0) - (st.totals[a] || 0); });
      var top = st.totals[order[0]] || 0;
      var winners = order.filter(function (u) { return (st.totals[u] || 0) === top; });
      var ranking = order.map(function (u, i) {
        return { uid: u, pos: i + 1, total: st.totals[u] || 0, chips: (st.totals[u] || 0) * CB.CHIPS_PER_POINT, winner: winners.indexOf(u) >= 0 };
      });
      st.final = {
        ranking: ranking, winners: winners, top: top, rounds: st.roundsPlayed || 0,
        text: winners.length > 1
          ? "খেলা শেষ — " + winners.length + " জন যুগ্ম বিজয়ী (" + top + " পয়েন্ট)"
          : "খেলা শেষ — " + top + " পয়েন্ট নিয়ে বিজয়ী একজন"
      };
      st.phase = "ended"; st.ready = {}; setTurn(st, null); st.msg = st.final.text;
    },
    cost: function () { return 0; },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        if (st.phase !== "result") return { ok: false, error: "রাউন্ড শেষ হলে তবে পরের রাউন্ড" };
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) CallBridge.start(st);
        return { ok: true };
      }
      if (a.type === "endgame") {
        if (!st.opts || !st.opts.hostUid || uid !== st.opts.hostUid) return { ok: false, error: "শুধু হোস্ট খেলা শেষ করতে পারবেন" };
        if (st.phase !== "result") return { ok: false, error: "রাউন্ড শেষ হলে তবে খেলা শেষ করা যাবে" };
        CallBridge.finish(st);
        return { ok: true };
      }
      if (a.type === "restart") {
        if (!st.opts || !st.opts.hostUid || uid !== st.opts.hostUid) return { ok: false, error: "শুধু হোস্ট নতুন খেলা শুরু করতে পারবেন" };
        st.totals = {}; st.seats.forEach(function (u) { st.totals[u] = 0; });
        st.round = 0; st.roundsPlayed = 0; st.roundsPlayed = 0;
        CallBridge.start(st);
        return { ok: true };
      }
      if (st.phase === "bid") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        if (st.calls[uid] != null) return { ok: false, error: "কল একবারই দেওয়া যায় — পরে বদলানো যাবে না" };
        if (a.type !== "call") return { ok: false, error: "কল ২ থেকে ১২-এর মধ্যে দিতে হবে — পাস নেই" };
        var n = Number(a.n);
        if (Math.floor(n) !== n || n < CB.MIN || n > CB.MAX) return { ok: false, error: "কল " + CB.MIN + " থেকে " + CB.MAX + "-এর মধ্যে হতে হবে" };
        st.calls[uid] = n;
        st.bidOrder.push(uid); st.bidCount = st.bidOrder.length;
        if (st.bidCount >= st.seats.length) {
          st.phase = "play"; st.trick = [];
          st.leader = CallBridge.firstSeat(st);
          setTurn(st, st.leader);
          st.msg = "সবার কল দেখা যাচ্ছে। বাঁটদারের পরের জন প্রথম চাল দেবেন; ইস্কাবন ♠ সবসময় তুরুপ।";
          return { ok: true };
        }
        setTurn(st, CallBridge.nextSeat(st, uid));
        return { ok: true };
      }
      if (st.phase === "play") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        if (a.type !== "play") return { ok: false, error: "কার্ড ফেলুন" };
        return CallBridge.playCard(st, uid, a.card);
      }
      return { ok: false, error: "এখন খেলা চলছে না" };
    },
    auto: function (st) {
      if (st.phase === "bid") {
        if (!st.turn || st.calls[st.turn] != null) return null;
        return { type: "call", n: 5 };
      }
      if (st.phase === "play" && st.turn) {
        var hand = (st._hands && st._hands[st.turn]) || (st.hands && st.hands[st.turn]) || [];
        if (!hand.length) return null;
        var good = hand.filter(function (c) { return !CallBridge.legal(st, st.turn, c); });
        var pool = good.length ? good : hand;
        var low = pool.slice().sort(function (a, b) { return rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b); })[0];
        return { type: "play", card: low };
      }
      return null;
    },
    view: function (st, uid) {
      var calls = st.calls || {}, totals = st.totals || {};
      if (st.phase === "bid") {
        if (st.turn !== uid) return V("নিলাম চলছে… সবাই নিজের কল দিচ্ছেন। সব কল টেবিলে দেখা যাচ্ছে।", [], { calls: calls, totals: totals });
        var acts = [];
        for (var n = CB.MIN; n <= CB.MAX; n++) acts.push(A("call", "কল " + n + (n >= CB.BONUS_FROM ? " (পাসে +১৩)" : " (+" + n + ")"), n === 5 ? "primary" : "", { n: n }));
        return V("আপনার কল কত? ২ থেকে ১২ — পাস নেই, একবার দিলে বদলানো যাবে না। সবার কল সবাই দেখতে পাবে।", acts, { calls: calls, totals: totals });
      }
      if (st.phase === "play") {
        if (st.turn !== uid) {
          return V("অন্য খেলোয়াড়ের পালা… (ইস্কাবন ♠ সবসময় তুরুপ)", [], { trick: st.trick, playerTricks: st.playerTricks, calls: calls, totals: totals });
        }
        var hand = (st.hands && st.hands[uid]) || [];
        var acts2 = [];
        var lead = !(st.trick && st.trick.length);
        hand.forEach(function (c) {
          var err = CallBridge.legal({ trick: st.trick || [], hands: (function () { var o = {}; o[uid] = hand; return o; })() }, uid, c);
          acts2.push(A("play", c, err ? "dim" : (lead || (st.trick && st.trick.length === 3) ? "primary" : ""), { card: c }));
        });
        var prompt = lead
          ? "আপনি প্রথম চাল দেবেন — ইস্কাবন ♠ দিয়ে শুরু করাও যায়"
          : "রঙ থাকলে রঙ দিন; না থাকলে ইস্কাবন ♠ দিন — ভুল কার্ডে চাপলে কারণ দেখিয়ে আটকে দেবে";
        return V(prompt, acts2, { trick: st.trick, playerTricks: st.playerTricks, calls: calls, totals: totals, hand: hand });
      }
      if (st.phase === "result") {
        var lines = (st.result.details || []).map(function (x) { return x.text; });
        if (st.ready[uid]) return V("পরের রাউন্ডের অপেক্ষা…", [], { totals: totals, calls: calls, playerTricks: st.playerTricks });
        return V(st.result.text + " · " + lines.join(" · "), [A("next", "পরের রাউন্ড", "primary")], { totals: totals, calls: calls, playerTricks: st.playerTricks });
      }
      if (st.phase === "ended") {
        return V((st.final && st.final.text) || "খেলা শেষ", [], { totals: totals });
      }
      return V("…", [], { totals: totals, calls: calls });
    }
  };
  CallBridge.cbPoints = cbPoints;
  CallBridge.CB = CB;
  CallBridge.pub = makePub(CallBridge);

  /* =====================================================================
     ৯. স্পেডস — ৪ জন, ২ দল। ডাক ০–১৩ (০ = নিল)। স্পেডস সর্বদা তুরুপ।
     দল ডাক পূরণ করলে bid×১০ + ওভারট্রিক = ব্যাগ (প্রতি ব্যাগ ১ পয়েন্ট)।
     ব্যাগ ১০ হলে −১০০ ও ব্যাগ শূন্য। ডাক ফেললে −bid×১০। নিল সফল +১০০, ব্যর্থ −১০০।
     ===================================================================== */
  var Spades = {
    id: "spades", name: "স্পেডস", minP: 4, maxP: 4, exact: true,
    tables: { normal: { ante: 20, type: "normal" }, vip: { ante: 100, type: "vip" } },
    create: function (seats, opts) {
      var st = base("spades", seats, opts); st.dealerIdx = 3; st._hands = {};
      st.scores = [0, 0]; st.bags = [0, 0];
      Spades.start(st); return st;
    },
    start: function (st) {
      st.round++; st.dealerIdx = (st.dealerIdx + 1) % 4;
      st.phase = "bid"; st.ready = {}; st.result = null; st.revealed = null;
      st.deck = shuffle(freshDeck()); st._hands = {}; st.bids = {}; st.trick = []; st.spadesBroken = false;
      st.playerTricks = {}; st.teamTricks = [0, 0]; st.roundScore = null; st.nilResult = null;
      st.seats.forEach(function (u) { st._hands[u] = []; st.playerTricks[u] = 0; });
      for (var k = 0; k < 13; k++) st.seats.forEach(function (u) { st._hands[u].push(draw(st)); });
      setTurn(st, st.seats[(st.dealerIdx + 1) % 4]);
      st.msg = "ডাক দিন: ০ (নিল) থেকে ১৩";
    },
    counts: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] ? st._hands[u].length : 0; }); return o; },
    privateOf: function (st) { var o = {}; st.seats.forEach(function (u) { o[u] = st._hands[u] || null; }); return o; },
    teamOf: function (st, uid) { return st.seats.indexOf(uid) % 2; },
    nextSeat: function (st, uid) { return st.seats[(st.seats.indexOf(uid) + 1) % 4]; },
    endBid: function (st) {
      st.teamBid = [0, 0];
      st.seats.forEach(function (u) { var b = st.bids[u], t = Spades.teamOf(st, u); if (b > 0) st.teamBid[t] += b; });
      st.phase = "play"; st.trick = [];
      setTurn(st, st.seats[(st.dealerIdx + 1) % 4]);
      st.msg = "স্পেডস তুরুপ · দল ১ ডাক " + st.teamBid[0] + " · দল ২ ডাক " + st.teamBid[1];
    },
    legal: function (st, uid, card) {
      var hand = (st.hands && st.hands[uid]) || (st._hands && st._hands[uid]);
      if (!hand || hand.indexOf(card) < 0) return "এই কার্ড আপনার হাতে নেই";
      if (st.trick.length) {
        var led = suitOf(st.trick[0].card);
        if (suitOf(card) !== led && hand.some(function (c) { return suitOf(c) === led; })) return "লিড করা রং (" + SUITS[led] + ") দিতে হবে";
      } else if (suitOf(card) === 0 && !st.spadesBroken && hand.some(function (c) { return suitOf(c) !== 0; })) {
        return "স্পেডস ভাঙার আগে স্পেডস লিড করা যাবে না";
      }
      return null;
    },
    playCard: function (st, uid, card) {
      var err = Spades.legal(st, uid, card);
      if (err) return { ok: false, error: err };
      var hand = st._hands[uid];
      hand.splice(hand.indexOf(card), 1);
      if (suitOf(card) === 0) st.spadesBroken = true;
      st.trick.push({ uid: uid, card: card });
      if (st.trick.length < 4) { setTurn(st, Spades.nextSeat(st, uid)); return { ok: true }; }
      var ledSuit = suitOf(st.trick[0].card), best = st.trick[0];
      st.trick.forEach(function (p) {
        var ps = suitOf(p.card), bs = suitOf(best.card);
        if (ps === 0 && bs !== 0) best = p;
        else if (ps === bs && ps !== 0 && rankOf(p.card) > rankOf(best.card)) best = p;
        else if (ps === 0 && bs === 0 && rankOf(p.card) > rankOf(best.card)) best = p;
      });
      st.playerTricks[best.uid] = (st.playerTricks[best.uid] || 0) + 1;
      st.teamTricks[Spades.teamOf(st, best.uid)]++;
      st.lastTrick = { winner: best.uid, cards: st.trick.slice() };
      st.trick = [];
      if (st._hands[st.seats[0]].length === 0) { Spades.settle(st); return { ok: true }; }
      setTurn(st, best.uid); return { ok: true };
    },
    settle: function (st) {
      var roundScore = [0, 0], nilResult = [], rev = {}, deltas = {}, details = [], winners = [];
      [0, 1].forEach(function (t) {
        var tt = st.teamTricks[t], bid = st.teamBid[t];
        if (tt >= bid) {
          roundScore[t] += bid * 10;
          var over = tt - bid;
          st.bags[t] += over;
          while (st.bags[t] >= 10) { roundScore[t] -= 100; st.bags[t] -= 10; }
        } else roundScore[t] -= bid * 10;
      });
      st.seats.forEach(function (u) {
        var b = st.bids[u], t = Spades.teamOf(st, u), tk = st.playerTricks[u] || 0;
        if (b === 0) {
          if (tk === 0) { roundScore[t] += 100; nilResult.push({ uid: u, ok: true }); }
          else { roundScore[t] -= 100; nilResult.push({ uid: u, ok: false }); }
        }
        rev[u] = st._hands[u];
      });
      st.scores[0] += roundScore[0]; st.scores[1] += roundScore[1];
      var ante = st.opts.ante, winTeam = roundScore[0] > roundScore[1] ? 0 : roundScore[1] > roundScore[0] ? 1 : -1;
      st.seats.forEach(function (u) {
        var t = Spades.teamOf(st, u);
        deltas[u] = winTeam < 0 ? 0 : (t === winTeam ? ante : -ante);
        if (t === winTeam) winners.push(u);
        details.push({ uid: u, delta: deltas[u], text: "দল " + (t + 1) + " · " + (st.playerTricks[u] || 0) + " হাত" + (st.bids[u] === 0 ? " (নিল)" : "") });
      });
      var txt = "দল ১: " + (roundScore[0] >= 0 ? "+" : "") + roundScore[0] + " (মোট " + st.scores[0] + ", ব্যাগ " + st.bags[0] + ") · দল ২: " + (roundScore[1] >= 0 ? "+" : "") + roundScore[1] + " (মোট " + st.scores[1] + ", ব্যাগ " + st.bags[1] + ")";
      if (winTeam < 0) txt += " · রাউন্ড ড্র — চিপস ফেরত";
      st.revealed = rev; st.roundScore = roundScore; st.nilResult = nilResult;
      st.result = { deltas: deltas, winners: winners, details: details, text: txt, roundScore: roundScore };
      st.phase = "result"; st.ready = {}; setTurn(st, null); st.msg = txt;
    },
    cost: function () { return 0; },
    act: function (st, uid, a) {
      a = a || {};
      if (a.type === "next") {
        st.ready[uid] = true;
        if (a.force || st.seats.every(function (u) { return st.ready[u]; })) Spades.start(st);
        return { ok: true };
      }
      if (st.phase === "bid") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        if (a.type !== "bid") return { ok: false, error: "ডাক দিন" };
        var n = Math.floor(Number(a.n));
        if (!(n >= 0 && n <= 13)) return { ok: false, error: "ডাক ০ থেকে ১৩" };
        st.bids[uid] = n;
        var nxt = nextWhere(st.seats, uid, function (u) { return st.bids[u] === undefined; });
        if (nxt) { setTurn(st, nxt); return { ok: true }; }
        Spades.endBid(st); return { ok: true };
      }
      if (st.phase === "play") {
        if (st.turn !== uid) return { ok: false, error: "এখন আপনার পালা নয়" };
        if (a.type !== "play") return { ok: false, error: "কার্ড ফেলুন" };
        return Spades.playCard(st, uid, a.card);
      }
      return { ok: false, error: "এখন খেলা চলছে না" };
    },
    auto: function (st) {
      if (st.phase === "bid") return { type: "bid", n: 1 };
      if (st.phase === "play" && st.turn) {
        var hand = (st._hands && st._hands[st.turn]) || (st.hands && st.hands[st.turn]) || [];
        if (!hand.length) return null;
        var opts = hand.filter(function (c) { return !Spades.legal(st, st.turn, c); });
        var pool = opts.length ? opts : hand;
        var low = pool.slice().sort(function (a, b) { return suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b); })[0];
        return { type: "play", card: low };
      }
      return null;
    },
    view: function (st, uid) {
      if (st.phase === "bid") {
        if (st.turn !== uid) return V("ডাক চলছে…", []);
        var acts = [A("bid", "নিল (০)", "danger", { n: 0 })];
        for (var n = 1; n <= 8; n++) acts.push(A("bid", String(n), n === 3 ? "primary" : "", { n: n }));
        acts.push(A("bid", "৯", "", { n: 9 }), A("bid", "১০", "", { n: 10 }), A("bid", "১১", "", { n: 11 }), A("bid", "১২", "", { n: 12 }), A("bid", "১৩", "", { n: 13 }));
        return V("আপনি কত হাত নেবেন? (০ = নিল — একটাও নয়)", acts);
      }
      if (st.phase === "play") {
        var myBid = st.bids ? st.bids[uid] : null;
        if (st.turn !== uid) return V("অন্য খেলোয়াড়ের পালা…", [], { trick: st.trick, teamTricks: st.teamTricks, spadesBroken: st.spadesBroken });
        var hand = (st.hands && st.hands[uid]) || [];
        var acts2 = hand.map(function (c) {
          var err = Spades.legal(st, uid, c);
          return A("play", c, err ? "dim" : "primary", { card: c, disabled: !!err });
        });
        return V(st.trick && st.trick.length ? "রং মিলিয়ে কার্ড ফেলুন" : (st.spadesBroken ? "নতুন ট্রিক শুরু — কার্ড ফেলুন" : "স্পেডস ভাঙা নেই — অন্য রং দিয়ে শুরু করুন"), acts2,
          { trick: st.trick, teamTricks: st.teamTricks, spadesBroken: st.spadesBroken, myBid: myBid });
      }
      if (st.phase === "result") return st.ready[uid] ? V("পরের রাউন্ডের অপেক্ষা…", []) : V(st.result.text, [A("next", "পরের রাউন্ড", "primary")]);
      return V("…", []);
    }
  };
  Spades.pub = makePub(Spades);

  var ENGINES = {
    blackjack: Blackjack, baccarat: Baccarat, roulette: Roulette, casinowar: CasinoWar,
    teenpatti: TeenPatti, holdem: Holdem, threecard: ThreeCard, callbridge: CallBridge, spades: Spades
  };

  window.CasinoEngine = {
    TURN_MS: TURN_MS, RANKS: RANKS, SUITS: SUITS,
    get: function (id) { return ENGINES[id] || null; },
    all: ENGINES,
    CB: CB, cbPoints: cbPoints,
    rankOf: rankOf, suitOf: suitOf, bjTotal: bjTotal,
    eval3: eval3, eval3p: eval3p, eval5: eval5, bestOf: bestOf, cmpEval: cmpEval
  };
})();
