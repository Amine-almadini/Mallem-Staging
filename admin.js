/*
 * Maallem administration console.
 *
 * Security model:
 *   - Administrators sign in with Firebase Authentication (email/password).
 *   - Admin rights come from either a custom claim `admin === true` or a
 *     document at `admins/{uid}`, provisioned only from the Firebase Console
 *     or the Admin SDK.
 *   - There are no client-side passwords, hashes, bootstrap keys or
 *     localStorage sessions in this file.
 *
 * Existing administrator workflows are preserved: verification, blocking,
 * restoring, ratings, profile photos, work photos and login settings.
 */

let db = null;
let auth = null;
let firebaseReady = false;
let firebaseLoading = null;
let fb = null;
let authFb = null;
let initialAuthPromise = null;
let authListenerBound = false;

const firebaseConfig = window.MALLEM_FIREBASE_CONFIG;
const USERS_COLLECTION = "users";
const REQUESTS_COLLECTION = "requests";
const BLACKLIST_COLLECTION = "blacklist";
const ADMINS_COLLECTION = "admins";
const REVIEWS_COLLECTION = "reviews";
const VERIFICATIONS_COLLECTION = "verificationRequests";
const REPORTS_COLLECTION = "reports";
const ADMIN_AUDIT_COLLECTION = "adminAudit";
// Public, non-sensitive initialization marker. It never grants access; it only
// selects between the first-run instructions and the normal login screen.
const ADMIN_SETUP_COLLECTION = "adminConfig";
const ADMIN_SETUP_DOC_ID = "adminSetup";

const state = {
  booting: true,
  authed: false,
  admin: null,
  setupRequired: false,
  setupStateKnown: false,
  view: "dashboard",
  users: [],
  blacklist: [],
  reviews: [],
  verifications: [],
  reports: [],
  audit: [],
  search: "",
  modalUser: null,
  busy: false,
  authError: "",
  maintenance: null
};

const app = document.querySelector("#admin-app");
const toastEl = document.querySelector("#toast");

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect>',
  users: '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 5a3.2 3.2 0 0 1 0 6.2M17.5 14.5A5.5 5.5 0 0 1 21.5 20"></path>',
  user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path>',
  clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  check: '<path d="m4 12 5 5L20 6"></path>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"></path><path d="m9 12 2 2 4-4"></path>',
  ban: '<circle cx="12" cy="12" r="9"></circle><path d="m5.6 5.6 12.8 12.8"></path>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="9" cy="10" r="2"></circle><path d="m21 16-5-5L5 20"></path>',
  gallery: '<rect x="3" y="5" width="13" height="10" rx="2"></rect><path d="m3 12 4-3 4 4 3-2 2 2"></path><rect x="16" y="9" width="5" height="10" rx="1.5"></rect>',
  wrench: '<path d="M14.5 6.5a4.5 4.5 0 0 0-6 5.8L3 18l3 3 5.7-5.5a4.5 4.5 0 0 0 5.8-6l-2.8 2.8-3-3Z"></path>',
  settings: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"></path>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"></path><path d="M20 4v7h-7"></path>',
  logout: '<path d="M10 4H5v16h5"></path><path d="M14 8l4 4-4 4M8 12h10"></path>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"></path>',
  close: '<path d="m6 6 12 12M18 6 6 18"></path>',
  external: '<path d="M14 4h6v6"></path><path d="M20 4 10 14"></path><path d="M18 13v6H5V6h6"></path>',
  search: '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>',
  star: '<path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9Z"></path>',
  tools: '<path d="M14.5 6.5a4.5 4.5 0 0 0-6 5.8L3 18l3 3 5.7-5.5a4.5 4.5 0 0 0 5.8-6l-2.8 2.8-3-3Z"></path>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"></path><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path>',
  phone: '<path d="M6.6 3h3l1.5 4-2 1.4a15 15 0 0 0 6.5 6.5l1.4-2 4 1.5v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3Z"></path>'
};

function icon(name, className = "") {
  const path = ICONS[name] || "";
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function esc(value) {
  return escapeHtml(value);
}

function safeImageUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 2000) return "";
  try {
    const parsed = new URL(raw, window.location.href);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (!parsed.hostname) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function displayName(user) {
  return user?.fullName || user?.username || "بدون اسم";
}

function normalizeUser(user) {
  if (!user || typeof user !== "object") return null;
  const workPhotos = Array.isArray(user.workPhotos) ? user.workPhotos.map(safeImageUrl).filter(Boolean) : [];
  const storedWorkPhotoIds = Array.isArray(user.workPhotoPublicIds) ? user.workPhotoPublicIds : [];
  return {
    ...user,
    role: user.role === "pro" ? "pro" : user.role === "client" ? "client" : user.role || "",
    username: user.username || "",
    usernameLower: user.usernameLower || String(user.username || "").trim().toLowerCase(),
    fullName: user.fullName || user.name || "",
    status: user.status || "active",
    verified: Boolean(user.verified),
    hasDiploma: Boolean(user.hasDiploma),
    verificationStatus: user.verificationStatus || (user.verified ? "verified" : user.hasDiploma ? "pending" : "none"),
    photoURL: safeImageUrl(user.photoURL),
    photoPublicId: String(user.photoPublicId || "").slice(0, 200),
    workPhotos,
    workPhotoPublicIds: workPhotos.map((_, index) => String(storedWorkPhotoIds[index] || "").slice(0, 200))
  };
}

function alignedWorkPhotoIds(user) {
  const photos = Array.isArray(user?.workPhotos) ? user.workPhotos : [];
  const ids = Array.isArray(user?.workPhotoPublicIds) ? user.workPhotoPublicIds : [];
  return photos.map((_, index) => String(ids[index] || "").slice(0, 200));
}

function proUsers() {
  return state.users.filter(user => user.role === "pro");
}

function clientUsers() {
  return state.users.filter(user => user.role === "client");
}

function sortNewest(a, b) {
  return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
}

function timestampMillis(value) {
  if (!value) return 0;
  if (typeof value.toDate === "function") return value.toDate().getTime();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function formatDate(value) {
  if (!value) return "—";
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("ar-MA", { dateStyle: "medium", timeStyle: "short" });
}

function uuid() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function reviewStatusLabel(status) {
  return { pending: "قيد المراجعة", published: "منشور", rejected: "مرفوض" }[status] || status || "—";
}

function reportStatusLabel(status) {
  return { open: "مفتوح", reviewing: "قيد المعالجة", resolved: "تمت المعالجة", rejected: "مرفوض" }[status] || status || "—";
}

function verificationStatusLabel(status) {
  return { pending: "قيد المراجعة", approved: "مقبول", rejected: "مرفوض", verified: "موثق", none: "غير موثق" }[status] || status || "—";
}

async function recordAudit(action, targetType, targetId, details = "") {
  if (!db || !state.authed || !state.admin?.uid) return false;
  try {
    await fb.setDoc(fb.doc(db, ADMIN_AUDIT_COLLECTION, uuid()), {
      actorUid: state.admin.uid,
      actorEmail: state.admin.email || "",
      action: String(action || "").slice(0, 120),
      targetType: String(targetType || "").slice(0, 80),
      targetId: String(targetId || "").slice(0, 128),
      details: String(details || "").slice(0, 1000),
      serverCreatedAt: fb.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.warn("Could not write the administrative audit entry.", error);
    return false;
  }
}

async function adminNotify(toUid, type, requestId, title, body = "") {
  if (!db || !toUid || !requestId) return false;
  try {
    await fb.setDoc(fb.doc(db, "notifications", uuid()), {
      toUid,
      fromUid: state.admin?.uid || "admin",
      type,
      requestId,
      title: String(title || "").slice(0, 120),
      body: String(body || "").slice(0, 500),
      read: false,
      createdAt: new Date().toISOString(),
      serverCreatedAt: fb.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.warn("Could not create the administrative notification.", error);
    return false;
  }
}

function telHref(phone) {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return digits ? `tel:${digits}` : "";
}

function whatsappHref(phone) {
  const digits = String(phone || "").replace(/\D/g, "").replace(/^0/, "212");
  return digits ? `https://wa.me/${digits}` : "";
}

function adminEmailFromLogin(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "";
  return raw.includes("@") ? raw : `${raw}@mallem.com`;
}

function statusBadge(user) {
  if (user.status === "blocked" || user.reason) return `<span class="badge danger">محظور</span>`;
  if (user.verified) return `<span class="badge">معتمد</span>`;
  if (user.verificationStatus === "pending") return `<span class="badge warn">قيد المراجعة</span>`;
  if (user.verificationStatus === "rejected") return `<span class="badge danger">مرفوض</span>`;
  return `<span class="trad-badge">تقليدي</span>`;
}

function firebaseMessage(error) {
  const code = error?.code || "";
  if (code === "permission-denied") {
    return "رفضت Firestore العملية. تأكد من نشر قواعد الأمان ومن أن حسابك مدير معتمد.";
  }
  if (code === "unavailable" || code === "network-request-failed") {
    return "تعذر الاتصال بخدمة Firebase. تحقق من الإنترنت وحاول مرة أخرى.";
  }
  if (code === "failed-precondition") {
    return "تحتاج العملية إلى فهرس Firestore أو إعداد إضافي. راجع إعدادات المشروع.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "بيانات الدخول غير صحيحة.";
  }
  if (code === "auth/invalid-email") return "البريد الإلكتروني غير صالح.";
  if (code === "auth/too-many-requests") return "محاولات كثيرة. حاول بعد قليل.";
  if (code === "auth/requires-recent-login") return "أعد تسجيل الدخول ثم حاول مرة أخرى.";
  if (code === "auth/weak-password") return "كلمة المرور ضعيفة. استعمل 8 أحرف على الأقل.";
  if (code === "auth/email-already-in-use") return "هذا البريد مستخدم بالفعل.";
  if (code === "auth/operation-not-allowed") return "تسجيل الدخول بالبريد غير مفعّل في Firebase Authentication.";
  return "تعذر إتمام العملية. حاول مرة أخرى.";
}

function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastEl.timer);
  toastEl.timer = setTimeout(() => toastEl.classList.remove("show"), 6000);
}

function fail(message) {
  toast(message);
  return false;
}

function showError(prefix, error) {
  console.error(prefix, error);
  toast(`${prefix} ${firebaseMessage(error)}`);
  return false;
}

/* --------------------------------------------------------------------------
   Firebase bootstrap and administrator authentication
   -------------------------------------------------------------------------- */
async function initFirebase() {
  if (firebaseReady) return true;
  if (firebaseLoading) return firebaseLoading;

  firebaseLoading = (async () => {
    try {
      if (!firebaseConfig) throw new Error("Firebase configuration is missing.");
      const [appModule, firestoreModule, authModule] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"),
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js")
      ]);
      fb = firestoreModule;
      authFb = authModule;
      const firebaseApp = appModule.initializeApp(firebaseConfig);
      db = firestoreModule.getFirestore(firebaseApp);
      auth = authModule.getAuth(firebaseApp);
      firebaseReady = true;
      return true;
    } catch (error) {
      firebaseLoading = null;
      console.error("Firebase initialization failed.", error);
      return false;
    }
  })();

  return firebaseLoading;
}

function waitForInitialAuth() {
  if (initialAuthPromise) return initialAuthPromise;
  if (!auth || !authFb) return Promise.resolve(null);

  initialAuthPromise = new Promise((resolve) => {
    let settled = false;
    if (!authListenerBound) {
      authListenerBound = true;
      authFb.onAuthStateChanged(auth, (user) => {
        if (!settled) {
          settled = true;
          resolve(user);
          return;
        }
        if (!user) handleAuthSignedOut();
      });
    } else {
      settled = true;
      resolve(auth.currentUser);
    }
  });

  return initialAuthPromise;
}

async function verifyAdmin(user) {
  if (!user) return false;
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims?.admin === true) return true;
  } catch (error) {
    console.warn("Could not read the admin custom claim.", error);
  }
  try {
    const snapshot = await fb.getDoc(fb.doc(db, ADMINS_COLLECTION, user.uid));
    return snapshot.exists();
  } catch (error) {
    console.warn("Could not verify the administrator document.", error);
    return false;
  }
}

