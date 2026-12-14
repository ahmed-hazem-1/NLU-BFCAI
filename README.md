# NLU-BFCAI

the NLU Project for AI Department at BFCAI

## Team members
- Mazen Hisham
- Alaa Osama
- Omnia Mohamed
- Ahmed Hazem

---

## مِرصد — كاشف الذكاء الاصطناعي وإعادة الصياغة الانتقائية

واجهة عربية (RTL) لاكتشاف الأجزاء النصية المرجّحة بأنها من توليد الذكاء الاصطناعي، ثم إعادة صياغة الأجزاء المعلّمة فقط، مع إعادة تحقق تعرض نسبة AI قبل وبعد.

- **صفحتان:** لاندينج مختصرة (`index.html`) ومساحة العمل (`app.html`).
- **واجهة فقط:** HTML5 + CSS3 + JavaScript ES Modules، بدون أدوات بناء أو أطر عمل.
- **جاهزة لـ GitHub Pages:** كل المسارات نسبية.
- **نتائج حقيقية فقط:** كل فحص وإعادة صياغة من النماذج على السيرفر، دون أي بيانات وهمية.
- **خادم متوافق:** FastAPI على Hugging Face Spaces، بنقطتي `/detect` و`/humanize`.

### التشغيل محلياً

ES Modules و`fetch` الخاص بـ`benchmarks.json` يحتاجان خادماً محلياً (لا تفتح `app.html` مباشرة):

```bash
python -m http.server 8000
# ثم افتح http://localhost:8000  (اللاندينج)
# أو http://localhost:8000/app.html  (مساحة العمل مباشرة)
```

### الإعداد

الموقع متصل بالسيرفر الحي على Hugging Face: `https://omnia-n-mirsad-backend-rest.hf.space`. لا يوجد وضع تجريبي ولا بيانات وهمية: كل النتائج من النماذج الحقيقية، وإذا فشل السيرفر تظهر رسالة «للأسف السيرفر غير متاح حالياً، حاول لاحقاً».

1. الصق نصاً ثم اضغط **افحص النص** (أو Ctrl+Enter). اللصق و«لصق نص مثال» يبدآن الفحص تلقائياً.
2. يستغرق الطلب عادةً نحو 30 ثانية، والحد الأقصى للانتظار دقيقة واحدة.
3. من الإعدادات يمكن تغيير رابط السيرفر وضبط **عتبة التصنيف** (افتراضياً 60%)، وتُرسل مع كل طلب.
4. تُحفظ الإعدادات في `localStorage` تحت `nlu-ai.config.v3`.

عند ترك الرابط فارغاً يُستخدم السيرفر الافتراضي.

### عقد الـAPI

#### `POST {API_BASE_URL}/detect`

```json
{ "text": "النص العربي", "threshold": 60 }
```

```json
{
  "overall_ai_score": 78.5,
  "chunks": [
    { "id": 0, "text": "…", "ai_prob": 93.4, "is_ai": true }
  ]
}
```

#### `POST {API_BASE_URL}/humanize`

```json
{
  "chunks": [{ "id": 0, "text": "…", "ai_prob": 93.4, "is_ai": true }],
  "threshold": 60.0
}
```

```json
{
  "previous_ai_score": 78.5,
  "overall_ai_score": 14.2,
  "chunks": [
    { "id": 0, "text": "…", "ai_prob": 18.0, "is_ai": false, "was_rewritten": true }
  ]
}
```

- النسب تقبل 0–100، وتُصحح تلقائياً لو وصلت 0–1.
- يجب أن يسمح الخادم بـCORS للدومين المنشور، مثال FastAPI:

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://YOUR_USERNAME.github.io"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
```

- قد يستغرق Space الساكن وقتاً للاستيقاظ؛ المهلة في الواجهة 45 ثانية.

### النشر على GitHub Pages

1. ارفع ملفات الواجهة إلى المستودع (الجذر).
2. `Settings → Pages → Build and deployment → Deploy from a branch`.
3. اختر الفرع `main` والمجلد `/ (root)`، ثم احفظ.
4. افتح `https://USERNAME.github.io/REPO/` → اللاندينج، وزر «جرّب الآن» يفتح `app.html`.

لا حاجة لخطوة بناء. تأكد من استخدام HTTPS لأن الخادم يجب أن يكون HTTPS أيضاً.

### الملفات

| الملف | الدور |
|---|---|
| `index.html` | صفحة اللاندينج التعريفية — بدون JavaScript |
| `landing.css` | تنسيقات اللاندينج فقط |
| `app.html` | هيكل مساحة العمل، الحوارات، أيقونات SVG |
| `styles.css` | متغيرات التصميم والتخطيط والاستجابة والوصولية |
| `config.js` | الإعدادات الافتراضية والتخزين المحلي |
| `api.js` | طبقة `fetch`، التطبيع، رسائل الأخطاء |
| `app.js` | إدارة الحالة، الأحداث، بناء المقاطع، العرض |
| `benchmarks.json` | بيانات لوحة التقييم |
| `detector_training.ipynb` | دفتر تدريب/تجريب كاشف الكشف (من المستودع الأصلي) |

### نتائج التقييم

`benchmarks.json` الحالي يحتوي **قِيَماً توضيحية** موسومة بـ`is_placeholder: true`. استبدلها بنتائج التقييم النهائية قبل النشر العام. المتوقع:

- `detector`: precision/recall/F1/accuracy + confusion matrix.
- `humanizer`: عدد الأجزاء، المعلّمة قبل/بعد، متوسط الانخفاض، نسبة الحفاظ على النص.
- `score_reduction`: صفوف «قبل/بعد».

### ملاحظات

- لا يتم تخزين النصوص المرسلة في الواجهة؛ فقط إعدادات الاتصال.
- لا توجد حسابات أو رفع ملفات أو وضع ليلي.
- الحد الأقصى للنص 20,000 حرف.
