/*
 * Maallem main application.
 *
 * The original vanilla HTML/CSS/JS + Firebase architecture is preserved.
 * Identity is backed by Firebase Authentication. localStorage is only a
 * non-authoritative cache and never proof of authorization.
 */

let db = null;
let auth = null;
let storage = null;
let storageFb = null;
let firebaseReady = false;
let firebaseLoading = null;
let fb = null;
let authFb = null;
let initialAuthPromise = null;
let syncInterval = null;
let pendingRegistrationPassword = "";
let authListenerBound = false;
let publicUploadInProgress = false;

const firebaseConfig = window.MALLEM_FIREBASE_CONFIG;
const USERS_COLLECTION = "users";
const REQUESTS_COLLECTION = "requests";
const BLACKLIST_COLLECTION = "blacklist";
const REVIEWS_COLLECTION = "reviews";
const NOTIFICATIONS_COLLECTION = "notifications";
const REPORTS_COLLECTION = "reports";
const VERIFICATIONS_COLLECTION = "verificationRequests";
const ADMIN_AUDIT_COLLECTION = "adminAudit";
const PENDING_REQUESTS_KEY = "mallem_pending_requests";
const REQUEST_STATUSES = ["new", "quoted", "accepted", "declined", "completed", "cancelled"];

// Cloudinary is used only for public images (profile, portfolio and request
// attachments). The upload preset is unsigned by design and must never be
// used for identity or verification documents.
const CLOUDINARY_CLOUD_NAME = "yprmgj5k";
const CLOUDINARY_UPLOAD_PRESET = "maallem_public_images";
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
const PUBLIC_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PUBLIC_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PUBLIC_IMAGE_MAX_DIMENSION = 1600;
const VERIFICATION_MAX_BYTES = 8 * 1024 * 1024;

const WHATSAPP_DIPLOMA_NUMBER = "212717366507";
const LANG_KEY = "mallem_lang";
const SESSION_CACHE_KEY = "mallem_user";
const LEGACY_CLIENT_KEY = "mallem_client";
const LEGACY_SKIP_MIGRATION_KEY = "mallem_skip_migration";

const RESERVED_USERNAMES = new Set([
  "admin", "administrateur", "administrator", "root", "support",
  "mallem", "system", "moderator", "moderateur"
]);

const LANGUAGES = { ar: "العربية", fr: "Français", en: "English" };

const TRANSLATIONS = {
  welcomeTitle: { ar: "منصة معلم", fr: "Plateforme Mallem", en: "Mallem Platform" },
  welcomeSub: {
    ar: "أنشئ حسابك أو سجّل الدخول للعثور على حرفي موثوق في مدينتك.",
    fr: "Créez votre compte ou connectez-vous pour trouver un artisan de confiance dans votre ville.",
    en: "Create your account or sign in to find a trusted craftsman in your city."
  },
  welcomeEyebrow: {
    ar: "حرفيون موثوقون في كل المغرب",
    fr: "Artisans de confiance au Maroc",
    en: "Trusted craftsmen across Morocco"
  },
  clientLabel: { ar: "زبون", fr: "Client", en: "Client" },
  clientDesc: { ar: "ابحث عن حرفي مناسب", fr: "Trouver un artisan", en: "Find a craftsman" },
  proLabel: { ar: "حرفي", fr: "Artisan", en: "Craftsman" },
  proDesc: { ar: "سجل لحسابك المهني", fr: "Accéder à mon compte", en: "Access my account" },
  clientLoginTitle: { ar: "تسجيل دخول الزبون", fr: "Connexion Client", en: "Client Login" },
  craftsmanGateTitle: { ar: "بوابة الحرفي", fr: "Portail Artisan", en: "Craftsman Portal" },
  craftsmanGateLogin: { ar: "عندي حساب", fr: "J'ai un compte", en: "I have an account" },
  craftsmanGateRegister: { ar: "إنشاء حساب", fr: "Créer un compte", en: "Create account" },
  loginTitle: { ar: "تسجيل دخول الحرفي", fr: "Connexion Artisan", en: "Craftsman Login" },
  loginBtn: { ar: "دخول", fr: "Connexion", en: "Login" },
  registerTitle: { ar: "تسجيل حساب حرفي", fr: "Inscription Artisan", en: "Craftsman Registration" },
  registerClientTitle: { ar: "إنشاء حساب زبون", fr: "Créer un compte client", en: "Create client account" },
  nextBtn: { ar: "متابعة", fr: "Suivant", en: "Next" },
  createBtn: { ar: "إنشاء الحساب", fr: "Créer le compte", en: "Create account" },
  usernameLabel: { ar: "اسم المستخدم", fr: "Nom d'utilisateur", en: "Username" },
  passwordLabel: { ar: "كلمة المرور", fr: "Mot de passe", en: "Password" },
  confirmPasswordLabel: { ar: "تأكيد كلمة المرور", fr: "Confirmer le mot de passe", en: "Confirm password" },
  fullNameLabel: { ar: "الاسم الكامل", fr: "Nom complet", en: "Full name" },
  phoneLabel: { ar: "رقم الهاتف", fr: "Téléphone", en: "Phone" },
  cityLabel: { ar: "المدينة", fr: "Ville", en: "City" },
  whatsappLabel: { ar: "واتساب", fr: "WhatsApp", en: "WhatsApp" },
  jobLabel: { ar: "الحرفة", fr: "Métier", en: "Job" },
  addressLabel: { ar: "العنوان", fr: "Adresse", en: "Address" },
  searchPlaceholder: { ar: "اكتب اسم حرفي أو حرفة...", fr: "Rechercher un artisan...", en: "Search a craftsman..." },
  cityFilterPlaceholder: { ar: "اختر المدينة", fr: "Choisir la ville", en: "Choose city" },
  jobFilterLabel: { ar: "الحرفة", fr: "Métier", en: "Job" },
  allCities: { ar: "كل المدن", fr: "Toutes les villes", en: "All cities" },
  allJobs: { ar: "الكل", fr: "Tous", en: "All" },
  clearBtn: { ar: "مسح", fr: "Effacer", en: "Clear" },
  callBtn: { ar: "اتصال", fr: "Appeler", en: "Call" },
  whatsappBtn: { ar: "واتساب", fr: "WhatsApp", en: "WhatsApp" },
  requestBtn: { ar: "إنشاء طلب", fr: "Demander", en: "Request" },
  viewProfile: { ar: "عرض الملف", fr: "Voir le profil", en: "View profile" },
  navHome: { ar: "الرئيسية", fr: "Accueil", en: "Home" },
  navFav: { ar: "المفضلة", fr: "Favoris", en: "Favorites" },
  navHistory: { ar: "السجل", fr: "Historique", en: "History" },
  navAccount: { ar: "الإعدادات", fr: "Paramètres", en: "Settings" },
  navRequests: { ar: "الطلبات", fr: "Demandes", en: "Requests" },
  navNotes: { ar: "دفتر الملاحظات", fr: "Notes", en: "Notes" },
  settingsTitle: { ar: "الإعدادات", fr: "Paramètres", en: "Settings" },
  accountSection: { ar: "الحساب", fr: "Compte", en: "Account" },
  languageSection: { ar: "اللغة", fr: "Langue", en: "Language" },
  editInfoBtn: { ar: "تعديل المعلومات", fr: "Modifier", en: "Edit info" },
  logoutBtn: { ar: "تسجيل الخروج", fr: "Déconnexion", en: "Logout" },
  deleteBtn: { ar: "حذف الحساب", fr: "Supprimer le compte", en: "Delete account" },
  saveBtn: { ar: "حفظ التعديلات", fr: "Enregistrer les modifications", en: "Save changes" },
  cancelBtn: { ar: "إلغاء", fr: "Annuler", en: "Cancel" },
  requestsTitle: { ar: "الطلبات", fr: "Demandes", en: "Requests" },
  notesTitle: { ar: "دفتر الملاحظات", fr: "Notes", en: "Notes" },
  emptyRequests: { ar: "لا توجد طلبات جديدة حالياً.", fr: "Aucune demande pour le moment.", en: "No requests yet." },
  saveNoteBtn: { ar: "حفظ الملاحظات", fr: "Enregistrer", en: "Save notes" },
  offlineBanner: {
    ar: "لا يوجد اتصال بالإنترنت. سيتم حفظ التغييرات المحلية فقط، وقد تتطلب العمليات الحساسة اتصالاً.",
    fr: "Connexion perdue. Les changements seront limités au stockage local.",
    en: "No connection. Changes are limited to local storage."
  },
  offlineReadOnly: {
    ar: "وضع عدم الاتصال: هذه نسخة محفوظة للقراءة فقط. لا يمكن تنفيذ أي عملية على الحساب أو الخادم حتى استعادة الاتصال وتسجيل الدخول.",
    fr: "Mode hors ligne : copie en lecture seule. Aucune opération de compte ou de serveur n'est possible avant la reconnexion.",
    en: "Offline mode: read-only cached copy. Account and server operations are unavailable until you reconnect."
  },
  offlineActionBlocked: {
    ar: "تتطلب هذه العملية اتصالاً آمناً بالخدمة. تحقق من الإنترنت وحاول مرة أخرى.",
    fr: "Cette opération nécessite une connexion sécurisée au service. Vérifiez votre connexion.",
    en: "This operation needs a secure connection to the service. Check your connection and try again."
  },
  proCard: { ar: "حرفي", fr: "Artisan", en: "Craftsman" },
  unverified: { ar: "غير موثق", fr: "Non vérifié", en: "Unverified" },
  pendingVerif: { ar: "قيد المراجعة", fr: "En attente", en: "Pending" },
  verified: { ar: "موثق", fr: "Vérifié", en: "Verified" },
  noResult: { ar: "لا توجد نتائج", fr: "Aucun résultat", en: "No results" },
  emptyFav: { ar: "لم تتم إضافة أي حرفي إلى المفضلة.", fr: "Aucun favori pour le moment.", en: "No favorites yet." },
  emptyHistory: { ar: "لم تتم مشاهدة أي حرفي من قبل.", fr: "Aucun historique.", en: "No history yet." },
  blockedTitle: { ar: "تم حظر حسابك", fr: "Votre compte a été bloqué", en: "Your account has been blocked" },
  blockedNoReason: { ar: "لم يتم تقديم سبب.", fr: "Aucune raison fournie.", en: "No reason provided." },
  filterToggle: { ar: "بحث وتصفية", fr: "Recherche et filtre", en: "Search & Filter" },
  recoverBtn: { ar: "استرجاع الحساب", fr: "Récupérer le compte", en: "Recover account" },
  blockedUser: { ar: "اسم المستخدم محظور", fr: "Nom d'utilisateur bloqué", en: "Username is blocked" },
  blockedUserSuggest: { ar: "اسم المستخدم محظور، جرب اسم مستخدم آخر", fr: "Nom d'utilisateur bloqué, essayez-en un autre", en: "Username is blocked, try another username" },
  backBtn: { ar: "رجوع", fr: "Retour", en: "Back" },
  searchBtn: { ar: "بحث", fr: "Rechercher", en: "Search" },
  availableTitle: { ar: "حرفيون في مدينتك", fr: "Artisans près de vous", en: "Craftsmen near you" },
  availableSub: { ar: "ابحث بالاسم أو الحرفة أو المدينة وتواصل مع الحرفي مباشرة.", fr: "Recherchez par nom, métier ou ville et contactez l'artisan directement.", en: "Search by name, trade or city and contact the craftsman directly." },
  verifiedLabel: { ar: "موثق", fr: "Vérifié", en: "Verified" },
  traditionalLabel: { ar: "تقليدي", fr: "Traditionnel", en: "Traditional" },
  newRating: { ar: "جديد", fr: "Nouveau", en: "New" },
  recommended: { ar: "موصى به", fr: "Recommandé", en: "Recommended" },
  reviewBtn: { ar: "تقييم وإرسال ملاحظات", fr: "Noter et envoyer un avis", en: "Rate & send feedback" },
  forgotPassword: { ar: "نسيت كلمة المرور؟", fr: "Mot de passe oublié ?", en: "Forgot password?" },
  haveAccount: { ar: "عندي حساب", fr: "J'ai un compte", en: "I have an account" },
  noAccount: { ar: "إنشاء حساب جديد", fr: "Créer un compte", en: "Create account" },
  loginRequired: { ar: "يرجى تسجيل الدخول للمتابعة.", fr: "Veuillez vous connecter pour continuer.", en: "Please sign in to continue." },
  securityNote: { ar: "حسابك محمي عبر Firebase Authentication.", fr: "Votre compte est protégé par Firebase Authentication.", en: "Your account is protected by Firebase Authentication." },
  showDiploma: { ar: "عندي دبلوم مهني وبغيت التحقق", fr: "J'ai un diplôme professionnel à vérifier", en: "I have a professional diploma to verify" },
  diplomaHelp: { ar: "أرسل صورة الدبلوم عبر واتساب ليتم التحقق منها. يجب أن يطابق الاسم الموجود في الدبلوم الاسم المدخل أعلاه.", fr: "Envoyez la photo du diplôme via WhatsApp. Le nom doit correspondre.", en: "Send the diploma photo via WhatsApp. The name must match." },
  sendDiploma: { ar: "إرسال صورة الدبلوم", fr: "Envoyer le diplôme", en: "Send diploma" },
  migrateTitle: { ar: "أمّن حسابك القديم", fr: "Sécurisez votre ancien compte", en: "Secure your old account" },
  migrateSub: {
    ar: "بيانات حسابك القديم محفوظة على هذا الجهاز. أنشئ اسم مستخدم وكلمة مرور لربطها بحساب Firebase آمن، دون فقدان معلوماتك.",
    fr: "Les données de votre ancien compte sont conservées sur cet appareil. Créez un identifiant et un mot de passe pour les relier à un compte Firebase sécurisé, sans perdre vos informations.",
    en: "Your old account data is stored on this device. Create a username and password to link it to a secure Firebase account without losing your information."
  },
  migrateBtn: { ar: "تأمين الحساب", fr: "Sécuriser le compte", en: "Secure account" },
  laterBtn: { ar: "لاحقاً", fr: "Plus tard", en: "Later" },
  loading: { ar: "جارٍ التحميل...", fr: "Chargement...", en: "Loading..." },
  feedbackHelp: { ar: "مساعدة وإرسال ملاحظات", fr: "Aide et commentaires", en: "Help & feedback" },
  accountSecured: { ar: "تم تأمين حسابك بنجاح.", fr: "Votre compte est sécurisé.", en: "Your account is secured." },
  pendingRequestsNote: { ar: "ملاحظاتك الخاصة على الطلب", fr: "Vos notes privées sur la demande", en: "Your private notes on the request" }
};

Object.assign(TRANSLATIONS, {
  navDashboard: { ar: "لوحة الحرفي", fr: "Tableau artisan", en: "Artisan dashboard" },
  navNotifications: { ar: "الإشعارات", fr: "Notifications", en: "Notifications" },
  navReports: { ar: "الشكايات", fr: "Réclamations", en: "Complaints" },
  featuredTitle: { ar: "حرفيون مميزون", fr: "Artisans en vedette", en: "Featured artisans" },
  viewAll: { ar: "عرض الكل", fr: "Tout voir", en: "View all" },
  requestServiceBtn: { ar: "طلب خدمة", fr: "Demander un service", en: "Request service" },
  requestFormTitle: { ar: "طلب خدمة من الحرفي", fr: "Demander un service", en: "Request a service" },
  requestDetails: { ar: "تفاصيل الطلب", fr: "Détails de la demande", en: "Request details" },
  descriptionLabel: { ar: "وصف المشكلة أو الخدمة", fr: "Description du problème", en: "Describe the problem or service" },
  descriptionHint: { ar: "اشرح المشكلة والأعمال المطلوبة بدقة (5 أحرف على الأقل).", fr: "Décrivez précisément les travaux (5 caractères minimum).", en: "Describe the work precisely (at least 5 characters)." },
  preferredDateLabel: { ar: "الموعد المقترح", fr: "Date souhaitée", en: "Preferred date" },
  photosLabel: { ar: "صور توضيحية (اختياري)", fr: "Photos (optionnel)", en: "Photos (optional)" },
  photoUrlsLabel: { ar: "روابط الصور، رابط في كل سطر", fr: "Liens des photos, un par ligne", en: "Photo links, one per line" },
  uploadPhotosLabel: { ar: "أو ارفع صوراً من جهازك", fr: "Ou téléversez des photos", en: "Or upload photos" },
  submitRequest: { ar: "إرسال الطلب", fr: "Envoyer la demande", en: "Send request" },
  requestSuccess: { ar: "تم إرسال الطلب إلى الحرفي.", fr: "Demande envoyée à l'artisan.", en: "Request sent to the artisan." },
  requestQueued: { ar: "تم حفظ الطلب على جهازك وسيُرسل عند استعادة الاتصال.", fr: "Demande enregistrée, elle sera envoyée dès la reconnexion.", en: "Request saved and will be sent when you are back online." },
  noRequests: { ar: "لا توجد طلبات بعد.", fr: "Aucune demande pour le moment.", en: "No requests yet." },
  activeRequests: { ar: "جارية", fr: "En cours", en: "Active" },
  pastRequests: { ar: "السجل", fr: "Historique", en: "History" },
  requestStatus: { ar: "حالة الطلب", fr: "Statut", en: "Status" },
  statusNew: { ar: "جديد", fr: "Nouveau", en: "New" },
  statusQuoted: { ar: "عرض سعر", fr: "Devis reçu", en: "Quoted" },
  statusAccepted: { ar: "مقبول", fr: "Accepté", en: "Accepted" },
  statusDeclined: { ar: "مرفوض", fr: "Refusé", en: "Declined" },
  statusCompleted: { ar: "مكتمل", fr: "Terminé", en: "Completed" },
  statusCancelled: { ar: "ملغى", fr: "Annulé", en: "Cancelled" },
  quoteLabel: { ar: "عرض السعر", fr: "Devis", en: "Quote" },
  quoteAmountLabel: { ar: "المبلغ المقترح (درهم)", fr: "Montant proposé (MAD)", en: "Quoted amount (MAD)" },
  quoteNoteLabel: { ar: "تفاصيل عرض السعر", fr: "Détails du devis", en: "Quote details" },
  sendQuote: { ar: "إرسال عرض السعر", fr: "Envoyer le devis", en: "Send quote" },
  acceptQuote: { ar: "قبول عرض السعر", fr: "Accepter le devis", en: "Accept quote" },
  acceptRequest: { ar: "قبول الطلب", fr: "Accepter", en: "Accept" },
  declineRequest: { ar: "رفض الطلب", fr: "Refuser", en: "Decline" },
  completeRequest: { ar: "تأكيد الإنجاز", fr: "Marquer terminé", en: "Mark completed" },
  cancelRequest: { ar: "إلغاء الطلب", fr: "Annuler la demande", en: "Cancel request" },
  reRequest: { ar: "إعادة الطلب", fr: "Redemander", en: "Request again" },
  reviewRequest: { ar: "تقييم الخدمة", fr: "Noter le service", en: "Review service" },
  complaintBtn: { ar: "تقديم شكوى", fr: "Déposer une réclamation", en: "File a complaint" },
  reportBtn: { ar: "إبلاغ", fr: "Signaler", en: "Report" },
  dashboardTitle: { ar: "لوحة الحرفي", fr: "Tableau de bord artisan", en: "Artisan dashboard" },
  statsOrders: { ar: "الطلبات الواردة", fr: "Demandes reçues", en: "Requests received" },
  statsCompleted: { ar: "طلبات مكتملة", fr: "Terminées", en: "Completed" },
  statsAverage: { ar: "متوسط التقييم", fr: "Note moyenne", en: "Average rating" },
  statsReviews: { ar: "تقييمات منشورة", fr: "Avis publiés", en: "Published reviews" },
  servicesTitle: { ar: "الخدمات والأسعار", fr: "Services et tarifs", en: "Services & prices" },
  addService: { ar: "إضافة خدمة", fr: "Ajouter un service", en: "Add service" },
  serviceTitle: { ar: "اسم الخدمة", fr: "Nom du service", en: "Service name" },
  servicePrice: { ar: "السعر", fr: "Prix", en: "Price" },
  serviceDesc: { ar: "وصف مختصر", fr: "Description", en: "Short description" },
  saveBtnShort: { ar: "حفظ", fr: "Enregistrer", en: "Save" },
  deleteBtnShort: { ar: "حذف", fr: "Supprimer", en: "Delete" },
  portfolioTitle: { ar: "معرض الأعمال", fr: "Portfolio", en: "Work gallery" },
  availabilityLabel: { ar: "حالة التوفر", fr: "Disponibilité", en: "Availability" },
  workingHoursLabel: { ar: "أوقات العمل", fr: "Horaires de travail", en: "Working hours" },
  photosHint: { ar: "صور واضحة بصيغة JPG أو PNG، بحد أقصى 5 ميغابايت لكل صورة.", fr: "Images JPG ou PNG, 5 Mo maximum par image.", en: "Clear JPG or PNG images, 5 MB maximum each." },
  profileTitle: { ar: "الملف المهني", fr: "Profil professionnel", en: "Professional profile" },
  unreadLabel: { ar: "غير مقروء", fr: "non lues", en: "unread" },
  resolutionLabel: { ar: "قرار المعالجة", fr: "Décision", en: "Resolution" },
  availableLabel: { ar: "متوفر", fr: "Disponible", en: "Available" },
  busyLabel: { ar: "مشغول", fr: "Occupé", en: "Busy" },
  pausedLabel: { ar: "متوقف مؤقتاً", fr: "En pause", en: "Paused" },
  acceptingRequestsLabel: { ar: "أستقبل طلبات جديدة", fr: "Accepter de nouvelles demandes", en: "Accept new requests" },
  verificationTitle: { ar: "توثيق الحساب", fr: "Vérification du compte", en: "Account verification" },
  verificationNone: { ar: "غير موثق", fr: "Non vérifié", en: "Not verified" },
  verificationRejected: { ar: "مرفوض", fr: "Refusé", en: "Rejected" },
  requestVerification: { ar: "إرسال طلب التوثيق", fr: "Demander la vérification", en: "Request verification" },
  documentUrlLabel: { ar: "رابط الوثيقة أو الدبلوم", fr: "Lien du document", en: "Document link" },
  verificationFileLabel: { ar: "أو ارفع وثيقة من جهازك", fr: "Ou téléversez un document", en: "Or upload a document" },
  verificationFileHint: { ar: "ملف JPG أو PNG أو WEBP أو PDF، بحد أقصى 8 ميغابايت.", fr: "Fichier JPG, PNG, WEBP ou PDF, 8 Mo maximum.", en: "JPG, PNG, WEBP or PDF file, 8 MB maximum." },
  documentTypeLabel: { ar: "نوع الوثيقة", fr: "Type de document", en: "Document type" },
  sendVerification: { ar: "إرسال للمراجعة", fr: "Envoyer pour examen", en: "Send for review" },
  verificationSent: { ar: "تم إرسال طلب التوثيق للمراجعة.", fr: "Demande de vérification envoyée.", en: "Verification request sent." },
  reviewsTitle: { ar: "التقييمات", fr: "Avis", en: "Reviews" },
  noReviews: { ar: "لا توجد تقييمات منشورة بعد.", fr: "Aucun avis publié.", en: "No published reviews yet." },
  reviewPending: { ar: "قيد المراجعة", fr: "En attente de modération", en: "Pending moderation" },
  reviewSubmitted: { ar: "تم إرسال تقييمك وسيظهر بعد مراجعة الإدارة.", fr: "Avis envoyé, il sera publié après modération.", en: "Review sent; it will appear after moderation." },
  reviewStarsLabel: { ar: "عدد النجوم", fr: "Note", en: "Rating" },
  commentLabel: { ar: "ملاحظتك", fr: "Votre commentaire", en: "Your comment" },
  submitReview: { ar: "إرسال التقييم", fr: "Envoyer l'avis", en: "Submit review" },
  notificationsTitle: { ar: "الإشعارات", fr: "Notifications", en: "Notifications" },
  markAllRead: { ar: "تعيين الكل كمقروء", fr: "Tout marquer comme lu", en: "Mark all read" },
  noNotifications: { ar: "لا توجد إشعارات جديدة.", fr: "Aucune notification.", en: "No notifications." },
  reportsTitle: { ar: "الشكايات والبلاغات", fr: "Réclamations et signalements", en: "Complaints & reports" },
  reportsSub: { ar: "تابع حالة البلاغات والشكايات التي أرسلتها، وقرار المعالجة عند إغلاقها.", fr: "Suivez vos signalements et la décision de traitement.", en: "Track your reports and the moderation decision." },
  noReports: { ar: "لم تقدم أي شكوى أو بلاغ بعد.", fr: "Aucune réclamation pour le moment.", en: "No complaints yet." },
  reportReasonLabel: { ar: "سبب البلاغ", fr: "Motif", en: "Reason" },
  reportDetailsLabel: { ar: "تفاصيل إضافية", fr: "Détails", en: "Details" },
  sendReport: { ar: "إرسال البلاغ", fr: "Envoyer le signalement", en: "Send report" },
  reportSent: { ar: "تم تسجيل البلاغ وستتم مراجعته من الإدارة.", fr: "Signalement enregistré.", en: "Report recorded for review." },
  complaintTitle: { ar: "شكوى مرتبطة بالطلب", fr: "Réclamation liée à la demande", en: "Complaint about a request" },
  reportTitle: { ar: "بلاغ عن مستخدم", fr: "Signaler un utilisateur", en: "Report a user" },
  searchRating: { ar: "التقييم", fr: "Note", en: "Rating" },
  anyRatingLabel: { ar: "كل التقييمات", fr: "Toutes les notes", en: "Any rating" },
  availabilityFilter: { ar: "التوفر", fr: "Disponibilité", en: "Availability" },
  anyAvailability: { ar: "كل الحالات", fr: "Tous", en: "Any" },
  sortByLabel: { ar: "الترتيب", fr: "Trier par", en: "Sort by" },
  sortRecommended: { ar: "الأكثر توصية", fr: "Recommandés", en: "Recommended" },
  sortRating: { ar: "الأعلى تقييماً", fr: "Mieux notés", en: "Top rated" },
  sortNewest: { ar: "الأحدث", fr: "Plus récents", en: "Newest" },
  busyMessage: { ar: "جارٍ تنفيذ العملية…", fr: "Opération en cours…", en: "Working…" },
  actionSuccess: { ar: "تم تحديث الطلب.", fr: "Demande mise à jour.", en: "Request updated." },
  noRating: { ar: "بدون تقييم", fr: "Sans note", en: "No rating" },
  reviewStatusPublished: { ar: "منشور", fr: "Publié", en: "Published" },
  reviewStatusRejected: { ar: "مرفوض", fr: "Refusé", en: "Rejected" }
});