async function loadBootstrapStatus() {
  if (!db) {
    state.setupRequired = false;
    state.setupStateKnown = false;
    return false;
  }
  try {
    const snapshot = await fb.getDoc(
      fb.doc(db, ADMIN_SETUP_COLLECTION, ADMIN_SETUP_DOC_ID)
    );
    state.setupRequired = !(snapshot.exists() && snapshot.data()?.configured === true);
    state.setupStateKnown = true;
    return true;
  } catch (error) {
    // A missing rules deployment, offline state or denied read must not hide
    // the normal login screen. The setup instructions remain reachable from it.
    console.warn("Could not read the administrator setup marker.", error);
    state.setupRequired = false;
    state.setupStateKnown = false;
    return false;
  }
}

async function markAdminSetupConfigured() {
  if (!db || !state.authed) return false;
  try {
    await fb.setDoc(
      fb.doc(db, ADMIN_SETUP_COLLECTION, ADMIN_SETUP_DOC_ID),
      {
        configured: true,
        configuredAt: fb.serverTimestamp(),
        version: 1
      },
      { merge: true }
    );
    state.setupRequired = false;
    state.setupStateKnown = true;
    return true;
  } catch (error) {
    console.warn("Could not write the administrator setup marker.", error);
    return false;
  }
}

async function enterAdmin(user) {
  if (!user) return false;
  const allowed = await verifyAdmin(user);
  if (!allowed) {
    await authFb.signOut(auth).catch(() => {});
    resetAdmin("هذا الحساب لا يملك صلاحية الإدارة. راجع SECURITY-DEPLOYMENT.md لإضافة المدير بأمان.");
    return false;
  }

  state.admin = { uid: user.uid, email: user.email || "" };
  state.authed = true;
  state.booting = false;
  state.authError = "";
  state.setupRequired = false;
  state.setupStateKnown = true;
  state.view = "dashboard";
  render();

  // Best effort: if the marker is missing, record that an administrator has
  // completed provisioning. This is admin-only in firestore.rules and never
  // affects authorization. A failure must not block a verified admin.
  await markAdminSetupConfigured();

  const loaded = await loadData();
  if (loaded) toast("تم تسجيل الدخول إلى لوحة الإدارة.");
  return true;
}

function resetAdmin(authError = "") {
  state.authed = false;
  state.admin = null;
  state.users = [];
  state.blacklist = [];
  state.reviews = [];
  state.verifications = [];
  state.reports = [];
  state.audit = [];
  state.modalUser = null;
  state.maintenance = null;
  state.busy = false;
  state.booting = false;
  state.authError = authError;
  render();
}

function handleAuthSignedOut() {
  resetAdmin("");
}

async function login() {
  if (state.busy) return false;
  const form = document.querySelector("#admin-login");
  const loginValue = form?.querySelector("input[name='login']")?.value.trim() || "";
  const password = form?.querySelector("input[name='password']")?.value || "";
  if (!loginValue || !password) return fail("أدخل البريد الإلكتروني أو اسم المستخدم وكلمة المرور.");

  if (!(await initFirebase())) {
    state.authError = "تعذر الاتصال بخدمة Firebase. تحقق من الإنترنت أو من إعدادات المشروع.";
    render();
    return false;
  }

  state.busy = true;
  state.authError = "";
  render();
  try {
    const credential = await authFb.signInWithEmailAndPassword(
      auth,
      adminEmailFromLogin(loginValue),
      password
    );
    return await enterAdmin(credential.user);
  } catch (error) {
    state.authError = firebaseMessage(error);
    showError("تعذر تسجيل الدخول.", error);
    return false;
  } finally {
    state.busy = false;
    if (!state.authed) render();
  }
}

async function logout() {
  state.busy = true;
  try {
    if (authFb && auth) await authFb.signOut(auth);
  } catch (error) {
    console.warn("Firebase sign out failed.", error);
  } finally {
    state.busy = false;
    resetAdmin("");
  }
}

/* --------------------------------------------------------------------------
   Data loading
   -------------------------------------------------------------------------- */
async function init() {
  render();
  const available = await initFirebase();
  if (!available) {
    state.booting = false;
    state.authError = "تعذر تحميل Firebase. تحقق من الاتصال ومن إعدادات المشروع.";
    render();
    return;
  }

  const firebaseUser = await waitForInitialAuth();
  if (firebaseUser) {
    state.booting = true;
    render();
    await enterAdmin(firebaseUser);
    return;
  }

  await loadBootstrapStatus();
  state.booting = false;
  render();
}

async function loadData() {
  if (!state.authed || !db) return false;
  try {
    const [
      usersSnapshot,
      blacklistSnapshot,
      reviewsSnapshot,
      verificationsSnapshot,
      reportsSnapshot,
      auditSnapshot
    ] = await Promise.all([
      fb.getDocs(fb.collection(db, USERS_COLLECTION)),
      fb.getDocs(fb.collection(db, BLACKLIST_COLLECTION)),
      fb.getDocs(fb.collection(db, REVIEWS_COLLECTION)),
      fb.getDocs(fb.collection(db, VERIFICATIONS_COLLECTION)),
      fb.getDocs(fb.collection(db, REPORTS_COLLECTION)),
      fb.getDocs(fb.collection(db, ADMIN_AUDIT_COLLECTION))
    ]);

    state.users = usersSnapshot.docs
      .map(item => normalizeUser({ ...item.data(), docId: item.id, id: item.data().id || item.id }))
      .filter(Boolean)
      .sort(sortNewest);

    state.blacklist = blacklistSnapshot.docs
      .map(item => ({
        ...item.data(),
        docId: item.id,
        id: item.data().id || item.id,
        reason: item.data().reason || "",
        blacklistedAt: item.data().blacklistedAt || item.data().createdAt || ""
      }))
      .sort((a, b) => new Date(b.blacklistedAt || 0) - new Date(a.blacklistedAt || 0));

    state.reviews = reviewsSnapshot.docs
      .map(item => ({
        ...item.data(),
        docId: item.id,
        requestId: item.data().requestId || item.id,
        rating: Math.min(5, Math.max(1, parseInt(item.data().rating, 10) || 0)),
        comment: String(item.data().comment || ""),
        status: ["pending", "published", "rejected"].includes(item.data().status)
          ? item.data().status
          : "pending"
      }))
      .sort(sortNewest);

    state.verifications = verificationsSnapshot.docs
      .map(item => ({
        ...item.data(),
        docId: item.id,
        uid: item.data().uid || item.id,
        status: ["pending", "approved", "rejected"].includes(item.data().status)
          ? item.data().status
          : (item.data().status || "pending")
      }))
      .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));

    state.reports = reportsSnapshot.docs
      .map(item => ({
        ...item.data(),
        docId: item.id,
        kind: item.data().kind === "complaint" ? "complaint" : "report",
        status: ["open", "reviewing", "resolved", "rejected"].includes(item.data().status)
          ? item.data().status
          : "open",
        reason: String(item.data().reason || ""),
        details: String(item.data().details || "")
      }))
      .sort(sortNewest);

    state.audit = auditSnapshot.docs
      .map(item => ({
        ...item.data(),
        docId: item.id,
        action: String(item.data().action || ""),
        targetType: String(item.data().targetType || ""),
        targetId: String(item.data().targetId || ""),
        details: String(item.data().details || "")
      }))
      .sort((a, b) => timestampMillis(b.serverCreatedAt) - timestampMillis(a.serverCreatedAt))
      .slice(0, 300);

    render();
    return true;
  } catch (error) {
    return showError("تعذر قراءة بيانات الإدارة من Firebase.", error);
  }
}

/* --------------------------------------------------------------------------
   Rendering: authentication, shell and views
   -------------------------------------------------------------------------- */
function render() {
  if (!app) return;
  document.getElementById("modal")?.remove();
  document.getElementById("rating-modal")?.remove();

  if (state.booting) {
    app.innerHTML = bootScreen();
    return;
  }

  if (!state.authed) {
    app.innerHTML = state.setupStateKnown && state.setupRequired ? setupScreen() : loginScreen();
    return;
  }

  app.innerHTML = adminShell();
  if (state.modalUser) renderUserModal();
}

function bootScreen() {
  return `<main class="admin-login">
    <section class="admin-login-card panel boot-card">
      <img src="icon-192.png" alt="معلم" class="login-logo">
      <span class="boot-spinner" aria-hidden="true"></span>
      <p class="muted">جارٍ التحقق من جلسة الإدارة…</p>
    </section>
  </main>`;
}

function loginScreen() {
  return `<main class="admin-login">
    <section class="admin-login-card panel">
      <div class="login-brand">
        <img src="icon-192.png" alt="معلم" class="login-logo">
        <div>
          <strong>منصة معلم</strong>
          <span>لوحة الإدارة</span>
        </div>
      </div>
      <span class="eyebrow">دخول محمي عبر Firebase</span>
      <h1>دخول الإدارة</h1>
      <p class="login-lead">سجّل الدخول بحساب مدير مُفعّل من Firebase Console. لا توجد كلمات مرور أو مفاتيح إدارة داخل الصفحة.</p>
      ${state.authError ? `<div class="form-alert" role="alert">${esc(state.authError)}</div>` : ""}
      <form id="admin-login" class="form" novalidate>
        <div class="field">
          <label for="admin-login-name">البريد الإلكتروني أو اسم المستخدم</label>
          <input id="admin-login-name" name="login" autocomplete="username" required autocapitalize="none" placeholder="admin@example.com">
        </div>
        <div class="field">
          <label for="admin-login-password">كلمة المرور</label>
          <input id="admin-login-password" name="password" type="password" autocomplete="current-password" required>
        </div>
        <button class="btn primary block" type="submit" ${state.busy ? "disabled" : ""}>
          ${state.busy ? "جارٍ التحقق…" : "تسجيل الدخول"}
        </button>
      </form>
      <div class="login-security">
        <span>${icon("shield")} الصلاحيات تُدار من Firebase Console أو Admin SDK فقط.</span>
      </div>
      <div class="login-links">
        <button class="link-btn" type="button" data-action="showSetup">إعداد أول مرة</button>
        <a href="main.html">العودة إلى التطبيق</a>
        <a href="SECURITY-DEPLOYMENT.md" target="_blank" rel="noopener">دليل الإعداد الآمن</a>
      </div>
    </section>
  </main>`;
}

