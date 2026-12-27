/* =====================================================================
   casino-net.js — নেটওয়ার্কের একটাই দরজা
   দুটো ব্যাকএন্ড:
   1) Firebase Realtime Database (যখন casino-config.js-এ কনফিগ আছে)
   2) লোকাল টেস্ট মোড (কনফিগ ছাড়া, একই ব্রাউজারের ২টা ট্যাবে চলে)
      — localStorage + BroadcastChannel দিয়ে চলে, আর Firebase Rules-এর
        মতোই পড়া/লেখার অনুমতি নিজেই যাচাই করে (যেমন অন্যখেলোয়াড়ের কার্ড
        ক্লায়েন্টে পৌঁছায়ই না)।
   ===================================================================== */
(function () {
  "use strict";

  var cfg = window.CASINO_CONFIG || {};
  var mode = "none";          // 'firebase' | 'test'
  var uid = null;
  var ready = null;
  var fb = null;              // { app, auth, db }
  var listeners = [];         // { path, cb, last }
  var bc = null;
  var TEST_KEY = "casino_test_db_v1";
  var rawCache = null;

  function hasConfig() {
    var f = cfg.firebase || {};
    return !!(f.apiKey && f.databaseURL && f.projectId && f.appId);
  }

  /* ---------------- test-mode store ---------------- */
  function loadRaw() {
    if (rawCache) return rawCache;
    try {
      rawCache = JSON.parse(localStorage.getItem(TEST_KEY) || "null") || {};
    } catch (e) { rawCache = {}; }
    if (!rawCache.rooms) rawCache.rooms = {};
    if (!rawCache.wallets) rawCache.wallets = {};
    if (!rawCache.seasons) rawCache.seasons = {};
    return rawCache;
  }
  function saveRaw() {
    try { localStorage.setItem(TEST_KEY, JSON.stringify(rawCache)); } catch (e) {}
  }
  function parts(path) { return String(path).split("/").filter(function (p) { return p !== ""; }); }
  function rawGet(path) {
    var p = parts(path), v = loadRaw();
    for (var i = 0; i < p.length; i++) {
      if (v == null || typeof v !== "object") return null;
      v = v[p[i]];
    }
    return v === undefined ? null : v;
  }
  function rawSet(path, value) {
    var p = parts(path);
    if (!p.length) return;
    var root = loadRaw(), v = root;
    for (var i = 0; i < p.length - 1; i++) {
      if (v[p[i]] == null || typeof v[p[i]] !== "object") v[p[i]] = {};
      v = v[p[i]];
    }
    if (value === null || value === undefined) delete v[p[p.length - 1]];
    else v[p[p.length - 1]] = JSON.parse(JSON.stringify(value));
  }
  function ownerOf(code) {
    var m = rawGet("rooms/" + code + "/meta");
    return m ? m.owner : null;
  }
  function clone(o) { return o === undefined ? null : JSON.parse(JSON.stringify(o)); }

  // Reads: what this client is allowed to see (mirrors firebase-rules.json)
  function readAllowed(path) {
    var p = parts(path);
    if (p[0] === "rooms" && p[1]) {
      var code = p[1], owner = ownerOf(code);
      if (p[2] === "hands") return p[3] === uid ? rawGet(path) : null;
      if (p[2] === "secret") return owner === uid ? rawGet(path) : null;
      if (p[2] === "moves") {
        if (owner === uid) return rawGet(path);
        return rawGet("rooms/" + code + "/moves/" + uid);
      }
      if (p.length === 2) {
        var room = rawGet(path);
        if (!room) return null;
        room = clone(room) || {};
        if (room.hands) {
          var mine = uid && room.hands[uid] != null ? room.hands[uid] : null;
          delete room.hands;
          if (mine !== null) room.hands = {}; room.hands[uid] = mine;
        }
        delete room.secret;
        if (room.moves) {
          var mv = owner === uid ? room.moves : (room.moves[uid] ? (function () { var o = {}; o[uid] = room.moves[uid]; return o; })() : null);
          delete room.moves;
          if (mv) room.moves = mv;
        }
        return room;
      }
      return rawGet(path);
    }
    return rawGet(path);
  }

  function isHostFor(targetUid) {
    var rooms = loadRaw().rooms || {};
    for (var c in rooms) {
      var r = rooms[c];
      if (r && r.meta && r.meta.owner === uid && r.players && r.players[targetUid]) return true;
    }
    return false;
  }
  function writeAllowed(path) {
    var p = parts(path);
    if (p[0] === "rooms" && p[1]) {
      var code = p[1], owner = ownerOf(code);
      if (p[2] === "meta") return !rawGet("rooms/" + code + "/meta") || owner === uid;
      if (p[2] === "hands" && p[3]) return owner === uid;
      if (p[2] === "secret") return owner === uid;
      if (p[2] === "moves" && p[3]) return p[3] === uid || owner === uid;
      if (p[2] === "game") return owner === uid;
      return true;
    }
    if (p[0] === "wallets" && p[1]) return p[1] === uid || isHostFor(p[1]);
    return true;
  }

  function emit() {
    listeners.slice().forEach(function (l) {
      var val = readAllowed(l.path);
      var s = JSON.stringify(val);
      if (s !== l.last) { l.last = s; try { l.cb(clone(val)); } catch (e) { console.error(e); } }
    });
  }

  function setupTestChannel() {
    try {
      if ("BroadcastChannel" in window) {
        bc = new BroadcastChannel("casino-net");
        bc.onmessage = function (ev) {
          if (ev && ev.data && ev.data.type === "db") {
            rawCache = null;
            loadRaw();
            emit();
          }
        };
      }
    } catch (e) { bc = null; }
    window.addEventListener("storage", function (ev) {
      if (ev.key === TEST_KEY) { rawCache = null; loadRaw(); emit(); }
    });
  }
  function testCommit() {
    saveRaw();
    emit();
    try { if (bc) bc.postMessage({ type: "db", from: uid }); } catch (e) {}
  }

  /* ---------------- Firebase loader ---------------- */
  var FB_VERSION = "10.12.2";
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Firebase লোড হয়নি")); };
      document.head.appendChild(s);
    });
  }
  function initFirebase() {
    var base = "https://www.gstatic.com/firebasejs/" + FB_VERSION + "/";
    return loadScript(base + "firebase-app-compat.js")
      .then(function () { return loadScript(base + "firebase-auth-compat.js"); })
      .then(function () { return loadScript(base + "firebase-database-compat.js"); })
      .then(function () {
        if (!window.firebase) throw new Error("Firebase নেই");
        var app = window.firebase.apps && window.firebase.apps.length ? window.firebase.apps[0] : window.firebase.initializeApp(cfg.firebase);
        var auth = window.firebase.auth();
        return auth.signInAnonymously().then(function (cred) {
          fb = { app: app, auth: auth, db: window.firebase.database() };
          uid = cred && cred.user ? cred.user.uid : auth.currentUser.uid;
          mode = "firebase";
        });
      });
  }
  function initTest() {
    mode = "test";
    try {
      uid = sessionStorage.getItem("casino_tab_uid");
      if (!uid) {
        uid = "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        sessionStorage.setItem("casino_tab_uid", uid);
      }
    } catch (e) {
      uid = "u" + Math.random().toString(36).slice(2, 12);
    }
    loadRaw();
    setupTestChannel();
    return Promise.resolve();
  }

  function wantsTest() {
    try {
      if (/[?&]test=1/.test(location.search)) return true;
      if (sessionStorage.getItem("casino_force_test") === "1") return true;
    } catch (e) {}
    return cfg.testMode === true;
  }

  var Net = {
    uid: null,
    mode: "none",
    hasConfig: hasConfig,
    forceTest: function () {
      try { sessionStorage.setItem("casino_force_test", "1"); } catch (e) {}
      if (mode !== "test") { listeners = []; ready = null; return Net.init(); }
      return ready;
    },
    init: function () {
      if (ready) return ready;
      var useTest = wantsTest() || !hasConfig();
      ready = (useTest ? initTest() : initFirebase().catch(function (err) {
        console.warn("Firebase init failed, fallback to test mode:", err);
        Net.lastError = err && err.message ? err.message : "Firebase সংযোগ হয়নি";
        listeners.forEach(function (l) { l.firebaseFailed = true; });
        return initTest();
      })).then(function () {
        Net.uid = uid; Net.mode = mode;
        return { mode: mode, uid: uid };
      });
      return ready;
    },
    on: function (path, cb) {
      var l = { path: path, cb: cb, last: undefined };
      listeners.push(l);
      if (mode === "firebase" && fb) {
        var handler = function (v) { cb(v.val()); };
        var ref = fb.db.ref(path);
        l.fbRef = ref; l.fbHandler = handler;
        ref.on("value", handler);
        l.off = function () { ref.off("value", handler); };
      } else {
        var val = readAllowed(path);
        l.last = JSON.stringify(val);
        setTimeout(function () { try { cb(clone(val)); } catch (e) {} }, 0);
      }
      return function off() {
        var i = listeners.indexOf(l);
        if (i >= 0) listeners.splice(i, 1);
        if (l.off) l.off();
        else if (l.fbRef && l.fbHandler) l.fbRef.off("value", l.fbHandler);
      };
    },
    get: function (path) {
      if (mode === "firebase" && fb) {
        return fb.db.ref(path).once("value").then(function (s) { return s.val(); });
      }
      return Promise.resolve(clone(readAllowed(path)));
    },
    set: function (path, value) {
      if (mode === "firebase" && fb) {
        return fb.db.ref(path).set(value);
      }
      if (!writeAllowed(path)) return Promise.reject(new Error("অনুমতি নেই (Net.set " + path + ")"));
      rawSet(path, value); testCommit();
      return Promise.resolve();
    },
    update: function (path, obj) {
      if (mode === "firebase" && fb) {
        return fb.db.ref(path).update(obj);
      }
      if (!writeAllowed(path)) return Promise.reject(new Error("অনুমতি নেই (Net.update " + path + ")"));
      Object.keys(obj || {}).forEach(function (k) { rawSet(path + "/" + k, obj[k]); });
      testCommit();
      return Promise.resolve();
    },
    remove: function (path) {
      return Net.set(path, null);
    },
    push: function (path, value) {
      if (mode === "firebase" && fb) {
        var ref = fb.db.ref(path).push();
        return ref.set(value).then(function () { return ref.key; });
      }
      if (!writeAllowed(path)) return Promise.reject(new Error("অনুমতি নেই (Net.push " + path + ")"));
      var key = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      rawSet(path + "/" + key, value); testCommit();
      return Promise.resolve(key);
    },
    // atomic read-modify-write (chips, counters)
    transaction: function (path, fn) {
      if (mode === "firebase" && fb) {
        return fb.db.ref(path).transaction(fn).then(function (res) {
          return { committed: res.committed, value: res.snapshot ? res.snapshot.val() : null };
        });
      }
      if (!writeAllowed(path)) return Promise.reject(new Error("অনুমতি নেই (Net.transaction " + path + ")"));
      var cur = rawGet(path);
      var next = fn(clone(cur));
      if (next === undefined) return Promise.resolve({ committed: false, value: cur });
      rawSet(path, next); testCommit();
      return Promise.resolve({ committed: true, value: next });
    },
    /* শুধু টেস্টের প্রমাণের জন্য: এই ক্লায়েন্টের কাছে যা পৌঁছেছে (allowed) আর
       সার্ভার-স্টোরে আসল যা আছে (raw) — দুটো তুলনা করা যায়। */
    debugReceived: function (path) { return clone(readAllowed(path)); },
    _rawTest: function (path) { return mode === "test" ? clone(rawGet(path)) : null; }
  };

  window.CasinoNet = Net;
})();
