/* =====================================================================
   scores.js — খাতা-কলমের বদলে স্কোর (৭টা মোড)
     হাজারী (পুরনো মোড অটুট) · কল ব্রিজ · টোয়েন্টি নাইন · স্পেডস ·
     হার্টস · রামি / জিন রামি · ইন্টারন্যাশনাল ব্রিজ (কন্ট্রাক্ট বেছে স্কোর)
   সব মোড: নাম · রাউন্ড যোগ · ভুল ঠিক · লাইভ স্ট্যান্ডিং · বিজয়ী · সেভ ও resume
   পুরনো হাজারী ডাটা (hazari_v1_save) এখানে ছোঁয়া হয় না।
   ===================================================================== */
(function () {
  "use strict";
  var KEY = "hazari_scores_v2";
  var BN = "০১২৩৪৫৬৭৮৯";
  function bn(v) { return String(v).replace(/[0-9]/g, function (d) { return BN.charAt(+d); }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function HZ() { return window.HZ || { showScreen: function () {}, showToast: function (m) { console.log(m); }, bn: bn, escapeHtml: esc, launchConfetti: function () {} }; }
  function go(id) { HZ().showScreen(id); }
  function toast(m, ms) { HZ().showToast(m, ms || 2800); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null") || { current: null, saved: {} }; } catch (e) { return { current: null, saved: {} }; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }

  // কল ব্রিজ (বাংলাদেশি নিয়ম): কল ২–১২, পাস নেই; পিঠের যোগ ১৩।
  // কলের সমান বা ১ বেশি পিঠ = পাস → +কল (৮+ হলে +১৩); কম বা ২ বেশি = ভাঙা → −কল।
  var CB = { MIN: 2, MAX: 12, BONUS_FROM: 8, BONUS: 13 };
  function cbScore(callN, tricks) {
    var passed = tricks === callN || tricks === callN + 1;
    return passed ? (callN >= CB.BONUS_FROM ? CB.BONUS : callN) : -callN;
  }
  var MODES = [
    { id: "hazari", name: "হাজারী", emoji: "🏆", players: 4, teams: false, target: 1000, note: "৪ জন · প্রতি রাউন্ডের মোট ৩৬০ · আগে ১০০০", old: true },
    { id: "callbridge", name: "কল ব্রিজ", emoji: "🌉", players: 4, teams: false, target: 0, note: "৪ জন আলাদা · ♠ ইস্কাবন তুরুপ · কল ২–১২ · পিঠের যোগ ১৩ · পাস = +কল (৮+ হলে +১৩), ভাঙলে −কল" },
    { id: "twentynine", name: "টোয়েন্টি নাইন", emoji: "🔢", players: 4, teams: true, target: 0, note: "৪ জন (২ জুটি) · ডাক ১৬–২৮ · জিতলে +ডাক, হারলে বিপক্ষ +ডাক" },
    { id: "spades", name: "স্পেডস", emoji: "♠️", players: 4, teams: true, target: 500, note: "৪ জন (২ দল) · ডাক/নিল · ব্যাগ ১০ = −১০০" },
    { id: "hearts", name: "হার্টস", emoji: "♥️", players: 4, teams: false, target: 100, lowWins: true, note: "৪ জন · প্রতি রাউন্ড মোট ২৬ · কম পয়েন্ট জেতে" },
    { id: "rummy", name: "রামি / জিন রামি", emoji: "🧮", players: 2, teams: false, target: 101, lowWins: true, variablePlayers: [2, 3, 4], note: "২–৪ জন · যার পয়েন্ট কম সে জেতে" },
    { id: "bridge", name: "ইন্টারন্যাশনাল ব্রিজ", emoji: "🌐", players: 4, teams: true, target: 0, contract: true, note: "৪ জন (২ জুটি) · কন্ট্রাক্ট বেছে দিলেই স্কোর" }
  ];
  var S = { mode: null, game: null, screen: "screen-scores" };

  function modeDef(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return null; }

  /* ---------------- hub ---------------- */
  function openScores() {
    S.mode = null;
    go("screen-scores");
    window.scrollTo(0, 0);
    renderScoresHub();
  }
  function renderScoresHub() {
    var host = $("#scores-body"); if (!host) return;
    var data = load();
    var h = '<div class="sc-head"><button class="g-back" data-sc="more">← আরও</button><h2>🧮 স্কোর খাতা</h2>' +
      '<p class="subtext">খাতা-কলম ছাড়া স্কোর রাখুন। নাম দিন, রাউন্ড যোগ করুন, ভুল হলে ঠিক করুন — সব ফোনে সেভ থাকবে। পুরনো হাজারীর খেলা আগের মতোই “স্কোর” ট্যাবে আছে।</p></div>';
    if (data.current) {
      var c = data.current, cm = modeDef(c.modeId);
      var tot = totals(c);
      var lead = leaderIndex(c, tot);
      h += '<div class="panel sc-resume"><h3>▶ চলতি খেলা: ' + cm.emoji + ' ' + esc(cm.name) + '</h3>' +
        '<p class="subtext">রাউন্ড ' + bn(c.rounds.length) + ' · ' + c.players.map(function (p, i) { return esc(p.name) + " " + bn(tot[i]); }).join(" · ") + '</p>' +
        '<div class="btn-row"><button class="btn btn-primary" data-sc="resume">চালিয়ে যান</button><button class="btn btn-outline" data-sc="discard">মুছে ফেলুন</button></div></div>';
    }
    h += '<div class="sc-grid">';
    MODES.forEach(function (m) {
      var saved = data.saved[m.id];
      h += '<button class="sc-mode" data-sc="mode" data-mode="' + m.id + '" id="sc-mode-' + m.id + '">' +
        '<span class="sc-emoji">' + m.emoji + '</span><b>' + esc(m.name) + '</b><small>' + esc(m.note) + '</small>' +
        (saved && saved.rounds && saved.rounds.length ? '<em>সেভ আছে · রাউন্ড ' + bn(saved.rounds.length) + '</em>' : '') +
        (m.old ? '<em class="sc-old">পুরনো হাজারীর ডাটা অটুট</em>' : '') + '</button>';
    });
    h += '</div>';
    host.innerHTML = h;
  }

  /* ---------------- new game setup ---------------- */
  function openMode(id) {
    var m = modeDef(id); if (!m) return;
    if (m.old) {
      // পুরনো হাজারীর স্কোরবোর্ডে পাঠাই — সেটার ডাটা/ফরম্যাটে হাত দেওয়া হয় না
      HZ().goScore ? HZ().goScore() : go("screen-setup");
      return;
    }
    var data = load();
    if (data.saved[id] && data.saved[id].rounds && data.saved[id].rounds.length) {
      S.mode = m;
      showSavedPrompt(m, data.saved[id]);
      return;
    }
    startSetup(m);
  }
  function showSavedPrompt(m, saved) {
    var host = $("#scores-body");
    go("screen-scores");
    var h = '<div class="sc-head"><button class="g-back" data-sc="hub">← স্কোর খাতা</button><h2>' + m.emoji + ' ' + esc(m.name) + '</h2></div>' +
      '<div class="panel"><h3>সেভ করা খেলা পাওয়া গেছে</h3><p class="subtext">' + bn(saved.rounds.length) + ' রাউন্ড খেলা হয়েছে। ' +
      saved.players.map(function (p) { return esc(p.name); }).join(" · ") + '</p>' +
      '<div class="btn-row"><button class="btn btn-primary" data-sc="load-saved" data-mode="' + m.id + '">চালিয়ে যান</button>' +
      '<button class="btn btn-outline" data-sc="new-anyway" data-mode="' + m.id + '">নতুন খেলা শুরু করুন</button>' +
      '<button class="btn btn-danger-outline" data-sc="delete-saved" data-mode="' + m.id + '">সেভ মুছুন</button></div></div>';
    host.innerHTML = h;
  }
  function startSetup(m) {
    S.mode = m;
    go("screen-scores");
    var host = $("#scores-body");
    var n = m.players;
    var names = ["রাফি", "মিম", "সাদিয়া", "তানভীর"];
    var h = '<div class="sc-head"><button class="g-back" data-sc="hub">← স্কোর খাতা</button><h2>' + m.emoji + ' ' + esc(m.name) + ' — নতুন খেলা</h2>' +
      '<p class="subtext">' + esc(m.note) + '</p></div><div class="panel">';
    if (m.variablePlayers) {
      h += '<div class="sc-row-label">কতজন খেলবে?</div><div class="sc-pick">' + m.variablePlayers.map(function (k) {
        return '<button class="sc-pick-btn' + (n === k ? " on" : "") + '" data-sc="count" data-n="' + k + '">' + bn(k) + ' জন</button>';
      }).join("") + '</div>';
    }
    h += '<div class="sc-row-label">খেলোয়াড়ের নাম</div><div class="sc-names">';
    for (var i = 0; i < n; i++) {
      h += '<div class="sc-name-row"><span class="sc-pidx">' + bn(i + 1) + '</span><input class="sc-name" data-i="' + i + '" maxlength="14" value="' + esc(names[i] || ("খেলোয়াড় " + bn(i + 1))) + '">' +
        (m.teams ? '<small>' + (i % 2 === 0 ? "দল ১" : "দল ২") + '</small>' : '') + '</div>';
    }
    h += '</div>';
    if (m.target) h += '<p class="cz-fine">' + (m.lowWins ? "যার মোট পয়েন্ট " + bn(m.target) + " বা তার বেশি হবে, সে হারে (কম পয়েন্ট জেতে)।" : "কেউ " + bn(m.target) + " পয়েন্টে পৌঁছালে খেলা শেষ।") + '</p>';
    h += '<button class="btn btn-primary" data-sc="begin" id="sc-begin">খেলা শুরু করুন</button></div>';
    host.innerHTML = h;
  }
  function beginGame(m) {
    var names = $all(".sc-name").map(function (inp, i) { return (inp.value || "").trim() || ("খেলোয়াড় " + bn(i + 1)); });
    var teams = null;
    if (m.teams) { teams = names.map(function (_, i) { return i % 2; }); }
    S.game = { modeId: m.id, players: names.map(function (nm) { return { name: nm }; }), teams: teams, rounds: [], target: m.target || 0, createdAt: Date.now(), finished: false };
    saveCurrent();
    go("screen-score-play"); window.scrollTo(0, 0);
    renderPlay();
  }
  function saveCurrent() {
    var data = load();
    data.current = S.game;
    if (S.game) data.saved[S.game.modeId] = S.game;
    save(data);
  }

  /* ---------------- totals & rules ---------------- */
  function totals(g) {
    var t = g.players.map(function () { return 0; });
    (g.rounds || []).forEach(function (r) { (r.scores || []).forEach(function (v, i) { if (typeof v === "number") t[i] += v; }); });
    return t;
  }
  function lowWins(g) { var m = modeDef(g.modeId); return !!(m && m.lowWins); }
  function leaderIndex(g, t) {
    t = t || totals(g);
    var best = 0;
    for (var i = 1; i < t.length; i++) {
      if (lowWins(g) ? t[i] < t[best] : t[i] > t[best]) best = i;
    }
    return best;
  }
  function isFinished(g, t) {
    var m = modeDef(g.modeId); if (!m || !m.target) return false;
    t = t || totals(g);
    if (g.rounds.length === 0) return false;
    if (m.lowWins) return t.some(function (v) { return v >= m.target; });
    return t.some(function (v) { return v >= m.target; });
  }
  function winnerIndex(g, t) {
    t = t || totals(g);
    var m = modeDef(g.modeId);
    // winner = highest (or lowest for low-win modes); for beating-target games: the one who reached target first
    if (m && m.target && !m.lowWins) {
      for (var r = 0; r < g.rounds.length; r++) {
        var tt = g.players.map(function () { return 0; });
        for (var k = 0; k <= r; k++) (g.rounds[k].scores || []).forEach(function (v, i) { tt[i] += v || 0; });
        for (var i = 0; i < tt.length; i++) if (tt[i] >= m.target) return i;
      }
    }
    return leaderIndex(g, t);
  }
  // per-mode helper meta for each round cell: returns text label
  function teamName(g, i) { return "দল " + bn((i % 2) + 1); }

  /* ---------------- play screen ---------------- */
  function renderPlay() {
    var host = $("#score-play-body"); if (!host || !S.game) return;
    var g = S.game, m = modeDef(g.modeId);
    var t = totals(g);
    var lead = leaderIndex(g, t);
    var h = '<div class="sc-head"><button class="g-back" data-sc="exit">← বেরোন (সেভ থাকবে)</button>' +
      '<h2>' + m.emoji + ' ' + esc(m.name) + '</h2><div class="sc-fine">' + esc(m.note) + '</div></div>';

    // live standings
    h += '<div class="panel sc-stand" id="sc-standings"><h3>📊 লাইভ তালিকা</h3><div class="sc-stand-list">';
    var order = g.players.map(function (_, i) { return i; }).sort(function (a, b) { return lowWins(g) ? t[a] - t[b] : t[b] - t[a]; });
    order.forEach(function (i, pos) {
      h += '<div class="sc-stand-row' + (i === lead && g.rounds.length ? " lead" : "") + '"><span class="sc-rank">' + bn(pos + 1) + '</span>' +
        '<b>' + esc(g.players[i].name) + '</b>' + (g.teams ? '<small>' + teamName(g, i) + '</small>' : '') +
        (i === lead && g.rounds.length ? '<span title="এগিয়ে">👑</span>' : '') + '<span class="sc-total">' + bn(t[i]) + '</span></div>';
    });
    h += '</div></div>';

    // round entry
    h += '<div class="panel sc-entry" id="sc-entry"><h3>➕ রাউন্ড ' + bn(g.rounds.length + 1) + ' যোগ করুন</h3>';
    var modeId = g.modeId;
    if (modeId === "callbridge") h += cbEntryHtml(g);
    else if (modeId === "twentynine") h += t29EntryHtml(g);
    else if (modeId === "spades") h += spadesEntryHtml(g);
    else if (modeId === "hearts") h += heartsEntryHtml(g);
    else if (modeId === "bridge") h += bridgeEntryHtml(g);
    else h += simpleEntryHtml(g, lowWins(g) ? "প্রতি রাউন্ডে কার হাতে কত পয়েন্ট বাকি রইল লিখুন (বিজয়ীর ০)" : "প্রতি রাউন্ডে কার কত পয়েন্ট যোগ হবে লিখুন");
    h += '<div class="sc-eq" id="sc-eq"></div>';
    h += '<button class="btn btn-primary" data-sc="add-round" id="sc-add-round">রাউন্ড যোগ করুন</button></div>';

    // history / fix mistakes
    h += '<div class="panel sc-hist"><h3>📜 রাউন্ডের ইতিহাস <small>(ভুল হলে ✎ চেপে ঠিক করুন)</small></h3>';
    if (!g.rounds.length) h += '<div class="cz-fine">এখনও কোনো রাউন্ড যোগ হয়নি।</div>';
    g.rounds.forEach(function (r, idx) {
      h += '<div class="sc-hist-round"><div class="sc-hist-head"><b>রাউন্ড ' + bn(idx + 1) + '</b><span>' + scRoundSummary(g, r) + '</span>' +
        '<button class="hist-edit" data-sc="edit-round" data-idx="' + idx + '">✎ সম্পাদনা</button></div>';
      if (S.editIdx === idx) h += scEditHtml(g, idx);
      h += '</div>';
    });
    h += '</div>';

    h += '<div class="btn-row"><button class="btn btn-outline" data-sc="undo" id="sc-undo"' + (g.rounds.length ? "" : " disabled") + '>↶ শেষ রাউন্ড বাতিল</button>' +
      '<button class="btn btn-outline" data-sc="share-img" id="sc-share-img">📤 স্কোরকার্ড ছবি শেয়ার</button></div>';
    host.innerHTML = h;
    bindPlay();
    updateEq();
  }
  function scRoundSummary(g, r) {
    return (r.scores || []).map(function (v, i) { return esc(g.players[i].name) + ": " + (v > 0 ? "+" : "") + bn(v); }).join(" · ") + (r.note ? " · " + esc(r.note) : "");
  }

  /* --- simple entry (rummy / gin rummy) --- */
  function simpleEntryHtml(g, label) {
    var h = '<p class="subtext">' + esc(label) + '</p><div class="sc-cells">';
    g.players.forEach(function (p, i) {
      h += '<div class="sc-cell"><label>' + esc(p.name) + '</label><input class="sc-in" inputmode="numeric" data-i="' + i + '" placeholder="0"></div>';
    });
    return h + '</div>';
  }
  /* --- call bridge --- */
  function cbEntryHtml(g) {
    var h = '<p class="subtext">প্রত্যেকে আলাদা — নিজের কল নিজে, নিজের স্কোর নিজের। ♠ ইস্কাবন সবসময় তুরুপ। কল ২–১২ (পাস নেই) আর কত পিঠ পেলেন লিখুন; চারজনের পিঠের যোগফল ১৩ না হলে হিসাব বসবে না। কলের সমান বা ১ বেশি পিঠ = পাস → +কল (৮ বা বেশি কল পাস হলে +১৩); কম বা ২ বেশি পিঠ = ভাঙা → −কল।</p>' +
      '<div class="sc-cb-rows">' + g.players.map(function (p, i) {
        return '<div class="sc-cb-row"><b>' + esc(p.name) + '</b>' +
          '<select id="sc-cb-call' + i + '" aria-label="' + esc(p.name) + ' এর কল">' +
            [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return '<option value="' + n + '">কল ' + bn(n) + '</option>'; }).join("") +
          '</select>' +
          '<input class="sc-cb-tricks" id="sc-cb-tricks' + i + '" inputmode="numeric" maxlength="2" placeholder="পিঠ" aria-label="' + esc(p.name) + ' এর পিঠ (০–১৩)">' +
          '</div>';
      }).join("") + '</div>' +
      '<div class="sc-cb-err" id="sc-cb-err" role="alert"></div>' +
      '<button class="btn btn-outline btn-sm" data-sc="cb-apply" id="sc-cb-apply">চারজনের হিসাব বসাও</button>' +
      '<div class="sc-cells">' + g.players.map(function (p, i) {
        return '<div class="sc-cell"><label>' + esc(p.name) + '</label><input class="sc-in sc-signed" inputmode="numeric" data-i="' + i + '" placeholder="0"></div>';
      }).join("") + '</div>';
    return h;
  }
  /* --- twenty nine --- */
  function t29EntryHtml(g) {
    var h = '<p class="subtext">নিলাম জেতা দল (ডাক ১৬–২৮) ডাকের সমান বা বেশি পয়েন্ট নিলে +ডাক, না নিলে বিপক্ষ দল +ডাক। অথবা সরাসরি লিখুন।</p>' +
      '<div class="sc-inline"><label>নিলাম জিতেছে</label><select id="sc-t29-team"><option value="0">দল ১</option><option value="1">দল ২</option></select>' +
      '<label>ডাক</label><input id="sc-t29-bid" inputmode="numeric" value="20" maxlength="2">' +
      '<label>পয়েন্ট পেল?</label><select id="sc-t29-made"><option value="1">হ্যাঁ</option><option value="0">না</option></select>' +
      '<button class="btn btn-outline btn-sm" data-sc="t29-apply" id="sc-t29-apply">হিসাব বসাও</button></div>' +
      '<div class="sc-cells">' + g.players.map(function (p, i) {
        return '<div class="sc-cell"><label>' + esc(p.name) + ' <small>' + (i % 2 === 0 ? "দল ১" : "দল ২") + '</small></label><input class="sc-in" inputmode="numeric" data-i="' + i + '" placeholder="0"></div>';
      }).join("") + '</div>';
    return h;
  }
  /* --- spades --- */
  function spadesEntryHtml(g) {
    var bags = g.bags || [0, 0];
    var h = '<p class="subtext">প্রতি দলের ডাক আর নেওয়া হাত লিখুন। ডাক পূরণ = ডাক×১০ + বাড়তি হাত = ব্যাগ; ব্যাগ ১০ হলে −১০০। নিল (ডাক ০) সফল হলে +১০০, নাহলে −১০০।</p>' +
      '<div class="sc-team-input"><div><b>দল ১</b> (' + esc(g.players[0].name) + ' + ' + esc(g.players[2].name) + ') <small>ব্যাগ ' + bn(bags[0]) + '</small>' +
        '<div class="sc-inline"><label>ডাক</label><input id="sc-sp-bid0" inputmode="numeric" value="6" maxlength="2"><label>হাত</label><input id="sc-sp-tr0" inputmode="numeric" value="7" maxlength="2"><label>নিল সফল?</label><select id="sc-sp-nil0"><option value="0">নিল নেই</option><option value="1">সফল</option><option value="2">ব্যর্থ</option></select></div></div>' +
      '<div><b>দল ২</b> (' + esc(g.players[1].name) + ' + ' + esc(g.players[3].name) + ') <small>ব্যাগ ' + bn(bags[1]) + '</small>' +
        '<div class="sc-inline"><label>ডাক</label><input id="sc-sp-bid1" inputmode="numeric" value="6" maxlength="2"><label>হাত</label><input id="sc-sp-tr1" inputmode="numeric" value="7" maxlength="2"><label>নিল সফল?</label><select id="sc-sp-nil1"><option value="0">নিল নেই</option><option value="1">সফল</option><option value="2">ব্যর্থ</option></select></div></div></div>' +
      '<button class="btn btn-outline btn-sm" data-sc="sp-apply" id="sc-sp-apply">হিসাব বসাও</button>' +
      '<div class="sc-cells">' + g.players.map(function (p, i) {
        return '<div class="sc-cell"><label>' + esc(p.name) + ' <small>' + (i % 2 === 0 ? "দল ১" : "দল ২") + '</small></label><input class="sc-in sc-signed" inputmode="numeric" data-i="' + i + '" placeholder="0"></div>';
      }).join("") + '</div>';
    return h;
  }
  /* --- hearts --- */
  function heartsEntryHtml(g) {
    var h = '<p class="subtext">প্রতি ♥ = ১, Q♠ = ১৩। চারজনের মোট ২৬ (কেউ “চাঁদ চুরি” করলে সেই একজন ০ আর বাকি তিনজন ২৬ করে পায়)। শুধু ♥ সংখ্যা লিখেও হিসাব করা যায়।</p>' +
      '<div class="sc-cells">' + g.players.map(function (p, i) {
        return '<div class="sc-cell"><label>' + esc(p.name) + '</label><input class="sc-in sc-hearts" inputmode="numeric" data-i="' + i + '" placeholder="০"></div>';
      }).join("") + '</div>' +
      '<div class="sc-inline"><label>Q♠ কে নিল?</label><select id="sc-h-q"><option value="-1">কেউ না (+০)</option>' + g.players.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + ' (+১৩)</option>'; }).join("") + '</select>' +
      '<button class="btn btn-outline btn-sm" data-sc="h-apply" id="sc-h-apply">♥ + Q♠ হিসাব বসাও</button></div>';
    return h;
  }
  /* --- international bridge --- */
  function bridgeEntryHtml(g) {
    var h = '<p class="subtext">কন্ট্রাক্ট বেছে নিন — ট্রিক পয়েন্ট, বোনাস/পেনাল্টি নিজেই হিসাব হবে। (নন-ভালনারেবল, আনডাবল্ড)</p>' +
      '<div class="sc-inline"><label>কন্ট্রাক্ট দল</label><select id="sc-br-team"><option value="0">দল ১</option><option value="1">দল ২</option></select>' +
      '<label>লেভেল</label><select id="sc-br-level">' + [1, 2, 3, 4, 5, 6, 7].map(function (n) { return '<option value="' + n + '"' + (n === 4 ? " selected" : "") + '>' + bn(n) + '</option>'; }).join("") + '</select>' +
      '<label>রং</label><select id="sc-br-suit"><option value="C">♣ ক্লাব (২০)</option><option value="D">♦ ডায়মন্ড (২০)</option><option value="H">♥ হার্ট (৩০)</option><option value="S">♠ স্পেড (৩০)</option><option value="N">NT নো-ট্রাম্প (৪০/৩০)</option></select>' +
      '<label>জিতল কত হাত</label><input id="sc-br-tricks" inputmode="numeric" value="10" maxlength="2">' +
      '<button class="btn btn-outline btn-sm" data-sc="br-apply" id="sc-br-apply">স্কোর হিসাব করো</button></div>' +
      '<div class="sc-br-hint" id="sc-br-hint"></div>' +
      '<div class="sc-cells">' + g.players.map(function (p, i) {
        return '<div class="sc-cell"><label>' + esc(p.name) + ' <small>' + (i % 2 === 0 ? "দল ১" : "দল ২") + '</small></label><input class="sc-in sc-signed" inputmode="numeric" data-i="' + i + '" placeholder="0"></div>';
      }).join("") + '</div>';
    return h;
  }
  function bridgeScore(level, suit, tricks) {
    var per = suit === "C" || suit === "D" ? 20 : 30;
    var need = 6 + level;
    var trickScore = suit === "N" ? 40 + (level - 1) * 30 : level * per;
    if (tricks >= need) {
      var over = tricks - need;
      var overPts = over * (suit === "N" ? 30 : per);
      var bonus = trickScore >= 100 ? 500 : 50;
      var slam = level === 6 ? 500 : level === 7 ? 750 : 0;
      return { made: true, teamDelta: trickScore + overPts + bonus + slam, oppDelta: 0, detail: "ট্রিক " + trickScore + (overPts ? " + ওভারট্রিক " + overPts : "") + " + " + (trickScore >= 100 ? "গেম বোনাস ৫০০" : "পার্টস্কোর ৫০") + (slam ? " + স্ল্যাম " + slam : "") + (over ? " (" + over + " বাড়তি হাত)" : "") };
    }
    var down = need - tricks;
    var pen = 50 + (down - 1) * 50;
    return { made: false, teamDelta: 0, oppDelta: pen, detail: "ডাউন " + down + " — বিপক্ষ পায় " + pen + " পেনাল্টি" };
  }

  function readInputs() {
    return $all(".sc-in").map(function (inp) { var v = (inp.value || "").trim(); return v === "" ? null : parseInt(v, 10); });
  }
  function applyBridgeHint() {
    var el = $("#sc-br-hint"); if (!el) return;
    var lvl = +($("#sc-br-level") || {}).value, suit = ($("#sc-br-suit") || {}).value, tr = +($("#sc-br-tricks") || {}).value;
    if (!lvl || !suit || isNaN(tr)) { el.textContent = ""; return; }
    var sc = bridgeScore(lvl, suit, tr);
    el.textContent = "হিসাব: " + sc.detail + (sc.made ? " → দল পাবে " + sc.teamDelta + " পয়েন্ট (প্রতি খেলোয়াড় +" + sc.teamDelta + ")" : " → বিপক্ষের প্রতি খেলোয়াড় +" + sc.oppDelta);
  }
  function updateEq() {
    var el = $("#sc-eq"); if (!el || !S.game) return;
    var g = S.game;
    el.textContent = "";
    if (g.modeId === "callbridge") {
      var vals = readInputs();
      if (vals.some(function (v) { return v !== null; })) el.textContent = "রাউন্ডের যোগফল: " + vals.reduce(function (s, v) { return s + (v || 0); }, 0) + " (মোট পয়েন্ট যোগ/বিয়োগ যা লিখেছেন)";
    } else if (g.modeId === "spades") {
      var v2 = readInputs();
      if (v2.some(function (v) { return v !== null; })) el.textContent = "লিখিত রাউন্ড পয়েন্ট: " + v2.map(function (v, i) { return esc(g.players[i].name) + " " + (v > 0 ? "+" : "") + (v || 0); }).join(", ");
    }
  }
  function bindPlay() {
    $all(".sc-in").forEach(function (inp) { inp.addEventListener("input", updateEq); });
    ["#sc-br-level", "#sc-br-suit", "#sc-br-tricks"].forEach(function (sel) {
      var el = $(sel); if (el) { el.addEventListener("change", applyBridgeHint); el.addEventListener("input", applyBridgeHint); }
    });
    applyBridgeHint();
  }
  function setInputs(vals) {
    $all(".sc-in").forEach(function (inp, i) { inp.value = vals[i] == null ? "" : vals[i]; });
    updateEq();
  }

  function addRound(scores, extra) {
    var g = S.game, m = modeDef(g.modeId);
    for (var i = 0; i < scores.length; i++) if (scores[i] == null || isNaN(scores[i])) { toast("সবার ঘর পূরণ করুন"); return; }
    g.rounds.push(Object.assign({ scores: scores.slice() }, extra || {}));
    if (extra && extra.bags) g.bags = extra.bags;
    var t = totals(g);
    var fin = isFinished(g, t);
    saveCurrent();
    S.editIdx = null;
    if (fin) {
      g.finished = true; saveCurrent();
      renderPlay();
      showWinner();
    } else {
      renderPlay();
      toast("রাউন্ড " + bn(g.rounds.length) + " যোগ হয়েছে ✅");
      if (window.CasinoAudio) window.CasinoAudio.play("chip");
    }
  }
  function applyRoundEdit(idx, scores, note) {
    var g = S.game;
    g.rounds[idx].scores = scores.slice();
    if (note) g.rounds[idx].note = note;
    saveCurrent();
    S.editIdx = null;
    var t = totals(g);
    renderPlay();
    if (isFinished(g, t)) { g.finished = true; saveCurrent(); showWinner(); }
    else toast("রাউন্ড " + bn(idx + 1) + " ঠিক করা হয়েছে ✅");
  }
  function scEditHtml(g, idx) {
    var r = g.rounds[idx];
    var h = '<div class="sc-edit-box"><div class="sc-cells">';
    g.players.forEach(function (p, i) {
      h += '<div class="sc-cell"><label>' + esc(p.name) + '</label><input class="sc-edit-in" inputmode="numeric" data-i="' + i + '" value="' + r.scores[i] + '"></div>';
    });
    h += '</div><div class="btn-row"><button class="btn btn-primary btn-sm" data-sc="save-edit" data-idx="' + idx + '">সংরক্ষণ করুন</button>' +
      '<button class="btn btn-outline btn-sm" data-sc="cancel-edit">বাতিল</button></div></div>';
    return h;
  }

  /* ---------------- winner ---------------- */
  function winJoyHtml() {
    return '<figure class="win-joy">' +
      '<picture><source srcset="img/win-joy.webp" type="image/webp">' +
      '<img src="img/win-joy.jpg" alt="জেতার আনন্দে দুই হাত তুলে হাসছেন এক খেলোয়াড়" loading="lazy" decoding="async" data-img="win-joy-2" onerror="this.closest(\'.win-joy\').style.display=\'none\'"></picture></figure>';
  }
  function showWinner() {
    var g = S.game, t = totals(g), w = winnerIndex(g, t), m = modeDef(g.modeId);
    go("screen-score-win");
    window.scrollTo(0, 0);
    var host = $("#score-win-body"); if (!host) return;
    var h = '<div class="sc-win">' + winJoyHtml() +
      '<div class="sc-win-cup">🏆</div>' +
      '<div class="sc-win-kicker">' + m.emoji + ' ' + esc(m.name) + ' — বিজয়ী</div>' +
      '<h2 id="sc-winner-name">' + esc(g.players[w].name) + '</h2>' +
      '<div class="sc-win-sub" id="sc-winner-sub">মোট পয়েন্ট: ' + bn(t[w]) + (g.teams ? " · " + teamName(g, w) : "") + '</div>' +
      '<div class="sc-win-board">' + g.players.map(function (p, i) { return '<div class="sc-stand-row' + (i === w ? " lead" : "") + '"><b>' + esc(p.name) + '</b>' + (g.teams ? '<small>' + teamName(g, i) + '</small>' : '') + '<span class="sc-total">' + bn(t[i]) + '</span></div>'; }).join("") + '</div>' +
      '<div class="btn-row"><button class="btn btn-primary" data-sc="share-img" data-win="1" id="sc-win-share">📤 স্কোরকার্ড ছবি শেয়ার (WhatsApp)</button></div>' +
      '<div class="btn-row"><button class="btn btn-outline" data-sc="exit">📋 তালিকায় ফিরুন</button><button class="btn btn-outline" data-sc="new-same" data-mode="' + g.modeId + '">আবার খেলুন</button></div>' +
      '<div class="btn-row"><button class="btn btn-ghost" data-sc="hub">🧮 স্কোর খাতা</button></div>' +
      '</div>';
    host.innerHTML = h;
    if (window.HZ && HZ().launchConfetti) HZ().launchConfetti();
    if (window.CasinoAudio) window.CasinoAudio.play("win");
    if (window.Extras && window.Extras.addHistory) window.Extras.addHistory("score", m.name, "বিজয়ী: " + g.players[w].name + " (" + bn(t[w]) + ")", "");
  }

  /* ---------------- scorecard image (canvas → share/download) ---------------- */
  function drawScorecard(canvas, g) {
    var t = totals(g), w = winnerIndex(g, t), m = modeDef(g.modeId);
    var W = 1080, H = 140 + 86 * g.players.length + 70 + 70 + 70;
    canvas.width = W; canvas.height = H;
    var c = canvas.getContext("2d");
    var grd = c.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#123f2f"); grd.addColorStop(1, "#07231a");
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    c.strokeStyle = "#c7a24c"; c.lineWidth = 8; c.strokeRect(22, 22, W - 44, H - 44);
    c.strokeStyle = "rgba(227,194,116,.4)"; c.lineWidth = 2; c.strokeRect(38, 38, W - 76, H - 76);
    c.fillStyle = "#f0cf80"; c.textAlign = "center";
    c.font = "700 40px 'Noto Serif Bengali', 'Hind Siliguri', sans-serif";
    c.fillText("♠ হাজারী স্কোর ♥", W / 2, 92);
    c.font = "600 34px 'Hind Siliguri', 'Noto Serif Bengali', sans-serif";
    c.fillStyle = "#f6efdd";
    c.fillText(m.emoji + " " + m.name + " — স্কোরকার্ড", W / 2, 140);
    var y = 200;
    g.players.forEach(function (p, i) {
      var left = 80, right = W - 80;
      c.fillStyle = i === w ? "rgba(227,194,116,.18)" : "rgba(255,255,255,.05)";
      c.fillRect(left, y - 50, right - left, 70);
      c.textAlign = "left";
      c.font = (i === w ? "700" : "500") + " 36px 'Hind Siliguri', 'Noto Serif Bengali', sans-serif";
      c.fillStyle = i === w ? "#ffe9ad" : "#f6efdd";
      c.fillText((i === w ? "👑 " : "") + p.name + (g.teams ? "  (দল " + ((i % 2) + 1) + ")" : ""), left + 24, y);
      c.textAlign = "right";
      c.font = "700 40px 'Hind Siliguri', 'Noto Serif Bengali', sans-serif";
      c.fillText(String(t[i]), right - 24, y);
      y += 86;
    });
    // rounds mini table
    c.textAlign = "left"; c.font = "500 26px 'Hind Siliguri', sans-serif"; c.fillStyle = "rgba(246,239,221,.8)";
    var lines = [];
    g.rounds.forEach(function (r, idx) { lines.push("রাউন্ড " + (idx + 1) + ": " + r.scores.map(function (v, i) { return g.players[i].name + " " + (v > 0 ? "+" : "") + v; }).join(" · ")); });
    var shown = lines.slice(-4);
    shown.forEach(function (ln, i) { c.fillText(ln, 80, y + 10 + i * 34); });
    y += 10 + shown.length * 34 + 20;
    c.textAlign = "center"; c.font = "600 28px 'Hind Siliguri', sans-serif"; c.fillStyle = "#f0cf80";
    c.fillText("🏆 বিজয়ী: " + g.players[w].name + " (" + t[w] + ")", W / 2, Math.max(y + 20, H - 90));
    c.font = "500 22px 'Hind Siliguri', sans-serif"; c.fillStyle = "rgba(246,239,221,.7)";
    c.fillText("হাজারী স্কোর অ্যাপ · বন্ধুদের সাথে মজার খেলা", W / 2, H - 52);
  }
  function shareScorecard(g) {
    var canvas = document.createElement("canvas");
    drawScorecard(canvas, g);
    var m = modeDef(g.modeId), t = totals(g), w = winnerIndex(g, t);
    var text = "🏆 " + m.name + " স্কোরকার্ড — বিজয়ী: " + g.players[w].name + " (" + t[w] + ")\n" + g.players.map(function (p, i) { return p.name + ": " + t[i]; }).join(" · ");
    canvas.toBlob(function (blob) {
      if (!blob) { toast("ছবি বানানো যায়নি"); return; }
      var file = null;
      try { file = new File([blob], "hazari-scorecard.png", { type: "image/png" }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "হাজারী স্কোরকার্ড", text: text }).catch(function () { downloadBlob(blob); openWhatsApp(text); });
      } else {
        // fallback: download the picture + open WhatsApp with the text
        downloadBlob(blob);
        openWhatsApp(text + "\n(স্কোরকার্ডের ছবিটা ডাউনলোড হয়েছে — WhatsApp-এ ছবি হিসেবে পাঠান)");
      }
      window.Extras && window.Extras.addHistory && window.Extras.addHistory("score", m.name, "বিজয়ী: " + g.players[w].name + " (" + t[w] + ")", "");
    }, "image/png");
  }
  function downloadBlob(blob) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a"); a.href = url; a.download = "hazari-scorecard.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (e) {}
  }
  function openWhatsApp(text) {
    try { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank"); } catch (e) {}
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target.closest("[data-sc]") : null;
    if (!t) return;
    var act = t.getAttribute("data-sc");
    if (window.CasinoAudio) window.CasinoAudio.unlock();
    if (act === "mode") { openMode(t.getAttribute("data-mode")); }
    else if (act === "resume") {
      var d = load(); if (!d.current) { renderScoresHub(); return; }
      S.mode = modeDef(d.current.modeId); S.game = d.current;
      go("screen-score-play"); renderPlay();
    } else if (act === "discard") {
      var d2 = load(); if (d2.current) delete d2.saved[d2.current.modeId]; d2.current = null; save(d2); renderScoresHub();
    } else if (act === "hub") { openScores(); }
    else if (act === "more") { window.Extras ? window.Extras.openMore() : HZ().goScore(); }
    else if (act === "load-saved") {
      var d3 = load(), m3 = modeDef(t.getAttribute("data-mode"));
      S.mode = m3; S.game = d3.saved[m3.id]; d3.current = S.game; save(d3);
      go("screen-score-play"); S.editIdx = null; renderPlay();
    } else if (act === "new-anyway" || act === "new-same") {
      var mm = modeDef(t.getAttribute("data-mode")); startSetup(mm);
    } else if (act === "delete-saved") {
      var d4 = load(), id4 = t.getAttribute("data-mode"); delete d4.saved[id4]; if (d4.current && d4.current.modeId === id4) d4.current = null; save(d4); renderScoresHub();
    } else if (act === "count") {
      if (!S.mode) return;
      var n = +t.getAttribute("data-n");
      // preserve typed names
      var typed = $all(".sc-name").map(function (x) { return x.value; });
      S.mode = Object.assign({}, S.mode, { players: n });
      startSetup(S.mode);
      $all(".sc-name").forEach(function (inp, i) { if (typed[i] != null) inp.value = typed[i]; });
    } else if (act === "begin") {
      if (S.mode) beginGame(S.mode);
    } else if (act === "exit") {
      if (S.game) saveCurrent();
      openScores();
    } else if (act === "undo") {
      if (!S.game || !S.game.rounds.length) return;
      S.game.rounds.pop(); S.game.finished = false; saveCurrent(); renderPlay(); toast("শেষ রাউন্ড বাতিল হয়েছে");
    } else if (act === "edit-round") {
      S.editIdx = +t.getAttribute("data-idx"); renderPlay();
    } else if (act === "cancel-edit") {
      S.editIdx = null; renderPlay();
    } else if (act === "save-edit") {
      var idx = +t.getAttribute("data-idx");
      var vals = $all(".sc-edit-in").map(function (inp) { var v = (inp.value || "").trim(); return v === "" ? 0 : parseInt(v, 10); });
      if (vals.some(isNaN)) { toast("সংখ্যা ঠিক করে লিখুন"); return; }
      applyRoundEdit(idx, vals);
    } else if (act === "add-round") {
      var g = S.game; if (!g) return;
      if (g.modeId === "hearts") {
        // hearts uses the 26 total rule when using .sc-in directly; hearts helper fills inputs
        var valsH = readInputs();
        if (valsH.some(function (v) { return v === null; })) { toast("সবার ঘর পূরণ করুন (♥ + Q♠ বসানোর বাটনও আছে)"); return; }
        var sum = valsH.reduce(function (a, b) { return a + b; }, 0);
        var moon = valsH.filter(function (v) { return v === 26; }).length === 1 && valsH.filter(function (v) { return v === 0; }).length === 3;
        if (sum !== 26 && !moon) { toast("হার্টসে চারজনের মোট ২৬ হতে হবে (এখন " + bn(sum) + ") — চাঁদ চুরি হলে একজন ২৬, বাকিরা ০", 3600); return; }
        addRound(valsH);
      } else {
        var vals = readInputs();
        if (vals.some(function (v) { return v === null; })) { toast("সবার ঘর পূরণ করুন"); return; }
        addRound(vals);
      }
    } else if (act === "cb-apply") {
      var gcb = S.game, cbErrEl = $("#sc-cb-err");
      var cbCalls = [], cbTricks = [], cbErr = "";
      gcb.players.forEach(function (p, i) {
        var c = parseInt(($("#sc-cb-call" + i) || {}).value, 10);
        var raw = (($("#sc-cb-tricks" + i) || {}).value || "").trim();
        var tr = raw === "" ? NaN : Number(raw);
        if (!(c >= CB.MIN && c <= CB.MAX) || Math.floor(c) !== c) cbErr = cbErr || (p.name + ": কল " + bn(CB.MIN) + " থেকে " + bn(CB.MAX) + "-এর মধ্যে হতে হবে");
        if (!(tr >= 0 && tr <= 13) || Math.floor(tr) !== tr) cbErr = cbErr || (p.name + ": পিঠ ০ থেকে ১৩-এর মধ্যে সংখ্যা লিখুন");
        cbCalls.push(c); cbTricks.push(tr);
      });
      var cbSum = cbTricks.reduce(function (s2, v) { return s2 + (isNaN(v) ? 0 : v); }, 0);
      if (!cbErr && cbSum !== 13) cbErr = "চারজনের পিঠ যোগ করে ১৩ হতে হবে (এখন " + bn(cbSum) + ")";
      if (cbErr) {
        if (cbErrEl) cbErrEl.textContent = "⚠️ " + cbErr;
        setInputs([null, null, null, null]);
        toast(cbErr, 3400);
        return;
      }
      if (cbErrEl) cbErrEl.textContent = "";
      var arr = gcb.players.map(function (_, i) { return cbScore(cbCalls[i], cbTricks[i]); });
      setInputs(arr);
      toast("চারজনের আলাদা হিসাব বসানো হলো: " + gcb.players.map(function (p, i) { return p.name + " " + (arr[i] > 0 ? "+" : "") + bn(arr[i]); }).join(", ") + " — এখন “রাউন্ড যোগ করুন” চাপুন", 3500);
    } else if (act === "t29-apply") {
      var g29 = S.game, team = +$("#sc-t29-team").value, bid = parseInt($("#sc-t29-bid").value, 10) || 20, ok = $("#sc-t29-made").value === "1";
      bid = Math.max(16, Math.min(28, bid));
      var winTeam = ok ? team : 1 - team;
      var arr2 = g29.players.map(function (_, i) { return i % 2 === winTeam ? bid : 0; });
      setInputs(arr2); toast("দল " + bn(winTeam + 1) + " পাবে +" + bn(bid) + " — এখন “রাউন্ড যোগ করুন” চাপুন", 3000);
    } else if (act === "sp-apply") {
      var gsp = S.game; var bags = (gsp.bags || [0, 0]).slice();
      var res = [0, 0], notes = [];
      [0, 1].forEach(function (tm) {
        var bid = parseInt($("#sc-sp-bid" + tm).value, 10) || 0, tr = parseInt($("#sc-sp-tr" + tm).value, 10) || 0, nil = +$("#sc-sp-nil" + tm).value;
        if (tr >= bid) { res[tm] += bid * 10; bags[tm] += tr - bid; if (bags[tm] >= 10) { res[tm] -= 100; bags[tm] -= 10; } }
        else res[tm] -= bid * 10;
        if (nil === 1) res[tm] += 100; else if (nil === 2) res[tm] -= 100;
      });
      var arr3 = gsp.players.map(function (_, i) { return res[i % 2]; });
      setInputs(arr3);
      S.game._pendingBags = bags;
      toast("হিসাব বসানো হলো: দল ১ " + (res[0] > 0 ? "+" : "") + bn(res[0]) + ", দল ২ " + (res[1] > 0 ? "+" : "") + bn(res[1]) + " — এখন “রাউন্ড যোগ করুন” চাপুন", 3200);
    } else if (act === "h-apply") {
      var gh = S.game, q = +$("#sc-h-q").value;
      var hs = $all(".sc-hearts").map(function (inp) { return parseInt(inp.value, 10) || 0; });
      var tot = hs.slice();
      if (q >= 0) tot[q] += 13;
      setInputs(tot); toast("♥ + Q♠ বসানো হলো — এখন “রাউন্ড যোগ করুন” চাপুন", 2800);
    } else if (act === "br-apply") {
      var gb = S.game, team2 = +$("#sc-br-team").value, lvl = +$("#sc-br-level").value, suit = $("#sc-br-suit").value, tricks = parseInt($("#sc-br-tricks").value, 10);
      if (isNaN(tricks) || tricks < 0 || tricks > 13) { toast("হাত ০ থেকে ১৩ হতে হবে"); return; }
      var scb = bridgeScore(lvl, suit, tricks);
      var arr4 = gb.players.map(function (_, i) { return (i % 2) === team2 ? scb.teamDelta : scb.oppDelta; });
      setInputs(arr4);
      var note = "চুক্তি " + bn(lvl) + ({ C: "♣", D: "♦", H: "♥", S: "♠", N: "NT" }[suit]) + " · " + bn(tricks) + " হাত · " + scb.detail;
      S.game._pendingNote = note;
      toast("স্কোর বসানো হলো: " + scb.detail + " — এখন “রাউন্ড যোগ করুন” চাপুন", 3200);
    } else if (act === "share-img") {
      if (S.game) shareScorecard(S.game);
    }
  });
  // attach pending bags/note to next round
  var _origAdd = addRound;
  addRound = function (scores, extra) {
    var g = S.game;
    if (g && g.modeId === "spades" && g._pendingBags) { extra = Object.assign({}, extra || {}, { bags: g._pendingBags }); delete g._pendingBags; }
    if (g && g.modeId === "bridge" && g._pendingNote) { extra = Object.assign({}, extra || {}, { note: g._pendingNote }); delete g._pendingNote; }
    return _origAdd(scores, extra);
  };

  window.Scores = {
    open: openScores, openMode: openMode,
    MODES: MODES, bridgeScore: bridgeScore, cbScore: cbScore, CB: CB, totals: totals, _state: S, _load: load, _share: shareScorecard
  };
})();