function setupScreen() {
  return `<main class="admin-login">
    <section class="admin-login-card setup-card panel">
      <div class="login-brand">
        <img src="icon-192.png" alt="معلم" class="login-logo">
        <div>
          <strong>منصة معلم</strong>
          <span>لوحة الإدارة</span>
        </div>
      </div>
      <span class="eyebrow">تهيئة أول مرة · Firebase Spark</span>
      <h1>تهيئة لوحة الإدارة</h1>
      <p class="login-lead">لم يتم العثور على مدير مُفعّل بعد. أنشئ حساب المدير الأول ووثيقة صلاحيته من Firebase Console مباشرة. لا تحتاج إلى Cloud Functions أو خطة Blaze، ولا يوجد أي كود تفعيل أو سر داخل الصفحة.</p>

      <ol class="setup-steps">
        <li>
          <span class="setup-step-number">1</span>
          <div>
            <strong>أنشئ حساب المدير في Firebase Authentication</strong>
            <p>افتح <code>Authentication ← Users ← Add user</code>، وأدخل بريداً إلكترونياً وكلمة مرور قوية. تأكد أولاً من تفعيل مزوّد <code>Email/Password</code>.</p>
          </div>
        </li>
        <li>
          <span class="setup-step-number">2</span>
          <div>
            <strong>انسخ UID الخاص بالحساب</strong>
            <p>سيظهر UID في قائمة المستخدمين بعد إنشاء الحساب. هذا المعرّف هو مفتاح الربط بين حساب الدخول ووثيقة الصلاحية.</p>
          </div>
        </li>
        <li>
          <span class="setup-step-number">3</span>
          <div>
            <strong>أنشئ وثيقة الصلاحية في Firestore</strong>
            <p>افتح <code>Firestore Database</code> ثم أنشئ المجموعة <code>admins</code> (بحروف صغيرة) وسمِّ الوثيقة بنفس <code>UID</code>. لا تتطلب القواعد الحالية أي حقل داخل الوثيقة؛ وجودها بمعرّف UID هو ما يمنح الصلاحية. يمكن إضافة حقل <code>email</code> للتوضيح فقط. لا تستخدم مجموعة <code>Admin</code> القديمة.</p>
          </div>
        </li>
      </ol>

      <div class="callout">
        ${icon("shield")}
        <p>بعد إنشاء الوثيقة، سجّل الدخول بحساب المدير. أول دخول ناجح يسجّل علامة تهيئة عامة غير حساسة في <code>adminConfig/adminSetup</code> حتى تظهر شاشة الدخول العادية للزوار لاحقاً. العلامة لا تمنح أي صلاحية؛ الصلاحية تُتحقق دائماً من وثيقة <code>admins/{UID}</code> أو من Custom Claim باسم <code>admin</code>.</p>
      </div>

      <div class="setup-actions">
        <button class="btn primary block" type="button" data-action="showAdminLogin">لدي حساب مدير — تسجيل الدخول</button>
      </div>

      <div class="login-security">
        <span>${icon("shield")} لا تُنشئ وثائق <code>admins</code> من كود الواجهة، ولا تشارك كلمة مرور المدير أو UID مع أي شخص غير مخوّل.</span>
      </div>

      <div class="login-links">
        <a href="main.html">العودة إلى التطبيق</a>
        <a href="SECURITY-DEPLOYMENT.md" target="_blank" rel="noopener">دليل الإعداد الكامل</a>
      </div>
    </section>
  </main>`;
}

function adminShell() {
  return `<div class="admin-shell">
    <aside class="sidebar" id="admin-sidebar">
      <div class="sidebar-brand">
        <img src="icon-192.png" alt="">
        <div><strong>معلم</strong><span>لوحة الإدارة</span></div>
      </div>
      <nav class="admin-nav" aria-label="أقسام الإدارة">
        <span class="nav-section">نظرة عامة</span>
        ${navButton("dashboard", "لوحة التحكم", "dashboard")}
        <span class="nav-section">الحرفيون</span>
        ${navButton("craftsmen", "جميع الحرفيين", "users")}
        ${navButton("new", "حسابات جديدة", "user")}
        ${navButton("pending", "قيد المراجعة", "clock")}
        ${navButton("verified", "المعتمدون", "check")}
        <span class="nav-section">المحتوى</span>
        ${navButton("photos", "الصور الشخصية", "image")}
        ${navButton("workphotos", "صور الأعمال", "gallery")}
        <span class="nav-section">الجودة والثقة</span>
        ${navButton("reviews", "التقييمات", "star")}
        ${navButton("verifications", "ملفات التوثيق", "shield")}
        ${navButton("reports", "الشكايات والبلاغات", "ban")}
        <span class="nav-section">الأمان والصيانة</span>
        ${navButton("blacklist", "المحظورون", "ban")}
        ${navButton("requests", "صيانة الطلبات", "database")}
        ${navButton("audit", "سجل التدقيق", "clock")}
        ${navButton("settings", "إعدادات الدخول", "settings")}
      </nav>
      <div class="sidebar-foot">
        <div class="admin-identity">
          <span class="avatar">${esc((state.admin?.email || "A").charAt(0).toUpperCase())}</span>
          <div><strong>مدير معتمد</strong><span dir="ltr">${esc(state.admin?.email || "")}</span></div>
        </div>
        <div class="sidebar-actions">
          <button class="btn ghost sm" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
          <button class="btn danger sm" type="button" data-action="logout">${icon("logout")}<span>خروج</span></button>
        </div>
      </div>
    </aside>
    <div class="admin-main">
      <header class="admin-topbar">
        <button class="icon-btn menu-btn" type="button" data-action="toggleSidebar" aria-label="فتح القائمة">${icon("menu")}</button>
        <div class="topbar-copy">
          <h1>${viewTitle()}</h1>
          <p>${viewSubtitle()}</p>
        </div>
        <div class="topbar-actions">
          <a class="btn ghost sm" href="main.html">${icon("external")}<span>فتح التطبيق</span></a>
        </div>
      </header>
      <main class="admin-content">${content()}</main>
    </div>
  </div>`;
}

function navButton(key, label, iconName) {
  return `<button class="nav-btn ${state.view === key ? "active" : ""}" type="button" data-action="view" data-value="${key}">
    ${icon(iconName)}<span>${label}</span>
  </button>`;
}

function viewTitle() {
  const titles = {
    dashboard: "لوحة التحكم",
    craftsmen: "جميع الحرفيين",
    new: "الحسابات الجديدة",
    pending: "طلبات التوثيق",
    verified: "الحرفيون المعتمدون",
    photos: "الصور الشخصية",
    workphotos: "صور الأعمال",
    blacklist: "الحسابات المحظورة",
    reviews: "مراجعة التقييمات",
    verifications: "ملفات التوثيق",
    reports: "الشكايات والبلاغات",
    audit: "سجل التدقيق الإداري",
    requests: "صيانة الطلبات القديمة",
    settings: "إعدادات الدخول"
  };
  return titles[state.view] || "لوحة التحكم";
}

function viewSubtitle() {
  const subtitles = {
    dashboard: "ملخص الحسابات وحالة المنصة.",
    craftsmen: "كل الحرفيين المسجلين في Firebase.",
    new: "أحدث الحسابات المسجلة.",
    pending: "حسابات تنتظر مراجعة الدبلوم المهني.",
    verified: "الحرفيون الذين تم التحقق منهم.",
    photos: "إدارة روابط الصور الشخصية للحرفيين.",
    workphotos: "إدارة معرض صور الأعمال لكل حرفي.",
    blacklist: "الحسابات الموقوفة وأسباب الإيقاف.",
    reviews: "اعتماد التقييمات المنشورة أو رفضها قبل ظهورها للزبناء.",
    verifications: "الوثائق المرسلة من الحرفيين ونتيجة مراجعتها.",
    reports: "بلاغات المستخدمين والشكايات المرتبطة بالطلبات.",
    audit: "أثر إجرائي غير قابل للتعديل لكل عملية إدارية حساسة.",
    requests: "إضافة معرفات الحساب الآمنة للطلبات القديمة دون حذف أي بيانات.",
    settings: "تحديث بريد الدخول وكلمة المرور لحساب المدير."
  };
  return subtitles[state.view] || "";
}

function content() {
  if (state.view === "blacklist") return blacklistView();
  if (state.view === "photos") return photosView();
  if (state.view === "workphotos") return workPhotosView();
  if (state.view === "reviews") return reviewsView();
  if (state.view === "verifications") return verificationsView();
  if (state.view === "reports") return reportsView();
  if (state.view === "audit") return auditView();
  if (state.view === "requests") return maintenanceView();
  if (state.view === "settings") return settingsView();
  if (state.view === "dashboard") return dashboardView();
  return usersView(filteredUsersForView());
}

function statCard(iconName, label, value, tone = "") {
  return `<article class="card stat ${tone}">
    <span class="stat-icon">${icon(iconName)}</span>
    <div><strong>${value}</strong><span>${label}</span></div>
  </article>`;
}

function dashboardView() {
  const pros = proUsers();
  const stats = {
    total: pros.length,
    clients: clientUsers().length,
    pending: pros.filter(user => user.verificationStatus === "pending").length,
    verified: pros.filter(user => user.verified).length,
    blocked: state.blacklist.length,
    pendingReviews: state.reviews.filter(review => review.status === "pending").length,
    pendingVerifications: state.verifications.filter(item => item.status === "pending").length,
    openReports: state.reports.filter(item => ["open", "reviewing"].includes(item.status)).length
  };
  const recent = [...pros].sort(sortNewest).slice(0, 8);
  const actionable = [
    { view: "reviews", label: "تقييمات بانتظار المراجعة", count: stats.pendingReviews },
    { view: "verifications", label: "ملفات توثيق بانتظار المراجعة", count: stats.pendingVerifications },
    { view: "reports", label: "شكايات وبلاغات مفتوحة", count: stats.openReports }
  ];

  return `
    <section class="stats-grid">
      ${statCard("wrench", "حرفي مسجل", stats.total)}
      ${statCard("users", "زبون مسجل", stats.clients)}
      ${statCard("clock", "توثيق الحسابات", stats.pending, "warn")}
      ${statCard("shield", "معتمد", stats.verified, "success")}
      ${statCard("star", "تقييمات معلقة", stats.pendingReviews, stats.pendingReviews ? "warn" : "")}
      ${statCard("ban", "بلاغات مفتوحة", stats.openReports, stats.openReports ? "danger" : "")}
    </section>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-head">
          <div><h2>آخر الحسابات</h2><p class="muted small">أحدث الحرفيين المسجلين في المنصة.</p></div>
          <button class="btn ghost sm" type="button" data-action="view" data-value="craftsmen">عرض الكل</button>
        </div>
        ${usersTable(recent)}
      </section>
      <aside class="panel side-note">
        <h2>يتطلب إجراء</h2>
        <div class="action-list">
          ${actionable.map(item => `
            <button class="action-row" type="button" data-action="view" data-value="${item.view}">
              <span>${esc(item.label)}</span>
              <strong class="${item.count ? "has-count" : ""}">${item.count}</strong>
            </button>`).join("")}
        </div>
        <div class="side-note-block">
          <strong>جاهزية الأمان</strong>
          <ul class="check-list">
            <li>${icon("check")}<span>دخول الإدارة عبر Firebase Authentication.</span></li>
            <li>${icon("check")}<span>لا توجد بيانات دخول أو مفاتيح داخل كود الصفحة.</span></li>
            <li>${icon("check")}<span>كل عملية حساسة تُسجل في سجل التدقيق.</span></li>
          </ul>
        </div>
        <div class="side-note-block">
          <strong>ترحيل تدريجي</strong>
          <p class="muted small">أضف معرفات Firebase والحقول الناقصة للطلبات القديمة دون حذف أي بيانات.</p>
          <button class="btn primary sm" type="button" data-action="view" data-value="requests">فتح أداة الصيانة</button>
        </div>
      </aside>
    </div>`;
}