const memoryStore = {};

function t(key) {
  return TRANSLATIONS[key]?.[state.lang] || TRANSLATIONS[key]?.ar || key;
}

function setLang(code) {
  if (!LANGUAGES[code]) return;
  state.lang = code;
  save(LANG_KEY, code);
  applyLanguageAttributes();
  render();
}

function applyLanguageAttributes() {
  const code = LANGUAGES[state.lang] ? state.lang : "ar";
  document.documentElement.lang = code;
  document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
}

function langSwitcher() {
  const codes = Object.keys(LANGUAGES);
  const current = state.lang;
  return `<div class="lang-switcher">
    <button class="lang-current" type="button" data-action="toggleLang" aria-haspopup="menu" aria-expanded="false">${current.toUpperCase()}</button>
    <div class="lang-dropdown" role="menu">
      ${codes.map(code => `<button type="button" role="menuitem" data-action="setLang" data-value="${code}" class="${code === current ? "active" : ""}">${LANGUAGES[code]}</button>`).join("")}
    </div>
  </div>`;
}

const state = {
  lang: loadLanguage(),
  screen: "welcome",
  role: "",
  user: null,
  cachedUser: normalizeUser(load(SESSION_CACHE_KEY, null)),
  legacyClient: load(LEGACY_CLIENT_KEY, null),
  users: load("mallem_users", []).map(normalizeUser).filter(Boolean),
  requests: [],
  reviews: [],
  notifications: [],
  reports: [],
  verification: null,
  favorites: [],
  history: [],
  notes: "",
  isOnline: navigator.onLine !== false,
  offlineSession: false,
  editingAccount: false,
  booting: true,
  busy: false,
  firebaseUser: null,
  register: { step: 1, role: "", data: {} },
  filters: { city: "", job: "الكل", search: "", rating: "all", availability: "all", sort: "recommended" },
  filterOpen: false,
  requestTab: "active",
  requestDraft: null,
  reviewDraft: null,
  reportDraft: null,
  dashboardTab: "overview",
  blocked: null
};

if (!LANGUAGES[state.lang]) state.lang = "ar";
if (state.legacyClient && state.legacyClient.role !== "client") state.legacyClient = null;

const app = document.querySelector("#app");
const toastEl = document.querySelector("#toast");

const CITIES = Array.from(new Set([
  "أكادير", "أزيلال", "آسا", "أصيلة", "أزمور", "أرفود", "بني ملال",
  "بني انصار", "بنسليمان", "برشيد", "بركان", "بئر كندوز", "بيوكرى",
  "بوجدور", "بولمان", "بوزنيقة", "الداخلة", "الدار البيضاء", "الدريوش",
  "الفنيدق", "الفقيه بن صالح", "فاس", "فكيك", "غفساي", "جرادة",
  "الجديدة", "جماعة", "الحاجب", "الحسيمة", "الحوز", "الخميسات",
  "خنيفرة", "خريبكة", "القصر الكبير", "القنيطرة", "الرشيدية",
  "الريصاني", "العروي", "العرائش", "العيون", "اليوسفية", "المضيق",
  "المحمدية", "مراكش", "مريرت", "مرتيل", "مكناس", "مديونة",
  "ميدلت", "مولاي ادريس زرهون", "الناظور", "النواصر", "الرباط",
  "آسفي", "سلا", "صفرو", "الصخيرات", "السمارة", "سطات", "سيدي بنور",
  "سيدي إفني", "سيدي قاسم", "سيدي سليمان", "الصويرة", "تاونات",
  "تارودانت", "طرفاية", "طاطا", "تازة", "تمارة", "تنغير",
  "تيفلت", "تيزنيت", "طنجة", "تطوان", "تاوريرت", "وجدة",
  "وزان", "ورزازات", "زايو", "زاكورة", "أولاد تايمة", "ايت ملول",
  "إنزكان", "قلعة السراغنة", "شيشاوة", "شفشاون", "اشتوكة آيت باها",
  "قصبة تادلة", "بنجرير", "سيدي رحال", "إيموزار", "طانطان",
  "بويزكارن", "كلميم", "العيون الشرقية", "آسا الزاك", "أوسرد"
]));

const JOBS = Array.from(new Set([
  "بناء (بنّاي)", "سمسار", "زلايجي", "صباغ", "نجار خشب", "نجار ألمنيوم",
  "حداد", "جباص", "ديكور", "كهربائي (تريسيان)", "كهرباء صناعية",
  "بلومبي", "فتح المجاري", "زجاجي", "ألمنيوم", "إصلاح الأجهزة الإلكترونية",
  "تركيب كاميرات المراقبة", "أنظمة الإنذار", "نجار", "بستنة (جارديني)",
  "التنظيف", "نقل البضائع"
]));

const DEFAULT_JOB_FILTER = "الكل";

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>',
  home: '<path d="m3 10 9-7 9 7"></path><path d="M5 9v11h14V9"></path><path d="M9 20v-6h6v6"></path>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"></path>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path><path d="M12 7v5l3 2"></path>',
  clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  notes: '<path d="M6 3h9l4 4v14H6z"></path><path d="M14 3v5h5"></path><path d="M9 13h6M9 17h4"></path>',
  user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path>',
  phone: '<path d="M6.6 3h3l1.5 4-2 1.4a15 15 0 0 0 6.5 6.5l1.4-2 4 1.5v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3Z"></path>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-12.7 7.3L3 21l1.7-5.3A8.5 8.5 0 1 1 21 12Z"></path><path d="M8.5 10.5h7M8.5 14h4"></path>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"></path><circle cx="12" cy="12" r="2.5"></circle>',
  filter: '<path d="M4 5h16l-6 7v5l-4 2v-7Z"></path>',
  close: '<path d="m6 6 12 12M18 6 6 18"></path>',
  wrench: '<path d="M14.5 6.5a4.5 4.5 0 0 0-6 5.8L3 18l3 3 5.7-5.5a4.5 4.5 0 0 0 5.8-6l-2.8 2.8-3-3Z"></path>',
  check: '<path d="m4 12 5 5L20 6"></path>',
  location: '<path d="M12 21s7-5.4 7-12a7 7 0 1 0-14 0c0 6.6 7 12 7 12Z"></path><circle cx="12" cy="9" r="2.5"></circle>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"></rect><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"></path>',
  logout: '<path d="M10 4H5v16h5"></path><path d="M14 8l4 4-4 4M8 12h10"></path>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"></path>',
  star: '<path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9Z"></path>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"></path><path d="m9 12 2 2 4-4"></path>',
  users: '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 5a3.2 3.2 0 0 1 0 6.2M17.5 14.5A5.5 5.5 0 0 1 21.5 20"></path>',
  starOutline: '<path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9Z"></path>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"></path>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="9" cy="10" r="2"></circle><path d="m21 16-5-5L5 20"></path>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path>',
  checkCircle: '<circle cx="12" cy="12" r="9"></circle><path d="m8 12 3 3 5-6"></path>',
  alert: '<path d="M12 3 2 21h20Z"></path><path d="M12 9v5M12 17h.01"></path>'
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

function load(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(key) ?? memoryStore[key];
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(`Could not read ${key} from local storage.`, error);
    return fallback;
  }
}

function save(key, value) {
  const raw = JSON.stringify(value);
  memoryStore[key] = raw;
  try {
    globalThis.localStorage?.setItem(key, raw);
  } catch (error) {
    console.error(`Could not save ${key} to local storage.`, error);
  }
}

function remove(key) {
  delete memoryStore[key];
  try {
    globalThis.localStorage?.removeItem(key);
  } catch (error) {
    console.error(`Could not remove ${key} from local storage.`, error);
  }
}

// The landing page historically stored a plain language code while the app
// stored JSON. Accept both formats so neither page overwrites the preference
// with an unreadable value.
function loadLanguage() {
  try {
    const raw = globalThis.localStorage?.getItem(LANG_KEY) ?? memoryStore[LANG_KEY];
    if (!raw) return "ar";
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === "string" ? parsed : "ar";
    } catch {
      return raw;
    }
  } catch (error) {
    console.warn("Could not read the language preference.", error);
    return "ar";
  }
}

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

function usernameToAuthEmail(username) {
  const localPart = normalizeUsername(username)
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.\.+/g, ".");
  if (!localPart) throw new Error("Invalid username for Firebase Auth email mapping.");
  return `${localPart}@mallem.com`;
}

function normalizeLocalPhone(phone) {
  return String(phone || "").replace(/\s|-/g, "").replace(/^\+212/, "0");
}

function normalizeUser(user) {
  if (!user || typeof user !== "object") return null;
  const services = Array.isArray(user.services)
    ? user.services
        .filter(service => service && typeof service === "object")
        .map((service, index) => ({
          id: String(service.id || `service-${index}`),
          title: String(service.title || service.name || "").slice(0, 100),
          price: String(service.price || "").slice(0, 60),
          description: String(service.description || "").slice(0, 300)
        }))
        .filter(service => service.title)
    : [];
  const workPhotos = Array.isArray(user.workPhotos)
    ? user.workPhotos.filter(url => safeImageUrl(url)).map(url => safeImageUrl(url)).slice(0, 20)
    : [];
  const storedWorkPhotoIds = Array.isArray(user.workPhotoPublicIds) ? user.workPhotoPublicIds : [];
  const workPhotoPublicIds = workPhotos.map((_, index) => String(storedWorkPhotoIds[index] || "").slice(0, 200));
  return {
    ...user,
    role: user.role === "pro" ? "pro" : "client",
    fullName: user.fullName || user.name || "",
    username: user.username || "",
    usernameLower: user.usernameLower || normalizeUsername(user.username),
    phone: normalizeLocalPhone(user.phone),
    whatsapp: normalizeLocalPhone(user.whatsapp || ""),
    job: user.job || "",
    address: user.address || "",
    city: user.city || "",
    status: user.status || "active",
    accreditationLevel: user.accreditationLevel || "",
    hasDiploma: Boolean(user.hasDiploma),
    verified: Boolean(user.verified),
    verificationStatus: user.verificationStatus || (user.verified ? "verified" : "none"),
    photoURL: user.photoURL || "",
    photoPublicId: String(user.photoPublicId || "").slice(0, 200),
    bio: String(user.bio || "").slice(0, 500),
    services,
    workingHours: String(user.workingHours || "").slice(0, 120),
    availability: ["available", "busy", "paused"].includes(user.availability) ? user.availability : "available",
    acceptingRequests: user.acceptingRequests !== false,
    workPhotos,
    workPhotoPublicIds
  };
}

function normalizeRequest(request) {
  if (!request || typeof request !== "object") return null;
  const status = REQUEST_STATUSES.includes(request.status) ? request.status : "new";
  const photos = Array.isArray(request.photos)
    ? request.photos.map(safeImageUrl).filter(Boolean).slice(0, 6)
    : [];
  const storedPhotoIds = Array.isArray(request.photoPublicIds) ? request.photoPublicIds : [];
  const photoPublicIds = photos.map((_, index) => String(storedPhotoIds[index] || "").slice(0, 200));
  return {
    ...request,
    status,
    id: request.id || request.docId || "",
    docId: request.docId || request.id || "",
    description: String(request.description || "").slice(0, 2000),
    address: String(request.address || "").slice(0, 200),
    preferredDate: String(request.preferredDate || "").slice(0, 40),
    photos,
    photoPublicIds,
    quoteAmount: Number.isFinite(Number(request.quoteAmount)) ? Number(request.quoteAmount) : null,
    note: String(request.note || "").slice(0, 2000)
  };
}

function normalizeReview(review) {
  if (!review || typeof review !== "object") return null;
  return {
    ...review,
    requestId: review.requestId || review.docId || review.id || "",
    rating: Math.min(5, Math.max(1, parseInt(review.rating, 10) || 0)),
    comment: String(review.comment || "").slice(0, 1000),
    status: ["pending", "published", "rejected"].includes(review.status) ? review.status : "pending"
  };
}

function normalizeNotification(item) {
  if (!item || typeof item !== "object") return null;
  return {
    ...item,
    read: Boolean(item.read),
    title: String(item.title || "").slice(0, 120),
    body: String(item.body || "").slice(0, 500)
  };
}

function normalizeReport(item) {
  if (!item || typeof item !== "object") return null;
  return {
    ...item,
    kind: item.kind === "complaint" ? "complaint" : "report",
    status: ["open", "reviewing", "resolved", "rejected"].includes(item.status) ? item.status : "open",
    reason: String(item.reason || "").slice(0, 200),
    details: String(item.details || "").slice(0, 2000)
  };
}

function displayName(user) {
  return user?.fullName || user?.username || "مستخدم منصة معلم";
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

function alignedPublicIds(photos, ids) {
  const list = Array.isArray(ids) ? ids : [];
  return (Array.isArray(photos) ? photos : [])
    .map((_, index) => String(list[index] || "").slice(0, 200));
}

function detectPublicImageMime(bytes) {
  if (!bytes || bytes.length < 4) return "";
  const startsWith = (signature) => signature.every((value, index) => bytes[index] === value);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return "";
}

async function validatePublicImageFile(file) {
  if (!file || typeof file.size !== "number" || typeof file.slice !== "function") {
    throw new Error("invalid-file-type");
  }
  if (!file.size) throw new Error("empty-file");
  if (file.size > PUBLIC_IMAGE_MAX_BYTES) throw new Error("file-too-large");
  const declared = String(file.type || "").toLowerCase() === "image/jpg"
    ? "image/jpeg"
    : String(file.type || "").toLowerCase();
  if (declared && !PUBLIC_IMAGE_TYPES.includes(declared)) throw new Error("invalid-file-type");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const actual = detectPublicImageMime(header);
  if (!actual || (declared && declared !== actual)) throw new Error("invalid-file-type");
  return actual;
}

async function validateVerificationFile(file) {
  if (!file || typeof file.size !== "number" || typeof file.slice !== "function") {
    throw new Error("verification-invalid-type");
  }
  if (!file.size) throw new Error("empty-file");
  if (file.size > VERIFICATION_MAX_BYTES) throw new Error("verification-file-too-large");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46 && header[4] === 0x2d;
  if (isPdf) return "application/pdf";
  const actual = detectPublicImageMime(header);
  if (!actual) throw new Error("verification-invalid-type");
  const declared = String(file.type || "").toLowerCase() === "image/jpg"
    ? "image/jpeg"
    : String(file.type || "").toLowerCase();
  if (declared && declared !== actual) throw new Error("verification-invalid-type");
  return actual;
}

async function loadPublicImageSource(file) {
  if (globalThis.createImageBitmap) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return await createImageBitmap(file);
    }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: image,
      close: () => URL.revokeObjectURL(url)
    });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image-decode-error"));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => {
    if (!canvas.toBlob) return resolve(null);
    canvas.toBlob(blob => resolve(blob), type, quality);
  });
}

async function preparePublicImage(file, actualType) {
  let source = null;
  try {
    source = await loadPublicImageSource(file);
    const width = Number(source.width) || 0;
    const height = Number(source.height) || 0;
    if (!width || !height) throw new Error("image-decode-error");
    const largest = Math.max(width, height);
    if (largest <= PUBLIC_IMAGE_MAX_DIMENSION && file.size <= 1024 * 1024) {
      if (source.close) source.close();
      return { blob: file, name: file.name, type: actualType };
    }
    const scale = Math.min(1, PUBLIC_IMAGE_MAX_DIMENSION / largest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image-decode-error");
    context.drawImage(source.draw || source, 0, 0, canvas.width, canvas.height);
    if (source.close) source.close();
    const blob = await canvasToBlob(canvas, "image/webp", 0.85);
    if (!blob || blob.size >= file.size) {
      return { blob: file, name: file.name, type: actualType };
    }
    const baseName = String(file.name || "image").replace(/\.[^.]+$/, "") || "image";
    const extension = blob.type === "image/png" ? "png" : blob.type === "image/jpeg" ? "jpg" : "webp";
    return { blob, name: `${baseName}.${extension}`, type: blob.type || "image/webp" };
  } catch (error) {
    if (source?.close) source.close();
    console.warn("Image compression was skipped.", error);
    return { blob: file, name: file.name, type: actualType };
  }
}

function cloudinaryUploadResult(data) {
  const url = safeImageUrl(data?.secure_url || "");
  if (!url) throw new Error("cloudinary-invalid-response");
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== "res.cloudinary.com" ||
    !parsed.pathname.startsWith(`/${CLOUDINARY_CLOUD_NAME}/`)
  ) {
    throw new Error("cloudinary-invalid-response");
  }
  const publicId = String(data.public_id || "").trim().slice(0, 200);
  if (!publicId) throw new Error("cloudinary-invalid-response");
  return { url, publicId, width: Number(data.width) || 0, height: Number(data.height) || 0 };
}

async function uploadPublicImage(file, options = {}) {
  const actualType = await validatePublicImageFile(file);
  const prepared = await preparePublicImage(file, actualType);
  if (prepared.blob.size > PUBLIC_IMAGE_MAX_BYTES) throw new Error("file-too-large");
  return await new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", prepared.blob, prepared.name);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", CLOUDINARY_UPLOAD_URL, true);
    xhr.timeout = 120000;
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || typeof options.onProgress !== "function") return;
      options.onProgress(Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100))));
    };
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.secure_url) {
        try {
          resolve(cloudinaryUploadResult(data));
        } catch (error) {
          reject(error);
        }
        return;
      }
      const message = String(data?.error?.message || "").trim().slice(0, 180);
      reject(new Error(message ? `cloudinary-api:${message}` : `cloudinary-http-${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error("cloudinary-network-error"));
    xhr.ontimeout = () => reject(new Error("cloudinary-timeout"));
    xhr.send(formData);
  });
}

function publicImageErrorMessage(error) {
  const code = String(error?.message || error || "");
  if (code === "file-too-large") return "حجم الصورة كبير جداً (الحد 5 ميغابايت).";
  if (code === "empty-file") return "الملف فارغ. اختر صورة صالحة.";
  if (code === "invalid-file-type" || code === "image-decode-error") {
    return "صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.";
  }
  if (code === "upload-in-progress") return "هناك عملية رفع جارية. انتظر حتى تنتهي.";
  if (code === "cloudinary-network-error") return "تعذر الاتصال بخدمة رفع الصور. تحقق من الإنترنت.";
  if (code === "cloudinary-timeout") return "انتهت مهلة رفع الصورة. أعد المحاولة.";
  if (code === "cloudinary-invalid-response") return "استجابة خدمة الصور غير صالحة. أعد المحاولة.";
  if (code.startsWith("cloudinary-http-")) return "رفضت خدمة الصور هذا الملف. تحقق من إعدادات الرفع.";
  if (code.startsWith("cloudinary-api:")) return "رفضت خدمة الصور هذا الملف. تحقق من إعدادات الرفع.";
  return "تعذر رفع الصورة. أعد المحاولة.";
}

function uploadStatusMarkup() {
  return `<div class="upload-status" data-upload-status hidden>
    <div class="upload-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="upload-progress-fill"></span></div>
    <span class="upload-status-text"></span>
  </div>`;
}

function setUploadStatus(scope, message, percent = 0) {
  const status = scope?.querySelector?.("[data-upload-status]");
  if (!status) return;
  const value = Math.max(0, Math.min(100, Number(percent) || 0));
  status.hidden = !message;
  const text = status.querySelector(".upload-status-text");
  if (text) text.textContent = message || "";
  const fill = status.querySelector(".upload-progress-fill");
  if (fill) fill.style.width = `${value}%`;
  const bar = status.querySelector(".upload-progress");
  if (bar) bar.setAttribute("aria-valuenow", String(value));
}

async function previewImageSelection(input) {
  const target = document.getElementById(input.dataset.previewTarget);
  if (!target) return;
  target.innerHTML = "";
  const files = Array.from(input.files || []).slice(0, input.multiple ? 6 : 1);
  for (const file of files) {
    try {
      await validatePublicImageFile(file);
      const image = document.createElement("img");
      const url = URL.createObjectURL(file);
      image.src = url;
      image.alt = "";
      image.loading = "lazy";
      image.onload = () => URL.revokeObjectURL(url);
      target.appendChild(image);
    } catch (error) {
      toast(publicImageErrorMessage(error));
    }
  }
  target.hidden = !target.children.length;
}

function ratingValue(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 5 ? number : 0;
}

function stars(value) {
  const rating = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  if (!rating) return "";
  return `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
}

function proRatingInfo(pro) {
  if (!pro) return { average: 0, count: 0 };
  const uid = pro.uid || pro.docId || pro.id;
  const published = state.reviews.filter(review =>
    review.status === "published" && review.proUid === uid
  );
  if (published.length) {
    const total = published.reduce((sum, review) => sum + (Number(review.rating) || 0), 0);
    return { average: Math.round((total / published.length) * 10) / 10, count: published.length };
  }
  return { average: ratingValue(pro.rating), count: 0 };
}

function availabilityLabel(user) {
  if (!user?.acceptingRequests) return t("pausedLabel");
  if (user.availability === "busy") return t("busyLabel");
  if (user.availability === "paused") return t("pausedLabel");
  return t("availableLabel");
}

function availabilityState(user) {
  if (!user || user.acceptingRequests === false) return "paused";
  return ["available", "busy", "paused"].includes(user.availability) ? user.availability : "available";
}

function requestStatusLabel(status) {
  const key = {
    new: "statusNew",
    quoted: "statusQuoted",
    accepted: "statusAccepted",
    declined: "statusDeclined",
    completed: "statusCompleted",
    cancelled: "statusCancelled"
  }[status] || "statusNew";
  return t(key);
}

function statusClass(status) {
  return `status-badge status-${REQUEST_STATUSES.includes(status) ? status : "new"}`;
}

function reportStatusLabel(status) {
  return {
    open: "مفتوح",
    reviewing: "قيد المعالجة",
    resolved: "تمت المعالجة",
    rejected: "مرفوض"
  }[status] || status || "—";
}

function verificationRequestLabel(status) {
  return {
    pending: "قيد المراجعة",
    approved: "مقبول",
    rejected: "مرفوض"
  }[status] || status || "—";
}

function formatDate(value) {
  if (!value) return "—";
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 40);
  return date.toLocaleString("ar-MA", { dateStyle: "medium", timeStyle: "short" });
}

function sortRequests(a, b) {
  return new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0);
}

function servicePriceLabel(service) {
  const price = String(service?.price || "").trim();
  if (!price) return "";
  return /^\d+([.,]\d+)?$/.test(price) ? `${price} درهم` : price;
}

