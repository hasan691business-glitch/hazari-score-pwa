/* =====================================================================
   casino-ui.js — লাইভ ক্যাসিনোর সব স্ক্রিন: লবি · ওয়েটিং লাউঞ্জ · টেবিল
   হোস্ট (রুম মালিক)-এর ফোনই ডিলার/ইঞ্জিন চালায়। বাকিরা শুধু চাল পাঠায়।
   কার্ড বিতরণ: ডেক ও সবার হাত ডাটাবেসের লুকানো অংশে (secret/hands) থাকে;
   প্রত্যেকের ফোনে শুধু নিজের হাত যায় (Security Rules + টেস্ট-মোড ACL)।
   ===================================================================== */
(function () {
  "use strict";

  var Net = window.CasinoNet;
  var BN = "০১২৩৪৫৬৭৮৯";

  function bn(v) { return String(v).replace(/[0-9]/g, function (d) { return BN.charAt(+d); }); }
  function num(n) { return bn(Number(n || 0).toLocaleString("en-US")); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function HZ() { return window.HZ || { showScreen: function () {}, showToast: function (m) { console.log(m); }, bn: bn, escapeHtml: esc }; }
  function go(id) { HZ().showScreen(id); }
  function toast(m, ms) { HZ().showToast(m, ms || 2800); }
  function avatarOf(u) { return (u && u.avatar) || "🧑"; }
  function monthKey(d) { d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function dayKey(ts) { return ts ? new Date(ts).toDateString() : ""; }
  function loadJSON(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var AVATARS = ["🧑", "👩", "👨", "🧔", "👳", "👩‍🦰", "🧕", "👨‍🦱"];
  var LIVE_GAMES = [
    { id: "blackjack", name: "ব্ল্যাকজ্যাক", emoji: "🎩" }, { id: "baccarat", name: "ব্যাকারাট", emoji: "🎭" },
    { id: "roulette", name: "রুলেট", emoji: "🎡" }, { id: "casinowar", name: "ক্যাসিনো ওয়ার", emoji: "⚔️" },
    { id: "teenpatti", name: "তিন পাত্তি", emoji: "🪔" }, { id: "holdem", name: "Texas Hold'em", emoji: "♦️" },
    { id: "threecard", name: "থ্রি কার্ড পোকার", emoji: "🃏" }, { id: "callbridge", name: "কল ব্রিজ", emoji: "🌉" },
    { id: "spades", name: "স্পেডস", emoji: "♠️" }
  ];
  var TABLE_TYPES = {
    normal: { name: "নরমাল টেবিল", note: "ছোট বাজি" },
    vip: { name: "VIP টেবিল", note: "বড় বাজি" }
  };
  // আসন সংখ্যা: কল ব্রিজ ৪ (আলাদা আলাদা), স্পেডস ৪ (২ বনাম ২ জুটি), Hold'em ২–৯, তিন পাত্তি ২–১০,
  // ব্ল্যাকজ্যাক ১–৭ (ডিলারের বিরুদ্ধে), ব্যাকারাট ১–১৪, রুলেট ১–১৪, ক্যাসিনো ওয়ার ১–৭, থ্রি কার্ড পোকার ১–৭
  function seatsLabel(id) {
    var eng = window.CasinoEngine && window.CasinoEngine.get(id);
    if (!eng) return "";
    if (id === "spades") return bn(eng.minP) + " জন · ২ বনাম ২ জুটি";
    if (eng.exact) return bn(eng.minP) + " জন";
    if (id === "blackjack") return bn(eng.minP) + "–" + bn(eng.maxP) + " জন · ডিলারের বিরুদ্ধে";
    return bn(eng.minP) + "–" + bn(eng.maxP) + " জন";
  }

  var C = {
    inited: false, ready: false,
    profile: null, wallet: null,
    tableType: "normal", pickedGame: "blackjack",
    room: null,          // { code, meta, players, chat, game, myHand, unsubs }
    isHost: false,
    moves: null, unsubMoves: null, unsubSecret: null,
    hostState: null, hostCode: null, lastSettled: null,
    hostTimer: null, presenceTimer: null, walletCache: null,
    sessionStart: Date.now(), chatOpen: false,
    extras: { roomUnsub: [] }
  };

  /* ---------------- profile & wallet ---------------- */
  function loadProfile() {
    var p = loadJSON("casino_profile_v1", null) || {};
    C.profile = {
      name: p.name || "", avatar: p.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)], host: p.host === "mira" ? "mira" : "rubi"
    };
    if (!C.profile.name) C.profile.name = "খেলোয়াড় " + Math.floor(100 + Math.random() * 900);
    saveProfile();
  }
  function saveProfile() { saveJSON("casino_profile_v1", C.profile); }

  function emptyWallet() {
    return { chips: 10000, month: monthKey(), monthWon: 0, games: 0, wins: 0, lastBonus: 0, lastTopUp: 0, lastRoom: "", name: C.profile.name, avatar: C.profile.avatar, lastSettle: "" };
  }
  function archiveSeason(prevMonth, champion) {
    if (!champion || !champion.monthWon) return Promise.resolve();
    var key = "seasons/" + prevMonth;
    return Net.transaction(key, function (cur) {
      if (cur && cur.champion) return undefined;
      return { champion: { uid: champion.uid, name: champion.name || "খেলোয়াড়", avatar: champion.avatar || "🧑", monthWon: champion.monthWon, chips: champion.chips || 0 }, endedAt: Date.now() };
    }).catch(function () {});
  }
  function loadWallet() {
    var uid = Net.uid;
    var prev = null;   // আগের মাসের চ্যাম্পিয়ন — রিসেটের আগেই ধরে রাখি
    return Net.transaction("wallets/" + uid, function (cur) {
      var fresh = !cur;
      var w = cur || emptyWallet();
      var changed = fresh;
      var mk = monthKey();
      if (w.month !== mk) {
        // monthly season rollover: reset to 10,000, archive the old month's champion first
        if (w.month && w.monthWon > 0) {
          prev = { month: w.month, champion: { uid: uid, name: w.name || C.profile.name, avatar: w.avatar || C.profile.avatar, monthWon: w.monthWon, chips: w.chips || 0 } };
        }
        w.month = mk; w.chips = 10000; w.monthWon = 0; w.lastTopUp = 0; changed = true;
      }
      if (w.name !== C.profile.name) { w.name = C.profile.name; changed = true; }
      if (w.avatar !== C.profile.avatar) { w.avatar = C.profile.avatar; changed = true; }
      return changed ? w : undefined;
    }).then(function (res) {
      C.wallet = res.value || emptyWallet();
      C.wallet.uid = uid;
      var chain = prev ? archiveSeason(prev.month, prev.champion) : Promise.resolve();
      return chain.then(function () { return rolloverSeasonIfNeeded(C.wallet); }).then(function () { return topUpIfNeeded(); });
    }).then(function () { return C.wallet; });
  }
  function rolloverSeasonIfNeeded(w) {
    // if any wallet still carries last month's data, archive its champion once
    return Net.get("wallets").then(function (all) {
      if (!all) return;
      var mk = monthKey();
      var prev = null, best = null;
      Object.keys(all).forEach(function (u) {
        var x = all[u]; if (!x || !x.month || x.month === mk) return;
        if (!prev || x.month > prev) prev = x.month;
        if (x.month && x.monthWon > (best ? best.monthWon : 0)) { best = x; best.uid = u; }
      });
      if (prev && best) return archiveSeason(prev, best);
    }).catch(function () {});
  }
  function topUpIfNeeded() {
    if (!C.wallet || C.wallet.chips >= 2000 || C.wallet.chips < 0) return Promise.resolve(false);
    if (dayKey(C.wallet.lastTopUp) === dayKey(Date.now())) return Promise.resolve(false);
    // আগে ওয়ালেট পড়ে নিই, যাতে ট্রানজেকশনের ক্যাশে আসল মান থাকে
    return Net.get("wallets/" + Net.uid).then(function (existing) {
      if (!existing) return { committed: false };
      return Net.transaction("wallets/" + Net.uid, function (cur) {
        if (!cur) cur = JSON.parse(JSON.stringify(existing));
        if (cur.chips >= 2000 || cur.chips < 0 || dayKey(cur.lastTopUp) === dayKey(Date.now())) return undefined;
        cur.chips = 5000; cur.lastTopUp = Date.now();
        return cur;
      });
    }).then(function (res) {
      if (res.committed) { C.wallet = res.value; C.wallet.uid = Net.uid; toast("চিপস কমে গিয়েছিল — বিনামূল্যে ৫,০০০ চিপস করে দেওয়া হলো 🎁", 3400); return true; }
      return false;
    });
  }
  function claimBonus() {
    return Net.transaction("wallets/" + Net.uid, function (cur) {
      if (!cur) cur = emptyWallet();
      if (dayKey(cur.lastBonus) === dayKey(Date.now())) return undefined;
      cur.chips = (cur.chips || 0) + 1000; cur.lastBonus = Date.now();
      return cur;
    }).then(function (res) {
      if (res.committed) {
        C.wallet = res.value; C.wallet.uid = Net.uid;
        if (window.CasinoAudio) window.CasinoAudio.play("chip");
        toast("দৈনিক বোনাস ১,০০০ চিপস যোগ হয়েছে 🎁");
        renderLobby();
      } else toast("আজকের বোনাস আগেই নেওয়া হয়েছে — কাল আবার আসুন");
    });
  }
  function applyWalletDeltas(deltas, roundKey, code) {
    var uids = Object.keys(deltas || {});
    var chain = Promise.resolve();
    var historyAdds = [];
    uids.forEach(function (u) {
      chain = chain.then(function () {
        // আগে ওয়ালেট পড়ে নিই, যাতে ট্রানজেকশনের ক্যাশে আসল মান থাকে;
        // ওয়ালেট সত্যিই না থাকলে এই খেলোয়াড়ের হিসাব বাদ (ভুয়া ওয়ালেট বানাই না)
        return Net.get("wallets/" + u).then(function (existing) {
          if (!existing) return;
          return Net.transaction("wallets/" + u, function (cur) {
            if (!cur) cur = JSON.parse(JSON.stringify(existing));
            if (cur.lastSettle === roundKey) return undefined;
            var d = Math.round(deltas[u] || 0);
            if (typeof cur.chips !== "number") cur.chips = 10000;
            // কল ব্রিজে চিপস শূন্যের নিচে গেলেও মাইনাস দেখিয়ে খেলা চলে; বাকি খেলায় আগের মতো ০-তে থামে
            var allowNeg = !!(C.room && C.room.meta && C.room.meta.gameId === "callbridge");
            cur.chips = allowNeg ? (cur.chips + d) : Math.max(0, cur.chips + d);
            cur.monthWon = Math.max(0, (cur.monthWon || 0) + Math.max(0, d));
            cur.games = (cur.games || 0) + 1;
            cur.wins = (cur.wins || 0) + (d > 0 ? 1 : 0);
            cur.lastSettle = roundKey;
            historyAdds.push({ u: u, d: d, chips: cur.chips });
            return cur;
          });
        }).then(function (res) {
          if (!res) return;
          if (res.committed && res.value) {
            C.walletCache = C.walletCache || {}; C.walletCache[u] = res.value.chips;
            if (u === Net.uid) { C.wallet.chips = res.value.chips; C.wallet.monthWon = res.value.monthWon; C.wallet.games = res.value.games; C.wallet.wins = res.value.wins; }
          }
        });
      });
    });
    return chain.then(function () {
      // local play history
      var hist = loadJSON("casino_history_v1", []);
      historyAdds.forEach(function (x) {
        var pl = C.room && C.room.players && C.room.players[x.u];
        hist.unshift({ ts: Date.now(), uid: x.u, name: pl ? pl.name : (x.u === Net.uid ? C.profile.name : "খেলোয়াড়"), game: C.room && C.room.meta ? C.room.meta.gameId : "", delta: x.d, code: code || "" });
      });
      saveJSON("casino_history_v1", hist.slice(0, 80));
    });
  }
  function historyList() { return loadJSON("casino_history_v1", []); }

  /* ---------------- lobby ---------------- */
  function openCasino() {
    try {
      var pg = sessionStorage.getItem("casino_pick_game");
      if (pg) { sessionStorage.removeItem("casino_pick_game"); C.pickedGame = pg; }
    } catch (e) {}
    go("screen-casino");
    window.scrollTo(0, 0);
    if (!C.ready) {
      renderLobby();
      Net.init().then(function () { return afterNet(); });
    } else { refreshLeaders(); }
  }
  function testModeForced() {
    try { return /[?&]test=1/.test(location.search) || sessionStorage.getItem("casino_force_test") === "1" || (window.CASINO_CONFIG && window.CASINO_CONFIG.testMode === true); } catch (e) { return false; }
  }
  function afterNet() {
    if (!C.profile) loadProfile();
    if (!Net.hasConfig() && !testModeForced()) { C.ready = true; renderLobby(); return; }
    return loadWallet().then(function () {
      C.ready = true;
      renderLobby(); refreshLeaders();
      startPresenceLoop();
      // auto join via ?room=CODE
      var m = /[?&]room=(\d{6})/.exec(location.search);
      if (m && !C.room) {
        var saved = loadJSON("casino_lastroom", null);
        if (saved && saved.code === m[1]) { joinRoom(m[1]).catch(function () {}); }
        else { joinRoom(m[1]).catch(function (e) { toast(e.message || "রুমে জয়েন করা যায়নি"); }); }
      }
      maybePendingCreate();
      return C.wallet;
    });
  }
  function saveProfileField(k, v) {
    C.profile[k] = v; saveProfile();
    if (C.wallet && Net.uid) {
      Net.update("wallets/" + Net.uid, { name: C.profile.name, avatar: C.profile.avatar }).catch(function () {});
    }
    if (C.room && C.room.code) {
      Net.update("rooms/" + C.room.code + "/players/" + Net.uid, { name: C.profile.name, avatar: C.profile.avatar }).catch(function () {});
    }
  }

  var lobbyLeadersData = { wallets: null, seasons: null };
  // ডাটাবেসের wallets থেকে নিজের uid-এর চিপস/পরিসংখ্যান দিয়ে C.wallet হালনাগাদ
  // (রাউন্ডের হিসাব হোস্টের ফোন থেকে বসে; গেস্টের নিজের কপি এতে মিলে যায়)
  function syncOwnWallet(wallets) {
    if (!C.wallet || !Net.uid || !wallets) return;
    var own = wallets[Net.uid];
    if (!own) return;
    if (typeof own.chips === "number") C.wallet.chips = own.chips;
    if (typeof own.monthWon === "number") C.wallet.monthWon = own.monthWon;
    if (typeof own.games === "number") C.wallet.games = own.games;
    if (typeof own.wins === "number") C.wallet.wins = own.wins;
  }
  function refreshLeaders() {
    return Promise.all([Net.get("wallets").catch(function () { return null; }), Net.get("seasons").catch(function () { return null; })]).then(function (r) {
      var wallets = r[0] || {};
      lobbyLeadersData.wallets = wallets; lobbyLeadersData.seasons = r[1] || {};
      syncOwnWallet(wallets);
      if (document.querySelector("#screen-casino.active")) renderLobby();
    });
  }

  function renderLobby() {
    var host = $("#cz-lobby"); if (!host) return;
    if (!C.profile) loadProfile();
    var configured = Net.hasConfig();
    var testActive = C.ready && Net.mode === "test" && (testModeForced() || !configured);
    var needsSetup = !configured && !testModeForced();
    var w = C.wallet;
    var h = banHtml("casino-hall", "নিয়ন আলোয় ক্যাসিনো হল — স্লট মেশিন, রুলেট আর তাস", "cz-lobby-ban", "casino-hall");

    if (needsSetup) {
      h += '<div class="panel cz-setup" id="cz-setup-notice">' +
        '<h2>🎰 লাইভ খেলা এখন বন্ধ</h2>' +
        '<p class="subtext">শেখা আর স্কোর সব চলছে। লাইভ খেলার জন্য শুধু Firebase বসানোর কাজ বাকি আছে।</p>' +
        '<ol class="cz-steps">' +
        '<li>console.firebase.google.com-এ গিয়ে ফ্রি অ্যাকাউন্ট খুলুন।</li>' +
        '<li>নতুন প্রজেক্ট বানান। এরপর Build → <b>Realtime Database</b> বাছুন (Firestore নয়!) → Create Database → Test mode → Enable।</li>' +
        '<li>Build → Authentication → Sign-in method → <b>Anonymous</b> → Enable।</li>' +
        '<li>Project settings ⚙️ → Your apps → Web app যোগ করুন → Config কপি করুন।</li>' +
        '<li>অ্যাপের <b>casino-config.js</b> ফাইলে Config পেস্ট করে সেভ ও আবার আপলোড করুন।</li>' +
        '<li>Realtime Database → Rules-এ <b>firebase-rules.json</b> ফাইলের লেখা পেস্ট করে Publish করুন।</li>' +
        '</ol>' +
        '<button class="btn btn-primary" data-cz="force-test" id="cz-force-test">🧪 লোকাল টেস্ট মোডে খুলুন (একই ব্রাউজারের ২টা ট্যাবে চলে)</button>' +
        '<p class="cz-fine">টেস্ট মোড শুধু পরীক্ষার জন্য — আসল বন্ধুদের সাথে খেলতে Firebase কনফিগ লাগবে।</p>' +
        '</div>';
      host.innerHTML = h;
      return;
    }
    if (testActive) {
      h += '<div class="cz-test-banner" id="cz-test-banner">🧪 <b>লোকাল টেস্ট মোড</b> — একই ব্রাউজারের ২টা ট্যাবে একই রুমে জয়েন করে খেলা যায়। কার্ডের গোপনীয়তা টেস্ট-মোডেও নিয়ম মেনে চেক হয়।</div>';
    }

    // profile card
    h += '<div class="panel cz-profile">' +
      '<div class="cz-prof-row">' +
        '<button class="cz-avatar" data-cz="edit-profile" title="নাম ও ছবি বদলান" aria-label="নাম ও ছবি বদলান">' + C.profile.avatar + '</button>' +
        '<div class="cz-prof-info"><b id="cz-profile-name">' + esc(C.profile.name) + '</b>' +
          '<span class="cz-wallet">🪙 <b id="cz-chips">' + (w ? num(w.chips) : "…") + '</b> ভার্চুয়াল চিপস</span></div>' +
        '<button class="btn btn-outline btn-sm" data-cz="edit-profile" id="cz-edit-profile">✎ প্রোফাইল</button>' +
      '</div>' +
      '<div class="cz-bonus-row">' +
        '<button class="btn btn-primary btn-sm" data-cz="bonus" id="cz-bonus">🎁 দৈনিক বোনাস ১,০০০</button>' +
        '<span class="cz-fine">ভার্চুয়াল চিপস — শুধু মজা ও শেখার জন্য, আসল টাকা নয়। কেনা যায় না, টাকায় বদলায় না।</span>' +
      '</div>' +
    '</div>';

    // last room
    var last = loadJSON("casino_lastroom", null);
    if (last && last.code) {
      h += '<div class="cz-lastroom"><button class="btn btn-outline btn-sm" data-cz="rejoin" id="cz-rejoin">↩ আগের রুমে ফিরুন · <b>' + esc(last.code) + '</b> (' + esc(last.gameName || "") + ')</button></div>';
    }

    // host choice
    h += '<div class="panel">' +
      '<h2>🃏 লাইভ টেবিল</h2>' +
      '<p class="subtext">বন্ধুদের সাথে ঘর থেকে লাইভ খেলুন — কোনো বট নেই। রুম বানিয়ে লিংক বা ৬ সংখ্যার কোড পাঠান।</p>' +
      '<div class="cz-row-label">টেবিলের ধরন</div>' +
      '<div class="cz-seg" role="group" aria-label="টেবিলের ধরন">' +
        ["normal", "vip"].map(function (t) {
          return '<button class="cz-seg-btn' + (C.tableType === t ? " on" : "") + '" data-cz="tabletype" data-v="' + t + '" id="cz-table-' + t + '">' + TABLE_TYPES[t].name + '<small>' + TABLE_TYPES[t].note + '</small></button>';
        }).join("") +
      '</div>' +
      '<div class="cz-row-label">হোস্ট বাছুন (যিনি টেবিল সামলাবেন)</div>' +
      '<div class="cz-seg" role="group" aria-label="হোস্ট">' +
        ["rubi", "mira"].map(function (hid) {
          var hh = window.CasinoHosts.HOSTS[hid];
          return '<button class="cz-seg-btn host-pick' + (C.profile.host === hid ? " on" : "") + '" data-cz="host" data-v="' + hid + '" id="cz-host-' + hid + '">' + window.CasinoHosts.svg(hid, "welcome", 46) + '<span>' + hh.name + '</span></button>';
        }).join("") +
      '</div>' +
      '<div class="cz-grid">' +
        LIVE_GAMES.map(function (g) {
          var eng = window.CasinoEngine.get(g.id);
          return '<button class="cz-game' + (C.pickedGame === g.id ? " on" : "") + '" data-cz="pick" data-game="' + g.id + '" id="cz-pick-' + g.id + '">' +
            '<span class="cz-game-emo">' + g.emoji + '</span><b>' + g.name + '</b>' +
            '<small>👥 ' + seatsLabel(g.id) + '</small></button>';
        }).join("") +
      '</div>' +
      '<button class="btn btn-primary btn-lg" data-cz="create" id="cz-create">🎲 ' + esc(nameOfGame(C.pickedGame)) + ' টেবিল খুলুন</button>' +
      '<div class="btn-row" style="margin-top:8px;"><button class="btn btn-outline" data-cz="home-learn" data-game="' + C.pickedGame + '" id="cz-learn-picked">📖 ' + esc(nameOfGame(C.pickedGame)) + ' — আগে নিয়ম শিখুন</button></div>' +
      '<div class="cz-join-row">' +
        '<input id="cz-code-input" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="৬ সংখ্যার রুম কোড" aria-label="রুম কোড">' +
        '<button class="btn btn-outline" data-cz="join" id="cz-join">জয়েন করুন</button>' +
      '</div>' +
    '</div>';

    // leaderboard + season
    var wallets = lobbyLeadersData.wallets || {};
    var list = Object.keys(wallets).map(function (u) { var x = wallets[u]; x.uid = u; return x; });
    var topChips = list.slice().sort(function (a, b) { return (b.chips || 0) - (a.chips || 0); }).slice(0, 5);
    var topWon = list.slice().sort(function (a, b) { return (b.monthWon || 0) - (a.monthWon || 0); }).slice(0, 5);
    var topGames = list.slice().sort(function (a, b) { return (b.games || 0) - (a.games || 0); }).slice(0, 5);
    function lbRows(arr, key, suffix) {
      if (!arr.length) return '<div class="cz-fine">এখনও কেউ খেলেনি।</div>';
      return arr.map(function (x, i) {
        return '<div class="cz-lb-row"><span class="cz-lb-rank">' + bn(i + 1) + '</span><span class="cz-lb-name">' + avatarOf(x) + ' ' + esc(x.name || "খেলোয়াড়") + '</span><b>' + num(x[key] || 0) + (suffix || "") + '</b></div>';
      }).join("");
    }
    h += '<div class="panel" id="cz-leaders">' +
      '<h2>🏆 লিডারবোর্ড <button class="btn btn-outline btn-sm" data-cz="refresh-lb" id="cz-refresh-lb">↻ রিফ্রেশ</button></h2>' +
      '<div class="cz-lb-tabs">' +
        '<div><h3>সর্বমোট চিপস</h3>' + lbRows(topChips, "chips") + '</div>' +
        '<div><h3>এই মাসে সবচেয়ে বেশি জিতেছে</h3>' + lbRows(topWon, "monthWon") + '</div>' +
        '<div><h3>সবচেয়ে বেশি খেলেছে</h3>' + lbRows(topGames, "games", " খেলা") + '</div>' +
      '</div>' +
      '<div class="cz-season" id="cz-season">' + seasonHtml() + '</div>' +
    '</div>';

    h += '<div class="cz-break" id="cz-break" style="display:none;"></div>';
    host.innerHTML = h;
  }
  function nameOfGame(id) { for (var i = 0; i < LIVE_GAMES.length; i++) if (LIVE_GAMES[i].id === id) return LIVE_GAMES[i].name; return id; }
  function seasonHtml() {
    var mk = monthKey();
    var prevKey = null;
    var seasons = lobbyLeadersData.seasons || {};
    Object.keys(seasons).sort().forEach(function (k) { if (k < mk) prevKey = k; });
    var prev = prevKey ? seasons[prevKey] : null;
    var s = '<div class="cz-season-title">📅 মাসিক সিজন: <b>' + bn(mk) + '</b></div>' +
      '<div class="cz-fine">প্রতি মাসের শুরুতে সবার চিপস আবার ১০,০০০-এ ফিরে আসে, আর আগের মাসের চ্যাম্পিয়ন ইতিহাসে জমা থাকে।</div>';
    if (prev && prev.champion) {
      s += '<div class="cz-champ">👑 গত মাসের চ্যাম্পিয়ন (' + bn(prevKey) + '): <b>' + esc(prev.champion.avatar || "🧑") + ' ' + esc(prev.champion.name) + '</b> — ' + num(prev.champion.monthWon) + ' চিপস জিতেছেন</div>';
    } else {
      s += '<div class="cz-fine">এখনও কোনো চ্যাম্পিয়ন নেই। এই মাসে সবচেয়ে বেশি জিতলে আপনার নামই এখানে বসবে!</div>';
    }
    return s;
  }

  /* ---------------- create / join / leave room ---------------- */
  function genCode() {
    var tried = 0;
    function attempt() {
      var code = String(Math.floor(100000 + Math.random() * 900000));
      return Net.get("rooms/" + code + "/meta").then(function (m) {
        if (m && m.owner) { if (++tried < 6) return attempt(); throw new Error("কোড বানানো যায়নি, আবার চেষ্টা করুন"); }
        return code;
      });
    }
    return attempt();
  }
  function createRoom(gameId, tableType) {
    if (!Net.uid) return Promise.reject(new Error("নেটওয়ার্ক তৈরি হচ্ছে — একটু পরে চেষ্টা করুন"));
    gameId = gameId || C.pickedGame; tableType = tableType || C.tableType;
    var eng = window.CasinoEngine.get(gameId);
    if (!eng) return Promise.reject(new Error("খেলা পাওয়া যায়নি"));
    return genCode().then(function (code) {
      var meta = { code: code, owner: Net.uid, gameId: gameId, table: tableType, status: "lobby", createdAt: Date.now(), minP: eng.minP, maxP: eng.maxP, exact: !!eng.exact };
      return Net.set("rooms/" + code + "/meta", meta)
        .then(function () { return Net.set("rooms/" + code + "/players/" + Net.uid, { name: C.profile.name, avatar: C.profile.avatar, joinedAt: Date.now(), lastSeen: Date.now() }); })
        .then(function () { return Net.update("wallets/" + Net.uid, { lastRoom: code, name: C.profile.name, avatar: C.profile.avatar }).catch(function () {}); })
        .then(function () { saveJSON("casino_lastroom", { code: code, gameId: gameId, gameName: nameOfGame(gameId) }); return enterRoom(code); });
    });
  }
  function joinRoom(code) {
    code = String(code || "").replace(/\D/g, "");
    if (code.length !== 6) return Promise.reject(new Error("৬ সংখ্যার রুম কোড দিন"));
    if (!Net.uid) return Promise.reject(new Error("নেটওয়ার্ক তৈরি হচ্ছে — একটু পরে চেষ্টা করুন"));
    if (C.room && C.room.code === code) { go(C.room.meta && C.room.meta.status === "playing" ? "screen-table" : "screen-room"); return Promise.resolve(); }
    return Net.get("rooms/" + code + "/meta").then(function (meta) {
      if (!meta || !meta.owner) throw new Error("এই কোডে কোনো রুম নেই");
      return Net.get("rooms/" + code + "/players").then(function (players) {
        players = players || {};
        var already = !!players[Net.uid];
        var n = Object.keys(players).length;
        if (meta.status === "ended") throw new Error("এই রুম বন্ধ হয়ে গেছে");
        // খেলা চলার মাঝখানে ঢুকলে দর্শক হন; আসন খালি থাকলে পরের রাউন্ড থেকে বসেন, না থাকলে অপেক্ষার তালিকায়
        if (meta.status !== "playing") {
          if (!already && n >= meta.maxP) throw new Error("রুম ভরে গেছে (সর্বোচ্চ " + bn(meta.maxP) + " জন)");
          if (!already && meta.exact && n >= meta.minP) throw new Error("এই খেলায় ঠিক " + bn(meta.minP) + " জন খেলে — রুম ভরে গেছে");
        }
        var p = players[Net.uid] || {};
        return Net.update("rooms/" + code + "/players/" + Net.uid, { name: C.profile.name, avatar: C.profile.avatar, joinedAt: p.joinedAt || Date.now(), lastSeen: Date.now() })
          .then(function () { return Net.update("wallets/" + Net.uid, { lastRoom: code, name: C.profile.name, avatar: C.profile.avatar }).catch(function () {}); })
          .then(function () {
            saveJSON("casino_lastroom", { code: code, gameId: meta.gameId, gameName: nameOfGame(meta.gameId) });
            if (meta.status === "playing" && !already) toast("খেলা চলছে — আপনি এখন দর্শক। পরের রাউন্ড থেকে আসনে বসতে পারবেন (আসন খালি থাকলে)", 3800);
            return enterRoom(code);
          });
      });
    });
  }

  function leaveRoom(silent) {
    var r = C.room;
    if (r) {
      if (C.isHost && r.meta && r.meta.status === "lobby") {
        // owner closes an empty waiting room
        Net.remove("rooms/" + r.code).catch(function () {});
      } else if (!(r.meta && r.meta.status === "playing")) {
        Net.remove("rooms/" + r.code + "/players/" + Net.uid).catch(function () {});
      } else {
        // খেলার মাঝখানে: আসন পেয়ে থাকলে আসন ধরে রাখি; দর্শক হলে রুম থেকে বেরিয়ে যাই
        var seatedNow = !!(r.game && r.game.seats && r.game.seats.indexOf(Net.uid) >= 0);
        if (!seatedNow) Net.remove("rooms/" + r.code + "/players/" + Net.uid).catch(function () {});
        else Net.update("rooms/" + r.code + "/players/" + Net.uid, { lastSeen: 0, online: false }).catch(function () {});
      }
    }
    exitRoom();
    if (!silent) { go("screen-casino"); renderLobby(); refreshLeaders(); }
  }
  function exitRoom() {
    var r = C.room; if (!r) return;
    (r.unsubs || []).forEach(function (u) { try { u(); } catch (e) {} });
    C.room = null; C.isHost = false; C.hostState = null; C.hostCode = null; C.lastSettled = null;
    clearInterval(C.hostTimer); C.hostTimer = null;
    if (C.unsubMoves) { try { C.unsubMoves(); } catch (e) {} C.unsubMoves = null; }
    C._proc = {}; C._lastResultKey = null;
  }

  function enterRoom(code) {
    exitRoom();
    C.room = { code: code, meta: null, players: {}, chat: {}, game: null, myHand: null, unsubs: [] };
    var r = C.room;
    function sub(path, key, cb) {
      var u = Net.on(path, function (v) { cb(v); });
      r.unsubs.push(u);
    }
    sub("rooms/" + code + "/meta", "meta", function (m) {
      r.meta = m || null;
      if (!m || m.status === "ended") { handleRoomClosed(); return; }
      C.isHost = m.owner === Net.uid;
      if (C.isHost) hostAttach(code);
      routeRoomScreen();
    });
    sub("rooms/" + code + "/players", "players", function (p) {
      var wasIn = !!(r.players && r.players[Net.uid]);
      r.players = p || {};
      // রুম মালিক বাদ দিয়ে দিলে (নিজে মালিক নয়) — রুম ছেড়ে লবিতে ফিরি
      if (wasIn && !r.players[Net.uid] && !C.isHost && !(r.meta && r.meta.owner === Net.uid)) {
        exitRoom(); go("screen-casino"); renderLobby();
        toast("রুম মালিক আপনাকে বাদ দিয়েছেন — চাইলে কোড দিয়ে আবার জয়েন করতে পারেন", 3600);
        return;
      }
      if (C.isHost && C.room && C.room.code === code) refreshUnknownWallets();
      if (r.meta) routeRoomScreen();
    });
    sub("rooms/" + code + "/chat", "chat", function (c) { r.chat = c || {}; renderChat(); if (r.meta && r.meta.status === "playing") renderTableChat(); });
    sub("rooms/" + code + "/hands/" + Net.uid, "myHand", function (h) { r.myHand = h; if (r.meta && r.meta.status === "playing") renderTable(); });
    sub("rooms/" + code + "/game", "game", function (g) {
      var wasPhase = r.game && r.game.phase, prev = r.game;
      r.game = g || null;
      if (g && g.turn === Net.uid && (!prev || prev.turn !== g.turn || prev.phase !== g.phase)) { if (window.CasinoAudio) window.CasinoAudio.play("click"); }
      if (r.meta && r.meta.status === "playing") renderTable();
    });
    startPresenceLoop();
    return Promise.resolve();
  }
  function handleRoomClosed() {
    if (!C.room) return;
    var wasHost = C.isHost;
    exitRoom();
    toast("রুম বন্ধ হয়ে গেছে বা মালিক রুম মুছে দিয়েছেন", 3200);
    go("screen-casino"); renderLobby();
  }
  function routeRoomScreen() {
    var r = C.room; if (!r || !r.meta) return;
    if (r.meta.status === "playing") {
      if (!$("#screen-table").classList.contains("active")) { go("screen-table"); window.scrollTo(0, 0); }
      renderTable();
    } else {
      if (!$("#screen-room").classList.contains("active")) { go("screen-room"); window.scrollTo(0, 0); }
      renderRoom();
    }
  }
  function startPresenceLoop() {
    clearInterval(C.presenceTimer);
    function beat() {
      if (C.room && C.room.code && C.room.meta) {
        Net.update("rooms/" + C.room.code + "/players/" + Net.uid, { lastSeen: Date.now() }).catch(function () {});
      }
    }
    beat();
    C.presenceTimer = setInterval(beat, 8000);
  }
  function onlineIn(pl, uid) { return pl && pl.online !== false && pl.lastSeen && (Date.now() - pl.lastSeen < 60000); }

  /* ---------------- mid-game join: spectator, next-round seat, waiting list ---------------- */
  function capsFor(meta) {
    var eng = E().get(meta && meta.gameId) || {};
    var minP = (meta && meta.minP) || eng.minP || 2, maxP = (meta && meta.maxP) || eng.maxP || 6;
    var exact = !!((meta && meta.exact) || eng.exact);
    return { minP: minP, maxP: maxP, exact: exact, cap: exact ? minP : maxP };
  }
  function waitingList(gameSeats, players) {
    players = players || {};
    var seats = gameSeats || [];
    return Object.keys(players).filter(function (u) { return seats.indexOf(u) < 0; })
      .sort(function (a, b) { return (players[a].joinedAt || 0) - (players[b].joinedAt || 0); });
  }
  function spectatorInfo(game) {
    var r = C.room; if (!r || !r.meta) return null;
    var players = r.players || {}, uid = Net.uid, seats = (game && game.seats) || [];
    var c = capsFor(r.meta);
    var waiting = waitingList(seats, players);
    var pos = waiting.indexOf(uid) + 1;
    var free = Math.max(0, c.cap - seats.filter(function (u) { return !!players[u]; }).length);
    return { seated: seats.indexOf(uid) >= 0, pos: pos, free: free, willSit: pos >= 1 && pos <= free, waiting: waiting, cap: c.cap, minP: c.minP, maxP: c.maxP, exact: c.exact };
  }
  // পরের রাউন্ডের আসন: এখনকার আসন + খালি আসনে অপেক্ষমাণদের ক্রম অনুযায়ী বসানো
  function nextSeatsPlan(st) {
    var r = C.room; if (!r || !r.meta) return null;
    var players = r.players || {}, c = capsFor(r.meta);
    var cur = ((st && st.seats) || []).filter(function (u) { return !!players[u]; });
    var next = cur.slice(0, c.cap);
    var waiting = waitingList(next, players);
    while (next.length < c.cap && waiting.length) next.push(waiting.shift());
    return { seats: next, needMore: next.length < c.minP, minP: c.minP, cap: c.cap, waiting: waiting };
  }
  function prepareNextSeats(st) {
    var plan = nextSeatsPlan(st);
    if (!plan || plan.needMore) return plan;
    var old = (st.seats || []).slice(), oldReady = st.ready || {};
    var changed = old.length !== plan.seats.length || old.some(function (u) { return plan.seats.indexOf(u) < 0; });
    if (!changed) return plan;
    st._oldSeats = old.filter(function (u) { return plan.seats.indexOf(u) < 0; });
    st.seats = plan.seats.slice();
    var nr = {};
    plan.seats.forEach(function (u) { if (oldReady[u]) nr[u] = true; });
    st.ready = nr;
    if (st.chips) { plan.seats.forEach(function (u) { if (st.chips[u] == null) st.chips[u] = chipsOf(u); }); }
    return plan;
  }
  function refreshUnknownWallets() {
    var wc = C.walletCache || {}, need = false;
    var pl = (C.room && C.room.players) || {};
    Object.keys(pl).forEach(function (u) { if (wc[u] == null) need = true; });
    if (need) loadWallets();
  }

  /* ---------------- home page casino lobby ---------------- */
  function famousArt() {
    return '<svg viewBox="0 0 120 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><linearGradient id="hf-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1c71"/><stop offset=".55" stop-color="#b83280"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs>' +
      '<rect width="120" height="60" fill="url(#hf-g)"/>' +
      '<circle cx="92" cy="16" r="9" fill="#ffe08a" opacity=".85"/>' +
      '<g fill="#1a1033" opacity=".88"><rect x="6" y="34" width="16" height="26"/><rect x="24" y="24" width="14" height="36"/><rect x="40" y="40" width="20" height="20"/><rect x="62" y="28" width="12" height="32"/><rect x="76" y="38" width="18" height="22"/><rect x="96" y="22" width="16" height="38"/></g>' +
      '<g fill="#ffd166" opacity=".9"><rect x="9" y="38" width="3" height="3"/><rect x="15" y="38" width="3" height="3"/><rect x="9" y="46" width="3" height="3"/><rect x="15" y="46" width="3" height="3"/><rect x="28" y="29" width="3" height="3"/><rect x="33" y="29" width="3" height="4"/><rect x="28" y="38" width="3" height="4"/><rect x="33" y="38" width="3" height="3"/><rect x="45" y="45" width="3" height="3"/><rect x="52" y="45" width="3" height="3"/><rect x="66" y="33" width="3" height="3"/><rect x="66" y="42" width="3" height="3"/><rect x="81" y="43" width="3" height="3"/><rect x="88" y="43" width="3" height="3"/><rect x="101" y="27" width="3" height="3"/><rect x="107" y="27" width="3" height="3"/><rect x="101" y="37" width="3" height="3"/><rect x="107" y="37" width="3" height="3"/></g>' +
      '<path d="M0 54 Q30 48 60 54 T120 54 V60 H0Z" fill="#0d0820"/>' +
      '</svg>';
  }
  /* ---------------- ছবি (WebP, পুরনো ফোনের জন্য JPG বিকল্প; lazy; না ছাড়লে জায়গা ফাঁকা হয় না) ---------------- */
  function picTag(name, alt, cls, key, zoomable) {
    return '<picture>' +
      '<source srcset="img/' + name + '.webp" type="image/webp">' +
      '<img src="img/' + name + '.jpg" alt="' + esc(alt) + '" loading="lazy" decoding="async"' +
      (cls ? ' class="' + cls + '"' : '') + ' data-img="' + (key || name) + '"' +
      (zoomable ? ' data-zoom="' + name + '"' : '') +
      ' onerror="var f=this.closest(\'.imgban,.win-joy,.learn-chart\');if(f)f.style.display=\'none\';">' +
      '</picture>';
  }
  function banHtml(name, alt, cls, key) {
    return '<figure class="imgban ' + (cls || "") + '">' + picTag(name, alt, "", key) + '</figure>';
  }
  function renderHomeLobby() {
    var host = document.getElementById("home-casino"); if (!host || !window.CasinoEngine) return;
    var h = banHtml("casino-amb", "গোলাপি-বেগুনি আঁকা ক্যাসিনোর আবহ — রুলেট টেবিল ও পোশাক পরা হোস্ট", "home-cz-amb", "casino-amb") + '<h2>🎰 ক্যাসিনো লবি — লাইভ খেলা</h2>' +
      '<p class="subtext">বন্ধুদের সাথে অনলাইনে ভার্চুয়াল চিপসে খেলুন। আগে <b>📖 শিখুন</b> চেপে নিয়ম দেখে নিন, তারপর <b>🎲 রুম বানান</b>। বন্ধু আপনার কোড দিয়ে <b>জয়েন</b> করবে।</p>' +
      '<div class="home-cz-list" id="home-cz-list">';
    LIVE_GAMES.forEach(function (g) {
      h += '<div class="home-cz-row" data-homegame="' + g.id + '">' +
        '<span class="home-cz-emo" aria-hidden="true">' + g.emoji + '</span>' +
        '<div class="home-cz-info"><b>' + esc(g.name) + '</b><small>👥 ' + seatsLabel(g.id) + '</small></div>' +
        '<div class="home-cz-btns">' +
          '<button type="button" class="btn btn-outline btn-sm" data-cz="home-learn" data-game="' + g.id + '" id="home-learn-' + g.id + '">📖 শিখুন</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-cz="home-create" data-game="' + g.id + '" id="home-create-' + g.id + '">🎲 রুম বানান</button>' +
        '</div></div>';
    });
    h += '</div>' +
      '<div class="cz-join-row home-cz-join"><input id="home-code-input" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="৬ সংখ্যার রুম কোড" aria-label="রুম কোড"><button type="button" class="btn btn-outline" data-cz="home-join" id="home-join">🔑 কোড দিয়ে জয়েন করুন</button></div>' +
      '<p class="cz-fine">শুরু করতে আগে Firebase কনফিগ বসাতে হবে — ধাপগুলো নিচের <b>লাইভ</b> ট্যাবে আছে। কনফিগ ছাড়াও শেখা আর স্কোর সব চলবে।</p>' +
      '<button type="button" class="home-fam-card" data-cz="home-famous" id="home-famous" aria-label="বিখ্যাত ক্যাসিনো দেখুন">' +
        '<span class="home-fam-art" aria-hidden="true">' + famousArt() + '</span>' +
        '<span class="home-fam-txt"><b>🌍 বিখ্যাত ক্যাসিনো</b><small>পৃথিবীর ১২টা নামী ক্যাসিনো — কোথায়, কী খেলা চলে, কীভাবে মানচিত্রে দেখবেন</small></span>' +
        '<span class="home-fam-go" aria-hidden="true">→</span></button>' +
      '<button type="button" class="btn btn-primary btn-lg home-share-big" data-cz="home-share" id="home-share-big">📤 বন্ধুদের পাঠান · ফোনে সেভ করার ধাপ</button>' +
      '<p class="cz-fine">লিংক পাঠানোর আগে বা পরে — Android আর iPhone দুটোর জন্যই সহজ বাংলায় ধাপ পাবেন।</p>';
    host.innerHTML = h;
  }
  function doQuickCreate() {
    var pg = C.pickedGame;
    createRoom(pg, C.tableType).then(function () { toast("রুম তৈরি হয়েছে — বন্ধুদের লিংক বা কোড পাঠান", 3200); })
      .catch(function (e) { toast(e.message || "রুম বানানো যায়নি"); });
  }
  function quickCreateFromHome(gameId) {
    if (!C.profile) loadProfile();
    C.pickedGame = gameId || C.pickedGame;
    if (!window.CasinoEngine) return;
    var configured = Net.hasConfig();
    if (!configured && !testModeForced()) {
      // Firebase কনফিগ নেই: ক্যাসিনো স্ক্রিনে সেটআপ বার্তা + টেস্ট মোড বাটন দেখাই, বাছাই মনে রাখি
      C._pendingCreate = C.pickedGame;
      openCasino();
      toast("আগে Firebase কনফিগ বসান, অথবা সেটআপ বার্তার “লোকাল টেস্ট মোডে খুলুন” চাপুন — তারপরেই রুম তৈরি হবে", 4200);
      return;
    }
    if (C.ready) { doQuickCreate(); return; }
    C._pendingCreate = C.pickedGame;
    openCasino();
  }
  function joinFromHome(code) {
    if (!C.profile) loadProfile();
    code = String(code || "").replace(/\D/g, "");
    if (code.length !== 6) { toast("৬ সংখ্যার রুম কোড দিন"); return; }
    var run = function () { joinRoom(code).catch(function (e) { toast(e.message || "জয়েন করা যায়নি"); }); };
    if (Net.uid) run(); else Net.init().then(run, function () { toast("নেটওয়ার্ক তৈরি হয়নি — ইন্টারনেট দেখুন"); });
  }
  function maybePendingCreate() {
    if (!C._pendingCreate || !C.ready) return;
    if (!Net.hasConfig() && !testModeForced()) return;
    var pg = C._pendingCreate; C._pendingCreate = null; C.pickedGame = pg;
    doQuickCreate();
  }

  /* ---------------- waiting lounge ---------------- */
  function roomLink(code) {
    try { return location.origin + location.pathname + "?room=" + code + (Net.mode === "test" ? "&test=1" : ""); } catch (e) { return "?room=" + code; }
  }
  function renderRoom() {
    var host = $("#cz-room"); if (!host || !C.room) return;
    var r = C.room, meta = r.meta || {}, pl = r.players || {};
    var eng = window.CasinoEngine.get(meta.gameId);
    var ids = Object.keys(pl).sort(function (a, b) { return (pl[a].joinedAt || 0) - (pl[b].joinedAt || 0); });
    var n = ids.length, minP = meta.minP || (eng && eng.minP) || 2, maxP = meta.maxP || 6, exact = !!meta.exact;
    var enough = exact ? n === minP : n >= minP;
    var meHost = meta.owner === Net.uid;
    var h = "";
    h += '<div class="panel cz-room-head">' +
      '<button class="g-back" data-cz="leave">← লবি</button>' +
      '<h2>' + esc(nameOfGame(meta.gameId)) + ' <span class="cz-table-tag">' + esc((TABLE_TYPES[meta.table] || TABLE_TYPES.normal).name) + '</span></h2>' +
      '<div class="cz-code-box"><div><small>রুম কোড</small><b id="cz-room-code">' + esc(r.code) + '</b></div>' +
        '<div class="cz-code-btns"><button class="btn btn-primary btn-sm" data-cz="copy" id="cz-copy-link">🔗 লিংক কপি</button>' +
        '<button class="btn btn-outline btn-sm" data-cz="wa" id="cz-wa-share">📲 WhatsApp</button></div></div>' +
      '<div class="cz-fine" id="cz-room-link">' + esc(roomLink(r.code)) + '</div>' +
      '<button type="button" class="btn btn-outline btn-sm cz-save-btn" data-cz="show-save" id="cz-room-save">📲 ফোনের হোম স্ক্রিনে সেভ করার ধাপ</button>' +
    '</div>';

    h += '<div class="panel cz-lounge">' +
      '<div class="cz-lounge-top">' +
        '<div class="cz-host-box" id="cz-host-box"><div id="cz-host-svg">' + window.CasinoHosts.svg(C.profile.host, enough ? "waiting" : "welcome", 96) + '</div><div class="cz-bubble" id="cz-bubble">' + esc(enough ? "সবাই এসে গেছেন! রুম মালিক শুরু করলেই টেবিল খুলবে।" : window.CasinoHostState("welcome").line) + '</div></div>' +
      '</div>' +
      '<h3>🪑 বসার তালিকা <small>(' + bn(n) + (exact ? " / " + bn(minP) : " / " + bn(maxP)) + ' জন)</small></h3>' +
      '<div class="cz-players" id="cz-room-players">' +
        ids.map(function (u) {
          var p = pl[u] || {};
          var isOwn = u === meta.owner;
          return '<div class="cz-player' + (u === Net.uid ? " me" : "") + (onlineIn(p, u) ? "" : " off") + '" data-uid="' + esc(u) + '">' +
            '<span class="cz-av">' + avatarOf(p) + '</span>' +
            '<span class="cz-pl-name">' + esc(p.name || "খেলোয়াড়") + (isOwn ? ' <em title="রুম মালিক">👑</em>' : '') + (u === Net.uid ? ' <small>(আপনি)</small>' : '') + '</span>' +
            '<span class="cz-dot" title="' + (onlineIn(p, u) ? "অনলাইন" : "অফলাইন") + '"></span>' +
            (meHost && u !== Net.uid ? '<button class="cz-kick" data-cz="kick" data-uid="' + esc(u) + '" title="বাদ দিন">✕ বাদ</button>' : '') +
            '</div>';
        }).join("") +
      '</div>' +
      '<div class="cz-need" id="cz-need">' + (enough ? "✅ যথেষ্ট খেলোয়াড় হয়েছে — শুরু করা যাবে" : "আরও " + bn(minP - n) + " জন দরকার") +
        (exact && n > minP ? " · এই খেলায় ঠিক " + bn(minP) + " জন খেলে" : "") + '</div>' +
      (meHost ? '<button class="btn btn-primary btn-lg" data-cz="start" id="cz-start"' + (enough ? "" : " disabled") + '>▶ খেলা শুরু করুন</button>'
        : '<div class="cz-fine">রুম মালিক খেলা শুরু করলে টেবিল খুলে যাবে।</div>') +
    '</div>';

    h += '<div class="panel cz-chat">' +
      '<h3>💬 আড্ডা <small>ছোট কথা আর ইমোজি</small></h3>' +
      '<div class="cz-chat-list" id="cz-chat-list"></div>' +
      '<div class="cz-emoji-row" id="cz-emoji-row">' + ["😀", "😎", "😂", "🤑", "👏", "🔥", "🎉", "🍀", "♠️", "♥️"].map(function (e) { return '<button type="button" data-cz="emoji" data-e="' + e + '">' + e + '</button>'; }).join("") + '</div>' +
      '<div class="cz-chat-form"><input id="cz-chat-input" maxlength="200" placeholder="কিছু লিখুন…" aria-label="চ্যাট মেসেজ"><button class="btn btn-primary btn-sm" data-cz="send" id="cz-chat-send">পাঠান</button></div>' +
    '</div>';
    host.innerHTML = h;
    renderChat();
    // fill chat input if re-render lost nothing (input recreated)
    var ci = $("#cz-chat-input");
    if (ci) ci.addEventListener("keydown", function (ev) { if (ev.key === "Enter") sendChat(); });
  }

  function renderChat() {
    var el = $("#cz-chat-list"); if (!el || !C.room) return;
    var chat = C.room.chat || {};
    var keys = Object.keys(chat).sort(function (a, b) { return (chat[a].ts || 0) - (chat[b].ts || 0); }).slice(-40);
    var stick = el.scrollHeight - el.scrollTop - el.clientHeight < 40 || !el.children.length;
    el.innerHTML = keys.length ? keys.map(function (k) {
      var m = chat[k] || {};
      var mine = m.uid === Net.uid;
      return '<div class="cz-msg' + (mine ? " me" : "") + '"><b>' + avatarOf(m) + ' ' + esc(m.name || "খেলোয়াড়") + '</b> <span>' + esc(m.text || "") + '</span></div>';
    }).join("") : '<div class="cz-fine">এখনও কোনো মেসেজ নেই। “হাই” বলে শুরু করুন!</div>';
    if (stick) el.scrollTop = el.scrollHeight;
  }
  function sendChat() {
    var inp = $("#cz-chat-input"); if (!inp || !C.room) return;
    var txt = (inp.value || "").trim();
    if (!txt) return;
    inp.value = "";
    pushChat(txt);
  }
  function pushChat(txt) {
    if (!C.room) return;
    Net.push("rooms/" + C.room.code + "/chat", { uid: Net.uid, name: C.profile.name, avatar: C.profile.avatar, text: String(txt).slice(0, 200), ts: Date.now() }).catch(function () {});
    if (window.CasinoAudio) window.CasinoAudio.play("msg");
  }

  function copyText(url) {
    function done() { toast("লিংক কপি হয়েছে ✅ এখন বন্ধুদের পাঠান", 3000); if (window.CasinoAudio) window.CasinoAudio.play("click"); }
    function legacy() {
      try {
        var ta = document.createElement("textarea"); ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); done();
      } catch (e) { toast("লিংক: " + url, 6000); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, legacy); else legacy();
  }
  function shareWhatsApp(code) {
    var txt = "🃏 হাজারী ক্যাসিনোতে আমার টেবিলে আসুন! রুম কোড: " + code + "\n" + roomLink(code);
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  }

  function kickPlayer(uid) {
    if (!C.room || !C.room.meta || C.room.meta.owner !== Net.uid) return;
    var pl = C.room.players[uid];
    Net.remove("rooms/" + C.room.code + "/players/" + uid).then(function () {
      toast((pl ? pl.name : "খেলোয়াড়") + "-কে রুম থেকে বাদ দেওয়া হয়েছে", 2600);
    }).catch(function () { toast("বাদ দেওয়া যায়নি"); });
  }

  /* ---------------- host game loop ---------------- */
  function E() { return window.CasinoEngine; }
  function loadWallets() {
    return Net.get("wallets").then(function (w) {
      var out = {};
      Object.keys(w || {}).forEach(function (u) { out[u] = (w[u] && typeof w[u].chips === "number") ? w[u].chips : 10000; });
      C.walletCache = Object.assign(C.walletCache || {}, out);
      return C.walletCache;
    }).catch(function () { return C.walletCache || {}; });
  }
  function chipsOf(uid) { return C.walletCache && C.walletCache[uid] != null ? C.walletCache[uid] : 10000; }
  function chipsSnapshot() {
    var o = {};
    var wc = C.walletCache || {};
    if (C.room && C.room.game && C.room.game.seats) C.room.game.seats.forEach(function (u) { o[u] = chipsOf(u); });
    return o;
  }
  function startGame() {
    return Promise.resolve().then(function () {
      if (!C.room || !C.room.meta) throw new Error("রুম পাওয়া যায়নি");
      var meta = C.room.meta;
      if (meta.owner !== Net.uid) throw new Error("শুধু রুম মালিক খেলা শুরু করতে পারেন");
      var eng = E().get(meta.gameId);
      var pl = C.room.players || {};
      var ids = Object.keys(pl).sort(function (a, b) { return (pl[a].joinedAt || 0) - (pl[b].joinedAt || 0); });
      if (eng.exact && ids.length !== eng.minP) throw new Error("এই খেলায় ঠিক " + bn(eng.minP) + " জন লাগবে (এখন " + bn(ids.length) + " জন)");
      if (ids.length < eng.minP) throw new Error("খেলা শুরু করতে কমপক্ষে " + bn(eng.minP) + " জন লাগবে");
      if (ids.length > eng.maxP) throw new Error("সর্বোচ্চ " + bn(eng.maxP) + " জন খেলতে পারে — বাড়তি খেলোয়াড়দের বাদ দিন");
      var opts = Object.assign({}, eng.tables[meta.table] || eng.tables.normal);
      opts.hostUid = meta.owner;
      return loadWallets().then(function () {
        var chips = {}; ids.forEach(function (u) { chips[u] = chipsOf(u); });
        C.engine = eng;
        C.hostState = eng.create(ids, opts, Object.assign({}, chips));
        C.lastSettled = null; C._proc = {};
        return persistHost().then(function () {
          return Net.update("rooms/" + meta.code + "/meta", { status: "playing", startedAt: Date.now() });
        });
      });
    });
  }
  function persistHost() {
    var code = C.hostCode || (C.room && C.room.code);
    var eng = C.engine, st = C.hostState;
    if (!code || !eng || !st) return Promise.resolve();
    var priv = eng.privateOf ? eng.privateOf(st) : {};
    var oldSeats = st._oldSeats; if (oldSeats) delete st._oldSeats;
    var writes = [Net.set("rooms/" + code + "/secret/state", st), Net.set("rooms/" + code + "/game", eng.pub(st))];
    st.seats.forEach(function (u) { writes.push(Net.set("rooms/" + code + "/hands/" + u, priv[u] != null ? priv[u] : null)); });
    (oldSeats || []).forEach(function (u) { if (st.seats.indexOf(u) < 0) writes.push(Net.remove("rooms/" + code + "/hands/" + u)); });
    return Promise.all(writes).catch(function (e) { console.warn("persistHost", e); });
  }
  function maybeSettle() {
    var st = C.hostState, eng = C.engine, code = C.hostCode;
    if (!st || !eng || st.phase !== "result" || !st.result) return Promise.resolve();
    var key = code + ":" + eng.id + ":" + st.round;
    if (st._settledRound === key || C.lastSettled === key) return Promise.resolve();
    st._settledRound = key; C.lastSettled = key;
    return applyWalletDeltas(st.result.deltas || {}, key, code).then(function () { return persistHost(); });
  }
  function applyHostAction(uid, action, isAuto) {
    var eng = C.engine, st = C.hostState;
    if (!eng || !st || !action) return false;
    // পরের রাউন্ড শুরুর আগে আসন ঠিক করি: বাদ পড়া আসন খালি, অপেক্ষমাণ দর্শক উঠে আসে
    if (action.type === "next" && st.phase === "result") {
      var plan = prepareNextSeats(st);
      if (plan && plan.needMore) {
        if (!isAuto && C.isHost) toast("পরের রাউন্ড শুরু করতে কমপক্ষে " + bn(plan.minP) + " জন লাগবে — আরও বন্ধুকে রুম কোড পাঠান", 3400);
        return false;
      }
    }
    if (eng.id === "holdem") st.chips = Object.assign({}, st.chips || {}, chipsSnapshot());
    var chips = eng.id === "holdem" ? (st.chips && st.chips[uid] != null ? st.chips[uid] : 0) : chipsOf(uid);
    var cost = 0;
    try { cost = eng.cost(st, uid, action) || 0; } catch (e) { cost = 0; }
    if (!isAuto && cost > chips) {
      var fb = eng.auto(st);
      if (!fb) return false;
      action = fb;
      try { cost = eng.cost(st, uid, action) || 0; } catch (e2) { cost = 0; }
      if (cost > chips) return false;
      isAuto = true;
    }
    var r = eng.act(st, uid, action);
    if (!r || !r.ok) {
      // কল ব্রিজে ভুল চাল হলে কারও হয়ে নিজে থেকে কার্ড ফেলা হয় না — কারণ দেখিয়ে আটকে রাখে
      if (!isAuto && uid === Net.uid && r && r.error) toast(r.error, 3000);
      if (!isAuto && eng.id !== "callbridge") {
        var a2 = eng.auto(st);
        if (a2) {
          var r2 = eng.act(st, uid, a2);
          if (r2 && r2.ok) { persistHost(); maybeSettle(); return true; }
        }
      }
      return false;
    }
    persistHost(); maybeSettle();
    return true;
  }
  function onMoves(moves) {
    if (!C.isHost || !C.hostState || !moves) return;
    var code = C.hostCode;
    C._proc = C._proc || {};
    var uids = Object.keys(moves).sort(function (a, b) { return (moves[a].ts || 0) - (moves[b].ts || 0); });
    uids.forEach(function (u) {
      var mv = moves[u];
      if (!mv || !mv.id || C._proc[u] === mv.id) return;
      C._proc[u] = mv.id;
      applyHostAction(u, mv.action, false);
      Net.get("rooms/" + code + "/moves/" + u).then(function (cur) {
        if (cur && cur.id === mv.id) return Net.remove("rooms/" + code + "/moves/" + u);
      }).catch(function () {});
    });
  }
  function hostAttach(code) {
    if (C.hostCode === code && C.unsubMoves) return;
    if (C.unsubMoves) { try { C.unsubMoves(); } catch (e) {} }
    C.hostCode = code;
    if (C.room && C.room.meta) C.engine = E().get(C.room.meta.gameId) || C.engine;
    C.unsubMoves = Net.on("rooms/" + code + "/moves", function (moves) { onMoves(moves); });
    clearInterval(C.hostTimer);
    C.hostTimer = setInterval(function () { hostTick(false); }, 1000);
    Net.get("rooms/" + code + "/secret/state").then(function (st) {
      if (C.room && C.room.code === code && st && !C.hostState) {
        C.hostState = st; C.lastSettled = st._settledRound || null;
      }
      if (C.room && C.room.code === code) Net.get("rooms/" + code + "/moves").then(onMoves).catch(function () {});
    }).catch(function () {});
  }
  function hostTick(force) {
    if (!C.isHost || !C.hostState || !C.engine) return;
    var st = C.hostState;
    if (st.phase === "result" || st.phase === "showdown" || st.phase === "dealer") return;
    if (st.turn && st.deadline && (force || Date.now() > st.deadline)) {
      var auto = C.engine.auto(st);
      if (auto) applyHostAction(st.turn, auto, true);
    }
  }
  function hostForce(action) {
    if (!C.isHost || !C.hostState) return;
    applyHostAction(Net.uid, action, false);
  }
  function sendAction(action) {
    if (!C.room) return;
    if (window.CasinoAudio) {
      var t = action.type;
      if (["bet", "raise", "chaal", "call", "ante"].indexOf(t) >= 0) window.CasinoAudio.play("chip");
      else if (["play", "hit", "done", "bid", "select"].indexOf(t) >= 0) window.CasinoAudio.play("card");
      else window.CasinoAudio.play("click");
    }
    var id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    Net.set("rooms/" + C.room.code + "/moves/" + Net.uid, { id: id, action: action, ts: Date.now() }).catch(function () { toast("চাল পাঠানো যায়নি — ইন্টারনেট দেখুন"); });
  }
  function sendActionFromButton(t) {
    var raw = t.getAttribute("data-act");
    var a; try { a = JSON.parse(raw); } catch (e) { return; }
    if (a.amount === true) {
      var game = C.room && C.room.game;
      var amounts = (game && game.opts && game.opts.chips) || [];
      a.amount = (C._betAmt && amounts.indexOf(C._betAmt) >= 0) ? C._betAmt : (amounts[0] || (game && game.opts ? game.opts.minBet : 10));
    }
    // কল ব্রিজ: ভুল কার্ড আগেই সহজ বাংলায় কারণ দেখিয়ে আটকাই (হোস্টের কাছে না পাঠিয়ে)
    if (a.type === "play" && C.room && C.room.meta && C.room.meta.gameId === "callbridge" && C.room.game) {
      var cbEng = window.CasinoEngine && window.CasinoEngine.get("callbridge");
      var myHand = Array.isArray(C.room.myHand) ? C.room.myHand : null;
      if (cbEng && cbEng.legal && myHand) {
        var hs = {}; hs[Net.uid] = myHand;
        var err = cbEng.legal({ trick: C.room.game.trick || [], hands: hs }, Net.uid, a.card);
        if (err) { toast(err, 3200); if (window.CasinoAudio) window.CasinoAudio.play("lose"); renderTable(); return; }
      }
    }
    sendAction(a);
  }

  /* ---------------- table rendering helpers ---------------- */
  function cardHtml(tok, cls) {
    cls = cls || "";
    if (tok == null || tok === "?" || tok === "") return '<span class="pcard back ' + cls + '"></span>';
    var s = String(tok).slice(-1), r = String(tok).slice(0, -1);
    var red = s === "♥" || s === "♦";
    return '<span class="pcard' + (red ? " red" : "") + " " + cls + '"><b>' + esc(r) + '</b><i>' + s + '</i></span>';
  }
  function sideName(s) { return s === "player" ? "প্লেয়ার" : s === "banker" ? "ব্যাংকার" : "টাই"; }
  function spotName(b) {
    var m = { red: "লাল", black: "কালো", odd: "বিজোড়", even: "জোড়", low: "১–১৮", high: "১৯–৩৬" };
    if (b.kind === "straight") return "সংখ্যা " + b.n;
    if (b.kind === "dozen") return "ডজন " + b.n;
    if (b.kind === "column") return "কলাম " + b.n;
    return m[b.kind] || b.kind;
  }
  function hostStateFor(game, uid) {
    if (!game) return "waiting";
    if (game.phase === "result") return (game.result && (game.result.winners || []).indexOf(uid) >= 0) ? "win" : "waiting";
    if (game.turn === uid) return "yourturn";
    if (game.round > 1 || (game.deck && game.deck.length === 0 && game.phase === "bet")) return "dealing";
    return "dealing";
  }

  function boardFor(gameId, game, uid, vs, view) {
    var players = (C.room && C.room.players) || {};
    var pages = {};
    var iAmHost = !!(C.room && C.room.meta && C.room.meta.owner === uid);
    function seatHead(u, extra) {
      var pl = players[u] || {};
      return '<div class="cz-seat-head">' + (extra || "") + '<span class="cz-av">' + avatarOf(pl) + '</span><b>' + esc(pl.name || "খেলোয়াড়") + '</b>' + (u === uid ? ' <small>(আপনি)</small>' : '') +
        (iAmHost && u !== uid ? '<button type="button" class="cz-kick cz-kick-t" data-cz="kick" data-uid="' + esc(u) + '" title="টেবিল থেকে বাদ দিন">✕ বাদ</button>' : '') + '</div>';
    }
    if (gameId === "blackjack") {
      var d = game.dealer || [];
      var dTotal = d.filter(function (c) { return c !== "?" && c != null; });
      var h = '<div class="cz-dealer"><span class="cz-lbl">ডিলার</span><div class="cz-cards">' + d.map(function (c) { return cardHtml(c); }).join("") + '</div>' +
        (d.length && (game.phase === "dealer" || game.phase === "result") ? '<span class="cz-total">' + E().bjTotal(dTotal).total + '</span>' : '') + '</div>';
      h += '<div class="cz-seats">';
      game.seats.forEach(function (u) {
        var rv = game.revealed && game.revealed.players ? game.revealed.players[u] : null;
        h += '<div class="cz-seat' + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + '">' + seatHead(u);
        if (rv) {
          rv.forEach(function (row) {
            h += '<div class="cz-hand"><div class="cz-cards">' + row.cards.map(function (c) { return cardHtml(c, "sm"); }).join("") + '</div><span class="cz-total">' + row.total + '</span><small>' + esc(row.text) + '</small></div>';
          });
        } else if (u === uid && vs.hands && vs.hands[uid]) {
          vs.hands[uid].hands.forEach(function (hd) {
            var t = E().bjTotal(hd.cards).total;
            h += '<div class="cz-hand' + (hd.done ? " done" : "") + '"><div class="cz-cards">' + hd.cards.map(function (c) { return cardHtml(c, "sm"); }).join("") + '</div><span class="cz-total">' + t + '</span><small>৳' + hd.bet + '</small></div>';
          });
        } else {
          var n = (game.handCounts && game.handCounts[u]) || 0;
          h += '<div class="cz-cards">' + new Array(n + 1).join('<span class="pcard back sm"></span>') + '</div>' + (game.phase === "bet" && game.bets && game.bets[u] != null ? '<span class="cz-bet">৳' + game.bets[u] + '</span>' : '');
        }
        h += '</div>';
      });
      return h + '</div>';
    }
    if (gameId === "baccarat") {
      var ph = game.playerHand || [], bh = game.bankerHand || [];
      var h2 = '<div class="cz-bacc">' +
        '<div class="cz-bacc-hand"><span class="cz-lbl">প্লেয়ার</span><div class="cz-cards">' + (ph.length ? ph.map(function (c) { return cardHtml(c); }).join("") : '<span class="cz-fine">কার্ড বাঁটার অপেক্ষা…</span>') + '</div>' + (game.pTotal != null ? '<span class="cz-total">' + game.pTotal + '</span>' : '') + '</div>' +
        '<div class="cz-bacc-hand"><span class="cz-lbl">ব্যাংকার</span><div class="cz-cards">' + (bh.length ? bh.map(function (c) { return cardHtml(c); }).join("") : '<span class="cz-fine">—</span>') + '</div>' + (game.bTotal != null ? '<span class="cz-total">' + game.bTotal + '</span>' : '') + '</div>';
      if (game.bets && game.bets[uid]) h2 += '<div class="cz-mybet">আপনার বাজি: ' + sideName(game.bets[uid].side) + ' · ৳' + game.bets[uid].amount + '</div>';
      if (game.road && game.road.length) {
        h2 += '<div class="cz-road"><span class="cz-fine">রোডম্যাপ (বিড প্লেট)</span><div class="cz-road-grid">' + game.road.slice(-28).map(function (r) { return '<span class="cz-bead ' + r.o + '" title="' + r.p + '-' + r.b + '">' + (r.o === "player" ? "P" : r.o === "banker" ? "B" : "T") + '</span>'; }).join("") + '</div></div>';
      }
      return h2 + '</div>';
    }
    if (gameId === "roulette") {
      var reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
      var h3 = '<div class="cz-roul-hist">' + (game.history || []).slice(-18).map(function (x) { return '<span class="cz-bead ' + x.c + '">' + x.n + '</span>'; }).join("") + '</div>';
      if (game.phase === "bet") {
        var chipVals = (game.opts && game.opts.chips) || [10, 50, 100];
        var amt = chipVals.indexOf(C._rouletteAmt) >= 0 ? C._rouletteAmt : chipVals[0];
        h3 += '<div class="cz-roul-chips">' + chipVals.map(function (v) { return '<button class="cz-chip' + (v === amt ? " on" : "") + '" data-cz="roulette-chip" data-v="' + v + '">৳' + v + '</button>'; }).join("") + '<span class="cz-fine">চিপ বাছুন, তারপর ঘরে ট্যাপ করুন</span></div>';
        h3 += '<div class="cz-roul-board"><button class="cz-num green cz-num-zero" data-cz="roulette-spot" data-kind="straight" data-n="0">0</button>';
        for (var n = 1; n <= 36; n++) h3 += '<button class="cz-num ' + (reds.indexOf(n) >= 0 ? "red" : "black") + '" data-cz="roulette-spot" data-kind="straight" data-n="' + n + '">' + n + '</button>';
        h3 += '</div>';
        h3 += '<div class="cz-roul-out">' + [["red", "লাল"], ["black", "কালো"], ["odd", "বিজোড়"], ["even", "জোড়"], ["low", "১–১৮"], ["high", "১৯–৩৬"]].map(function (x) { return '<button class="cz-out" data-cz="roulette-spot" data-kind="' + x[0] + '">' + x[1] + '</button>'; }).join("") + '</div>';
        h3 += '<div class="cz-roul-out">' + [1, 2, 3].map(function (i) { return '<button class="cz-out" data-cz="roulette-spot" data-kind="dozen" data-n="' + i + '">ডজন ' + i + '</button>'; }).join("") + [1, 2, 3].map(function (i) { return '<button class="cz-out" data-cz="roulette-spot" data-kind="column" data-n="' + i + '">কলাম ' + i + '</button>'; }).join("") + '</div>';
        var myB = (game.bets && game.bets[uid]) || [];
        if (myB.length) h3 += '<div class="cz-mybet">আপনার বাজি: ' + myB.map(function (b) { return spotName(b) + " ৳" + b.amount; }).join(" · ") + '</div>';
      } else if (game.phase === "result" && game.number != null) {
        h3 += '<div class="cz-roul-result"><div class="cz-roul-ball ' + game.color + '">' + game.number + '</div><b>' + esc(game.result.text) + '</b></div>';
      }
      return h3;
    }
    if (gameId === "casinowar") {
      var h4 = '<div class="cz-cwar"><div class="cz-cwar-side"><span class="cz-lbl">ডিলার</span>' + (game.dealerCard ? cardHtml(game.dealerCard) : cardHtml("?")) + (game.revealed && game.revealed.warDealer ? '<small>ওয়ার কার্ড</small>' + cardHtml(game.revealed.warDealer, "sm") : '') + '</div><div class="cz-seats">';
      game.seats.forEach(function (u) {
        var my = game.cards && game.cards[u];
        var warCard = game.revealed && game.revealed.warPlayers ? game.revealed.warPlayers[u] : null;
        h4 += '<div class="cz-seat' + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + '">' + seatHead(u) +
          '<div class="cz-cards">' + (my ? cardHtml(my, "sm") : '') + (warCard ? cardHtml(warCard, "sm") : '') + '</div>' +
          (game.bets && game.bets[u] != null ? '<span class="cz-bet">৳' + game.bets[u] + '</span>' : '') + (game.warCards && game.warCards[u] === true ? '<span class="cz-badge">ওয়ার!</span>' : '') + '</div>';
      });
      return h4 + '</div></div>';
    }
    if (gameId === "teenpatti") {
      var h5 = '<div class="cz-pot"><span>পট</span><b>৳' + (game.pot || 0) + '</b><span>চাল ৳' + (game.stake || 0) + '</span></div><div class="cz-seats">';
      game.seats.forEach(function (u) {
        var rv = game.revealed && game.revealed[u];
        var mine = u === uid && vs.hands && vs.hands[uid];
        var packed = game.packed && game.packed[u];
        var cards = rv || (mine ? vs.hands[uid] : null);
        var n2 = (game.handCounts && game.handCounts[u]) || 0;
        h5 += '<div class="cz-seat' + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + (packed ? " folded" : "") + '">' + seatHead(u) +
          '<div class="cz-cards">' + (packed ? '<span class="cz-fine">প্যাক</span>' : cards ? cards.map(function (c) { return cardHtml(c, "sm"); }).join("") : new Array(n2 + 1).join('<span class="pcard back sm"></span>')) + '</div>' +
          ((game.packed && game.packed[u]) ? '' : (game.seen && game.seen[u] ? '<span class="cz-badge">দেখা</span>' : '<span class="cz-badge">ব্লাইন্ড</span>')) +
          (game.invested && game.invested[u] ? '<span class="cz-bet">৳' + game.invested[u] + '</span>' : '') + '</div>';
      });
      return h5 + '</div>';
    }
    if (gameId === "holdem") {
      var comm = game.community || [];
      var h6 = '<div class="cz-comm">' + [0, 1, 2, 3, 4].map(function (i) { return comm[i] ? cardHtml(comm[i]) : '<span class="pcard slot"></span>'; }).join("") + '</div>';
      h6 += '<div class="cz-pot"><span>পট</span><b>৳' + (game.pot || 0) + '</b></div>';
      h6 += '<div class="cz-seats">';
      game.seats.forEach(function (u, i) {
        var p = (game.players && game.players[u]) || {};
        var rv = game.revealed && game.revealed.players ? game.revealed.players[u] : null;
        var mine = u === uid && vs.hands && vs.hands[uid];
        var cards = rv || (mine ? vs.hands[uid] : null);
        var badges = (i === game.dealerIdx ? '<span class="cz-btn-d" title="ডিলার বাটন">D</span>' : '') + (game.sbUid === u ? '<span class="cz-badge">SB</span>' : '') + (game.bbUid === u ? '<span class="cz-badge">BB</span>' : '');
        h6 += '<div class="cz-seat' + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + (p.folded ? " folded" : "") + '">' + seatHead(u, badges) +
          '<div class="cz-cards">' + (p.folded ? '<span class="cz-fine">ফোল্ড</span>' : cards ? cards.map(function (c) { return cardHtml(c, "sm"); }).join("") : '<span class="pcard back sm"></span><span class="pcard back sm"></span>') + '</div>' +
          (p.bet ? '<span class="cz-bet">৳' + p.bet + '</span>' : '') + (p.allIn ? '<span class="cz-badge">অল-ইন</span>' : '') + '</div>';
      });
      return h6 + '</div>';
    }
    if (gameId === "threecard") {
      var dh = game.dealerHand || [];
      var rev = game.revealed;
      var h7 = '<div class="cz-dealer"><span class="cz-lbl">ডিলার</span><div class="cz-cards">' + (rev && rev.dealer ? rev.dealer.map(function (c) { return cardHtml(c); }).join("") : dh.map(function () { return cardHtml("?"); }).join("")) + '</div>' + (rev ? '<small>' + esc(rev.dealerHand) + (rev.qualified ? " — কোয়ালিফাই ✓" : " — কোয়ালিফাই ✗") + '</small>' : '') + '</div>';
      h7 += '<div class="cz-seats">';
      game.seats.forEach(function (u) {
        var bt = game.bets && game.bets[u];
        h7 += '<div class="cz-seat' + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + (bt && !bt.played && game.phase !== "bet" && game.phase !== "result" ? " folded" : "") + '">' + seatHead(u) +
          (bt ? '<span class="cz-bet">অ্যান্টি ৳' + bt.ante + (bt.pairPlus ? " + PP" : "") + '</span>' : '') +
          (game.phase === "play" && bt && (game.acted && game.acted[u]) ? '<span class="cz-badge">' + (bt.played ? "প্লে" : "ফোল্ড") + '</span>' : '') + '</div>';
      });
      return h7 + '</div>';
    }
    if (gameId === "callbridge" || gameId === "spades") {
      var tr = game.trick || [];
      var h8 = '<div class="cz-trick">' + (tr.length ? tr.map(function (p) {
        var pl = players[p.uid] || {};
        return '<div class="cz-trick-card"><small>' + esc(pl.name || "") + '</small>' + cardHtml(p.card) + '</div>';
      }).join("") : '<span class="cz-fine">' + (game.phase === "bid" ? "নিলাম চলছে…" : "ট্রিকের অপেক্ষা…") + '</span>') + '</div>';
      var info, isCB = gameId === "callbridge";
      if (isCB) {
        var cbT = game.totals || {};
        var cbp = game.seats.map(function (u) { return esc((players[u] || {}).name || "") + " " + bn((game.playerTricks && game.playerTricks[u]) || 0) + " পিঠ"; }).join(" · ");
        var cbCalls = game.seats.map(function (u) { return esc((players[u] || {}).name || "") + " কল " + (game.calls && game.calls[u] != null ? bn(game.calls[u]) : "—"); });
        var cbTot = game.seats.map(function (u) { return esc((players[u] || {}).name || "") + " " + bn(cbT[u] || 0); }).join(" · ");
        info = "♠ ইস্কাবন তুরুপ · প্রত্যেকের পিঠ: " + cbp + " · কল: " + cbCalls.join(", ") + " · মোট স্কোর: " + cbTot;
        var lt = game.lastTrick;
        if (lt && lt.cards && lt.cards.length) {
          info += '<br><small>আগের হাত: ' + lt.cards.map(function (p) { return esc((players[p.uid] || {}).name || "") + " " + esc(p.card); }).join(" · ") + " — " + esc((players[lt.winner] || {}).name || "") + " জিতেছে</small>";
        }
      } else {
        info = "দল ১: " + bn(game.teamTricks[0]) + " হাত (ডাক " + (game.teamBid ? bn(game.teamBid[0]) : "-") + ", ব্যাগ " + (game.bags ? bn(game.bags[0]) : "০") + ") · দল ২: " + bn(game.teamTricks[1]) + " হাত (ডাক " + (game.teamBid ? bn(game.teamBid[1]) : "-") + ", ব্যাগ " + (game.bags ? bn(game.bags[1]) : "০") + ")" + (game.phase === "play" ? (game.spadesBroken ? " · স্পেডস ভাঙা" : " · স্পেডস ভাঙা নেই") : "");
      }
      h8 += '<div class="cz-trick-info">' + info + '</div><div class="cz-seats">';
      game.seats.forEach(function (u, i) {
        var bidTxt = "";
        if (gameId === "spades" && game.bids && game.bids[u] != null) bidTxt = game.bids[u] === 0 ? "নিল" : "ডাক " + bn(game.bids[u]);
        if (isCB) {
          if (game.calls && game.calls[u] != null) bidTxt = "নিজের কল " + bn(game.calls[u]);
        }
        h8 += '<div class="cz-seat' + (isCB ? '' : ' team-' + ((i % 2) + 1)) + (game.turn === u ? " turn" : "") + (u === uid ? " me" : "") + '">' + seatHead(u, isCB ? '' : '<span class="cz-team-badge">দল ' + bn((i % 2) + 1) + '</span>') +
          '<span class="cz-badge">' + bn((game.playerTricks && game.playerTricks[u]) || 0) + (isCB ? ' পিঠ' : ' হাত') + '</span>' + (bidTxt ? '<span class="cz-bet">' + bidTxt + '</span>' : '') +
          (isCB ? '<span class="cz-badge cz-cb-total">মোট ' + bn((game.totals && game.totals[u]) || 0) + '</span>' : '') +
          '<span class="cz-badge">' + ((game.handCounts && game.handCounts[u]) || 0) + ' কার্ড</span></div>';
      });
      return h8 + '</div>';
    }
    return "";
  }

  function myHandHtml(gameId, game, uid, vs) {
    if (gameId === "teenpatti" && vs.hands && vs.hands[uid]) {
      return '<div class="cz-myhand"><span class="cz-lbl">আপনার ৩ কার্ড</span><div class="cz-cards">' + vs.hands[uid].map(function (c) { return cardHtml(c); }).join("") + '</div></div>';
    }
    if (gameId === "threecard" && vs.hands && vs.hands[uid]) {
      var ev = E().eval3p(vs.hands[uid]);
      return '<div class="cz-myhand"><span class="cz-lbl">আপনার ৩ কার্ড · ' + esc(ev.name) + '</span><div class="cz-cards">' + vs.hands[uid].map(function (c) { return cardHtml(c); }).join("") + '</div></div>';
    }
    if (gameId === "callbridge" && vs.hands && vs.hands[uid] && (game.phase === "bid" || (game.phase === "play" && game.turn !== uid))) {
      var hc = vs.hands[uid].slice().sort(function (a, b) { return E().suitOf(a) - E().suitOf(b) || E().rankOf(b) - E().rankOf(a); });
      return '<div class="cz-myhand cz-cb-hand" id="cz-cb-hand"><span class="cz-lbl">আপনার ' + bn(hc.length) + ' কার্ড · ♠ ইস্কাবন তুরুপ</span><div class="cz-cards">' + hc.map(function (c) { return cardHtml(c, "sm"); }).join("") + '</div></div>';
    }
    return "";
  }

  function actionsHtml(game, view) {
    var acts = view.actions || [];
    var h = "";
    if (view.amounts && view.prompt) {
      var amounts = view.amounts;
      var sel = C._betAmt && (amounts.indexOf(C._betAmt) >= 0 || amounts.length === 0) ? C._betAmt : amounts[0];
      h += '<div class="cz-amts"><span class="cz-fine">বাজির পরিমাণ</span>' + amounts.map(function (v) { return '<button class="cz-chip' + (v === sel ? " on" : "") + '" data-cz="pick-amt" data-v="' + v + '">৳' + v + '</button>'; }).join("") + '</div>';
    }
    if (!acts.length) return h;
    h += '<div class="cz-actions" id="cz-actions">';
    acts.forEach(function (a) {
      var payload = {};
      Object.keys(a).forEach(function (k) { if (k !== "label" && k !== "style" && k !== "disabled") payload[k] = a[k]; });
      var attr = esc(JSON.stringify(payload));
      if (a.type === "play" && a.card) {
        h += '<button class="cz-cardbtn' + (a.disabled ? " dis" : "") + '" data-cz="act" data-act="' + attr + '"' + (a.disabled ? " disabled" : "") + '>' + cardHtml(a.card) + '</button>';
        return;
      }
      var cls = "btn " + (a.style === "primary" ? "btn-primary" : a.style === "danger" ? "btn-danger-outline" : a.style === "dim" ? "btn-outline dim" : "btn-outline") + " cz-act";
      h += '<button class="' + cls + '" data-cz="act" data-act="' + attr + '"' + (a.disabled ? " disabled" : "") + '>' + esc(a.label || a.type) + '</button>';
    });
    return h + '</div>';
  }

  function resultHtml(game, uid, meta) {
    if (game.phase !== "result" || !game.result) return "";
    var res = game.result, players = (C.room && C.room.players) || {};
    var h = '<div class="cz-result" id="cz-result"><h4>' + esc(res.text || "ফলাফল") + '</h4>';
    game.seats.forEach(function (u) {
      var pl = players[u] || {};
      var d = res.deltas && res.deltas[u] != null ? res.deltas[u] : null;
      var det = null;
      (res.details || []).forEach(function (x) { if (x.uid === u) det = x; });
      h += '<div class="cz-res-row' + (d > 0 ? " win" : d < 0 ? " lose" : "") + '"><span class="cz-av">' + avatarOf(pl) + '</span><b>' + esc(pl.name || "খেলোয়াড়") + (u === uid ? " (আপনি)" : "") + '</b>' +
        (det && det.text ? '<small>' + esc(det.text) + '</small>' : '') +
        (d != null ? '<span class="cz-delta">' + (d > 0 ? "+" : "") + bn(d) + '</span>' : '') + '</div>';
    });
    if (C.isHost && meta && meta.gameId === "callbridge") h += '<button class="btn btn-primary btn-sm" data-cz="cb-end" id="cz-cb-end">🏁 খেলা শেষ করে ফল দেখুন</button>';
    if (C.isHost) h += '<button class="btn btn-outline btn-sm" data-cz="force-next" id="cz-next-force">সবার অপেক্ষা না করে পরের রাউন্ড খুলুন</button>';
    return h + '</div>';
  }

  function cbFinalHtml(game, uid) {
    var fin = game.final || {}, players = (C.room && C.room.players) || {};
    var h = '<div class="cz-felt"><div class="panel cz-cb-final" id="cz-cb-final"><h2>🏁 খেলা শেষ — মোট স্কোর</h2>' +
      '<p class="subtext">' + esc(fin.text || "") + ' · মোট ' + bn(fin.rounds || 0) + ' রাউন্ড খেলা হয়েছে। চিপস = মোট পয়েন্ট × ১০।</p><div class="cz-cb-rank">';
    (fin.ranking || []).forEach(function (r, i) {
      var pl = players[r.uid] || {};
      h += '<div class="cz-cb-rrow' + (r.winner ? " win" : "") + '" data-uid="' + esc(r.uid) + '" data-pos="' + (i + 1) + '">' +
        '<span class="cz-cb-rpos">' + (r.winner ? "🏆" : bn(r.pos)) + '</span><span class="cz-av">' + avatarOf(pl) + '</span><b>' + esc(pl.name || "খেলোয়াড়") + (r.uid === uid ? " (আপনি)" : "") + '</b>' +
        '<span class="cz-cb-rtot">' + bn(r.total) + ' পয়েন্ট</span><span class="cz-cb-rchips">' + bn(r.chips) + ' চিপস</span>' +
        (r.winner ? '<span class="cz-cb-rwin">' + ((fin.winners || []).length > 1 ? "যুগ্ম জয়ী" : "জয়ী") + '</span>' : '') + '</div>';
    });
    h += '</div>';
    if (C.isHost) h += '<div class="btn-row"><button type="button" class="btn btn-primary" data-cz="cb-restart" id="cz-cb-restart">🔄 নতুন খেলা শুরু করুন</button></div>';
    else h += '<p class="cz-fine">হোস্ট নতুন খেলা শুরু করলে আবার খেলা যাবে।</p>';
    return h + '</div></div>';
  }

  function renderTable() {
    var host = $("#cz-table");
    if (!host || !C.room || !C.room.meta) return;
    var r = C.room, meta = r.meta, game = r.game, uid = Net.uid;
    var top = '<div class="cz-table-top"><button class="g-back" data-cz="leave-table" id="cz-leave-table">← লবি</button>' +
      '<div class="cz-table-title"><b>' + esc(nameOfGame(meta.gameId)) + '</b><span>' + esc((TABLE_TYPES[meta.table] || TABLE_TYPES.normal).name) + ' · রাউন্ড ' + bn(game ? game.round : 1) + '</span></div>' +
      '<button class="btn btn-outline btn-sm" data-cz="table-chat-toggle" id="cz-chat-toggle">💬 আড্ডা</button></div>';
    if (!game) { host.innerHTML = top + '<div class="panel"><h2>কার্ড বাঁটা হচ্ছে…</h2><p class="subtext">রুম মালিক টেবিল সাজাচ্ছেন।</p></div>'; return; }
    if (meta.gameId === "callbridge" && game.phase === "ended") { host.innerHTML = top + cbFinalHtml(game, uid); return; }
    var eng = E().get(meta.gameId);
    C.viewEngine = eng;
    var handsObj = {};
    if (r.myHand != null) handsObj[uid] = r.myHand;
    var vs = Object.assign({}, game, { hands: handsObj });
    var view;
    try { view = eng.view(vs, uid, { chips: C.wallet ? C.wallet.chips : 0 }) || { prompt: "", actions: [] }; }
    catch (e) { console.error("view error", e); view = { prompt: "…", actions: [] }; }
    C._specInfo = spectatorInfo(game);
    var sp = C._specInfo;
    var spectTxt = "";
    if (sp && !sp.seated) {
      spectTxt = sp.willSit
        ? "👀 আপনি এখন দর্শক — খেলা চলছে। পরের রাউন্ড থেকে আপনিও টেবিলে বসবেন!"
        : "⏳ আসন খালি নেই — আপনি অপেক্ষার তালিকায় " + bn(sp.pos) + " নম্বরে। কেউ বাদ পড়লে পরের রাউন্ডে আসন পাবেন।";
      view = { prompt: spectTxt, actions: [] };
    }
    var hs = window.CasinoHostState(sp && !sp.seated ? "waiting" : hostStateFor(game, uid));
    var bubble = spectTxt ? spectTxt : (game.phase === "result" ? ((game.result && game.result.text) || hs.line) : (game.turn === uid ? hs.line : (view.prompt || hs.line)));
    var players = r.players || {};
    var h = top;
    if (spectTxt) h += '<div class="panel cz-spect-banner" id="cz-spect-banner"><b>👀 দর্শক মোড</b><span>' + esc(spectTxt) + '</span></div>';
    h += '<div class="cz-felt">';
    h += '<div class="cz-host-row"><div class="cz-host-box"><div class="cz-host-svg-wrap" id="cz-host-svg">' + window.CasinoHosts.svg(C.profile.host, hs.id, 104) + '</div>' +
      '<div class="cz-bubble" id="cz-bubble"><b>' + esc(window.CasinoHosts.HOSTS[C.profile.host].name) + ':</b> ' + esc(bubble) + '</div></div></div>';
    h += '<div class="cz-board" id="cz-board">' + boardFor(meta.gameId, game, uid, vs, view) + '</div>';
    if (sp && sp.waiting.length) {
      h += '<div class="cz-spec-list" id="cz-spec-list">👀 দর্শক / অপেক্ষমাণ: ' + sp.waiting.map(function (u, i) {
        var pl = players[u] || {};
        return '<span class="cz-spec' + (u === uid ? " me" : "") + '">' + avatarOf(pl) + ' ' + esc(pl.name || "খেলোয়াড়") + ' <small>ক্রম ' + bn(i + 1) + (i < sp.free ? " · পরের রাউন্ডে আসন" : " · অপেক্ষায়") + '</small></span>';
      }).join(" ") + '</div>';
    }
    h += '<div class="cz-timer" id="cz-timer"><div class="cz-timer-bar"><i></i></div><span></span></div>';
    h += myHandHtml(meta.gameId, game, uid, vs);
    h += '<div class="cz-prompt" id="cz-prompt">' + esc(view.prompt || "") + '</div>';
    h += actionsHtml(game, view);
    if (C.isHost && game.phase === "bet" && meta.gameId === "roulette") h += '<div class="cz-host-force"><button class="btn btn-outline btn-sm" data-cz="force-spin" id="cz-force-spin">🎡 এখনই স্পিন চালান</button></div>';
    h += resultHtml(game, uid, meta);
    h += '<div class="cz-turn-dir" id="cz-turn-arrow">' + (meta.gameId === "callbridge" ? '↺ <small>বাঁট ও পালা ঘড়ির কাঁটার উল্টো দিকে এগোয় · ♠ ইস্কাবন তুরুপ</small>' : '↻ <small>পালা ঘড়ির কাঁটার দিকে এগোয়</small>') + '</div>';
    h += '</div>';
    if (C.chatOpen) {
      h += '<div class="panel cz-chat cz-table-chat" id="cz-table-chat-panel"><h3>💬 আড্ডা</h3><div class="cz-chat-list" id="cz-tc-list"></div>' +
        '<div class="cz-emoji-row">' + ["😀", "😎", "😂", "🤑", "👏", "🔥", "🎉", "🍀"].map(function (e) { return '<button type="button" data-cz="tx-emoji" data-e="' + e + '">' + e + '</button>'; }).join("") + '</div>' +
        '<div class="cz-chat-form"><input id="cz-table-chat-input" maxlength="200" placeholder="কিছু লিখুন…" aria-label="চ্যাট মেসেজ"><button class="btn btn-primary btn-sm" data-cz="tx-send">পাঠান</button></div></div>';
    }
    host.innerHTML = h;
    renderTableChat();
    updateTimer();
    // sounds on result
    var rk = meta.gameId + ":" + game.round;
    if (game.phase === "result") {
      if (C._lastResultKey !== rk) {
        C._lastResultKey = rk;
        if (window.CasinoAudio) {
          var d = game.result && game.result.deltas ? game.result.deltas[uid] : 0;
          window.CasinoAudio.play(d > 0 ? "win" : "lose");
        }
        if (game.result && (game.result.winners || []).indexOf(uid) >= 0) HZ().launchConfetti && HZ().launchConfetti();
      }
    } else if (game.phase !== "result") C._lastResultKey = null;
  }

  function renderTableChat() {
    var el = $("#cz-tc-list");
    if (!el || !C.room) return;
    var chat = C.room.chat || {};
    var keys = Object.keys(chat).sort(function (a, b) { return (chat[a].ts || 0) - (chat[b].ts || 0); }).slice(-30);
    el.innerHTML = keys.length ? keys.map(function (k) {
      var m = chat[k] || {};
      return '<div class="cz-msg' + (m.uid === Net.uid ? " me" : "") + '"><b>' + avatarOf(m) + ' ' + esc(m.name || "খেলোয়াড়") + '</b> <span>' + esc(m.text || "") + '</span></div>';
    }).join("") : '<div class="cz-fine">এখনও কোনো মেসেজ নেই।</div>';
    el.scrollTop = el.scrollHeight;
  }

  var timerTick = null;
  function updateTimer() {
    var el = $("#cz-timer");
    if (!el) return;
    var game = C.room && C.room.game;
    if (!game || !game.turn || !game.deadline) { el.style.display = "none"; return; }
    el.style.display = "block";
    var left = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
    var pct = Math.max(0, Math.min(100, (left / 30) * 100));
    var bar = el.querySelector("i"), txt = el.querySelector("span");
    if (bar) { bar.style.width = pct + "%"; bar.className = left <= 10 ? "low" : ""; }
    var pl = C.room.players && C.room.players[game.turn];
    if (txt) txt.textContent = left > 0 ? ("⏱ " + bn(left) + " সেকেন্ড — " + (pl ? pl.name : "খেলোয়াড়") + "-এর পালা") : "⏱ সময় শেষ — নিরাপদ চাল বসছে…";
  }
  function ensureTimerTick() {
    if (timerTick) return;
    timerTick = setInterval(function () {
      updateTimer();
      var game = C.room && C.room.game;
      if (game && game.phase !== "result" && game.turn && game.deadline) {
        var b = document.querySelector('#cz-actions [data-cz="act"]:not([disabled])');
        if (b) b.classList.add("waiting");
      }
    }, 250);
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target.closest("[data-cz]") : null;
    if (!t) return;
    if (t.getAttribute("data-cz") === "pick-amt") { C._betAmt = Number(t.getAttribute("data-v")); renderTable(); }
  });
  var _origRoute = routeRoomScreen;
  routeRoomScreen = function () { _origRoute(); ensureTimerTick(); };

  function debugTimeout() { hostTick(true); }

  /*__PART2__*/

  /* ---------------- global events ---------------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target.closest("[data-cz]") : null;
    if (!t) return;
    var act = t.getAttribute("data-cz");
    if (window.CasinoAudio) { window.CasinoAudio.unlock(); if (window.CasinoAudio.isMusicOn() === false && C.ready) setTimeout(function () { if (!window.CasinoAudio.isMuted()) window.CasinoAudio.startMusic(); }, 50); }
    if (act === "force-test") {
      Net.forceTest().then(function () { afterNet(); });
    } else if (act === "pick") {
      C.pickedGame = t.getAttribute("data-game"); renderLobby();
    } else if (act === "tabletype") {
      C.tableType = t.getAttribute("data-v"); if (C.wallet) C.wallet.currentTable = C.tableType; renderLobby();
    } else if (act === "host") {
      saveProfileField("host", t.getAttribute("data-v")); renderLobby();
    } else if (act === "bonus") {
      claimBonus();
    } else if (act === "edit-profile") {
      openProfileModal();
    } else if (act === "refresh-lb") {
      refreshLeaders().then(function () { toast("লিডারবোর্ড রিফ্রেশ হয়েছে"); });
    } else if (act === "rejoin") {
      var last = loadJSON("casino_lastroom", null);
      if (last && last.code) joinRoom(last.code).catch(function (e) { toast(e.message || "রুমটি আর নেই"); });
    } else if (act === "create") {
      var btn = t; btn.disabled = true;
      createRoom(C.pickedGame, C.tableType).then(function () { btn.disabled = false; }).catch(function (e) { btn.disabled = false; toast(e.message || "রুম বানানো যায়নি"); });
    } else if (act === "join") {
      var inp = $("#cz-code-input"); joinRoom(inp ? inp.value : "").catch(function (e) { toast(e.message || "জয়েন করা যায়নি"); });
    } else if (act === "leave") {
      leaveRoom();
    } else if (act === "copy") {
      copyText(roomLink(C.room.code));
    } else if (act === "wa") {
      if (window.CasinoAudio) window.CasinoAudio.play("click");
      var ok = navigator.share ? navigator.share({ title: "হাজারী ক্যাসিনো", text: "রুম কোড: " + C.room.code + " — আমার টেবিলে আসুন!", url: roomLink(C.room.code) }).then(function () {}, function () { shareWhatsApp(C.room.code); }) : null;
      if (!ok) shareWhatsApp(C.room.code);
    } else if (act === "kick") {
      kickPlayer(t.getAttribute("data-uid"));
    } else if (act === "start") {
      startGame().catch(function (e) { toast(e.message || "খেলা শুরু করা যায়নি"); });
    } else if (act === "emoji") {
      pushChat(t.getAttribute("data-e"));
    } else if (act === "send") {
      sendChat();
    } else if (act === "act") {
      sendActionFromButton(t);
    } else if (act === "force-next" || act === "force-spin") {
      hostForce(act === "force-spin" ? { type: "done", force: true } : { type: "next", force: true });
    } else if (act === "cb-end") {
      hostForce({ type: "endgame" });
    } else if (act === "cb-restart") {
      hostForce({ type: "restart" });
    } else if (act === "table-chat-toggle") {
      C.chatOpen = !C.chatOpen; renderTable();
    } else if (act === "tx-send") {
      var ti = $("#cz-table-chat-input");
      if (ti && ti.value.trim()) { pushChat(ti.value.trim()); ti.value = ""; }
    } else if (act === "tx-emoji") {
      pushChat(t.getAttribute("data-e"));
    } else if (act === "leave-table") {
      leaveRoom();
    } else if (act === "roulette-spot") {
      var amt = C._rouletteAmt || (C.room && C.room.game && C.room.game.opts.chips ? C.room.game.opts.chips[0] : 10);
      sendAction({ type: "bet", kind: t.getAttribute("data-kind"), n: t.getAttribute("data-n") != null && t.getAttribute("data-n") !== "" ? Number(t.getAttribute("data-n")) : undefined, amount: amt });
    } else if (act === "roulette-chip") {
      C._rouletteAmt = Number(t.getAttribute("data-v")); renderTable();
    } else if (act === "profile-save") {
      saveProfileModal();
    } else if (act === "profile-close") {
      var m = $("#cz-modal"); if (m) m.classList.add("hidden");
    } else if (act === "nav-live") {
      openCasino();
    } else if (act === "home-learn") {
      HZ().openGame(t.getAttribute("data-game"));
    } else if (act === "home-create") {
      quickCreateFromHome(t.getAttribute("data-game"));
    } else if (act === "home-join") {
      var hj = $("#home-code-input"); joinFromHome(hj ? hj.value : "");
    } else if (act === "home-share") {
      if (HZ().openShare) HZ().openShare(); else toast("শেয়ার পেজ এখনো তৈরি হয়নি");
    } else if (act === "show-save") {
      if (HZ().openShare) HZ().openShare();
    } else if (act === "home-famous") {
      if (HZ().openFamous) HZ().openFamous(); else toast("বিখ্যাত ক্যাসিনো পেজ এখনো তৈরি হয়নি");
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter") return;
    if (ev.target && ev.target.id === "cz-code-input") { var b = $("#cz-join"); if (b) b.click(); }
    if (ev.target && ev.target.id === "home-code-input") { var hb = $("#home-join"); if (hb) hb.click(); }
    if (ev.target && ev.target.id === "cz-table-chat-input") { var s = $('[data-cz="tx-send"]'); if (s) s.click(); }
  });

  /* ---------------- profile modal ---------------- */
  function openProfileModal() {
    var m = $("#cz-modal");
    if (!m) {
      m = document.createElement("div"); m.id = "cz-modal"; m.className = "modal-bg hidden";
      document.body.appendChild(m);
    }
    m.innerHTML = '<div class="modal-box cz-modal-box">' +
      '<h3>👤 আপনার নাম ও ছবি</h3>' +
      '<p class="subtext">নাম ও ছবি ফোনে সেভ থাকবে। বন্ধুরা টেবিলে এটাই দেখবে।</p>' +
      '<label class="cz-label" for="cz-name-input">নাম</label>' +
      '<input id="cz-name-input" maxlength="16" value="' + esc(C.profile.name) + '" placeholder="আপনার নাম">' +
      '<div class="cz-label">ছবি বাছুন</div>' +
      '<div class="cz-av-pick" id="cz-av-pick">' + AVATARS.map(function (a) {
        return '<button type="button" class="cz-av-opt' + (a === C.profile.avatar ? " on" : "") + '" data-cz="av" data-a="' + a + '">' + a + '</button>';
      }).join("") + '</div>' +
      '<div class="btn-row"><button class="btn btn-primary" data-cz="profile-save" id="cz-profile-save">সেভ করুন</button><button class="btn btn-outline" data-cz="profile-close">বাতিল</button></div>' +
    '</div>';
    m.classList.remove("hidden");
    m.onclick = function (ev) {
      if (ev.target === m) { m.classList.add("hidden"); return; }
      var av = ev.target.closest ? ev.target.closest('[data-cz="av"]') : null;
      if (av) {
        C._pendingAvatar = av.getAttribute("data-a");
        $all(".cz-av-opt", m).forEach(function (b) { b.classList.toggle("on", b === av); });
      }
    };
    C._pendingAvatar = C.profile.avatar;
  }
  function saveProfileModal() {
    var name = ($("#cz-name-input") ? $("#cz-name-input").value : "").trim().slice(0, 16) || C.profile.name;
    C.profile.name = name;
    if (C._pendingAvatar) C.profile.avatar = C._pendingAvatar;
    saveProfileField("name", C.profile.name);
    saveProfileField("avatar", C.profile.avatar);
    var m = $("#cz-modal"); if (m) m.classList.add("hidden");
    renderLobby();
    toast("প্রোফাইল সেভ হয়েছে");
  }

  renderHomeLobby();
  window.Casino = {
    open: openCasino, join: joinRoom, leave: leaveRoom,
    state: C, historyList: historyList,
    _go: go, _bn: bn, _num: num, _esc: esc, _toast: toast,
    openTable: function () { renderTable(); },
    renderHome: renderHomeLobby, createFromHome: quickCreateFromHome,
    _debug: { hostTick: function () { hostTick(true); }, startGame: startGame, state: C, sendAction: sendAction },
    _cardHtml: cardHtml
  };
})();