function usersView(users) {
  return `
    <section class="panel admin-toolbar">
      <div class="field admin-search">
        <label class="sr-only" for="admin-search-input">بحث</label>
        <span class="search-icon">${icon("search")}</span>
        <input id="admin-search-input" name="search" value="${esc(state.search)}" placeholder="ابحث بالاسم أو اسم المستخدم أو المدينة أو الحرفة" autocomplete="off">
      </div>
      <button class="btn ghost" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
    </section>
    <section class="panel">
      <div class="panel-head">
        <div><h2>${viewTitle()}</h2><p class="muted small" id="users-count">${users.length} حساب</p></div>
      </div>
      <div id="users-table-host">${usersTable(users)}</div>
    </section>`;
}

function usersTable(users) {
  if (!users.length) {
    return emptyState("search", "لا توجد حسابات مطابقة", "جرّب كلمة بحث أخرى أو حدّث البيانات.");
  }
  return `<div class="table-wrap">
    <table class="admin-table">
      <thead>
        <tr>
          <th>الحرفي</th>
          <th>اسم المستخدم</th>
          <th>الحرفة</th>
          <th>المدينة</th>
          <th>الحالة</th>
          <th>إجراءات</th>
        </tr>
      </thead>
      <tbody>${users.map(userRow).join("")}</tbody>
    </table>
  </div>`;
}

function userRow(user) {
  const photo = safeImageUrl(user.photoURL);
  const name = displayName(user);
  return `<tr>
    <td data-label="الحرفي">
      <div class="table-person">
        <span class="avatar">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : esc(name.charAt(0) || "م")}</span>
        <div><strong>${esc(name)}</strong><span class="muted small" dir="ltr">${esc(user.phone || "")}</span></div>
      </div>
    </td>
    <td data-label="اسم المستخدم">${esc(user.username || "—")}</td>
    <td data-label="الحرفة">${esc(user.job || "—")}</td>
    <td data-label="المدينة">${esc(user.city || "—")}</td>
    <td data-label="الحالة">${statusBadge(user)}</td>
    <td data-label="إجراءات">
      <div class="row-actions">
        <button class="btn ghost sm" type="button" data-action="showUser" data-id="${esc(user.docId)}">عرض</button>
        <button class="btn ghost sm" type="button" data-action="rateUser" data-id="${esc(user.docId)}">تقييم</button>
        ${user.verificationStatus === "pending" ? `
          <button class="btn green sm" type="button" data-action="approve" data-id="${esc(user.docId)}">توثيق</button>
          <button class="btn warn sm" type="button" data-action="reject" data-id="${esc(user.docId)}">رفض</button>` : ""}
        ${user.verified ? `<button class="btn warn sm" type="button" data-action="revoke" data-id="${esc(user.docId)}">إلغاء التوثيق</button>` : ""}
        ${user.status !== "blocked" ? `<button class="btn danger sm" type="button" data-action="remove" data-id="${esc(user.docId)}">حظر</button>` : ""}
      </div>
    </td>
  </tr>`;
}

function reviewsView() {
  const pending = state.reviews.filter(review => review.status === "pending");
  const published = state.reviews.filter(review => review.status === "published");
  const rejected = state.reviews.filter(review => review.status === "rejected");
  const rows = [...pending, ...state.reviews.filter(review => review.status !== "pending")];
  return `
    <section class="panel intro-panel">
      <div>
        <span class="eyebrow">مراجعة قبل النشر</span>
        <h2>التقييمات</h2>
        <p class="muted">${pending.length} بانتظار المراجعة · ${published.length} منشور · ${rejected.length} مرفوض. لا تظهر التقييمات للزبناء إلا بعد الاعتماد.</p>
      </div>
      <button class="btn ghost" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
    </section>
    ${rows.length ? `<section class="panel">
      <div class="table-wrap">
        <table class="admin-table reviews-table">
          <thead><tr><th>الطلب</th><th>الزبون</th><th>الحرفي</th><th>التقييم</th><th>التعليق</th><th>الحالة</th><th>إجراءات</th></tr></thead>
          <tbody>${rows.map(review => {
            const client = findUserByUid(review.clientUid);
            const pro = findUserByUid(review.proUid);
            return `<tr>
              <td data-label="الطلب"><span class="mono small" dir="ltr">${esc(review.requestId || review.docId)}</span><br><span class="muted small">${esc(formatDate(review.createdAt))}</span></td>
              <td data-label="الزبون">${esc(client ? displayName(client) : review.clientName || "—")}</td>
              <td data-label="الحرفي">${esc(pro ? displayName(pro) : "—")}</td>
              <td data-label="التقييم"><span class="stars-cell">${"★".repeat(review.rating || 0)}<span class="muted">${"★".repeat(5 - (review.rating || 0))}</span></span></td>
              <td data-label="التعليق"><span class="table-comment">${esc(review.comment || "—")}</span></td>
              <td data-label="الحالة"><span class="review-status review-${esc(review.status)}">${esc(reviewStatusLabel(review.status))}</span></td>
              <td data-label="إجراءات"><div class="row-actions">
                ${review.status !== "published" ? `<button class="btn green sm" type="button" data-action="publishReview" data-id="${esc(review.docId)}">اعتماد</button>` : ""}
                ${review.status !== "rejected" ? `<button class="btn danger sm" type="button" data-action="rejectReview" data-id="${esc(review.docId)}">رفض</button>` : ""}
              </div></td>
            </tr>`;
          }).join("")}</tbody>
        </table>
      </div>
    </section>` : `<section class="panel">${emptyState("star", "لا توجد تقييمات", "ستظهر هنا تقييمات الزبناء بعد إتمام الطلبات.")}</section>`}`;
}

function verificationsView() {
  const pending = state.verifications.filter(item => item.status === "pending");
  const rows = [...pending, ...state.verifications.filter(item => item.status !== "pending")];
  return `
    <section class="panel intro-panel">
      <div>
        <span class="eyebrow">وثائق خاصة</span>
        <h2>ملفات التوثيق</h2>
        <p class="muted">${pending.length} ملف بانتظار المراجعة. لا تُعرض الوثائق لأي مستخدم آخر، والرابط يُفتح من هنا فقط.</p>
      </div>
      <button class="btn ghost" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
    </section>
    ${rows.length ? `<section class="verification-list">${rows.map(item => {
      const pro = findUserByUid(item.uid);
      const documentUrl = safeImageUrl(item.documentUrl);
      return `<article class="panel verification-card">
        <div class="panel-head">
          <div>
            <h3>${esc(pro ? displayName(pro) : item.fullName || "حرفي")}</h3>
            <p class="muted small">${esc(item.job || pro?.job || "—")} · ${esc(formatDate(item.submittedAt))}</p>
          </div>
          <span class="review-status review-${item.status === "approved" || item.status === "verified" ? "published" : item.status === "rejected" ? "rejected" : "pending"}">${esc(verificationStatusLabel(item.status))}</span>
        </div>
        <div class="verification-meta">
          <span><strong>نوع الوثيقة:</strong> ${esc(item.documentType || "—")}</span>
          <span><strong>معرّف الحساب:</strong> <code dir="ltr">${esc(item.uid || item.docId)}</code></span>
        </div>
        ${item.notes ? `<p class="verification-notes">${esc(item.notes)}</p>` : ""}
        <div class="row-actions">
          ${documentUrl ? `<a class="btn ghost sm" href="${esc(documentUrl)}" target="_blank" rel="noopener">${icon("external")}<span>فتح الوثيقة</span></a>` : `<span class="muted small">رابط الوثيقة غير صالح.</span>`}
          ${item.status === "pending" && pro ? `
            <button class="btn green sm" type="button" data-action="approveDossier" data-id="${esc(pro.docId)}" data-value="${esc(item.uid)}">اعتماد التوثيق</button>
            <button class="btn danger sm" type="button" data-action="rejectDossier" data-id="${esc(pro.docId)}" data-value="${esc(item.uid)}">رفض التوثيق</button>` : ""}
        </div>
      </article>`;
    }).join("")}</section>` : `<section class="panel">${emptyState("shield", "لا توجد ملفات توثيق", "لم يرسل أي حرفي وثيقة بعد.")}</section>`}`;
}

function reportsView() {
  const open = state.reports.filter(item => ["open", "reviewing"].includes(item.status));
  const rows = [...open, ...state.reports.filter(item => !["open", "reviewing"].includes(item.status))];
  return `
    <section class="panel intro-panel">
      <div>
        <span class="eyebrow">ثقة وسلامة</span>
        <h2>الشكايات والبلاغات</h2>
        <p class="muted">${open.length} ملف مفتوح. راجع التفاصيل واكتب قرار المعالجة قبل الإغلاق، وسيُعلم صاحب البلاغ داخل التطبيق عند ربطه بطلب.</p>
      </div>
      <button class="btn ghost" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
    </section>
    ${rows.length ? `<section class="reports-list-admin">${rows.map(item => {
      const isActionable = ["open", "reviewing"].includes(item.status);
      return `<article class="panel report-admin-card">
        <div class="panel-head">
          <div>
            <div class="meta-row">
              <span class="review-status report-${esc(item.status)}">${esc(reportStatusLabel(item.status))}</span>
              <span class="muted small">${esc(item.kind === "complaint" ? "شكوى" : "بلاغ")} · ${esc(formatDate(item.createdAt))}</span>
            </div>
            <h3>${esc(item.reason || "بدون سبب")}</h3>
            <p class="muted small">من: ${esc(item.reporterName || item.reporterUid || "—")}${item.requestId ? ` · الطلب: ${esc(item.requestId)}` : ""}</p>
          </div>
        </div>
        ${item.details ? `<p class="report-details">${esc(item.details)}</p>` : ""}
        ${item.resolution ? `<div class="resolution-box"><strong>قرار المعالجة:</strong><p>${esc(item.resolution)}</p></div>` : ""}
        ${isActionable ? `<div class="field">
          <label for="resolution-${esc(item.docId)}">قرار المعالجة</label>
          <textarea id="resolution-${esc(item.docId)}" name="reportResolution:${esc(item.docId)}" maxlength="2000" placeholder="ما الذي تم فعله لمعالجة هذا البلاغ؟"></textarea>
        </div>
        <div class="row-actions">
          <button class="btn green sm" type="button" data-action="resolveReport" data-id="${esc(item.docId)}">إغلاق كمعالج</button>
          <button class="btn danger sm" type="button" data-action="rejectReport" data-id="${esc(item.docId)}">رفض البلاغ</button>
        </div>` : ""}
      </article>`;
    }).join("")}</section>` : `<section class="panel">${emptyState("ban", "لا توجد شكايات أو بلاغات", "ستظهر هنا البلاغات المرسلة من المستخدمين.")}</section>`}`;
}

