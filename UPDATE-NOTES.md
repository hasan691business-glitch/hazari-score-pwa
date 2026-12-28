# আপডেট নোট (হাজারী স্কোর PWA)

- প্রতিবার অ্যাপে আপডেট দিলে `service-worker.js`-এর `CACHE_VERSION` এক বাড়াতে হবে (যেমন `v12` → `v13`)। না বাড়ালে পুরনো ইনস্টল করা ফোন নতুন service worker চিনবে না।
- নতুন কোনো `.js`, `.css` বা ছবি যোগ করলে সেটি `service-worker.js`-এর `PRECACHE` তালিকায় যোগ করতে হবে।
- `index.html`, সব `.js`, `.css`, `casino-config.js` network-first (আগে নতুনটা, না পেলে ক্যাশেরটা)। ছবি cache-first।
- নতুন service worker দায়িত্ব নিলে পেজ নিজে একবার reload হয়। খেলার মাঝখানে reload হলেও `casino_lastroom` দিয়ে রুমে ফেরা যায়।