function reviewForRequest(requestId) {
  return state.reviews.find(review => review.requestId === requestId) || null;
}

function requestForNotification(notification) {
  if (!notification?.requestId) return null;
  return state.requests.find(request => request.docId === notification.requestId || request.id === notification.requestId) || null;
}

function unreadNotifications() {
  return state.notifications.filter(item => !item.read).length;
}

function whatsappLink(phone) {
  const normalized = String(phone || "").replace(/\D/g, "").replace(/^0/, "212");
  return normalized ? `https://wa.me/${normalized}` : "";
}

function openExternal(url) {
  if (!url) return;
  try {
    const parsed = new URL(url, window.location.href);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
    window.open(parsed.href, "_blank", "noopener,noreferrer");
  } catch {
    /* Ignore invalid URLs. */
  }
}

function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastEl.timer);
  toastEl.timer = setTimeout(() => toastEl.classList.remove("show"), 5000);
}

function fail(message) {
  toast(message);
  return false;
}

function firebaseMessage(error) {
  const code = error?.code || "";
  if (code === "permission-denied") return "ليست لديك صلاحية لتنفيذ هذه العملية.";
  if (code === "unavailable" || code === "network-request-failed") return "الاتصال بالخدمة ضعيف. حاول مرة أخرى.";
  if (code === "failed-precondition") return "الخدمة تحتاج إعداداً إضافياً. حاول لاحقاً.";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "اسم المستخدم أو كلمة المرور غير صحيحين.";
  }
  if (code === "auth/email-already-in-use") return "اسم المستخدم مستخدم بالفعل. اختر اسماً آخر.";
  if (code === "auth/weak-password") return "كلمة المرور ضعيفة. استعمل 8 أحرف على الأقل.";
  if (code === "auth/too-many-requests") return "محاولات كثيرة. حاول بعد قليل.";
  if (code === "auth/requires-recent-login") return "أعد تسجيل الدخول ثم حاول مرة أخرى.";
  if (code === "auth/invalid-email") return "اسم المستخدم غير صالح.";
  if (code === "auth/network-request-failed") return "تعذر الاتصال بخدمة الحساب. تحقق من الإنترنت.";
  return "تعذر إتمام العملية. حاول مرة أخرى.";
}

function showError(prefix, error) {
  console.error(prefix, error);
  toast(`${prefix} ${firebaseMessage(error)}`);
  return false;
}

function scopeKey(base) {
  return state.user?.uid ? `${base}:${state.user.uid}` : base;
}

function loadScoped(base, fallback, allowLegacy) {
  const key = scopeKey(base);
  const scoped = load(key, undefined);
  if (scoped !== undefined) return scoped;
  if (allowLegacy) {
    const legacy = load(base, undefined);
    if (legacy !== undefined) {
      save(key, legacy);
      remove(base);
      return legacy;
    }
  }
  return fallback;
}

function saveScoped(base, value) {
  save(scopeKey(base), value);
}

function removeScoped(base) {
  remove(scopeKey(base));
}

function loadUserScopedState() {
  const cached = state.cachedUser;
  const allowLegacy = Boolean(cached && state.user && (
    cached.uid === state.user.uid ||
    cached.id === state.user.id ||
    (cached.username && normalizeUsername(cached.username) === normalizeUsername(state.user.username))
  ));
  state.favorites = loadScoped("mallem_favorites", [], allowLegacy);
  state.history = loadScoped("mallem_history", [], allowLegacy);
  state.notes = loadScoped("mallem_notes", "", allowLegacy);
  state.requests = loadScoped("mallem_requests", [], allowLegacy);
  state.reviews = loadScoped("mallem_reviews", [], allowLegacy);
  state.notifications = loadScoped("mallem_notifications", [], allowLegacy);
  state.reports = loadScoped("mallem_reports", [], allowLegacy);
  state.verification = loadScoped("mallem_verification", null, allowLegacy);
  if (!Array.isArray(state.favorites)) state.favorites = [];
  if (!Array.isArray(state.history)) state.history = [];
  if (!Array.isArray(state.requests)) state.requests = [];
  if (!Array.isArray(state.reviews)) state.reviews = [];
  if (!Array.isArray(state.notifications)) state.notifications = [];
  if (!Array.isArray(state.reports)) state.reports = [];
  if (!state.verification || typeof state.verification !== "object") state.verification = null;
  if (typeof state.notes !== "string") state.notes = "";
  state.requests = state.requests.map(normalizeRequest).filter(Boolean);
}

function removeUserLocalData() {
  removeScoped("mallem_favorites");
  removeScoped("mallem_history");
  removeScoped("mallem_notes");
  removeScoped("mallem_requests");
  removeScoped("mallem_reviews");
  removeScoped("mallem_notifications");
  removeScoped("mallem_reports");
  removeScoped("mallem_verification");
  removeScoped(PENDING_REQUESTS_KEY);
}

/* --------------------------------------------------------------------------
   Firebase bootstrap and session lifecycle
   -------------------------------------------------------------------------- */
async function initFirebase() {
  if (firebaseReady) return true;
  if (!state.isOnline) return false;
  if (firebaseLoading) return firebaseLoading;

  firebaseLoading = (async () => {
    try {
      if (!firebaseConfig) throw new Error("Firebase configuration is missing.");
      const [appModule, firestoreModule, authModule, storageModule] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"),
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
        import("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js")
      ]);

      fb = firestoreModule;
      authFb = authModule;
      storageFb = storageModule;
      const firebaseApp = appModule.initializeApp(firebaseConfig);
      db = firestoreModule.getFirestore(firebaseApp);
      auth = authModule.getAuth(firebaseApp);
      try {
        storage = storageModule.getStorage(firebaseApp);
      } catch (error) {
        console.warn("Firebase Storage is not available; URL photo attachments will still work.", error);
      }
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
        state.firebaseUser = user;
        if (!settled) {
          settled = true;
          resolve(user);
          return;
        }
        if (!user) {
          handleSignedOut();
        }
      });
    } else {
      settled = true;
      resolve(auth.currentUser);
    }
  });
  return initialAuthPromise;
}

function handleSignedOut() {
  clearInterval(syncInterval);
  syncInterval = null;
  state.user = null;
  state.firebaseUser = null;
  state.requests = [];
  state.reviews = [];
  state.notifications = [];
  state.reports = [];
  state.verification = null;
  state.favorites = [];
  state.history = [];
  state.notes = "";
  state.blocked = null;
  state.busy = false;
  state.booting = false;
  remove(SESSION_CACHE_KEY);
  remove("mallem_users");
  remove("mallem_blocked");
  if (!["welcome", "register", "migrate"].includes(state.screen)) state.screen = "welcome";
  render();
}

async function findBlockedEntry(uid) {
  if (!db || !uid) return null;
  try {
    const direct = await fb.getDoc(fb.doc(db, BLACKLIST_COLLECTION, uid));
    if (direct.exists()) return { ...direct.data(), docId: direct.id };
  } catch (error) {
    console.warn("Could not read direct blacklist entry.", error);
  }
  try {
    const snapshot = await fb.getDocs(fb.query(
      fb.collection(db, BLACKLIST_COLLECTION),
      fb.where("uid", "==", uid)
    ));
    if (!snapshot.empty) return { ...snapshot.docs[0].data(), docId: snapshot.docs[0].id };
  } catch (error) {
    console.warn("Could not query blacklist entry.", error);
  }
  return null;
}

async function findProfileByUid(uid) {
  if (!db || !uid) return null;
  const direct = await fb.getDoc(fb.doc(db, USERS_COLLECTION, uid));
  if (direct.exists()) {
    const data = direct.data();
    if (data.uid && data.uid !== uid) {
      throw new Error("Profile UID does not match the signed-in account.");
    }
    return normalizeUser({ ...data, docId: direct.id, id: data.id || direct.id });
  }

  // Legacy accounts were written with an auto-generated document ID. Their
  // Firebase Auth UID lives in the `uid` field, so look them up that way.
  const snapshot = await fb.getDocs(fb.query(
    fb.collection(db, USERS_COLLECTION),
    fb.where("uid", "==", uid)
  ));
  if (!snapshot.empty) {
    return normalizeUser({
      ...snapshot.docs[0].data(),
      docId: snapshot.docs[0].id,
      id: snapshot.docs[0].data().id || snapshot.docs[0].id
    });
  }
  return null;
}

function routeFromHash() {
  const page = location.hash.replace("#", "");
  return ["home", "history", "favorite", "account", "requests", "notes", "dashboard", "notifications", "reports"].includes(page) ? page : "";
}

async function establishSession(firebaseUser, expectedRole = "") {
  if (!firebaseUser) return false;
  state.firebaseUser = firebaseUser;
  state.booting = false;

  let profile = null;
  try {
    profile = await findProfileByUid(firebaseUser.uid);
  } catch (error) {
    console.error("Could not load the Firebase user profile.", error);
  }

  if (!profile) {
    const blocked = await findBlockedEntry(firebaseUser.uid);
    if (blocked) {
      state.user = null;
      state.blocked = {
        reason: blocked.reason || t("blockedNoReason"),
        at: blocked.blacklistedAt || blocked.createdAt || ""
      };
      state.screen = "blocked";
      render();
      return false;
    }
    await authFb.signOut(auth).catch(() => {});
    state.user = null;
    fail("تعذر العثور على ملف الحساب. تواصل مع الدعم.");
    state.screen = "welcome";
    render();
    return false;
  }

  if (profile.status === "blocked") {
    state.user = null;
    state.blocked = { reason: profile.reason || t("blockedNoReason"), at: profile.blacklistedAt || "" };
    state.screen = "blocked";
    render();
    return false;
  }

  if (expectedRole && profile.role !== expectedRole) {
    await authFb.signOut(auth).catch(() => {});
    state.user = null;
    state.screen = "welcome";
    render();
    fail(expectedRole === "pro"
      ? "هذا الحساب حساب زبون. اختر الدخول كزبون."
      : "هذا الحساب حساب حرفي. اختر الدخول كحرفي.");
    return false;
  }

  state.user = normalizeUser({ ...profile, uid: firebaseUser.uid });
  state.blocked = null;
  remove("mallem_blocked");
  loadUserScopedState();
  save(SESSION_CACHE_KEY, state.user);
  state.screen = routeFromHash() || "home";
  if (state.user.role !== "pro" && state.screen === "dashboard") state.screen = "home";
  await syncAll({ silent: true });
  await flushPendingRequests({ silent: true });
  startSyncInterval();
  render();
  return true;
}

function startSyncInterval() {
  clearInterval(syncInterval);
  if (!firebaseReady) return;
  syncInterval = setInterval(async () => {
    if (!state.firebaseUser || !state.user || state.blocked || state.booting) return;
    if (["pro-modal", "gallery-overlay", "request-modal", "review-modal", "report-modal", "verification-modal"].some(id => document.getElementById(id))) return;
    await syncAll({ silent: true });
    render();
  }, 60000);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !state.firebaseUser || !state.user || state.blocked) return;
  syncAll({ silent: true }).then(() => {
    if (!document.getElementById("request-modal")) render();
  }).catch(() => {});
});

async function syncUsers(options = {}) {
  if (!db || !state.firebaseUser) return false;
  try {
    const snapshot = await fb.getDocs(fb.query(
      fb.collection(db, USERS_COLLECTION),
      fb.where("role", "==", "pro")
    ));
    state.users = snapshot.docs
      .map(item => normalizeUser({ ...item.data(), docId: item.id, id: item.data().id || item.id }))
      .filter(user => user?.role === "pro");
    save("mallem_users", state.users);

    if (state.user?.role === "pro" && !state.editingAccount) {
      const latest = state.users.find(user =>
        user.uid === state.user.uid || user.docId === state.user.docId
      );
      if (latest) {
        state.user = normalizeUser({ ...state.user, ...latest });
        save(SESSION_CACHE_KEY, state.user);
      } else {
        const blocked = await findBlockedEntry(state.user.uid);
        if (blocked) {
          showBlockedScreen(blocked);
          return true;
        }
      }
    }
    return true;
  } catch (error) {
    if (!options.silent) showError("تعذر تحميل دليل الحرفيين.", error);
    else console.error("Could not sync the craftsmen directory.", error);
    return false;
  }
}

async function syncRequests(options = {}) {
  if (!db || !state.firebaseUser || !state.user?.uid) return false;
  const field = state.user.role === "pro" ? "proUid" : "clientUid";
  try {
    const snapshot = await fb.getDocs(fb.query(
      fb.collection(db, REQUESTS_COLLECTION),
      fb.where(field, "==", state.user.uid)
    ));
    state.requests = snapshot.docs
      .map(item => normalizeRequest({ ...item.data(), docId: item.id, id: item.data().id || item.id }))
      .filter(Boolean)
      .sort(sortRequests);
    saveScoped("mallem_requests", state.requests);
    return true;
  } catch (error) {
    if (!options.silent) showError("تعذر تحميل الطلبات.", error);
    else console.error("Could not sync requests.", error);
    return false;
  }
}

async function syncReviews(options = {}) {
  if (!db || !state.firebaseUser || !state.user?.uid) return false;
  try {
    const queries = [];
    if (state.user.role === "pro") {
      queries.push(fb.getDocs(fb.query(
        fb.collection(db, REVIEWS_COLLECTION),
        fb.where("proUid", "==", state.user.uid)
      )));
    } else {
      queries.push(fb.getDocs(fb.query(
        fb.collection(db, REVIEWS_COLLECTION),
        fb.where("status", "==", "published")
      )));
      queries.push(fb.getDocs(fb.query(
        fb.collection(db, REVIEWS_COLLECTION),
        fb.where("clientUid", "==", state.user.uid)
      )));
    }
    const snapshots = await Promise.all(queries);
    const byRequest = new Map();
    snapshots.forEach(snapshot => snapshot.docs.forEach(item => {
      const review = normalizeReview({ ...item.data(), docId: item.id, requestId: item.data().requestId || item.id });
      if (review) byRequest.set(review.requestId, review);
    }));
    state.reviews = Array.from(byRequest.values());
    saveScoped("mallem_reviews", state.reviews);
    return true;
  } catch (error) {
    if (!options.silent) showError("تعذر تحميل التقييمات.", error);
    else console.error("Could not sync reviews.", error);
    return false;
  }
}

async function syncNotifications(options = {}) {
  if (!db || !state.firebaseUser || !state.user?.uid) return false;
  try {
    const snapshot = await fb.getDocs(fb.query(
      fb.collection(db, NOTIFICATIONS_COLLECTION),
      fb.where("toUid", "==", state.user.uid)
    ));
    state.notifications = snapshot.docs
      .map(item => normalizeNotification({ ...item.data(), docId: item.id }))
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 100);
    saveScoped("mallem_notifications", state.notifications);
    return true;
  } catch (error) {
    if (!options.silent) showError("تعذر تحميل الإشعارات.", error);
    else console.error("Could not sync notifications.", error);
    return false;
  }
}

async function syncReports(options = {}) {
  if (!db || !state.firebaseUser || !state.user?.uid) return false;
  try {
    const snapshot = await fb.getDocs(fb.query(
      fb.collection(db, REPORTS_COLLECTION),
      fb.where("reporterUid", "==", state.user.uid)
    ));
    state.reports = snapshot.docs
      .map(item => normalizeReport({ ...item.data(), docId: item.id }))
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    saveScoped("mallem_reports", state.reports);
    return true;
  } catch (error) {
    if (!options.silent) showError("تعذر تحميل الشكايات.", error);
    else console.error("Could not sync reports.", error);
    return false;
  }
}

async function syncVerification(options = {}) {
  if (!db || !state.firebaseUser || !state.user?.uid || state.user.role !== "pro") return false;
  try {
    const snapshot = await fb.getDoc(fb.doc(db, VERIFICATIONS_COLLECTION, state.user.uid));
    state.verification = snapshot.exists()
      ? { ...snapshot.data(), docId: snapshot.id }
      : null;
    saveScoped("mallem_verification", state.verification);
    return true;
  } catch (error) {
    if (!options.silent) console.error("Could not sync verification request.", error);
    else console.error("Could not sync verification request.", error);
    return false;
  }
}

async function syncAll(options = {}) {
  if (!db || !state.firebaseUser || !state.user || state.blocked) return false;
  const tasks = [
    syncUsers(options),
    syncRequests(options),
    syncReviews(options),
    syncNotifications(options),
    syncReports(options)
  ];
  if (state.user.role === "pro") tasks.push(syncVerification(options));
  const results = await Promise.allSettled(tasks);
  return results.some(result => result.status === "fulfilled" && result.value === true);
}

async function syncThenRender() {
  if (firebaseReady && state.firebaseUser && !state.blocked) {
    await syncAll({ silent: true });
  }
  render();
}

function showBlockedScreen(entry) {
  state.blocked = {
    reason: entry.reason || t("blockedNoReason"),
    at: entry.blacklistedAt || entry.createdAt || ""
  };
  state.user = null;
  state.requests = [];
  state.reviews = [];
  state.notifications = [];
  state.reports = [];
  state.verification = null;
  clearInterval(syncInterval);
  syncInterval = null;
  state.screen = "blocked";
  render();
}

function registerOfflineCache() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("service-worker.js").catch((error) => {
    console.warn("Service worker registration failed.", error);
  });
}

function bindNetworkStatus() {
  window.addEventListener("online", async () => {
    state.isOnline = true;
    toast("تمت استعادة الاتصال بالإنترنت.");
    if (await initFirebase()) {
      const firebaseUser = auth?.currentUser;
      if (firebaseUser) {
        if (!state.user) await establishSession(firebaseUser);
        else {
          await syncAll({ silent: true });
          await flushPendingRequests({ silent: true });
        }
      }
    }
    render();
  });
  window.addEventListener("offline", () => {
    state.isOnline = false;
    toast(t("offlineBanner"));
    render();
  });
}

function applyUrlFilters() {
  try {
    const params = new URLSearchParams(location.search);
    const search = params.get("q") || params.get("search");
    const city = params.get("city");
    const job = params.get("job") || params.get("trade");
    let changed = false;
    if (search) {
      state.filters.search = search.slice(0, 80);
      changed = true;
    }
    if (city && CITIES.includes(city)) {
      state.filters.city = city;
      changed = true;
    }
    if (job && (job === DEFAULT_JOB_FILTER || JOBS.includes(job))) {
      state.filters.job = job;
      changed = true;
    }
    if (changed) state.filterOpen = true;
  } catch (error) {
    console.warn("Could not apply URL filters.", error);
  }
}

async function init() {
  registerOfflineCache();
  bindNetworkStatus();
  applyLanguageAttributes();
  applyUrlFilters();
  state.booting = true;
  render();

  const firebaseAvailable = await initFirebase();
  if (!firebaseAvailable) {
    state.booting = false;
    if (state.cachedUser) {
      state.user = state.cachedUser;
      loadUserScopedState();
      state.screen = routeFromHash() || "home";
      toast(t("offlineBanner"));
      render();
    } else {
      state.screen = "welcome";
      render();
    }
    return;
  }

  const firebaseUser = await waitForInitialAuth();
  if (firebaseUser) {
    await establishSession(firebaseUser);
    return;
  }

  state.booting = false;
  state.user = null;
  remove(SESSION_CACHE_KEY);

  const skipMigration = sessionStorage.getItem(LEGACY_SKIP_MIGRATION_KEY) === "1";
  if (state.legacyClient && !skipMigration) {
    state.screen = "migrate";
  } else {
    state.screen = "welcome";
  }
  render();
}

/* --------------------------------------------------------------------------
   Rendering
   -------------------------------------------------------------------------- */
function render() {
  if (!app) return;

  if (state.booting) {
    app.innerHTML = bootScreen();
    return;
  }

  if (state.blocked) {
    app.innerHTML = blockedScreen();
    return;
  }

  const publicScreens = ["welcome", "register", "migrate"];
  if (!state.user && !publicScreens.includes(state.screen)) state.screen = "welcome";
  app.innerHTML = publicScreens.includes(state.screen) ? renderPublic() : renderPrivate();
}

function bootScreen() {
  return `<main class="welcome boot-screen">
    <section class="boot-card">
      <img src="icon-192.png" alt="معلم" class="brand-logo">
      <span class="boot-spinner" aria-hidden="true"></span>
      <p class="muted">${t("loading")}</p>
    </section>
  </main>`;
}

function authHeader() {
  return `<header class="auth-header">
    <a class="auth-brand" href="index.html">
      <img src="icon-192.png" alt="">
      <span>${t("welcomeTitle")}</span>
    </a>
    ${langSwitcher()}
  </header>`;
}

function renderPublic() {
  if (state.screen === "register") return registerScreen();
  if (state.screen === "migrate") return migrationScreen();
  return welcomeScreen();
}

function welcomeScreen() {
  return `<main class="welcome">
    ${authHeader()}
    <section class="welcome-panel">
      <div class="welcome-brand">
        <img src="icon-192.png" alt="معلم" class="brand-logo">
        <span class="eyebrow">${t("welcomeEyebrow")}</span>
        <h1>${t("welcomeTitle")}</h1>
        <p>${t("welcomeSub")}</p>
      </div>
      ${state.role ? roleGate(state.role) : roleChoice()}
      ${state.legacyClient ? `<button class="link-btn welcome-migration-link" type="button" data-action="startMigration">${t("migrateTitle")}</button>` : ""}
    </section>
    <footer class="auth-footer">
      <span>${t("securityNote")}</span>
      <a href="index.html">${t("welcomeTitle")}</a>
    </footer>
  </main>`;
}

function roleChoice() {
  return `<div class="role-grid">
    <article class="role-card">
      <span class="role-icon">${icon("user")}</span>
      <strong class="role-title">${t("clientLabel")}</strong>
      <span class="role-desc">${t("clientDesc")}</span>
      <div class="role-actions">
        <button class="btn primary block" type="button" data-action="chooseRegisterRole" data-value="client">${t("noAccount")}</button>
        <button class="btn ghost block" type="button" data-action="chooseLoginRole" data-value="client">${t("haveAccount")}</button>
      </div>
    </article>
    <article class="role-card">
      <span class="role-icon role-icon-accent">${icon("wrench")}</span>
      <strong class="role-title">${t("proLabel")}</strong>
      <span class="role-desc">${t("proDesc")}</span>
      <div class="role-actions">
        <button class="btn primary block" type="button" data-action="chooseLoginRole" data-value="pro">${t("haveAccount")}</button>
        <button class="btn ghost block" type="button" data-action="chooseRegisterRole" data-value="pro">${t("craftsmanGateRegister")}</button>
      </div>
    </article>
  </div>`;
}

function roleGate(role) {
  const isPro = role === "pro";
  return `<div class="auth-gate">
    <div class="auth-gate-head">
      <h2>${isPro ? t("loginTitle") : t("clientLoginTitle")}</h2>
      <p class="muted">${isPro ? t("proDesc") : t("clientDesc")}</p>
    </div>
    <form id="login-form" class="form">
      ${loginFields()}
      <button class="btn primary block" type="button" data-action="login">${t("loginBtn")}</button>
      <div class="form-links">
        <button class="link-btn" type="button" data-action="forgotPassword">${t("forgotPassword")}</button>
        <button class="link-btn" type="button" data-action="chooseRegisterRole" data-value="${role}">${t("noAccount")}</button>
      </div>
      <button class="btn ghost block" type="button" data-action="setAuthMode" data-value="">${t("backBtn")}</button>
    </form>
  </div>`;
}

function loginFields() {
  return `
    <div class="field">
      <label for="login-username">${t("usernameLabel")}</label>
      <input id="login-username" name="username" autocomplete="username" required autocapitalize="none" placeholder="exemple_user">
    </div>
    <div class="field">
      <label for="login-password">${t("passwordLabel")}</label>
      <input id="login-password" name="password" type="password" autocomplete="current-password" required>
    </div>`;
}

function registerScreen() {
  const role = state.register.role === "pro" ? "pro" : "client";
  return `<main class="welcome">
    ${authHeader()}
    <section class="welcome-panel welcome-panel-wide">
      <div class="welcome-brand welcome-brand-compact">
        <span class="eyebrow">${role === "pro" ? t("proLabel") : t("clientLabel")}</span>
        <h1>${role === "pro" ? t("registerTitle") : t("registerClientTitle")}</h1>
      </div>
      ${role === "pro" ? `<div class="steps" aria-label="steps">${[1, 2].map(n =>
        `<span class="step ${n < state.register.step ? "done" : n === state.register.step ? "current" : ""}"></span>`
      ).join("")}</div>` : ""}
      ${registerStep()}
      <p class="form-footnote">${t("securityNote")}</p>
    </section>
    <footer class="auth-footer">
      <a href="index.html">${t("welcomeTitle")}</a>
    </footer>
  </main>`;
}