function auditView() {
  return `
    <section class="panel intro-panel">
      <div>
        <span class="eyebrow">غير قابل للتعديل</span>
        <h2>سجل التدقيق</h2>
        <p class="muted">آخر ${state.audit.length} عملية إدارية. لا يمكن تعديل السجل أو حذفه من الواجهة أو من العميل.</p>
      </div>
      <button class="btn ghost" type="button" data-action="refresh">${icon("refresh")}<span>تحديث</span></button>
    </section>
    ${state.audit.length ? `<section class="panel">
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>التاريخ</th><th>المدير</th><th>العملية</th><th>الهدف</th><th>التفاصيل</th></tr></thead>
          <tbody>${state.audit.map(item => `<tr>
            <td data-label="التاريخ">${esc(formatDate(item.serverCreatedAt || item.createdAt))}</td>
            <td data-label="المدير"><span dir="ltr">${esc(item.actorEmail || item.actorUid || "—")}</span></td>
            <td data-label="العملية">${esc(item.action || "—")}</td>
            <td data-label="الهدف">${esc(item.targetType || "—")}${item.targetId ? ` · <span class="mono small" dir="ltr">${esc(item.targetId)}</span>` : ""}</td>
            <td data-label="التفاصيل">${esc(item.details || "—")}</td>
          </tr>`).join("")}</tbody>
        </table>
      </div>
    </section>` : `<section class="panel">${emptyState("clock", "السجل فارغ", "ستظهر العمليات الإدارية الحساسة هنا بعد تنفيذها.")}</section>`}`;
}

function photosView() {
  const pros = proUsers();
  const missing = pros.filter(user => !safeImageUrl(user.photoURL)).length;
  return `
    <section class="panel intro-panel">
      <div><h2>الصور الشخصية</h2><p class="muted">${missing} حرفي بدون صورة شخصية. ألصق رابط صورة مباشر ثم اضغط حفظ.</p></div>
    </section>
    <section class="photo-grid">${pros.length ? pros.map(photoCard).join("") : emptyState("users", "لا يوجد حرفيون")}</section>`;
}

function photoCard(user) {
  const name = displayName(user);
  const photo = safeImageUrl(user.photoURL);
  return `<article class="card photo-card">
    <div class="photo-card-head">
      <span class="avatar">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : esc(name.charAt(0) || "م")}</span>
      <div class="photo-card-info"><strong>${esc(name)}</strong><span class="muted small">${esc(user.job || "")} · ${esc(user.city || "")}</span></div>
    </div>
    <div class="photo-card-body">
      <div class="field">
        <label class="sr-only" for="photo-${esc(user.docId)}">رابط الصورة</label>
        <input id="photo-${esc(user.docId)}" type="url" class="photo-url-input" data-id="${esc(user.docId)}" value="${esc(photo)}" placeholder="https://example.com/photo.jpg">
      </div>
      <div class="row-actions">
        <button class="btn primary sm" type="button" data-action="setPhoto" data-id="${esc(user.docId)}">حفظ</button>
        ${photo ? `<button class="btn danger sm" type="button" data-action="removePhoto" data-id="${esc(user.docId)}">حذف</button>` : ""}
      </div>
    </div>
  </article>`;
}

function workPhotosView() {
  const pros = proUsers();
  const totalPhotos = pros.reduce((sum, user) => sum + (user.workPhotos?.length || 0), 0);
  return `
    <section class="panel intro-panel">
      <div><h2>صور الأعمال</h2><p class="muted">${pros.filter(user => user.workPhotos?.length).length} حرفي لديهم صور أعمال، بإجمالي ${totalPhotos} صورة.</p></div>
    </section>
    <section class="photo-grid">${pros.length ? pros.map(workPhotoCard).join("") : emptyState("users", "لا يوجد حرفيون")}</section>`;
}

function workPhotoCard(user) {
  const name = displayName(user);
  const photos = Array.isArray(user.workPhotos) ? user.workPhotos : [];
  const photo = safeImageUrl(user.photoURL);
  return `<article class="card photo-card">
    <div class="photo-card-head">
      <span class="avatar">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : esc(name.charAt(0) || "م")}</span>
      <div class="photo-card-info"><strong>${esc(name)}</strong><span class="muted small">${esc(user.job || "")} · ${photos.length} صورة</span></div>
    </div>
    <div class="workphoto-list">${photos.length ? photos.map((url, index) => `
      <div class="workphoto-item">
        <img src="${esc(url)}" alt="" loading="lazy">
        <span class="workphoto-url" dir="ltr">${esc(url)}</span>
        <button class="btn danger sm" type="button" data-action="removeWorkPhoto" data-id="${esc(user.docId)}" data-value="${index}" aria-label="حذف الصورة">${icon("close")}</button>
      </div>`).join("") : `<span class="muted small">لا توجد صور أعمال بعد.</span>`}</div>
    <div class="photo-card-body">
      <div class="field">
        <label class="sr-only" for="workphoto-${esc(user.docId)}">رابط صورة العمل</label>
        <input id="workphoto-${esc(user.docId)}" type="url" class="workphoto-input" data-id="${esc(user.docId)}" placeholder="https://example.com/work.jpg">
      </div>
      <button class="btn primary sm" type="button" data-action="addWorkPhoto" data-id="${esc(user.docId)}">إضافة صورة</button>
    </div>
  </article>`;
}

