/*
 * Public landing page language switcher.
 * The same `mallem_lang` key is shared with the authenticated application.
 */
(() => {
  "use strict";

  const LANG_KEY = "mallem_lang";
  const supported = ["ar", "fr", "en"];

  const translations = {
    ar: {
      documentTitle: "منصة معلم | حرفيون موثوقون في المغرب",
      brand: "منصة معلم",
      navFeatures: "المميزات",
      navHow: "كيف تعمل",
      navStart: "ابدأ الآن",
      eyebrow: "حرفيون موثوقون في كل المغرب",
      title: "منصة معلم",
      lead: "اعثر على الحرفي المناسب في مدينتك، تواصل معه مباشرة، واحفظ طلباتك وملاحظاتك في مكان واحد آمن.",
      start: "ابدأ الآن",
      discover: "اكتشف المزيد",
      point1: "بحث بالحرفة والمدينة",
      point2: "تواصل مباشر عبر الهاتف أو واتساب",
      point3: "حساب محمي عبر Firebase",
      note1: "ابحث بالحرفة والمدينة",
      note2: "حساب محمي وموثوق",
      trust1: "حرفيون في مختلف مدن المغرب",
      trust2: "ملفات مهنية قابلة للتحقق",
      trust3: "تواصل مباشر دون وسطاء",
      whyEyebrow: "لماذا معلم",
      whyTitle: "علاش معلم؟",
      whySub: "منصة مصممة باش تجمع بين الحرفيين والزبناء بسهولة وثقة.",
      feat1T: "بحث سريع",
      feat1D: "قلب بالحرفة والمدينة ولقى المعلم المناسب لخدمتك فدقايق.",
      feat2T: "حسابات مهنية",
      feat2D: "كل حرفي عندو مساحتو الخاصة باش يعرض خدماته ويتواصل مع الزبناء.",
      feat3T: "توثيق ومعاينة",
      feat3D: "الحرفيون الموثقين عندهم علامة توثيق باش تزيد الثقة فالتعامل.",
      howEyebrow: "كيف تبدأ",
      howTitle: "ثلاث خطوات فقط",
      howSub: "من البحث إلى التواصل، كل شيء واضح وبسيط.",
      step1T: "أنشئ حسابك",
      step1D: "سجل كزبون أو حرفي عبر Firebase Authentication.",
      step2T: "ابحث أو اعرض خدماتك",
      step2D: "ابحث بالمدينة والحرفة، أو أنشئ ملفك المهني كحرفي.",
      step3T: "تواصل بثقة",
      step3D: "اتصل أو راسل عبر واتساب، واحفظ ملاحظاتك داخل حسابك.",
      ctaTitle: "جاهز للبدء؟",
      ctaDesc: "سواء كنت زبوناً أو حرفياً، منصة معلم فتحاتك باش تلقى الخدمة المناسبة.",
      ctaBtn: "دخل للمنصة",
      footer: "جميع الحقوق محفوظة © Mallem 2026",
      footerFeatures: "المميزات",
      footerHow: "كيف تعمل",
      footerApp: "دخول المنصة"
    },
    fr: {
      documentTitle: "Mallem | Artisans de confiance au Maroc",
      brand: "Mallem",
      navFeatures: "Fonctionnalités",
      navHow: "Comment ça marche",
      navStart: "Commencer",
      eyebrow: "Des artisans de confiance partout au Maroc",
      title: "Plateforme Mallem",
      lead: "Trouvez l'artisan idéal dans votre ville, contactez-le directement et gardez vos demandes et notes dans un espace sécurisé.",
      start: "Commencer",
      discover: "En savoir plus",
      point1: "Recherche par métier et par ville",
      point2: "Contact direct par téléphone ou WhatsApp",
      point3: "Compte protégé par Firebase",
      note1: "Recherche par métier",
      note2: "Compte sécurisé et vérifié",
      trust1: "Artisans dans toutes les villes du Maroc",
      trust2: "Profils professionnels vérifiables",
      trust3: "Contact direct, sans intermédiaire",
      whyEyebrow: "Pourquoi Mallem",
      whyTitle: "Pourquoi Mallem ?",
      whySub: "Une plateforme conçue pour réunir artisans et clients en toute confiance.",
      feat1T: "Recherche rapide",
      feat1D: "Cherchez par métier et par ville, trouvez l'artisan qu'il vous faut en quelques minutes.",
      feat2T: "Comptes professionnels",
      feat2D: "Chaque artisan dispose de son espace pour présenter ses services et échanger avec les clients.",
      feat3T: "Vérification et confiance",
      feat3D: "Les artisans vérifiés portent un badge de confiance pour des échanges sereins.",
      howEyebrow: "Comment commencer",
      howTitle: "Trois étapes simples",
      howSub: "De la recherche au contact, tout est clair et simple.",
      step1T: "Créez votre compte",
      step1D: "Inscrivez-vous comme client ou artisan via Firebase Authentication.",
      step2T: "Cherchez ou présentez vos services",
      step2D: "Recherchez par ville et métier, ou créez votre profil professionnel.",
      step3T: "Contactez en confiance",
      step3D: "Appelez ou écrivez sur WhatsApp, et gardez vos notes dans votre compte.",
      ctaTitle: "Prêt à commencer ?",
      ctaDesc: "Que vous soyez client ou artisan, Mallem vous ouvre ses portes.",
      ctaBtn: "Accéder à la plateforme",
      footer: "Tous droits réservés © Mallem 2026",
      footerFeatures: "Fonctionnalités",
      footerHow: "Comment ça marche",
      footerApp: "Ouvrir la plateforme"
    },
    en: {
      documentTitle: "Mallem | Trusted craftsmen in Morocco",
      brand: "Mallem",
      navFeatures: "Features",
      navHow: "How it works",
      navStart: "Get Started",
      eyebrow: "Trusted craftsmen across Morocco",
      title: "The Mallem Platform",
      lead: "Find the right craftsman in your city, contact them directly, and keep your requests and notes in one secure place.",
      start: "Get Started",
      discover: "Learn More",
      point1: "Search by trade and city",
      point2: "Direct contact by phone or WhatsApp",
      point3: "Account protected by Firebase",
      note1: "Search by trade",
      note2: "Secure, verified account",
      trust1: "Craftsmen across Moroccan cities",
      trust2: "Verifiable professional profiles",
      trust3: "Direct contact, no middlemen",
      whyEyebrow: "Why Mallem",
      whyTitle: "Why Mallem?",
      whySub: "A platform designed to bring craftsmen and clients together with trust and ease.",
      feat1T: "Quick Search",
      feat1D: "Search by trade and city, and find the right craftsman in minutes.",
      feat2T: "Professional Accounts",
      feat2D: "Every craftsman has a dedicated space to showcase services and connect with clients.",
      feat3T: "Verification & Trust",
      feat3D: "Verified craftsmen carry a trust badge for confident interactions.",
      howEyebrow: "Getting started",
      howTitle: "Three simple steps",
      howSub: "From search to contact, everything is clear and simple.",
      step1T: "Create your account",
      step1D: "Sign up as a client or craftsman through Firebase Authentication.",
      step2T: "Search or showcase your work",
      step2D: "Search by city and trade, or build your professional profile.",
      step3T: "Connect with confidence",
      step3D: "Call or message on WhatsApp, and keep your notes inside your account.",
      ctaTitle: "Ready to start?",
      ctaDesc: "Whether you're a client or a craftsman, Mallem is here for you.",
      ctaBtn: "Enter the platform",
      footer: "All rights reserved © Mallem 2026",
      footerFeatures: "Features",
      footerHow: "How it works",
      footerApp: "Open the platform"
    }
  };

  const root = document.documentElement;
  const langButtons = Array.from(document.querySelectorAll("[data-lang]"));
  const translatable = Array.from(document.querySelectorAll("[data-i18n]"));

  function applyLanguage(code) {
    if (!supported.includes(code)) return;
    const dictionary = translations[code];
    root.lang = code;
    root.dir = code === "ar" ? "rtl" : "ltr";
    document.title = dictionary.documentTitle;

    for (const element of translatable) {
      const key = element.dataset.i18n;
      if (dictionary[key]) element.textContent = dictionary[key];
    }

    for (const button of langButtons) {
      const active = button.dataset.lang === code;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    }

    try {
      localStorage.setItem(LANG_KEY, JSON.stringify(code));
    } catch (error) {
      console.warn("Language preference could not be saved.", error);
    }
  }

  for (const button of langButtons) {
    button.addEventListener("click", () => applyLanguage(button.dataset.lang));
  }

  let stored = null;
  try {
    const raw = localStorage.getItem(LANG_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        stored = typeof parsed === "string" ? parsed : null;
      } catch {
        // Older versions stored the plain language code.
        stored = raw;
      }
    }
  } catch (error) {
    console.warn("Language preference could not be read.", error);
  }

  applyLanguage(supported.includes(stored) ? stored : "ar");
})();