function registerStep() {
  const data = state.register.data;
  const role = state.register.role === "pro" ? "pro" : "client";

  if (role === "pro" && state.register.step === 1) {
    return `<form id="register-form" class="form">
      <div class="field">
        <label for="reg-username">${t("usernameLabel")}</label>
        <input id="reg-username" name="username" required value="${esc(data.username)}" autocomplete="username" autocapitalize="none" placeholder="exemple_user">
        <span class="field-hint">هذا الاسم يُستخدم لتسجيل الدخول ولن يظهر للآخرين.</span>
      </div>
      <div class="field">
        <label for="reg-password">${t("passwordLabel")}</label>
        <input id="reg-password" name="password" type="password" required autocomplete="new-password" minlength="8">
      </div>
      <div class="field">
        <label for="reg-confirm">${t("confirmPasswordLabel")}</label>
        <input id="reg-confirm" name="confirm" type="password" required autocomplete="new-password" minlength="8">
      </div>
      <div class="actions inline">
        <button class="btn primary" type="button" data-action="nextRegister">${t("nextBtn")}</button>
        <button class="btn ghost" type="button" data-action="setAuthMode" data-value="">${t("backBtn")}</button>
      </div>
    </form>`;
  }

  const credentials = role === "client" ? `
    <div class="field">
      <label for="reg-username">${t("usernameLabel")}</label>
      <input id="reg-username" name="username" required value="${esc(data.username)}" autocomplete="username" autocapitalize="none" placeholder="exemple_user">
      <span class="field-hint">هذا الاسم يُستخدم لتسجيل الدخول ولن يظهر للآخرين.</span>
    </div>
    <div class="grid two">
      <div class="field">
        <label for="reg-password">${t("passwordLabel")}</label>
        <input id="reg-password" name="password" type="password" required autocomplete="new-password" minlength="8">
      </div>
      <div class="field">
        <label for="reg-confirm">${t("confirmPasswordLabel")}</label>
        <input id="reg-confirm" name="confirm" type="password" required autocomplete="new-password" minlength="8">
      </div>
    </div>` : "";

  return `<form id="register-form" class="form">
    ${credentials}
    <div class="field">
      <label for="reg-fullname">${t("fullNameLabel")}</label>
      <input id="reg-fullname" name="fullName" required value="${esc(data.fullName)}" autocomplete="name" placeholder="الاسم والنسب">
    </div>
    <div class="grid two">
      <div class="field">
        <label for="reg-phone">${t("phoneLabel")}</label>
        <input id="reg-phone" name="phone" inputmode="tel" required value="${esc(data.phone)}" autocomplete="tel" placeholder="06XXXXXXXX">
      </div>
      <div class="field">
        <label for="reg-city">${t("cityLabel")}</label>
        <input id="reg-city" name="city" list="cities" required value="${esc(data.city)}" autocomplete="address-level2" placeholder="${t("cityFilterPlaceholder")}">
      </div>
    </div>
    <datalist id="cities">${CITIES.map(city => `<option value="${esc(city)}"></option>`).join("")}</datalist>
    ${role === "pro" ? proFields(data) : ""}
    <div class="actions inline">
      <button class="btn primary" type="button" data-action="saveRegister">${t("createBtn")}</button>
      <button class="btn ghost" type="button" data-action="${role === "pro" ? "backRegister" : "setAuthMode"}" data-value="">${t("backBtn")}</button>
    </div>
  </form>`;
}

