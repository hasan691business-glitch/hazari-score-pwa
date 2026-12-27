/* hosts.js — দুই হোস্ট: রুবি ও মিরা। ৫টা অবস্থা: welcome · waiting · dealing · yourturn · win
 * ছবি সব নিজে আঁকা (ভেক্টর SVG) — ইন্টারনেট থেকে নেওয়া নয়, ফাইলের সাইজ প্রায় শূন্য।
 * মডেস্ট প্রফেশনাল ক্যাসিনো পোশাক: ব্লেজার, সাদা শার্ট, সোনালি বো টাই।
 */
(function () {
  "use strict";
  var STATES = [
    { id: "welcome", label: "স্বাগতম!", line: "স্বাগতম! বসুন, খেলা শুরু করা যাক।" },
    { id: "waiting", label: "অপেক্ষা", line: "বন্ধুরা আসছেন… একটু অপেক্ষা করুন।" },
    { id: "dealing", label: "কার্ড বাঁটছি", line: "কার্ড বাঁটছি — চোখ রাখুন!" },
    { id: "yourturn", label: "আপনার পালা", line: "আপনার পালা! সময় কিন্তু চলছে।" },
    { id: "win", label: "আপনি জিতেছেন!", line: "বাহ্! দুর্দান্ত খেলা — অভিনন্দন!" }
  ];
  var HOSTS = {
    rubi: { id: "rubi", name: "রুবি", blazer: "#0f5132", blazerDark: "#0a3a24", hair: "#2b1a12", skin: "#f2c7a5", lip: "#b8324a", gold: "#e3c274", bg1: "#123f2f", bg2: "#07231a" },
    mira: { id: "mira", name: "মিরা", blazer: "#6d1230", blazerDark: "#4a0b20", hair: "#16110f", skin: "#e9b892", lip: "#c2185b", gold: "#f0cf80", bg1: "#4a1230", bg2: "#1d0714" }
  };

  function eyes(state, h) {
    var lash = 'stroke="' + h.hair + '" stroke-width="3" stroke-linecap="round" fill="none"';
    if (state === "win") {
      return '<path d="M80 100 q7 -8 14 0" ' + lash + '/><path d="M106 100 q7 -8 14 0" ' + lash + '/>';
    }
    if (state === "yourturn") {
      return '<ellipse cx="87" cy="100" rx="4.5" ry="5.5" fill="' + h.hair + '"/><ellipse cx="113" cy="100" rx="4.5" ry="5.5" fill="' + h.hair + '"/>' +
        '<circle cx="88.5" cy="98.5" r="1.6" fill="#fff"/><circle cx="114.5" cy="98.5" r="1.6" fill="#fff"/>' +
        '<path d="M78 91 q9 -4 17 -1" ' + lash + '/><path d="M105 90 q9 -3 17 1" ' + lash + '/>';
    }
    if (state === "dealing") {
      return '<path d="M80 101 q7 4 14 0" ' + lash + '/><path d="M106 101 q7 4 14 0" ' + lash + '/>';
    }
    if (state === "waiting") {
      return '<ellipse cx="87" cy="101" rx="4" ry="4.5" fill="' + h.hair + '"/><ellipse cx="113" cy="101" rx="4" ry="4.5" fill="' + h.hair + '"/>' +
        '<circle cx="88" cy="100" r="1.4" fill="#fff"/><circle cx="114" cy="100" r="1.4" fill="#fff"/>' +
        '<path d="M79 93 q8 -3 16 0" ' + lash + '/><path d="M105 93 q8 -3 16 0" ' + lash + '/>';
    }
    return '<ellipse cx="87" cy="100" rx="4.2" ry="5" fill="' + h.hair + '"/><ellipse cx="113" cy="100" rx="4.2" ry="5" fill="' + h.hair + '"/>' +
      '<circle cx="88.2" cy="98.6" r="1.5" fill="#fff"/><circle cx="114.2" cy="98.6" r="1.5" fill="#fff"/>' +
      '<path d="M79 92 q8 -4 16 -1" ' + lash + '/><path d="M105 91 q8 -3 16 1" ' + lash + '/>';
  }
  function mouth(state, h) {
    if (state === "win") return '<path d="M89 117 q11 12 22 0 q-11 4 -22 0 Z" fill="' + h.lip + '"/><path d="M91 118 q9 3 18 0" stroke="#fff" stroke-width="2" fill="none"/>';
    if (state === "welcome") return '<path d="M90 117 q10 9 20 0" stroke="' + h.lip + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
    if (state === "yourturn") return '<path d="M91 118 q9 5 18 0" stroke="' + h.lip + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
    if (state === "dealing") return '<ellipse cx="100" cy="119" rx="4" ry="3" fill="' + h.lip + '"/>';
    return '<path d="M92 118 q8 4 16 0" stroke="' + h.lip + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }
  function armRight(state, h) {
    var s = 'fill="' + h.blazer + '" stroke="' + h.blazerDark + '" stroke-width="2"';
    var sk = 'fill="' + h.skin + '"';
    if (state === "welcome") {
      return '<g class="h-wave"><path d="M146 176 C168 168 176 146 170 124 L154 128 C158 146 150 158 138 162 Z" ' + s + '/>' +
        '<circle cx="163" cy="114" r="11" ' + sk + '/><path d="M156 108 l-3 -9 M162 106 l0 -10 M168 108 l4 -8" stroke="' + h.skin + '" stroke-width="5" stroke-linecap="round"/></g>';
    }
    if (state === "dealing") {
      return '<g class="h-deal"><path d="M146 178 C170 186 184 180 188 166 L174 158 C168 166 158 164 142 162 Z" ' + s + '/>' +
        '<circle cx="188" cy="158" r="10" ' + sk + '/>' +
        '<g class="h-cards">' +
        '<rect x="176" y="140" width="20" height="28" rx="3" fill="#fff" stroke="#c7a24c" stroke-width="1.5" transform="rotate(-18 186 154)"/>' +
        '<rect x="184" y="136" width="20" height="28" rx="3" fill="#fff" stroke="#c7a24c" stroke-width="1.5" transform="rotate(6 194 150)"/>' +
        '<rect x="192" y="140" width="20" height="28" rx="3" fill="#fff" stroke="#c7a24c" stroke-width="1.5" transform="rotate(28 202 154)"/>' +
        '<text x="180" y="160" font-size="11" fill="#b8324a" transform="rotate(-18 186 154)">♥</text></g></g>';
    }
    if (state === "yourturn") {
      return '<g class="h-point"><path d="M146 176 C160 170 166 156 168 140 L152 138 C150 150 144 158 136 162 Z" ' + s + '/>' +
        '<circle cx="160" cy="132" r="10" ' + sk + '/><path d="M158 124 l2 -14" stroke="' + h.skin + '" stroke-width="6" stroke-linecap="round"/></g>';
    }
    if (state === "win") {
      return '<g class="h-cheer"><path d="M146 174 C164 162 174 140 170 118 L154 122 C158 140 148 152 136 160 Z" ' + s + '/>' +
        '<circle cx="163" cy="108" r="11" ' + sk + '/><path d="M157 102 l-4 -9 M163 100 l0 -10 M169 102 l4 -9" stroke="' + h.skin + '" stroke-width="5" stroke-linecap="round"/></g>';
    }
    // waiting: hands clasped in front
    return '<path d="M146 176 C152 186 142 196 128 196 L134 208 C156 204 166 190 160 168 Z" ' + s + '/>' +
      '<circle cx="126" cy="196" r="10" ' + sk + '/>';
  }
  function armLeft(state, h) {
    var s = 'fill="' + h.blazer + '" stroke="' + h.blazerDark + '" stroke-width="2"';
    var sk = 'fill="' + h.skin + '"';
    if (state === "win") {
      return '<g class="h-cheer2"><path d="M54 174 C36 162 26 140 30 118 L46 122 C42 140 52 152 64 160 Z" ' + s + '/>' +
        '<circle cx="37" cy="108" r="11" ' + sk + '/><path d="M31 102 l-4 -9 M37 100 l0 -10 M43 102 l4 -9" stroke="' + h.skin + '" stroke-width="5" stroke-linecap="round"/></g>';
    }
    if (state === "dealing") {
      return '<path d="M54 178 C44 190 60 200 78 198 L76 184 C66 184 62 180 64 170 Z" ' + s + '/><circle cx="84" cy="197" r="9" ' + sk + '/>';
    }
    if (state === "waiting") {
      return '<path d="M54 176 C48 186 58 196 72 196 L66 208 C44 204 34 190 40 168 Z" ' + s + '/><circle cx="74" cy="196" r="10" ' + sk + '/>';
    }
    return '<path d="M54 176 C48 194 58 206 74 206 L76 192 C68 190 66 182 66 168 Z" ' + s + '/><circle cx="82" cy="200" r="10" ' + sk + '/>';
  }
  function sparkles(state, h) {
    if (state === "win") {
      var pts = [[28, 44], [172, 40], [22, 96], [180, 86], [50, 18], [150, 16]];
      return '<g class="h-spark">' + pts.map(function (p, i) {
        return '<path d="M' + p[0] + ' ' + (p[1] - 7) + ' l2.5 5 5 2.5 -5 2.5 -2.5 5 -2.5 -5 -5 -2.5 5 -2.5 Z" fill="' + h.gold + '" opacity="' + (0.5 + (i % 3) * 0.2) + '"><animate attributeName="opacity" values="0.2;1;0.2" dur="' + (1.2 + i * 0.15) + 's" repeatCount="indefinite"/></path>';
      }).join("") + '</g>';
    }
    if (state === "welcome" || state === "yourturn") {
      return '<g class="h-spark"><circle cx="30" cy="52" r="3" fill="' + h.gold + '" opacity=".85"/><circle cx="172" cy="70" r="2.5" fill="' + h.gold + '" opacity=".7"/><circle cx="42" cy="28" r="2" fill="' + h.gold + '" opacity=".6"/></g>';
    }
    return "";
  }

  function svg(hostId, state, size) {
    var h = HOSTS[hostId] || HOSTS.rubi;
    var st = state || "waiting";
    var px = size || 150;
    var id = hostId + "-" + st;
    return '<svg class="host-svg host-' + st + '" width="' + px + '" height="' + Math.round(px * 1.1) + '" viewBox="0 0 200 220" role="img" aria-label="হোস্ট ' + h.name + ' — ' + st + '">' +
      '<defs><radialGradient id="bg-' + id + '" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="' + h.bg1 + '"/><stop offset="100%" stop-color="' + h.bg2 + '"/></radialGradient></defs>' +
      '<circle cx="100" cy="108" r="96" fill="url(#bg-' + id + ')" stroke="' + h.gold + '" stroke-width="2.5"/>' +
      '<circle cx="100" cy="108" r="88" fill="none" stroke="' + h.gold + '" stroke-width="1" opacity=".45"/>' +
      sparkles(st, h) +
      // hair back + bun
      '<circle cx="100" cy="54" r="19" fill="' + h.hair + '"/>' +
      '<path d="M63 102 C58 60 80 44 100 44 C120 44 142 60 137 102 L132 120 L68 120 Z" fill="' + h.hair + '"/>' +
      // body / blazer
      '<path d="M34 218 C38 172 66 150 100 150 C134 150 162 172 166 218 Z" fill="' + h.blazer + '" stroke="' + h.blazerDark + '" stroke-width="2"/>' +
      // lapels + shirt
      '<path d="M84 151 L100 196 L116 151 Z" fill="#fbf6ea"/>' +
      '<path d="M84 151 L72 218 L92 218 L100 196 Z" fill="' + h.blazerDark + '"/>' +
      '<path d="M116 151 L128 218 L108 218 L100 196 Z" fill="' + h.blazerDark + '"/>' +
      '<path d="M84 151 L100 196 L116 151" fill="none" stroke="' + h.gold + '" stroke-width="1.4" opacity=".8"/>' +
      // neck
      '<rect x="91" y="132" width="18" height="24" rx="8" fill="' + h.skin + '"/>' +
      // bow tie
      '<path d="M100 163 L84 156 L84 172 Z" fill="' + h.gold + '"/><path d="M100 163 L116 156 L116 172 Z" fill="' + h.gold + '"/><circle cx="100" cy="164" r="4" fill="#a67c2e"/>' +
      // head
      '<ellipse cx="100" cy="101" rx="33" ry="37" fill="' + h.skin + '"/>' +
      // front hair
      '<path d="M66 96 C64 62 82 50 100 50 C118 50 136 62 134 96 C128 76 118 68 100 68 C82 68 72 77 66 96 Z" fill="' + h.hair + '"/>' +
      '<path d="M68 86 C62 96 62 108 66 116 L72 118 C68 108 69 98 72 88 Z" fill="' + h.hair + '"/>' +
      '<path d="M132 86 C138 96 138 108 134 116 L128 118 C132 108 131 98 128 88 Z" fill="' + h.hair + '"/>' +
      // ears + earrings
      '<circle cx="67" cy="104" r="5" fill="' + h.skin + '"/><circle cx="133" cy="104" r="5" fill="' + h.skin + '"/>' +
      '<circle cx="66" cy="113" r="3" fill="' + h.gold + '"/><circle cx="134" cy="113" r="3" fill="' + h.gold + '"/>' +
      // face
      eyes(st, h) +
      '<path d="M100 102 q-3 6 1 9" stroke="#c99a78" stroke-width="1.6" fill="none" opacity=".7"/>' +
      mouth(st, h) +
      '<circle cx="80" cy="110" r="4" fill="#e98a8a" opacity=".28"/><circle cx="120" cy="110" r="4" fill="#e98a8a" opacity=".28"/>' +
      // neckline on top of neck
      '<path d="M88 152 L100 164 L112 152 Z" fill="' + h.skin + '"/>' +
      '<path d="M84 151 L100 196 L116 151 Z" fill="#fbf6ea"/>' +
      '<path d="M100 163 L84 156 L84 172 Z" fill="' + h.gold + '"/><path d="M100 163 L116 156 L116 172 Z" fill="' + h.gold + '"/><circle cx="100" cy="164" r="4" fill="#a67c2e"/>' +
      armLeft(st, h) + armRight(st, h) +
      '</svg>';
  }

  window.CasinoHosts = { STATES: STATES, HOSTS: HOSTS, svg: svg };
  window.CasinoHostState = function (state) {
    for (var i = 0; i < STATES.length; i++) if (STATES[i].id === state) return STATES[i];
    return STATES[1];
  };
})();
