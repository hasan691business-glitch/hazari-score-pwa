/* =====================================================================
   হাজারী স্কোর — Firebase সেটিংস (শুধু এই একটাই জায়গা বদলাতে হবে)


   ⚠ databaseURL অবশ্যই থাকতে হবে। এটাই বলে দেয় Realtime Database কোথায়।
   ⚠ Security Rules কনসোলে বসাতে হবে: firebase-rules.json ফাইলের লেখা।
   ⚠ Authentication → Sign-in method → Anonymous → Enable চালু করুন।
   ===================================================================== */

window.CASINO_CONFIG = {
  firebase: {
    apiKey: "AIzaSyD8qDr20T4ULmT5LOSO37yjYtNd7E8iYA4",
    authDomain: "hazari-casino.firebaseapp.com",
    databaseURL: "https://hazari-casino-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "hazari-casino",
    storageBucket: "hazari-casino.firebasestorage.app",
    messagingSenderId: "908249273416",
    appId: "1:908249273416:web:df9d133eef4fdd7de0747d"
  },

  testMode: false
};