function proFields(data) {
  return `
    <div class="field">
      <label for="reg-whatsapp">${t("whatsappLabel")}</label>
      <input id="reg-whatsapp" name="whatsapp" inputmode="tel" required value="${esc(data.whatsapp)}" placeholder="06XXXXXXXX">
    </div>
    <div class="grid two">
      <div class="field">
        <label for="reg-job">${t("jobLabel")}</label>
        <select id="reg-job" name="job" required>
          ${JOBS.map(job => `<option value="${esc(job)}" ${data.job === job ? "selected" : ""}>${esc(job)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="reg-address">${t("addressLabel")}</label>
        <input id="reg-address" name="address" required value="${esc(data.address)}" placeholder="الحي، الشارع">
      </div>
    </div>
    <label class="checkbox">
      <input name="hasDiploma" type="checkbox" ${data.hasDiploma ? "checked" : ""}>
      <span>${t("showDiploma")}</span>
    </label>
    ${data.hasDiploma ? `<div class="diploma-section">
      <p class="field-hint">${t("diplomaHelp")}</p>
      <button class="btn light" type="button" data-action="sendDiploma">${t("sendDiploma")}</button>
    </div>` : ""}`;
}

function migrationScreen() {
  const legacy = state.legacyClient || {};
  return `<main class="welcome">
    ${authHeader()}
    <section class="welcome-panel welcome-panel-wide">
      <div class="welcome-brand welcome-brand-compact">
        <span class="eyebrow">${t("securityNote")}</span>
        <h1>${t("migrateTitle")}</h1>
        <p>${t("migrateSub")}</p>
      </div>
      <div class="legacy-summary">
        <div><span>${t("fullNameLabel")}</span><strong>${esc(legacy.fullName || "")}</strong></div>
        <div><span>${t("phoneLabel")}</span><strong dir="ltr">${esc(legacy.phone || "")}</strong></div>
        <div><span>${t("cityLabel")}</span><strong>${esc(legacy.city || "")}</strong></div>
      </div>
      <form id="migration-form" class="form">
        <div class="field">
          <label for="migration-username">${t("usernameLabel")}</label>
          <input id="migration-username" name="username" required autocomplete="username" autocapitalize="none" placeholder="exemple_user">
        </div>
        <div class="grid two">
          <div class="field">
            <label for="migration-password">${t("passwordLabel")}</label>
            <input id="migration-password" name="password" type="password" required autocomplete="new-password" minlength="8">
          </div>
          <div class="field">
            <label for="migration-confirm">${t("confirmPasswordLabel")}</label>
            <input id="migration-confirm" name="confirm" type="password" required autocomplete="new-password" minlength="8">
          </div>
        </div>
        <div class="actions inline">
          <button class="btn primary" type="button" data-action="migrateAccount">${t("migrateBtn")}</button>
          <button class="btn ghost" type="button" data-action="postponeMigration">${t("laterBtn")}</button>
        </div>
      </form>
    </section>
    <footer class="auth-footer">
      <a href="index.html">${t("welcomeTitle")}</a>
    </footer>
  </main>`;
}

function blockedScreen() {
  const reason = state.blocked?.reason || t("blockedNoReason");
  return `<main class="blocked-screen">
    <section class="blocked-card panel">
      <span class="blocked-icon">${icon("shield")}</span>
      <h1>${t("blockedTitle")}</h1>
      <p>${esc(reason)}</p>
      <div class="actions inline blocked-actions">
        <button class="btn primary" type="button" data-action="recoverAccount">${t("recoverBtn")}</button>
        <button class="btn ghost" type="button" data-action="logoutFromBlocked">${t("logoutBtn")}</button>
      </div>
    </section>
  </main>`;
}

function renderPrivate() {
  return `<div class="app-shell">${topbar()}${pageContent()}${bottomNav()}</div>`;
}

function topbar() {
  return `<header class="topbar">
    <button class="topbrand" type="button" data-action="home" aria-label="${t("navHome")}">
      <img src="icon-192.png" alt="">
      <span>${t("welcomeTitle")}</span>
    </button>
    <nav class="desktop-nav" aria-label="${t("navHome")}">${navButtons()}</nav>
    <button class="icon-btn notification-btn ${unreadNotifications() ? "has-unread" : ""}" type="button" data-action="notifications" aria-label="${t("navNotifications")}">
      ${icon("bell")}${unreadNotifications() ? `<span class="notif-count">${unreadNotifications()}</span>` : ""}
    </button>
    ${langSwitcher()}
  </header>`;
}

function navItems() {
  if (state.user?.role === "pro") {
    return [
      { key: "home", label: t("navHome"), short: t("navHome"), icon: "home" },
      { key: "dashboard", label: t("navDashboard"), short: t("navDashboard"), icon: "briefcase" },
      { key: "requests", label: t("navRequests"), short: t("navRequests"), icon: "notes" },
      { key: "notifications", label: t("navNotifications"), short: t("navNotifications"), icon: "bell" },
      { key: "account", label: t("navAccount"), short: t("navAccount"), icon: "user" }
    ];
  }
  return [
    { key: "home", label: t("navHome"), short: t("navHome"), icon: "home" },
    { key: "requests", label: t("navRequests"), short: t("navRequests"), icon: "notes" },
    { key: "favorite", label: t("navFav"), short: t("navFav"), icon: "heart" },
    { key: "notifications", label: t("navNotifications"), short: t("navNotifications"), icon: "bell" },
    { key: "account", label: t("navAccount"), short: t("navAccount"), icon: "user" }
  ];
}

function navButtons() {
  return navItems().map(item => `
    <button class="nav-btn ${state.screen === item.key ? "active" : ""}" type="button" data-action="${item.key}">
      ${icon(item.icon)}
      <span>${item.label}</span>
    </button>`).join("");
}

function bottomNav() {
  return `<nav class="bottom-nav" aria-label="${t("navHome")}">${navItems().map(item => `
    <button class="${state.screen === item.key ? "active" : ""}" type="button" data-action="${item.key}">
      <span class="ico">${icon(item.icon)}</span><span>${item.short}</span>
    </button>`).join("")}</nav>`;
}

function pageContent() {
  if (state.screen === "history") return historyPage();
  if (state.screen === "favorite") return favoritePage();
  if (state.screen === "account") return accountPage();
  if (state.screen === "requests") return requestsPage();
  if (state.screen === "notes") return notesPage();
  if (state.screen === "dashboard" && state.user?.role === "pro") return dashboardPage();
  if (state.screen === "notifications") return notificationsPage();
  if (state.screen === "reports") return reportsPage();
  return homePage();
}

function homePage() {
  const pros = filteredPros();
  const allPros = state.users.filter(pro => pro?.role === "pro" && pro.status !== "blocked");
  const verifiedCount = allPros.filter(pro => pro.verified).length;
  const hasFilters = Boolean(
    state.filters.search ||
    state.filters.city ||
    state.filters.job !== DEFAULT_JOB_FILTER ||
    state.filters.rating !== "all" ||
    state.filters.availability !== "all"
  );
  const featured = allPros
    .map(pro => ({ pro, rating: proRatingInfo(pro) }))
    .sort((a, b) =>
      Number(b.pro.verified) - Number(a.pro.verified) ||
      b.rating.average - a.rating.average ||
      b.rating.count - a.rating.count
    )
    .slice(0, 3)
    .map(item => item.pro);
  return `<main class="page home-page fade-in">
    ${offlineNotice()}
    <section class="home-hero">
      <div class="home-hero-copy">
        <span class="eyebrow">${t("welcomeEyebrow")}</span>
        <h1>${t("availableTitle")}</h1>
        <p>${t("availableSub")}</p>
      </div>
      <form id="home-search-form" class="home-search" role="search">
        <div class="field">
          <label class="sr-only" for="home-search">${t("searchPlaceholder")}</label>
          <input id="home-search" name="search" value="${esc(state.filters.search)}" placeholder="${t("searchPlaceholder")}" autocomplete="off">
        </div>
        <button class="btn primary" type="submit">${icon("search")}<span>${t("searchBtn")}</span></button>
      </form>
      <div class="home-stats">
        <div><strong>${allPros.length}</strong><span>${t("proLabel")}</span></div>
        <div><strong>${verifiedCount}</strong><span>${t("verifiedLabel")}</span></div>
        <div><strong>${CITIES.length}</strong><span>${t("cityLabel")}</span></div>
      </div>
    </section>

    ${!hasFilters && featured.length ? `<section class="home-section">
      <div class="section-heading">
        <div><h2 class="section-title">${t("featuredTitle")}</h2><p class="muted small">${t("sortRecommended")}</p></div>
        <button class="btn ghost sm" type="button" data-action="toggleFilter">${t("viewAll")}</button>
      </div>
      <div class="pros-grid featured-grid">${featured.map(proCard).join("")}</div>
    </section>` : ""}

    <section class="results-head">
      <div>
        <h2 class="section-title">${hasFilters ? "نتائج البحث" : t("availableTitle")}</h2>
        <p class="muted small">${pros.length} ${t("proLabel")}</p>
      </div>
      <button class="filter-toggle" type="button" data-action="toggleFilter" aria-expanded="${state.filterOpen ? "true" : "false"}">
        ${icon("filter")}
        <span>${t("filterToggle")}</span>
      </button>
    </section>

    ${state.filterOpen ? `<section class="filter-bar expanded-filters">
      <div class="field">
        <label for="filter-city">${t("cityLabel")}</label>
        <select id="filter-city" name="cityFilter">
          <option value="">${t("allCities")}</option>
          ${CITIES.map(city => `<option value="${esc(city)}" ${state.filters.city === city ? "selected" : ""}>${esc(city)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="filter-job">${t("jobLabel")}</label>
        <select id="filter-job" name="jobFilter">
          ${[DEFAULT_JOB_FILTER, ...JOBS].map(job => `<option value="${esc(job)}" ${state.filters.job === job ? "selected" : ""}>${esc(job === DEFAULT_JOB_FILTER ? t("allJobs") : job)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="filter-rating">${t("searchRating")}</label>
        <select id="filter-rating" name="ratingFilter">
          <option value="all">${t("anyRatingLabel")}</option>
          ${[5, 4, 3, 2, 1].map(value => `<option value="${value}" ${state.filters.rating === String(value) ? "selected" : ""}>${"★".repeat(value)} ${value}+</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="filter-availability">${t("availabilityFilter")}</label>
        <select id="filter-availability" name="availabilityFilter">
          <option value="all">${t("anyAvailability")}</option>
          <option value="available" ${state.filters.availability === "available" ? "selected" : ""}>${t("availableLabel")}</option>
          <option value="busy" ${state.filters.availability === "busy" ? "selected" : ""}>${t("busyLabel")}</option>
          <option value="paused" ${state.filters.availability === "paused" ? "selected" : ""}>${t("pausedLabel")}</option>
        </select>
      </div>
      <div class="field">
        <label for="filter-sort">${t("sortByLabel")}</label>
        <select id="filter-sort" name="sortFilter">
          <option value="recommended" ${state.filters.sort === "recommended" ? "selected" : ""}>${t("sortRecommended")}</option>
          <option value="rating" ${state.filters.sort === "rating" ? "selected" : ""}>${t("sortRating")}</option>
          <option value="newest" ${state.filters.sort === "newest" ? "selected" : ""}>${t("sortNewest")}</option>
        </select>
      </div>
      <div class="filter-actions">
        <button class="btn primary" type="button" data-action="applyFilters">${t("searchBtn")}</button>
        <button class="btn ghost" type="button" data-action="clearFilters">${t("clearBtn")}</button>
      </div>
    </section>` : ""}

    <section class="pros-grid">
      ${pros.length ? pros.map(proCard).join("") : emptyState("search", t("noResult"), "جرّب كلمة بحث أخرى أو امسح عوامل التصفية.", `<button class="btn ghost" type="button" data-action="clearFilters">${t("clearBtn")}</button>`)}
    </section>
  </main>`;
}

function proCard(pro) {
  const name = displayName(pro);
  const photo = safeImageUrl(pro.photoURL);
  const fav = state.favorites.includes(pro.id);
  const ratingInfo = proRatingInfo(pro);
  const badge = pro.verified
    ? `<span class="verified-badge">${t("verified")}</span>`
    : pro.verificationStatus === "pending"
      ? `<span class="badge warn">${t("pendingVerif")}</span>`
      : `<span class="trad-badge">${t("traditionalLabel")}</span>`;
  const whatsapp = String(pro.whatsapp || pro.phone || "").trim();
  const canRequest = state.user?.role === "client";
  const availability = availabilityState(pro);
  const requestable = availability !== "paused";
  const serviceCount = pro.services?.length || 0;

  return `<article class="card pro-card lift">
    <div class="pro-head">
      <div class="avatar">${photo ? `<img src="${esc(photo)}" alt="${esc(name)}" loading="lazy">` : esc(name.charAt(0) || "م")}</div>
      <div class="pro-identity">
        <div class="pro-name-row">
          <strong>${esc(name)}</strong>
          ${badge}
        </div>
        <div class="meta-row">
          <span class="job-tag">${esc(pro.job || t("proCard"))}</span>
          <span class="city-tag">${icon("location")}${esc(pro.city || t("cityLabel"))}</span>
        </div>
      </div>
      <button class="icon-btn favorite-btn ${fav ? "active" : ""}" type="button" data-action="toggleFav" data-id="${esc(pro.id)}" aria-label="${t("navFav")}" aria-pressed="${fav ? "true" : "false"}">
        ${icon("heart")}
      </button>
    </div>
    ${pro.bio ? `<p class="pro-bio">${esc(pro.bio)}</p>` : ""}
    <div class="pro-meta">
      <span class="pro-rating">
        ${ratingInfo.average
          ? `${icon("star")}<strong>${ratingInfo.average.toFixed(1)}</strong><span class="stars-display">${stars(ratingInfo.average)}</span>${ratingInfo.count ? `<span class="muted small">(${ratingInfo.count})</span>` : ""}`
          : `<span class="muted small">${t("noRating")}</span>`}
      </span>
      <span class="availability-pill ${availability === "available" ? "is-available" : "is-busy"}">${availabilityLabel(pro)}</span>
    </div>
    <div class="pro-service-summary">
      ${serviceCount ? `<span>${icon("briefcase")}${serviceCount} ${t("servicesTitle")}</span>` : ""}
      ${pro.workingHours ? `<span>${icon("history")}${esc(pro.workingHours)}</span>` : ""}
    </div>
    <div class="card-actions">
      ${canRequest ? `<button class="btn primary" type="button" data-action="openRequest" data-id="${esc(pro.id)}" ${requestable ? "" : "disabled"}>
        ${icon("send")}<span>${t("requestServiceBtn")}</span>
      </button>` : ""}
      <button class="btn green" type="button" data-action="whatsapp" data-id="${esc(pro.id)}" data-value="${esc(whatsapp)}" ${whatsapp ? "" : "disabled"}>
        ${icon("chat")}<span>${t("whatsappBtn")}</span>
      </button>
    </div>
    <div class="card-foot">
      <button class="btn light sm" type="button" data-action="showPro" data-id="${esc(pro.id)}">${icon("eye")}<span>${t("viewProfile")}</span></button>
      <button class="btn ghost sm" type="button" data-action="reportUser" data-id="${esc(pro.id)}">${icon("alert")}<span>${t("reportBtn")}</span></button>
    </div>
  </article>`;
}

function renderProModal(pro) {
  const existing = document.getElementById("pro-modal");
  if (existing) existing.remove();
  const name = displayName(pro);
  const photo = safeImageUrl(pro.photoURL);
  const badge = pro.verified
    ? `<span class="verified-badge">${t("verified")}</span>`
    : pro.verificationStatus === "pending"
      ? `<span class="badge warn">${t("pendingVerif")}</span>`
      : `<span class="trad-badge">${t("traditionalLabel")}</span>`;
  const ratingInfo = proRatingInfo(pro);
  const photos = (pro.workPhotos || []).map(safeImageUrl).filter(Boolean);
  const services = pro.services || [];
  const reviews = state.reviews
    .filter(review => review.status === "published" && review.proUid === (pro.uid || pro.docId || pro.id))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 5);
  const canRequest = state.user?.role === "client";
  const availability = availabilityState(pro);
  const requestable = availability !== "paused";

  const div = document.createElement("div");
  div.className = "modal-overlay";
  div.id = "pro-modal";
  div.innerHTML = `<div class="modal pro-modal-wide" role="dialog" aria-modal="true" aria-labelledby="pro-modal-title">
    <div class="modal-head">
      <div class="pro-head">
        <div class="avatar">${photo ? `<img src="${esc(photo)}" alt="${esc(name)}">` : esc(name.charAt(0) || "م")}</div>
        <div>
          <h2 id="pro-modal-title">${esc(name)}</h2>
          <div class="meta-row">${badge}<span class="availability-pill ${availability === "available" ? "is-available" : "is-busy"}">${availabilityLabel(pro)}</span></div>
        </div>
      </div>
      <button class="icon-btn" type="button" data-action="closeProModal" aria-label="${t("cancelBtn")}">${icon("close")}</button>
    </div>
    <div class="modal-body">
      <div class="pro-modal-rating">
        ${ratingInfo.average
          ? `${icon("star")}<strong>${ratingInfo.average.toFixed(1)} / 5</strong><span class="stars-display">${stars(ratingInfo.average)}</span><span class="muted small">${ratingInfo.count} ${t("reviewsTitle")}</span>`
          : `<span class="muted">${t("noRating")}</span>`}
      </div>
      ${pro.bio ? `<p class="pro-bio-full">${esc(pro.bio)}</p>` : ""}
      <div class="field-group">
        <div class="field"><label>${t("jobLabel")}</label><span>${esc(pro.job || "-")}</span></div>
        <div class="field"><label>${t("cityLabel")}</label><span>${esc(pro.city || "-")}</span></div>
        <div class="field"><label>${t("addressLabel")}</label><span>${esc(pro.address || "-")}</span></div>
        <div class="field"><label>${t("workingHoursLabel")}</label><span>${esc(pro.workingHours || "-")}</span></div>
        <div class="field"><label>${t("phoneLabel")}</label><span dir="ltr">${esc(pro.phone || "-")}</span></div>
        <div class="field"><label>${t("whatsappLabel")}</label><span dir="ltr">${esc(pro.whatsapp || pro.phone || "-")}</span></div>
      </div>
      ${services.length ? `<div class="services-section">
        <h3>${t("servicesTitle")}</h3>
        <div class="services-list">${services.map(service => `
          <div class="service-item">
            <div><strong>${esc(service.title)}</strong>${service.description ? `<p class="muted small">${esc(service.description)}</p>` : ""}</div>
            ${servicePriceLabel(service) ? `<span class="service-price">${esc(servicePriceLabel(service))}</span>` : ""}
          </div>`).join("")}</div>
      </div>` : ""}
      ${photos.length ? `<div class="gallery-section">
        <label class="gallery-label">${t("portfolioTitle")}</label>
        <div class="gallery-thumbs">${photos.map((url, i) => `<button class="gallery-thumb-btn" type="button" data-action="openGallery" data-id="${esc(pro.id)}" data-value="${i}"><img src="${esc(url)}" alt="" loading="lazy" class="gallery-thumb"></button>`).join("")}</div>
      </div>` : ""}
      <div class="reviews-section">
        <h3>${t("reviewsTitle")}</h3>
        ${reviews.length ? reviews.map(review => `<article class="review-item">
          <div class="review-head"><strong>${esc(review.clientName || t("clientLabel"))}</strong><span class="stars-display">${stars(review.rating)}</span></div>
          ${review.comment ? `<p>${esc(review.comment)}</p>` : ""}
          <span class="muted small">${esc(formatDate(review.createdAt))}</span>
        </article>`).join("") : `<p class="muted small">${t("noReviews")}</p>`}
      </div>
    </div>
    <div class="modal-foot">
      <div class="row-actions">
        ${canRequest ? `<button class="btn primary" type="button" data-action="openRequest" data-id="${esc(pro.id)}" ${requestable ? "" : "disabled"}>${icon("send")}<span>${t("requestServiceBtn")}</span></button>` : ""}
        <button class="btn ghost" type="button" data-action="call" data-id="${esc(pro.id)}" data-value="${esc(pro.phone || "")}">${icon("phone")}<span>${t("callBtn")}</span></button>
        <button class="btn green" type="button" data-action="whatsapp" data-id="${esc(pro.id)}" data-value="${esc(pro.whatsapp || pro.phone || "")}">${icon("chat")}<span>${t("whatsappBtn")}</span></button>
        <button class="btn ghost" type="button" data-action="reportUser" data-id="${esc(pro.id)}">${icon("alert")}<span>${t("reportBtn")}</span></button>
      </div>
    </div>
  </div>`;
  document.body.appendChild(div);
  div.addEventListener("click", (event) => {
    if (event.target === div) div.remove();
  });
}

function galleryPhotosForId(id) {
  const pro = state.users.find(item => item.id === id || item.docId === id || item.uid === id);
  if (pro) return (pro.workPhotos || []).map(safeImageUrl).filter(Boolean);
  const request = state.requests.find(item => item.docId === id || item.id === id);
  if (request) return (request.photos || []).map(safeImageUrl).filter(Boolean);
  if (state.user && (state.user.id === id || state.user.docId === id || state.user.uid === id)) {
    return (state.user.workPhotos || []).map(safeImageUrl).filter(Boolean);
  }
  return [];
}

function renderGallery(pro, index) {
  const existing = document.getElementById("gallery-overlay");
  if (existing) existing.remove();
  const photos = (pro.workPhotos || []).map(safeImageUrl).filter(Boolean);
  if (!photos.length) return;
  const safeIndex = Math.max(0, Math.min(photos.length - 1, Number(index) || 0));

  const div = document.createElement("div");
  div.className = "gallery-overlay";
  div.id = "gallery-overlay";
  div.innerHTML = `
    <button class="gallery-close" type="button" data-action="closeGallery" aria-label="${t("cancelBtn")}">${icon("close")}</button>
    <button class="gallery-nav gallery-prev" type="button" data-action="galleryPrev" data-id="${esc(pro.id)}" data-value="${safeIndex}" aria-label="previous">‹</button>
    <div class="gallery-image-wrap"><img src="${esc(photos[safeIndex])}" alt="" class="gallery-image" id="gallery-img"></div>
    <button class="gallery-nav gallery-next" type="button" data-action="galleryNext" data-id="${esc(pro.id)}" data-value="${safeIndex}" aria-label="next">›</button>
    <div class="gallery-counter">${safeIndex + 1} / ${photos.length}</div>`;
  document.body.appendChild(div);
  div.addEventListener("click", (event) => {
    if (event.target === div) div.remove();
  });
}

function historyPage() {
  const rows = state.history.map(id => state.users.find(pro => pro.id === id)).filter(Boolean);
  return pageList(t("navHistory"), rows, t("emptyHistory"), "history");
}

function favoritePage() {
  const rows = state.favorites.map(id => state.users.find(pro => pro.id === id)).filter(Boolean);
  return pageList(t("navFav"), rows, t("emptyFav"), "heart");
}

function pageList(title, rows, emptyText, iconName) {
  return `<main class="page fade-in">
    <div class="page-heading">
      <h1>${title}</h1>
      <p class="muted">${rows.length} ${t("proLabel")}</p>
    </div>
    ${rows.length ? `<section class="pros-grid">${rows.map(proCard).join("")}</section>` : emptyState(iconName, emptyText, "", `<button class="btn primary" type="button" data-action="home">${t("navHome")}</button>`)}
  </main>`;
}

function accountPage() {
  const user = state.user;
  const languageCodes = Object.keys(LANGUAGES);
  const reports = state.reports.slice(0, 5);
  return `<main class="page account-page fade-in">
    <div class="page-heading">
      <h1>${t("settingsTitle")}</h1>
      <p class="muted">${t("securityNote")}</p>
    </div>
    <section class="grid two account-grid">
      <article class="panel account-card">
        <h2 class="section-title">${t("accountSection")}</h2>
        ${state.editingAccount ? accountForm(user) : accountInfo(user)}
      </article>
      <article class="panel settings-card">
        <h2 class="section-title">${t("languageSection")}</h2>
        <div class="lang-options">${languageCodes.map(code => `
          <button class="btn ${state.lang === code ? "primary" : "ghost"} sm" type="button" data-action="setLang" data-value="${code}">${LANGUAGES[code]}</button>
        `).join("")}</div>
        <hr>
        <div class="account-shortcuts">
          ${user.role === "pro" ? `<button class="btn ghost block" type="button" data-action="dashboard">${icon("briefcase")}<span>${t("navDashboard")}</span></button>` : ""}
          <button class="btn ghost block" type="button" data-action="requests">${icon("notes")}<span>${t("navRequests")}</span></button>
          <button class="btn ghost block" type="button" data-action="reports">${icon("alert")}<span>${t("navReports")}</span></button>
          ${user.role === "client" ? `<button class="btn ghost block" type="button" data-action="notes">${icon("notes")}<span>${t("navNotes")}</span></button>` : ""}
          ${user.role === "client" ? `<button class="btn ghost block" type="button" data-action="favorite">${icon("heart")}<span>${t("navFav")}</span></button>` : ""}
        </div>
        <hr>
        <button class="btn ghost block" type="button" data-action="helpWhatsapp">${icon("chat")}<span>${t("feedbackHelp")}</span></button>
        <hr>
        <div class="actions inline">
          <button class="btn primary" type="button" data-action="editAccount">${t("editInfoBtn")}</button>
          <button class="btn ghost" type="button" data-action="logout">${t("logoutBtn")}</button>
        </div>
        <div class="danger-zone">
          <p class="muted small">${t("securityNote")}</p>
          <button class="btn danger solid block" type="button" data-action="deleteAccount">${t("deleteBtn")}</button>
        </div>
      </article>
    </section>
    <section class="panel reports-panel">
      <div class="section-heading">
        <div><h2 class="section-title">${t("reportsTitle")}</h2><p class="muted small">${t("navReports")}</p></div>
        <button class="btn ghost sm" type="button" data-action="reports">${t("viewAll")}</button>
      </div>
      ${reports.length ? reports.map(report => `
        <article class="report-row">
          <div>
            <strong>${esc(report.reason || (report.kind === "complaint" ? t("complaintTitle") : t("reportTitle")))}</strong>
            <p class="muted small">${esc(report.kind === "complaint" ? t("complaintTitle") : t("reportTitle"))} · ${esc(formatDate(report.createdAt))}</p>
          </div>
          <span class="status-badge report-${esc(report.status)}">${esc(reportStatusLabel(report.status))}</span>
        </article>`).join("") : `<p class="muted">${t("noReports")}</p>`}
    </section>
  </main>`;
}

function accountInfo(user) {
  const photo = safeImageUrl(user.photoURL);
  const name = displayName(user);
  const verification = user.role === "pro"
    ? (user.verified ? t("verified") : user.verificationStatus === "pending" ? t("pendingVerif") : user.verificationStatus === "rejected" ? t("verificationRejected") : t("traditionalLabel"))
    : t("clientLabel");
  const badgeClass = user.verified ? "verified-badge" : user.verificationStatus === "pending" ? "badge warn" : "trad-badge";
  return `
    <div class="profile-head">
      <div class="avatar big">${photo ? `<img src="${esc(photo)}" alt="${esc(name)}">` : esc(name.charAt(0) || "م")}</div>
      <div>
        <strong>${esc(name)}</strong>
        <p class="muted">${user.username ? `@${esc(user.username)}` : t("clientLabel")}</p>
        <span class="${badgeClass}">${esc(verification)}</span>
      </div>
    </div>
    <div class="info-list">
      <div class="info-row"><span>${t("phoneLabel")}</span><strong dir="ltr">${esc(user.phone || "-")}</strong></div>
      ${user.role === "pro" ? `<div class="info-row"><span>${t("whatsappLabel")}</span><strong dir="ltr">${esc(user.whatsapp || "-")}</strong></div>` : ""}
      <div class="info-row"><span>${t("cityLabel")}</span><strong>${esc(user.city || "-")}</strong></div>
      ${user.role === "pro" ? `<div class="info-row"><span>${t("jobLabel")}</span><strong>${esc(user.job || "-")}</strong></div>
      <div class="info-row"><span>${t("addressLabel")}</span><strong>${esc(user.address || "-")}</strong></div>
      <div class="info-row"><span>${t("workingHoursLabel")}</span><strong>${esc(user.workingHours || "-")}</strong></div>
      <div class="info-row"><span>${t("availabilityLabel")}</span><strong>${esc(availabilityLabel(user))}</strong></div>` : ""}
    </div>`;
}

function accountForm(user) {
  return `<form id="account-form" class="form">
    <div class="field">
      <label for="account-fullname">${t("fullNameLabel")}</label>
      <input id="account-fullname" name="fullName" value="${esc(displayName(user))}" autocomplete="name" required>
    </div>
    <div class="field">
      <label for="account-phone">${t("phoneLabel")}</label>
      <input id="account-phone" name="phone" value="${esc(user.phone || "")}" inputmode="tel" autocomplete="tel" required>
    </div>
    <div class="field">
      <label for="account-city">${t("cityLabel")}</label>
      <input id="account-city" name="city" list="account-cities" value="${esc(user.city || "")}" autocomplete="address-level2" required>
    </div>
    <datalist id="account-cities">${CITIES.map(city => `<option value="${esc(city)}"></option>`).join("")}</datalist>
    ${user.role === "pro" ? `<div class="field">
      <label for="account-whatsapp">${t("whatsappLabel")}</label>
      <input id="account-whatsapp" name="whatsapp" value="${esc(user.whatsapp || "")}" inputmode="tel" required>
    </div>
    <div class="field">
      <label for="account-job">${t("jobLabel")}</label>
      <select id="account-job" name="job">${JOBS.map(job => `<option value="${esc(job)}" ${user.job === job ? "selected" : ""}>${esc(job)}</option>`).join("")}</select>
    </div>
    <div class="field">
      <label for="account-address">${t("addressLabel")}</label>
      <input id="account-address" name="address" value="${esc(user.address || "")}" required>
    </div>
    <div class="field">
      <label for="account-photo">${t("photosLabel")} (URL)</label>
      <input id="account-photo" name="photoURL" type="url" value="${esc(user.photoURL || "")}" placeholder="https://...">
    </div>
    <div class="field">
      <label for="account-photo-file">${t("uploadPhotosLabel")}</label>
      <input id="account-photo-file" name="photoFile" type="file" accept="image/jpeg,image/png,image/webp" data-preview-target="account-photo-preview">
      <div class="upload-preview" id="account-photo-preview" ${safeImageUrl(user.photoURL) ? "" : "hidden"}><img src="${esc(safeImageUrl(user.photoURL))}" alt=""></div>
      <span class="field-hint">${t("photosHint")}</span>
      ${uploadStatusMarkup()}
    </div>
    <div class="field">
      <label for="account-bio">${t("descriptionLabel")}</label>
      <textarea id="account-bio" name="bio" maxlength="500" placeholder="${t("descriptionHint")}">${esc(user.bio || "")}</textarea>
    </div>
    <div class="field">
      <label for="account-hours">${t("workingHoursLabel")}</label>
      <input id="account-hours" name="workingHours" value="${esc(user.workingHours || "")}" maxlength="120" placeholder="09:00 - 18:00">
    </div>` : ""}
    <div class="actions inline">
      <button class="btn primary" type="button" data-action="saveAccount" ${state.busy ? "disabled" : ""}>${state.busy ? t("busyMessage") : t("saveBtn")}</button>
      <button class="btn ghost" type="button" data-action="cancelEdit">${t("cancelBtn")}</button>
    </div>
  </form>`;
}

function requestsForRole() {
  if (!state.user) return [];
  const uid = state.user.uid;
  return state.requests.filter(request =>
    state.user.role === "pro"
      ? request.proUid === uid || (!request.proUid && request.proId === state.user.id)
      : request.clientUid === uid || (!request.clientUid && request.clientId === state.user.id)
  );
}

function requestsPage() {
  const all = requestsForRole();
  const activeStatuses = ["new", "quoted", "accepted"];
  const active = all.filter(request => activeStatuses.includes(request.status));
  const past = all.filter(request => !activeStatuses.includes(request.status));
  const rows = state.requestTab === "past" ? past : active;
  const counterpartLabel = state.user?.role === "pro" ? t("clientLabel") : t("proLabel");

  return `<main class="page fade-in">
    <div class="page-heading">
      <h1>${t("requestsTitle")}</h1>
      <p class="muted">${state.user?.role === "pro" ? t("dashboardTitle") : t("availableSub")}</p>
    </div>
    <div class="segmented-tabs">
      <button class="segmented-tab ${state.requestTab === "active" ? "active" : ""}" type="button" data-action="requestTab" data-value="active">${t("activeRequests")} <span class="tab-count">${active.length}</span></button>
      <button class="segmented-tab ${state.requestTab === "past" ? "active" : ""}" type="button" data-action="requestTab" data-value="past">${t("pastRequests")} <span class="tab-count">${past.length}</span></button>
    </div>
    ${rows.length ? `<section class="requests-list">${rows.map(request => requestCard(request, counterpartLabel)).join("")}</section>`
      : emptyState("notes", t("noRequests"), "", `<button class="btn ghost" type="button" data-action="home">${t("navHome")}</button>`)}
  </main>`;
}

function requestCard(request, counterpartLabel) {
  const docId = request.docId || request.id;
  const pro = state.user?.role === "client" ? proForRequest(request) : null;
  const otherName = state.user?.role === "pro"
    ? (request.clientName || counterpartLabel)
    : (pro ? displayName(pro) : (request.proName || counterpartLabel));
  const quote = request.quoteAmount !== null && request.quoteAmount !== undefined
    ? `<span class="request-quote">${esc(String(request.quoteAmount))} درهم</span>` : "";
  const review = reviewForRequest(docId);
  return `<article class="panel request-card">
    <div class="request-head">
      <div>
        <div class="meta-row">
          <span class="${statusClass(request.status)}">${esc(requestStatusLabel(request.status))}</span>
          <span class="muted small">${esc(formatDate(request.createdAt))}</span>
        </div>
        <strong>${esc(otherName)}</strong>
        <p class="muted small">${esc(request.job || "")} · ${esc(request.city || "")}${request.address ? ` · ${esc(request.address)}` : ""}</p>
      </div>
      ${state.user?.role === "pro" && request.clientPhone
        ? `<a class="btn ghost sm" href="tel:${esc(String(request.clientPhone).replace(/[^\d+]/g, ""))}">${icon("phone")}${esc(request.clientPhone)}</a>`
        : ""}
    </div>
    ${request.description ? `<p class="request-description">${esc(request.description)}</p>` : ""}
    <div class="request-meta-row">
      ${quote}
      ${request.preferredDate ? `<span class="meta-chip">${icon("history")}${esc(request.preferredDate)}</span>` : ""}
      ${request.photos?.length ? `<span class="meta-chip">${icon("image")}${request.photos.length}</span>` : ""}
      ${review ? `<span class="meta-chip">${icon("star")}${esc(review.status === "published" ? t("reviewStatusPublished") : review.status === "rejected" ? t("reviewStatusRejected") : t("reviewPending"))}</span>` : ""}
    </div>
    <div class="request-foot">
      <button class="btn primary sm" type="button" data-action="openRequestDetail" data-id="${esc(docId)}">${t("requestDetails")}</button>
      ${requestActionsHtml(request, true)}
    </div>
  </article>`;
}

function requestActionsHtml(request, compact = false) {
  if (!request) return "";
  const size = compact ? "sm" : "";
  const actions = [];
  if (state.user?.role === "client") {
    if (request.status === "quoted") {
      actions.push(`<button class="btn green ${size}" type="button" data-action="acceptQuote" data-id="${esc(request.docId || request.id)}">${icon("check")}<span>${t("acceptQuote")}</span></button>`);
    }
    if (["new", "quoted", "accepted"].includes(request.status)) {
      actions.push(`<button class="btn danger ghost ${size}" type="button" data-action="cancelRequest" data-id="${esc(request.docId || request.id)}">${t("cancelRequest")}</button>`);
    }
    if (request.status === "completed" && !reviewForRequest(request.docId || request.id)) {
      actions.push(`<button class="btn primary ${size}" type="button" data-action="openReview" data-id="${esc(request.docId || request.id)}">${icon("star")}<span>${t("reviewRequest")}</span></button>`);
    }
    if (["completed", "declined", "cancelled"].includes(request.status)) {
      actions.push(`<button class="btn ghost ${size}" type="button" data-action="reRequest" data-id="${esc(request.proId || request.proDocId)}">${t("reRequest")}</button>`);
    }
    if (["accepted", "completed"].includes(request.status)) {
      actions.push(`<button class="btn warn ghost ${size}" type="button" data-action="openComplaint" data-id="${esc(request.docId || request.id)}">${t("complaintBtn")}</button>`);
    }
  } else if (state.user?.role === "pro") {
    if (["new", "quoted"].includes(request.status)) {
      actions.push(`<button class="btn primary ${size}" type="button" data-action="openQuote" data-id="${esc(request.docId || request.id)}">${t("sendQuote")}</button>`);
    }
    if (request.status === "new") {
      actions.push(`<button class="btn green ${size}" type="button" data-action="acceptRequest" data-id="${esc(request.docId || request.id)}">${t("acceptRequest")}</button>`);
    }
    if (["new", "quoted"].includes(request.status)) {
      actions.push(`<button class="btn danger ghost ${size}" type="button" data-action="declineRequest" data-id="${esc(request.docId || request.id)}">${t("declineRequest")}</button>`);
    }
    if (request.status === "accepted") {
      actions.push(`<button class="btn primary ${size}" type="button" data-action="completeRequest" data-id="${esc(request.docId || request.id)}">${icon("checkCircle")}<span>${t("completeRequest")}</span></button>`);
    }
  }
  return actions.join("");
}

function proForRequest(request) {
  return state.users.find(pro =>
    (request.proUid && pro.uid === request.proUid) ||
    (request.proDocId && pro.docId === request.proDocId) ||
    (request.proId && pro.id === request.proId)
  ) || null;
}

function dashboardPage() {
  const user = state.user;
  if (!user || user.role !== "pro") return homePage();
  const requests = requestsForRole();
  const stats = {
    total: requests.length,
    new: requests.filter(request => ["new", "quoted"].includes(request.status)).length,
    accepted: requests.filter(request => request.status === "accepted").length,
    completed: requests.filter(request => request.status === "completed").length,
    declined: requests.filter(request => request.status === "declined").length,
    cancelled: requests.filter(request => request.status === "cancelled").length
  };
  const ratingInfo = proRatingInfo(user);
  const reviews = state.reviews
    .filter(review => review.status === "published" && review.proUid === user.uid)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const verification = user.verified
    ? `<span class="verified-badge">${t("verified")}</span>`
    : user.verificationStatus === "pending"
      ? `<span class="badge warn">${t("pendingVerif")}</span>`
      : user.verificationStatus === "rejected"
        ? `<span class="badge danger">${t("verificationRejected")}</span>`
        : `<span class="trad-badge">${t("verificationNone")}</span>`;
  const canSubmitVerification = !user.verified && user.verificationStatus !== "pending";

  return `<main class="page dashboard-page fade-in">
    <div class="page-heading">
      <h1>${t("dashboardTitle")}</h1>
      <p class="muted">${esc(user.job || "")} · ${esc(user.city || "")}</p>
    </div>

    <section class="stats-grid dashboard-stats">
      ${statTile("notes", t("statsOrders"), stats.total)}
      ${statTile("clock", t("statusNew"), stats.new, "warn")}
      ${statTile("check", t("statusAccepted"), stats.accepted)}
      ${statTile("checkCircle", t("statsCompleted"), stats.completed, "success")}
      ${statTile("star", t("statsAverage"), ratingInfo.average ? ratingInfo.average.toFixed(1) : "—")}
      ${statTile("users", t("statsReviews"), ratingInfo.count)}
    </section>

    <section class="grid two dashboard-grid">
      <article class="panel">
        <div class="panel-head"><div><h2>${t("profileTitle")}</h2><p class="muted small">${t("availableSub")}</p></div>${verification}</div>
        <form id="pro-settings-form" class="form">
          <div class="grid two">
            <div class="field">
              <label for="pro-availability">${t("availabilityLabel")}</label>
              <select id="pro-availability" name="availability">
                <option value="available" ${user.availability === "available" ? "selected" : ""}>${t("availableLabel")}</option>
                <option value="busy" ${user.availability === "busy" ? "selected" : ""}>${t("busyLabel")}</option>
                <option value="paused" ${user.availability === "paused" ? "selected" : ""}>${t("pausedLabel")}</option>
              </select>
            </div>
            <div class="field">
              <label for="pro-hours">${t("workingHoursLabel")}</label>
              <input id="pro-hours" name="workingHours" value="${esc(user.workingHours || "")}" maxlength="120" placeholder="09:00 - 18:00">
            </div>
          </div>
          <label class="checkbox">
            <input name="acceptingRequests" type="checkbox" ${user.acceptingRequests !== false ? "checked" : ""}>
            <span>${t("acceptingRequestsLabel")}</span>
          </label>
          <div class="field">
            <label for="pro-bio">${t("descriptionLabel")}</label>
            <textarea id="pro-bio" name="bio" maxlength="500" placeholder="${t("descriptionHint")}">${esc(user.bio || "")}</textarea>
          </div>
          <button class="btn primary" type="button" data-action="saveProSettings" ${state.busy ? "disabled" : ""}>${state.busy ? t("busyMessage") : t("saveBtn")}</button>
        </form>
      </article>

      <article class="panel">
        <div class="panel-head"><div><h2>${t("verificationTitle")}</h2><p class="muted small">${t("securityNote")}</p></div>${verification}</div>
        ${state.verification ? `<div class="verification-summary">
          <div class="info-row"><span>${t("requestStatus")}</span><strong>${esc(verificationRequestLabel(state.verification.status || "pending"))}</strong></div>
          <div class="info-row"><span>${t("documentTypeLabel")}</span><strong>${esc(state.verification.documentType || "-")}</strong></div>
          <div class="info-row"><span>${t("preferredDateLabel")}</span><strong>${esc(formatDate(state.verification.submittedAt))}</strong></div>
          ${state.verification.adminNote ? `<div class="info-row"><span>${t("commentLabel")}</span><strong>${esc(state.verification.adminNote)}</strong></div>` : ""}
        </div>` : `<p class="muted">${t("verificationNone")}</p>`}
        ${canSubmitVerification ? `<button class="btn primary block" type="button" data-action="openVerification">${icon("shield")}<span>${t("requestVerification")}</span></button>` : ""}
      </article>
    </section>

    <section class="panel">
      <div class="panel-head"><div><h2>${t("servicesTitle")}</h2><p class="muted small">${t("servicesTitle")}</p></div></div>
      <div class="services-list">${(user.services || []).length ? user.services.map(service => `
        <div class="service-item">
          <div><strong>${esc(service.title)}</strong>${service.description ? `<p class="muted small">${esc(service.description)}</p>` : ""}</div>
          <div class="row-actions">
            ${servicePriceLabel(service) ? `<span class="service-price">${esc(servicePriceLabel(service))}</span>` : ""}
            <button class="btn danger ghost sm" type="button" data-action="removeService" data-id="${esc(service.id)}">${icon("trash")}<span>${t("deleteBtnShort")}</span></button>
          </div>
        </div>`).join("") : `<p class="muted">${t("noResult")}</p>`}</div>
      <form id="service-form" class="form inline-form">
        <div class="field"><label for="service-title">${t("serviceTitle")}</label><input id="service-title" name="serviceTitle" maxlength="100" required></div>
        <div class="field"><label for="service-price">${t("servicePrice")}</label><input id="service-price" name="servicePrice" maxlength="60" placeholder="150"></div>
        <div class="field"><label for="service-desc">${t("serviceDesc")}</label><input id="service-desc" name="serviceDescription" maxlength="300"></div>
        <button class="btn primary" type="button" data-action="addService">${icon("plus")}<span>${t("addService")}</span></button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-head"><div><h2>${t("portfolioTitle")}</h2><p class="muted small">${t("photosLabel")}</p></div></div>
      <div class="gallery-thumbs portfolio-thumbs">${(user.workPhotos || []).length ? user.workPhotos.map((url, index) => `
        <div class="portfolio-thumb-wrap">
          <button class="gallery-thumb-btn" type="button" data-action="openOwnGallery" data-value="${index}"><img src="${esc(url)}" alt="" loading="lazy" class="gallery-thumb"></button>
          <button class="portfolio-remove" type="button" data-action="removeOwnWorkPhoto" data-value="${index}" aria-label="${t("deleteBtnShort")}">${icon("close")}</button>
        </div>`).join("") : `<p class="muted">${t("noResult")}</p>`}</div>
      <form id="portfolio-form" class="form inline-form">
        <div class="field"><label for="portfolio-url">${t("photosLabel")} (URL)</label><input id="portfolio-url" name="workPhotoUrl" type="url" placeholder="https://..."></div>
        <div class="field"><label for="portfolio-file">${t("uploadPhotosLabel")}</label><input id="portfolio-file" name="workPhotoFile" type="file" accept="image/jpeg,image/png,image/webp" data-preview-target="portfolio-photo-preview"><div class="upload-preview" id="portfolio-photo-preview" hidden></div><span class="field-hint">${t("photosHint")}</span>${uploadStatusMarkup()}</div>
        <button class="btn primary" type="button" data-action="addOwnWorkPhoto" ${state.busy ? "disabled" : ""}>${icon("plus")}<span>${t("saveBtnShort")}</span></button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-head"><div><h2>${t("reviewsTitle")}</h2><p class="muted small">${ratingInfo.count} ${t("statsReviews")}</p></div>${ratingInfo.average ? `<strong class="rating-big">${ratingInfo.average.toFixed(1)} ★</strong>` : ""}</div>
      ${reviews.length ? reviews.slice(0, 8).map(review => `<article class="review-item">
        <div class="review-head"><strong>${esc(review.clientName || t("clientLabel"))}</strong><span class="stars-display">${stars(review.rating)}</span></div>
        ${review.comment ? `<p>${esc(review.comment)}</p>` : ""}
        <span class="muted small">${esc(formatDate(review.createdAt))}</span>
      </article>`).join("") : `<p class="muted">${t("noReviews")}</p>`}
    </section>
  </main>`;
}

function statTile(iconName, label, value, tone = "") {
  return `<article class="card stat ${tone}"><span class="stat-icon">${icon(iconName)}</span><div><strong>${esc(String(value))}</strong><span>${esc(label)}</span></div></article>`;
}

function notificationsPage() {
  const notifications = state.notifications;
  return `<main class="page fade-in">
    <div class="page-heading">
      <h1>${t("notificationsTitle")}</h1>
      <p class="muted">${unreadNotifications()} ${t("unreadLabel")}</p>
    </div>
    ${notifications.length ? `<div class="section-heading">
      <span></span>
      <button class="btn ghost sm" type="button" data-action="markAllRead" ${unreadNotifications() ? "" : "disabled"}>${t("markAllRead")}</button>
    </div>
    <section class="notifications-list">${notifications.map(notification => `
      <article class="panel notification-card ${notification.read ? "read" : "unread"}">
        <div class="notification-main">
          <span class="notification-icon">${icon("bell")}</span>
          <div>
            <strong>${esc(notification.title)}</strong>
            ${notification.body ? `<p class="muted small">${esc(notification.body)}</p>` : ""}
            <span class="muted small">${esc(formatDate(notification.createdAt))}</span>
          </div>
        </div>
        <div class="row-actions">
          ${notification.requestId ? `<button class="btn ghost sm" type="button" data-action="openNotification" data-id="${esc(notification.docId)}">${t("requestDetails")}</button>` : ""}
          <button class="btn ghost sm" type="button" data-action="deleteNotification" data-id="${esc(notification.docId)}" aria-label="${t("deleteBtnShort")}">${icon("trash")}</button>
        </div>
      </article>`).join("")}</section>`
      : emptyState("bell", t("noNotifications"), "")}
  </main>`;
}

function reportsPage() {
  const reports = state.reports;
  return `<main class="page fade-in">
    <div class="page-heading">
      <h1>${t("reportsTitle")}</h1>
      <p class="muted">${t("reportsSub")}</p>
    </div>
    ${reports.length ? `<section class="reports-list">${reports.map(report => `
      <article class="panel report-card">
        <div class="request-head">
          <div>
            <div class="meta-row">
              <span class="status-badge report-${esc(report.status)}">${esc(reportStatusLabel(report.status))}</span>
              <span class="muted small">${esc(formatDate(report.createdAt))}</span>
            </div>
            <strong>${esc(report.kind === "complaint" ? t("complaintTitle") : t("reportTitle"))}</strong>
            <p class="muted small">${esc(report.reason)}</p>
          </div>
        </div>
        ${report.details ? `<p>${esc(report.details)}</p>` : ""}
        ${report.resolution ? `<div class="resolution-box"><strong>${t("resolutionLabel")}</strong><p>${esc(report.resolution)}</p></div>` : ""}
      </article>`).join("")}</section>` : emptyState("alert", t("noReports"), "")}
  </main>`;
}

function notesPage() {
  return `<main class="page fade-in">
    <div class="page-heading">
      <h1>${t("notesTitle")}</h1>
      <p class="muted">${t("securityNote")}</p>
    </div>
    <section class="panel notes-panel">
      <div class="field">
        <label for="notes-textarea">${t("notesTitle")}</label>
        <textarea id="notes-textarea" name="notes" maxlength="20000">${esc(state.notes)}</textarea>
      </div>
      <button class="btn primary" type="button" data-action="saveNotes">${t("saveNoteBtn")}</button>
    </section>
  </main>`;
}

function offlineNotice() {
  return state.isOnline ? "" : `<section class="offline-banner" role="status">${t("offlineBanner")}</section>`;
}

function emptyState(iconName, title, text, action = "") {
  return `<div class="empty">
    ${icon(iconName)}
    <strong>${esc(title)}</strong>
    ${text ? `<span>${esc(text)}</span>` : ""}
    ${action}
  </div>`;
}

/* --------------------------------------------------------------------------
   Modals: service requests, quotes, reviews, reports, verification
   -------------------------------------------------------------------------- */
function appendModal(id, html) {
  document.getElementById(id)?.remove();
  const div = document.createElement("div");
  div.className = "modal-overlay";
  div.id = id;
  div.innerHTML = html;
  document.body.appendChild(div);
  div.addEventListener("click", (event) => {
    if (event.target === div) div.remove();
  });
  return div;
}

function openRequestModal(proId, prefill = {}) {
  if (!state.user) return fail(t("loginRequired"));
  if (state.user.role !== "client") return fail("الطلبات متاحة لحسابات الزبناء.");
  const pro = state.users.find(item => item.id === proId || item.docId === proId || item.uid === proId);
  if (!pro) return fail("هذا الحرفي غير متوفر.");
  if (pro.acceptingRequests === false || pro.availability === "paused") return fail("هذا الحرفي لا يستقبل طلبات جديدة حالياً.");
  state.requestDraft = { proId: pro.id, prefill };
  const city = prefill.city || state.user.city || pro.city || "";
  appendModal("request-modal", `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="request-modal-title">
    <div class="modal-head">
      <div><span class="eyebrow">${esc(pro.job || t("proCard"))}</span><h2 id="request-modal-title">${t("requestFormTitle")} · ${esc(displayName(pro))}</h2></div>
      <button class="icon-btn" type="button" data-action="closeRequestModal" aria-label="${t("cancelBtn")}">${icon("close")}</button>
    </div>
    <form id="request-form" class="form modal-body">
      <div class="field">
        <label for="request-description">${t("descriptionLabel")}</label>
        <textarea id="request-description" name="description" minlength="5" maxlength="2000" required placeholder="${t("descriptionHint")}">${esc(prefill.description || "")}</textarea>
      </div>
      <div class="grid two">
        <div class="field">
          <label for="request-city">${t("cityLabel")}</label>
          <select id="request-city" name="city" required>${CITIES.map(item => `<option value="${esc(item)}" ${city === item ? "selected" : ""}>${esc(item)}</option>`).join("")}</select>
        </div>
        <div class="field">
          <label for="request-date">${t("preferredDateLabel")}</label>
          <input id="request-date" name="preferredDate" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${esc(prefill.preferredDate || "")}">
        </div>
      </div>
      <div class="field">
        <label for="request-address">${t("addressLabel")}</label>
        <input id="request-address" name="address" maxlength="200" required value="${esc(prefill.address || "")}" placeholder="الحي، الشارع، رقم المنزل">
      </div>
      <div class="field">
        <label for="request-photo-urls">${t("photoUrlsLabel")}</label>
        <textarea id="request-photo-urls" name="photoUrls" maxlength="4000" placeholder="https://...\nhttps://...">${esc(prefill.photoUrls || "")}</textarea>
      </div>
      <div class="field">
        <label for="request-photos">${t("uploadPhotosLabel")}</label>
        <input id="request-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple data-preview-target="request-photo-preview">
        <div class="upload-preview" id="request-photo-preview" hidden></div>
        <span class="field-hint">${t("photosHint")}</span>
        ${uploadStatusMarkup()}
      </div>
      <button class="btn primary block" type="submit" ${state.busy ? "disabled" : ""}>${icon("send")}<span>${state.busy ? t("busyMessage") : t("submitRequest")}</span></button>
    </form>
  </div>`);
  return true;
}

function parsePhotoUrls(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map(line => {
      const raw = line.trim();
      // Photo URLs are typed by the user and stored verbatim. Require an
      // absolute http(s) URL so relative text never becomes a broken image.
      if (!/^https?:\/\//i.test(raw)) return "";
      return safeImageUrl(raw);
    })
    .filter(Boolean)
    .slice(0, 6);
}

async function uploadRequestPhotos(fileInput, form = null) {
  const files = Array.from(fileInput?.files || []).slice(0, 6);
  if (!files.length) return { urls: [], publicIds: [] };
  const urls = [];
  const publicIds = [];
  for (let index = 0; index < files.length; index += 1) {
    const result = await uploadPublicImage(files[index], {
      onProgress: percent => setUploadStatus(
        form,
        `جاري رفع الصورة ${index + 1} من ${files.length}... ${percent}%`,
        percent
      )
    });
    urls.push(result.url);
    publicIds.push(result.publicId);
  }
  return { urls, publicIds };
}

function requestPayload({ pro, id, description, city, address, preferredDate, photos, photoPublicIds = [] }) {
  return {
    id,
    proId: pro.id,
    proUid: pro.uid,
    proDocId: pro.docId,
    clientId: state.user.id || state.user.uid,
    clientUid: state.user.uid,
    clientName: state.user.fullName,
    clientPhone: state.user.phone,
    city,
    job: pro.job || "",
    description,
    address,
    preferredDate,
    photos,
    photoPublicIds: alignedPublicIds(photos, photoPublicIds),
    status: "new",
    createdAt: new Date().toISOString()
  };
}

async function submitRequest() {
  if (state.busy || publicUploadInProgress) return false;
  if (!state.user || state.user.role !== "client") return fail(t("loginRequired"));
  const pro = state.users.find(item => item.id === state.requestDraft?.proId);
  const form = document.querySelector("#request-form");
  if (!pro || !form) return fail("الطلب غير متوفر.");
  const description = form.querySelector("textarea[name='description']")?.value.trim() || "";
  const city = form.querySelector("select[name='city']")?.value || "";
  const address = form.querySelector("input[name='address']")?.value.trim() || "";
  const preferredDate = form.querySelector("input[name='preferredDate']")?.value || "";
  if (description.length < 5) return fail("يرجى وصف الخدمة بخمسة أحرف على الأقل.");
  if (description.length > 2000) return fail("وصف الطلب طويل جداً.");
  if (!CITIES.includes(city)) return fail("يجب اختيار مدينة من القائمة.");
  if (address.length < 3) return fail("يرجى إدخال عنوان واضح.");
  if (address.length > 200) return fail("العنوان طويل جداً.");
  if (!pro.uid || !pro.docId) return fail("لا يمكن إنشاء الطلب لهذا الحساب حالياً. تواصل مع الحرفي مباشرة.");
  if (!state.firebaseUser) return fail(t("loginRequired"));

  const id = uuid();
  let photos = parsePhotoUrls(form.querySelector("textarea[name='photoUrls']")?.value || "");
  let photoPublicIds = alignedPublicIds(photos, []);
  const fileInput = form.querySelector("input[name='photos']");
  if (fileInput?.files?.length) {
    const remainingSlots = 6 - photos.length;
    if (remainingSlots <= 0) return fail("تم بلوغ الحد الأقصى للصور (6). أزل بعض الروابط أو الصور أولاً.");
    if (fileInput.files.length > remainingSlots) {
      return fail(`يمكن رفع ${remainingSlots} صورة إضافية فقط. أزل بعض الملفات أو الروابط أولاً.`);
    }
    if (!state.isOnline) return fail("لا يمكن رفع الصور دون اتصال. أضف روابط الصور أو أعد المحاولة لاحقاً.");
    state.busy = true;
    publicUploadInProgress = true;
    try {
      const uploaded = await uploadRequestPhotos(fileInput, form);
      photos = [...photos, ...uploaded.urls].slice(0, 6);
      photoPublicIds = [...photoPublicIds, ...uploaded.publicIds].slice(0, 6);
    } catch (error) {
      console.error("Could not upload request photos.", error);
      setUploadStatus(form, "", 0);
      return fail(publicImageErrorMessage(error));
    } finally {
      state.busy = false;
      publicUploadInProgress = false;
    }
  }

  const payload = requestPayload({ pro, id, description, city, address, preferredDate, photos, photoPublicIds });

  if (!state.isOnline) {
    const queue = loadScoped(PENDING_REQUESTS_KEY, []);
    queue.push(payload);
    saveScoped(PENDING_REQUESTS_KEY, queue);
    state.requestDraft = null;
    document.getElementById("request-modal")?.remove();
    state.requestTab = "active";
    state.screen = "requests";
    state.busy = false;
    toast(t("requestQueued"));
    render();
    return true;
  }

  if (!(await initFirebase())) {
    state.busy = false;
    return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  }

  state.busy = true;
  try {
    await fb.setDoc(fb.doc(db, REQUESTS_COLLECTION, id), {
      ...payload,
      serverCreatedAt: fb.serverTimestamp(),
      updatedAt: fb.serverTimestamp()
    });
    await sendNotification({
      toUid: pro.uid,
      type: "request_new",
      requestId: id,
      title: "طلب خدمة جديد",
      body: `${state.user.fullName || t("clientLabel")} أرسل طلباً جديداً: ${pro.job || t("proCard")}`
    }).catch(error => console.warn("Could not create the request notification.", error));
  } catch (error) {
    state.busy = false;
    return showError("تعذر إنشاء الطلب.", error);
  }

  state.requestDraft = null;
  document.getElementById("request-modal")?.remove();
  state.requestTab = "active";
  state.screen = "requests";
  state.busy = false;
  await syncRequests({ silent: true });
  await syncNotifications({ silent: true });
  toast(t("requestSuccess"));
  render();
  return true;
}

async function flushPendingRequests(options = {}) {
  if (!state.isOnline || !db || !state.firebaseUser || state.user?.role !== "client") return false;
  const queue = loadScoped(PENDING_REQUESTS_KEY, []);
  if (!Array.isArray(queue) || !queue.length) return false;
  const remaining = [];
  let sent = 0;
  for (const item of queue) {
    try {
      const pro = state.users.find(proUser => proUser.id === item.proId && proUser.uid === item.proUid);
      if (!pro || !item.id) {
        remaining.push(item);
        continue;
      }
      await fb.setDoc(fb.doc(db, REQUESTS_COLLECTION, item.id), {
        ...item,
        serverCreatedAt: fb.serverTimestamp(),
        updatedAt: fb.serverTimestamp()
      });
      sent += 1;
      await sendNotification({
        toUid: item.proUid,
        type: "request_new",
        requestId: item.id,
        title: "طلب خدمة جديد",
        body: `${item.clientName || t("clientLabel")} أرسل طلباً جديداً: ${item.job || t("proCard")}`
      }).catch(error => console.warn("Could not create the queued request notification.", error));
    } catch (error) {
      console.error("Could not flush a queued request.", error);
      if (error?.code === "permission-denied") continue;
      remaining.push(item);
    }
  }
  saveScoped(PENDING_REQUESTS_KEY, remaining);
  if (sent) {
    await syncRequests({ silent: true });
    await syncNotifications({ silent: true });
    if (!options.silent) toast(`${sent} ${t("requestSuccess")}`);
    if (!document.getElementById("request-modal")) render();
  }
  return sent > 0;
}

function openRequestDetail(docId) {
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  const pro = proForRequest(request);
  const otherName = state.user?.role === "pro"
    ? (request.clientName || t("clientLabel"))
    : (pro ? displayName(pro) : t("proLabel"));
  const review = reviewForRequest(request.docId || request.id);
  appendModal("request-detail-modal", `<div class="modal pro-modal-wide" role="dialog" aria-modal="true" aria-labelledby="request-detail-title">
    <div class="modal-head">
      <div>
        <span class="eyebrow">${t("requestDetails")}</span>
        <h2 id="request-detail-title">${esc(otherName)}</h2>
        <div class="meta-row"><span class="${statusClass(request.status)}">${esc(requestStatusLabel(request.status))}</span><span class="muted small">${esc(formatDate(request.createdAt))}</span></div>
      </div>
      <button class="icon-btn" type="button" data-action="closeRequestDetail" aria-label="${t("cancelBtn")}">${icon("close")}</button>
    </div>
    <div class="modal-body">
      <div class="field-group">
        <div class="field"><span>${t("jobLabel")}</span><strong>${esc(request.job || "-")}</strong></div>
        <div class="field"><span>${t("cityLabel")}</span><strong>${esc(request.city || "-")}</strong></div>
        <div class="field"><span>${t("addressLabel")}</span><strong>${esc(request.address || "-")}</strong></div>
        <div class="field"><span>${t("preferredDateLabel")}</span><strong>${esc(request.preferredDate || "-")}</strong></div>
        <div class="field"><span>${t("phoneLabel")}</span><strong dir="ltr">${esc(request.clientPhone || "-")}</strong></div>
      </div>
      <div class="request-detail-description"><h3>${t("descriptionLabel")}</h3><p>${esc(request.description || "-")}</p></div>
      ${request.quoteAmount !== null ? `<div class="quote-box"><h3>${t("quoteLabel")}</h3><strong>${esc(String(request.quoteAmount))} درهم</strong>${request.quoteNote ? `<p>${esc(request.quoteNote)}</p>` : ""}</div>` : ""}
      ${request.photos?.length ? `<div class="gallery-thumbs">${request.photos.map((url, index) => `<button class="gallery-thumb-btn" type="button" data-action="openRequestPhoto" data-id="${esc(request.docId)}" data-value="${index}"><img src="${esc(url)}" alt="" class="gallery-thumb" loading="lazy"></button>`).join("")}</div>` : ""}
      ${request.note ? `<div class="note-box"><strong>${t("pendingRequestsNote")}</strong><p>${esc(request.note)}</p></div>` : ""}
      ${review ? `<div class="review-item"><div class="review-head"><strong>${t("reviewsTitle")}</strong><span class="stars-display">${stars(review.rating)}</span></div><p>${esc(review.comment || "")}</p><span class="muted small">${esc(review.status === "published" ? t("reviewStatusPublished") : review.status === "rejected" ? t("reviewStatusRejected") : t("reviewPending"))}</span></div>` : ""}
      <div class="request-timeline">
        ${request.quotedAt ? `<span>${t("statusQuoted")} · ${esc(formatDate(request.quotedAt))}</span>` : ""}
        ${request.acceptedAt ? `<span>${t("statusAccepted")} · ${esc(formatDate(request.acceptedAt))}</span>` : ""}
        ${request.completedAt ? `<span>${t("statusCompleted")} · ${esc(formatDate(request.completedAt))}</span>` : ""}
        ${request.cancelledAt ? `<span>${t("statusCancelled")} · ${esc(formatDate(request.cancelledAt))}</span>` : ""}
      </div>
      ${state.user?.role === "pro" ? `<div class="field">
        <label for="request-note-${esc(request.docId)}">${t("pendingRequestsNote")}</label>
        <textarea id="request-note-${esc(request.docId)}" name="requestNote:${esc(request.docId)}" maxlength="2000">${esc(request.note || "")}</textarea>
        <button class="btn ghost sm" type="button" data-action="saveRequestNote" data-id="${esc(request.docId)}">${t("saveNoteBtn")}</button>
      </div>` : ""}
    </div>
    <div class="modal-foot"><div class="row-actions">${requestActionsHtml(request)}</div></div>
  </div>`);
  return true;
}

function openQuoteModal(docId) {
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  document.getElementById("request-detail-modal")?.remove();
  appendModal("quote-modal", `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="quote-modal-title">
    <div class="modal-head"><h2 id="quote-modal-title">${t("sendQuote")}</h2><button class="icon-btn" type="button" data-action="closeQuoteModal" aria-label="${t("cancelBtn")}">${icon("close")}</button></div>
    <form id="quote-form" class="form modal-body" data-id="${esc(docId)}">
      <div class="field"><label for="quote-amount">${t("quoteAmountLabel")}</label><input id="quote-amount" name="quoteAmount" type="number" min="0" max="1000000" step="1" required value="${request.quoteAmount !== null ? esc(String(request.quoteAmount)) : ""}"></div>
      <div class="field"><label for="quote-note">${t("quoteNoteLabel")}</label><textarea id="quote-note" name="quoteNote" maxlength="500">${esc(request.quoteNote || "")}</textarea></div>
      <button class="btn primary block" type="submit" ${state.busy ? "disabled" : ""}>${t("sendQuote")}</button>
    </form>
  </div>`);
  return true;
}

function openReviewModal(docId) {
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  if (request.status !== "completed") return fail("لا يمكن تقييم الطلب قبل اكتماله.");
  if (reviewForRequest(request.docId || request.id)) return fail("تم إرسال تقييم لهذا الطلب مسبقاً.");
  document.getElementById("request-detail-modal")?.remove();
  appendModal("review-modal", `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="review-modal-title">
    <div class="modal-head"><h2 id="review-modal-title">${t("reviewRequest")}</h2><button class="icon-btn" type="button" data-action="closeReviewModal" aria-label="${t("cancelBtn")}">${icon("close")}</button></div>
    <form id="review-form" class="form modal-body" data-id="${esc(docId)}">
      <div class="field"><label for="review-rating">${t("reviewStarsLabel")}</label>
        <select id="review-rating" name="rating" required>
          ${[5, 4, 3, 2, 1].map(value => `<option value="${value}">${"★".repeat(value)} (${value})</option>`).join("")}
        </select>
      </div>
      <div class="field"><label for="review-comment">${t("commentLabel")}</label><textarea id="review-comment" name="comment" maxlength="1000" placeholder="${t("commentLabel")}"></textarea></div>
      <button class="btn primary block" type="submit">${t("submitReview")}</button>
    </form>
  </div>`);
  return true;
}

function openReportModal(options = {}) {
  if (!state.user) return fail(t("loginRequired"));
  const isComplaint = options.kind === "complaint";
  const title = isComplaint ? t("complaintTitle") : t("reportTitle");
  appendModal("report-modal", `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
    <div class="modal-head"><h2 id="report-modal-title">${title}</h2><button class="icon-btn" type="button" data-action="closeReportModal" aria-label="${t("cancelBtn")}">${icon("close")}</button></div>
    <form id="report-form" class="form modal-body" data-kind="${esc(options.kind || "report")}" data-target-type="${esc(options.targetType || "user")}" data-target-id="${esc(options.targetId || "")}" data-request-id="${esc(options.requestId || "")}">
      <div class="field"><label for="report-reason">${t("reportReasonLabel")}</label><input id="report-reason" name="reason" minlength="3" maxlength="200" required placeholder="${t("reportReasonLabel")}"></div>
      <div class="field"><label for="report-details">${t("reportDetailsLabel")}</label><textarea id="report-details" name="details" maxlength="2000"></textarea></div>
      <button class="btn primary block" type="submit">${t("sendReport")}</button>
    </form>
  </div>`);
  return true;
}

function openVerificationModal() {
  if (state.user?.role !== "pro") return fail(t("loginRequired"));
  const verification = state.verification || {};
  appendModal("verification-modal", `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="verification-modal-title">
    <div class="modal-head"><h2 id="verification-modal-title">${t("verificationTitle")}</h2><button class="icon-btn" type="button" data-action="closeVerificationModal" aria-label="${t("cancelBtn")}">${icon("close")}</button></div>
    <form id="verification-form" class="form modal-body">
      <div class="field"><label for="verification-type">${t("documentTypeLabel")}</label>
        <select id="verification-type" name="documentType">
          <option value="diploma" ${verification.documentType === "diploma" ? "selected" : ""}>دبلوم مهني</option>
          <option value="id" ${verification.documentType === "id" ? "selected" : ""}>بطاقة التعريف</option>
          <option value="license" ${verification.documentType === "license" ? "selected" : ""}>رخصة مهنية</option>
          <option value="other" ${verification.documentType === "other" ? "selected" : ""}>وثيقة أخرى</option>
        </select>
      </div>
      <div class="field"><label for="verification-url">${t("documentUrlLabel")}</label><input id="verification-url" name="documentUrl" type="url" maxlength="2000" value="${esc(verification.documentUrl || "")}" placeholder="https://..."></div>
      <div class="field"><label for="verification-file">${t("verificationFileLabel")}</label><input id="verification-file" name="documentFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><span class="field-hint">${t("verificationFileHint")}</span></div>
      <div class="field"><label for="verification-notes">${t("reportDetailsLabel")}</label><textarea id="verification-notes" name="notes" maxlength="1000">${esc(verification.notes || "")}</textarea></div>
      <button class="btn primary block" type="submit">${t("sendVerification")}</button>
    </form>
  </div>`);
  return true;
}

async function sendNotification({ toUid, type, requestId, title, body = "" }) {
  if (!db || !state.firebaseUser || !state.user?.uid || !toUid || toUid === state.user.uid) return false;
  if (!requestId) return false;
  await fb.setDoc(fb.doc(db, NOTIFICATIONS_COLLECTION, uuid()), {
    toUid,
    fromUid: state.user.uid,
    type,
    requestId,
    title: String(title || "").slice(0, 120),
    body: String(body || "").slice(0, 500),
    read: false,
    createdAt: new Date().toISOString(),
    serverCreatedAt: fb.serverTimestamp()
  });
  return true;
}

async function submitQuote() {
  if (state.busy) return false;
  const form = document.querySelector("#quote-form");
  if (!form) return false;
  const docId = form.dataset.id;
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  const amount = Number(form.querySelector("input[name='quoteAmount']")?.value);
  const note = form.querySelector("textarea[name='quoteNote']")?.value.trim() || "";
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) return fail("المبلغ غير صالح.");
  if (note.length > 500) return fail("تفاصيل العرض طويلة جداً.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  state.busy = true;
  try {
    await fb.updateDoc(fb.doc(db, REQUESTS_COLLECTION, docId), {
      status: "quoted",
      quoteAmount: amount,
      quoteNote: note,
      quotedAt: new Date().toISOString(),
      updatedAt: fb.serverTimestamp()
    });
    await sendNotification({
      toUid: request.clientUid,
      type: "request_quote",
      requestId: docId,
      title: "عرض سعر جديد",
      body: `أرسل ${state.user.fullName || t("proLabel")} عرض سعر بقيمة ${amount} درهم.`
    }).catch(error => console.warn("Could not send quote notification.", error));
  } catch (error) {
    state.busy = false;
    return showError("تعذر إرسال عرض السعر.", error);
  }
  state.busy = false;
  document.getElementById("quote-modal")?.remove();
  await syncRequests({ silent: true });
  await syncNotifications({ silent: true });
  toast(t("actionSuccess"));
  render();
  return true;
}

async function submitReview() {
  if (state.busy) return false;
  const form = document.querySelector("#review-form");
  if (!form) return false;
  const docId = form.dataset.id;
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  if (request.status !== "completed") return fail("لا يمكن تقييم الطلب قبل اكتماله.");
  if (reviewForRequest(docId)) return fail("تم إرسال تقييم لهذا الطلب مسبقاً.");
  const rating = parseInt(form.querySelector("select[name='rating']")?.value, 10);
  const comment = form.querySelector("textarea[name='comment']")?.value.trim() || "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("اختر تقييماً من 1 إلى 5.");
  if (comment.length > 1000) return fail("التعليق طويل جداً.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  state.busy = true;
  try {
    await fb.setDoc(fb.doc(db, REVIEWS_COLLECTION, docId), {
      requestId: docId,
      proUid: request.proUid,
      proDocId: request.proDocId || "",
      clientUid: state.user.uid,
      clientName: state.user.fullName,
      rating,
      comment,
      status: "pending",
      createdAt: new Date().toISOString(),
      serverCreatedAt: fb.serverTimestamp()
    });
    await sendNotification({
      toUid: request.proUid,
      type: "review_new",
      requestId: docId,
      title: "تقييم جديد",
      body: `وصلك تقييم جديد بقيمة ${rating} نجوم من ${state.user.fullName || t("clientLabel")}.`
    }).catch(error => console.warn("Could not send review notification.", error));
  } catch (error) {
    state.busy = false;
    return showError("تعذر إرسال التقييم.", error);
  }
  state.busy = false;
  document.getElementById("review-modal")?.remove();
  await syncReviews({ silent: true });
  await syncNotifications({ silent: true });
  toast(t("reviewSubmitted"));
  render();
  return true;
}

async function submitReport() {
  if (state.busy) return false;
  const form = document.querySelector("#report-form");
  if (!form) return false;
  const reason = form.querySelector("input[name='reason']")?.value.trim() || "";
  const details = form.querySelector("textarea[name='details']")?.value.trim() || "";
  if (reason.length < 3) return fail("يرجى إدخال سبب واضح.");
  if (reason.length > 200) return fail("السبب طويل جداً.");
  if (details.length > 2000) return fail("التفاصيل طويلة جداً.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  state.busy = true;
  try {
    await fb.setDoc(fb.doc(db, REPORTS_COLLECTION, uuid()), {
      kind: form.dataset.kind === "complaint" ? "complaint" : "report",
      reporterUid: state.user.uid,
      reporterName: state.user.fullName,
      targetType: form.dataset.targetType || "user",
      targetId: form.dataset.targetId || "",
      requestId: form.dataset.requestId || "",
      reason,
      details,
      status: "open",
      createdAt: new Date().toISOString(),
      serverCreatedAt: fb.serverTimestamp()
    });
  } catch (error) {
    state.busy = false;
    return showError("تعذر إرسال البلاغ.", error);
  }
  state.busy = false;
  document.getElementById("report-modal")?.remove();
  await syncReports({ silent: true });
  toast(t("reportSent"));
  render();
  return true;
}

async function submitVerification() {
  if (state.busy) return false;
  if (state.user?.role !== "pro") return fail(t("loginRequired"));
  const form = document.querySelector("#verification-form");
  if (!form) return false;
  const documentType = form.querySelector("select[name='documentType']")?.value || "other";
  const notes = form.querySelector("textarea[name='notes']")?.value.trim() || "";
  let documentUrl = form.querySelector("input[name='documentUrl']")?.value.trim() || "";
  const fileInput = form.querySelector("input[name='documentFile']");
  if (notes.length > 1000) return fail("الملاحظات طويلة جداً.");
  if (fileInput?.files?.length) {
    if (!storage || !storageFb) return fail("تعذر رفع الوثيقة. ألصق رابطاً مباشراً بدلاً من ذلك.");
    state.busy = true;
    try {
      const file = fileInput.files[0];
      const actualType = await validateVerificationFile(file);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `verification/${state.user.uid}/${Date.now()}-${safeName}`;
      const fileRef = storageFb.ref(storage, path);
      await storageFb.uploadBytes(fileRef, file, { contentType: actualType });
      documentUrl = await storageFb.getDownloadURL(fileRef);
    } catch (error) {
      console.error("Could not upload the verification document.", error);
      state.busy = false;
      if (error.message === "verification-file-too-large") {
        return fail("حجم الوثيقة كبير جداً (الحد 8 ميغابايت).");
      }
      if (error.message === "verification-invalid-type" || error.message === "empty-file") {
        return fail("صيغة الوثيقة غير مدعومة. استخدم JPG أو PNG أو WEBP أو PDF.");
      }
      return fail("تعذر رفع الوثيقة. تحقق من إعداد Firebase Storage أو ألصق رابطاً مباشراً.");
    }
  }
  if (!documentUrl) {
    state.busy = false;
    return fail("أضف رابط الوثيقة أو ارفع ملفاً.");
  }
  if (!(await initFirebase())) {
    state.busy = false;
    return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  }
  state.busy = true;
  try {
    await fb.setDoc(fb.doc(db, VERIFICATIONS_COLLECTION, state.user.uid), {
      uid: state.user.uid,
      userDocId: state.user.docId || state.user.uid,
      fullName: state.user.fullName,
      job: state.user.job || "",
      documentUrl,
      documentType,
      notes,
      status: "pending",
      submittedAt: new Date().toISOString(),
      serverSubmittedAt: fb.serverTimestamp()
    });
    if (state.user.verificationStatus !== "pending") {
      await fb.updateDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid), {
        verificationStatus: "pending",
        updatedAt: fb.serverTimestamp()
      }).catch(error => console.warn("Verification dossier saved, but the profile flag could not be updated.", error));
    }
  } catch (error) {
    state.busy = false;
    return showError("تعذر إرسال طلب التوثيق.", error);
  }
  state.busy = false;
  state.user = normalizeUser({ ...state.user, verificationStatus: "pending" });
  save(SESSION_CACHE_KEY, state.user);
  document.getElementById("verification-modal")?.remove();
  await syncVerification({ silent: true });
  await syncUsers({ silent: true });
  toast(t("verificationSent"));
  render();
  return true;
}

async function updateRequestStatus(docId, updates, notification = null) {
  if (state.busy) return false;
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير موجود.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  state.busy = true;
  try {
    await fb.updateDoc(fb.doc(db, REQUESTS_COLLECTION, docId), {
      ...updates,
      updatedAt: fb.serverTimestamp()
    });
    if (notification) {
      await sendNotification({ ...notification, requestId: docId })
        .catch(error => console.warn("Could not send the request notification.", error));
    }
  } catch (error) {
    state.busy = false;
    return showError("تعذر تحديث الطلب.", error);
  }
  state.busy = false;
  document.getElementById("request-detail-modal")?.remove();
  document.getElementById("request-modal")?.remove();
  await syncRequests({ silent: true });
  await syncNotifications({ silent: true });
  toast(t("actionSuccess"));
  render();
  return true;
}

async function saveRequestNote(docId) {
  const request = state.requests.find(item => item.docId === docId || item.id === docId);
  if (!request) return fail("الطلب غير متوفر.");
  const noteInput = document.querySelector(`[name="requestNote:${CSS.escape(docId)}"]`);
  const note = noteInput ? noteInput.value : (request.note || "");
  saveScoped("mallem_requests", state.requests);
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  try {
    await fb.updateDoc(fb.doc(db, REQUESTS_COLLECTION, docId), {
      note: String(note || "").slice(0, 2000),
      updatedAt: fb.serverTimestamp()
    });
  } catch (error) {
    return showError("تعذر حفظ ملاحظة الطلب.", error);
  }
  request.note = String(note || "").slice(0, 2000);
  toast("تم حفظ ملاحظات الطلب.");
  render();
  return true;
}

async function saveProSettings() {
  if (state.busy || !state.user || state.user.role !== "pro") return false;
  const form = document.querySelector("#pro-settings-form");
  if (!form) return false;
  const availability = form.querySelector("select[name='availability']")?.value || "available";
  const workingHours = form.querySelector("input[name='workingHours']")?.value.trim() || "";
  const bio = form.querySelector("textarea[name='bio']")?.value.trim() || "";
  const acceptingRequests = Boolean(form.querySelector("input[name='acceptingRequests']")?.checked);
  if (!["available", "busy", "paused"].includes(availability)) return fail("حالة التوفر غير صالحة.");
  if (workingHours.length > 120) return fail("أوقات العمل طويلة جداً.");
  if (bio.length > 500) return fail("الوصف طويل جداً.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  state.busy = true;
  try {
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid), {
      availability,
      workingHours,
      bio,
      acceptingRequests,
      updatedAt: fb.serverTimestamp()
    });
  } catch (error) {
    state.busy = false;
    return showError("تعذر حفظ الملف المهني.", error);
  }
  state.user = normalizeUser({ ...state.user, availability, workingHours, bio, acceptingRequests });
  save(SESSION_CACHE_KEY, state.user);
  state.busy = false;
  await syncUsers({ silent: true });
  toast("تم حفظ الملف المهني.");
  render();
  return true;
}

async function saveServices(services) {
  if (!state.user || state.user.role !== "pro") return false;
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  await fb.updateDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid), {
    services,
    updatedAt: fb.serverTimestamp()
  });
  state.user = normalizeUser({ ...state.user, services });
  save(SESSION_CACHE_KEY, state.user);
  await syncUsers({ silent: true });
  render();
  return true;
}

async function addService() {
  if (state.busy) return false;
  const form = document.querySelector("#service-form");
  if (!form) return false;
  const title = form.querySelector("input[name='serviceTitle']")?.value.trim() || "";
  const price = form.querySelector("input[name='servicePrice']")?.value.trim() || "";
  const description = form.querySelector("input[name='serviceDescription']")?.value.trim() || "";
  if (title.length < 2) return fail("اسم الخدمة قصير جداً.");
  if (title.length > 100 || price.length > 60 || description.length > 300) return fail("بيانات الخدمة طويلة جداً.");
  const services = [...(state.user.services || []), { id: uuid(), title, price, description }].slice(0, 20);
  state.busy = true;
  try {
    await saveServices(services);
    toast("تمت إضافة الخدمة.");
    return true;
  } catch (error) {
    return showError("تعذر إضافة الخدمة.", error);
  } finally {
    state.busy = false;
  }
}

async function removeService(serviceId) {
  if (state.busy) return false;
  const services = (state.user.services || []).filter(service => service.id !== serviceId);
  state.busy = true;
  try {
    await saveServices(services);
    toast("تم حذف الخدمة.");
    return true;
  } catch (error) {
    return showError("تعذر حذف الخدمة.", error);
  } finally {
    state.busy = false;
  }
}

async function addOwnWorkPhoto() {
  if (state.busy || publicUploadInProgress) return false;
  const form = document.querySelector("#portfolio-form");
  if (!form) return false;
  const current = state.user.workPhotos || [];
  if (current.length >= 20) return fail("تم بلوغ الحد الأقصى لصور الأعمال (20 صورة).");
  const file = form.querySelector("input[name='workPhotoFile']")?.files?.[0] || null;
  let url = safeImageUrl(form.querySelector("input[name='workPhotoUrl']")?.value.trim() || "");
  let publicId = "";
  if (file) {
    if (!state.isOnline) return fail("لا يمكن رفع الصور دون اتصال. أضف رابط صورة أو أعد المحاولة لاحقاً.");
    state.busy = true;
    publicUploadInProgress = true;
    try {
      const result = await uploadPublicImage(file, {
        onProgress: percent => setUploadStatus(form, `جاري رفع صورة العمل... ${percent}%`, percent)
      });
      url = result.url;
      publicId = result.publicId;
    } catch (error) {
      console.error("Could not upload work photo.", error);
      setUploadStatus(form, "", 0);
      return fail(publicImageErrorMessage(error));
    } finally {
      state.busy = false;
      publicUploadInProgress = false;
    }
  }
  if (!url) return fail("اختر صورة أو أدخل رابطاً صالحاً.");
  if ((state.user.workPhotos || []).includes(url)) return fail("هذه الصورة مضافة بالفعل.");
  const workPhotos = [...current, url].slice(0, 20);
  const workPhotoPublicIds = alignedPublicIds(current, state.user.workPhotoPublicIds);
  workPhotoPublicIds.push(publicId);
  const alignedIds = alignedPublicIds(workPhotos, workPhotoPublicIds);
  state.busy = true;
  try {
    if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid), {
      workPhotos,
      workPhotoPublicIds: alignedIds,
      updatedAt: fb.serverTimestamp()
    });
    state.user = normalizeUser({ ...state.user, workPhotos, workPhotoPublicIds: alignedIds });
    save(SESSION_CACHE_KEY, state.user);
    await syncUsers({ silent: true });
    toast("تمت إضافة صورة العمل.");
    render();
    return true;
  } catch (error) {
    return showError("تعذر إضافة صورة العمل.", error);
  } finally {
    state.busy = false;
  }
}

