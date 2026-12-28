// Firebase config එක: කලින් දාපු values ම ආයෙත් මෙතනට paste කරන්න
const FIREBASE_CONFIG = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE",
  databaseURL: "https://PASTE_HERE-default-rtdb.firebaseio.com",
  projectId: "PASTE_HERE",
  appId: "PASTE_HERE"
};

(function () {
  const liveEl = document.getElementById("live");
  const viewsEl = document.getElementById("views");
  try {
    if (!window.firebase || FIREBASE_CONFIG.databaseURL.includes("PASTE_HERE")) return;
    firebase.initializeApp(FIREBASE_CONFIG);
    const db = firebase.database();

    // දැන් online ඉන්න අය
    const me = db.ref("online").push();
    me.onDisconnect().remove();
    me.set(true);
    db.ref("online").on("value", s => {
      if (liveEl) liveEl.textContent = "Online now: " + s.numChildren();
    });

    // Session එකකට එක පාරයි: මුළු views + අද දින count එක
    let counted = false;
    try { counted = sessionStorage.getItem("viewed") === "1"; } catch (e) {}
    if (!counted) {
      const d = new Date();
      const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      db.ref("views").transaction(n => (n || 0) + 1);
      db.ref("daily/" + key).transaction(n => (n || 0) + 1);
      try { sessionStorage.setItem("viewed", "1"); } catch (e) {}
    }
    db.ref("views").on("value", s => {
      if (viewsEl) viewsEl.textContent = "Total views: " + (s.val() || 0);
    });
  } catch (e) {
    if (liveEl) liveEl.textContent = "";
  }
})();
