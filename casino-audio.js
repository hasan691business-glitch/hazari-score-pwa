/* casino-audio.js — হালকা লাউঞ্জ মিউজিক ও কার্ড/চিপসের শব্দ।
 * সব শব্দ WebAudio দিয়ে নিজে বানানো — কোনো অডিও ফাইল নেই, কপিরাইট ঝামেলা নেই, সাইজ ০।
 * প্রথম ক্লিকের আগে কোনো শব্দ নয়। মিউট বাটন সবসময় দেখা যায় (localStorage-এ মনে রাখে)।
 */
(function () {
  "use strict";
  var ctx = null, master = null, musicGain = null, sfxGain = null;
  var muted = false;
  try { muted = localStorage.getItem("casino_muted") === "1"; } catch (e) {}
  var musicTimer = null, musicOn = false, beat = 0;

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = 0.5; sfxGain.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function tone(freq, t0, dur, type, gain, dest) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain || 0.2, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, gain, hp) {
    if (!ctx) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = hp ? "highpass" : "bandpass"; f.frequency.value = hp || 1800; f.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.value = gain || 0.16;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
  }

  // Soft lounge loop: warm minor 7th chords, brushed noise, gentle bass
  var CHORDS = [
    [174.61, 220.00, 261.63, 329.63], // Fmaj7-ish (F A C E)
    [146.83, 174.61, 220.00, 261.63], // Dm7
    [196.00, 246.94, 293.66, 349.23], // G7-ish
    [130.81, 164.81, 196.00, 246.94]  // Cmaj7
  ];
  function scheduleBar() {
    if (!musicOn || !ctx) return;
    var t = ctx.currentTime + 0.05;
    var ch = CHORDS[beat % CHORDS.length];
    ch.forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), flt = ctx.createBiquadFilter();
      o.type = i === 0 ? "triangle" : "sine"; o.frequency.value = f;
      flt.type = "lowpass"; flt.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.22 : 0.11, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0009, t + 2.7);
      o.connect(flt); flt.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + 2.9);
    });
    // subtle brush on off-beats
    for (var k = 0; k < 2; k++) {
      var len = Math.floor(ctx.sampleRate * 0.07);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 5000;
      var g = ctx.createGain(); g.gain.value = 0.035;
      src.connect(hp); hp.connect(g); g.connect(musicGain);
      src.start(t + 1.0 + k * 1.5);
    }
    beat++;
    musicTimer = setTimeout(scheduleBar, 3000);
  }

  var SFX = {
    click: function (t) { tone(620, t, 0.06, "sine", 0.12); },
    card: function (t) { noise(t, 0.12, 0.22, false); tone(900, t, 0.05, "triangle", 0.05); },
    chip: function (t) { tone(1850, t, 0.05, "square", 0.07); tone(2500, t + 0.03, 0.05, "triangle", 0.06); },
    win: function (t) { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, t + i * 0.09, 0.35, "triangle", 0.18); }); },
    lose: function (t) { tone(220, t, 0.25, "sine", 0.14); tone(185, t + 0.14, 0.3, "sine", 0.12); },
    msg: function (t) { tone(880, t, 0.09, "sine", 0.12); tone(1100, t + 0.08, 0.1, "sine", 0.1); }
  };

  window.CasinoAudio = {
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem("casino_muted", muted ? "1" : "0"); } catch (e) {}
      if (master) master.gain.value = muted ? 0 : 1;
      return muted;
    },
    toggle: function () { return window.CasinoAudio.setMuted(!muted); },
    unlock: function () {
      var c = ensure();
      if (c && c.state === "suspended") { try { c.resume(); } catch (e) {} }
      return !!c;
    },
    play: function (name) {
      var c = ensure(); if (!c || muted) return;
      if (c.state === "suspended") { try { c.resume(); } catch (e) {} }
      var fn = SFX[name] || SFX.click;
      fn(c.currentTime + 0.01);
    },
    startMusic: function () {
      var c = ensure(); if (!c) return;
      if (musicOn) return;
      musicOn = true;
      try { if (c.state === "suspended") c.resume(); } catch (e) {}
      scheduleBar();
    },
    stopMusic: function () { musicOn = false; clearTimeout(musicTimer); musicTimer = null; },
    isMusicOn: function () { return musicOn; }
  };
})();