async function removeOwnWorkPhoto(index) {
  if (state.busy || publicUploadInProgress) return false;
  const current = state.user.workPhotos || [];
  const position = Number(index);
  if (!Number.isInteger(position) || position < 0 || position >= current.length) {
    return fail("الصورة غير موجودة.");
  }
  const workPhotos = current.filter((_, itemIndex) => itemIndex !== position);
  const workPhotoPublicIds = alignedPublicIds(current, state.user.workPhotoPublicIds)
    .filter((_, itemIndex) => itemIndex !== position);
  state.busy = true;
  try {
    if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
    await fb.updateDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid), {
      workPhotos,
      workPhotoPublicIds,
      updatedAt: fb.serverTimestamp()
    });
    state.user = normalizeUser({ ...state.user, workPhotos, workPhotoPublicIds });
    save(SESSION_CACHE_KEY, state.user);
    await syncUsers({ silent: true });
    toast("تم فصل الصورة عن المعرض. الملف الأصلي يبقى محفوظاً على Cloudinary.");
    render();
    return true;
  } catch (error) {
    return showError("تعذر حذف صورة العمل.", error);
  } finally {
    state.busy = false;
  }
}

async function markNotificationRead(notificationId) {
  const notification = state.notifications.find(item => item.docId === notificationId);
  if (!notification || notification.read) return true;
  if (!(await initFirebase())) return false;
  await fb.updateDoc(fb.doc(db, NOTIFICATIONS_COLLECTION, notificationId), { read: true });
  notification.read = true;
  saveScoped("mallem_notifications", state.notifications);
  return true;
}

