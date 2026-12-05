# منصة معلم — نسخة Staging

نسخة تجريبية مستقلة من منصة **معلم**، مخصصة للمعاينة والاختبار قبل النشر. هذا المستودع لا يحتوي على تاريخ Git الأصلي ولا على `node_modules` أو نسخ احتياطية.

**المعاينة المباشرة:** https://amine-almadini.github.io/Mallem-Staging/

## التشغيل محلياً

المشروع موقع ثابت لا يحتاج إلى build. شغّله من جذر المجلد عبر أي خادم ملفات:

```bash
python -m http.server 8124
```

ثم افتح:

- الصفحة التعريفية: `http://127.0.0.1:8124/`
- التطبيق: `http://127.0.0.1:8124/main.html`
- لوحة الإدارة: `http://127.0.0.1:8124/Admin.html`

> لا تفتح الملفات مباشرة عبر `file://`، لأن Firebase Auth وService Worker يحتاجان إلى أصل HTTP/HTTPS.

## المزايا

- واجهة عربية RTL مع تبديل الفرنسية والإنجليزية.
- بحث وتصفية الحرفيين حسب الحرفة والمدينة والتقييم والتوفر.
- ملفات مهنية، معرض أعمال، خدمات، تقييمات، مفضلة، وطلبات خدمة.
- لوحة إدارة للمراجعة والتوثيق والبلاغات وسجل التدقيق.
- PWA مع Service Worker وذاكرة مؤقتة للواجهة فقط.

## الخدمات والإعداد

- **Firebase (Spark):** Auth وFirestore وStorage. إعداد الويب العام موجود في `firebase-config.js`.
- **Cloudinary:** رفع الصور العامة عبر Preset غير موقّع:
  - Cloud name: `yprmgj5k`
  - Upload preset: `maallem_public_images`
  - لا يوجد API Secret أو API Key في الواجهة.
- **وثائق التوثيق:** تبقى في Firebase Storage الخاص، ولا تُرفع إلى Cloudinary العام.

راجع [SECURITY-DEPLOYMENT.md](SECURITY-DEPLOYMENT.md) لخطوات الأمان والنشر اليدوي.

> **مهم:** ملفات `firestore.rules` و`storage.rules` موجودة محلياً ولم تُنشر إلى Firebase. قبل تشغيل نسخة حقيقية، راجعها وانشرها يدوياً من Firebase Console، وأضف نطاق GitHub Pages إلى Authorized domains في Firebase Authentication.

## ملاحظات

- هذا مستودع تجريبي مستقل، وليس المستودع الرسمي للمشروع.
- لا ترفع أي مفاتيح خاصة أو `API Secret` إلى المستودع.
- الصور القديمة تبقى عبر روابطها الأصلية؛ إزالة صورة من الواجهة تفصل مرجعها في Firestore فقط ولا تحذفها من Cloudinary.