function blacklistView() {
  if (!state.blacklist.length) {
    return `<section class="panel">${emptyState("shield", "قائمة الحظر فارغة", "لن يظهر هنا إلا الحساب الذي يتم إيقافه من صفحة الحسابات.")}</section>`;
  }
  return `<section class="panel">
    <div class="table-wrap">
      <table class="admin-table">
        <thead><tr><th>الحساب</th><th>اسم المستخدم</th><th>السبب</th><th>تاريخ الإيقاف</th><th>إجراءات</th></tr></thead>
        <tbody>${state.blacklist.map(item => `
          <tr>
            <td data-label="الحساب"><strong>${esc(displayName(item))}</strong></td>
            <td data-label="اسم المستخدم">${esc(item.username || "—")}</td>
            <td data-label="السبب">${esc(item.reason || "—")}</td>
            <td data-label="تاريخ الإيقاف">${esc(formatDate(item.blacklistedAt || item.createdAt))}</td>
            <td data-label="إجراءات"><div class="row-actions">
              <button class="btn ghost sm" type="button" data-action="showUser" data-id="${esc(item.docId)}">عرض</button>
              <button class="btn green sm" type="button" data-action="restore" data-id="${esc(item.docId)}">استرجاع</button>
            </div></td>
          </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>`;
}

function maintenanceView() {
  const report = state.maintenance;
  return `
    <section class="panel intro-panel">
      <div>
        <span class="eyebrow">ترحيل آمن دون حذف</span>
        <h2>ربط الطلبات القديمة بالحسابات</h2>
        <p class="muted">الطلبات القديمة لا تحتوي على معرفات Firebase، لذلك لا يمكن للحرفي قراءتها بعد تطبيق القواعد الجديدة. هذه الأداة تضيف فقط الحقول الناقصة <code>proUid</code> و<code>proDocId</code> و<code>clientUid</code>، ولا تحذف أي طلب أو حساب.</p>
      </div>
      <button class="btn primary" type="button" data-action="repairRequests" ${state.busy ? "disabled" : ""}>
        ${icon("tools")}<span>${state.busy ? "جارٍ الفحص…" : "فحص وإصلاح الطلبات"}</span>
      </button>
    </section>
    ${report ? `<section class="report-grid">
      ${statCard("database", "إجمالي الطلبات", report.total)}
      ${statCard("check", "طلبات تم تحديثها", report.updated, "success")}
      ${statCard("wrench", "طلبات ارتبطت بحرفي", report.linkedPros)}
      ${statCard("users", "طلبات ارتبطت بزبون", report.linkedClients)}
      ${statCard("clock", "مرتبطة مسبقاً", report.alreadySecure)}
      ${statCard("ban", "بدون حرفي مطابق", report.unlinkedPros, "warn")}
      ${statCard("ban", "بدون زبون مطابق", report.unlinkedClients, "warn")}
    </section>` : ""}
    <section class="panel">
      <h2>ملاحظات مهمة</h2>
      <ul class="plain-list">
        <li>حسابات الزبناء القديمة كانت محلية فقط على المتصفح. لا يمكن للإدارة إنشاء ارتباط لها إلا بعد أن يقوم الزبون بتأمين حسابه من داخل التطبيق.</li>
        <li>الطلبات التي تعذر ربطها بحرفي ستبقى محفوظة في Firestore، لكنها لن تظهر داخل التطبيق حتى تتم مطابقة معرف الحرفي.</li>
        <li>بعد الترحيل، يمكن للحرفي فتح صفحة الطلبات ورؤية طلباته الجديدة فقط وفق قواعد الأمان المنشورة.</li>
      </ul>
    </section>`;
}

function settingsView() {
  return `<section class="panel settings-panel">
    <div class="panel-head">
      <div><h2>بيانات دخول المدير</h2><p class="muted small">البريد الحالي: <strong dir="ltr">${esc(state.admin?.email || "")}</strong></p></div>
    </div>
    <form id="admin-settings-form" class="form">
      <div class="field">
        <label for="settings-login">البريد الإلكتروني أو اسم المستخدم الجديد</label>
        <input id="settings-login" name="newLogin" value="${esc(state.admin?.email || "")}" autocomplete="username" autocapitalize="none" required>
        <span class="field-hint">إذا لم تكتب <code>@</code> فسيتم استخدام النطاق <code>@mallem.com</code>.</span>
      </div>
      <div class="field">
        <label for="settings-current">كلمة المرور الحالية</label>
        <input id="settings-current" name="currentPassword" type="password" autocomplete="current-password" required>
      </div>
      <div class="grid two">
        <div class="field">
          <label for="settings-new">كلمة المرور الجديدة</label>
          <input id="settings-new" name="newPassword" type="password" autocomplete="new-password" minlength="8" placeholder="اتركها فارغة لعدم التغيير">
        </div>
        <div class="field">
          <label for="settings-confirm">تأكيد كلمة المرور</label>
          <input id="settings-confirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="8">
        </div>
      </div>
      <div class="callout">
        ${icon("shield")}
        <p>تغيير البريد أو كلمة المرور لا يغيّر صلاحية الإدارة. الصلاحية مرتبطة بمعرّف الحساب في Firebase، ويجب إدارتها من Firebase Console.</p>
      </div>
      <button class="btn primary" type="submit" ${state.busy ? "disabled" : ""}>${state.busy ? "جارٍ الحفظ…" : "حفظ التغييرات"}</button>
    </form>
  </section>`;
}

function emptyState(iconName, title, text = "") {
  return `<div class="empty">
    ${icon(iconName)}
    <strong>${esc(title)}</strong>
    ${text ? `<span>${esc(text)}</span>` : ""}
  </div>`;
}

function filteredUsersForView() {
  let users = proUsers();
  if (state.view === "new") users = users.slice(0, 50);
  if (state.view === "pending") users = users.filter(user => user.verificationStatus === "pending");
  if (state.view === "verified") users = users.filter(user => user.verified === true);
  const query = state.search.trim().toLowerCase();
  if (query) {
    users = users.filter(user =>
      `${displayName(user)} ${user.username || ""} ${user.job || ""} ${user.city || ""}`.toLowerCase().includes(query)
    );
  }
  return users;
}

function renderUsersTable() {
  const host = document.getElementById("users-table-host");
  if (!host) return;
  const users = filteredUsersForView();
  host.innerHTML = usersTable(users);
  const count = document.getElementById("users-count");
  if (count) count.textContent = `${users.length} حساب`;
}

/* --------------------------------------------------------------------------
   User details and rating modals
   -------------------------------------------------------------------------- */
function findUserByDocId(docId) {
  return state.users.find(user => user.docId === docId) || null;
}

function findUserByUid(uid) {
  if (!uid) return null;
  return state.users.find(user => user.uid === uid || user.docId === uid) || null;
}

function findBlacklistEntryForUser(user) {
  if (!user) return null;
  return state.blacklist.find(item =>
    item.docId === user.docId ||
    (user.uid && (item.uid === user.uid || item.docId === user.uid))
  ) || null;
}

function openUserModal(docId) {
  const user = findUserByDocId(docId) || state.blacklist.find(item => item.docId === docId);
  if (!user) return fail("الحساب غير موجود.");
  state.modalUser = user;
  render();
  return true;
}

function renderUserModal() {
  const user = state.modalUser;
  if (!user) return;
  const photo = safeImageUrl(user.photoURL);
  const name = displayName(user);
  const phone = String(user.phone || "");
  const whatsapp = String(user.whatsapp || user.phone || "");
  const blacklistEntry = findBlacklistEntryForUser(user);
  const blocked = user.status === "blocked" || Boolean(blacklistEntry) || Boolean(user.reason);
  const moderationActions = [];

  if (user.verificationStatus === "pending") {
    moderationActions.push(`<button class="btn green" type="button" data-action="approve" data-id="${esc(user.docId)}">توثيق الحساب</button>`);
    moderationActions.push(`<button class="btn warn" type="button" data-action="reject" data-id="${esc(user.docId)}">رفض التوثيق</button>`);
  }
  if (user.verified) {
    moderationActions.push(`<button class="btn warn" type="button" data-action="revoke" data-id="${esc(user.docId)}">إلغاء التوثيق</button>`);
  }
  if (blocked) {
    if (blacklistEntry) {
      moderationActions.push(`<button class="btn green" type="button" data-action="restore" data-id="${esc(blacklistEntry.docId)}">استرجاع الحساب</button>`);
    }
  } else {
    moderationActions.push(`<button class="btn danger solid" type="button" data-action="remove" data-id="${esc(user.docId)}">حظر الحساب</button>`);
  }

  const div = document.createElement("div");
  div.className = "modal-overlay";
  div.id = "modal";
  div.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
    <div class="modal-head">
      <div class="pro-head">
        <span class="avatar">${photo ? `<img src="${esc(photo)}" alt="">` : esc(name.charAt(0) || "م")}</span>
        <div>
          <h2 id="user-modal-title">${esc(name)}</h2>
          <div class="meta-row">${statusBadge(user)}</div>
        </div>
      </div>
      <button class="icon-btn" type="button" data-action="closeModal" aria-label="إغلاق">${icon("close")}</button>
    </div>
    <div class="modal-body">
      <div class="field-group">
        <div class="field"><span>الاسم الكامل</span><strong>${esc(user.fullName || "—")}</strong></div>
        <div class="field"><span>اسم المستخدم</span><strong dir="ltr">${esc(user.username || "—")}</strong></div>
        <div class="field"><span>الهاتف</span><strong>${telHref(phone) ? `<a href="${esc(telHref(phone))}" dir="ltr">${esc(phone)}</a>` : "—"}</strong></div>
        <div class="field"><span>واتساب</span><strong>${whatsappHref(whatsapp) ? `<a href="${esc(whatsappHref(whatsapp))}" target="_blank" rel="noopener" dir="ltr">${esc(whatsapp)}</a>` : "—"}</strong></div>
        <div class="field"><span>الحرفة</span><strong>${esc(user.job || "—")}</strong></div>
        <div class="field"><span>المدينة</span><strong>${esc(user.city || "—")}</strong></div>
        <div class="field"><span>العنوان</span><strong>${esc(user.address || "—")}</strong></div>
        <div class="field"><span>الدبلوم المهني</span><strong>${user.hasDiploma ? "نعم" : "لا"}</strong></div>
        <div class="field"><span>التقييم</span><strong>${user.rating ? `${esc(user.rating)} / 5` : "جديد"}</strong></div>
        <div class="field"><span>تاريخ التسجيل</span><strong>${esc(formatDate(user.createdAt))}</strong></div>
        <div class="field"><span>معرّف الحساب</span><strong dir="ltr" class="mono">${esc(user.uid || user.docId || "—")}</strong></div>
        ${user.reason ? `<div class="field"><span>سبب الحظر</span><strong class="text-danger">${esc(user.reason)}</strong></div>` : ""}
        ${user.blacklistedAt ? `<div class="field"><span>تاريخ الحظر</span><strong>${esc(formatDate(user.blacklistedAt))}</strong></div>` : ""}
      </div>
      ${user.workPhotos?.length ? `<div class="gallery-section">
        <span class="gallery-label">صور الأعمال (${user.workPhotos.length})</span>
        <div class="gallery-thumbs">${user.workPhotos.map(url => `<a href="${esc(url)}" target="_blank" rel="noopener"><img class="gallery-thumb" src="${esc(url)}" alt="" loading="lazy"></a>`).join("")}</div>
      </div>` : ""}
    </div>
    <div class="modal-foot">
      <div class="row-actions">
        <button class="btn ghost" type="button" data-action="rateUser" data-id="${esc(user.docId)}">تقييم الحرفي</button>
        ${moderationActions.join("")}
      </div>
    </div>
  </div>`;
  document.body.appendChild(div);
  div.addEventListener("click", (event) => {
    if (event.target === div) {
      state.modalUser = null;
      render();
    }
  });
}

function renderRatingModal(docId, current) {
  document.getElementById("rating-modal")?.remove();
  const div = document.createElement("div");
  div.className = "modal-overlay";
  div.id = "rating-modal";
  div.innerHTML = `<div class="modal rating-modal" role="dialog" aria-modal="true" aria-label="تقييم الحرفي">
    <div class="modal-head">
      <h2>تقييم الحرفي</h2>
      <button class="icon-btn" type="button" data-action="closeRatingModal" aria-label="إغلاق">${icon("close")}</button>
    </div>
    <div class="modal-body rating-body">
      <p class="muted">اختر عدد النجوم من 1 إلى 5.</p>
      <div class="rating-stars" dir="ltr">
        ${[1, 2, 3, 4, 5].map(value => `<button class="rating-star ${value <= current ? "active" : ""}" type="button" data-action="setRating" data-id="${esc(docId)}" data-value="${value}" aria-label="${value} نجوم">★</button>`).join("")}
      </div>
      <p class="muted small">${current ? `${current} من 5` : "لم يتم التقييم بعد"}</p>
    </div>
  </div>`;
  document.body.appendChild(div);
  div.addEventListener("click", (event) => {
    if (event.target === div) div.remove();
  });
}

function rateUser(docId) {
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  const current = Math.max(0, Math.min(5, parseInt(user.rating, 10) || 0));
  renderRatingModal(docId, current);
  return true;
}

async function setRating(docId, value) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  const rating = Math.min(5, Math.max(1, parseInt(value, 10) || 0));
  state.busy = true;
  try {
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, docId), {
      rating,
      updatedAt: fb.serverTimestamp()
    });
    user.rating = rating;
    if (state.modalUser?.docId === docId) state.modalUser = { ...user };
    await recordAudit("rating.set", "user", user.uid || docId, `${displayName(user)} — ${rating}/5`);
    document.getElementById("rating-modal")?.remove();
    toast(`تم تقييم ${displayName(user)} بـ ${rating} من 5.`);
    render();
    return true;
  } catch (error) {
    return showError("تعذر تحديث التقييم.", error);
  } finally {
    state.busy = false;
  }
}

/* --------------------------------------------------------------------------
   Verification, media and moderation
   -------------------------------------------------------------------------- */
async function setVerification(docId, approved) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  state.busy = true;
  try {
    const updates = {
      verified: approved,
      verificationStatus: approved ? "verified" : "rejected",
      updatedAt: fb.serverTimestamp()
    };
    if (!approved) updates.accreditationLevel = "";
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, docId), updates);

    const dossier = state.verifications.find(item =>
      (user.uid && (item.uid === user.uid || item.docId === user.uid)) ||
      item.docId === docId
    );
    if (dossier) {
      const dossierUpdate = {
        status: approved ? "approved" : "rejected",
        reviewedAt: new Date().toISOString(),
        reviewedBy: state.admin?.uid || "",
        updatedAt: fb.serverTimestamp()
      };
      await fb.updateDoc(fb.doc(db, VERIFICATIONS_COLLECTION, dossier.docId), dossierUpdate)
        .catch(error => console.warn("Could not update the verification dossier status.", error));
      dossier.status = dossierUpdate.status;
    }

    user.verified = approved;
    user.verificationStatus = updates.verificationStatus;
    if (!approved) user.accreditationLevel = "";
    if (state.modalUser?.docId === docId) state.modalUser = { ...user };
    await recordAudit(
      approved ? "verification.approve" : "verification.reject",
      "user",
      user.uid || docId,
      `${displayName(user)} — ${approved ? "اعتماد" : "رفض"} التوثيق`
    );
    toast(approved ? "تم توثيق الحساب." : "تم رفض التوثيق.");
    render();
    return true;
  } catch (error) {
    return showError(approved ? "تعذر توثيق الحساب." : "تعذر رفض التوثيق.", error);
  } finally {
    state.busy = false;
  }
}

