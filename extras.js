/* =====================================================================
   extras.js — "আরও" হাব: পোকার র‍্যাংকিং চার্ট · ক্যাসিনো ইংরেজি ডিকশনারি ·
   খেলার ইতিহাস · লিডারবোর্ড · মাসিক সিজন · স্কোর খাতায় যাওয়ার দরজা
   ===================================================================== */
(function () {
  "use strict";
  var BN = "০১২৩৪৫৬৭৮৯";
  function bn(v) { return String(v).replace(/[0-9]/g, function (d) { return BN.charAt(+d); }); }
  function num(n) { return bn(Number(n || 0).toLocaleString("en-US")); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function HZ() { return window.HZ || { showScreen: function () {}, showToast: function (m) { console.log(m); }, launchConfetti: function () {} }; }
  function go(id) { HZ().showScreen(id); }
  function toast(m, ms) { HZ().showToast(m, ms || 2600); }
  var TAB = "chart";

  function card(tok, cls) {
    cls = cls || "";
    if (tok === "?") return '<span class="mc back sm ' + cls + '"></span>';
    if (tok.charAt(0) === "#") return '<span class="chip-tok">' + esc(tok.slice(1)) + '</span>';
    var s = tok.slice(-1), r = tok.slice(0, -1), red = s === "♥" || s === "♦";
    return '<span class="mc sm ' + (red ? "red " : "") + cls + '"><b>' + esc(r) + '</b><i>' + s + '</i></span>';
  }

  var POKER = [
    { cards: ["10♠", "J♠", "Q♠", "K♠", "A♠"], name: "রয়্যাল ফ্লাশ", en: "Royal Flush", note: "একই রঙের ১০, J, Q, K, A — সবার সেরা, ৬,৫০,০০০-এ ১ বার" },
    { cards: ["5♥", "6♥", "7♥", "8♥", "9♥"], name: "স্ট্রেট ফ্লাশ", en: "Straight Flush", note: "একই রঙের ৫টা পরপর কার্ড" },
    { cards: ["9♠", "9♥", "9♦", "9♣", "K♠"], name: "ফোর-অব-আ-কাইন্ড", en: "Four of a Kind", note: "একই নম্বরের ৪টা কার্ড (কোয়াড)" },
    { cards: ["8♠", "8♥", "8♦", "4♣", "4♠"], name: "ফুল হাউস", en: "Full House", note: "৩টা এক নম্বর + ২টা আরেক নম্বর" },
    { cards: ["2♦", "5♦", "9♦", "J♦", "K♦"], name: "ফ্লাশ", en: "Flush", note: "একই রঙের ৫টা (নম্বর যেকোনো)" },
    { cards: ["4♠", "5♥", "6♦", "7♣", "8♠"], name: "স্ট্রেট", en: "Straight", note: "পরপর ৫টা, রঙ আলাদা। A-2-3-4-5 সবচেয়ে ছোট, ১০-J-Q-K-A সবচেয়ে বড়" },
    { cards: ["Q♠", "Q♥", "Q♦", "3♣", "8♠"], name: "থ্রি-অব-আ-কাইন্ড", en: "Three of a Kind", note: "একই নম্বরের ৩টা (সেট/ট্রিপস)" },
    { cards: ["J♠", "J♥", "5♦", "5♣", "A♠"], name: "টু পেয়ার", en: "Two Pair", note: "দুটো আলাদা জোড়া" },
    { cards: ["10♠", "10♥", "A♦", "7♣", "3♠"], name: "ওয়ান পেয়ার", en: "One Pair", note: "একটা জোড়া" },
    { cards: ["A♠", "J♦", "8♣", "5♥", "2♠"], name: "হাই কার্ড", en: "High Card", note: "কিছুই মেলে না — সবচেয়ে বড় কার্ড দেখে সিদ্ধান্ত" }
  ];
  var RANK3 = [
    { cards: ["A♠", "A♥", "A♦"], name: "ট্রেইল / থ্রি-অব-আ-কাইন্ড", note: "তিন পাত্তি: সবার সেরা · থ্রি কার্ড পোকার: স্ট্রেট ফ্লাশের নিচে, স্ট্রেটের ওপরে" },
    { cards: ["5♥", "6♥", "7♥"], name: "পিওর সিকোয়েন্স / স্ট্রেট ফ্লাশ", note: "একই রঙের পরপর ৩টা — তিন পাত্তিতে ট্রেইলের নিচে, থ্রি কার্ড পোকারে সবার সেরা" },
    { cards: ["8♠", "9♥", "10♦"], name: "সিকোয়েন্স / স্ট্রেট", note: "পরপর ৩টা, রঙ আলাদা" },
    { cards: ["2♦", "7♦", "K♦"], name: "কালার / ফ্লাশ", note: "একই রঙের ৩টা" },
    { cards: ["Q♠", "Q♥", "7♦"], name: "পেয়ার", note: "২টা একই নম্বর" },
    { cards: ["A♠", "J♦", "8♣"], name: "হাই কার্ড", note: "কিছুই মেলে না" }
  ];
  var DICT = [
    ["Table", "টেবিল", "টেবিল", "যেখানে খেলা বসে"],
    ["Dealer", "ডিলার / কার্ড বাঁটার লোক", "ডিলার", "কার্ড বাঁটে, নিয়ম দেখে, টেবিল সামলায়"],
    ["Chip", "খেলার মুদ্রা (টোকেন)", "চিপ", "এখানে সব চিপ ভার্চুয়াল — আসল টাকা নয়"],
    ["Bet", "বাজি ধরা", "বেট", "খেলায় চিপ বসানো"],
    ["Ante", "শুরুর বাধ্যতামূলক বাজি", "অ্যান্টি", "বুট; খেলায় ঢোকার মূল্য"],
    ["Raise", "বাজি বাড়ানো", "রেইজ", "আগের বাজির চেয়ে বেশি বসানো"],
    ["Call", "সমান বাজি দেওয়া", "কল", "আগের বাজির সমান দেওয়া"],
    ["Check", "না বাড়িয়ে খেলা চালু রাখা", "চেক", "কল করার কিছু না থাকলে টোকা দিয়ে বোঝানো"],
    ["Fold", "হাত ছেড়ে দেওয়া", "ফোল্ড", "এই রাউন্ডে আর খেলবেন না (তিন পাত্তিতে Pack)"],
    ["All-in", "সব চিপস ঢেলে দেওয়া", "অল-ইন", "আপনার সব চিপস বাজিতে"],
    ["Blinds", "বাধ্যতামূলক অন্ধ বাজি", "ব্লাইন্ডস", "হোল্ড'এমে SB (ছোট) আর BB (বড়)"],
    ["Pot", "টেবিলে জমা সব বাজি", "পট", "জিতলে এই পুরো টাকাটাই পাবেন"],
    ["Side pot", "আলাদা পট", "সাইড পট", "কেউ অল-ইন করলে বাকিদের অতিরিক্ত বাজির আলাদা হিসাব"],
    ["Flop / Turn / River", "মাঝের ৩ / ১ / ১ কার্ড", "ফ্লপ / টার্ন / রিভার", "হোল্ড'এমে ধাপে ধাপে খোলা ৫ কমিউনিটি কার্ড"],
    ["Hole cards", "হাতের গোপন কার্ড", "হোল কার্ড", "শুধু আপনি দেখবেন"],
    ["Community cards", "সবার মাঝের কার্ড", "কমিউনিটি কার্ড", "সবাই মিলিয়ে ব্যবহার করে"],
    ["Showdown", "হাত খুলে তুলনা", "শোডাউন", "শেষ বাজির পর কার্ড দেখিয়ে জয়-হার"],
    ["Hand", "হাত / এক দান কার্ড", "হ্যান্ড", "খেলোয়াড়ের কাছে থাকা কার্ড"],
    ["Hit", "আরেকটা কার্ড নেওয়া", "হিট", "ব্ল্যাকজ্যাকের ২১-এর দিকে এগোনো"],
    ["Stand", "থেমে যাওয়া", "স্ট্যান্ড", "আর কার্ড নেবেন না"],
    ["Double down", "বাজি দ্বিগুণ করে ১ কার্ড", "ডাবল ডাউন", "প্রথম ২ কার্ডে করা যায়"],
    ["Split", "এক জোড়া কার্ড দুহাতে ভাগ", "স্প্লিট", "ব্ল্যাকজ্যাক: একই মানের ২ কার্ডে"],
    ["Bust", "২১ পেরিয়ে যাওয়া", "বাস্ট", "সাথে সাথে হারা"],
    ["Push", "বাজি ফেরত (সমান)", "পুশ", "কেউ হারেনি, কেউ জেতেনি"],
    ["Insurance", "বীমা বাজি", "ইনস্যুরেন্স", "ডিলারের ব্ল্যাকজ্যাক হলে বাঁচার বাজি (এই অ্যাপের টেবিলে নেই)"],
    ["Natural / Blackjack", "শুরুর ২ কার্ডেই ২১", "ন্যাচারাল", "৩:২ পেআউট"],
    ["Commission", "কমিশন / ডিলারের অংশ", "কমিশন", "ব্যাকারাটে ব্যাংকার জিতলে ৫% কাটা হয়"],
    ["Banker / Player", "ব্যাংকার / খেলোয়াড় হাত", "ব্যাংকার / প্লেয়ার", "ব্যাকারাটে দুই হাত — আপনি যেকোনোটায় বাজি ধরবেন"],
    ["Tie", "সমান / ড্র", "টাই", "ব্যাকারাটে টাই-এ ৮:১; ক্যাসিনো ওয়ারে টাই হলে ওয়ার/আত্মসমর্পণ"],
    ["Surrender", "আত্মসমর্পণ", "সারেন্ডার", "ক্যাসিনো ওয়ারে টাই হলে অর্ধেক বাজি ফেরত"],
    ["Straight up", "একটি সংখ্যায় বাজি", "স্ট্রেইট আপ", "রুলেটে ৩৫:১ পেআউট"],
    ["Odd / Even", "বিজোড় / জোড়", "অড / ইভেন", "রুলেটে ১:১ পেআউট"],
    ["House edge", "বাড়ির সুবিধা", "হাউস এজ", "দীর্ঘমেয়াদে ক্যাসিনো যতটা এগিয়ে (রুলেটে ২.৭%)"],
    ["Call / Nil / Bag", "ডাক / শূন্য হাত / ব্যাগ", "কল / নিল / ব্যাগ", "কল ব্রিজ ও স্পেডসের শব্দ — স্পেডসে ১০ ব্যাগ = −১০০"],
    ["Joker / Wild", "জোকার / যেকোনো কার্ড", "জোকার / ওয়াইল্ড", "রামি ও পাই গাউয়ে অন্য কার্ডের বিকল্প"],
    ["Trick", "এক দান (৪টা কার্ড)", "ট্রিক", "কল ব্রিজ, স্পেডস, ব্রিজে সবচেয়ে বড় কার্ড ট্রিক জেতে"],
    ["Trump", "তুরুপ রং", "ট্রাম্প", "স্পেডসে ♠ সর্বদা তুরুপ; কল ব্রিজে তুরুপ নেই"],
    ["Contract", "চুক্তি (কত হাত জিতব)", "কন্ট্রাক্ট", "ব্রিজে নিলামে ডাকা হাতের প্রতিশ্রুতি"],
    ["Void", "কোনো রং না থাকা", "ভয়েড", "লিড করা রং না থাকলে অন্য রং বা তুরুপ কাটা যায়"]
  ];

  function openMore(tab) {
    if (tab) TAB = tab;
    go("screen-more");
    window.scrollTo(0, 0);
    render();
  }
  function addHistory(kind, title, detail, extra) {
    try {
      var h = JSON.parse(localStorage.getItem("casino_history_v1") || "[]");
      h.unshift({ ts: Date.now(), kind: kind, game: title, name: "", delta: null, detail: detail || "", extra: extra || "" });
      localStorage.setItem("casino_history_v1", JSON.stringify(h.slice(0, 80)));
    } catch (e) {}
    if ($("#screen-more.active")) render();
  }

  function render() {
    var host = $("#more-body"); if (!host) return;
    var h = '<div class="sc-head"><button class="g-back" data-more="score-home">← স্কোর</button><h2>✨ আরও</h2>' +
      '<p class="subtext">স্কোর খাতা, পোকার হাতের ক্রম, ক্যাসিনোর ইংরেজি শব্দ, খেলার ইতিহাস আর লিডারবোর্ড — সব এক জায়গায়।</p></div>';
    h += '<div class="more-tabs" role="tablist">' +
      [["chart", "🃏 র‍্যাংকিং"], ["dict", "📖 ডিকশনারি"], ["history", "🕘 ইতিহাস"], ["leaders", "🏆 লিডারবোর্ড"], ["season", "📅 সিজন"]].map(function (t) {
        return '<button class="more-tab' + (TAB === t[0] ? " on" : "") + '" data-more-tab="' + t[0] + '" id="more-tab-' + t[0] + '" role="tab">' + t[1] + '</button>';
      }).join("") + '</div>';
    h += '<div class="more-panel" id="more-panel">' + panelHtml() + '</div>';
    host.innerHTML = h;
    if (TAB === "leaders" || TAB === "season") loadLeaders();
    var ds = $("#more-dict-search");
    if (ds) { renderDictList(ds.value); ds.addEventListener("input", function () { renderDictList(ds.value); }); }
  }
  function panelHtml() {
    if (TAB === "chart") return chartHtml();
    if (TAB === "dict") return dictHtml();
    if (TAB === "history") return historyHtml();
    return '<div class="panel"><h3>লোড হচ্ছে…</h3></div>';
  }
  function chartHtml() {
    var h = '<div class="panel"><h3>🃏 পোকার হ্যান্ড র‍্যাংকিং চার্ট (৫ কার্ড)</h3><p class="subtext">ওপরের হাত নিচের হাতকে হারায়। একই হাত হলে কিকার (পরের বড় কার্ড) দেখে সিদ্ধান্ত হয়।</p><div class="pc-list">';
    POKER.forEach(function (r, i) {
      h += '<div class="pc-row' + (i === 0 ? " top" : "") + '"><span class="pc-rank">' + bn(i + 1) + '</span>' +
        '<div class="pc-cards">' + r.cards.map(function (c) { return card(c); }).join("") + '</div>' +
        '<div class="pc-txt"><b>' + esc(r.name) + ' <small>' + esc(r.en) + '</small></b><span>' + esc(r.note) + '</span></div></div>';
    });
    h += '</div></div>';
    h += '<div class="panel"><h3>🎴 ৩ কার্ডের হাত (তিন পাত্তি ও থ্রি কার্ড পোকার)</h3><p class="subtext">দুই খেলায় ক্রম একটু আলাদা — নিচে আগে তিন পাত্তি, তারপর থ্রি কার্ড পোকারের ক্রম।</p><div class="pc-list">';
    RANK3.forEach(function (r, i) {
      h += '<div class="pc-row"><span class="pc-rank">' + bn(i + 1) + '</span><div class="pc-cards">' + r.cards.map(function (c) { return card(c); }).join("") + '</div>' +
        '<div class="pc-txt"><b>' + esc(r.name) + '</b><span>' + esc(r.note) + '</span></div></div>';
    });
    h += '</div><div class="pc-three"><b>থ্রি কার্ড পোকারের ক্রম:</b> স্ট্রেট ফ্লাশ → থ্রি-অব-আ-কাইন্ড → স্ট্রেট → ফ্লাশ → পেয়ার → হাই কার্ড।<br><b>তিন পাত্তির ক্রম:</b> ট্রেইল (তিন এক) → পিওর সিকোয়েন্স → সিকোয়েন্স → কালার → পেয়ার → হাই কার্ড।</div></div>';
    return h;
  }
  function dictHtml() {
    var h = '<div class="panel"><h3>📖 ক্যাসিনোর ইংরেজি শব্দ — মানে ও উচ্চারণ</h3>' +
      '<p class="subtext">টেবিলে ইংরেজি শুনে ঘাবড়াবেন না। নিচে শব্দ, বাংলা মানে আর কাছাকাছি উচ্চারণ দেওয়া আছে।</p>' +
      '<input id="more-dict-search" class="dict-search" placeholder="শব্দ খুঁজুন (যেমন Raise, Dealer…)" aria-label="শব্দ খুঁজুন">' +
      '<div class="dict-list" id="dict-list"></div><p class="cz-fine">উচ্চারণ ইংরেজি না জানা বন্ধুদের জন্য সহজ করে লেখা — নিখুঁত IPA নয়।</p></div>';
    return h;
  }
  function renderDictList(q) {
    var el = $("#dict-list"); if (!el) return;
    q = (q || "").trim().toLowerCase();
    var rows = DICT.filter(function (d) {
      if (!q) return true;
      return (d[0] + " " + d[1] + " " + d[2] + " " + d[3]).toLowerCase().indexOf(q) >= 0;
    });
    el.innerHTML = rows.length ? rows.map(function (d) {
      return '<div class="dict-row"><div class="dict-en">' + esc(d[0]) + '</div><div class="dict-bn"><b>' + esc(d[1]) + '</b><span class="dict-pron">উচ্চারণ: ' + esc(d[2]) + '</span><small>' + esc(d[3]) + '</small></div></div>';
    }).join("") : '<div class="cz-fine">এই শব্দ পাওয়া যায়নি।</div>';
  }
  function historyHtml() {
    var hist = [];
    try { hist = JSON.parse(localStorage.getItem("casino_history_v1") || "[]"); } catch (e) {}
    var h = '<div class="panel"><h3>🕘 খেলার ইতিহাস</h3><p class="subtext">লাইভ টেবিলের ফলাফল আর স্কোর খাতার রেকর্ড এই ফোনে জমা থাকে (শেষ ৮০টা)।</p>';
    if (!hist.length) h += '<div class="cz-fine">এখনও কোনো খেলার ইতিহাস নেই। লাইভ টেবিলে এক রাউন্ড খেলুন বা স্কোর খাতায় স্কোর রাখুন।</div>';
    else {
      h += '<div class="hist-list">';
      hist.forEach(function (x) {
        var dt = new Date(x.ts);
        var when = bn(dt.getDate()) + "/" + bn(dt.getMonth() + 1) + " " + bn(dt.getHours()) + ":" + bn(String(dt.getMinutes()).padStart(2, "0"));
        var name = x.kind === "score" ? x.game : (gameName(x.game) || x.game || "খেলা");
        var delta = typeof x.delta === "number" && x.delta !== 0 ? '<span class="cz-delta ' + (x.delta > 0 ? "plus" : "minus") + '">' + (x.delta > 0 ? "+" : "") + bn(x.delta) + '</span>' : "";
        h += '<div class="hist-row"><span class="hist-when">' + when + '</span><b>' + esc(name) + '</b>' + (x.kind === "score" ? '<small>' + esc(x.detail || "") + '</small>' : '<small>' + esc(x.name || "খেলোয়াড়") + (x.detail ? " · " + esc(x.detail) : "") + '</small>') + delta + '</div>';
      });
      h += '</div>';
    }
    return h + '</div>';
  }
  function gameName(id) {
    var map = { blackjack: "ব্ল্যাকজ্যাক", baccarat: "ব্যাকারাট", roulette: "রুলেট", casinowar: "ক্যাসিনো ওয়ার", teenpatti: "তিন পাত্তি", holdem: "Texas Hold'em", threecard: "থ্রি কার্ড পোকার", callbridge: "কল ব্রিজ", spades: "স্পেডস" };
    return map[id] || id;
  }
  var leadersCache = null;
  function loadLeaders() {
    var Net = window.CasinoNet;
    Promise.all([Net.get("wallets").catch(function () { return null; }), Net.get("seasons").catch(function () { return null; })]).then(function (r) {
      leadersCache = { wallets: r[0] || {}, seasons: r[1] || {} };
      var el = $("#more-panel"); if (!el || !$("#screen-more.active")) return;
      el.innerHTML = TAB === "leaders" ? leadersHtml() : seasonPanelHtml();
    });
  }
  function leadersHtml() {
    var wallets = (leadersCache && leadersCache.wallets) || {};
    var list = Object.keys(wallets).map(function (u) { var x = wallets[u]; x.uid = u; return x; });
    function rows(arr, key, suffix) {
      if (!arr.length) return '<div class="cz-fine">এখনও কেউ খেলেনি। লাইভ টেবিলে খেললে নাম এখানে আসবে।</div>';
      return arr.slice(0, 10).map(function (x, i) {
        return '<div class="cz-lb-row"><span class="cz-lb-rank">' + bn(i + 1) + '</span><span class="cz-lb-name">' + (x.avatar || "🧑") + ' ' + esc(x.name || "খেলোয়াড়") + '</span><b>' + num(x[key] || 0) + (suffix || "") + '</b></div>';
      }).join("");
    }
    return '<div class="panel" id="more-leaders"><h3>🏆 লিডারবোর্ড</h3>' +
      '<div class="lb-block"><h4>🪙 সর্বমোট চিপস</h4>' + rows(list.slice().sort(function (a, b) { return (b.chips || 0) - (a.chips || 0); }), "chips") + '</div>' +
      '<div class="lb-block"><h4>📈 এই মাসে সবচেয়ে বেশি জিতেছে</h4>' + rows(list.slice().sort(function (a, b) { return (b.monthWon || 0) - (a.monthWon || 0); }), "monthWon") + '</div>' +
      '<div class="lb-block"><h4>🎮 সবচেয়ে বেশি খেলেছে</h4>' + rows(list.slice().sort(function (a, b) { return (b.games || 0) - (a.games || 0); }), "games", " খেলা") + '</div></div>';
  }
  function seasonPanelHtml() {
    var seasons = (leadersCache && leadersCache.seasons) || {};
    var d = new Date(), mk = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    var keys = Object.keys(seasons).sort().reverse();
    var h = '<div class="panel" id="more-season"><h3>📅 মাসিক সিজন</h3>' +
      '<p class="subtext">চলতি সিজন: <b>' + bn(mk) + '</b>। প্রতি মাসের শুরুতে সবার চিপস ১০,০০০-এ রিসেট হয় এবং আগের মাসের চ্যাম্পিয়ন এখানে জমা থাকে।</p>';
    if (!keys.length) h += '<div class="cz-fine">এখনও কোনো সিজন শেষ হয়নি। এই মাসে সবচেয়ে বেশি চিপস জিতলে পরের মাসে আপনার নাম চ্যাম্পিয়ন হিসেবে বসবে।</div>';
    else {
      h += '<div class="hist-list">' + keys.map(function (k) {
        var c = seasons[k] && seasons[k].champion;
        if (!c) return "";
        return '<div class="season-row"><b>👑 ' + bn(k) + '</b><span>' + (c.avatar || "🧑") + ' ' + esc(c.name) + '</span><small>' + num(c.monthWon) + ' চিপস জিতেছেন</small></div>';
      }).join("") + '</div>';
    }
    return h + '</div>';
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target.closest("[data-more],[data-more-tab]") : null;
    if (!t) return;
    if (window.CasinoAudio) window.CasinoAudio.unlock();
    if (t.hasAttribute("data-more-tab")) {
      TAB = t.getAttribute("data-more-tab");
      var el = $("#more-panel");
      $all(".more-tab").forEach(function (b) { b.classList.toggle("on", b === t); });
      if (el) {
        el.innerHTML = TAB === "leaders" || TAB === "season" ? '<div class="panel"><h3>লোড হচ্ছে…</h3></div>' : panelHtml();
        if (TAB === "leaders" || TAB === "season") loadLeaders();
        if (TAB === "dict") { var ds = $("#more-dict-search"); if (ds) { renderDictList(""); ds.addEventListener("input", function () { renderDictList(ds.value); }); } }
      }
      return;
    }
    var act = t.getAttribute("data-more");
    if (act === "score-home") { window.Scores ? window.Scores.open() : go("screen-scores"); }
  });

  /* ---------------- quiz (learn pages) ---------------- */
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest(".q-opt") : null;
    if (!btn) return;
    var item = btn.closest(".q-item"); if (!item) return;
    if (item.getAttribute("data-done") === "1") return;
    var a = +item.getAttribute("data-a"), o = +btn.getAttribute("data-o");
    item.setAttribute("data-done", "1");
    $all(".q-opt", item).forEach(function (b, i) {
      if (i === a) b.classList.add("right");
      else if (b === btn) b.classList.add("wrong");
      b.disabled = true;
    });
    var why = $(".q-why", item); if (why) { why.hidden = false; if (why.textContent && o !== a) why.textContent = "ঠিক উত্তরটি সবুজ। " + why.textContent; }
    if (window.CasinoAudio) window.CasinoAudio.play(o === a ? "win" : "click");
  });

  /* ---------------- mute button + gentle music after first tap ---------------- */
  function syncMute() {
    var mb = document.getElementById("casino-mute"); if (!mb || !window.CasinoAudio) return;
    var m = window.CasinoAudio.isMuted();
    mb.textContent = m ? "🔇" : "🔊";
    mb.classList.toggle("off", m);
    mb.setAttribute("aria-pressed", m ? "true" : "false");
  }
  function firstGesture() {
    if (!window.CasinoAudio) return;
    window.CasinoAudio.unlock();
    if (!window.CasinoAudio.isMuted() && !window.CasinoAudio.isMusicOn()) window.CasinoAudio.startMusic();
  }
  document.addEventListener("pointerdown", firstGesture, { once: true, capture: true });
  document.addEventListener("click", function (ev) {
    var mb = ev.target.closest ? ev.target.closest("#casino-mute") : null;
    if (!mb || !window.CasinoAudio) return;
    var m = window.CasinoAudio.toggle();
    if (m) window.CasinoAudio.stopMusic(); else firstGesture();
    syncMute();
    if (!m) window.CasinoAudio.play("click");
    toast(m ? "সাউন্ড বন্ধ 🔇" : "সাউন্ড চালু 🔊");
  }, true);
  syncMute();

  window.Extras = {
    openMore: openMore, addHistory: addHistory, DICT: DICT, POKER: POKER
  };
})();
