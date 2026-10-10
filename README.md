# معرض أعمال ثلاثي الأبعاد — هوية بصرية سورية

Portfolio تفاعلي: غرفة معرض ثلاثية الأبعاد تتحرك الكاميرا داخلها مع التمرير.
React + Vite + TypeScript + Three.js (React Three Fiber / drei) + GSAP ScrollTrigger + Lenis.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # فحص الأنواع ثم البناء إلى dist
```

## الأوضاع والثيم

- **وضعان للتصفح**: «3D» (الجولة ثلاثية الأبعاد) و«المبسط» (بورتفوليو HTML كامل في `src/ui/simple/`).
  زر مستقل للتبديل بينهما في كل وضع، والاختيار يُحفظ. عند تعذر WebGL يُفتح المبسط تلقائياً.
- **ثيمان**: داكن وفاتح، بزر مستقل، يعملان في الوضعين (أربع حالات). أول زيارة تتبع إعداد نظام التشغيل،
  ثم يُحفظ اختيار الزائر. سكربت صغير في `index.html` يحدد الثيم قبل أول رسم فلا يظهر وميض.
- ألوان الواجهة: أدوار دلالية في `src/styles/tokens.css` (قسم لكل ثيم).
  في مشهد 3D الإضاءة فعلية: الثيم الفاتح = المصابيح مضاءة، والداكن = مطفأة ويبقى ضوء القمر والشاشات.
  التبديل بمفتاح واحد على الواجهة الخارجية بجانب الباب. قيم الحالتين في `lighting` ضمن `src/scene/theme.ts`،
  والمصابيح نفسها (ثريات، كشافات سقف) في `src/scene/Lighting.tsx`.
- الوضعان يقرآن البيانات نفسها من `src/data/` ويستخدمان مكوّن تفاصيل المشروع نفسه.

## أين أعدّل؟

| ما تريد تغييره | الملف |
| --- | --- |
| الاسم، النبذة، الإحصاءات، روابط التواصل | `src/data/profile.ts` |
| المشاريع (إضافة/حذف/تعديل، الصور والروابط، النوع `kind` لفلاتر الوضع المبسط) | `src/data/projects.ts` |
| المهارات ومستوياتها | `src/data/skills.ts` |
| مسار الكاميرا، نقاط التوقف، السرعة والنعومة | `src/config/camera.ts` |
| أبعاد الغرفة، المحاريب، الدهليز، البحرة، منصّة المكتب، مواضع الشاشات | `src/config/room.ts` |
| الألوان والخطوط (Design Tokens) | `src/config/tokens.ts` و `src/styles/tokens.css` |

صور المشاريع: ضع الملف في `public/projects/` ثم أضف `image: '/projects/name.webp'` للمشروع.
بدون صورة يُرسم غلاف هندسي بألوان المشروع. الروابط التي قيمتها `#` لا تُعرض للزائر.

## الكاميرا

المسار منحنى Catmull-Rom واحد مستمر (نحو 30 متراً): دخول عبر الدهليز، التفاف حول البحرة،
ثم دوران مع عقارب الساعة حول القاعة. التقدّم يُحسب بطول القوس فتبقى السرعة منتظمة،
والتمهّل عند المشاهد يُضبط بـ`dwell`، ونعومة اللحاق بـ`smoothTime` في `src/config/camera.ts`.
في وضع التطوير يطبع المتصفح تقرير `[camera] path OK` بعد فحص 2000 عيّنة للتأكد من
عدم اختراق الجدران أو العوائق وعدم وجود قفزات؛ أي تعديل على العقد يُفحص تلقائياً.

## البنية

```
src/
  config/   tokens · room (مخطط الغرفة) · camera (المسار والمشاهد)
  data/     profile · projects · skills
  store/    حالة التطبيق + تتبّع التحميل الفعلي
  lib/      canvas.ts — رسم نصوص وأغلفة الشاشات (عربية/RTL) كخامات
  scene/    Scene · Environment · Entrance · Lighting · CameraController
            ProjectGallery · ProjectScreen · AboutScreen · Hall · studio/
            SkillsBoard · ContactArea · Decor · Details · FreeNavigation · materials · theme
  ui/       ScrollController · UIOverlay · LoadingScreen · ProjectDetails · StaticSite
```

## الهوية البصرية

- **الألوان**: مأخوذة حرفياً من دليل الهوية (syrian.zone/syid): Forest، Golden Wheat، Deep Umber، Charcoal.
- **الخط**: «المراعي» (Almarai)، مفتوح المصدر بترخيص OFL، مضمَّن محلياً بصيغة WOFF2 فيراه كل الزوار.
  خط الهوية الرسمي «قمرة» مدفوع وغير مضمَّن؛ طريقة تفعيله عند توفر رخصة ويب موثّقة في `src/styles/tokens.css`.
- كل قيمة لونية سداسية في `src` من لوحة الدليل حصراً (يمكن التحقق بـ`grep -rhoE "#[0-9a-fA-F]{6}" src`).
- **الزخارف والعناصر المعمارية** (النجمة الثمانية، المشربية، الأبلق، الإيوان، البحرة، الدهليز) عناصر من العمارة الدمشقية التقليدية
  وليست جزءاً من الدليل الرسمي؛ ملف شعار الهوية المعتمد موجود في `public/brand/eagle.svg`.

## مجسمات Blender

مصدر الاستوديو في `tools/blender/build_studio.py`، ومفروشات القاعة (البحرة، المنحوتتان، المقعد، الحواجز، مجالس المحاريب، الشمعدانات والثريات) في `tools/blender/build_hall.py`، ومصدر أحواض الزيتون في
`tools/blender/build_planter.py`. كلاهما يصدّر مجسمات GLB بخامات PBR مضمّنة،
مع دمج الأجزاء الثابتة حسب الخامة. تبقى الشاشات والمراوح مستقلة للتفاعل.

```powershell
.\tools\blender\build.ps1 -PreviewDir "$PWD\artifacts\studio"
.\tools\blender\build.ps1 -Script build_planter.py -Out entrance-planter.glb
.\tools\blender\build.ps1 -Script build_hall.py -Out hall.glb
```

المعاينات وملف Blender القابل للتعديل في `artifacts/studio`.

أغلفة المشاريع في `public/projects` تُلتقط من `tools/mockups/index.html` عبر `tools/mockups/capture.mjs`.

## النشر والحماية

الموقع يُنشر على Cloudflare Pages (`npx wrangler pages deploy dist --project-name abdulhadi-portfolio`).
ملف `public/_headers` يضبط ترويسات الأمان (CSP، منع التضمين داخل إطارات، HSTS)، والبناء بلا source maps.
الحقوق محفوظة — انظر `LICENSE`.

## الأداء والوصول

- وضعا جودة («جودة عالية» / «وضع خفيف») مع تخفيض تلقائي عند هبوط معدل الإطارات.
- مصدر ظلال واحد، خامات مشتركة، وخريطة انعكاسات مولَّدة محلياً بلا ملفات HDR.
- `prefers-reduced-motion`: إيقاف التنعيم وحركة الافتتاح والحركات الدائمة.
- «نسخة مبسطة» HTML كاملة، وتظهر تلقائياً عند تعذر WebGL.
- المحتوى النصي كاملاً موجود في DOM لقارئات الشاشة.
- لوحة المفاتيح: الأسهم / PageUp / PageDown للتنقل بين المشاهد، Esc لإغلاق تفاصيل المشروع.
