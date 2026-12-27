/* =====================================================================
   হাজারী স্কোর — Firebase সেটিংস (শুধু এই একটাই জায়গা বদলাতে হবে)
   =====================================================================

   Firebase কনসোল → Project settings (⚙️) → Your apps → Web app →
   "SDK setup and configuration" → "Config" রেডিও বাটন → নিচের বক্সের
   লেখাটা কপি করে ঠিক নিচের জায়গায় পেস্ট করুন।

   উদাহরণ (আপনার নিজের মান বসবে):
     apiKey: "AIzaSy...",
     authDomain: "hazari-casino.firebaseapp.com",
     databaseURL: "https://hazari-casino-default-rtdb.asia-southeast1.firebasedatabase.app",
     projectId: "hazari-casino",
     storageBucket: "hazari-casino.appspot.com",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef123456"

   ⚠️ databaseURL অবশ্যই থাকতে হবে। এটাই বলে দেয় Realtime Database কোথায়।
   ⚠️ কনফিগ খালি থাকলে লাইভ খেলা বন্ধ থাকবে, কিন্তু শেখা ও স্কোর চলবে।
   ⚠️ Firebase কনসোলে অবশ্যই "Realtime Database" নিতে হবে — Firestore নয়।
   ⚠️ Security Rules কনসোলে বসাতে হবে: firebase-rules.json ফাইলের লেখা।
   ⚠️ Authentication → Sign-in method → Anonymous → Enable চালু করুন।
   ⚠️ এই কনফিগ গোপন কিছু নয় (ওয়েবে থাকে)। তবে কেউ যেন আপনার
      ডাটাবেসের নিয়ম না বদলাতে পারে — তাই Rules অবশ্যই বসাবেন।
   ===================================================================== */

window.CASINO_CONFIG = {
  firebase: {
    apiKey: "",
    authDomain: "",
    databaseURL: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },

  /* true করলে Firebase থাকলেও লোকাল টেস্ট মোড চলবে (একই ব্রাউজারের
     ট্যাবে ট্যাবে খেলা যায়)। ওয়েবসাইটের লিংকে ?test=1 দিলেও টেস্ট মোড ওপেন হয়। */
  testMode: false
};