async function moderateReview(docId, status) {
  if (state.busy) return false;
  const review = state.reviews.find(item => item.docId === docId);
  if (!review) return fail("التقييم غير موجود.");
  if (!["published", "rejected"].includes(status)) return fail("حالة التقييم غير صالحة.");
  state.busy = true;
  try {
    const updates = {
      status,
      adminNote: status === "rejected" ? "رُفض بعد المراجعة الإدارية." : "",
      moderatedAt: new Date().toISOString(),
      moderatedBy: state.admin?.uid || "",
      updatedAt: fb.serverTimestamp()
    };
    await fb.updateDoc(fb.doc(db, REVIEWS_COLLECTION, docId), updates);
    review.status = status;
    await recordAudit(
      status === "published" ? "review.publish" : "review.reject",
      "review",
      docId,
      `تقييم ${review.rating} نجوم للطلب ${review.requestId || docId}`
    );
    if (review.requestId && review.proUid) {
      await adminNotify(
        review.proUid,
        "review_moderated",
        review.requestId,
        status === "published" ? "تم نشر تقييم" : "تم حجب تقييم",
        status === "published"
          ? "اعتمدت الإدارة تقييماً جديداً على خدمتك."
          : "لم يُعتمد تقييم جديد على خدمتك بعد المراجعة."
      );
    }
    toast(status === "published" ? "تم اعتماد التقييم ونشره." : "تم رفض التقييم.");
    render();
    return true;
  } catch (error) {
    return showError("تعذر مراجعة التقييم.", error);
  } finally {
    state.busy = false;
  }
}

async function resolveReport(docId, status) {
  if (state.busy) return false;
  const report = state.reports.find(item => item.docId === docId);
  if (!report) return fail("البلاغ غير موجود.");
  if (!["resolved", "rejected", "reviewing"].includes(status)) return fail("حالة البلاغ غير صالحة.");
  const input = Array.from(document.querySelectorAll("[name^='reportResolution:']"))
    .find(item => item.name === `reportResolution:${docId}`);
  const resolution = String(input?.value || "").trim();
  if (status !== "reviewing" && resolution.length < 3) {
    return fail("اكتب قرار المعالجة قبل إغلاق البلاغ.");
  }
  if (resolution.length > 2000) return fail("قرار المعالجة طويل جداً.");
  state.busy = true;
  try {
    const updates = {
      status,
      resolution: resolution.slice(0, 2000),
      handledBy: state.admin?.uid || "",
      resolvedAt: new Date().toISOString(),
      updatedAt: fb.serverTimestamp()
    };
    await fb.updateDoc(fb.doc(db, REPORTS_COLLECTION, docId), updates);
    report.status = status;
    report.resolution = updates.resolution;
    await recordAudit(
      `report.${status}`,
      "report",
      docId,
      `${report.kind === "complaint" ? "شكوى" : "بلاغ"} — ${report.reason || "بدون سبب"}`
    );
    if (report.requestId && report.reporterUid) {
      await adminNotify(
        report.reporterUid,
        "report_resolved",
        report.requestId,
        "تمت معالجة بلاغك",
        resolution || "راجعت الإدارة البلاغ واتخذت الإجراء المناسب."
      );
    }
    toast(status === "resolved" ? "تم إغلاق البلاغ كمعالج." : status === "rejected" ? "تم رفض البلاغ." : "تم تحويل البلاغ قيد المعالجة.");
    render();
    return true;
  } catch (error) {
    return showError("تعذر تحديث البلاغ.", error);
  } finally {
    state.busy = false;
  }
}

function mediaInput(className, docId) {
  return Array.from(document.querySelectorAll(`.${className}`)).find(input => input.dataset.id === docId) || null;
}

async function setPhoto(docId, photoURL) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  const normalized = photoURL ? safeImageUrl(photoURL) : "";
  if (photoURL && !normalized) return fail("رابط الصورة غير صالح. استعمل رابطاً يبدأ بـ http أو https.");

  state.busy = true;
  try {
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, docId), {
      photoURL: normalized,
      photoPublicId: "",
      updatedAt: fb.serverTimestamp()
    });
    user.photoURL = normalized;
    user.photoPublicId = "";
    if (state.modalUser?.docId === docId) state.modalUser = { ...user };
    toast(normalized ? `تم حفظ صورة ${displayName(user)}.` : `تمت إزالة صورة ${displayName(user)}.`);
    render();
    return true;
  } catch (error) {
    return showError("تعذر حفظ الصورة.", error);
  } finally {
    state.busy = false;
  }
}

async function addWorkPhoto(docId, url) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  const normalized = safeImageUrl(url);
  if (!normalized) return fail("رابط صورة العمل غير صالح. استعمل رابطاً يبدأ بـ http أو https.");
  const current = Array.isArray(user.workPhotos) ? user.workPhotos : [];
  if (current.length >= 20) return fail("تم بلوغ الحد الأقصى لصور الأعمال (20 صورة).");
  if (current.includes(normalized)) return fail("هذه الصورة مضافة بالفعل.");

  state.busy = true;
  try {
    const workPhotos = [...current, normalized];
    const workPhotoPublicIds = [...alignedWorkPhotoIds(user), ""].slice(0, workPhotos.length);
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, docId), {
      workPhotos,
      workPhotoPublicIds,
      updatedAt: fb.serverTimestamp()
    });
    user.workPhotos = workPhotos;
    user.workPhotoPublicIds = workPhotoPublicIds;
    if (state.modalUser?.docId === docId) state.modalUser = { ...user };
    toast(`تمت إضافة صورة عمل لـ ${displayName(user)}.`);
    render();
    return true;
  } catch (error) {
    return showError("تعذر إضافة صورة العمل.", error);
  } finally {
    state.busy = false;
  }
}

async function removeWorkPhoto(docId, index) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  const current = Array.isArray(user.workPhotos) ? user.workPhotos : [];
  const position = parseInt(index, 10);
  if (!Number.isInteger(position) || position < 0 || position >= current.length) {
    return fail("الصورة غير موجودة.");
  }
  state.busy = true;
  try {
    const workPhotos = current.filter((_, itemIndex) => itemIndex !== position);
    const workPhotoPublicIds = alignedWorkPhotoIds(user)
      .filter((_, itemIndex) => itemIndex !== position);
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, docId), {
      workPhotos,
      workPhotoPublicIds,
      updatedAt: fb.serverTimestamp()
    });
    user.workPhotos = workPhotos;
    user.workPhotoPublicIds = workPhotoPublicIds;
    if (state.modalUser?.docId === docId) state.modalUser = { ...user };
    toast(`تم حذف صورة عمل من ${displayName(user)}.`);
    render();
    return true;
  } catch (error) {
    return showError("تعذر حذف صورة العمل.", error);
  } finally {
    state.busy = false;
  }
}

async function removeUser(docId) {
  if (state.busy) return false;
  const user = findUserByDocId(docId);
  if (!user) return fail("الحساب غير موجود.");
  if (user.status === "blocked") return fail("الحساب محظور بالفعل.");

  const reason = window.prompt("سبب الحظر:", "مخالفة قواعد المنصة");
  if (reason === null) return false;
  const cleanReason = String(reason).trim().slice(0, 500);
  if (cleanReason.length < 3) return fail("يرجى إدخال سبب واضح للحظر.");

  state.busy = true;
  try {
    const blacklistedAt = new Date().toISOString();
    const batch = fb.writeBatch(db);
    batch.update(fb.doc(db, USERS_COLLECTION, docId), {
      status: "blocked",
      reason: cleanReason,
      blacklistedAt,
      serverBlacklistedAt: fb.serverTimestamp(),
      updatedAt: fb.serverTimestamp()
    });

    const blacklistRef = user.uid
      ? fb.doc(db, BLACKLIST_COLLECTION, user.uid)
      : fb.doc(fb.collection(db, BLACKLIST_COLLECTION));
    batch.set(blacklistRef, {
      uid: user.uid || null,
      id: user.id || docId,
      proDocId: user.docId || docId,
      role: user.role || "pro",
      username: user.username || "",
      fullName: user.fullName || "",
      phone: user.phone || "",
      whatsapp: user.whatsapp || "",
      city: user.city || "",
      job: user.job || "",
      address: user.address || "",
      photoURL: user.photoURL || "",
      photoPublicId: user.photoPublicId || "",
      workPhotos: user.workPhotos || [],
      workPhotoPublicIds: user.workPhotoPublicIds || [],
      rating: user.rating || "",
      hasDiploma: Boolean(user.hasDiploma),
      verificationStatus: user.verificationStatus || "none",
      verified: Boolean(user.verified),
      createdAt: user.createdAt || "",
      reason: cleanReason,
      blacklistedAt,
      serverBlacklistedAt: fb.serverTimestamp(),
      blockedBy: state.admin?.uid || ""
    });
    await batch.commit();

    // The profile is intentionally kept (status = blocked). Keeping it means
    // user data is preserved and a blocked account cannot re-create a profile.
    user.status = "blocked";
    user.reason = cleanReason;
    user.blacklistedAt = blacklistedAt;
    state.modalUser = null;
    await recordAudit("user.block", "user", user.uid || docId, cleanReason);
    toast("تم إيقاف الحساب وإضافته إلى قائمة الحظر دون حذف بياناته.");
    await loadData();
    return true;
  } catch (error) {
    return showError("تعذر حظر الحساب.", error);
  } finally {
    state.busy = false;
  }
}

async function restoreUser(blacklistDocId) {
  if (state.busy) return false;
  const entry = state.blacklist.find(item => item.docId === blacklistDocId);
  if (!entry) return fail("الحساب غير موجود في قائمة الحظر.");

  const existingUser = state.users.find(user =>
    (entry.uid && (user.uid === entry.uid || user.docId === entry.uid)) ||
    user.docId === entry.proDocId ||
    user.docId === entry.docId
  ) || null;

  state.busy = true;
  try {
    const batch = fb.writeBatch(db);
    if (existingUser) {
      batch.update(fb.doc(db, USERS_COLLECTION, existingUser.docId), {
        status: "active",
        reason: fb.deleteField(),
        blacklistedAt: fb.deleteField(),
        serverBlacklistedAt: fb.deleteField(),
        updatedAt: fb.serverTimestamp()
      });
    } else {
      const profile = {
        uid: entry.uid || "",
        id: entry.id || "",
        role: entry.role || "pro",
        username: entry.username || "",
        usernameLower: String(entry.username || "").trim().toLowerCase(),
        fullName: entry.fullName || "",
        phone: entry.phone || "",
        whatsapp: entry.whatsapp || "",
        city: entry.city || "",
        job: entry.job || "",
        address: entry.address || "",
        photoURL: entry.photoURL || "",
        photoPublicId: entry.photoPublicId || "",
        workPhotos: entry.workPhotos || [],
        workPhotoPublicIds: entry.workPhotoPublicIds || [],
        rating: entry.rating || "جديد",
        hasDiploma: Boolean(entry.hasDiploma),
        verificationStatus: entry.verificationStatus || "none",
        verified: Boolean(entry.verified),
        createdAt: entry.createdAt || new Date().toISOString(),
        status: "active",
        restoredAt: new Date().toISOString(),
        updatedAt: fb.serverTimestamp()
      };
      const targetRef = entry.uid
        ? fb.doc(db, USERS_COLLECTION, entry.uid)
        : fb.doc(fb.collection(db, USERS_COLLECTION));
      batch.set(targetRef, profile);
    }
    batch.delete(fb.doc(db, BLACKLIST_COLLECTION, blacklistDocId));
    await batch.commit();

    state.modalUser = null;
    await recordAudit("user.restore", "user", entry.uid || blacklistDocId, displayName(entry));
    toast("تم استرجاع الحساب مع الحفاظ على بياناته.");
    await loadData();
    return true;
  } catch (error) {
    return showError("تعذر استرجاع الحساب.", error);
  } finally {
    state.busy = false;
  }
}