async function markAllNotificationsRead() {
  if (!state.notifications.length) return false;
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  const unread = state.notifications.filter(item => !item.read && item.docId);
  await Promise.all(unread.map(item =>
    fb.updateDoc(fb.doc(db, NOTIFICATIONS_COLLECTION, item.docId), { read: true })
      .catch(error => console.warn("Could not mark a notification as read.", error))
  ));
  state.notifications = state.notifications.map(item => ({ ...item, read: true }));
  saveScoped("mallem_notifications", state.notifications);
  toast("تم تعيين الإشعارات كمقروءة.");
  render();
  return true;
}

async function deleteNotification(notificationId) {
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");
  try {
    await fb.deleteDoc(fb.doc(db, NOTIFICATIONS_COLLECTION, notificationId));
    state.notifications = state.notifications.filter(item => item.docId !== notificationId);
    saveScoped("mallem_notifications", state.notifications);
    render();
    return true;
  } catch (error) {
    return showError("تعذر حذف الإشعار.", error);
  }
}

async function openNotification(notificationId) {
  const notification = state.notifications.find(item => item.docId === notificationId);
  if (!notification) return false;
  await markNotificationRead(notificationId);
  document.getElementById("notifications-modal")?.remove();
  if (notification.requestId) {
    const request = requestForNotification(notification);
    if (request) {
      state.screen = "requests";
      setScreen("requests");
      setTimeout(() => openRequestDetail(request.docId || request.id), 0);
      return true;
    }
  }
  state.screen = "notifications";
  render();
  return true;
}

/* --------------------------------------------------------------------------
   Actions
   -------------------------------------------------------------------------- */
document.addEventListener("click", (event) => {
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) {
    document.querySelectorAll(".lang-dropdown.show").forEach(dropdown => dropdown.classList.remove("show"));
    return;
  }
  const { action, value, id, name } = actionEl.dataset;

  const actions = {
    toggleLang: () => {
      const switcher = actionEl.closest(".lang-switcher");
      const dropdown = switcher?.querySelector(".lang-dropdown");
      if (!dropdown) return;
      const willOpen = !dropdown.classList.contains("show");
      document.querySelectorAll(".lang-dropdown.show").forEach(item => item.classList.remove("show"));
      dropdown.classList.toggle("show", willOpen);
      actionEl.setAttribute("aria-expanded", willOpen ? "true" : "false");
      return;
    },
    setLang: () => setLang(value),
    setAuthMode: () => {
      state.role = value || "";
      state.screen = "welcome";
      render();
    },
    chooseLoginRole: () => {
      if (!["client", "pro"].includes(value)) return;
      state.role = value;
      state.screen = "welcome";
      render();
    },
    chooseRegisterRole: () => startRegister(value),
    login: () => login(),
    saveRegister: () => saveRegister(),
    nextRegister: () => nextRegister(),
    backRegister: () => {
      if (state.register.role === "pro") {
        state.register.step = 1;
        pendingRegistrationPassword = "";
        render();
      } else {
        state.screen = "welcome";
        render();
      }
    },
    migrateAccount: () => migrateLegacyAccount(),
    postponeMigration: () => {
      sessionStorage.setItem(LEGACY_SKIP_MIGRATION_KEY, "1");
      state.screen = "welcome";
      render();
    },
    startMigration: () => {
      state.screen = "migrate";
      render();
    },
    sendDiploma: () => {
      openExternal(`https://wa.me/${WHATSAPP_DIPLOMA_NUMBER}`);
    },
    forgotPassword: () => {
      openExternal(`https://wa.me/${WHATSAPP_DIPLOMA_NUMBER}`);
    },
    recoverAccount: () => {
      openExternal(`https://wa.me/${WHATSAPP_DIPLOMA_NUMBER}`);
    },
    reviewPro: () => {
      const proName = name || "الحرفي";
      openExternal(`https://wa.me/${WHATSAPP_DIPLOMA_NUMBER}?text=${encodeURIComponent(`تقييمي للحرفي ${proName} هو ... نجوم.\nملاحظاتي عليه:\n`)}`);
    },
    helpWhatsapp: () => {
      openExternal(`https://wa.me/${WHATSAPP_DIPLOMA_NUMBER}`);
    },
    logout: () => logout(),
    logoutFromBlocked: () => logout(),
    home: () => setScreen("home"),
    history: () => setScreen("history"),
    favorite: () => setScreen("favorite"),
    account: () => setScreen("account"),
    requests: () => setScreen("requests"),
    notes: () => setScreen("notes"),
    dashboard: () => setScreen("dashboard"),
    notifications: () => setScreen("notifications"),
    reports: () => setScreen("reports"),
    editAccount: () => { state.editingAccount = true; render(); },
    cancelEdit: () => { state.editingAccount = false; render(); },
    saveAccount: () => saveAccount(),
    deleteAccount: () => deleteAccount(),
    toggleFav: () => toggleFavorite(id),
    call: () => registerContact(id, () => {
      const phone = String(value || "").replace(/[^\d+]/g, "");
      if (phone) window.location.href = `tel:${phone}`;
    }),
    whatsapp: () => registerContact(id, () => openExternal(whatsappLink(value))),
    request: () => openRequestModal(id),
    openRequest: () => openRequestModal(id),
    closeRequestModal: () => document.getElementById("request-modal")?.remove(),
    openRequestDetail: () => openRequestDetail(id),
    closeRequestDetail: () => document.getElementById("request-detail-modal")?.remove(),
    requestTab: () => { state.requestTab = value === "past" ? "past" : "active"; render(); },
    openQuote: () => openQuoteModal(id),
    closeQuoteModal: () => document.getElementById("quote-modal")?.remove(),
    openReview: () => openReviewModal(id),
    closeReviewModal: () => document.getElementById("review-modal")?.remove(),
    openComplaint: () => {
      const request = state.requests.find(item => item.docId === id || item.id === id);
      if (!request) return fail("الطلب غير موجود.");
      return openReportModal({
        kind: "complaint",
        targetType: "request",
        targetId: request.docId || request.id,
        requestId: request.docId || request.id
      });
    },
    reportUser: () => {
      const pro = state.users.find(item => item.id === id || item.docId === id || item.uid === id);
      if (!pro) return fail("الحساب غير موجود.");
      return openReportModal({
        kind: "report",
        targetType: "user",
        targetId: pro.uid || pro.docId || pro.id,
        requestId: ""
      });
    },
    closeReportModal: () => document.getElementById("report-modal")?.remove(),
    openVerification: () => openVerificationModal(),
    closeVerificationModal: () => document.getElementById("verification-modal")?.remove(),
    acceptQuote: () => updateRequestStatus(id, {
      status: "accepted",
      acceptedAt: new Date().toISOString()
    }, {
      toUid: state.requests.find(item => item.docId === id)?.proUid,
      type: "request_status",
      title: "تم قبول عرض السعر",
      body: "قبل الزبون عرض السعر، يمكنك الآن تنفيذ الخدمة."
    }),
    acceptRequest: () => updateRequestStatus(id, {
      status: "accepted",
      acceptedAt: new Date().toISOString()
    }, {
      toUid: state.requests.find(item => item.docId === id)?.clientUid,
      type: "request_status",
      title: "تم قبول طلبك",
      body: "قبل الحرفي طلبك وسيتواصل معك لتنفيذ الخدمة."
    }),
    declineRequest: () => {
      if (!window.confirm("هل تريد رفض هذا الطلب؟")) return false;
      return updateRequestStatus(id, {
        status: "declined",
        declinedAt: new Date().toISOString()
      }, {
        toUid: state.requests.find(item => item.docId === id)?.clientUid,
        type: "request_status",
        title: "تم رفض الطلب",
        body: "نأسف، لم يتمكن الحرفي من قبول طلبك. يمكنك اختيار حرفي آخر."
      });
    },
    completeRequest: () => {
      if (!window.confirm("هل تأكدت من إنجاز الخدمة؟")) return false;
      return updateRequestStatus(id, {
        status: "completed",
        completedAt: new Date().toISOString()
      }, {
        toUid: state.requests.find(item => item.docId === id)?.clientUid,
        type: "request_status",
        title: "تم إنجاز الخدمة",
        body: "أكد الحرفي إنجاز الخدمة. يمكنك الآن تقييم التجربة."
      });
    },
    cancelRequest: () => {
      if (!window.confirm("هل تريد إلغاء هذا الطلب؟")) return false;
      return updateRequestStatus(id, {
        status: "cancelled",
        cancelledBy: state.user.uid,
        cancelledAt: new Date().toISOString()
      }, {
        toUid: state.requests.find(item => item.docId === id)?.proUid,
        type: "request_status",
        title: "تم إلغاء الطلب",
        body: "ألغى الزبون الطلب."
      });
    },
    reRequest: () => {
      const pro = state.users.find(item => item.id === id || item.docId === id || item.uid === id);
      if (!pro) return fail("هذا الحرفي غير متوفر.");
      return openRequestModal(pro.id);
    },
    saveRequestNote: () => saveRequestNote(id),
    saveProSettings: () => saveProSettings(),
    addService: () => addService(),
    removeService: () => removeService(id),
    addOwnWorkPhoto: () => addOwnWorkPhoto(),
    removeOwnWorkPhoto: () => removeOwnWorkPhoto(value),
    openOwnGallery: () => {
      if (state.user) renderGallery(state.user, value);
    },
    openRequestPhoto: () => {
      const request = state.requests.find(item => item.docId === id || item.id === id);
      if (request) renderGallery({ ...request, workPhotos: request.photos, id: request.docId }, value);
    },
    markAllRead: () => markAllNotificationsRead(),
    openNotification: () => openNotification(id),
    deleteNotification: () => deleteNotification(id),
    saveNotes: () => saveNotes(),
    applyFilters: () => {
      const rating = document.querySelector("select[name='ratingFilter']")?.value;
      const availability = document.querySelector("select[name='availabilityFilter']")?.value;
      const sort = document.querySelector("select[name='sortFilter']")?.value;
      if (rating) state.filters.rating = rating;
      if (availability) state.filters.availability = availability;
      if (sort) state.filters.sort = sort;
      render();
    },
    clearFilters: () => {
      state.filters = { city: "", job: DEFAULT_JOB_FILTER, search: "", rating: "all", availability: "all", sort: "recommended" };
      state.filterOpen = false;
      try { history.replaceState(null, "", location.pathname + location.hash); } catch { /* ignore */ }
      render();
    },
    toggleFilter: () => { state.filterOpen = !state.filterOpen; render(); },
    showPro: () => {
      const pro = state.users.find(item => item.id === id);
      if (pro) renderProModal(pro);
    },
    closeProModal: () => document.getElementById("pro-modal")?.remove(),
    openGallery: () => {
      const pro = state.users.find(item => item.id === id);
      if (pro) renderGallery(pro, value);
    },
    closeGallery: () => document.getElementById("gallery-overlay")?.remove(),
    galleryPrev: () => {
      const photos = galleryPhotosForId(id);
      if (!photos.length) return;
      renderGallery({ id, workPhotos: photos }, (Number(value) || 0) - 1);
    },
    galleryNext: () => {
      const photos = galleryPhotosForId(id);
      if (!photos.length) return;
      renderGallery({ id, workPhotos: photos }, (Number(value) || 0) + 1);
    }
  };

  if (!actions[action]) return;
  const result = actions[action]();
  if (result?.catch) result.catch(error => showError("تعذر تنفيذ العملية.", error));
});