/* --------------------------------------------------------------------------
   Legacy request repair (adds fields only)
   -------------------------------------------------------------------------- */
async function repairRequests() {
  if (state.busy || !state.authed) return false;
  if (!window.confirm("سيتم فحص الطلبات وإضافة معرفات Firebase الناقصة فقط. لن يتم حذف أي طلب أو حساب. هل تريد المتابعة؟")) {
    return false;
  }

  state.busy = true;
  state.maintenance = null;
  render();
  try {
    const [usersSnapshot, requestsSnapshot] = await Promise.all([
      fb.getDocs(fb.collection(db, USERS_COLLECTION)),
      fb.getDocs(fb.collection(db, REQUESTS_COLLECTION))
    ]);

    const accounts = usersSnapshot.docs
      .map(item => normalizeUser({ ...item.data(), docId: item.id, id: item.data().id || item.id }))
      .filter(Boolean);
    const byUid = new Map();
    const byDocId = new Map();
    const byId = new Map();
    for (const account of accounts) {
      if (account.uid) byUid.set(account.uid, account);
      byDocId.set(account.docId, account);
      if (account.id) byId.set(account.id, account);
    }

    const report = {
      total: requestsSnapshot.size,
      updated: 0,
      linkedPros: 0,
      linkedClients: 0,
      alreadySecure: 0,
      unlinkedPros: 0,
      unlinkedClients: 0,
      failed: 0
    };

    for (const requestDoc of requestsSnapshot.docs) {
      const data = requestDoc.data();
      let updates = {};
      try {
        const pro =
          (data.proUid && byUid.get(data.proUid)) ||
          (data.proDocId && byDocId.get(data.proDocId)) ||
          (data.proId && byId.get(data.proId)) ||
          null;
        const linkedPro = pro && pro.role === "pro" && pro.uid ? pro : null;
        if (linkedPro) {
          report.linkedPros += 1;
          if (!data.proUid) updates.proUid = linkedPro.uid;
          if (!data.proDocId) updates.proDocId = linkedPro.docId;
          if (!data.proId) updates.proId = linkedPro.id || linkedPro.docId;
          if (!data.job) updates.job = linkedPro.job || "";
        } else {
          report.unlinkedPros += 1;
        }

        const client =
          (data.clientUid && byUid.get(data.clientUid)) ||
          (data.clientId && byId.get(data.clientId)) ||
          (data.clientId && byUid.get(data.clientId)) ||
          (data.clientId && byDocId.get(data.clientId)) ||
          null;
        if (client && client.uid) {
          report.linkedClients += 1;
          if (!data.clientUid) updates.clientUid = client.uid;
          if (!data.clientId) updates.clientId = client.id || client.uid;
          if (!data.clientName && client.fullName) updates.clientName = client.fullName;
          if (!data.clientPhone && client.phone) updates.clientPhone = client.phone;
          if (!data.city && client.city) updates.city = client.city;
        } else {
          report.unlinkedClients += 1;
        }

        if (data.proUid && data.proDocId && data.clientUid) {
          report.alreadySecure += 1;
        }

        // Legacy requests predate the current schema. Fill safe defaults so the
        // request can be displayed and moved through the new status machine.
        if (!["new", "quoted", "accepted", "declined", "completed", "cancelled"].includes(data.status)) {
          updates.status = "new";
        }
        if (!data.description || typeof data.description !== "string" || data.description.length < 5) {
          updates.description = `طلب خدمة قديم أُنشئ قبل تحديث المنصة. الحرفة: ${data.job || linkedPro?.job || "غير محددة"}`.slice(0, 2000);
        }
        if (typeof data.address !== "string" || !data.address) {
          updates.address = typeof data.city === "string" && data.city
            ? data.city.slice(0, 200)
            : "غير محدد";
        }
        if (typeof data.preferredDate !== "string") updates.preferredDate = "";
        if (!Array.isArray(data.photos)) updates.photos = [];
        if (typeof data.createdAt !== "string" || !data.createdAt) {
          updates.createdAt = new Date().toISOString();
        }

        if (Object.keys(updates).length) {
          updates.updatedAt = fb.serverTimestamp();
          await fb.updateDoc(fb.doc(db, REQUESTS_COLLECTION, requestDoc.id), updates);
          report.updated += 1;
        }
      } catch (error) {
        report.failed += 1;
        console.error(`Could not repair request ${requestDoc.id}.`, error);
      }
    }

    state.maintenance = report;
    await recordAudit(
      "requests.repair",
      "collection",
      REQUESTS_COLLECTION,
      `تم تحديث ${report.updated} من أصل ${report.total} طلباً`
    );
    toast(`اكتمل الفحص: تم تحديث ${report.updated} طلباً من أصل ${report.total}.`);
    render();
    return true;
  } catch (error) {
    return showError("تعذر قراءة الطلبات لتنفيذ الصيانة.", error);
  } finally {
    state.busy = false;
    render();
  }
}

/* --------------------------------------------------------------------------
   Administrator login settings
   -------------------------------------------------------------------------- */
async function saveSettings() {
  if (state.busy) return false;
  const form = document.querySelector("#admin-settings-form");
  if (!form) return false;

  const newLogin = form.querySelector("input[name='newLogin']")?.value.trim() || "";
  const currentPassword = form.querySelector("input[name='currentPassword']")?.value || "";
  const newPassword = form.querySelector("input[name='newPassword']")?.value || "";
  const confirmPassword = form.querySelector("input[name='confirmPassword']")?.value || "";
  const currentEmail = auth?.currentUser?.email || "";

  if (!newLogin || !currentPassword) return fail("أدخل البريد الجديد وكلمة المرور الحالية.");
  if (newPassword) {
    if (newPassword.length < 8) return fail("كلمة المرور الجديدة يجب أن تحتوي على 8 أحرف على الأقل.");
    if (newPassword !== confirmPassword) return fail("كلمة المرور الجديدة وتأكيدها غير متطابقين.");
  }

  const newEmail = adminEmailFromLogin(newLogin);
  if (!newEmail) return fail("البريد الإلكتروني غير صالح.");
  if (newEmail === currentEmail.toLowerCase() && !newPassword) {
    return fail("لم يتم إدخال أي تغيير.");
  }

  state.busy = true;
  render();
  try {
    const user = auth.currentUser;
    if (!user) return fail("انتهت الجلسة. أعد تسجيل الدخول.");
    const credential = authFb.EmailAuthProvider.credential(currentEmail, currentPassword);
    await authFb.reauthenticateWithCredential(user, credential);
    if (newEmail !== currentEmail.toLowerCase()) {
      await authFb.updateEmail(user, newEmail);
    }
    if (newPassword) {
      await authFb.updatePassword(user, newPassword);
    }
    state.admin = { uid: user.uid, email: user.email || newEmail };
    toast("تم تحديث بيانات دخول المدير.");
    render();
    return true;
  } catch (error) {
    return showError("تعذر تحديث بيانات الدخول.", error);
  } finally {
    state.busy = false;
  }
}

/* --------------------------------------------------------------------------
   Events
   -------------------------------------------------------------------------- */
document.addEventListener("click", (event) => {
  const actionEl = event.target.closest("[data-action]");

  if (
    window.matchMedia("(max-width: 960px)").matches &&
    !event.target.closest("#admin-sidebar") &&
    !event.target.closest("[data-action='toggleSidebar']")
  ) {
    document.getElementById("admin-sidebar")?.classList.remove("open");
  }

  if (!actionEl) return;
  const { action, id, value } = actionEl.dataset;

  const actions = {
    logout: () => logout(),
    showAdminLogin: () => {
      state.setupRequired = false;
      state.setupStateKnown = true;
      state.authError = "";
      render();
    },
    showSetup: () => {
      state.setupRequired = true;
      state.setupStateKnown = true;
      state.authError = "";
      render();
    },
    view: () => {
      state.view = value;
      state.modalUser = null;
      document.getElementById("admin-sidebar")?.classList.remove("open");
      render();
    },
    refresh: async () => {
      if (state.busy) return false;
      const loaded = await loadData();
      if (loaded) toast("تم تحديث البيانات.");
      return loaded;
    },
    toggleSidebar: () => {
      document.getElementById("admin-sidebar")?.classList.toggle("open");
    },
    approve: () => setVerification(id, true),
    reject: () => setVerification(id, false),
    revoke: () => setVerification(id, false),
    remove: () => removeUser(id),
    restore: () => restoreUser(id),
    showUser: () => openUserModal(id),
    closeModal: () => {
      state.modalUser = null;
      render();
    },
    closeRatingModal: () => document.getElementById("rating-modal")?.remove(),
    rateUser: () => rateUser(id),
    setRating: () => setRating(id, value),
    setPhoto: () => {
      const input = mediaInput("photo-url-input", id);
      return setPhoto(id, input?.value.trim() || "");
    },
    removePhoto: () => setPhoto(id, ""),
    addWorkPhoto: () => {
      const input = mediaInput("workphoto-input", id);
      return addWorkPhoto(id, input?.value.trim() || "");
    },
    removeWorkPhoto: () => removeWorkPhoto(id, value),
    publishReview: () => moderateReview(id, "published"),
    rejectReview: () => moderateReview(id, "rejected"),
    approveDossier: () => setVerification(id, true),
    rejectDossier: () => setVerification(id, false),
    resolveReport: () => resolveReport(id, "resolved"),
    rejectReport: () => resolveReport(id, "rejected"),
    repairRequests: () => repairRequests()
  };

  if (!actions[action]) return;
  const result = actions[action]();
  if (result?.catch) result.catch(error => showError("تعذر تنفيذ العملية.", error));
});

document.addEventListener("input", (event) => {
  if (event.target.name === "search" && state.authed) {
    state.search = event.target.value;
    renderUsersTable();
  }
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (!form?.id) return;
  if (form.id === "admin-login") {
    login();
    return;
  }
  if (form.id === "admin-settings-form") {
    saveSettings();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  document.getElementById("rating-modal")?.remove();
  document.getElementById("admin-sidebar")?.classList.remove("open");
  if (state.modalUser) {
    state.modalUser = null;
    render();
  }
});

init();