document.addEventListener("input", (event) => {
  const el = event.target;
  if (!el?.name) return;

  if (el.name === "search") state.filters.search = el.value;
  if (el.name === "cityFilter") state.filters.city = el.value;
  if (el.name === "notes") state.notes = el.value;
  if (el.name.startsWith("requestNote:")) {
    updateRequestNoteDraft(el.name.replace("requestNote:", ""), el.value);
  }
  if (el.closest("#register-form")) {
    if (el.name !== "password" && el.name !== "confirm") {
      state.register.data[el.name] = el.type === "checkbox" ? el.checked : el.value;
    }
  }
});

document.addEventListener("change", (event) => {
  const el = event.target;
  if (el?.type === "file" && el.dataset.previewTarget) {
    previewImageSelection(el);
    return;
  }
  if (!el?.name) return;

  if (el.name === "jobFilter") {
    state.filters.job = el.value || DEFAULT_JOB_FILTER;
    render();
    return;
  }
  if (el.name === "cityFilter") {
    state.filters.city = el.value;
    return;
  }
  if (el.name === "ratingFilter") {
    state.filters.rating = el.value || "all";
    return;
  }
  if (el.name === "availabilityFilter") {
    state.filters.availability = el.value || "all";
    return;
  }
  if (el.name === "sortFilter") {
    state.filters.sort = el.value || "recommended";
    return;
  }
  if (el.closest("#register-form") && el.name === "hasDiploma") {
    state.register.data.hasDiploma = el.checked;
    render();
  }
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (!form?.id) return;

  if (form.id === "login-form") {
    login();
    return;
  }
  if (form.id === "register-form") {
    if (state.register.role === "pro" && state.register.step === 1) nextRegister();
    else saveRegister();
    return;
  }
  if (form.id === "migration-form") {
    migrateLegacyAccount();
    return;
  }
  if (form.id === "account-form") {
    saveAccount();
    return;
  }
  if (form.id === "request-form") {
    submitRequest();
    return;
  }
  if (form.id === "quote-form") {
    submitQuote();
    return;
  }
  if (form.id === "review-form") {
    submitReview();
    return;
  }
  if (form.id === "report-form") {
    submitReport();
    return;
  }
  if (form.id === "verification-form") {
    submitVerification();
    return;
  }
  if (form.id === "home-search-form") {
    const value = form.querySelector("input[name='search']")?.value || "";
    state.filters.search = value;
    render();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  ["gallery-overlay", "pro-modal", "request-modal", "request-detail-modal", "quote-modal", "review-modal", "report-modal", "verification-modal"].forEach(id => document.getElementById(id)?.remove());
  document.querySelectorAll(".lang-dropdown.show").forEach(dropdown => dropdown.classList.remove("show"));
});

window.addEventListener("hashchange", () => {
  const page = location.hash.replace("#", "");
  const allowed = ["home", "history", "favorite", "account", "requests", "notes", "dashboard", "notifications", "reports"];
  if (!allowed.includes(page)) return;
  if (!state.user) {
    state.screen = "welcome";
    render();
    return;
  }
  if (page === "dashboard" && state.user.role !== "pro") {
    state.screen = "home";
    render();
    return;
  }
  setScreen(page, false);
});

/* --------------------------------------------------------------------------
   Authentication actions
   -------------------------------------------------------------------------- */
function isValidUsername(username) {
  return /^[a-zA-Z0-9_]{3,32}$/.test(username) && !RESERVED_USERNAMES.has(username.toLowerCase());
}

function isValidFullName(fullName) {
  return /^[\p{L}\p{M}\s'’.-]{2,80}$/u.test(String(fullName || "").trim());
}

function isValidPhone(phone) {
  const normalized = normalizeLocalPhone(phone);
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function uuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `m-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readRegisterPassword() {
  if (state.register.role === "pro") return pendingRegistrationPassword;
  const form = document.querySelector("#register-form");
  return form?.querySelector("input[name='password']")?.value || "";
}

function readRegisterConfirmation() {
  const form = document.querySelector("#register-form");
  return form?.querySelector("input[name='confirm']")?.value || "";
}

async function login() {
  if (!state.role) return fail("يجب اختيار نوع الحساب أولاً.");
  const form = document.querySelector("#login-form");
  const username = form?.querySelector("input[name='username']")?.value.trim() || "";
  const password = form?.querySelector("input[name='password']")?.value || "";
  if (!username || !password) return fail("يرجى ملء جميع الحقول المطلوبة.");
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");

  try {
    const credential = await authFb.signInWithEmailAndPassword(
      auth,
      usernameToAuthEmail(username),
      password
    );
    return await establishSession(credential.user, state.role);
  } catch (error) {
    return showError("تعذر تسجيل الدخول.", error);
  }
}

function startRegister(role) {
  if (!["client", "pro"].includes(role)) return;
  state.register = { step: 1, role, data: {} };
  pendingRegistrationPassword = "";
  state.screen = "register";
  render();
}

async function nextRegister() {
  if (state.register.role !== "pro") return;
  const form = document.querySelector("#register-form");
  const username = form?.querySelector("input[name='username']")?.value.trim() || "";
  const password = form?.querySelector("input[name='password']")?.value || "";
  const confirm = form?.querySelector("input[name='confirm']")?.value || "";

  if (!username || !password || !confirm) return fail("يرجى ملء جميع الحقول المطلوبة.");
  if (!isValidUsername(username)) return fail("اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً لاتينياً أو رقماً أو شرطة سفلية.");
  if (password.length < 8) return fail("كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل.");
  if (password.length > 128) return fail("كلمة المرور طويلة جداً.");
  if (password !== confirm) return fail("كلمة المرور وتأكيدها غير متطابقين.");

  hydrateRegisterDataFromForm();
  state.register.data.username = username;
  pendingRegistrationPassword = password;
  state.register.step = 2;
  render();
  return true;
}

function validateProfileData({ fullName, phone, city, role, whatsapp, job, address }) {
  if (!isValidFullName(fullName)) return "الإسم الكامل غير صالح.";
  if (!isValidPhone(phone)) return "رقم الهاتف غير صالح.";
  if (!CITIES.includes(city)) return "يجب اختيار مدينة من القائمة.";
  if (role === "pro") {
    if (!isValidPhone(whatsapp)) return "رقم واتساب غير صالح.";
    if (!JOBS.includes(job)) return "يجب اختيار حرفة من القائمة.";
    if (!address || String(address).trim().length < 3) return "يرجى إدخال عنوان صالح.";
    if (String(address).length > 200) return "العنوان طويل جداً.";
  }
  return "";
}

async function saveRegister() {
  const role = state.register.role === "pro" ? "pro" : "client";
  hydrateRegisterDataFromForm();
  const data = state.register.data;
  const username = String(data.username || "").trim();
  const password = readRegisterPassword();
  const confirm = readRegisterConfirmation();

  if (!username || !password) {
    if (role === "pro" && !password) {
      state.register.step = 1;
      render();
      return fail("أعد إدخال كلمة المرور.");
    }
    return fail("يرجى ملء جميع الحقول المطلوبة.");
  }
  if (!isValidUsername(username)) return fail("اسم المستخدم غير صالح أو محجوز.");
  if (password.length < 8) return fail("كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل.");
  if (password.length > 128) return fail("كلمة المرور طويلة جداً.");
  if (role === "client" && password !== confirm) return fail("كلمة المرور وتأكيدها غير متطابقين.");

  const fullName = String(data.fullName || "").trim();
  const phone = normalizeLocalPhone(data.phone);
  const city = String(data.city || "").trim();
  const whatsapp = role === "pro" ? normalizeLocalPhone(data.whatsapp) : "";
  const job = role === "pro" ? String(data.job || "") : "";
  const address = role === "pro" ? String(data.address || "").trim() : "";
  const validation = validateProfileData({ fullName, phone, city, role, whatsapp, job, address });
  if (validation) return fail(validation);

  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");

  let credential;
  try {
    credential = await authFb.createUserWithEmailAndPassword(
      auth,
      usernameToAuthEmail(username),
      password
    );
  } catch (error) {
    return showError("تعذر إنشاء الحساب.", error);
  }

  const hasDiploma = role === "pro" && Boolean(data.hasDiploma);
  const profile = {
    id: uuid(),
    uid: credential.user.uid,
    role,
    username,
    usernameLower: normalizeUsername(username),
    fullName,
    phone,
    whatsapp,
    city,
    job,
    address,
    rating: "جديد",
    hasDiploma,
    verificationStatus: hasDiploma ? "pending" : "none",
    verified: false,
    status: "active",
    photoURL: "",
    workPhotos: [],
    bio: "",
    services: [],
    workingHours: "",
    availability: "available",
    acceptingRequests: true,
    createdAt: new Date().toISOString(),
    serverCreatedAt: fb.serverTimestamp(),
    updatedAt: fb.serverTimestamp()
  };

  try {
    await fb.setDoc(fb.doc(db, USERS_COLLECTION, credential.user.uid), profile);
  } catch (error) {
    await authFb.deleteUser(credential.user).catch(cleanupError => {
      console.error("Could not remove the Auth user after a profile write failure.", cleanupError);
    });
    return showError("تعذر حفظ ملف الحساب.", error);
  }

  pendingRegistrationPassword = "";
  state.register = { step: 1, role: "", data: {} };
  toast("تم إنشاء حسابك بنجاح.");
  return establishSession(credential.user, role);
}

async function migrateLegacyAccount() {
  const legacy = state.legacyClient;
  if (!legacy) return fail("لا يوجد حساب قديم على هذا الجهاز.");
  const form = document.querySelector("#migration-form");
  const username = form?.querySelector("input[name='username']")?.value.trim() || "";
  const password = form?.querySelector("input[name='password']")?.value || "";
  const confirm = form?.querySelector("input[name='confirm']")?.value || "";

  if (!username || !password || !confirm) return fail("يرجى ملء جميع الحقول المطلوبة.");
  if (!isValidUsername(username)) return fail("اسم المستخدم غير صالح أو محجوز.");
  if (password.length < 8) return fail("كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل.");
  if (password !== confirm) return fail("كلمة المرور وتأكيدها غير متطابقين.");

  const fullName = String(legacy.fullName || "").trim();
  const phone = normalizeLocalPhone(legacy.phone);
  const city = String(legacy.city || "").trim();
  if (!fullName || !isValidPhone(phone)) return fail("بيانات الحساب القديم غير مكتملة.");
  if (!city) return fail("بيانات الحساب القديم غير مكتملة.");

  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");

  let credential;
  try {
    credential = await authFb.createUserWithEmailAndPassword(
      auth,
      usernameToAuthEmail(username),
      password
    );
  } catch (error) {
    return showError("تعذر ترقية الحساب.", error);
  }

  const profile = {
    id: legacy.id || uuid(),
    uid: credential.user.uid,
    role: "client",
    username,
    usernameLower: normalizeUsername(username),
    fullName,
    phone,
    whatsapp: "",
    city,
    job: "",
    address: "",
    rating: "جديد",
    hasDiploma: false,
    verificationStatus: "none",
    verified: false,
    status: "active",
    photoURL: "",
    workPhotos: [],
    bio: "",
    services: [],
    workingHours: "",
    availability: "available",
    acceptingRequests: true,
    createdAt: legacy.createdAt || new Date().toISOString(),
    serverCreatedAt: fb.serverTimestamp(),
    updatedAt: fb.serverTimestamp()
  };

  try {
    await fb.setDoc(fb.doc(db, USERS_COLLECTION, credential.user.uid), profile);
  } catch (error) {
    await authFb.deleteUser(credential.user).catch(cleanupError => {
      console.error("Could not remove the Auth user after a profile write failure.", cleanupError);
    });
    return showError("تعذر حفظ ملف الحساب.", error);
  }

  remove(LEGACY_CLIENT_KEY);
  sessionStorage.removeItem(LEGACY_SKIP_MIGRATION_KEY);
  state.legacyClient = null;
  toast(t("accountSecured"));
  return establishSession(credential.user, "client");
}

/* --------------------------------------------------------------------------
   Profile, requests and local data actions
   -------------------------------------------------------------------------- */
function hydrateRegisterDataFromForm() {
  const form = document.querySelector("#register-form");
  if (!form) return;
  const data = new FormData(form);
  for (const [key, value] of data.entries()) {
    if (key === "password" || key === "confirm") continue;
    state.register.data[key] = String(value);
  }
  for (const checkbox of form.querySelectorAll("input[type='checkbox'][name]")) {
    if (checkbox.name === "password" || checkbox.name === "confirm") continue;
    state.register.data[checkbox.name] = checkbox.checked;
  }
}

async function saveAccount() {
  if (state.busy || publicUploadInProgress) return false;
  if (!state.user) return fail(t("loginRequired"));
  const form = document.querySelector("#account-form");
  if (!form) return false;

  const fullName = form.querySelector("input[name='fullName']")?.value.trim() || "";
  const phone = normalizeLocalPhone(form.querySelector("input[name='phone']")?.value || "");
  const city = form.querySelector("input[name='city']")?.value.trim() || "";
  const whatsapp = state.user.role === "pro" ? normalizeLocalPhone(form.querySelector("input[name='whatsapp']")?.value || "") : "";
  const job = state.user.role === "pro" ? form.querySelector("select[name='job']")?.value || "" : "";
  const address = state.user.role === "pro" ? form.querySelector("input[name='address']")?.value.trim() || "" : "";
  const fileInput = form.querySelector("input[name='photoFile']");
  const hasPhotoFile = Boolean(fileInput?.files?.length);
  const photoInput = form.querySelector("input[name='photoURL']")?.value.trim() || "";
  let photoURL = photoInput ? safeImageUrl(photoInput) : "";
  if (!hasPhotoFile && photoInput && !photoURL) return fail("رابط الصورة غير صالح. استعمل رابطاً يبدأ بـ http أو https.");
  let photoPublicId = photoURL && photoURL === safeImageUrl(state.user.photoURL)
    ? String(state.user.photoPublicId || "")
    : "";
  const bio = state.user.role === "pro" ? form.querySelector("textarea[name='bio']")?.value.trim() || "" : "";
  const workingHours = state.user.role === "pro" ? form.querySelector("input[name='workingHours']")?.value.trim() || "" : "";
  if (bio.length > 500) return fail("الوصف طويل جداً.");
  if (workingHours.length > 120) return fail("أوقات العمل طويلة جداً.");
  const validation = validateProfileData({
    fullName, phone, city, role: state.user.role, whatsapp, job, address
  });
  if (validation) return fail(validation);

  if (hasPhotoFile) {
    if (!state.isOnline) return fail("لا يمكن رفع الصورة دون اتصال. أعد المحاولة لاحقاً.");
    state.busy = true;
    publicUploadInProgress = true;
    try {
      const result = await uploadPublicImage(fileInput.files[0], {
        onProgress: percent => setUploadStatus(form, `جاري رفع الصورة الشخصية... ${percent}%`, percent)
      });
      photoURL = result.url;
      photoPublicId = result.publicId;
    } catch (error) {
      console.error("Could not upload the profile photo.", error);
      setUploadStatus(form, "", 0);
      return fail(publicImageErrorMessage(error));
    } finally {
      state.busy = false;
      publicUploadInProgress = false;
    }
  }

  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");

  const updates = {
    fullName,
    phone,
    city,
    updatedAt: fb.serverTimestamp()
  };
  if (state.user.role === "pro") {
    updates.whatsapp = whatsapp;
    updates.job = job;
    updates.address = address;
    updates.photoURL = photoURL;
    updates.photoPublicId = photoPublicId;
    updates.bio = bio;
    updates.workingHours = workingHours;
  }

  state.busy = true;
  try {
    await fb.updateDoc(
      fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid),
      updates
    );
  } catch (error) {
    return showError("تعذر حفظ التعديلات.", error);
  } finally {
    state.busy = false;
  }

  state.user = normalizeUser({ ...state.user, ...updates, updatedAt: new Date().toISOString() });
  save(SESSION_CACHE_KEY, state.user);
  state.users = state.users.map(item => item.uid === state.user.uid ? state.user : item);
  save("mallem_users", state.users);
  state.editingAccount = false;
  toast("تم حفظ التعديلات.");
  render();
  return true;
}

async function deleteAccount() {
  if (!state.user) return fail(t("loginRequired"));
  if (!confirm("هل أنت متأكد من حذف الحساب؟ لا يمكن استعادته بعد الحذف.")) return false;
  if (!(await initFirebase())) return fail("تعذر الاتصال بالخدمة. تحقق من الإنترنت.");

  try {
    const current = auth.currentUser;
    if (!current) return fail(t("loginRequired"));
    const email = current.email;
    if (email) {
      const password = window.prompt("أدخل كلمة المرور لتأكيد حذف الحساب:");
      if (password === null) return false;
      if (!password) return fail("كلمة المرور مطلوبة لتأكيد الحذف.");
      const credential = authFb.EmailAuthProvider.credential(email, password);
      await authFb.reauthenticateWithCredential(current, credential);
    }

    await fb.deleteDoc(fb.doc(db, USERS_COLLECTION, state.user.docId || state.user.uid));
    removeUserLocalData();
    await authFb.deleteUser(current);
    remove(SESSION_CACHE_KEY);
    remove("mallem_users");
    remove("mallem_blocked");
    state.user = null;
    state.firebaseUser = null;
    state.requests = [];
    state.favorites = [];
    state.history = [];
    state.notes = "";
    state.screen = "welcome";
    clearInterval(syncInterval);
    syncInterval = null;
    render();
    toast("تم حذف الحساب.");
    return true;
  } catch (error) {
    return showError("تعذر حذف الحساب.", error);
  }
}

async function logout() {
  clearInterval(syncInterval);
  syncInterval = null;
  state.user = null;
  state.firebaseUser = null;
  state.requests = [];
  state.favorites = [];
  state.history = [];
  state.notes = "";
  state.blocked = null;
  state.editingAccount = false;
  state.screen = "welcome";
  remove(SESSION_CACHE_KEY);
  remove("mallem_users");
  remove("mallem_blocked");
  if (authFb && auth) await authFb.signOut(auth).catch(error => console.warn("Firebase sign out failed.", error));
  render();
}

function saveNotes() {
  saveScoped("mallem_notes", state.notes);
  toast("تم حفظ الملاحظات.");
}

function updateRequestNoteDraft(id, note) {
  state.requests = state.requests.map(request =>
    (request.docId === id || request.id === id) ? { ...request, note } : request
  );
}

/* --------------------------------------------------------------------------
   Local view state
   -------------------------------------------------------------------------- */
function filteredPros() {
  const query = state.filters.search.trim().toLowerCase();
  const userCity = state.user?.city?.trim() || "";
  const ratingFilter = state.filters.rating === "all" ? 0 : Number(state.filters.rating) || 0;
  const availabilityFilter = state.filters.availability || "all";
  const sort = state.filters.sort || "recommended";
  return state.users
    .filter(pro => pro?.role === "pro")
    .filter(pro => {
      const text = `${displayName(pro)} ${pro.username || ""} ${pro.job || ""} ${pro.city || ""} ${pro.address || ""} ${pro.bio || ""} ${(pro.services || []).map(service => service.title).join(" ")}`.toLowerCase();
      const ratingInfo = proRatingInfo(pro);
      const availability = pro.acceptingRequests === false ? "paused" : pro.availability;
      return pro.status !== "blocked"
        && (!query || text.includes(query))
        && (!state.filters.city || pro.city === state.filters.city)
        && (state.filters.job === DEFAULT_JOB_FILTER || pro.job === state.filters.job)
        && (!ratingFilter || ratingInfo.average >= ratingFilter)
        && (availabilityFilter === "all" || availability === availabilityFilter);
    })
    .sort((a, b) => {
      const ratingA = proRatingInfo(a);
      const ratingB = proRatingInfo(b);
      if (sort === "rating") {
        return ratingB.average - ratingA.average || ratingB.count - ratingA.count || Number(b.verified) - Number(a.verified);
      }
      if (sort === "newest") {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      const aCity = userCity && (a.city || "").trim() === userCity ? 0 : 1;
      const bCity = userCity && (b.city || "").trim() === userCity ? 0 : 1;
      return aCity - bCity
        || Number(b.verified) - Number(a.verified)
        || ratingB.average - ratingA.average
        || ratingB.count - ratingA.count;
    });
}

function toggleFavorite(id) {
  if (!id) return;
  state.favorites = state.favorites.includes(id)
    ? state.favorites.filter(item => item !== id)
    : [...state.favorites, id];
  saveScoped("mallem_favorites", state.favorites);
  render();
}

function registerContact(id, callback) {
  if (id) {
    state.history = [id, ...state.history.filter(item => item !== id)].slice(0, 30);
    saveScoped("mallem_history", state.history);
  }
  callback();
}

function setScreen(screen, updateHash = true) {
  if (!state.user && !["welcome", "register", "migrate"].includes(screen)) {
    state.screen = "welcome";
    render();
    return;
  }
  if (screen === "dashboard" && state.user?.role !== "pro") screen = "home";
  state.screen = screen;
  if (updateHash && ["home", "history", "favorite", "account", "requests", "notes", "dashboard", "notifications", "reports"].includes(screen)) {
    if (location.hash !== `#${screen}`) location.hash = screen;
  }
  syncThenRender();
}

/* --------------------------------------------------------------------------
   Start
   -------------------------------------------------------------------------- */
init();




