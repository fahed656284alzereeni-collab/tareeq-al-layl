import { supabase } from "./supabase-client.js?v=20261116-auth-bootstrap-v1";

const VAPID_PUBLIC_KEY = "BMoC648dv4JBQ-9UpQBGYfHTgppb1-cFBM-aU15D_TffIy1DdWUtSXQMoZTYQp3eIgwcINgjBJE_X01oAaL8UkU";
const serviceWorkerReady = "serviceWorker" in navigator
  ? navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(async registration => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      const showReloadButton = () => {
        let button = document.getElementById("mersal-update-reload");
        if (button) return button;
        button = document.createElement("button");
        button.id = "mersal-update-reload";
        button.type = "button";
        button.className = "primary-button";
        button.textContent = localStorage.getItem("mersal-language") === "en" ? "Update Mersal now" : "تحديث مرسال الآن";
        button.addEventListener("click", () => window.location.reload());
        document.body.append(button);
        return button;
      };
      const applyUpdate = () => {
        const active = document.activeElement;
        const editing = active && active.matches("input,textarea,select,[contenteditable='true']");
        const callOpen = document.querySelector("#voice-call-panel:not([hidden])");
        const dialogOpen = document.querySelector("[role='dialog']:not([hidden])");
        if (editing || callOpen || dialogOpen) { showReloadButton(); return; }
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !window.__mersalUpdateReloading) {
          window.__mersalUpdateReloading = true;
          applyUpdate();
        }
      });
      const checkForUpdates = () => {
        if (document.visibilityState === "visible") registration.update().catch(error => console.warn("Mersal update check:", error));
      };
      checkForUpdates();
      document.addEventListener("visibilitychange", checkForUpdates);
      window.setInterval(checkForUpdates, 60000);
      return navigator.serviceWorker.ready;
    }).catch(error => { console.error("Service worker:", error); return null; })
  : Promise.resolve(null);

// Capture the first auth event as soon as the client exists, rather than waiting
// for the remaining large application module to finish evaluating.
let authHandlingReady = false;
let pendingAuthState = null;
supabase.auth.onAuthStateChange((event, session) => {
  if (event !== "SIGNED_IN" && event !== "INITIAL_SESSION" && event !== "TOKEN_REFRESHED" && event !== "SIGNED_OUT") return;
  if (!authHandlingReady) {
    pendingAuthState = { session, event };
    return;
  }
  void queueSessionHandling(session, event);
});

// Subscribe to session restoration immediately. Registering this near client creation
// avoids waiting for the rest of the large application module to initialize before
// Supabase can deliver INITIAL_SESSION. The callback is deferred until module setup ends.

const $ = (selector) => document.querySelector(selector);

// Keep the group-management label visible while exposing it as plain text,
// not a heading, to assistive technologies such as VoiceOver.
function demoteGroupManagementLabel(root = document.body) {
  if (!root) return;
  const selector = "h1,h2,h3,h4,h5,h6,[role='heading']";
  const candidates = [];
  if (root.matches?.(selector)) candidates.push(root);
  candidates.push(...root.querySelectorAll?.(selector) || []);
  for (const element of candidates) {
    if (element.textContent.trim() !== "إدارة المجموعة") continue;
    const plainText = document.createElement("div");
    for (const attribute of [...element.attributes]) {
      if (attribute.name === "role" || attribute.name === "aria-level") continue;
      plainText.setAttribute(attribute.name, attribute.value);
    }
    plainText.textContent = element.textContent;
    element.replaceWith(plainText);
  }
}
demoteGroupManagementLabel();
if (document.body) {
  const groupHeadingObserver = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) demoteGroupManagementLabel(node);
      }
    }
  });
  groupHeadingObserver.observe(document.body, { childList: true, subtree: true });
}
const isMersalAuthPopup = window.name === "mersal-google-auth";

// Mersal interface language. User-generated messages, names, and statuses are never translated.
const mersalTranslations = {
  // Tools tab: complete Arabic/English coverage for static and dynamic interface text.
  "مرسال":"Mersal",
  "المكالمات":"Calls",
  "سجل المكالمات":"Call history",
  "بدء مكالمة":"Start a call",
  "ابدأ مكالمة صوتية أو مرئية مع شخص أو مجموعة من محادثاتك.":"Start an audio or video call with a person or group from your chats.",
  "مكالمة مرئية":"Video call",
  "مكالمة جماعية":"Group call",
  "محادثة فردية":"Private chat",
  "مراسلة نفسك":"Message yourself",
  "محادثة مع نفسك":"Chat with yourself",
  "مكتملة":"Completed",
  "فائتة":"Missed",
  "مرفوضة":"Declined",
  "ملغاة":"Cancelled",
  "فشلت":"Failed",
  "لم تكتمل":"Not completed",
  "إعادة الاتصال":"Call again",
  "إيقاف الكاميرا":"Turn camera off",
  "تشغيل الكاميرا":"Turn camera on",
  "معاينة الكاميرا":"Camera preview",
  "فيديو المشاركين":"Participants video",
  "يتصل بك مرئيًا.":" is video calling you.",
  " يتصل بك مرئيًا.":" is video calling you.",
  "لا توجد مكالمات سابقة.":"No previous calls.",
  "فيديو مشارك في المكالمة":"Call participant video",
  "المكالمة المرئية متصلة.":"Video call connected.",
  "المكالمات المرئية تحتاج إذن الكاميرا.":"Video calls require camera permission.",
  "المكالمات المرئية تحتاج متصفحًا آمنًا يدعم الميكروفون والكاميرا.":"Video calls require a secure browser with microphone and camera support.",
  "اسمح لمرسال باستخدام الميكروفون.":"Allow Mersal to use the microphone.",
  "اسمح لمرسال باستخدام الميكروفون والكاميرا.":"Allow Mersal to use the microphone and camera.",
  "لم يتم العثور على ميكروفون متاح.":"No microphone was found.",
  "لم يتم العثور على كاميرا أو ميكروفون متاح.":"No camera or microphone was found.",
  "لا توجد محادثات متاحة للمكالمات.":"No chats are available for calls.",
  "تعذر تجهيز سجل المكالمات: ":"Could not load call history: ",
  "الأدوات":"Tools",
  "أدوات عملية تساعدك أثناء استخدام مرسال.":"Practical tools to use while chatting on Mersal.",
  "الآلة الحاسبة":"Calculator",
  "عمليات حسابية ونسب مئوية وتقسيم الفواتير.":"Calculations, percentages, and bill splitting.",
  "فتح الأداة":"Open tool",
  "المفكرة السريعة":"Quick notes",
  "اكتب ملاحظاتك واحفظها وابحث فيها على هذا الجهاز.":"Write, save, and search notes on this device.",
  "إنشاء رموز QR":"Create QR codes",
  "حوّل رابطًا أو رقمًا أو نصًا إلى رمز QR.":"Turn a link, number, or text into a QR code.",
  "استطلاعات الرأي":"Polls",
  "إنشاء استطلاع رأي":"Create a poll",
  "استطلاع رأي":"Poll",
  "إرفاق ملف":"Attach a file",
  "تعذر تحميل الاستطلاع.":"Could not load the poll.",
  "لم يعد هذا الاستطلاع متاحًا.":"This poll is no longer available.",
  "لا يمكنك التصويت في هذه المحادثة بسبب الحظر.":"You cannot vote in this chat because of a block.",
  "أنشئ تصويتًا داخل مجموعة وشاهد النتائج.":"Create a poll in a group and view the results.",
  "العودة إلى الأدوات":"Back to tools",
  "الأداة":"Tool",
  "أدوات مرسال":"Mersal tools",
  "النتيجة":"Result",
  "أزرار الآلة الحاسبة":"Calculator keys",
  "مسح":"Clear",
  "حذف":"Delete",
  "حذف آخر رقم":"Delete last digit",
  "نسبة مئوية":"Percent",
  "قسمة":"Divide",
  "ضرب":"Multiply",
  "طرح":"Subtract",
  "جمع":"Add",
  "تغيير إشارة الرقم":"Change number sign",
  "فاصلة عشرية":"Decimal point",
  "يمكنك استخدام أزرار الآلة الحاسبة أو لوحة المفاتيح.":"Use the calculator buttons or your keyboard.",
  "تقسيم الفاتورة":"Split the bill",
  "قيمة الفاتورة":"Bill amount",
  "عدد الأشخاص":"Number of people",
  "نسبة الإكرامية (%)":"Tip percentage (%)",
  "احسب نصيب كل شخص":"Calculate each person's share",
  "أدخل البيانات لحساب نصيب كل شخص.":"Enter the details to calculate each person's share.",
  "عنوان الملاحظة":"Note title",
  "اكتب عنوانًا للملاحظة":"Enter a note title",
  "نص الملاحظة":"Note text",
  "اكتب ملاحظتك هنا":"Write your note here",
  "ملاحظة جديدة":"New note",
  "حفظ الملاحظة":"Save note",
  "حذف الملاحظة":"Delete note",
  "البحث في الملاحظات":"Search notes",
  "ابحث في ملاحظاتك":"Search your notes",
  "الملاحظات المحفوظة":"Saved notes",
  "تُحفظ الملاحظات على هذا الجهاز فقط، ولا تُرسل إلى خوادم مرسال.":"Notes are saved only on this device and are not sent to Mersal servers.",
  "النص أو الرابط أو رقم الهاتف":"Text, link, or phone number",
  "اكتب المحتوى الذي تريد تحويله إلى رمز QR":"Enter the content you want to turn into a QR code",
  "إنشاء رمز QR":"Generate QR code",
  "تنزيل رمز QR":"Download QR code",
  "نسخ المحتوى":"Copy content",
  "رمز QR الذي تم إنشاؤه":"Generated QR code",
  "أنشئ استطلاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.":"Create a poll in one of your groups. Members can vote and change their vote. Results are visible only to group members.",
  "المجموعة":"Group",
  "جارٍ تحميل المجموعات…":"Loading groups…",
  "سؤال الاستطلاع":"Poll question",
  "ما رأيك؟":"What do you think?",
  "الخيار الأول":"Option 1",
  "الخيار الثاني":"Option 2",
  "إضافة خيار":"Add option",
  "إزالة آخر خيار":"Remove last option",
  "إنشاء الاستطلاع":"Create poll",
  "استطلاعات المجموعة":"Group polls",
  "تحديث النتائج":"Refresh results",
  "شاشة الآلة الحاسبة: ":"Calculator display: ",
  "لا يمكن القسمة على صفر.":"Cannot divide by zero.",
  "عملية حسابية غير صحيحة.":"Invalid calculation.",
  "خطأ في العملية الحسابية":"Calculation error",
  "لا توجد نتائج مطابقة.":"No matching results.",
  "لا توجد ملاحظات محفوظة.":"No saved notes.",
  "ملاحظة بدون عنوان":"Untitled note",
  "لديك تغييرات غير محفوظة. هل تريد تجاهلها؟":"You have unsaved changes. Discard them?",
  "تم حفظ الملاحظة.":"Note saved.",
  "تعذر حفظ الملاحظة.":"Could not save the note.",
  "هل تريد حذف هذه الملاحظة؟":"Delete this note?",
  "تعذر حذف الملاحظة.":"Could not delete the note.",
  "تم حذف الملاحظة.":"Note deleted.",
  "تحقق من البيانات المدخلة.":"Check the entered values.",
  "نصيب كل شخص:":"Each person's share:",
  "الإجمالي مع الإكرامية:":"Total including tip:",
  "أدخل نصًا أو رابطًا أولًا.":"Enter text or a link first.",
  "جارٍ إنشاء رمز QR…":"Generating QR code…",
  "رمز QR للمحتوى: ":"QR code for content: ",
  "تم إنشاء رمز QR.":"QR code created.",
  "تعذر إنشاء رمز QR. حاول مرة أخرى.":"Could not create the QR code. Try again.",
  "تم نسخ المحتوى.":"Content copied.",
  "تعذر نسخ المحتوى.":"Could not copy the content.",
  "الخيار ":"Option ",
  "جارٍ تحميل الاستطلاعات…":"Loading polls…",
  "تعذر تحميل الاستطلاعات.":"Could not load polls.",
  "تعذر تحميل الاستطلاعات. حاول مرة أخرى.":"Could not load polls. Try again.",
  "لا توجد استطلاعات في هذه المجموعة بعد.":"There are no polls in this group yet.",
  " من ":" of ",
  " أصوات · ":" votes · ",
  "التصويت لخيار ":"Vote for ",
  "إجمالي الأصوات: ":"Total votes: ",
  " · تصويتك: ":" · Your vote: ",
  " · انتهى الاستطلاع":" · Poll closed",
  "حذف الاستطلاع":"Delete poll",
  "هل تريد حذف هذا الاستطلاع؟":"Delete this poll?",
  "تم حذف الاستطلاع.":"Poll deleted.",
  "تعذر حذف الاستطلاع. حاول مرة أخرى.":"Could not delete the poll. Try again.",
  "تم تسجيل صوتك.":"Your vote was recorded.",
  "تعذر تسجيل التصويت. حاول مرة أخرى.":"Could not record your vote. Try again.",
  "أدخل سؤال الاستطلاع.":"Enter a poll question.",
  "أضف خيارين على الأقل.":"Add at least two options.",
  "لا يمكن أن يتجاوز الاستطلاع 10 خيارات.":"A poll can have no more than 10 options.",
  "املأ جميع خيارات الاستطلاع.":"Complete every poll option.",
  "يجب أن تكون خيارات الاستطلاع مختلفة.":"Poll options must be different.",
  "تم إنشاء الاستطلاع.":"Poll created.",
  "تعذر إنشاء الاستطلاع. حاول مرة أخرى.":"Could not create the poll. Try again.",
  "لا توجد مجموعات متاحة لإنشاء استطلاع.":"No groups are available for creating a poll.",
  "اختر مجموعة":"Choose a group",
  "مجموعة":"Group",
  "تعذر تحميل المجموعات.":"Could not load groups.",
  "تعذر تحميل المجموعات. حاول مرة أخرى.":"Could not load groups. Try again.",

  "صورة المجموعة":"Group photo","حالات المجموعة":"Group statuses","تفعيل حالات المجموعة":"Enable group statuses","تظهر حالات المجموعة لأعضاء المجموعة فقط وتنتهي بعد 24 ساعة.":"Group statuses are visible only to group members and expire after 24 hours.","من يستطيع نشر الحالات؟":"Who can post statuses?","نشر حالة للمجموعة":"Post a group status","نشر حالة المجموعة":"Post group status","حالة المجموعة: ":"Group status: ","تم نشر حالة المجموعة.":"Group status posted.","إضافة حالة للمجموعة":"Add a group status","وصف المجموعة":"Group description","وصف المجموعة (اختياري)":"Group description (optional)","أضف وصفًا يعرّف بالمجموعة":"Add a description for this group","يمكن أن يصل الوصف إلى 500 حرف.":"The description can be up to 500 characters.","حفظ وصف المجموعة":"Save group description","اختيار صورة للمجموعة":"Choose group photo","إضافة صورة للمجموعة (اختياري)":"Add a group photo (optional)","إزالة صورة المجموعة":"Remove group photo","إزالة الصورة المحددة":"Remove selected photo","حفظ صورة المجموعة":"Save group photo","معاينة صورة المجموعة":"Group photo preview","معاينة صورة المجموعة المحددة":"Selected group photo preview","لا يوجد وصف للمجموعة.":"No group description.","تم حفظ وصف المجموعة.":"Group description saved.","تم حفظ صورة المجموعة.":"Group photo saved.","تمت إزالة صورة المجموعة.":"Group photo removed.","تعذر حفظ وصف المجموعة:":"Could not save group description:","تعذر حفظ صورة المجموعة:":"Could not save group photo:","صورة المجموعة يجب أن تكون بصيغة JPG أو PNG أو WebP أو GIF.":"Group photo must be JPG, PNG, WebP, or GIF.","حجم صورة المجموعة أكبر من 50 ميغابايت.":"Group photo exceeds 50 MB.","حجم صورة المجموعة يجب ألا يتجاوز 50 ميغابايت.":"Group photo must not exceed 50 MB.","وصف المجموعة يجب ألا يتجاوز 500 حرف.":"Group description must not exceed 500 characters.","تعذر تحديث معلومات المجموعة:":"Could not update group information:","تاريخ الانضمام إلى مرسال":"Joined Mersal","تاريخ إنشاء المجموعة":"Group created",
  "الملف الشخصي":"Profile","الحساب":"Account","رجوع":"Back","حفظ الاختيار":"Save selection","حفظ الاستثناءات":"Save exclusions","حفظ الملف الشخصي":"Save profile","رفع صورة شخصية":"Upload profile photo","إزالة الصورة الشخصية":"Remove profile photo",
  "عام":"General","الخصوصية":"Privacy","الدردشات":"Chats","الأدوات":"Tools","الأدوات، 3 من 4":"Tools, 3 of 4","مساحة الأدوات في مرسال.":"Mersal tools space.","لا توجد أدوات متاحة حاليًا.":"No tools are available right now.","الدردشات، 1 من 4":"Chats, 1 of 4","الحالات، 2 من 4":"Statuses, 2 of 4","الإعدادات، 4 من 4":"Settings, 4 of 4","المساعدة والدعم":"Help & Support","مركز المساعدة":"Help Center","كيف يمكننا مساعدتك؟":"How can we help?","إرسال طلب مساعدة جديد":"Send a new support request","طلباتي السابقة ومتابعتها":"My previous requests","صندوق الدعم للمطور":"Developer support inbox","الأسئلة الشائعة":"Frequently asked questions","كيف أتابع طلبي؟":"How can I track my request?","كيف أبلغ عن مشكلة؟":"How do I report a problem?","كيف أبلغ عن إساءة؟":"How do I report abuse?","كيف أقترح ميزة؟":"How do I suggest a feature?","هل يمكنني متابعة رد المطور؟":"Can I follow the developer's reply?","إرسال طلب جديد":"Send a new request","رجوع للمساعدة والدعم":"Back to Help & Support","نوع الطلب":"Request type","مساعدة عامة":"General help","مشكلة تقنية":"Technical issue","الإبلاغ عن خلل":"Report a bug","الإبلاغ عن إساءة أو محتوى":"Report abuse or content","اقتراح ميزة":"Suggest a feature","أخرى":"Other","عنوان الطلب":"Request subject","اكتب عنوانًا مختصرًا":"Enter a short subject","التفاصيل":"Details","اشرح طلبك أو المشكلة بالتفصيل":"Describe your request or issue","إرسال الطلب":"Submit request","طلباتي السابقة":"My previous requests","تصفية الطلبات حسب الحالة":"Filter requests by status","كل الطلبات":"All requests","جديدة":"New","قيد المراجعة":"In review","تم الحل":"Resolved","مغلقة":"Closed","تحديث الطلبات":"Refresh requests","جميع طلبات المستخدمين":"All user requests","تفاصيل الطلب":"Request details","رجوع إلى الطلبات":"Back to requests","تحديث حالة الطلب":"Update request status","جديد":"New","مغلق":"Closed","حفظ الحالة":"Save status","المراسلات":"Messages","اكتب ردًا":"Write a reply","اكتب رسالتك لفريق الدعم":"Write your message to support","إرسال الرد":"Send reply","المطور":"Developer","أنت":"You","لا توجد طلبات حتى الآن.":"No requests yet.","لا توجد طلبات تطابق التصفية.":"No requests match this filter.","لا توجد مراسلات بعد.":"No messages yet.","رقم الطلب":"Ticket number","الحالة":"Status","تم إرسال طلبك بنجاح.":"Your request was submitted successfully.","تم إرسال الرد.":"Your reply was sent.","تم تحديث حالة الطلب.":"Request status updated.","تعذر تحميل طلبات الدعم: ":"Could not load support requests: ","تعذر تحميل تفاصيل الطلب: ":"Could not load request details: ","تعذر إرسال الطلب: ":"Could not submit request: ","تعذر إرسال الرد: ":"Could not send reply: ","تعذر تحديث الحالة: ":"Could not update status: ","لم يتم العثور على الطلب.":"Request not found.","طلب جديد":"New request","قيد المراجعة":"In review","تم الحل":"Resolved","مغلق":"Closed","جارٍ تحميل الطلبات…":"Loading requests…","جارٍ تحميل المراسلات…":"Loading messages…","طلبات الدعم":"Support requests","الرد من المطور":"Reply from developer","رد من المستخدم":"User reply","لا يمكن فتح هذا الطلب.":"This request cannot be opened.","إرفاق صورة أو فيديو أو ملف PDF (اختياري)":"Attach an image, video, or PDF (optional)","يمكنك إرفاق صورة أو فيديو أو PDF، بحد أقصى 20 ميغابايت. سيُعرض المرفق داخل مرسال.":"You can attach an image, video, or PDF up to 20 MB. It will be displayed inside Mersal.","حجم نص الرسائل داخل المحادثة":"Message text size in chats","عادي":"Normal","كبير":"Large","كبير جدًا":"Extra large","يؤثر هذا الخيار في نصوص الرسائل داخل المحادثات فقط.":"This affects message text inside chats only.","إرسال الرسالة بالضغط على Enter":"Press Enter to send messages","عند التفعيل، يرسل Enter الرسالة، ويضيف Shift مع Enter سطرًا جديدًا.":"When enabled, Enter sends the message; Shift + Enter inserts a new line.","تأكيد قبل حذف الرسائل":"Confirm before deleting messages","عند إيقافه، تُحذف الرسائل مباشرة عند اختيار الحذف.":"When disabled, messages are deleted immediately when you choose Delete.","إظهار وقت الرسائل":"Show message timestamps","يؤدي إيقاف هذا الخيار إلى إخفاء أوقات الرسائل داخل المحادثة فقط.":"Turn this off to hide timestamps inside chats only.","تقليل المسافات بين الرسائل":"Compact message spacing","يعرض الرسائل بمسافات أقل لتسهيل استعراض المحادثات الطويلة.":"Use tighter spacing to make long conversations easier to browse.","تم تشغيل إظهار وقت الرسائل.":"Message timestamps are now shown.","تم إيقاف إظهار وقت الرسائل.":"Message timestamps are now hidden.","تم تفعيل العرض المضغوط للرسائل.":"Compact message spacing enabled.","تم إيقاف العرض المضغوط للرسائل.":"Compact message spacing disabled.","آخر ظهور":"Last seen","حالة الاتصال":"Online status","صورة الملف الشخصي":"Profile photo","النبذة":"About",
  "من يستطيع رؤية صورة ملفك الشخصي":"Who can see your profile photo","من يستطيع رؤية نبذتك":"Who can see your About",
  "نبذة عني":"About me","اكتب نبذة قصيرة عنك":"Write a short About","لا توجد نبذة متاحة.":"No About available.",
  "تتحكم هذه الإعدادات في ظهور صورة حسابك للأشخاص الآخرين.":"These settings control who can see your profile photo.",
  "الأشخاص الذين لن يتمكنوا من رؤية صورة ملفك الشخصي.":"People who cannot see your profile photo.",
  "تتحكم هذه الإعدادات في ظهور النبذة الموجودة في بيانات حسابك.":"These settings control who can see your About.",
  "الأشخاص الذين لن يتمكنوا من رؤية نبذتك.":"People who cannot see your About.",
  "يمكن أن تصل النبذة إلى 200 حرف.":"Your About can be up to 200 characters.",
  "الصورة الشخصية":"Profile photo","الصورة الشخصية لـ ":"Profile photo of ",
  "النبذة يجب ألا تتجاوز 200 حرفًا.":"About must be 200 characters or fewer.",
  "من يستطيع رؤية آخر ظهورك":"Who can see your last seen",
  "من يستطيع رؤية أنك متصل الآن":"Who can see when you're online",
  "الخصوصية متبادلة مثل واتساب: إذا أخفيت آخر ظهورك عن شخص، فلن تتمكن من رؤية آخر ظهوره أو حالة اتصاله. ويجب أن تسمح إعدادات الطرفين بذلك.":"Mutual privacy, like WhatsApp: if you hide your last seen from someone, you cannot see their last seen or online status. Both users' settings must allow it.",
  "اختر الجميع للسماح برؤية اتصالك، أو «مثل آخر ظهور» لتطبيق الجمهور نفسه. لا يمكن تجاوز قاعدة الخصوصية المتبادلة.":"Choose Everyone to share when you're online, or Same as last seen to use the same audience. Mutual privacy still applies.",
  "عند إيقافها لن ترسل أو ترى مؤشرات القراءة في المحادثات الفردية، ولن تعرف من شاهد حالاتك. تبقى مؤشرات القراءة في المجموعات مفعّلة كما في واتساب.":"When off, you won't send or see read receipts in individual chats or see who viewed your statuses. Group read receipts remain on, as in WhatsApp.",
  "يُمنع إدخالك إلى المجموعات ممن لا تسمح لهم إعداداتك أو تستثنيهم.":"People not allowed by your settings or exclusions cannot add you to groups.",
  "تُطبّق تغييرات جمهور الحالات على الحالات الجديدة فقط، ولا تغيّر جمهور الحالات المنشورة سابقًا. هذه الخيارات الثلاثة تطابق خيارات جمهور الحالة في واتساب.":"Audience changes apply only to new statuses, not statuses already posted. These three choices match WhatsApp status privacy.",
  "يظهر إشعار برسالة جديدة دون عرض محتوى الرسالة.":"Notifications show that a new message arrived without revealing its content.",
  "مؤشرات قراءة الرسائل":"Read receipts","من يستطيع إضافتي إلى المجموعات":"Who can add me to groups",
  "إخفاء نص الرسائل في الإشعارات":"Hide message text in notifications","من يستطيع مشاهدة حالاتي":"Who can view my statuses",
  "الأشخاص المحظورون":"Blocked users","حفظ المستثنين":"Save exclusions","الجميع":"Everyone",
  "جهات اتصالي":"My contacts","لا أحد":"Nobody","جهات اتصالي باستثناء أشخاص":"My contacts except…",
  "من يستطيع رؤية حالة اتصالي":"Who can see when I'm online","مثل آخر ظهور":"Same as last seen",
  "المشاركة مع أشخاص محددين فقط":"Only share with selected contacts",
  "الأشخاص الذين لن يظهر لهم آخر ظهورك.":"People who cannot see your last seen.",
  "الأشخاص الذين لا تريد السماح لهم بإضافتك إلى المجموعات.":"People who cannot add you to groups.",
  "حدد الأشخاص الذين سيتمكنون من مشاهدة حالاتك فقط.":"Choose who can see your statuses.",
  "حدد الأشخاص الذين لن يتمكنوا من مشاهدة حالاتك.":"Choose who cannot see your statuses.",
  "حفظ جمهور الحالات":"Save status audience","تم حفظ الاستثناءات.":"Exclusions saved.",
  "لا توجد جهات اتصال في مرسال للاختيار منها.":"No Mersal contacts are available to choose.",
  "أوقفت مؤشرات القراءة؛ لذلك لا يمكنك مشاهدة من شاهد حالتك.":"Read receipts are off, so you can't see who viewed your status.",
  "إذا أخفيت آخر ظهورك عن شخص، فلن تتمكن من رؤية آخر ظهوره أو حالة اتصاله.":"If you hide your last seen from someone, you can't see their last seen or online status.",
  "عند إيقافها لن ترسل أو ترى مؤشرات القراءة في المحادثات الفردية. تبقى مؤشرات القراءة في المجموعات مفعّلة.":"When off, you won't send or see read receipts in individual chats. Group read receipts stay on.",
  "حدد الأشخاص الذين لا تريد أن يشاهدوا حالاتك.":"Choose people who should not see your statuses.",
  "رسالة جديدة":"New message","تم الإرسال":"Sent","تم التسليم":"Delivered","تم التسليم إلى ":"Delivered to ","مقروء":"Read","مقروء من ":"Read by ","حالة الظهور مخفية":"Presence hidden",
  " إخفاء نص الرسائل في الإشعارات":" Hide message text in notifications",
  " مؤشرات قراءة الرسائل":" Read receipts","إلغاء الحظر":"Unblock","لا يوجد أشخاص محظورون.":"No blocked users.",
  "الأشخاص المستثنون من مشاهدة الحالات":"People excluded from viewing statuses",
  "عام":"General","مرسال":"Mersal",
  "عرض المرفق داخل المحادثة":"View attachment in chat","إغلاق العرض":"Close viewer","ترجيع 10 ثوانٍ":"Rewind 10 seconds","ترجيع 10 ثوانٍ في ":"Rewind 10 seconds in ",
  "تشغيل":"Play","تشغيل ":"Play ","تقديم 10 ثوانٍ":"Forward 10 seconds","تقديم 10 ثوانٍ في ":"Forward 10 seconds in ","موضع التشغيل في ":"Playback position in ",
  "إيقاف مؤقت":"Pause","إيقاف ":"Stop ","الفيديو المرفق داخل المحادثة":"Video attached in chat","تشغيل الملف الصوتي داخل مرسال":"Play audio file in Mersal",
  "معاينة الملف داخل مرسال: ":"Preview file in Mersal: ","رجعت من Google، لكن مرسال لم يستلم جلسة الدخول. هذا يعني أن إكمال تسجيل الدخول تعثّر بعد الرجوع من Google.":"You returned from Google, but Mersal did not receive the sign-in session. Sign-in could not be completed after returning from Google.",
  "مرحبًا بك في مرسال · متصل الآن":"Welcome to Mersal · Online","تعذر تحميل بعض بيانات الحساب: ":"Could not load some account details: ","تعذر تحديث آخر ظهور:":"Could not update last seen:",
  "آخر ظهور اليوم الساعة ":"Last seen today at ","آخر ظهور أمس الساعة ":"Last seen yesterday at ","آخر ظهور ":"Last seen "," الساعة ":" at ",
  "، ":" , ","تعذر تحميل عدد أعضاء المجموعة:":"Could not load group member count:",
  "تعذر تحديث حالة الاتصال: ":"Could not update connection status: ","إيقاف إشعارات الهاتف":"Disable phone notifications",
  "إشعارات الهاتف مفعّلة على هذا الجهاز.":"Phone notifications are enabled on this device.",
  "الإشعارات متوقفة على هذا الجهاز. يمكنك تشغيلها من هنا.":"Notifications are off on this device. You can enable them here.",
  "يمكنك تشغيل إشعارات الرسائل أو إيقافها من هذا الزر.":"Use this button to turn message notifications on or off.",
  "تعذر تجهيز خدمة الإشعارات.":"Could not prepare the notification service.","لم يتم إيقاف اشتراك الإشعارات. حاول مرة أخرى.":"The notification subscription was not disabled. Try again.",
  "أضف مرسال إلى الشاشة الرئيسية أولًا، ثم افتحه من الأيقونة وشغّل الإشعارات من هنا.":"First add Mersal to your Home Screen, then open it from its icon and enable notifications here.",
  "الإشعارات محظورة من إعدادات الجهاز. اسمح بها لمرسال من إعدادات الإشعارات ثم أعد المحاولة.":"Notifications are blocked in device settings. Allow notifications for Mersal in Settings, then try again.",
  "لم يتم السماح بالإشعارات. يمكنك تفعيلها من إعدادات الجهاز.":"Notifications were not allowed. You can enable them in device settings.",
  "تعذر تغيير إعداد الإشعارات: ":"Could not change notification settings: ","الإشعارات، ":"Notifications, "," غير مقروءة":" unread",
  "تعذر فتح المحادثة من الإشعار: ":"Could not open chat from notification: ","، مجموعة":", group","وصلك إشعار جديد، لكن تعذر تحديث القائمة: ":"You received a new notification, but the list could not be refreshed: ",
  "تعذر تحديث الإشعارات: ":"Could not update notifications: ","تم التحديد.":"Selected.","تم حذف الحساب نهائيًا.":"Account permanently deleted.",
  "جارٍ فتح Google لتسجيل الدخول…":"Opening Google sign-in…","تعذر بدء تسجيل الدخول: ":"Could not start sign-in: "," · متصل الآن":" · Online",
  "تعذر تحديث الحالات: ":"Could not refresh statuses: ","حالتي":"My status","اكتب حالتك":"Write your status","أضف وصفًا اختياريًا":"Add an optional description",
  "تم تحديث الحالات.":"Statuses updated.","نوع الملف لا يطابق نوع الحالة المختار.":"The file type does not match the selected status type.",
  "تم نشر الحالة.":"Status posted.","تعذر نشر الحالة: ":"Could not post status: ","انتهت صلاحية هذه الحالة.":"This status has expired.",
  "تعذر تسجيل مشاهدة الحالة:":"Could not record status view:","تعذر فتح الحالة.":"Could not open status.","تعذر تحميل المشاهدات.":"Could not load views.",
  "تعذر حذف ملف الحالة:":"Could not delete status file:","تم حذف الحالة.":"Status deleted.","تعذر حذف الحالة: ":"Could not delete status: ",
  ", مجموعة":", group","تعذر إنشاء المحادثة: ":"Could not create conversation: ","تعذر استرجاع المحادثة: ":"Could not retrieve conversation: ",
  "الاتصال المباشر بالرسائل غير مستقر. استخدم زر تحديث الرسائل للمزامنة.":"Live message connection is unstable. Use Refresh messages to sync.",
  "تعذر تجهيز المكالمات الصوتية لهذه المحادثة.":"Could not prepare voice calls for this conversation.","لا يمكن إرسال الرسائل بسبب الحظر.":"Messages cannot be sent because of a block.",
  "إلغاء الحظر":"Unblock user","تعذر تحميل العدد":"Could not load count","تعذر تحميل إعداد الإشعارات لهذه المحادثة.":"Could not load notification settings for this conversation.",
  "تشغيل إشعارات المحادثة":"Enable chat notifications","تعذر التحقق من صلاحية مشرف المجموعة:":"Could not verify group admin permissions:",
  "تعذر تحميل أعضاء المجموعة: ":"Could not load group members: ","تعذر تحميل أسماء الأعضاء.":"Could not load member names.",
  " (أنت)":" (You)","خيارات ":"Options ","، أنت":", you","إزالة صفة المشرف":"Remove admin role","تعيين مشرف":"Make admin","إزالة من المجموعة":"Remove from group",
  "هل تريد تعيين ":"Do you want to make "," مشرفًا في المجموعة؟":" a group admin?","هل تريد إزالة صفة المشرف عن ":"Do you want to remove admin privileges from ",
  "؟":"?","هل تريد إزالة ":"Do you want to remove "," من المجموعة؟":" from the group?","تأكيد الإجراء؟":"Confirm this action?",
  "تعذر تنفيذ الإجراء: ":"Could not complete action: ","تم تعيينه مشرفًا.":"Admin role assigned.","تمت إزالة صفة المشرف.":"Admin role removed.",
  "تعذرت إضافة الأعضاء: ":"Could not add members: ","تعذر تغيير اسم المجموعة: ":"Could not change group name: ",
  "سيتم حذف المجموعة نهائيًا من عند جميع الأعضاء، بما في ذلك الرسائل والملفات. لا يمكن التراجع. هل تريد المتابعة؟":"The group will be permanently deleted for all members, including messages and files. This cannot be undone. Continue?",
  "سيتم حذف المجموعة من قائمتك وإزالتك منها فقط. ستبقى المجموعة وباقي الرسائل متاحة للأعضاء الآخرين. هل تريد المتابعة؟":"The group will only be removed from your list and you will leave it. The group and its messages will remain available to other members. Continue?",
  "تم حذف المجموعة للجميع.":"Group deleted for everyone.","تم حذف المجموعة من عندك.":"Group removed from your account.",
  "تعذر حذف المجموعة: ":"Could not delete group: ","لن يتمكن هذا الشخص من مراسلتك أو الاتصال بك عبر مرسال. هل تريد حظره؟":"This person will no longer be able to message or call you on Mersal. Block them?",
  "تعذر تغيير الحظر: ":"Could not change block settings: ","المجموعة":"Group",
  "سيتم حذف ":"This will delete "," من قائمتك فقط. لن تُحذف لدى بقية المشاركين، وستظهر مجددًا عند وصول رسالة جديدة. هل تريد المتابعة؟":" from your list only. It will remain for other participants and reappear when a new message arrives. Continue?",
  "تم حذف الدردشة من قائمتك.":"Chat removed from your list.","تعذر حذف الدردشة: ":"Could not delete chat: ",
  "تعذر تغيير الإشعارات: ":"Could not change notifications: ","سيتم إخفاء رسائل هذه المحادثة من جهازك فقط، ولن تُحذف عند الطرف الآخر. هل تريد المتابعة؟":"Messages in this conversation will be hidden only on your device and will not be deleted for the other person. Continue?",
  "تم مسح المحادثة من جهازك.":"Chat cleared on your device.","تعذر مسح المحادثة: ":"Could not clear chat: ","مرسال - ":"Mersal - ",
  "آخر ":"Last "," رسالة":" message","تم حذف هذه الرسالة.":"This message was deleted.","[مرفق: ":"[Attachment: ","[مرفق]":"[Attachment]","أنت":"You",
  "تعذر تجهيز سجل المحادثة: ":"Could not prepare chat history: ","تعذر تجهيز قناة المكالمة:":"Could not prepare call channel:",
  "بيانات المكالمة غير مكتملة.":"Call details are incomplete.","قناة المكالمة غير جاهزة.":"Call channel is not ready.",
  "لا يوجد مشاركون متاحون في هذه المحادثة.":"There are no available participants in this conversation.","تحقق من إذن الميكروفون.":"Check microphone permission.",
  " يتصل بك صوتيًا.":" is calling you.","رفض أحد المشاركين المكالمة.":"A participant declined the call.","أحد المشاركين مشغول حاليًا.":"A participant is currently busy.",
  "تم الانضمام. جارٍ توصيل الصوت…":"Joined. Connecting audio…","تعذر تشغيل الصوت. تحقق من مستوى صوت الهاتف.":"Could not play audio. Check your phone volume.",
  "هل تريد حذف هذه الرسالة من محادثتك فقط؟":"Do you want to delete this message from your chat only?","تعذر حذف الرسالة لديك: ":"Could not delete your message: ",
  "يمكنك حذف رسائلك أنت لدى الجميع فقط.":"You can only delete your own messages for everyone.",
  "سيتم حذف محتوى الرسالة من محادثتك ومحادثة الطرف الآخر. هل تريد المتابعة؟":"The message content will be deleted from your chat and the other person's chat. Continue?",
  "تعذر حذف الرسالة لدى الجميع: ":"Could not delete message for everyone: ","لم يتم تحديث الرسالة.":"Message was not updated.","تعذر فتح المرفق.":"Could not open attachment.",
  "عرض الصورة داخل مرسال":"View image in Mersal","تشغيل الفيديو داخل مرسال":"Play video in Mersal","تشغيل الصوت داخل مرسال":"Play audio in Mersal",
  "عرض الملف داخل مرسال":"View file in Mersal","عرض الصورة ":"View image ","تشغيل الفيديو ":"Play video ","تشغيل الصوت ":"Play audio ","عرض الملف ":"View file ",
  " داخل المحادثة":" in chat","صورة مرفقة: ":"Attached image: ","خيارات الرسالة":"Message options","إغلاق الخيارات":"Close options",
  "تعذر نسخ الرسالة من هذا المتصفح.":"Could not copy the message in this browser.","الرد على: ":"Reply to: ","اكتب ردك على الرسالة المحددة.":"Write your reply to the selected message.",
  "حذف هذه الرسالة لدى الجميع":"Delete this message for everyone","حذف لدى الجميع، متاح لرسائلك أنت فقط":"Delete for everyone (your messages only)",
  "تعذر تحميل إعدادات إخفاء الرسائل: ":"Could not load message hiding settings: ","ردًا على: ":"In reply to: ",
  "اكتب الرسالة أولًا ثم اضغط مطولًا على زر الإرسال لجدولتها.":"Write your message first, then press and hold Send to schedule it.",
  "اكتب الرسالة أولًا.":"Write your message first.","اختر وقتًا لاحقًا من الوقت الحالي بدقيقة على الأقل.":"Choose a time at least one minute in the future.",
  "تمت جدولة الرسالة.":"Message scheduled.","تعذر تحميل الرسائل المجدولة: ":"Could not load scheduled messages: ",
  "تعذر إلغاء جدولة الرسالة: ":"Could not cancel scheduled message: ","ربما حان موعد إرسالها.":"It may be time to send it.",
  "تم إلغاء جدولة الرسالة.":"Scheduled message cancelled.","حجم الملف ":"File size "," أكبر من 50 ميغابايت.":" exceeds 50 MB.",
  "تعذر إرسال الملف ":"Could not send file ","اكتب رسالتك قبل الإرسال.":"Write your message before sending.","تعذر التحقق من الجلسة: ":"Could not verify session: ",
  "فشل تسجيل الدخول: ":"Sign-in failed: ",
"م":"M","الإعدادات":"Settings","محادثاتك الخاصة":"Your private chats",
  "ابحث في الرسائل":"Search messages","أعضاء المجموعة":"Group members","خيارات عضو المجموعة":"Group member options","إضافة أعضاء للمجموعة":"Add members to group",
  "الأشخاص المتاحون للإضافة":"People available to add","قائمة الرسائل المجدولة":"Scheduled message list","رسائل المحادثة":"Conversation messages",
  "إرسال رسالة":"Send a message","نص الرسالة":"Message text","الصفحة الرئيسية":"Home","نص الحالة أو وصف الوسائط":"Status text or media description",
  "عرض الحالة":"View status","مشاهدو الحالة":"Status viewers","اكتب الاسم للبحث":"Enter a name to search","الأشخاص":"People",
  "اكتب اسم المجموعة":"Enter a group name","اختيار أعضاء المجموعة":"Choose group members","المكالمة الصوتية":"Voice call",
  "تأكيد حذف الحساب":"Confirm account deletion","حذف حسابي":"Delete my account","إرفاق ملف":"Attach a file",
  "حذف الحساب نهائيًا":"Delete account permanently","للتأكيد، اكتب: حذف حسابي":"To confirm, type: Delete my account",
  "حذف الحساب نهائي ولا يمكن التراجع عنه. سيتم حذف بيانات حسابك ورسائلك ومحادثاتك الخاصة والملفات التي أرفقتها، كما ستُحذف المجموعات التي أنشأتها. ستُزال عضويتك ورسائلك من المجموعات الأخرى.":"Account deletion is permanent and cannot be undone. Your account data, messages, private conversations, and attached files will be deleted. Groups you created will also be deleted, and your membership and messages will be removed from other groups.",
"جارٍ التحقق من تسجيل الدخول…":"Checking sign-in…","جارٍ تجهيز مرسال…":"Loading Mersal…","إعادة المحاولة":"Try again",
  "تسجيل الدخول باستخدام Google":"Sign in with Google","إعدادات الحساب":"Account settings","اللغة":"Language","العربية":"Arabic","تم تغيير اللغة إلى العربية.":"Language changed to Arabic.","تم تغيير اللغة إلى الإنجليزية.":"Language changed to English.","مجموعة":"Group","الدردشة":"Chat","رسالة":"Message","حجم النص في مرسال":"Text size",
  "عادي":"Normal","كبير":"Large","كبير جدًا":"Extra large","يمكنك تكبير النص لتسهيل القراءة. يُحفظ اختيارك على هذا الجهاز.":"Increase text size for easier reading. Your choice is saved on this device.",
  "المظهر":"Appearance","حسب إعدادات الجهاز":"System default","داكن":"Dark","فاتح":"Light","اختر المظهر المريح لك. يُحفظ اختيارك على هذا الجهاز.":"Choose your preferred appearance. Your choice is saved on this device.",
  "تشغيل إشعارات الهاتف":"Enable phone notifications","لتصلك الرسائل خارج مرسال، فعّل إشعارات الهاتف.":"Enable phone notifications to receive messages when Mersal is not open.",
  "من تطوير fahed alzereeni":"Developed by fahed alzereeni","رجوع إلى الإعدادات":"Back to settings",
  "الاسم الظاهر للآخرين":"Name shown to others","البريد الإلكتروني":"Email address","البريد مرتبط بحساب Google ولا يمكن تغييره من هنا.":"This email is linked to your Google account and cannot be changed here.",
  "حفظ بيانات الحساب":"Save account details","تسجيل الخروج":"Sign out","حذف الحساب":"Delete account","إنستغرام":"Instagram","فيسبوك":"Facebook","واتساب":"WhatsApp",
  "إضافة حالة":"Add status","تحديث الحالات":"Refresh statuses","الإشعارات":"Notifications","إغلاق":"Close","تحديد الكل كمقروء":"Mark all as read","دردشة جديدة":"New chat",
  "اختر شخصًا من القائمة لبدء محادثة خاصة.":"Choose someone from the list to start a private chat.","العودة للمحادثات":"Back to chats","اتصال صوتي":"Voice call",
  "تحديث الرسائل":"Refresh messages","الرسائل المجدولة":"Scheduled messages","إغلاق المعلومات":"Close details","الاسم":"Name","الحالة":"Status","تاريخ الإنشاء":"Created",
  "عدد الرسائل":"Message count","البحث في الرسائل":"Search messages","تنزيل سجل المحادثة":"Download chat history","كتم إشعارات المحادثة":"Mute chat notifications",
  "مسح المحادثة من جهازي":"Clear chat on this device","حظر الشخص":"Block user","إضافة أعضاء":"Add members","حذف الدردشة من عندي":"Delete chat for me",
  "اسم المجموعة الجديد":"New group name","حفظ اسم المجموعة":"Save group name","مغادرة المجموعة":"Leave group","حذف المجموعة للجميع":"Delete group for everyone",
  "اكتب كلمة لعرض النتائج.":"Type a word to view results.","ابحث عن شخص لإضافته":"Find someone to add","إضافة المحددين":"Add selected",
  "وقت إرسال الرسالة":"Message send time","اختر التاريخ والوقت، وسيتم إرسال الرسالة تلقائيًا حتى لو أغلقت مرسال.":"Choose a date and time. The message will be sent automatically, even if you close Mersal.",
  "جدولة الرسالة":"Schedule message","إلغاء الرد":"Cancel reply","اكتب رسالتك":"Write your message","إرفاق":"Attach","إرسال":"Send",
  "الرئيسية":"Home","الحالات":"Statuses","نص":"Text","صورة":"Photo","فيديو":"Video","نشر الحالة":"Post status","حذف الحالة":"Delete status",
  "محادثة جديدة":"New conversation","مجموعة جديدة":"New group","ابحث عن شخص":"Search for a person","اسم المجموعة":"Group name","ابحث عن أعضاء":"Search members","إنشاء المجموعة":"Create group",
  "جارٍ تجهيز المكالمة…":"Preparing call…","تشغيل صوت المكالمة":"Play call audio","الرد على المكالمة":"Answer call","رفض المكالمة":"Decline call","كتم الميكروفون":"Mute microphone","إنهاء المكالمة":"End call",
  "إلغاء":"Cancel","إرسال الصور":"Send photos","إرسال الفيديوهات":"Send videos","إرسال الملفات":"Send files","اسم الشخص":"Person's name","اكتب اسم المجموعة.":"Enter a group name.",
  "اكتب اسم المجموعة":"Enter a group name","اكتب اسم الشخص":"Enter a person's name","اكتب الاسم للبحث":"Enter a name to search","اكتب رسالتك هنا…":"Write your message…",
  "البحث":"Search","إضافة المحددين":"Add selected","حفظ":"Save","مراسلة":"Message","منشئ المجموعة":"Group creator","مشرف":"Admin","عضو":"Member",
  "متصل الآن":"Online","آخر ظهور غير متوفر":"Last seen unavailable","غير متوفر":"Unavailable","غير مسجل الدخول":"Signed out","مستخدم مرسال":"Mersal user",
  "رسالة صوتية":"Voice message","صورة مرفقة":"Attached image","ملف مرفق":"Attached file","مرفق":"Attachment","ملف":"File","صورة":"Photo","فيديو":"Video",
  "نسخ الرسالة":"Copy message","الرد على الرسالة":"Reply to message","حذف الرسالة لدى الجميع":"Delete message for everyone","حذف الرسالة لدي فقط":"Delete message for me",
  "حذف لدى الجميع":"Delete for everyone","حذف لدي":"Delete for me","إلغاء الجدولة":"Cancel schedule","لا توجد إشعارات بعد.":"No notifications yet.",
  "لا توجد حالات حاليًا.":"No statuses yet.","لا توجد رسائل مجدولة في هذه المحادثة.":"No scheduled messages in this chat.","لا توجد محادثات بعد.":"No conversations yet.",
  "اكتب اسم الشخص أو اسم المستخدم للبحث.":"Enter a person’s name or username to search.","اكتب اسم الشخص للبحث.":"Enter a person’s name to search.","لا يوجد أشخاص بهذا الاسم أو اسم المستخدم.":"No people found with that name or username.","لا يوجد أشخاص بهذا الاسم.":"No people found with that name.","لا يوجد أشخاص متاحون للإضافة.":"No people available to add.","لا توجد إجراءات متاحة لهذا العضو.":"No actions available for this member.",
  "هذه بداية المحادثة. أرسل أول رسالة.":"This is the beginning of the conversation. Send the first message.","أرسل رسالة جديدة":"Send a new message",
  "تم الحفظ.":"Saved.","تم الإرسال.":"Sent.","تم الحفظ":"Saved","تم الحذف.":"Deleted.","تم الحذف":"Deleted","تم نسخ الرسالة.":"Message copied.",
  "تم إنشاء المجموعة.":"Group created.","تمت إضافة الأعضاء.":"Members added.","تمت إزالة العضو.":"Member removed.","تم تغيير اسم المجموعة.":"Group name updated.",
  "تم تسجيل الدخول. يمكنك بدء محادثة جديدة.":"Signed in. You can start a new conversation.","تم تسجيل الخروج.":"Signed out.",
  "تم تشغيل إشعارات الهاتف على هذا الجهاز.":"Phone notifications enabled on this device.","تم إيقاف إشعارات الهاتف على هذا الجهاز.":"Phone notifications disabled on this device.",
  "تم تشغيل إشعارات المحادثة.":"Chat notifications enabled.","تم كتم إشعارات المحادثة.":"Chat notifications muted.","تم حظر الشخص.":"User blocked.","تم إلغاء الحظر.":"User unblocked.",
  "تعذر التشغيل":"Playback failed","تعذر إرسال إشارة المكالمة.":"Could not send the call signal.","تعذر الاتصال بقناة المكالمة.":"Could not connect to the call channel.",
  "المكالمات الصوتية تحتاج متصفحًا آمنًا يدعم الميكروفون.":"Voice calls require a secure browser that supports the microphone.",
  "المكالمة الصوتية متصلة.":"Voice call connected.","الميكروفون مكتوم.":"Microphone is muted.","الميكروفون يعمل.":"Microphone is on.",
  "تشغيل الميكروفون":"Unmute microphone","مغادرة المكالمة":"Leave call","مشارك في المكالمة":"Call participant","أحد المشاركين":"A participant",
  "جارٍ الاتصال بالمشاركين…":"Connecting to participants…","تم الاتصال. اضغط تشغيل صوت المكالمة لسماع الطرف الآخر.":"Connected. Select Play call audio to hear the other person.",
  "تم تشغيل صوت المكالمة.":"Call audio started.","لم يصل الصوت من الطرف الآخر بعد.":"Audio from the other person has not arrived yet.",
  "حدثت مشكلة في الاتصال الصوتي.":"A voice connection problem occurred.","الاتصال بأحد المشاركين غير مستقر. تحقق من الشبكة.":"Connection to a participant is unstable. Check your network.",
  "اكتب رسالتك أولًا.":"Write your message first.","اكتب نص الحالة أولًا.":"Enter status text first.","اختر صورة أو فيديو أولًا.":"Choose a photo or video first.",
  "اختر شخصًا واحدًا على الأقل.":"Choose at least one person.","اختر شخصًا واحدًا على الأقل لإنشاء المجموعة.":"Choose at least one person to create the group.",
  "اسم المجموعة يجب أن يتكون من حرفين على الأقل.":"The group name must contain at least two characters.","الاسم يجب أن يكون بين حرفين و40 حرفًا.":"The name must be between 2 and 40 characters.",
  "لا يمكنك إرسال رسائل في هذه المحادثة بسبب الحظر.":"You cannot send messages in this chat because of a block.",
  "لا يمكنك إرسال مرفقات في هذه المحادثة بسبب الحظر.":"You cannot send attachments in this chat because of a block.",
  "لا يمكنك جدولة رسائل في هذه المحادثة بسبب الحظر.":"You cannot schedule messages in this chat because of a block.",
  "لا تملك صلاحية تغيير الاسم.":"You do not have permission to change the name.","هذا الشخص حظرك":"This person has blocked you",
  "حاول مرة أخرى.":"Please try again.","خطأ غير معروف":"Unknown error","رفض Google الطلب":"Google declined the request",
  "لم يتم تسجيل الدخول. يمكنك المحاولة مرة أخرى باستخدام Google.":"You are not signed in. You can try again using Google.",
  "إشعارات الهاتف غير مدعومة":"Phone notifications are not supported","هذا المتصفح لا يدعم إشعارات الهاتف.":"This browser does not support phone notifications.",
  "الإشعارات محظورة من إعدادات الجهاز. اسمح بها لمرسال من إعدادات الإشعارات.":"Notifications are blocked in your device settings. Allow them for Mersal in notification settings.",
  "لا توجد نتائج ضمن الرسائل المحمّلة حاليًا.":"No results in the messages currently loaded.","لم يشاهدها أحد بعد.":"No one has viewed it yet.",
  "حجم الملف أكبر من 50 ميغابايت.":"The file is larger than 50 MB.","أكبر من 50 ميغابايت.":"Larger than 50 MB.",
  "هذا النوع من الملفات لا يدعم المعاينة داخل مرسال حاليًا. لم يتم فتحه في تطبيق أو موقع خارجي.":"This file type cannot be previewed in Mersal yet. It was not opened in an external app or website.",
  "تم تجهيز سجل المحادثة.":"Chat history is ready.","جارٍ التحميل…":"Loading…","جارٍ حفظ إعدادات الحساب…":"Saving account settings…",
  "جارٍ رفع ":"Uploading ","موعد الإرسال: ":"Scheduled for: ","عدد الأعضاء ":"Members: ","عدد النتائج: ":"Results: ",
  "آخر ظهور غير متوفر":"Last seen unavailable","متصل الآن":"Online","غير مقروء: ":"Unread: ","مقروء: ":"Read: ",
  "صورة الحالة من ":"Status photo from ","فيديو الحالة من ":"Status video from ","إشعار جديد من ":"New notification from ",
  "تعذر تحميل الرسائل: ":"Could not load messages: ","تعذر إرسال الرسالة: ":"Could not send message: ","تعذر إنشاء المجموعة: ":"Could not create group: ",
  "تعذرت جدولة الرسالة: ":"Could not schedule message: ","تعذر تحميل الحالات: ":"Could not load statuses: ","تعذر تحميل الإشعارات: ":"Could not load notifications: ",
  "تعذر بدء المكالمة: ":"Could not start call: ","تعذر الرد على المكالمة: ":"Could not answer call: ","تعذر حفظ الاسم: ":"Could not save name: ",
  "تعذر حذف الحساب: ":"Could not delete account: ","تعذر تسجيل الخروج: ":"Could not sign out: ","تعذر فتح المحادثة: ":"Could not open conversation: ",

  "لغة واجهة مرسال":"Mersal interface language","جهات الاتصال":"Contacts","معاينة الصورة الشخصية":"Profile photo preview","اختيار صورة شخصية":"Choose profile photo",
  "الصيغ المدعومة: JPG وPNG وWebP وGIF. الحد الأقصى للصورة الشخصية: 5 ميغابايت.":"Supported formats: JPG, PNG, WebP, and GIF. Maximum profile photo size: 5 MB.",
  "معلومات الحساب":"Account information","طريقة تسجيل الدخول: Google":"Sign-in method: Google","إدارة الحساب":"Account management",
  "استثناءات آخر ظهور":"Last-seen exceptions","استثناءات إضافة المجموعات":"Group-add exceptions","جهات اتصال جمهور الحالات":"Status audience contacts",
  "حدد الأشخاص الذين تريد مشاركة حالاتك معهم.":"Select the people you want to share your statuses with.",
  "استثناءات صورة الملف الشخصي":"Profile photo exceptions","استثناءات النبذة":"About exceptions",
  "كيف يمكننا مساعدتك؟ اختر نوع المساعدة، وستصل طلباتك مباشرة إلى فريق مرسال.":"How can we help? Choose the type of help you need, and your request will go directly to the Mersal team.",
  "افتح «طلباتي السابقة ومتابعتها» لعرض رقم الطلب وحالته والردود عليه.":"Open “My previous requests” to view the ticket number, status, and replies.",
  "اختر «إرسال طلب مساعدة جديد»، ثم حدد الإبلاغ عن خلل أو مشكلة تقنية واشرح ما حدث.":"Choose “Send a new support request”, select a bug or technical issue, and describe what happened.",
  "اختر «إبلاغ عن إساءة أو محتوى» واكتب التفاصيل اللازمة لمراجعة البلاغ.":"Choose “Report abuse or content” and provide the details needed to review the report.",
  "اختر «اقتراح ميزة» واشرح فكرتك وكيف يمكن أن تفيد مستخدمي مرسال.":"Choose “Suggest a feature” and explain your idea and how it could help Mersal users.",
  "نعم، ستجد ردود فريق مرسال وتحديثات حالة الطلب داخل صفحة الطلب نفسها.":"Yes. You can find Mersal team replies and ticket status updates on the ticket page.",
  "سيظهر طلبك للمطور داخل صندوق الدعم في مرسال، ويمكنك متابعة الردود من طلباتك السابقة.":"Your request will appear in the developer support inbox in Mersal. You can follow replies under your previous requests.",
  "طلبات المساعدة السابقة":"Previous support requests","رسائل الطلب":"Ticket messages","اختيار صورة للمجموعة عند إنشائها":"Choose a group photo when creating it",
  "نص":"Text","صورة":"Photo","فيديو":"Video","نشر الحالة":"Post status","نص الحالة أو وصف الوسائط":"Status text or media description",
  "اكتب حالتك":"Write your status","أضف وصفًا اختياريًا":"Add an optional description","عرض الحالة":"View status","مشاهدو الحالة":"Status viewers","حذف الحالة":"Delete status",
  "إلغاء الرد":"Cancel reply","اكتب رسالتك هنا…":"Type your message…","نص الرسالة":"Message text","إرفاق":"Attach","إرسال":"Send",
  "إغلاق الخيارات":"Close options","خيارات الرسالة":"Message options","نسخ الرسالة":"Copy message","الرد على الرسالة":"Reply to message",
  "حذف لدي":"Delete for me","حذف لدى الجميع":"Delete for everyone","حذف الرسالة لدي فقط":"Delete message for me only",
  "حذف الرسالة لدى الجميع":"Delete message for everyone","حذف هذه الرسالة لدى الجميع":"Delete this message for everyone",
  "حذف لدى الجميع، متاح لرسائلك أنت فقط":"Delete for everyone, available only for your own messages",
  "تاريخ ووقت الرسالة وخياراتها":"Message date, time, and options","تاريخ ووقت الإرسال: ":"Sent: ",
  "مقروء":"Read","مقروء من ":"Read by ","متصل الآن":"Online","مجموعة":"Group",
  "غير مقروءة":"unread","غير مقروءة ":"unread ","غير مقروء":"unread","الإشعارات، ":"Notifications, ",
  "لا توجد محادثات بعد.":"No conversations yet.","لا توجد إشعارات بعد.":"No notifications yet.",
  "لا توجد رسائل بعد":"No messages yet","رسالة غير نصية":"Non-text message","آخر رسالة مخفية":"Last message hidden","أنت: ":"You: ",
  "آخر رسالة: ":"Last message: ",". لديك ":" . You have "," رسائل غير مقروءة": " unread messages",
  ". لا توجد رسائل غير مقروءة":". No unread messages",
  "تعذر تجهيز الصورة الشخصية:":"Could not prepare profile photo:","رابط الصورة غير متاح":"Image URL unavailable",
  "تعذر تجهيز صورة المجموعة:":"Could not prepare group photo:","تعذر تحديث عداد الدعم:":"Could not update support count:",
  "صندوق الدعم للمطور (":"Developer support inbox (","وصل طلب دعم جديد إلى صندوق المطور.":"A new support request arrived in the developer inbox.",
  "رقم الطلب ":"Ticket number ","الحالة: ":"Status: ","صاحب الطلب: ":"Requester: ","، رقم الطلب ":", ticket number ",
  "، الحالة ":", status ","صاحب الطلب":"Requester","تعذر تحميل المرفق داخل مرسال.":"Could not load the attachment inside Mersal.",
  "المرفق: ":"Attachment: ","نوع الملف غير مدعوم.":"File type is not supported.",
  "حجم المرفق يتجاوز 20 ميغابايت.":"Attachment exceeds 20 MB.","تعذر تحديث الحضور:":"Could not update presence:",
  "تعذر تحديث معاينة الرسالة المحذوفة:":"Could not update deleted-message preview:",
  "تم حفظ إعدادات الخصوصية.":"Privacy settings saved.","تعذر تحديث الحضور بعد حفظ الخصوصية:":"Could not update presence after saving privacy settings:",
  "إعداد الخصوصية غير معروف.":"Unknown privacy setting.","اختيار من يستطيع مشاهدة حالاتك":"Choose who can view your statuses",
  "استثناءات مشاهدة الحالات":"Status-viewing exceptions","تم حفظ جمهور الحالات.":"Status audience saved.",
  "تعذر حفظ جمهور الحالات: ":"Could not save status audience: ","تعذر إلغاء الحظر: ":"Could not unblock user: ",
  "تم تحديث حجم نص الرسائل.":"Message text size updated.","تم تشغيل الإرسال بالضغط على Enter.":"Press-Enter-to-send enabled.",
  "تم إيقاف الإرسال بالضغط على Enter.":"Press-Enter-to-send disabled.","تم تشغيل تأكيد حذف الرسائل.":"Message deletion confirmation enabled.",
  "تم إيقاف تأكيد حذف الرسائل.":"Message deletion confirmation disabled.","تعذر تحميل إعدادات الخصوصية: ":"Could not load privacy settings: ",
  "تعذر حفظ إعداد الخصوصية: ":"Could not save privacy setting: ","تعذر الحفظ: ":"Could not save: ",
  "تعذر تحميل الملف الشخصي: ":"Could not load profile: ","تعذر حذف الصورة السابقة:":"Could not delete previous photo:",
  "تم تحديث الصورة الشخصية.":"Profile photo updated.","تعذر رفع الصورة الشخصية: ":"Could not upload profile photo: ",
  "تعذر حذف ملف الصورة السابقة:":"Could not delete previous photo file:","تمت إزالة الصورة الشخصية.":"Profile photo removed.",
  "تعذرت إزالة الصورة الشخصية: ":"Could not remove profile photo: ","تم حفظ الملف الشخصي. قد تحتاج بعض القوائم إلى تحديث.":"Profile saved. Some lists may need to be refreshed.",
  "تم حفظ الملف الشخصي.":"Profile saved.","تعذر حفظ الملف الشخصي: ":"Could not save profile: ",
  "تعذر ربط الصورة بالمجموعة.":"Could not link photo to group."," تم إنشاء المجموعة، لكن تعذر حفظ الصورة: ":" Group created, but the photo could not be saved: ",
  "تم حذف هذه الرسالة":"This message was deleted","تعذر تحديث حالة الظهور:":"Could not update online status:",
  "لا تملك صلاحية تغيير الاسم.":"You do not have permission to change the name.","لا تملك صلاحية تعديل وصف المجموعة.":"You do not have permission to edit the group description.",
  "لا تملك صلاحية تعديل صورة المجموعة.":"You do not have permission to edit the group photo.","تعذر تحديث معاينة المحادثة بعد الحذف:":"Could not update conversation preview after deletion:",
  "تعذر تسجيل قراءة الرسائل:":"Could not record message read status:","حالة الظهور مخفية":"Presence is hidden",
  "جارٍ تحديث حالة الظهور":"Updating online status","تحديث حالة الظهور":"Update online status",
  "إلغاء الحظر":"Unblock","هذا الشخص حظرك":"This person blocked you","لا يمكن إرسال الرسائل بسبب الحظر.":"Messages cannot be sent because of blocking.",
  "اسم المجموعة":"Group name","اسم الشخص":"Person's name","اكتب كلمة لعرض النتائج.":"Type a word to show results.",
  "تشغيل إشعارات المحادثة":"Unmute chat notifications","كتم إشعارات المحادثة":"Mute chat notifications",
  "تم تغيير اسم المجموعة.":"Group name changed.","مغادرة المكالمة":"Leave call","إنهاء المكالمة":"End call",
  "تشغيل الميكروفون":"Turn on microphone","كتم الميكروفون":"Mute microphone","مشارك في المكالمة":"Call participant",
  "عرض الصورة داخل مرسال":"View image in Mersal","تشغيل الفيديو داخل مرسال":"Play video in Mersal","تشغيل الصوت داخل مرسال":"Play audio in Mersal",
  "عرض الملف داخل مرسال":"View file in Mersal","تعذر فتح المرفق.":"Could not open attachment.","ملف مرفق":"Attached file",
  "صورة مرفقة: ":"Attached image: ","عرض الصورة ":"View image ","تشغيل الفيديو ":"Play video ","تشغيل الصوت ":"Play audio ","عرض الملف ":"View file ",
  " داخل المحادثة":" in chat","الرد على: ":"Replying to: ","تم نسخ الرسالة.":"Message copied.",
  "تعذر نسخ الرسالة من هذا المتصفح.":"Could not copy the message in this browser.","اكتب ردك على الرسالة المحددة.":"Write your reply to the selected message.",
  "اكتب ردك":"Write your reply","تاريخ ووقت الرسالة وخياراتها":"Message date, time, and options"
,

  "اختيار جهات الاتصال":"Choose contacts","الصيغ المدعومة: JPG وPNG وWebP وGIF. الحد الأقصى لصورة المجموعة: 50 ميغابايت.":"Supported formats: JPG, PNG, WebP, and GIF. Maximum group photo size: 50 MB.",
  "استثناءات إضافتك إلى المجموعات":"Exceptions to adding you to groups","استثناءات صورة ملفك الشخصي":"Profile photo exceptions",
  "تعذر تحديث معلومات المجموعة: ":"Could not update group information: ","تعذر تحديث قائمة المجموعات:":"Could not refresh group list:",
  "صورة مجموعة ":"Group photo ","تعذر حفظ وصف المجموعة: ":"Could not save group description: ","تعذر حفظ صورة المجموعة: ":"Could not save group photo: ",
  "تم تشغيل الإرسال بالضغط على Enter.":"Enter to send is now enabled.",
  "تم إيقاف الإرسال بالضغط على Enter.":"Enter to send is now disabled.",
  "تم تشغيل تأكيد حذف الرسائل.":"Delete confirmation is now enabled.",
  "تم إيقاف تأكيد حذف الرسائل.":"Delete confirmation is now disabled.",
  "خيارات الرسالة":"Message options","إغلاق الخيارات":"Close options","نسخ الرسالة":"Copy message",
  "الرد على الرسالة":"Reply to message","حذف لدي":"Delete for me","حذف لدى الجميع":"Delete for everyone",
  "حذف الرسالة لدي فقط":"Delete message for me only","حذف الرسالة لدى الجميع":"Delete message for everyone",
  "حذف هذه الرسالة لدى الجميع":"Delete this message for everyone",
  "حذف لدى الجميع، متاح لرسائلك أنت فقط":"Delete for everyone, available only for your messages",
  "تاريخ ووقت الإرسال: ":"Sent on: ",
  "إغلاق المعلومات":"Close information","الاسم":"Name","اسم المجموعة":"Group name","اسم الشخص":"Person's name",
  "اسم المجموعة الجديد":"New group name","حفظ اسم المجموعة":"Save group name",
  "معاينة صورة المجموعة":"Group photo preview","الصيغ المدعومة: JPG وPNG وWebP وGIF. الحد الأقصى لصورة المجموعة: 50 ميغابايت.":"Supported formats: JPG, PNG, WebP, and GIF. Maximum group photo size: 50 MB.",
  "يمكن أن يصل الوصف إلى 500 حرف.":"The description can be up to 500 characters.",
  "صورة المجموعة":"Group photo","تاريخ إنشاء المجموعة":"Group creation date","الصورة الشخصية":"Profile photo",
  "النبذة":"About","الحالة":"Status","تاريخ الانضمام إلى مرسال":"Joined Mersal","عدد الرسائل":"Message count",
  "البحث في الرسائل":"Search messages","ابحث في الرسائل":"Search messages","تنزيل سجل المحادثة":"Download chat history",
  "كتم إشعارات المحادثة":"Mute chat notifications","تشغيل إشعارات المحادثة":"Unmute chat notifications",
  "مسح المحادثة من جهازي":"Clear chat on my device","حظر الشخص":"Block person","إلغاء الحظر":"Unblock person",
  "هذا الشخص حظرك":"This person blocked you","إضافة أعضاء":"Add members","أعضاء المجموعة":"Group members",
  "مغادرة المجموعة":"Leave group","حذف المجموعة للجميع":"Delete group for everyone","حذف الدردشة من عندي":"Delete chat for me",
  "اختيار صورة للمجموعة":"Choose group photo","إزالة صورة المجموعة":"Remove group photo","حفظ صورة المجموعة":"Save group photo",
  "وصف المجموعة":"Group description","أضف وصفًا يعرّف بالمجموعة":"Add a description for the group",
  "حفظ وصف المجموعة":"Save group description","لا يوجد وصف للمجموعة.":"No group description.",
  "لا توجد نبذة متاحة.":"No About information available.","غير متوفر":"Not available",
  "جارٍ التحميل…":"Loading…","تعذر تحميل العدد":"Could not load count",
  "حالة الظهور مخفية":"Presence hidden","متصل الآن":"Online now",
  "آخر ظهور غير متوفر":"Last seen unavailable","آخر ظهور اليوم الساعة ":"Last seen today at ",
  "آخر ظهور أمس الساعة ":"Last seen yesterday at ","آخر ظهور ":"Last seen ",
  " الساعة ":" at ","أمس":"yesterday","اليوم":"today",
  "مستخدم مرسال":"Mersal user","منشئ المجموعة":"Group creator","مشرف":"Admin","عضو":"Member",
  "خيارات ":"Options for ","مراسلة":"Message","إزالة صفة المشرف":"Remove admin role","تعيين مشرف":"Make admin",
  "إزالة من المجموعة":"Remove from group","لا توجد إجراءات متاحة لهذا العضو.":"No actions are available for this member.",
  "لا يوجد أشخاص متاحون للإضافة.":"No people available to add.",
  "اكتب كلمة لعرض النتائج.":"Type a word to show results.",
  "تعذر تحميل أعضاء المجموعة: ":"Could not load group members: ","تعذر تحميل أسماء الأعضاء.":"Could not load member names.",
  "الصورة الشخصية لـ ":"Profile photo of ","صورة مجموعة ":"Group photo ",
  " (أنت)":" (You)","، أنت":" , you",
  "تم تغيير اسم المجموعة.":"Group name changed.","تعذر تغيير الاسم.":"Could not change the name.",
  "تم حفظ وصف المجموعة.":"Group description saved.","تم حفظ صورة المجموعة.":"Group photo saved.",
  "تمت إزالة صورة المجموعة.":"Group photo removed."

,
  "أدوات عملية تساعدك أثناء استخدام مرسال.":"Practical tools to help you use Mersal.",
  "أدوات مرسال":"Mersal tools",
  "الآلة الحاسبة":"Calculator",
  "عمليات حسابية ونسب مئوية وتقسيم الفواتير.":"Calculations, percentages, and bill splitting.",
  "المفكرة السريعة":"Quick notes",
  "اكتب ملاحظاتك واحفظها وابحث فيها على هذا الجهاز.":"Write, save, and search notes on this device.",
  "إنشاء رموز QR":"Create QR codes",
  "حوّل رابطًا أو رقمًا أو نصًا إلى رمز QR.":"Turn a link, number, or text into a QR code.",
  "استطلاعات الرأي":"Polls",
  "أنشئ تصويتًا داخل مجموعة وشاهد النتائج.":"Create a group poll and view its results.",
  "فتح الأداة":"Open tool",
  "العودة إلى الأدوات":"Back to tools",
  "الأداة":"Tool",
  "النتيجة":"Result",
  "أزرار الآلة الحاسبة":"Calculator buttons",
  "مسح":"Clear",
  "حذف":"Delete",
  "حذف آخر رقم":"Delete last digit",
  "قسمة":"Divide",
  "ضرب":"Multiply",
  "طرح":"Subtract",
  "جمع":"Add",
  "يمكنك استخدام أزرار الآلة الحاسبة أو لوحة المفاتيح.":"Use the calculator buttons or your keyboard.",
  "عنوان الملاحظة":"Note title",
  "اكتب عنوانًا للملاحظة":"Enter a note title",
  "نص الملاحظة":"Note text",
  "اكتب ملاحظتك هنا":"Write your note here",
  "ملاحظة جديدة":"New note",
  "حفظ الملاحظة":"Save note",
  "حذف الملاحظة":"Delete note",
  "البحث في الملاحظات":"Search notes",
  "ابحث في ملاحظاتك":"Search your notes",
  "الملاحظات المحفوظة":"Saved notes",
  "تُحفظ الملاحظات على هذا الجهاز فقط، ولا تُرسل إلى خوادم مرسال.":"Notes are saved on this device only and are not sent to Mersal servers.",
  "النص أو الرابط أو رقم الهاتف":"Text, link, or phone number",
  "اكتب المحتوى الذي تريد تحويله إلى رمز QR":"Enter the content you want to turn into a QR code",
  "إنشاء رمز QR":"Generate QR code",
  "رمز QR الذي تم إنشاؤه":"Generated QR code",
  "تنزيل رمز QR":"Download QR code",
  "نسخ المحتوى":"Copy content",
  "أنشئ استطاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.":"Create a poll in one of your groups. Members can vote and change their vote. Results are visible only to group members.",
  "أنشئ استطلاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.":"Create a poll in one of your groups. Members can vote and change their vote. Results are visible only to group members.",
  "المجموعة":"Group",
  "جارٍ تحميل المجموعات…":"Loading groups…",
  "سؤال الاستطلاع":"Poll question",
  "ما رأيك؟":"What do you think?",
  "الخيار الأول":"Option 1",
  "الخيار الثاني":"Option 2",
  "إضافة خيار":"Add option",
  "إنشاء الاستطلاع":"Create poll",
  "استطلاعات المجموعة":"Group polls",
  "تحديث النتائج":"Refresh results",
  "لا توجد مجموعات متاحة لإنشاء استطلاع.":"No groups are available for creating a poll.",
  "اختر مجموعة":"Choose a group",
  "لا توجد استطلاعات في هذه المجموعة بعد.":"There are no polls in this group yet.",
  "صوت":"vote",
  "صوتك":"Your vote",
  "أصوات":"votes",
  "انتهى الاستطلاع":"Poll closed",
  "تعذر تحميل المجموعات: ":"Could not load groups: ",
  "تعذر تحميل الاستطلاعات: ":"Could not load polls: ",
  "تم إنشاء الاستطلاع.":"Poll created.",
  "تعذر إنشاء الاستطلاع: ":"Could not create poll: ",
  "تم تسجيل صوتك.":"Your vote has been recorded.",
  "تعذر تسجيل التصويت: ":"Could not record vote: ",
  "أدخل سؤال الاستطلاع.":"Enter a poll question.",
  "أدخل خيارين مختلفين على الأقل.":"Enter at least two different options.",
  "لا يمكن أن يتجاوز الاستطلاع 10 خيارات.":"A poll cannot have more than 10 options.",
  "تعذر إنشاء رمز QR: ":"Could not generate QR code: ",
  "أدخل نصًا أو رابطًا أولًا.":"Enter text or a link first.",
  "تم إنشاء رمز QR.":"QR code created.",
  "تم نسخ المحتوى.":"Content copied.",
  "تعذر نسخ المحتوى.":"Could not copy content.",
  "تم حفظ الملاحظة.":"Note saved.",
  "تعذر حفظ الملاحظة.":"Could not save note.",
  "تم حذف الملاحظة.":"Note deleted.",
  "لا توجد ملاحظات محفوظة.":"No saved notes.",
  "لا توجد نتائج مطابقة.":"No matching results.",
  "لا يمكن القسمة على صفر.":"Cannot divide by zero.",
  "عملية حسابية غير صحيحة.":"Invalid calculation.",
  "ملاحظة بدون عنوان":"Untitled note",
  "لديك تغييرات غير محفوظة. هل تريد تجاهلها؟":"You have unsaved changes. Do you want to discard them?",
  "جارٍ إنشاء رمز QR…":"Generating QR code…",
  "جارٍ تحميل الاستطلاعات…":"Loading polls…",
  "تعذر تحميل المجموعات.":"Could not load groups.",
  "تعذر تحميل الاستطلاعات.":"Could not load polls.",
  "أدوات عملية تساعدك أثناء استخدام مرسال.":"Practical tools to help you use Mersal.",
  "أدوات مرسال":"Mersal tools",
  "الآلة الحاسبة":"Calculator",
  "عمليات حسابية ونسب مئوية وتقسيم الفواتير.":"Calculations, percentages, and bill splitting.",
  "المفكرة السريعة":"Quick notes",
  "اكتب ملاحظاتك واحفظها وابحث فيها على هذا الجهاز.":"Write, save, and search notes on this device.",
  "إنشاء رموز QR":"Create QR codes",
  "حوّل رابطًا أو رقمًا أو نصًا إلى رمز QR.":"Turn a link, number, or text into a QR code.",
  "استطلاعات الرأي":"Polls",
  "أنشئ تصويتًا داخل مجموعة وشاهد النتائج.":"Create a group poll and view its results.",
  "فتح الأداة":"Open tool",
  "العودة إلى الأدوات":"Back to tools",
  "الأداة":"Tool",
  "النتيجة":"Result",
  "أزرار الآلة الحاسبة":"Calculator buttons",
  "مسح":"Clear",
  "حذف":"Delete",
  "حذف آخر رقم":"Delete last digit",
  "قسمة":"Divide",
  "ضرب":"Multiply",
  "طرح":"Subtract",
  "جمع":"Add",
  "يمكنك استخدام أزرار الآلة الحاسبة أو لوحة المفاتيح.":"Use the calculator buttons or your keyboard.",
  "عنوان الملاحظة":"Note title",
  "اكتب عنوانًا للملاحظة":"Enter a note title",
  "نص الملاحظة":"Note text",
  "اكتب ملاحظتك هنا":"Write your note here",
  "ملاحظة جديدة":"New note",
  "حفظ الملاحظة":"Save note",
  "حذف الملاحظة":"Delete note",
  "البحث في الملاحظات":"Search notes",
  "ابحث في ملاحظاتك":"Search your notes",
  "الملاحظات المحفوظة":"Saved notes",
  "تُحفظ الملاحظات على هذا الجهاز فقط، ولا تُرسل إلى خوادم مرسال.":"Notes are saved on this device only and are not sent to Mersal servers.",
  "النص أو الرابط أو رقم الهاتف":"Text, link, or phone number",
  "اكتب المحتوى الذي تريد تحويله إلى رمز QR":"Enter the content you want to turn into a QR code",
  "إنشاء رمز QR":"Generate QR code",
  "رمز QR الذي تم إنشاؤه":"Generated QR code",
  "تنزيل رمز QR":"Download QR code",
  "نسخ المحتوى":"Copy content",
  "أنشئ استطلاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.":"Create a poll in one of your groups. Members can vote and change their vote. Results are visible only to group members.",
  "المجموعة":"Group",
  "جارٍ تحميل المجموعات…":"Loading groups…",
  "سؤال الاستطلاع":"Poll question",
  "ما رأيك؟":"What do you think?",
  "الخيار الأول":"Option 1",
  "الخيار الثاني":"Option 2",
  "إضافة خيار":"Add option",
  "إنشاء الاستطلاع":"Create poll",
  "استطلاعات المجموعة":"Group polls",
  "تحديث النتائج":"Refresh results",
  "لا توجد مجموعات متاحة لإنشاء استطلاع.":"No groups are available for creating a poll.",
  "اختر مجموعة":"Choose a group",
  "لا توجد استطلاعات في هذه المجموعة بعد.":"There are no polls in this group yet.",
  "صوت":"vote",
  "صوتك":"Your vote",
  "أصوات":"votes",
  "انتهى الاستطلاع":"Poll closed",
  "تعذر تحميل المجموعات: ":"Could not load groups: ",
  "تعذر تحميل الاستطلاعات: ":"Could not load polls: ",
  "تم إنشاء الاستطلاع.":"Poll created.",
  "تعذر إنشاء الاستطلاع: ":"Could not create poll: ",
  "تم تسجيل صوتك.":"Your vote has been recorded.",
  "تعذر تسجيل التصويت: ":"Could not record vote: ",
  "أدخل سؤال الاستطلاع.":"Enter a poll question.",
  "أدخل خيارين مختلفين على الأقل.":"Enter at least two different options.",
  "لا يمكن أن يتجاوز الاستطلاع 10 خيارات.":"A poll cannot have more than 10 options.",
  "تعذر إنشاء رمز QR: ":"Could not generate QR code: ",
  "أدخل نصًا أو رابطًا أولًا.":"Enter text or a link first.",
  "تم إنشاء رمز QR.":"QR code created.",
  "تم نسخ المحتوى.":"Content copied.",
  "تعذر نسخ المحتوى.":"Could not copy content.",
  "تم حفظ الملاحظة.":"Note saved.",
  "تعذر حفظ الملاحظة.":"Could not save note.",
  "تم حذف الملاحظة.":"Note deleted.",
  "لا توجد ملاحظات محفوظة.":"No saved notes.",
  "لا توجد نتائج مطابقة.":"No matching results.",
  "لا يمكن القسمة على صفر.":"Cannot divide by zero.",
  "عملية حسابية غير صحيحة.":"Invalid calculation.",
  "ملاحظة بدون عنوان":"Untitled note",
  "لديك تغييرات غير محفوظة. هل تريد تجاهلها؟":"You have unsaved changes. Do you want to discard them?",
  "جارٍ إنشاء رمز QR…":"Generating QR code…",
  "جارٍ تحميل الاستطلاعات…":"Loading polls…",
  "تعذر تحميل المجموعات.":"Could not load groups.",
  "تعذر تحميل الاستطلاعات.":"Could not load polls.",

  "أدوات عملية تساعدك أثناء استخدام مرسال.":"Practical tools to help you while using Mersal.",
  "الآلة الحاسبة":"Calculator","المفكرة السريعة":"Quick notes","إنشاء رموز QR":"Create QR codes","استطلاعات الرأي":"Group polls",
  "عمليات حسابية ونسب مئوية وتقسيم الفواتير.":"Calculations, percentages, and bill splitting.",
  "اكتب ملاحظاتك واحفظها وابحث فيها على هذا الجهاز.":"Write, save, and search notes on this device.",
  "حوّل رابطًا أو رقمًا أو نصًا إلى رمز QR.":"Turn a link, number, or text into a QR code.",
  "أنشئ تصويتًا داخل مجموعة وشاهد النتائج.":"Create a poll in a group and view its results.",
  "فتح الأداة":"Open tool","العودة إلى الأدوات":"Back to tools","الأداة":"Tool",
  "النتيجة":"Result","أزرار الآلة الحاسبة":"Calculator buttons","قسمة":"Divide","ضرب":"Multiply","طرح":"Subtract","جمع":"Add",
  "حذف آخر رقم":"Delete last digit","مسح":"Clear","حذف":"Delete","يمكنك استخدام أزرار الآلة الحاسبة أو لوحة المفاتيح.":"Use the calculator buttons or your keyboard.",
  "عنوان الملاحظة":"Note title","اكتب عنوانًا للملاحظة":"Enter a note title","نص الملاحظة":"Note text","اكتب ملاحظتك هنا":"Write your note here",
  "ملاحظة جديدة":"New note","حفظ الملاحظة":"Save note","حذف الملاحظة":"Delete note","البحث في الملاحظات":"Search notes",
  "ابحث في ملاحظاتك":"Search your notes","الملاحظات المحفوظة":"Saved notes","تُحفظ الملاحظات على هذا الجهاز فقط، ولا تُرسل إلى خوادم مرسال.":"Notes are saved only on this device and are not sent to Mersal servers.",
  "لا توجد ملاحظات بعد.":"No notes yet.","اكتب ملاحظة جديدة للبدء.":"Write a new note to get started.",
  "اكتب عنوان الملاحظة أو نصها أولًا.":"Enter a note title or text first.","تم حفظ الملاحظة.":"Note saved.",
  "تعذر حفظ الملاحظة على هذا الجهاز.":"Could not save the note on this device.","هل تريد حذف هذه الملاحظة؟":"Delete this note?",
  "تم حذف الملاحظة.":"Note deleted.","تعذر حذف الملاحظة.":"Could not delete the note.","لديك تغييرات غير محفوظة. هل تريد تجاهلها؟":"You have unsaved changes. Discard them?",
  "ملاحظة بلا عنوان":"Untitled note","لا توجد نتائج مطابقة.":"No matching results.","تم نسخ المحتوى.":"Content copied.",
  "تعذر النسخ من هذا المتصفح.":"Could not copy from this browser.","المحتوى الذي تريد تحويله إلى رمز QR":"Content to convert into a QR code",
  "النص أو الرابط أو رقم الهاتف":"Text, link, or phone number","اكتب المحتوى الذي تريد تحويله إلى رمز QR":"Enter the content you want to convert into a QR code",
  "إنشاء رمز QR":"Generate QR code","تنزيل رمز QR":"Download QR code","نسخ المحتوى":"Copy content",
  "رمز QR الذي تم إنشاؤه":"Generated QR code","أدخل نصًا أو رابطًا أو رقم هاتف أولًا.":"Enter text, a link, or a phone number first.",
  "جارٍ إنشاء رمز QR…":"Generating QR code…","تم إنشاء رمز QR بنجاح.":"QR code created successfully.",
  "تعذر إنشاء رمز QR. تحقق من اتصال الإنترنت وحاول مرة أخرى.":"Could not create the QR code. Check your internet connection and try again.",
  "تعذر تنزيل رمز QR.":"Could not download the QR code.","محتوى رمز QR":"QR code content",
  "أنشئ استطلاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.":"Create a poll in one of your groups. Each member can vote or change their vote. Results are visible only to group members.",
  "المجموعة":"Group","جارٍ تحميل المجموعات…":"Loading groups…","لا توجد مجموعات بعد.":"No groups yet.",
  "اختر مجموعة":"Choose a group","سؤال الاستطلاع":"Poll question","ما رأيك؟":"What do you think?",
  "الخيار الأول":"Option 1","الخيار الثاني":"Option 2","إضافة خيار":"Add option","إزالة آخر خيار":"Remove last option",
  "إنشاء الاستطلاع":"Create poll","استطلاعات المجموعة":"Group polls","تحديث النتائج":"Refresh results",
  "أدخل سؤال الاستطلاع.":"Enter a poll question.","أضف خيارين على الأقل.":"Add at least two options.",
  "يجب ألا يتجاوز عدد الخيارات عشرة.":"A poll can have no more than ten options.","املأ جميع خيارات الاستطلاع.":"Fill in every poll option.",
  "اختر مجموعة أولًا.":"Choose a group first.","لا توجد مجموعات متاحة لإنشاء استطلاع.":"No groups are available for creating a poll.",
  "جارٍ تحميل الاستطلاعات…":"Loading polls…","لا توجد استطلاعات في هذه المجموعة بعد.":"There are no polls in this group yet.",
  "تم إنشاء الاستطلاع.":"Poll created.","تعذر إنشاء الاستطلاع: ":"Could not create poll: ",
  "تعذر تحميل الاستطلاعات: ":"Could not load polls: ","تم تسجيل صوتك.":"Your vote has been recorded.",
  "تعذر تسجيل صوتك: ":"Could not record your vote: ","تم تحديث النتائج.":"Results updated.",
  "تعذر تحديث النتائج: ":"Could not refresh results: ","حذف الاستطلاع":"Delete poll",
  "هل تريد حذف هذا الاستطلاع؟":"Do you want to delete this poll?","تم حذف الاستطلاع.":"Poll deleted.",
  "تعذر حذف الاستطلاع: ":"Could not delete poll: ","صوت":"vote","أصوات":"votes","تصويتك":"Your vote",
  "صوّت":"Vote","تم إغلاق الاستطلاع":"Poll closed","منشئ الاستطلاع":"Poll creator",
  "لا توجد استطلاعات لعرضها.":"No polls to display.","الرجاء اختيار خيار للتصويت.":"Please choose an option to vote.",
  "أداة غير معروفة":"Unknown tool","جارٍ الحفظ…":"Saving…","جارٍ الحذف…":"Deleting…",
  "عنوان الاستطلاع":"Poll title","خيار الاستطلاع":"Poll option","نتائج الاستطلاع":"Poll results"
,
  "الخيار ":"Option ",
  " صوت":" vote",
  " أصوات":" votes",
  " · صوتك:":" · Your vote:",
  " · انتهى الاستطلاع":" · Poll closed",
  "رمز QR للمحتوى: ":"QR code for content: ",
  "تعذر إنشاء رمز QR. حاول مرة أخرى.":"Could not generate the QR code. Please try again.",
  "تعذر تحميل المجموعات. حاول مرة أخرى.":"Could not load groups. Please try again.",
  "تعذر تحميل الاستطلاعات. حاول مرة أخرى.":"Could not load polls. Please try again.",
  "تعذر تسجيل التصويت. حاول مرة أخرى.":"Could not record your vote. Please try again.",
  "تعذر إنشاء الاستطلاع. حاول مرة أخرى.":"Could not create the poll. Please try again.",
  "هل تريد حذف هذه الملاحظة؟":"Do you want to delete this note?",
  "نسبة مئوية":"Percent",
  "تغيير إشارة الرقم":"Change number sign",
  "فاصلة عشرية":"Decimal point",
  "إزالة آخر خيار":"Remove last option",
  "تقسيم الفاتورة":"Bill splitting",
  "قيمة الفاتورة":"Bill amount",
  "عدد الأشخاص":"Number of people",
  "نسبة الإكرامية (%)":"Tip percentage (%)",
  "احسب نصيب كل شخص":"Calculate each person's share",
  "أدخل البيانات لحساب نصيب كل شخص.":"Enter the details to calculate each person's share.",
  "تحقق من البيانات المدخلة.":"Check the entered values.",
  "نصيب كل شخص:":"Each person's share:",
  "الإجمالي مع الإكرامية:":"Total including tip:",

  "أدوات عملية تساعدك أثناء استخدام مرسال.": "Practical tools to help you while using Mersal.",
  "أدوات مرسال": "Mersal tools",
  "فتح الأداة": "Open tool",
  "العودة إلى الأدوات": "Back to tools",
  "الأداة": "Tool",
  "أزرار الآلة الحاسبة": "Calculator buttons",
  "مسح": "Clear",
  "حذف آخر رقم": "Delete last digit",
  "نسبة مئوية": "Percentage",
  "قسمة": "Divide",
  "ضرب": "Multiply",
  "طرح": "Subtract",
  "جمع": "Add",
  "تغيير إشارة الرقم": "Change number sign",
  "فاصلة عشرية": "Decimal point",
  "النتيجة": "Result",
  "يمكنك استخدام أزرار الآلة الحاسبة أو لوحة المفاتيح.": "You can use the calculator buttons or your keyboard.",
  "لا يمكن القسمة على صفر.": "Cannot divide by zero.",
  "عملية حسابية غير صحيحة.": "Invalid calculation.",
  "خطأ في العملية الحسابية": "Calculation error",
  "شاشة الآلة الحاسبة: ": "Calculator display: ",
  "تقسيم الفاتورة": "Bill splitting",
  "قيمة الفاتورة": "Bill amount",
  "عدد الأشخاص": "Number of people",
  "نسبة الإكرامية (%)": "Tip percentage (%)",
  "احسب نصيب كل شخص": "Calculate each person's share",
  "أدخل البيانات لحساب نصيب كل شخص.": "Enter the details to calculate each person's share.",
  "تحقق من البيانات المدخلة.": "Check the entered information.",
  "نصيب كل شخص:": "Each person's share:",
  "الإجمالي مع الإكرامية:": "Total including tip:",
  "عنوان الملاحظة": "Note title",
  "اكتب عنوانًا للملاحظة": "Enter a note title",
  "نص الملاحظة": "Note text",
  "اكتب ملاحظتك هنا": "Write your note here",
  "ملاحظة جديدة": "New note",
  "حفظ الملاحظة": "Save note",
  "حذف الملاحظة": "Delete note",
  "البحث في الملاحظات": "Search notes",
  "ابحث في ملاحظاتك": "Search your notes",
  "الملاحظات المحفوظة": "Saved notes",
  "لا توجد نتائج مطابقة.": "No matching results.",
  "لا توجد ملاحظات محفوظة.": "No saved notes.",
  "ملاحظة بدون عنوان": "Untitled note",
  "تُحفظ الملاحظات على هذا الجهاز فقط، ولا تُرسل إلى خوادم مرسال.": "Notes are saved only on this device and are not sent to Mersal servers.",
  "لديك تغييرات غير محفوظة. هل تريد تجاهلها؟": "You have unsaved changes. Do you want to discard them?",
  "هل تريد حذف هذه الملاحظة؟": "Do you want to delete this note?",
  "تم حفظ الملاحظة.": "Note saved.",
  "تعذر حفظ الملاحظة.": "Could not save the note.",
  "تم حذف الملاحظة.": "Note deleted.",
  "تعذر حذف الملاحظة.": "Could not delete the note.",
  "النص أو الرابط أو رقم الهاتف": "Text, link, or phone number",
  "اكتب المحتوى الذي تريد تحويله إلى رمز QR": "Enter the content you want to convert into a QR code",
  "إنشاء رمز QR": "Generate QR code",
  "تنزيل رمز QR": "Download QR code",
  "نسخ المحتوى": "Copy content",
  "رمز QR الذي تم إنشاؤه": "Generated QR code",
  "أدخل نصًا أو رابطًا أولًا.": "Enter text or a link first.",
  "أدخل نصًا أو رابطًا أو رقم هاتف أولًا.": "Enter text, a link, or a phone number first.",
  "جارٍ إنشاء رمز QR…": "Generating QR code…",
  "تم إنشاء رمز QR.": "QR code created.",
  "تعذر إنشاء رمز QR. حاول مرة أخرى.": "Could not create the QR code. Please try again.",
  "تم نسخ المحتوى.": "Content copied.",
  "تعذر نسخ المحتوى.": "Could not copy the content.",
  "رمز QR للمحتوى: ": "QR code for content: ",
  "أنشئ استطاعًا في إحدى مجموعاتك.": "Create a poll in one of your groups.",
  "أنشئ استطلاعًا في إحدى مجموعاتك. يمكن لكل عضو التصويت وتغيير صوته، وتظهر النتائج لأعضاء المجموعة فقط.": "Create a poll in one of your groups. Each member can vote or change their vote. Results are visible only to group members.",
  "المجموعة": "Group",
  "اختر مجموعة": "Choose a group",
  "جارٍ تحميل المجموعات…": "Loading groups…",
  "لا توجد مجموعات متاحة لإنشاء استطلاع.": "No groups are available for creating a poll.",
  "تعذر تحميل المجموعات.": "Could not load groups.",
  "تعذر تحميل المجموعات. حاول مرة أخرى.": "Could not load groups. Please try again.",
  "سؤال الاستطلاع": "Poll question",
  "ما رأيك؟": "What do you think?",
  "الخيار الأول": "Option one",
  "الخيار الثاني": "Option two",
  "الخيار ": "Option ",
  "إضافة خيار": "Add option",
  "إزالة آخر خيار": "Remove last option",
  "إنشاء الاستطلاع": "Create poll",
  "استطلاعات المجموعة": "Group polls",
  "تحديث النتائج": "Refresh results",
  "جارٍ تحميل الاستطلاعات…": "Loading polls…",
  "لا توجد استطلاعات في هذه المجموعة بعد.": "There are no polls in this group yet.",
  "تعذر تحميل الاستطلاعات.": "Could not load polls.",
  "تعذر تحميل الاستطلاعات. حاول مرة أخرى.": "Could not load polls. Please try again.",
  "أدخل سؤال الاستطلاع.": "Enter a poll question.",
  "أضف خيارين على الأقل.": "Add at least two options.",
  "لا يمكن أن يتجاوز الاستطلاع 10 خيارات.": "A poll cannot have more than ten options.",
  "املأ جميع خيارات الاستطلاع.": "Fill in every poll option.",
  "يجب أن تكون خيارات الاستطلاع مختلفة.": "Poll options must be different.",
  "تعذر إنشاء الاستطلاع. حاول مرة أخرى.": "Could not create the poll. Please try again.",
  "تم إنشاء الاستطلاع.": "Poll created.",
  "إجمالي الأصوات:": "Total votes:",
  " من ": " of ",
  " أصوات · ": " votes · ",
  "التصويت لخيار ": "Vote for ",
  "تم تسجيل صوتك.": "Your vote has been recorded.",
  "تعذر تسجيل التصويت. حاول مرة أخرى.": "Could not record your vote. Please try again.",
  "انتهى الاستطلاع": "Poll closed",
  "حذف الاستطلاع": "Delete poll",
  "هل تريد حذف هذا الاستطلاع؟": "Do you want to delete this poll?",
  "تم حذف الاستطلاع.": "Poll deleted.",
  "تعذر حذف الاستطلاع. حاول مرة أخرى.": "Could not delete the poll. Please try again.",
  "إجمالي الأصوات: ": "Total votes: ",
  " · تصويتك: ": " · Your vote: ",
  " · انتهى الاستطلاع": " · Poll closed",
  "تغيير اسم المجموعة ووصفها وصورتها متاح لمنشئ المجموعة فقط.": "Only the group creator can change the group name, description, and photo.",
  "تعديل معلومات المجموعة": "Edit group information",
  "إدارة الأعضاء والمشرفين": "Manage members and admins",
  "تظهر إجراءات العضوية والإشراف بحسب صلاحيتك في المجموعة.": "Membership and admin actions are shown according to your group permissions.",
  "إجراءات العضوية": "Membership actions",
  "صلاحيات المجموعة": "Group permissions",
  "إعدادات المجموعة": "Group settings",
  "إدارة المجموعة": "Group management",
  "إدارة المحادثة": "Chat management",
  "المزيد من الخيارات": "More options",
  "إغلاق المزيد من الخيارات": "Close more options",
  "تعذر تحميل المزيد من خيارات المجموعة: ": "Could not load more group options: ",

  "الدعوة عبر الرابط": "Invite via link",
  "رابط دعوة المجموعة": "Group invite link",
  "نسخ رابط الدعوة": "Copy invite link",
  "مشاركة رابط الدعوة": "Share invite link",
  "تمت مشاركة رابط الدعوة.": "Invite link shared.",
  "تعذرت مشاركة رابط الدعوة. يمكنك نسخه بدلًا من ذلك.": "Could not share the invite link. You can copy it instead.",
  "إعادة تعيين رابط الدعوة": "Reset invite link",
  "جارٍ تحميل رابط الدعوة…": "Loading invite link…",
  "تم نسخ رابط الدعوة.": "Group invite link copied.",
  "تم تجديد رابط الدعوة.": "Group invite link reset.",
  "تم إنشاء رابط دعوة جديد، وأُلغي الرابط السابق.": "A new invite link was created. The previous link is no longer valid.",
  "تعذر تحميل رابط الدعوة: ": "Could not load invite link: ",
  "تعذر تجديد رابط الدعوة: ": "Could not reset invite link: ",
  "سيصبح رابط الدعوة الحالي غير صالح. هل تريد إنشاء رابط جديد؟": "The current invite link will stop working. Create a new link?",
  "تم الانضمام إلى المجموعة عبر رابط الدعوة.": "You joined the group using the invite link.",
  "تعذر الانضمام إلى المجموعة. قد يكون الرابط غير صالح أو تم إلغاؤه.": "Could not join the group. The link may be invalid or revoked.",
  "تعذر نسخ الرابط. يمكنك تحديده ونسخه يدويًا.": "Could not copy the link. You can select and copy it manually.",
  "تعذر إنشاء رابط الدعوة.": "Could not create the invite link.",

  "معاينة دعوة المجموعة": "Group invitation preview",
  "انضمام إلى المجموعة": "Join group",
  "إلغاء": "Cancel",
  "إغلاق": "Close",
  "عدد الأعضاء: ": "Members: ",
  "هذه المجموعة تتطلب موافقة المشرف قبل الانضمام.": "An admin must approve your request before you can join this group.",
  "تم إرسال طلب الانضمام. بانتظار موافقة المشرف.": "Your join request was sent. Waiting for an admin's approval.",
  "طلبك قيد انتظار موافقة المشرف.": "Your request is waiting for an admin's approval.",
  "تعذر تحميل دعوة المجموعة. قد يكون الرابط غير صالح أو تم إلغاؤه.": "Could not load the group invitation. The link may be invalid or revoked.",
  "تعذر إرسال طلب الانضمام. حاول مرة أخرى.": "Could not send the join request. Please try again.",
  "تم الانضمام إلى المجموعة.": "You joined the group.",
  "موافقة المشرف على طلبات الانضمام": "Admin approval for join requests",
  "لن ينضم أي شخص عبر الرابط حتى يوافق أحد المشرفين على طلبه.": "People who use the invite link cannot join until an admin approves their request.",
  "طلبات الانضمام": "Join requests",
  "تحديث الطلبات": "Refresh requests",
  "لا توجد طلبات انضمام معلقة.": "There are no pending join requests.",
  "تعذر تحميل طلبات الانضمام.": "Could not load join requests.",
  "موافقة": "Approve",
  "رفض": "Reject",
  "تمت الموافقة على طلب الانضمام.": "The join request was approved.",
  "تم رفض طلب الانضمام.": "The join request was rejected.",
  "تعذر تحديث طلب الانضمام.": "Could not update the join request.",
  "الموافقة على الانضمام": "Approve group join",
  "الموافقة على الانضمام: ": "Approve group join: ",
  "رفض طلب الانضمام: ": "Reject join request: ",
  "رفض طلب الانضمام": "Reject group join",
  "جارٍ تحميل الدعوة…": "Loading invitation…",
  "جارٍ تحميل طلبات الانضمام…": "Loading join requests…",
  "مستخدم مرسال": "Mersal user",
  "إغلاق إعدادات المجموعة": "Close group settings",
  "الصلاحيات": "Permissions",
  "من يستطيع إرسال الرسائل؟": "Who can send messages?",
  "جميع الأعضاء": "All members",
  "المشرفون فقط": "Admins only",
  "من يستطيع إضافة أعضاء؟": "Who can add members?",
  "يمكن للأعضاء الاطلاع على الصلاحيات الحالية. يقتصر تغييرها على مشرفي المجموعة.": "Members can view the current permissions. Only group admins can change them.",
  "حفظ إعدادات المجموعة": "Save group settings",
  "تم حفظ إعدادات المجموعة.": "Group settings saved.",
  "تعذر تحميل إعدادات المجموعة.": "Could not load group settings.",
  "تعذر حفظ إعدادات المجموعة.": "Could not save group settings.",
  "تغيير اسم المجموعة ووصفها وصورتها متاح للمشرفين فقط.": "Only group admins can change the group name, description, and photo.",
  "إعدادات المجموعة": "Group settings",
  "مجموعة": "Group",
  "الآلة الحاسبة": "Calculator",
  "المفكرة السريعة": "Quick notes",
  "استطلاعات الرأي": "Polls",
  "المكالمات": "Calls",
  "ابدأ مكالمة صوتية مع شخص أو مجموعة من محادثاتك.": "Start a voice call with a person or group from your conversations.",
  "ابحث عن شخص أو مجموعة": "Search for a person or group",
  "تحديث القائمة": "Refresh list",
  "المحادثات المتاحة للاتصال": "Conversations available to call",
  "اتصال صوتي": "Voice call",
  "اتصال صوتي مع ": "Voice call with ",
  "مكالمة جماعية": "Group conversation",
  "محادثة فردية": "Individual conversation",
  "لا توجد محادثات متاحة للمكالمات.": "There are no conversations available for calls.",
  "لا توجد نتائج مطابقة.": "No matching results.",
  "تعذر تحميل قائمة المكالمات.": "Could not load the calls list.",
  "لا يمكن الاتصال بهذا الشخص بسبب الحظر.": "You cannot call this person because of blocking.",
  "تفاعلات الرسالة":"Message reactions",
  "إضافة تفاعل":"Add a reaction",
  "إزالة التفاعل":"Remove reaction",
  "تمييز بنجمة":"Star message",
  "إزالة النجمة":"Remove star",
  "تثبيت الرسالة":"Pin message",
  "إلغاء تثبيت الرسالة":"Unpin message",
  "إعادة توجيه":"Forward",
  "إعادة توجيه الرسالة":"Forward message",
  "اختر محادثة لإعادة التوجيه":"Choose a conversation to forward to",
  "إغلاق نافذة إعادة التوجيه":"Close forward dialog",
  "تمت إعادة توجيه الرسالة":"Message forwarded",
  "تعذر إعادة توجيه الرسالة":"Could not forward the message",
  "لا يمكن إعادة توجيه استطلاع أو مرفق بهذه الطريقة حاليًا.":"Polls and attachments cannot be forwarded this way yet.",
  "لا توجد محادثات أخرى لإعادة التوجيه إليها.":"There are no other conversations to forward to.",
  "الرسالة المميزة بنجمة":"Starred message",
  "رسالة مثبتة":"Pinned message",
  "تعذر تحميل تفاعلات الرسالة.":"Could not load message reactions.",
  "تعذر حفظ التفاعل.":"Could not save the reaction.",
  "تعذر تحديث النجمة.":"Could not update the star.",
  "تعذر تثبيت الرسالة.":"Could not pin the message.",
  "تعذر إلغاء تثبيت الرسالة.":"Could not unpin the message.",
  "تمت إضافة النجمة.":"Message starred.",
  "تمت إزالة النجمة.":"Star removed.",
  "تم تثبيت الرسالة.":"Message pinned.",
  "تم إلغاء تثبيت الرسالة.":"Message unpinned.",

  "تعديل الرسالة":"Edit message",
  "تم التعديل":"Edited",
  "لا يمكن تعديل استطلاع أو مرفق.":"Polls and attachments cannot be edited.",
  "يمكن تعديل الرسالة خلال 15 دقيقة من إرسالها فقط.":"Messages can only be edited within 15 minutes of sending.",
  "لم يتم حفظ تعديل الرسالة.":"The message edit was not saved.",
  "تم تعديل الرسالة.":"Message edited.",

  "تفاعلات الحالة والردود":"Status reactions and replies",
  "تفاعلات الحالة":"Status reactions",
  "الرد على الحالة":"Reply to status",
  "اكتب ردك على الحالة":"Write a reply to this status",
  "إرسال الرد":"Send reply",
  "ردود الحالة":"Status replies",
  "لا توجد ردود بعد.":"No replies yet.",
  "تعذر تحميل تفاعلات الحالة.":"Could not load status reactions.",
  "تعذر إرسال الرد.":"Could not send the reply.",
  "تم إرسال ردك على الحالة.":"Your status reply was sent.",
  "تعذر تحديث التفاعل.":"Could not update the reaction.",
  "إضافة تفاعل":"Add reaction",

  "الرسائل المميزة بنجمة":"Starred messages",
  "قائمة الرسائل المميزة بنجمة":"Starred messages list",
  "لا توجد رسائل مميزة بنجمة.":"No starred messages.",
  "تعذر تحميل الرسائل المميزة بنجمة.":"Could not load starred messages.",
  "إزالة النجمة":"Remove star",
  "افتح المحادثة":"Open conversation",
  "الرسالة غير متاحة":"Message unavailable",

  "قائمة رسائل جماعية جديدة":"New broadcast list",
  "قوائم الرسائل الجماعية":"Broadcast lists",
  "إنشاء قناة":"Create channel",
  "إنشاء مجتمع":"Create community",
  "عرض الصور والفيديوهات لمرة واحدة":"Send photos and videos for one-time viewing",
  "يمكن فتح الوسائط مرة واحدة داخل مرسال، لكن لا يمكن منع تصوير الشاشة أو تسجيلها.":"Media can be opened once inside Mersal, but screenshots or screen recording cannot be prevented.",
  "عرض لمرة واحدة":"View once",
  "تم فتح هذه الوسائط. لا يمكن فتحها مجددًا.":"This media has already been opened and cannot be viewed again.",
  "وسائط مرسلة للعرض مرة واحدة.":"Media sent for one-time viewing.",
  "تم فتح الوسائط مرة واحدة.":"This media has been opened.",
  "تعذر التحقق من حالة العرض مرة واحدة.":"Could not check view-once status.",
  "هذا الخيار متاح للصور والفيديوهات فقط.":"View once is available for photos and videos only.",

  "قوائم الرسائل الجماعية":"Broadcast lists",
  "إنشاء قائمة رسائل جماعية":"Create broadcast list",
  "اسم قائمة الرسائل الجماعية":"Broadcast list name",
  "ابحث عن مستلمين":"Search recipients",
  "لم يتم اختيار مستلمين":"No recipients selected",
  "حفظ قائمة الرسائل الجماعية":"Save broadcast list",
  "قائمة رسائل جماعية":"Broadcast list",
  "مستلم":"recipient",
  "مستلمون":"recipients",
  "لا توجد قوائم رسائل جماعية بعد.":"No broadcast lists yet.",
  "اختر مستلمًا واحدًا على الأقل.":"Choose at least one recipient.",
  "اكتب اسمًا لقائمة الرسائل الجماعية.":"Enter a name for the broadcast list.",
  "تم حفظ قائمة الرسائل الجماعية.":"Broadcast list saved.",
  "تعذر حفظ قائمة الرسائل الجماعية.":"Could not save the broadcast list.",
  "إرسال رسالة إلى القائمة":"Send a message to this list",
  "حذف قائمة الرسائل الجماعية":"Delete broadcast list",
  "هل تريد حذف قائمة الرسائل الجماعية؟":"Delete this broadcast list?",
  "اكتب الرسالة التي تريد إرسالها إلى القائمة":"Write the message to send to this list",
  "تم إرسال الرسالة إلى":"Message sent to",
  "مستلمين.":"recipients.",
  "تعذر الإرسال إلى بعض المستلمين:":"Could not send to some recipients:",
  "إلغاء":"Cancel",

  "اكتب اسم القائمة":"Enter a list name",
  "اختيار مستلمي قائمة الرسائل الجماعية":"Choose broadcast list recipients",
  "قائمة الرسائل الجماعية لا تحتوي على مستلمين.":"This broadcast list has no recipients.",
  "تعذر تحميل مستلمي قوائم الرسائل الجماعية.":"Could not load broadcast recipients.",
  "تعذر تحميل قوائم الرسائل الجماعية.":"Could not load broadcast lists.",
  "لا يوجد أشخاص بهذا الاسم.":"No people found.",
  "تم اختيار مستلم":"recipient selected",
  "تم اختيار مستلمين":"recipients selected",

  "حذف الرد":"Delete reply",
  "تعذر حذف الرد: ":"Could not delete reply: ",
  "تم حذف الرد.":"Reply deleted.",



  "إرسال ملصق":"Send a sticker",
  "اختيار ملصق":"Choose a sticker",
  "إغلاق الملصقات":"Close stickers",
  "الملصقات":"Stickers",
  "اختر ملصقًا لإرساله في المحادثة.":"Choose a sticker to send in the chat.",
  "ملصقات جاهزة":"Sticker pack",
  "ملصق":"Sticker",
  "ملصق ضحك":"Laughing sticker",
  "ملصق حب":"Love sticker",
  "ملصق فرح":"Happy sticker",
  "ملصق تصفيق":"Clapping sticker",
  "ملصق تفكير":"Thinking sticker",
  "ملصق دهشة":"Surprised sticker",
  "ملصق حزن":"Sad sticker",
  "ملصق احتفال":"Celebration sticker",
  "ملصق شكر":"Thank-you sticker",
  "ملصق موافقة":"Okay sticker",
  "ملصق نار":"Fire sticker",
  "ملصق نجمة":"Star sticker",

  "سياسة الخصوصية":"Privacy Policy",
  "شروط الخدمة":"Terms of Service",
  "رجوع إلى الإعدادات":"Back to Settings",
  "نحترم خصوصيتك. هذه الصفحة تشرح ببساطة ما يحتاج مرسال إلى معرفته حتى يعمل.":"We respect your privacy. This page explains what Mersal needs to know to work.",
  "ما المعلومات التي نستخدمها؟":"What information do we use?",
  "معلومات حسابك مثل بريدك الإلكتروني، والاسم والصورة التي تضيفها، والرسائل والملفات التي ترسلها، وبعض إعدادات التطبيق ومعلومات التشغيل الأساسية.":"Your account information, such as your email address, the name and photo you add, messages and files you send, some app settings, and basic operational information.",
  "لماذا نستخدمها؟":"Why do we use it?",
  "حتى تتمكن من تسجيل الدخول، وإرسال الرسائل، واستخدام المحادثات والمجموعات والقنوات، وحفظ إعداداتك وتشغيل التطبيق وحمايته.":"To let you sign in, send messages, use chats, groups, and channels, save your settings, and operate and protect the app.",
  "من يمكنه رؤية ما تشاركه؟":"Who can see what you share?",
  "الرسالة التي ترسلها تكون متاحة لمن أرسلتها إليه، ومحتوى المجموعة أو القناة قد يراه أعضاؤها. لا ترسل معلومات لا تريد أن يطّلع عليها هؤلاء الأشخاص.":"A message you send is available to its recipient, and members may be able to see content shared in a group or channel. Do not send information you do not want those people to see.",
  "يستخدم مرسال خدمات تقنية لتسجيل الدخول والاستضافة وحفظ البيانات وإرسال الإشعارات، وقد تعالج هذه الخدمات المعلومات اللازمة لتشغيل التطبيق.":"Mersal uses technical services for sign-in, hosting, data storage, and notifications. These services may process the information needed to operate the app.",
  "حذف الحساب والتحكم بمعلوماتك":"Account deletion and control of your information",
  "يمكنك تعديل معلومات ملفك واستخدام إعدادات الخصوصية المتاحة. ويمكنك طلب حذف حسابك من قسم الحساب في الإعدادات. قد تحتاج بعض البيانات إلى وقت حتى تُحذف من النسخ التقنية أو السجلات.":"You can edit your profile information and use the available privacy settings. You can request account deletion from the Account section in Settings. Some data may take time to be removed from technical backups or logs.",
  "الحماية والتواصل":"Security and contact",
  "نعمل على حماية المعلومات، لكن لا توجد خدمة عبر الإنترنت مضمونة الأمان بشكل كامل. إذا كان لديك سؤال، تواصل معنا من قسم المساعدة والدعم داخل مرسال.":"We work to protect information, but no online service can guarantee complete security. If you have a question, contact us through Help & Support in Mersal.",
  "باستخدامك مرسال، أنت توافق على الالتزام بهذه القواعد البسيطة.":"By using Mersal, you agree to follow these simple rules.",
  "حسابك":"Your account",
  "استخدم معلومات صحيحة، وحافظ على أمان حسابك. أنت مسؤول عن النشاط الذي يتم من خلال حسابك.":"Use accurate information and keep your account secure. You are responsible for activity carried out through your account.",
  "احترام الآخرين":"Respect others",
  "استخدم مرسال باحترام. يُمنع التهديد أو الاحتيال أو انتحال الشخصية أو المضايقة أو نشر محتوى مخالف للقانون أو انتهاك خصوصية الآخرين.":"Use Mersal respectfully. Threats, fraud, impersonation, harassment, sharing unlawful content, and violating others' privacy are prohibited.",
  "الرسائل والمحتوى":"Messages and content",
  "أنت مسؤول عن الرسائل والصور والملفات التي تشاركها. لا ترسل محتوى لا تملك حق مشاركته، واحترم خصوصية الآخرين.":"You are responsible for the messages, photos, and files you share. Do not send content you do not have the right to share, and respect others' privacy.",
  "المجموعات والقنوات":"Groups and channels",
  "إذا أنشأت مجموعة أو قناة، فأنت مسؤول عن إدارتها واحترام أعضائها. لا تستخدم روابط الدعوة أو صلاحيات الإدارة للإزعاج أو الإساءة.":"If you create a group or channel, you are responsible for managing it and respecting its members. Do not misuse invitation links or administrative permissions to disturb or abuse others.",
  "توفر مرسال":"Mersal availability",
  "قد يتوقف التطبيق مؤقتًا للصيانة أو بسبب مشكلة تقنية، وقد تتغير بعض الميزات مع الوقت. سنحاول إبقاء الخدمة متاحة قدر الإمكان.":"The app may be temporarily unavailable for maintenance or due to technical issues, and some features may change over time. We will try to keep the service available whenever possible.",
  "مخالفة الشروط والتواصل":"Violations and contact",
  "قد نقيّد الحساب الذي يُستخدم للإساءة أو الإضرار بالتطبيق أو بالمستخدمين. ويمكنك حذف حسابك من قسم الحساب في الإعدادات.":"We may restrict accounts used to abuse or harm the app or its users. You can delete your account from the Account section in Settings.",
  "إذا كان لديك سؤال أو مشكلة، تواصل معنا من قسم المساعدة والدعم داخل مرسال.":"If you have a question or a problem, contact us through Help & Support in Mersal.",
  "العودة إلى مرسال":"Back to Mersal",
  "فتح باستخدام مصادقة الجهاز": "Unlock with device authentication",
  "فتح مرسال بالرمز": "Unlock Mersal with passcode",
  "إعادة المحاولة": "Try again",
  "نسخ تفاصيل الخطأ": "Copy error details",
  "الحساب": "Account",
  "الدردشات": "Chats",
  "الخصوصية": "Privacy",
  "المساعدة والدعم": "Help & Support",
  "رجوع": "Back",
  "حفظ الاختيار": "Save selection",
  "رفع صورة شخصية": "Upload profile photo",
  "إزالة الصورة الشخصية": "Remove profile photo",
  "تسجيل الخروج": "Log out",
  "حذف الحساب": "Delete account",
  "حفظ الاستثناءات": "Save exclusions",
  "إيقاف قفل مرسال": "Turn off Mersal lock",
  "رجوع إلى الخصوصية": "Back to privacy",
  "إرسال طلب مساعدة جديد": "Send a new support request",
  "طلباتي السابقة ومتابعتها": "My requests and tracking",
  "صندوق الدعم للمطور": "Developer support inbox",
  "رجوع للمساعدة والدعم": "Back to Help & Support",
  "إرسال الطلب": "Submit request",
  "رجوع إلى الطلبات": "Back to requests",
  "حفظ الحالة": "Save status",
  "＋الآلة الحاسبة": "＋Calculator",
  "✎المفكرة السريعة": "✎Quick notes",
  "الإشعارات": "Notifications",
  "تحديد الكل كمقروء": "Mark all as read",
  "دردشة جديدة": "New chat",
  "العودة للمحادثات": "Back to chats",
  "نشر حالة للمجموعة": "Post group status",
  "إضافة أعضاء": "Add members",
  "الرسائل المجدولة": "Scheduled messages",
  "تنزيل سجل المحادثة": "Download chat history",
  "الرسائل ذاتية الاختفاء": "Disappearing messages",
  "حذف المجموعة للجميع": "Delete group for everyone",
  "حظر الشخص": "Block person",
  "حذف الدردشة من عندي": "Delete chat for me",
  "رجوع إلى معلومات المحادثة": "Back to chat info",
  "تخصيص": "Customize",
  "حفظ الإعداد للطرفين": "Save setting for both",
  "إرفاق": "Attach",
  "إرسال": "Send",
  "صورة": "Photo",
  "فيديو": "Video",
  "نشر الحالة": "Post status",
  "حذف الحالة": "Delete status",
  "مجموعة جديدة": "New group",
  "إضافة صورة للمجموعة (اختياري)": "Add group photo (optional)",
  "إزالة الصورة المحددة": "Remove selected photo",
  "إنشاء المجموعة": "Create group",
  "نشر المنشور": "Publish post",
  "تحديث المنشورات": "Refresh posts",
  "حفظ القناة": "Save channel",
  "العودة إلى القنوات": "Back to channels",
  "نشر التحديث": "Publish update",
  "العودة إلى القناة": "Back to channel",
  "مشاركة رابط القناة": "Share channel link",
  "تعديل": "Edit",
  "حفظ التعديلات": "Save changes",
  "متابعة القناة": "Follow channel",
  "إيقاف إشعارات القناة": "Turn off channel notifications",
  "حذف القناة": "Delete channel",
  "حفظ المجتمع": "Save community",
  "العودة إلى المجتمعات": "Back to communities",
  "الانضمام إلى المجتمع": "Join community",
  "تعديل معلومات المجتمع": "Edit community information",
  "حذف المجتمع": "Delete community",
  "إدارة المجموعات": "Manage groups",
  "حفظ المجموعات": "Save groups",
  "الحالات": "Statuses",
  "المنشورات": "Posts",
  "القنوات": "Channels",
  "المجتمعات": "Communities",
  "الإعدادات": "Settings",
  "تشغيل صوت المكالمة": "Enable call audio",
  "الرد على المكالمة": "Answer call",
  "رفض المكالمة": "Decline call",
  "كتم الميكروفون": "Mute microphone",
  "إنهاء المكالمة": "End call",
  "إرسال الصور": "Send photos",
  "إرسال الفيديوهات": "Send videos",
  "إرسال الملفات": "Send files",
  "إغلاق تعديل معلومات المجموعة": "Close group information editor",
  "إزالة صورة المجموعة": "Remove group photo",
  "حفظ صورة المجموعة": "Save group photo",
  "حفظ اسم المجموعة": "Save group name",
  "اسم المستخدم": "Username",
  "حفظ اسم المستخدم": "Save username",
  "من 3 إلى 30 حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية. اتركه فارغًا لإزالته.": "3 to 30 English letters, numbers, or underscores. Leave it blank to remove it.",
  "اسم المستخدم غير صالح.": "Invalid username.",
  "لم يتغير اسم المستخدم.": "Username has not changed.",
  "تم حفظ اسم المستخدم.": "Username saved.",
  "تمت إزالة اسم المستخدم.": "Username removed.",
  "اسم المستخدم محجوز، اختر اسمًا آخر.": "That username is taken. Choose another one.",
  "تعذر حفظ اسم المستخدم. حاول مرة أخرى.": "Could not save the username. Try again.",
  "إضافة المحددين": "Add selected",
  "الإشعارات ":"Notifications ",

  "روابطي":"My links",
  "أضف أي رابط تريد مشاركته في معلومات محادثاتك الفردية.":"Add any link you want to share in your private chat info.",
  "اسم الرابط (اختياري)":"Link name (optional)",
  "الرابط":"URL",
  "إضافة رابط":"Add link",
  "حفظ الرابط":"Save link",
  "تعديل":"Edit",
  "حذف الرابط":"Delete link",
  "من يستطيع رؤية روابطي":"Who can see my links",
  "استثناءات رؤية الروابط":"Link visibility exclusions",
  "حفظ الاستثناءات":"Save exclusions",
  "الروابط":"Links",
  "روابط المستخدم":"User links",
  "اكتب رابطًا صحيحًا يبدأ بـ https:// أو http://":"Enter a valid link starting with https:// or http://",
  "أدخل الرابط أولًا.":"Enter a URL first.",
  "تم حفظ الرابط.":"Link saved.",
  "تم حذف الرابط.":"Link deleted.",
  "تعذر حفظ الرابط.":"Could not save the link.",
  "تعذر حذف الرابط.":"Could not delete the link.",
  "لا توجد روابط مضافة.":"No links added.",
  "لم يضف هذا المستخدم روابط.":"This user has not added any links.",
  "Mersal AI، موثّق، تم التحقق منه، مساعدك الذكي من مرسال":"Mersal AI, verified, official Mersal assistant",
  "موثّق · تم التحقق منه":"Verified · Official",
  "مساعدك الذكي من مرسال":"Your smart assistant from Mersal",
  "Mersal AI":"Mersal AI",
  "محادثة Mersal AI":"Mersal AI chat",
  "مرحبًا! أنا Mersal AI، مساعدك الذكي من مرسال. كيف أقدر أساعدك؟":"Hello! I'm Mersal AI, your smart assistant from Mersal. How can I help?",
  "تُرسل رسائلك إلى OpenAI لمعالجتها والرد عليها. لا تشارك معلومات حساسة.":"Your messages are sent to OpenAI for processing. Do not share sensitive information.",
  "اكتب رسالتك إلى Mersal AI":"Write a message to Mersal AI",
  "إرسال رسالة إلى Mersal AI":"Send a message to Mersal AI",
  "جارٍ تجهيز Mersal AI…":"Preparing Mersal AI…",
  "Mersal AI يكتب…":"Mersal AI is typing…",
  "تعذر الاتصال بـ Mersal AI. حاول مرة أخرى.":"Could not connect to Mersal AI. Please try again.",
  "تم إرسال رسائل كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.":"Too many messages in a short time. Wait a moment and try again.",
  "المحادثة طويلة جدًا. ابدأ محادثة جديدة للمتابعة.":"This conversation is too long. Start a new chat to continue.",
  "خدمة Mersal AI غير مهيأة بعد.":"Mersal AI is not configured yet.",
  "أنت غير مسجل الدخول. سجّل الدخول لاستخدام Mersal AI.":"You are not signed in. Sign in to use Mersal AI.",
  "لا يمكن إرسال رسالة فارغة.":"You cannot send an empty message.",
};
const mersalOriginalText = new WeakMap();
const mersalOriginalAttributes = new WeakMap();
const mersalSkipTranslation = "#status-list,#people-list,#group-people-list,#group-add-people,#scheduled-messages-list,#conversation-search-results,#conversation-info-name,#conversation-info-username,#group-info-name,#group-member-options-name,#message-schedule-preview,#replying-to-text,[data-no-translate]";
function mersalShouldSkip(node) {
  const parent=node.parentElement;
  return !parent||Boolean(parent.closest(mersalSkipTranslation));
}
function mersalTranslateValue(value) {
  if(Object.prototype.hasOwnProperty.call(mersalTranslations,value))return mersalTranslations[value];
  // Preserve surrounding whitespace while translating fixed labels in checkbox and button text nodes.
  const trimmed=value.trim();
  if(trimmed!==value&&Object.prototype.hasOwnProperty.call(mersalTranslations,trimmed)){
    const start=value.indexOf(trimmed);
    return value.slice(0,start)+mersalTranslations[trimmed]+value.slice(start+trimmed.length);
  }
  const prefix=Object.keys(mersalTranslations).filter(key=>key.endsWith(" ")&&value.startsWith(key)).sort((a,b)=>b.length-a.length)[0];
  const suffix=Object.keys(mersalTranslations).filter(key=>key.startsWith(" ")&&value.endsWith(key)).sort((a,b)=>b.length-a.length)[0];
  if(prefix&&suffix&&prefix.length+suffix.length<=value.length){
    return mersalTranslations[prefix]+value.slice(prefix.length,-suffix.length)+mersalTranslations[suffix];
  }
  if(prefix)return mersalTranslations[prefix]+value.slice(prefix.length);
  if(suffix)return value.slice(0,-suffix.length)+mersalTranslations[suffix];
  return value.replace(/،/g,",").replace(/؟/g,"?");
}
function mersalTranslateTextNode(node, language) {
  if(mersalShouldSkip(node))return;
  let state=mersalOriginalText.get(node);
  if(!state){state={original:node.nodeValue,lastApplied:null};mersalOriginalText.set(node,state);}
  else if(node.nodeValue!==state.lastApplied){state.original=node.nodeValue;}
  const next=language==="en"?mersalTranslateValue(state.original):state.original;
  if(node.nodeValue!==next){state.lastApplied=next;node.nodeValue=next;}else state.lastApplied=next;
}
function mersalTranslateAttributes(element, language) {
  if(element.matches?.("[data-no-translate]")||element.hasAttribute("data-no-translate-aria-label"))return;
  for(const attr of ["aria-label","aria-description","placeholder","title","alt"]){
    if(element.hasAttribute("data-no-translate-aria-label")&&attr==="aria-label")continue;
    if(!element.hasAttribute(attr))continue;
    let originals=mersalOriginalAttributes.get(element);
    if(!originals){originals={};mersalOriginalAttributes.set(element,originals);}
    const current=element.getAttribute(attr);
    let state=originals[attr];
    if(!state){state={original:current,lastApplied:null};originals[attr]=state;}
    else if(current!==state.lastApplied){state.original=current;}
    const next=language==="en"?mersalTranslateValue(state.original):state.original;
    if(current!==next)element.setAttribute(attr,next);
    state.lastApplied=next;
  }
}
function mersalTranslateTree(root=document) {
  const language=localStorage.getItem("mersal-language")==="en"?"en":"ar";
  if(root.nodeType===Node.TEXT_NODE){mersalTranslateTextNode(root,language);return;}
  if(root.nodeType===Node.ELEMENT_NODE)mersalTranslateAttributes(root,language);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;while((node=walker.nextNode()))mersalTranslateTextNode(node,language);
  if(root.querySelectorAll)root.querySelectorAll("*").forEach(element=>mersalTranslateAttributes(element,language));
}
function applyMersalLanguage(language, persist=true) {
  const chosen=language==="en"?"en":"ar";
  if(persist)localStorage.setItem("mersal-language",chosen);
  document.documentElement.lang=chosen;
  document.documentElement.dir=chosen==="ar"?"rtl":"ltr";
  document.documentElement.dataset.language=chosen;
  mersalTranslateTree();
  updateBottomTabAccessiblePositions(chosen);
  document.querySelectorAll(".message-poll[data-poll-id]").forEach(host => {
    const focused = document.activeElement?.closest?.(".message-poll") === host;
    const index = focused ? Number(document.activeElement.dataset.optionIndex) : null;
    void renderConversationPoll(host.dataset.pollId, host, host.dataset.messageId, Number.isInteger(index) ? index : null);
  });
  const selector=document.querySelector("#settings-language");
  if(selector&&selector.value!==chosen)selector.value=chosen;
}
applyMersalLanguage(localStorage.getItem("mersal-language")||"ar",false);
const mersalLanguageObserver=new MutationObserver(records=>{
  const language=localStorage.getItem("mersal-language")==="en"?"en":"ar";
  for(const record of records){
    if(record.type==="characterData")mersalTranslateTextNode(record.target,language);
    else for(const node of record.addedNodes)if(node.nodeType===Node.ELEMENT_NODE||node.nodeType===Node.TEXT_NODE)mersalTranslateTree(node);
    if(record.type==="attributes"&&record.target.nodeType===Node.ELEMENT_NODE)mersalTranslateAttributes(record.target,language);
  }
});
mersalLanguageObserver.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["aria-label","aria-description","placeholder","title","alt"]});
const authPanel = $("#auth-panel");
const workspace = $("#workspace");
const account = $("#account");
const status = $("#status");
const startupRetryButton = $("#startup-retry");
function finishStartup() {
  window.__mersalStartupFinished = true;
  if (window.__mersalStartupTimer) window.clearTimeout(window.__mersalStartupTimer);
  if (window.__mersalAuthWatchdog) window.clearTimeout(window.__mersalAuthWatchdog);
  if (startupRetryButton) startupRetryButton.hidden = true;
  const diagnostics = $("#startup-diagnostics");
  if (diagnostics) diagnostics.hidden = true;
}
const loginButton = $("#google-login");
const bottomNavigation = $("#bottom-navigation");
const homeTabButton = $("#home-tab");
const settingsTabButton = $("#settings-tab");
const statusTabButton = $("#status-tab");
const toolsTabButton = $("#tools-tab");
const callsTabButton = $("#calls-tab");
const channelsTabButton = $("#channels-tab");
const communitiesTabButton = $("#communities-tab");
const postsTabButton = $("#posts-tab");
const toolsView = $("#tools-view");
const statusView = $("#status-view");
const callsView = $("#calls-view");
const callsList = $("#calls-list");
const callsHistoryList = $("#calls-history-list");
const callsSearchInput = $("#calls-search");
const refreshCallsButton = $("#refresh-calls");
const statusList = $("#status-list");
const statusComposerPanel = $("#status-composer-panel");
const statusViewerPanel = $("#status-viewer-panel");
const statusTextInput = $("#status-text-input");
const statusImageInput = $("#status-image-input");
const statusVideoInput = $("#status-video-input");
const settingsPanel = $("#settings-panel");

// Hide the main tab bar whenever the settings menu has navigated into a subpage.
// The menu's own hidden state is the source of truth, so newly added settings pages
// are covered automatically without relying on their IDs or roles.
const settingsSubpageObserver = new MutationObserver(() => {
  const settingsVisible = Boolean(settingsPanel && !settingsPanel.hidden);
  const settingsHome = document.querySelector("#settings-home");
  const settingsSubpageVisible = settingsVisible && Boolean(settingsHome?.hidden);
  const supportVisible = Boolean(helpSupportPanel && !helpSupportPanel.hidden);
  const legalVisible = [...document.querySelectorAll(".legal-settings-view")].some(view => !view.hidden);
  const starredVisible = Boolean(document.querySelector("#starred-messages-panel:not([hidden])"));
  document.body.classList.toggle("settings-subview-open", Boolean(settingsSubpageVisible || supportVisible || legalVisible || starredVisible));
});
settingsSubpageObserver.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:["hidden"]});

const DEVELOPER_USER_ID = "62fa5885-8d7c-4379-95e6-a8031e4f73ab";
const openHelpSupportButton = $("#open-help-support");
const helpSupportPanel = $("#help-support-panel");
const closeHelpSupportButton = $("#close-help-support");
const supportHomeView = $("#support-home-view");
const supportFormView = $("#support-form-view");
const supportRequestsView = $("#support-requests-view");
const supportAdminView = $("#support-admin-view");
const supportThreadView = $("#support-thread-view");
const supportAdminButton = $("#support-admin-button");
const supportRequestForm = $("#support-request-form");
const supportAttachmentInput = $("#support-attachment");
const supportReplyForm = $("#support-reply-form");
const supportAdminFilter = $("#support-admin-filter");
const supportStatusSelect = $("#support-status-select");
const supportAdminStatusTools = $("#support-admin-status-tools");
let supportRealtimeChannel = null;
let activeSupportRequest = null;
let supportThreadOrigin = "requests";
let supportReturnFocus = null;
const supportStatusLabels = {new:"جديد",in_progress:"قيد المراجعة",resolved:"تم الحل",closed:"مغلق"};
const supportCategoryLabels = {help:"مساعدة عامة",technical:"مشكلة تقنية",bug:"الإبلاغ عن خلل",abuse:"الإبلاغ عن إساءة أو محتوى",suggestion:"اقتراح ميزة",other:"أخرى"};
const isMersalDeveloper = () => currentUser?.id === DEVELOPER_USER_ID;
const settingsForm = $("#settings-form");
const displayNameInput = $("#settings-display-name");
const profileSettingsView = $("#profile-settings-view");
const openProfileSettingsButton = $("#open-profile-settings");
const backProfileSettingsButton = $("#back-profile-settings");
const profilePhotoInput = $("#profile-photo-input");
const profilePhotoPreview = $("#profile-photo-preview");
const profilePhotoPlaceholder = $("#profile-photo-placeholder");
const chooseProfilePhotoButton = $("#choose-profile-photo");
const removeProfilePhotoButton = $("#remove-profile-photo");
let currentProfilePhotoPath = null;
let currentProfilePhotoExternal = false;
const textSizeSelect = $("#settings-text-size");
const themeSelect = $("#settings-theme");
const settingsLanguageSelect = $("#settings-language");
const settingsEmail = $("#settings-email");
const settingsHome = $("#settings-home");
const privacyPolicyView = $("#privacy-policy-view");
const termsOfServiceView = $("#terms-of-service-view");
const privacyPolicyButton = $("#privacy-policy-link");
const termsOfServiceButton = $("#terms-of-service-link");
const backPrivacyPolicyButton = $("#back-privacy-policy");
const backTermsOfServiceButton = $("#back-terms-of-service");
const generalSettingsView = $("#general-settings-view");
const openGeneralSettingsButton = $("#open-general-settings");
const backGeneralSettingsButton = $("#back-general-settings");
const privacySettingsView = $("#privacy-settings-view");
const openPrivacySettingsButton = $("#open-privacy-settings");
const backPrivacySettingsButton = $("#back-privacy-settings");
const blockedUsersView = $("#blocked-users-view");
const openBlockedUsersButton = $("#open-blocked-users");
const backBlockedUsersButton = $("#back-blocked-users");
const chatsSettingsView = $("#chats-settings-view");
const openChatsSettingsButton = $("#open-chats-settings");
const backChatsSettingsButton = $("#back-chats-settings");
const chatMessageTextSizeSelect = $("#chat-message-text-size");
const chatEnterToSendInput = $("#chat-enter-to-send");
const chatConfirmDeleteInput = $("#chat-confirm-delete");
const chatShowMessageTimeInput = $("#chat-show-message-time");
const chatCompactLayoutInput = $("#chat-compact-layout");
function applyChatMessageTextSize(value) {
  const size = ["normal", "large", "xlarge"].includes(value) ? value : "normal";
  document.documentElement.dataset.chatMessageTextSize = size;
  localStorage.setItem("mersal-chat-message-text-size", size);
}
function applyChatMessageTimeVisibility(value) {
  const visible = value !== false;
  document.documentElement.dataset.chatShowMessageTime = String(visible);
  localStorage.setItem("mersal-chat-show-message-time", String(visible));
}
function applyChatCompactLayout(value) {
  const compact = value === true;
  document.documentElement.dataset.chatDensity = compact ? "compact" : "comfortable";
  localStorage.setItem("mersal-chat-compact-layout", String(compact));
}
function loadChatSettings() {
  chatMessageTextSizeSelect.value = localStorage.getItem("mersal-chat-message-text-size") || "normal";
  chatEnterToSendInput.checked = localStorage.getItem("mersal-chat-enter-to-send") === "true";
  chatConfirmDeleteInput.checked = localStorage.getItem("mersal-chat-confirm-delete") !== "false";
  chatShowMessageTimeInput.checked = localStorage.getItem("mersal-chat-show-message-time") !== "false";
  chatCompactLayoutInput.checked = localStorage.getItem("mersal-chat-compact-layout") === "true";
  applyChatMessageTextSize(chatMessageTextSizeSelect.value);
  applyChatMessageTimeVisibility(chatShowMessageTimeInput.checked);
  applyChatCompactLayout(chatCompactLayoutInput.checked);
}
loadChatSettings();
const privacyLastSeenSelect = $("#privacy-last-seen");
const privacyWhoCanMessageSelect = $("#privacy-who-can-message");
const privacyMessageExpirySelect = $("#privacy-message-expiry");
const privacyOnlineSelect = $("#privacy-online");
const privacyReadReceiptsInput = $("#privacy-read-receipts");
const privacyGroupAddSelect = $("#privacy-group-add");
const privacyHidePreviewInput = $("#privacy-hide-preview");
const privacyStatusSelect = $("#privacy-status");
const privacyProfilePhotoSelect = $("#privacy-profile-photo");
const privacyAboutSelect = $("#privacy-about");
const privacyLinksSelect = $("#privacy-links");
const linksExclusionsArea = $("#links-exclusions-area");
const linksExclusionsList = $("#links-exclusions-list");
const saveLinksExclusionsButton = $("#save-links-exclusions");
const profilePhotoExclusionsArea = $("#profile-photo-exclusions-area");
const profilePhotoExclusionsList = $("#profile-photo-exclusions-list");
const saveProfilePhotoExclusionsButton = $("#save-profile-photo-exclusions");
const aboutExclusionsArea = $("#about-exclusions-area");
const aboutExclusionsList = $("#about-exclusions-list");
const privacyContactPicker = $("#privacy-contact-picker");
const privacyContactPickerList = $("#privacy-contact-picker-list");
const privacyContactPickerTitle = $("#privacy-contact-picker-title");
const savePrivacyContactPickerButton = $("#save-privacy-contact-picker");
const closePrivacyContactPickerButton = $("#close-privacy-contact-picker");
let activePrivacyPicker = null;
const privacySaveInProgress = new Set();
const saveAboutExclusionsButton = $("#save-about-exclusions");
const settingsAboutInput = $("#settings-about");
let profileSavedName = null;
let profileSavedAbout = null;
let profileNameSaveInProgress = false;
let profileAboutSaveInProgress = false;
function updateProfileSaveButton() {
  const nameButton = $("#save-profile-name");
  const aboutButton = $("#save-profile-about");
  if (nameButton) nameButton.disabled = profileNameSaveInProgress || profileSavedName === null || displayNameInput.value.trim() === profileSavedName;
  if (aboutButton) aboutButton.disabled = profileAboutSaveInProgress || profileSavedAbout === null || settingsAboutInput.value.trim() === profileSavedAbout;
}
displayNameInput.addEventListener("input", updateProfileSaveButton);
const settingsAboutCount = $("#settings-about-count");
function updateSettingsAboutCount() {
  if (!settingsAboutCount) return;
  const count = settingsAboutInput.value.length;
  settingsAboutCount.textContent = document.documentElement.lang === "en"
    ? `${count} / 200 characters`
    : `${count} / 200 حرف`;
}
settingsAboutInput.addEventListener("input", () => {
  updateProfileSaveButton();
  updateSettingsAboutCount();
});
updateSettingsAboutCount();
updateProfileSaveButton();
const conversationInfoAbout = $("#conversation-info-about");
const conversationInfoLinksRow = $("#conversation-info-links-row");
const conversationInfoLinks = $("#conversation-info-links");
const conversationInfoLinksPanel = $("#conversation-info-links-panel");
const backConversationInfoLinks = $("#back-conversation-info-links");
let conversationInfoVisibility = null;
function restoreConversationInfo() { if (!conversationInfoVisibility) return; conversationInfoLinksPanel.hidden = true; conversationInfoVisibility.forEach(([el, hidden]) => { el.hidden = hidden; }); conversationInfoVisibility = null; }
conversationInfoLinksRow?.addEventListener("click", () => { const section = conversationInfoLinksRow.parentElement; if (!section || !backConversationInfoLinks) return; restoreConversationInfo(); conversationInfoVisibility = [...section.children].filter(el => el !== conversationInfoLinksPanel).map(el => [el, el.hidden]); conversationInfoVisibility.forEach(([el]) => { el.hidden = true; }); conversationInfoLinksPanel.hidden = false; backConversationInfoLinks.textContent = localStorage.getItem("mersal-language")==="en" ? "Back to chat info" : "رجوع إلى معلومات المحادثة"; backConversationInfoLinks.focus(); });
backConversationInfoLinks?.addEventListener("click", () => { restoreConversationInfo(); conversationInfoLinksRow.focus(); });
const conversationInfoPhoto = $("#conversation-info-photo");
const conversationInfoPhotoRow = $("#conversation-info-photo-row");
const individualConversationInfoList=$("#individual-conversation-info-list");
const groupConversationInfoList=$("#group-conversation-info-list");
const lastSeenExclusionsArea = $("#last-seen-exclusions-area");
const lastSeenExclusionsList = $("#last-seen-exclusions-list");
const saveLastSeenExclusionsButton = $("#save-last-seen-exclusions");
const groupAddExclusionsArea = $("#group-add-exclusions-area");
const groupAddExclusionsList = $("#group-add-exclusions-list");
const saveGroupAddExclusionsButton = $("#save-group-add-exclusions");
const statusExclusionsArea = $("#status-exclusions-area");
const statusExclusionsList = $("#status-exclusions-list");
const statusAudienceHelp = $("#status-audience-help");
const saveStatusExclusionsButton = $("#save-status-exclusions");
const blockedUsersList = $("#blocked-users-list");
let privacySettings = { last_seen_visibility:"contacts", online_visibility:"everyone", read_receipts_enabled:true, group_add_visibility:"everyone", status_visibility:"contacts", hide_notification_preview:false, profile_photo_visibility:"everyone", about_visibility:"everyone", links_visibility:"everyone" };
let privacySettingsLoaded = false;
let selectedStatusExclusions = new Set();
let storedStatusExclusions = new Set();
let selectedLastSeenExclusions = new Set();
let storedLastSeenExclusions = new Set();
let selectedGroupAddExclusions = new Set();
let storedGroupAddExclusions = new Set();
let selectedProfilePhotoExclusions = new Set();
let storedProfilePhotoExclusions = new Set();
let selectedAboutExclusions = new Set();
let storedAboutExclusions = new Set();
let selectedLinksExclusions = new Set();
let storedLinksExclusions = new Set();
let presenceDetails = new Map();
let presenceDataLoaded = false;
let presenceRefreshTimer = null;
const accountSettingsView = $("#account-settings-view");
const accountLogoutButton = $("#account-logout-button");
const deleteAccountButton = $("#delete-account-button");
const deleteAccountPanel = $("#delete-account-panel");
const closeDeleteAccountButton = $("#close-delete-account");
const cancelDeleteAccountButton = $("#cancel-delete-account");
const deleteAccountConfirmation = $("#delete-account-confirmation");
const confirmDeleteAccountButton = $("#confirm-delete-account");
const pushNotificationsButton = $("#enable-push-notifications");
const pushNotificationsHelp = $("#push-notifications-help");
let settingsReturnFocus = null;
const newChatButton=$("#new-chat-button"),newChatPanel=$("#new-chat-panel"),closeNewChatButton=$("#close-new-chat");
const privateChatView=$("#private-chat-view"),groupChatView=$("#group-chat-view"),groupNameInput=$("#group-name");
const mersalAIView=$("#mersal-ai-view"),mersalAIOpenButton=$("#mersal-ai-open"),mersalAIMessages=$("#mersal-ai-messages"),mersalAIForm=$("#mersal-ai-form"),mersalAIInput=$("#mersal-ai-input"),mersalAISend=$("#mersal-ai-send"),mersalAIStatus=$("#mersal-ai-status");
const newGroupDescriptionInput=$("#new-group-description"),newGroupPhotoInput=$("#new-group-photo-input"),newGroupPhotoPreview=$("#new-group-photo-preview"),newGroupPhotoChooseButton=$("#new-group-photo-choose"),newGroupPhotoRemoveButton=$("#new-group-photo-remove");
let selectedGroupCreationPhoto=null,newGroupPhotoPreviewUrl=null;
const groupPeopleSearch=$("#group-people-search"),groupPeopleList=$("#group-people-list"),createGroupButton=$("#create-group-button");
const newPrivateChatButton=$("#new-private-chat"),newGroupChatButton=$("#new-group-chat");
const selfChatButton=$("#self-chat-button");
const newBroadcastListButton=$("#new-broadcast-list");
const createChannelFromNewChatButton=$("#create-channel-from-new-chat");
const createCommunityFromNewChatButton=$("#create-community-from-new-chat");
const broadcastPanel=$("#broadcast-panel"),closeBroadcastPanelButton=$("#close-broadcast-panel");
const broadcastListsView=$("#broadcast-lists-view"),broadcastCreateView=$("#broadcast-create-view");
const broadcastLists=$("#broadcast-lists"),createBroadcastListButton=$("#create-broadcast-list");
const broadcastListNameInput=$("#broadcast-list-name"),broadcastPeopleSearch=$("#broadcast-people-search");
const broadcastPeopleList=$("#broadcast-people-list"),broadcastSelectedCount=$("#broadcast-selected-count");
const saveBroadcastListButton=$("#save-broadcast-list"),cancelBroadcastCreateButton=$("#cancel-broadcast-create");
let selectedBroadcastRecipients=new Set();
let editingBroadcastListId = null;
let broadcastListLoadSequence = 0;

let selectedGroupMembers=new Set(),newChatReturnFocus=null;
const peopleSearch = $("#people-search");
const peopleList = $("#people-list");
const conversationList = $("#conversation-list");
const notificationsToggle = $("#notifications-toggle");
const notificationsPanel = $("#notifications-panel");
const closeNotificationsButton = $("#close-notifications");
const notificationsList = $("#notifications-list");
const notificationCount = $("#notification-count");

function updateBottomTabAccessiblePositions(language = localStorage.getItem("mersal-language") || "ar") {
  const tabList = document.querySelector("#bottom-navigation");
  if (!tabList) return;
  const tabs = [...tabList.querySelectorAll(':scope > [role="tab"]')];
  const total = tabs.length;
  tabs.forEach((tab, index) => {
    const label = tab.querySelector(".bottom-nav-label")?.textContent?.trim() || tab.id.replace(/-tab$/, "");
    tab.setAttribute("aria-posinset", String(index + 1));
    tab.setAttribute("aria-setsize", String(total));
    // Keep the native tab role announcement without an extra description announcement.
    tab.removeAttribute("aria-description");
    tab.removeAttribute("aria-describedby");
    tab.removeAttribute("aria-roledescription");
    tab.removeAttribute("title");
    // The visible label is aria-hidden, so provide an explicit accessible name and position.
    tab.setAttribute("aria-label", `${label}، ${index + 1} من ${total}`);
    tab.removeAttribute("data-no-translate-aria-label");
  });
}
function setActiveBottomTab(tab) {
  if (!homeTabButton || !settingsTabButton || !statusTabButton || !toolsTabButton || !callsTabButton || !channelsTabButton || !communitiesTabButton || !postsTabButton) return;
  const selected = { home: homeTabButton, statuses: statusTabButton, posts: postsTabButton, calls: callsTabButton, channels: channelsTabButton, communities: communitiesTabButton, tools: toolsTabButton, settings: settingsTabButton };
  for (const [key, button] of Object.entries(selected)) {
    const active = key === tab;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  }
  // One source of truth for mutually exclusive social-tab visibility.
  document.body.classList.toggle("posts-open", tab === "posts");
  document.body.classList.toggle("channels-open", tab === "channels");
  document.body.classList.toggle("communities-open", tab === "communities");
  // Keep tab panels separate without adding redundant landmark announcements to the chat workspace.
  updateBottomTabAccessiblePositions();
}
bottomNavigation?.addEventListener("keydown", event => {
  const tabs = [...bottomNavigation.querySelectorAll('[role="tab"]:not([hidden])')];
  const current = tabs.indexOf(document.activeElement);
  if (current < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const rtl = getComputedStyle(bottomNavigation).direction === "rtl";
  let next = current;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = tabs.length - 1;
  else {
    const forward = (event.key === "ArrowRight") !== rtl;
    next = (current + (forward ? 1 : -1) + tabs.length) % tabs.length;
  }
  tabs[next]?.focus();
  tabs[next]?.click();
});
function closeHelpSupportForNavigation() {
  if (helpSupportPanel) helpSupportPanel.hidden = true;
  document.body.classList.remove("help-support-open");
  if (supportRealtimeChannel) supabase.removeChannel(supportRealtimeChannel);
  supportRealtimeChannel = null;
}
function closeNewChatForNavigation() {
  if (newChatPanel && !newChatPanel.hidden) closeNewChat();
}
function resetBroadcastPanel() {
  broadcastListLoadSequence++;
  broadcastPanel.hidden = true;
  broadcastPanel.classList.remove("from-new-chat");
  if (newChatPanel.hidden) setNewChatNavigationHidden(false);
  broadcastLists.replaceChildren();
  broadcastPeopleList.replaceChildren();
  selectedBroadcastRecipients.clear();
  editingBroadcastListId = null;
  saveBroadcastListButton.textContent = document.documentElement.lang === "en" ? "Save broadcast list" : "حفظ قائمة الرسائل الجماعية";
  broadcastListNameInput.value = "";
  broadcastPeopleSearch.value = "";
  broadcastListsView.hidden = false;
  broadcastCreateView.hidden = true;
  saveBroadcastListButton.disabled = false;
  broadcastReturnFocus = null;
}
function resetAccountScopedPanels() {
  if (settingsPanel) settingsPanel.hidden = true;
  if (deleteAccountPanel) deleteAccountPanel.hidden = true;
  if (statusView) statusView.hidden = true;
  if (toolsView) toolsView.hidden = true;
  if (callsView) callsView.hidden = true;
  if (statusComposerPanel) statusComposerPanel.hidden = true;
  if (statusViewerPanel) statusViewerPanel.hidden = true;
  if (messageSchedulePanel) messageSchedulePanel.hidden = true;
  if (scheduledMessagesPanel) scheduledMessagesPanel.hidden = true;
  if (conversationInfoPanel) conversationInfoPanel.hidden = true;
  if (notificationsPanel) notificationsPanel.hidden = true;
  if (privacyContactPicker) privacyContactPicker.hidden = true;
  if (helpSupportPanel) helpSupportPanel.hidden = true;
  if (newChatPanel) newChatPanel.hidden = true;
  if (groupInvitePreviewPanel) {
    groupInvitePreviewPanel.hidden = true;
    groupInvitePreviewPanel.setAttribute("aria-hidden", "true");
  }
  resetBroadcastPanel();
  mersalTools.closeTool(false);
  mersalChannels.close({ restoreFocus: false });
  mersalCommunities.close({ restoreFocus: false });
  mersalPosts.close({ restoreFocus: false, clearDraft: true });
  closeHelpSupportForNavigation();
  if (statusExpiryTimer) clearTimeout(statusExpiryTimer);
  statusExpiryTimer = null;
  activePrivacyPicker = null;
  pendingGroupInviteToken = null;
  pendingGroupInvitePreview = null;
  workspace.classList.remove("chat-open");
  document.body.classList.remove(
    "settings-open", "tools-open", "calls-open", "status-open",
    "channels-open", "communities-open", "posts-open",
    "help-support-open", "chat-fullscreen", "conversation-info-fullscreen",
    "group-invite-preview-open"
  );
}
function returnToHomeTab() {
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  if (settingsPanel && !settingsPanel.hidden) {
    settingsPanel.hidden = true;
    document.body.classList.remove("settings-open");
  }
  statusView.hidden = true;
  document.body.classList.remove("status-open");
  if (toolsView) toolsView.hidden = true;
  document.body.classList.remove("tools-open");
  if (callsView) callsView.hidden = true;
  document.body.classList.remove("calls-open");
  setActiveBottomTab("home");
  if (document.body.classList.contains("chat-fullscreen")) backToChatsButton.click();
  homeTabButton.focus();
}
async function openChannelsTab() {
  if (!currentUser) return;
  mersalTools.closeTool(false);
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  if (settingsPanel && !settingsPanel.hidden) { settingsPanel.hidden = true; document.body.classList.remove("settings-open"); }
  if (toolsView) toolsView.hidden = true;
  if (callsView) callsView.hidden = true;
  statusView.hidden = true;
  document.body.classList.remove("tools-open", "calls-open", "status-open");
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  if (document.body.classList.contains("chat-fullscreen")) backToChatsButton.click();
  setActiveBottomTab("channels");
  await ensureMersalChannels();
  if (currentUser && channelsTabButton.getAttribute("aria-selected") === "true") mersalChannels.open(channelsTabButton);
}
async function openPostsTab() {
  if (!currentUser) return;
  mersalTools.closeTool(false);
  mersalChannels.close({ restoreFocus: false });
  mersalCommunities.close({ restoreFocus: false });
  if (settingsPanel && !settingsPanel.hidden) { settingsPanel.hidden = true; document.body.classList.remove("settings-open"); }
  if (toolsView) toolsView.hidden = true;
  if (callsView) callsView.hidden = true;
  statusView.hidden = true;
  document.body.classList.remove("tools-open", "calls-open", "status-open");
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  if (document.body.classList.contains("chat-fullscreen")) backToChatsButton.click();
  setActiveBottomTab("posts");
  await ensureMersalPosts();
  if (currentUser && postsTabButton.getAttribute("aria-selected") === "true") await mersalPosts.open(postsTabButton);
}
async function openCommunitiesTab() {
  if (!currentUser) return;
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  if (settingsPanel && !settingsPanel.hidden) { settingsPanel.hidden = true; document.body.classList.remove("settings-open"); }
  if (toolsView) toolsView.hidden = true;
  if (callsView) callsView.hidden = true;
  statusView.hidden = true;
  document.body.classList.remove("tools-open", "calls-open", "status-open");
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  if (document.body.classList.contains("chat-fullscreen")) backToChatsButton.click();
  setActiveBottomTab("communities");
  await ensureMersalCommunities();
  if (currentUser && communitiesTabButton.getAttribute("aria-selected") === "true") mersalCommunities.open(communitiesTabButton);
}
function openCallsTab() {
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  if (!currentUser) return;
  if (settingsPanel && !settingsPanel.hidden) { settingsPanel.hidden = true; document.body.classList.remove("settings-open"); }
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  statusView.hidden = true;
  document.body.classList.remove("status-open");
  if (toolsView) toolsView.hidden = true;
  document.body.classList.remove("tools-open");
  if (document.body.classList.contains("chat-fullscreen") && backToChatsButton) backToChatsButton.click();
  callsView.hidden = false;
  document.body.classList.add("calls-open");
  setActiveBottomTab("calls");
  renderCallsList();
  void loadCallHistory().catch(error => announce("تعذر تجهيز سجل المكالمات: " + (error.message || "حاول مرة أخرى."), "error"));
  callsSearchInput?.focus();
}
function openToolsTab() {
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  if (!currentUser) return;
  if (callsView) callsView.hidden = true;
  document.body.classList.remove("calls-open");
  if (settingsPanel && !settingsPanel.hidden) {
    settingsPanel.hidden = true;
    document.body.classList.remove("settings-open");
  }
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  statusView.hidden = true;
  document.body.classList.remove("status-open");
  if (document.body.classList.contains("chat-fullscreen") && backToChatsButton) backToChatsButton.click();
  toolsView.hidden = false;
  document.body.classList.add("tools-open");
  setActiveBottomTab("tools");
  document.querySelector("#tools-title")?.focus();
  void ensureMersalTools();
}

function openStatusTab() {
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  if (!currentUser) return;
  if (settingsPanel && !settingsPanel.hidden) {
    settingsPanel.hidden = true;
    document.body.classList.remove("settings-open");
  }
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  if (toolsView) toolsView.hidden = true;
  document.body.classList.remove("tools-open");
  if (callsView) callsView.hidden = true;
  document.body.classList.remove("calls-open");
  if (document.body.classList.contains("chat-fullscreen")) backToChatsButton.click();
  statusView.hidden = false;
  document.body.classList.add("status-open");
  setActiveBottomTab("statuses");
  void loadStatuses().catch(error => announce("تعذر تحميل الحالات: " + error.message, "error"));
}

const markAllReadButton = $("#mark-all-read");
const chatEmpty = $("#chat-empty");
const chatView = $("#chat-view");
const backToChatsButton = $("#back-to-chats");
const conversationInfoPanel = $("#conversation-info");
const closeConversationInfoButton = $("#close-conversation-info");
const conversationInfoName = $("#conversation-info-name");
const conversationInfoUsernameRow = $("#conversation-info-username-row");
const conversationInfoUsername = $("#conversation-info-username");
const chatPartnerName = $("#chat-partner-name");
const chatPartnerAccessible = $("#chat-partner-accessible");
const chatPartnerPresence = $("#chat-partner-presence");
let activePartnerLastSeenAt = null;
let activeGroupMemberCount = null;
let lastSeenHeartbeat = null;
const conversationInfoStatus = $("#conversation-info-status");
const conversationInfoCreated = $("#conversation-info-created");
const conversationInfoCreatedRow = $("#group-conversation-created-row");
const conversationInfoJoined = $("#conversation-info-joined");
const conversationInfoCount = $("#conversation-info-count");
const conversationInfoNameLabel = $("#conversation-info-name-label");
const conversationInfoNameRow = $("#conversation-info-name-card");
const conversationInfoNameValueRow = $("#conversation-info-name-row");
const conversationInfoStatusRow = $("#conversation-info-status-row");
const conversationInfoExportButton = $("#conversation-info-export");
const conversationInfoMuteButton = $("#conversation-info-mute");
const conversationMessageExpirySelect = $("#conversation-message-expiry");
const saveConversationMessageExpiryButton = $("#save-conversation-message-expiry");
const conversationMessageExpiryHelp = $("#conversation-message-expiry-help");
const conversationExpiryCustomFields = $("#conversation-expiry-custom-fields");
const conversationExpiryCustomAmount = $("#conversation-expiry-custom-amount");
const conversationExpiryCustomUnit = $("#conversation-expiry-custom-unit");
const toggleCustomConversationExpiryButton = $("#toggle-custom-conversation-expiry");
let conversationExpiryCustomMode = false;
const openConversationExpirySettingsButton = $("#open-conversation-expiry-settings");
const conversationExpirySettingsPanel = $("#conversation-expiry-settings-panel");
const backConversationExpirySettingsButton = $("#back-conversation-expiry-settings");
let conversationMessageExpirySaved = "inherit";
let conversationMessageExpirySaving = false;
function parseConversationExpiryCustom(value) {
  const match = /^custom_(hours|days)_([1-9][0-9]{0,3})$/.exec(String(value || ""));
  return match ? { unit: match[1], amount: Number(match[2]) } : null;
}
function selectedConversationExpiryValue() {
  if (!conversationExpiryCustomMode) return conversationMessageExpirySelect?.value || "inherit";
  const amount = Number(conversationExpiryCustomAmount?.value);
  const unit = conversationExpiryCustomUnit?.value;
  const max = unit === "hours" ? 8760 : 365;
  if (!Number.isInteger(amount) || amount < 1 || amount > max || !["hours","days"].includes(unit)) return null;
  return "custom_" + unit + "_" + amount;
}
function updateConversationMessageExpirySaveButton() {
  const value = selectedConversationExpiryValue();
  if (saveConversationMessageExpiryButton) saveConversationMessageExpiryButton.disabled =
    conversationMessageExpirySaving || !activeConversation || !value || value === conversationMessageExpirySaved;
  if (conversationExpiryCustomFields) conversationExpiryCustomFields.hidden = !conversationExpiryCustomMode;
  if (conversationMessageExpirySelect) conversationMessageExpirySelect.hidden = conversationExpiryCustomMode;
  if (toggleCustomConversationExpiryButton) {
    toggleCustomConversationExpiryButton.textContent = conversationExpiryCustomMode
      ? (document.documentElement.lang === "en" ? "Choose a preset duration" : "اختيار مدة جاهزة")
      : (document.documentElement.lang === "en" ? "Customize" : "تخصيص");
    toggleCustomConversationExpiryButton.setAttribute("aria-expanded", String(conversationExpiryCustomMode));
  }
  if (conversationExpiryCustomAmount) conversationExpiryCustomAmount.max = conversationExpiryCustomUnit?.value === "hours" ? "8760" : "365";
}
function conversationExpiryLabel(value) {
  const english = document.documentElement.lang === "en";
  const custom = parseConversationExpiryCustom(value);
  if (custom) return english
    ? "After " + custom.amount + " " + (custom.unit === "hours" ? (custom.amount === 1 ? "hour" : "hours") : (custom.amount === 1 ? "day" : "days"))
    : "بعد " + (custom.unit === "hours"
      ? (custom.amount === 1 ? "ساعة" : custom.amount === 2 ? "ساعتين" : custom.amount <= 10 ? custom.amount + " ساعات" : custom.amount + " ساعة")
      : (custom.amount === 1 ? "يوم" : custom.amount === 2 ? "يومين" : custom.amount <= 10 ? custom.amount + " أيام" : custom.amount + " يومًا"));
  const labels = english
    ? {inherit:"Use general privacy setting",off:"Off", "24_hours":"After 24 hours","7_days":"After 7 days","30_days":"After 30 days"}
    : {inherit:"استخدام إعداد الخصوصية العام",off:"إيقاف","24_hours":"بعد 24 ساعة","7_days":"بعد 7 أيام","30_days":"بعد 30 يومًا"};
  return labels[value] || labels.inherit;
}
function syncConversationExpiryLanguage() {
  const english = document.documentElement.lang === "en";
  const label = document.querySelector('label[for="conversation-message-expiry"]');
  const amountLabel = document.querySelector('label[for="conversation-expiry-custom-amount"]');
  const unitLabel = document.querySelector('label[for="conversation-expiry-custom-unit"]');
  if (label) label.textContent = english ? "Disappearing message duration" : "مدة اختفاء الرسائل";
  if (amountLabel) amountLabel.textContent = english ? "Custom duration" : "المدة المخصصة";
  if (unitLabel) unitLabel.textContent = english ? "Duration unit" : "وحدة المدة";
  const customHelp = $("#conversation-expiry-custom-help");
  if (customHelp) customHelp.textContent = english
    ? "Choose a number of hours or days. Maximum: 8,760 hours or 365 days."
    : "يمكنك اختيار عدد الساعات أو الأيام. الحد الأقصى 8760 ساعة أو 365 يومًا.";
  if (conversationExpirySettingsPanel) conversationExpirySettingsPanel.setAttribute("aria-label", english ? "Disappearing messages" : "الرسائل ذاتية الاختفاء");
  if (openConversationExpirySettingsButton) openConversationExpirySettingsButton.textContent = english ? "Disappearing messages" : "الرسائل ذاتية الاختفاء";
  if (backConversationExpirySettingsButton) backConversationExpirySettingsButton.textContent = english ? "Back to conversation info" : "رجوع إلى معلومات المحادثة";
  if (conversationMessageExpirySelect) {
    const labels = english
      ? {inherit:"Use general privacy setting",off:"Off","24_hours":"After 24 hours","7_days":"After 7 days","30_days":"After 30 days"}
      : {inherit:"استخدام إعداد الخصوصية العام",off:"إيقاف","24_hours":"بعد 24 ساعة","7_days":"بعد 7 أيام","30_days":"بعد 30 يومًا"};
    for (const option of conversationMessageExpirySelect.options) option.textContent = labels[option.value] || option.textContent;
  }
  if (conversationExpiryCustomUnit) {
    const options = english ? ["Hours","Days"] : ["ساعات","أيام"];
    [...conversationExpiryCustomUnit.options].forEach((option,index) => option.textContent = options[index]);
  }
  if (saveConversationMessageExpiryButton) saveConversationMessageExpiryButton.textContent = english ? "Save for everyone" : "حفظ الإعداد للطرفين";
  if (toggleCustomConversationExpiryButton) toggleCustomConversationExpiryButton.textContent = conversationExpiryCustomMode
    ? (english ? "Choose a preset duration" : "اختيار مدة جاهزة")
    : (english ? "Customize" : "تخصيص");
}
openConversationExpirySettingsButton?.addEventListener("click", () => {
  if (conversationExpirySettingsPanel) conversationExpirySettingsPanel.hidden = false;
  syncConversationExpiryLanguage();
  backConversationExpirySettingsButton?.focus();
});
backConversationExpirySettingsButton?.addEventListener("click", () => {
  if (conversationExpirySettingsPanel) conversationExpirySettingsPanel.hidden = true;
  openConversationExpirySettingsButton?.focus();
});
toggleCustomConversationExpiryButton?.addEventListener("click", () => {
  conversationExpiryCustomMode = !conversationExpiryCustomMode;
  updateConversationMessageExpirySaveButton();
  if (conversationExpiryCustomMode) conversationExpiryCustomAmount?.focus();
});
conversationMessageExpirySelect?.addEventListener("change", () => {
  conversationExpiryCustomMode = false;
  updateConversationMessageExpirySaveButton();
});
conversationExpiryCustomAmount?.addEventListener("input", updateConversationMessageExpirySaveButton);
conversationExpiryCustomUnit?.addEventListener("change", updateConversationMessageExpirySaveButton);
saveConversationMessageExpiryButton?.addEventListener("click", async () => {
  const conversationId = activeConversation?.id;
  const selectedValue = selectedConversationExpiryValue();
  if (!conversationId || !selectedValue) {
    if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent = document.documentElement.lang === "en"
      ? "Enter a valid duration within the allowed limit." : "أدخل مدة صحيحة ضمن الحد المسموح.";
    return;
  }
  conversationMessageExpirySaving = true;
  updateConversationMessageExpirySaveButton();
  if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent = "";
  try {
    const { data, error } = await supabase.from("conversations")
      .update({ message_expiry: selectedValue })
      .eq("id", conversationId)
      .select("message_expiry").single();
    if (error) throw error;
    if (activeConversation?.id !== conversationId) return;
    conversationMessageExpirySaved = data?.message_expiry || selectedValue;
    activeConversation.message_expiry = conversationMessageExpirySaved;
    const custom = parseConversationExpiryCustom(conversationMessageExpirySaved);
    conversationExpiryCustomMode = Boolean(custom);
    if (conversationMessageExpirySelect) conversationMessageExpirySelect.value = custom ? "inherit" : conversationMessageExpirySaved;
    if (custom) {
      if (conversationExpiryCustomAmount) conversationExpiryCustomAmount.value = String(custom.amount);
      if (conversationExpiryCustomUnit) conversationExpiryCustomUnit.value = custom.unit;
    }
    if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent =
      (document.documentElement.lang === "en" ? "Saved for everyone in this conversation: " : "تم الحفظ للطرفين في هذه المحادثة: ") +
      conversationExpiryLabel(conversationMessageExpirySaved) + ".";
    announce(document.documentElement.lang === "en" ? "Disappearing message setting saved." : "تم حفظ إعداد الرسائل ذاتية الاختفاء.");
    await loadMessages();
  } catch (error) {
    if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent =
      (document.documentElement.lang === "en" ? "Could not save: " : "تعذر الحفظ: ") + (error.message || "حاول مرة أخرى.");
    announce((document.documentElement.lang === "en" ? "Could not save disappearing message setting: " : "تعذر حفظ إعداد الرسائل ذاتية الاختفاء: ") + (error.message || ""), "error");
  } finally {
    conversationMessageExpirySaving = false;
    updateConversationMessageExpirySaveButton();
  }
});
const conversationInfoClearButton = $("#conversation-info-clear");
const blockPersonButton = $("#block-person-button");
const conversationDeleteButton = $("#conversation-delete-button");
const groupAddMembersButton = $("#group-add-members-button");
const groupAddPanel = $("#group-add-panel");
const closeGroupAddButton = $("#close-group-add");
const groupAdminTools = $("#group-admin-tools");
const groupRenameInput = $("#group-rename-input");
const groupRenameSaveButton = $("#group-rename-save");
const groupDescriptionInput=$("#group-description-input"),groupDescriptionSaveButton=$("#group-description-save");
const groupPhotoInput=$("#group-photo-input"),groupPhotoPreview=$("#group-photo-preview"),groupPhotoChooseButton=$("#group-photo-choose"),groupPhotoRemoveButton=$("#group-photo-remove"),groupPhotoSaveButton=$("#group-photo-save");
const conversationInfoNameCard=$("#conversation-info-name-card");
const groupInfoPhotoRow=$("#group-info-photo-row"),groupInfoPhoto=$("#group-info-photo"),groupInfoPhotoPlaceholder=$("#group-info-photo-placeholder"),groupInfoName=$("#group-info-name"),groupInfoDescriptionRow=$("#group-info-description-row"),groupInfoDescription=$("#group-info-description");
const groupInviteUrl=$("#group-invite-url"),groupInviteShareButton=$("#group-invite-share"),groupInviteShareCard=$("#group-invite-share-card"),groupInviteShareHelp=$("#group-invite-share-help"),groupInviteResetButton=$("#group-invite-reset"),groupMemberCountLabel=$("#group-member-count");
const groupInviteTokenCache=new Map();
const groupInviteRequests=new Map();
let pendingGroupInviteInProgress=false;
let groupDescriptionSavedValue=null,groupDescriptionSaveInProgress=false,selectedGroupPhotoFile=null,groupPhotoSavedPath=null,groupPhotoRemoveRequested=false,groupPhotoSaveInProgress=false,groupPhotoPreviewObjectUrl=null;
const groupPhotoUrlCache=new Map();
const groupSettingsOpenButton = $("#group-settings-open");
const groupMoreOptionsOpenButton=$("#group-more-options-open");
const groupMoreOptionsPanel=$("#group-more-options-panel");
const groupMoreOptionsCloseButton=$("#group-more-options-close");
let groupMoreOptionsReturnFocus=null;
const groupSettingsPanel = $("#group-settings-panel");
// Keep this dialog at the document root so fixed positioning always covers the full viewport.
if (groupSettingsPanel && groupSettingsPanel.parentElement !== document.body) document.body.append(groupSettingsPanel);
const groupSettingsCloseButton = $("#group-settings-close");
const groupSettingsSendSelect = $("#group-settings-send");
const groupSettingsAddSelect = $("#group-settings-add");
const groupSettingsSaveButton = $("#group-settings-save");
const groupSettingsPermissionsSection = $("#group-settings-permissions");
const groupSettingsInfoSection = $("#group-settings-info");
const groupSettingsApprovalCheckbox = $("#group-settings-approval");
const groupSettingsStatusEnabledCheckbox = $("#group-settings-status-enabled");
const groupSettingsStatusPostingSelect = $("#group-settings-status-posting");
const groupInfoStatusPublishButton = $("#group-info-status-publish");
let groupStatusPublishingAllowed = false;
const groupJoinRequestsSection = $("#group-join-requests-section");
const groupJoinRequestsList = $("#group-join-requests-list");
const groupJoinRequestsStatus = $("#group-join-requests-status");
const groupJoinRequestsRefreshButton = $("#group-join-requests-refresh");
const groupSettingsContent = groupSettingsPanel?.querySelector(".group-settings-content");
const groupSettingsMemberManagement = document.createElement("section");
groupSettingsMemberManagement.className = "group-settings-section group-settings-member-management";
groupSettingsMemberManagement.setAttribute("aria-labelledby", "group-settings-member-title");
groupSettingsMemberManagement.hidden = true;
const groupSettingsMemberTitle = document.createElement("h3");
groupSettingsMemberTitle.id = "group-settings-member-title";
groupSettingsMemberTitle.tabIndex = -1;
groupSettingsMemberTitle.textContent = "إدارة عضو في المجموعة";
const groupSettingsMemberName = document.createElement("p");
groupSettingsMemberName.className = "group-member-options-name";
groupSettingsMemberName.setAttribute("data-no-translate", "");
const groupSettingsMemberRole = document.createElement("p");
groupSettingsMemberRole.className = "group-member-options-role";
const groupSettingsMemberActions = document.createElement("div");
groupSettingsMemberActions.className = "group-member-options-actions";
const groupSettingsMemberBackButton = safeText("button", "quiet-button", "رجوع إلى إعدادات المجموعة");
groupSettingsMemberBackButton.type = "button";
groupSettingsMemberManagement.append(groupSettingsMemberTitle, groupSettingsMemberName, groupSettingsMemberRole, groupSettingsMemberActions, groupSettingsMemberBackButton);
groupSettingsContent?.append(groupSettingsMemberManagement);
const groupInvitePreviewPanel = $("#group-invite-preview-panel");
const groupInvitePreviewCancelButton = $("#group-invite-preview-cancel");
const groupInvitePreviewJoinButton = $("#group-invite-preview-join");
const groupInvitePreviewAvatar = $("#group-invite-preview-avatar");
const groupInvitePreviewName = $("#group-invite-preview-name");
const groupInvitePreviewDescription = $("#group-invite-preview-description");
const groupInvitePreviewCount = $("#group-invite-preview-count");
const groupInvitePreviewStatus = $("#group-invite-preview-status");
let pendingGroupInviteToken = null;
let pendingGroupInvitePreview = null;
let groupSettingsSnapshot = null;
let groupSettingsSaving = false;
let groupSettingsReturnFocus = null;

const groupAddSearch = $("#group-add-search");
const groupAddPeople = $("#group-add-people");
const groupAddSelectedButton = $("#group-add-selected");
const groupMemberList = $("#group-member-list");
const groupSettingsAddMembers = document.createElement("section");
groupSettingsAddMembers.className = "group-settings-section group-settings-add-members";
groupSettingsAddMembers.setAttribute("aria-labelledby", "group-settings-add-members-title");
groupSettingsAddMembers.hidden = true;
const groupSettingsAddMembersTitle = document.createElement("h3");
groupSettingsAddMembersTitle.id = "group-settings-add-members-title";
groupSettingsAddMembersTitle.tabIndex = -1;
groupSettingsAddMembersTitle.textContent = "إضافة أعضاء للمجموعة";
closeGroupAddButton.textContent = "رجوع إلى إعدادات المجموعة";
groupSettingsAddMembers.append(groupSettingsAddMembersTitle, groupAddSearch, groupAddPeople, groupAddSelectedButton, closeGroupAddButton);
groupSettingsContent?.append(groupSettingsAddMembers);
groupAddPanel.hidden = true;
groupSettingsAddMembers.addEventListener("keydown", event => { if (event.key === "Escape") closeGroupAddPanel(); });
const groupMemberOptionsPanel = $("#group-member-options-panel");
const closeGroupMemberOptionsButton = $("#close-group-member-options");
const groupMemberOptionsName = $("#group-member-options-name");
const groupMemberOptionsRole = $("#group-member-options-role");
const groupMemberOptionsActions = $("#group-member-options-actions");
let groupMemberOptionsReturnFocus = null;
const groupLeaveButton = $("#group-leave");
const groupDeleteEveryoneButton = $("#group-delete-everyone");
const voiceCallButton = $("#voice-call-button");
const videoCallButton = $("#video-call-button");
const voiceCallPanel = $("#voice-call-panel");
const voiceCallStatus = $("#voice-call-status");
const voiceCallParticipants = $("#voice-call-participants");
const voiceCallAudio = $("#voice-call-audio");
const voiceCallAcceptButton = $("#voice-call-accept");
const voiceCallRejectButton = $("#voice-call-reject");
const voiceCallMuteButton = $("#voice-call-mute");
const voiceCallEndButton = $("#voice-call-end");
const voiceCallEnableAudioButton = $("#voice-call-enable-audio");
const voiceCallCameraButton = $("#voice-call-camera");
const voiceCallVideoGrid = $("#voice-call-video-grid");
const voiceCallLocalVideo = $("#voice-call-local-video");
const voiceCallRemoteVideos = $("#voice-call-remote-videos");
const callChannels = new Map();
let activeCall = null;
let activeGroupMemberIds = new Set();
let selectedAdditionalMembers = new Set();
const conversationSearchArea = $("#conversation-search-area");
const conversationSearchInput = $("#conversation-search-input");
const conversationSearchStatus = $("#conversation-search-status");
const conversationSearchResults = $("#conversation-search-results");
const messagesList = $("#messages");
const pinnedMessageBanner = document.createElement("section");
pinnedMessageBanner.className = "pinned-message-banner";
pinnedMessageBanner.hidden = true;
pinnedMessageBanner.setAttribute("aria-label", "الرسالة المثبتة في هذه المحادثة");
const pinnedMessageButton = document.createElement("button");
pinnedMessageButton.type = "button";
pinnedMessageButton.className = "pinned-message-button";
pinnedMessageButton.addEventListener("click", async () => {
  const conversationId = activeConversation?.id;
  const messageId = pinnedMessageBanner.dataset.messageId;
  if (!conversationId || !messageId) return;
  let target = [...messagesList.querySelectorAll("[data-message-id]")].find(node => node.dataset.messageId === messageId);
  if (!target) {
    const { data, error } = await supabase.from("messages")
      .select("id,conversation_id,sender_id,body,created_at,edited_at,is_deleted,view_once,expires_at,allow_forwarding")
      .eq("id", messageId).eq("conversation_id", conversationId).maybeSingle();
    if (activeConversation?.id !== conversationId) return;
    if (error || !data || data.is_deleted) {
      announce("تعذر فتح الرسالة المثبتة.", "error");
      return;
    }
    appendMessage(data);
    target = [...messagesList.querySelectorAll("[data-message-id]")].find(node => node.dataset.messageId === messageId);
    if (target) messagesList.insertBefore(target, messagesList.firstChild);
  }
  if (target) {
    target.tabIndex = -1;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus({ preventScroll: true });
  }
});
pinnedMessageBanner.append(pinnedMessageButton);
if (messagesList?.parentElement) messagesList.parentElement.insertBefore(pinnedMessageBanner, messagesList);
const messageForm = $("#message-form");
const messageInput = $("#message-input");
const sendButton = $("#send-button");
const attachButton = $("#attach-button");
const scheduledMessagesButton = $("#scheduled-messages-button");
const scheduledMessagesPanel = $("#scheduled-messages-panel");
const closeScheduledMessagesButton = $("#close-scheduled-messages");
const scheduledMessagesList = $("#scheduled-messages-list");
const messageSchedulePanel = $("#message-schedule-panel");
const closeMessageScheduleButton = $("#close-message-schedule");
const messageScheduleTimeInput = $("#message-schedule-time");
const messageSchedulePreview = $("#message-schedule-preview");
const confirmMessageScheduleButton = $("#confirm-message-schedule");
const messageScheduleHelp = $("#message-schedule-help");
const attachmentChooser = $("#attachment-chooser");
const closeAttachmentChooserButton = $("#close-attachment-chooser");
const imageFileInput = $("#image-file-input");
const videoFileInput = $("#video-file-input");
const documentFileInput = $("#document-file-input");
const viewOnceAttachmentInput = $("#view-once-attachment");
const createPollFromAttachmentsButton = $("#create-poll-from-attachments");
const openStickerPickerButton = $("#open-sticker-picker");
const stickerPickerPanel = $("#sticker-picker-panel");
const closeStickerPickerButton = $("#close-sticker-picker");
const stickerGrid = $("#sticker-grid");
function renderStickerPicker() {
  if (!stickerGrid) return;
  const english = document.documentElement.lang === "en";
  stickerGrid.replaceChildren();
  for (const sticker of MERSAL_STICKERS) {
    const button = safeText("button", "sticker-choice", sticker.emoji);
    button.type = "button";
    button.setAttribute("aria-label", (english ? "Send " : "إرسال ملصق ") + (english ? sticker.english + " sticker" : sticker.name));
    button.addEventListener("click", () => {
      if (!activeConversation || isPrivateConversationBlocked()) {
        announce(english ? "You cannot send a sticker in this chat." : "لا يمكنك إرسال ملصق في هذه المحادثة.", "error");
        return;
      }
      messageInput.value = "MERSAL_STICKER:" + sticker.emoji;
      stickerPickerPanel.hidden = true;
      attachmentChooser.hidden = true;
      messageForm.requestSubmit();
    });
    stickerGrid.append(button);
  }
}
function openStickerPicker() {
  if (!activeConversation || isPrivateConversationBlocked()) return;
  attachmentChooser.hidden = true;
  stickerPickerPanel.hidden = false;
  renderStickerPicker();
  $("#sticker-picker-title").focus();
}
function closeStickerPicker() {
  stickerPickerPanel.hidden = true;
  if (attachmentChooser && !attachmentChooser.hidden) closeAttachmentChooserButton.focus();
  else attachButton?.focus();
}
openStickerPickerButton?.addEventListener("click", openStickerPicker);
closeStickerPickerButton?.addEventListener("click", closeStickerPicker);
stickerPickerPanel?.addEventListener("click", event => {
  if (event.target === stickerPickerPanel) closeStickerPicker();
});
stickerPickerPanel?.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); closeStickerPicker(); return; }
  if (event.key !== "Tab") return;
  const focusable = [...stickerPickerPanel.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.hidden && element.getClientRects().length);
  if (!focusable.length) { event.preventDefault(); $("#sticker-picker-title").focus(); return; }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});
const stickerLanguageObserver = new MutationObserver(records => {
  if (records.some(record => record.attributeName === "lang") && !stickerPickerPanel.hidden) renderStickerPicker();
});
stickerLanguageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
const pollComposerPanel = $("#poll-composer-panel");
const pollComposerForm = $("#poll-composer-form");
const pollComposerQuestion = $("#poll-question-input");
const pollComposerOptions = $("#poll-options-editor");
const pollComposerAddOption = $("#poll-add-option-button");
const pollComposerRemoveOption = $("#poll-remove-option-button");
const pollComposerCreateButton = $("#poll-create-button");
let pollComposerOptionCount = 2;
const attachmentViewer = document.createElement("section");
attachmentViewer.className = "attachment-viewer";
attachmentViewer.hidden = true;
attachmentViewer.setAttribute("role", "dialog");
attachmentViewer.setAttribute("aria-modal", "true");
attachmentViewer.setAttribute("aria-label", "عرض المرفق داخل المحادثة");
const attachmentViewerClose = safeText("button", "quiet-button attachment-viewer-close", "إغلاق العرض");
attachmentViewerClose.type = "button";
const attachmentViewerContent = document.createElement("div");
attachmentViewerContent.className = "attachment-viewer-content";
attachmentViewer.append(attachmentViewerClose, attachmentViewerContent);
document.body.append(attachmentViewer);
let attachmentViewerReturnFocus = null;
function trapDialogTabKey(event, dialog) {
  if (event.key !== "Tab") return;
  const focusable = [...dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length);
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}
function keepDialogFocusInside(dialog, event) {
  if (event.key !== "Tab") return;
  const focusable = [...dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length);
  if (!focusable.length) {
    event.preventDefault();
    if (!dialog.hasAttribute("tabindex")) dialog.setAttribute("tabindex", "-1");
    dialog.focus();
    return;
  }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
    event.preventDefault(); first.focus();
  }
}
function getTopModalDialog() {
  const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
    .filter(dialog => !dialog.hidden && dialog.getClientRects().length);
  if (!dialogs.length) return null;
  const stackingOrder = dialog => {
    let order = 0;
    for (let element = dialog; element && element !== document.documentElement; element = element.parentElement) {
      const value = Number.parseInt(getComputedStyle(element).zIndex, 10);
      if (Number.isFinite(value)) order = Math.max(order, value);
    }
    return order;
  };
  return dialogs.reduce((top, dialog) =>
    stackingOrder(dialog) >= stackingOrder(top) ? dialog : top
  );
}
document.addEventListener("keydown", event => {
  if (event.key !== "Tab") return;
  const activeDialog = getTopModalDialog();
  if (activeDialog) keepDialogFocusInside(activeDialog, event);
}, true);
document.addEventListener("focusin", event => {
  const activeDialog = getTopModalDialog();
  if (!activeDialog || activeDialog.contains(event.target)) return;
  const focusable = [...activeDialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length);
  (focusable[0] || activeDialog).focus();
}, true);
function closeAttachmentViewer() {
  attachmentViewer.hidden = true;
  attachmentViewerContent.replaceChildren();
  if (attachmentViewerReturnFocus?.isConnected) attachmentViewerReturnFocus.focus();
}

function createInlineVideoPlayer(media, label) {
  const player = document.createElement("div");
  player.className = "inline-video-player";
  media.controls = false;
  media.playsInline = true;
  media.preload = "metadata";
  media.disablePictureInPicture = true;
  media.disableRemotePlayback = true;
  media.setAttribute("playsinline", "");
  media.setAttribute("webkit-playsinline", "");
  media.setAttribute("controlslist", "nodownload noremoteplayback nofullscreen");
  media.setAttribute("aria-label", label);
  media.classList.add("inline-video-media");

  const controls = document.createElement("div");
  controls.className = "inline-video-controls";
  const rewind = safeText("button", "inline-video-action", "ترجيع 10 ثوانٍ");
  rewind.type = "button";
  rewind.setAttribute("aria-label", "ترجيع 10 ثوانٍ في " + label);
  const play = safeText("button", "inline-video-action", "تشغيل");
  play.type = "button";
  play.setAttribute("aria-label", "تشغيل " + label);
  const forward = safeText("button", "inline-video-action", "تقديم 10 ثوانٍ");
  forward.type = "button";
  forward.setAttribute("aria-label", "تقديم 10 ثوانٍ في " + label);
  const seek = document.createElement("input");
  seek.type = "range";
  seek.min = "0";
  seek.max = "0";
  seek.step = "0.1";
  seek.value = "0";
  seek.className = "inline-video-seek";
  seek.setAttribute("aria-label", "موضع التشغيل في " + label);
  const time = safeText("span", "inline-video-time", "0:00 / 0:00");
  time.setAttribute("aria-live", "off");

  const formatTime = value => {
    if (!Number.isFinite(value) || value < 0) value = 0;
    const seconds = Math.floor(value);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  const update = () => {
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    seek.max = String(duration);
    seek.value = String(Math.min(media.currentTime || 0, duration));
    time.textContent = formatTime(media.currentTime) + " / " + formatTime(duration);
    const playing = !media.paused && !media.ended;
    play.textContent = playing ? "إيقاف مؤقت" : "تشغيل";
    play.setAttribute("aria-label", (playing ? "إيقاف " : "تشغيل ") + label);
  };
  rewind.addEventListener("click", () => {
    media.currentTime = Math.max(0, (media.currentTime || 0) - 10);
    update();
  });
  forward.addEventListener("click", () => {
    const duration = Number.isFinite(media.duration) ? media.duration : Infinity;
    media.currentTime = Math.min(duration, (media.currentTime || 0) + 10);
    update();
  });
  play.addEventListener("click", async () => {
    if (media.paused || media.ended) {
      try { await media.play(); } catch { play.textContent = "تعذر التشغيل"; }
    } else {
      media.pause();
    }
    update();
  });
  seek.addEventListener("input", () => {
    media.currentTime = Number(seek.value) || 0;
    update();
  });
  media.addEventListener("loadedmetadata", update);
  media.addEventListener("durationchange", update);
  media.addEventListener("timeupdate", update);
  media.addEventListener("play", update);
  media.addEventListener("pause", update);
  media.addEventListener("ended", update);
  controls.append(rewind, play, forward, seek, time);
  player.append(media, controls);
  update();
  return player;
}

function openAttachmentViewer(url, type, name, trigger) {
  attachmentViewerReturnFocus = trigger;
  attachmentViewerContent.replaceChildren();
  const title = safeText("p", "attachment-viewer-title", name || "مرفق");
  attachmentViewerContent.append(title);
  const mime = String(type || "").toLowerCase().split(";")[0].trim();
  if (mime.startsWith("image/")) {
    const media = document.createElement("img");
    media.src = url; media.alt = name || "صورة مرفقة"; media.className = "attachment-viewer-image";
    attachmentViewerContent.append(media);
  } else if (mime.startsWith("video/")) {
    const media = document.createElement("video");
    media.src = url;
    media.className = "attachment-viewer-video";
    attachmentViewerContent.append(createInlineVideoPlayer(media, "الفيديو المرفق داخل المحادثة"));
  } else if (mime.startsWith("audio/")) {
    const media = document.createElement("audio");
    media.src = url; media.controls = true; media.preload = "metadata";
    media.setAttribute("aria-label", "تشغيل الملف الصوتي داخل مرسال");
    media.className = "attachment-viewer-audio";
    attachmentViewerContent.append(media);
  } else if (mime === "application/pdf" || mime.startsWith("text/")) {
    const frame = document.createElement("iframe");
    frame.src = url;
    frame.title = "معاينة الملف داخل مرسال: " + (name || "ملف مرفق");
    frame.className = "attachment-viewer-frame";
    frame.setAttribute("sandbox", "allow-same-origin");
    frame.setAttribute("referrerpolicy", "no-referrer");
    attachmentViewerContent.append(frame);
  } else {
    attachmentViewerContent.append(safeText("p", "attachment-viewer-message",
      "هذا النوع من الملفات لا يدعم المعاينة داخل مرسال حاليًا. لم يتم فتحه في تطبيق أو موقع خارجي."));
  }
  attachmentViewer.hidden = false;
  attachmentViewerClose.focus();
}
attachmentViewerClose.addEventListener("click", closeAttachmentViewer);
attachmentViewer.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); closeAttachmentViewer(); return; }
  trapDialogTabKey(event, attachmentViewer);
});
attachmentViewer.addEventListener("click", event => { if (event.target === attachmentViewer) closeAttachmentViewer(); });

const replyingTo = $("#replying-to");
const replyingToText = $("#replying-to-text");
const cancelReplyButton = $("#cancel-reply");
let replyingToMessage = null;
let currentUser = null;
let activeConversation = null;
let activePartner = null;
let activeConversationMuted = false;
let activeBlockState = { blockedByMe: false, blockedByThem: false };
let people = [];
let conversations = [];
let callsProfileCache = new Map();
let voiceCallReturnFocus = null;
let realtimeChannel = null;
let presenceChannel = null;
let onlineUserIds = new Set();
let notifications = [];
let notificationChannel = null;

let statusMessageTimer = null;
function announce(message, kind = "info") {
  if (statusMessageTimer) clearTimeout(statusMessageTimer);
  status.textContent = message;
  status.dataset.kind = kind;
  if (kind !== "error" && message) {
    const announcedMessage = message;
    statusMessageTimer = setTimeout(() => {
      if (status.textContent === announcedMessage && status.dataset.kind === kind) {
        status.textContent = "";
        status.dataset.kind = "";
      }
      statusMessageTimer = null;
    }, 2000);
  }
}
function getCallbackParams() {
  const params = new URLSearchParams(window.location.search);
  const rawHash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
  const hashQuery = rawHash.includes("?") ? rawHash.slice(rawHash.indexOf("?") + 1) : rawHash;
  for (const [key, value] of new URLSearchParams(hashQuery)) {
    if (!params.has(key)) params.set(key, value);
  }
  return params;
}
function displayName(profile) {
  return profile?.display_name?.trim() || "مستخدم مرسال";
}
async function resolveProfileAvatar(profile) {
  if (!profile?.avatar_url) return profile;
  if (/^https?:\/\//i.test(profile.avatar_url)) return profile;
  const { data, error } = await supabase.storage.from("mersal-profile-photos").createSignedUrl(profile.avatar_url, 3600);
  if (error || !data?.signedUrl) {
    console.warn("تعذر تجهيز الصورة الشخصية:", error?.message || "رابط الصورة غير متاح");
    return { ...profile, avatar_url: null };
  }
  return { ...profile, avatar_url: data.signedUrl };
}
async function resolveProfileAvatars(profiles) {
  return Promise.all((profiles || []).map(resolveProfileAvatar));
}
function setProfilePhotoPreview(url) {
  profilePhotoPlaceholder.hidden = true;
  if (url) {
    profilePhotoPreview.src = url;
    profilePhotoPreview.hidden = false;
    removeProfilePhotoButton.hidden = false;
  } else {
    profilePhotoPreview.removeAttribute("src");
    profilePhotoPreview.hidden = true;
    removeProfilePhotoButton.hidden = !currentProfilePhotoPath && !currentProfilePhotoExternal;
  }
}
function appendProfileAvatar(container, profile) {
  let imageUrl=null;
  try { const candidate=new URL(profile?.avatar_url || ""); if(candidate.protocol==="https:" || candidate.protocol==="http:") imageUrl=candidate.href; } catch {}
  if(!imageUrl) return null;
  const avatar=document.createElement("span");avatar.className="profile-avatar";avatar.setAttribute("aria-hidden","true");
  const image=document.createElement("img");image.src=imageUrl;image.alt="";image.loading="lazy";image.referrerPolicy="no-referrer";
  avatar.append(image);container.append(avatar);return avatar;
}
async function resolveGroupPhotoUrl(path){
  if(!path)return null;
  const cached=groupPhotoUrlCache.get(path);if(cached&&cached.expiresAt>Date.now())return cached.url;
  const {data,error}=await supabase.storage.from("mersal-group-photos").createSignedUrl(path,3600);
  if(error||!data?.signedUrl){console.warn("تعذر تجهيز صورة المجموعة:",error?.message||"رابط الصورة غير متاح");return null;}
  groupPhotoUrlCache.set(path,{url:data.signedUrl,expiresAt:Date.now()+3300000});return data.signedUrl;
}
function appendGroupAvatar(container,conversation){
  if(!conversation?.group_photo_path)return null;
  const avatar=document.createElement("span");avatar.className="group-avatar";avatar.setAttribute("aria-hidden","true");
  const image=document.createElement("img");image.alt="";image.loading="lazy";image.referrerPolicy="no-referrer";
  avatar.append(image);container.append(avatar);
  void resolveGroupPhotoUrl(conversation.group_photo_path).then(url=>{if(url&&image.isConnected)image.src=url;else if(!url)avatar.remove();});
  return avatar;
}
function formatSupportDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return date.toLocaleString("ar-JO", { dateStyle: "medium", timeStyle: "short" });
}
function setSupportView(view) {
  for (const [name, element] of Object.entries({
    home: supportHomeView, form: supportFormView, requests: supportRequestsView,
    admin: supportAdminView, thread: supportThreadView
  })) element.hidden = name !== view;
}
function openHelpSupport() {
  if (!currentUser) return;
  supportReturnFocus = document.activeElement;
  settingsPanel.hidden = true;
  document.body.classList.remove("settings-open");
  helpSupportPanel.hidden = false;
  document.body.classList.add("help-support-open");
  setSupportView("home");
  closeHelpSupportButton.focus();
  startSupportRealtime();
  if (isMersalDeveloper()) void refreshSupportAdminBadge();
}
function closeHelpSupport() {
  helpSupportPanel.hidden = true;
  document.body.classList.remove("help-support-open");
  if (supportRealtimeChannel) supabase.removeChannel(supportRealtimeChannel);
  supportRealtimeChannel = null;
  settingsPanel.hidden = false;
  document.body.classList.add("settings-open");
  (supportReturnFocus || openHelpSupportButton).focus();
}
async function refreshSupportAdminBadge() {
  if (!isMersalDeveloper() || !supportAdminButton) return;
  const { count, error } = await supabase.from("support_requests")
    .select("id", { count: "exact", head: true })
    .in("status", ["new", "in_progress"]);
  if (error) { console.warn("تعذر تحديث عداد الدعم:", error.message); return; }
  supportAdminButton.textContent = "صندوق الدعم للمطور (" + (count || 0) + ")";
}
function startSupportRealtime() {
  if (!currentUser) return;
  if (supportRealtimeChannel) return;
  const requestConfig = { event: "*", schema: "public", table: "support_requests" };
  if (!isMersalDeveloper()) requestConfig.filter = "user_id=eq." + currentUser.id;
  supportRealtimeChannel = supabase.channel("mersal-support-" + currentUser.id)
    .on("postgres_changes", requestConfig, payload => {
      if (isMersalDeveloper()) {
        void refreshSupportAdminBadge();
        if (payload.eventType === "INSERT" && payload.new?.user_id !== currentUser.id) {
          announce("وصل طلب دعم جديد إلى صندوق المطور.");
        }
      }
      if (!helpSupportPanel.hidden) {
        if (!supportAdminView.hidden) void loadSupportRequests(true);
        else if (!supportRequestsView.hidden) void loadSupportRequests(false);
        else if (activeSupportRequest) void loadSupportMessages(activeSupportRequest.id);
      }
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "support_request_messages" }, payload => {
      if (activeSupportRequest && payload.new?.request_id === activeSupportRequest.id) {
        void loadSupportMessages(activeSupportRequest.id);
      }
    }).subscribe();
}
function renderSupportRequests(target, rows, profiles = new Map()) {
  target.replaceChildren();
  if (!rows.length) {
    target.append(safeText("li", "empty-item", isMersalDeveloper() && target.id === "support-admin-list" ? "لا توجد طلبات تطابق التصفية." : "لا توجد طلبات حتى الآن."));
    return;
  }
  for (const request of rows) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "support-request-card";
    const title = safeText("strong", "support-request-subject", request.subject);
    const meta = safeText("span", "support-request-meta",
      "رقم الطلب " + request.ticket_code + " · " + (supportCategoryLabels[request.category] || "أخرى"));
    const status = safeText("span", "support-request-status status-" + request.status,
      "الحالة: " + (supportStatusLabels[request.status] || request.status));
    const date = safeText("span", "support-request-date", formatSupportDate(request.created_at));
    button.append(title, meta);
    if (isMersalDeveloper() && profiles.has(request.user_id)) {
      button.append(safeText("span", "support-request-meta", "صاحب الطلب: " + profiles.get(request.user_id)));
    }
    button.append(status, date);
    button.setAttribute("aria-label", request.subject + "، رقم الطلب " + request.ticket_code + "، الحالة " + (supportStatusLabels[request.status] || request.status));
    button.addEventListener("click", () => void openSupportRequest(request.id, target.id === "support-admin-list" ? "admin" : "requests"));
    item.append(button);
    target.append(item);
  }
}
async function loadSupportRequests(admin = false) {
  const target = admin ? $("#support-admin-list") : $("#support-requests-list");
  target.replaceChildren(safeText("li", "empty-item", "جارٍ تحميل الطلبات…"));
  let query = supabase.from("support_requests").select("*").order("created_at", { ascending: false }).limit(100);
  if (!admin) query = query.eq("user_id", currentUser.id);
  else if (supportAdminFilter.value !== "all") query = query.eq("status", supportAdminFilter.value);
  const { data, error } = await query;
  if (error) { announce("تعذر تحميل طلبات الدعم: " + error.message, "error"); return; }
  const rows = data || [];
  const profiles = new Map();
  if (admin && rows.length) {
    const ids = [...new Set(rows.map(row => row.user_id))];
    const result = await supabase.from("profiles").select("id,display_name").in("id", ids);
    if (!result.error) for (const profile of result.data || []) profiles.set(profile.id, profile.display_name || "مستخدم مرسال");
  }
  renderSupportRequests(target, rows, profiles);
}
async function loadSupportMessages(requestId) {
  const list = $("#support-messages-list");
  list.replaceChildren(safeText("li", "empty-item", "جارٍ تحميل المراسلات…"));
  const { data, error } = await supabase.from("support_request_messages")
    .select("id,request_id,author_id,body,created_at")
    .eq("request_id", requestId).order("created_at", { ascending: true }).limit(200);
  if (error) { announce("تعذر تحميل تفاصيل الطلب: " + error.message, "error"); return; }
  list.replaceChildren();
  if (!data?.length) list.append(safeText("li", "empty-item", "لا توجد مراسلات بعد."));
  for (const message of data || []) {
    const item = document.createElement("li");
    item.className = "support-message " + (message.author_id === currentUser.id ? "is-own" : "is-other");
    const author = message.author_id === currentUser.id ? "أنت" :
      (isMersalDeveloper() ? "صاحب الطلب" : "المطور");
    item.append(safeText("strong", "support-message-author", author));
    item.append(safeText("p", "support-message-body", normalizeMessageLineBreaks(message.body)));
    item.append(safeText("time", "support-message-time", formatSupportDate(message.created_at)));
    list.append(item);
  }
}
async function renderSupportAttachment(request) {
  const host = $("#support-request-attachment");
  host.replaceChildren();
  host.hidden = true;
  if (!request?.attachment_path) return;
  const { data, error } = await supabase.storage.from("mersal-support-attachments")
    .createSignedUrl(request.attachment_path, 900);
  if (error || !data?.signedUrl) {
    host.append(safeText("p", "support-attachment-name", "تعذر تحميل المرفق داخل مرسال."));
    host.hidden = false;
    return;
  }
  host.append(safeText("p", "support-attachment-name", "المرفق: " + (request.attachment_name || "ملف مرفق")));
  const mime = request.attachment_type || "";
  if (mime.startsWith("image/")) {
    const image = document.createElement("img");
    image.className = "support-attachment-image";
    image.src = data.signedUrl;
    image.alt = "المرفق المرفوع: " + (request.attachment_name || "صورة");
    host.append(image);
  } else if (mime.startsWith("video/")) {
    const video = document.createElement("video");
    video.className = "support-attachment-video";
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = data.signedUrl;
    video.setAttribute("aria-label", "الفيديو المرفق: " + (request.attachment_name || "فيديو"));
    host.append(video);
  } else if (mime === "application/pdf") {
    const frame = document.createElement("iframe");
    frame.className = "support-attachment-pdf";
    frame.src = data.signedUrl;
    frame.title = "معاينة ملف PDF داخل مرسال: " + (request.attachment_name || "ملف PDF");
    host.append(frame);
  }
  host.hidden = false;
}
async function openSupportRequest(requestId, origin = "requests") {
  const { data, error } = await supabase.from("support_requests").select("*").eq("id", requestId).maybeSingle();
  if (error || !data) { announce("لا يمكن فتح هذا الطلب.", "error"); return; }
  activeSupportRequest = data;
  supportThreadOrigin = origin;
  $("#support-thread-title").textContent = data.subject || "تفاصيل الطلب";
  $("#support-ticket-code").textContent = "رقم الطلب: " + data.ticket_code;
  $("#support-ticket-category").textContent = "نوع الطلب: " + (supportCategoryLabels[data.category] || "أخرى");
  $("#support-ticket-status").textContent = "الحالة: " + (supportStatusLabels[data.status] || data.status);
  $("#support-request-description").textContent = data.description;
  await renderSupportAttachment(data);
  supportAdminStatusTools.hidden = !isMersalDeveloper();
  $("#support-reply-form").hidden = data.status === "closed" && !isMersalDeveloper();
  supportStatusSelect.value = data.status;
  setSupportView("thread");
  await loadSupportMessages(data.id);
  $("#support-reply-input").focus();
}
openHelpSupportButton.addEventListener("click", openHelpSupport);
closeHelpSupportButton.addEventListener("click", closeHelpSupport);
helpSupportPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") closeHelpSupport();
});
$("#support-new-request").addEventListener("click", () => {
  supportRequestForm.reset();
  setSupportView("form");
  $("#support-subject").focus();
});
$("#support-my-requests").addEventListener("click", async () => {
  setSupportView("requests");
  await loadSupportRequests(false);
  $("#support-requests-back").focus();
});
supportAdminButton.addEventListener("click", async () => {
  if (!isMersalDeveloper()) return;
  setSupportView("admin");
  await loadSupportRequests(true);
  $("#support-admin-filter").focus();
});
for (const id of ["support-form-back", "support-requests-back", "support-admin-back"]) {
  $("#" + id).addEventListener("click", () => { setSupportView("home"); $("#support-new-request").focus(); });
}
$("#support-admin-refresh").addEventListener("click", () => void loadSupportRequests(true));
supportAdminFilter.addEventListener("change", () => void loadSupportRequests(true));
supportRequestForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;
  const button = $("#support-submit-request");
  button.disabled = true;
  const file = supportAttachmentInput.files?.[0] || null;
  const requestId = crypto.randomUUID();
  let uploadedPath = null;
  let requestCreated = false;
  const payload = {
    id: requestId,
    user_id: currentUser.id,
    category: $("#support-category").value,
    subject: $("#support-subject").value.trim(),
    description: $("#support-description").value.trim()
  };
  try {
    if (file) {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf", "video/mp4", "video/quicktime"];
      if (!allowedTypes.includes(file.type)) throw new Error("نوع الملف غير مدعوم.");
      if (file.size > 20 * 1024 * 1024) throw new Error("حجم المرفق يتجاوز 20 ميغابايت.");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "attachment";
      uploadedPath = currentUser.id + "/" + requestId + "/" + Date.now() + "-" + safeName;
      const upload = await supabase.storage.from("mersal-support-attachments").upload(uploadedPath, file, {
        cacheControl: "3600", upsert: false, contentType: file.type
      });
      if (upload.error) throw upload.error;
      payload.attachment_path = uploadedPath;
      payload.attachment_name = file.name;
      payload.attachment_type = file.type;
    }
    const { data, error } = await supabase.from("support_requests").insert(payload).select("*").single();
    if (error) throw error;
    requestCreated = true;
    supportRequestForm.reset();
    announce("تم إرسال طلبك بنجاح.");
    await openSupportRequest(data.id, "created");
    if (isMersalDeveloper()) void refreshSupportAdminBadge();
  } catch (error) {
    if (uploadedPath && !requestCreated) {
      await supabase.storage.from("mersal-support-attachments").remove([uploadedPath]).catch(() => {});
    }
    announce("تعذر إرسال الطلب: " + (error.message || "حاول مرة أخرى."), "error");
  } finally { button.disabled = false; }
});
supportReplyForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!activeSupportRequest || !currentUser) return;
  const input = $("#support-reply-input");
  const button = $("#support-send-reply");
  const body = input.value.trim();
  if (!body) return;
  button.disabled = true;
  try {
    const { error } = await supabase.from("support_request_messages").insert({
      request_id: activeSupportRequest.id, author_id: currentUser.id, body
    });
    if (error) throw error;
    input.value = "";
    await loadSupportMessages(activeSupportRequest.id);
    announce("تم إرسال الرد.");
  } catch (error) {
    announce("تعذر إرسال الرد: " + (error.message || "حاول مرة أخرى."), "error");
  } finally { button.disabled = false; }
});
$("#support-save-status").addEventListener("click", async () => {
  if (!isMersalDeveloper() || !activeSupportRequest) return;
  const button = $("#support-save-status");
  button.disabled = true;
  try {
    const { data, error } = await supabase.from("support_requests")
      .update({ status: supportStatusSelect.value, updated_at: new Date().toISOString() })
      .eq("id", activeSupportRequest.id).select("*").single();
    if (error) throw error;
    activeSupportRequest = data;
    $("#support-ticket-status").textContent = "الحالة: " + (supportStatusLabels[data.status] || data.status);
    $("#support-reply-form").hidden = data.status === "closed" && !isMersalDeveloper();
    announce("تم تحديث حالة الطلب.");
    void refreshSupportAdminBadge();
  } catch (error) { announce("تعذر تحديث الحالة: " + (error.message || "حاول مرة أخرى."), "error"); }
  finally { button.disabled = false; }
});
$("#support-thread-back").addEventListener("click", async () => {
  activeSupportRequest = null;
  if (supportThreadOrigin === "admin") {
    setSupportView("admin");
    await loadSupportRequests(true);
    $("#support-admin-filter").focus();
  } else {
    setSupportView("requests");
    await loadSupportRequests(false);
    $("#support-requests-back").focus();
  }
});

function safeText(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value ?? "";
  return node;
}
function showLoggedOut(message = "لم يتم تسجيل الدخول. يمكنك المحاولة مرة أخرى باستخدام Google.") {
  finishStartup();
  resetAccountScopedPanels();
  settingsPanel.hidden = true;
  document.body.classList.remove("settings-open");
  bottomNavigation.hidden = true;
  statusView.hidden = true;
  if (toolsView) toolsView.hidden = true;
  document.body.classList.remove("tools-open");
  if (callsView) callsView.hidden = true;
  document.body.classList.remove("calls-open");
  statusComposerPanel.hidden = true;
  statusViewerPanel.hidden = true;
  messageSchedulePanel.hidden = true;
  scheduledMessagesPanel.hidden = true;
  if (statusExpiryTimer) clearTimeout(statusExpiryTimer);
  statusExpiryTimer = null;
  document.body.classList.remove("status-open");
  document.body.classList.remove("chat-fullscreen");
  workspace.classList.remove("chat-open");
  conversationInfoPanel.hidden = true;
  document.body.classList.remove("conversation-info-fullscreen");
  currentUser = null;
  presenceDataLoaded = false;
  presenceDetails = new Map();
  activeConversation = null;
  activePartner = null;
  authPanel.hidden = false;
  workspace.hidden = true;
  account.hidden = false;
   account.textContent = "غير مسجل الدخول";
  if (realtimeChannel) supabase.removeChannel(realtimeChannel);
  if (presenceChannel) supabase.removeChannel(presenceChannel);
  if (notificationChannel) supabase.removeChannel(notificationChannel);
  void endVoiceCall(false);
  void closeCallChannel();
  realtimeChannel = null;
  presenceChannel = null;
  notificationChannel = null;
  notifications = [];
  onlineUserIds = new Set();
  announce(message, "error");
}
async function ensureProfile(user) {
  const { data: existing, error: readError } = await supabase.from("profiles")
    .select("id").eq("id", user.id).maybeSingle();
  if (readError) throw readError;
  if (existing) return;
  const metadata = user.user_metadata || {};
  const name = metadata.full_name || metadata.name || user.email?.split("@")[0] || "مستخدم مرسال";
  const avatar = metadata.avatar_url || metadata.picture || null;
  const { error } = await supabase.from("profiles").insert({
    id: user.id, display_name: name, avatar_url: avatar, updated_at: new Date().toISOString()
  });
  if (error && error.code !== "23505") throw error;
}
async function handleSession(session, authEvent = "UNKNOWN") {
  if (!session?.user) {
    const callbackParams = getCallbackParams();
    if (callbackParams.has("code")) {
      showLoggedOut("رجعت من Google، لكن مرسال لم يستلم جلسة الدخول. هذا يعني أن إكمال تسجيل الدخول تعثّر بعد الرجوع من Google.");
    } else {
      showLoggedOut();
    }
    return;
  }
  const alreadyLoadedForThisUser = currentUser?.id === session.user.id && !workspace.hidden;
  if (alreadyLoadedForThisUser) {
    finishOAuthPopup();
    return;
  }
  if (currentUser?.id && currentUser.id !== session.user.id) {
    // Close every account-scoped view before showing the next account.
    resetAccountScopedPanels();
    if (realtimeChannel) void supabase.removeChannel(realtimeChannel);
    if (presenceChannel) void supabase.removeChannel(presenceChannel);
    if (notificationChannel) void supabase.removeChannel(notificationChannel);
    realtimeChannel = null;
    presenceChannel = null;
    notificationChannel = null;
    void endVoiceCall(false);
    void closeCallChannel();
    activeConversation = null;
    activePartner = null;
    conversations = [];
    people = [];
    notifications = [];
    callsProfileCache = new Map();
    conversationList.replaceChildren();
    messagesList.replaceChildren();
    peopleList.replaceChildren();
    notificationsList.replaceChildren();
    if (statusList) statusList.replaceChildren();
    if (callsHistoryList) callsHistoryList.replaceChildren();
    if (statusExpiryTimer) clearTimeout(statusExpiryTimer);
    statusExpiryTimer = null;
  }
  if (currentUser?.id !== session.user.id) {
    privacySettings = { last_seen_visibility:"contacts", online_visibility:"everyone", read_receipts_enabled:true,
      group_add_visibility:"everyone", status_visibility:"contacts", hide_notification_preview:false,
      profile_photo_visibility:"everyone", about_visibility:"everyone" };
    privacySettingsLoaded = false;
    presenceDetails.clear();
    presenceDataLoaded = false;
    onlineUserIds.clear();
  }
  currentUser = session.user;
  supportAdminButton.hidden = !isMersalDeveloper();
  authPanel.hidden = true;
  workspace.hidden = false;
  if (isAppLockEnabled()) lockAppIfRequired(true);
  bottomNavigation.hidden = false;
  setActiveBottomTab("home");
  account.textContent = "";
   account.hidden = true;

  // Reveal the usable app immediately; load account data and live updates in the background.
  finishStartup();
  if (new URLSearchParams(window.location.search).has("channel")) openChannelsTab();
  if (status.textContent === "جارٍ تجهيز مرسال…") status.textContent = "";

  void syncPushNotificationState();
  void loadStatuses().catch(error => announce("تعذر تحميل الحالات: " + (error.message || "حاول مرة أخرى."), "error"));
  void touchLastSeen();
  if (!lastSeenHeartbeat) lastSeenHeartbeat = window.setInterval(() => { if (document.visibilityState === "visible") void touchLastSeen(); }, 60000);

  try {
    if (!alreadyLoadedForThisUser) {
      // Profile creation/check and privacy preferences are independent. Run them
      // together, then load the account's main lists in parallel.
      await Promise.all([ensureProfile(session.user), loadPrivacySettings()]);
      // Privacy is ready before notifications render, preventing hidden previews
      // from flashing while the account is opening.
      await Promise.all([loadConversations(), loadNotifications(), loadOwnProfile()]);
    }
    await startPresence();
    startNotificationsRealtime();
    if (isMersalDeveloper()) {
      void refreshSupportAdminBadge();
      startSupportRealtime();
    }
    if (!alreadyLoadedForThisUser && authEvent !== "TOKEN_REFRESHED") {
      announce("تم تسجيل الدخول. يمكنك بدء محادثة جديدة.");
    }
  } catch (error) {
    finishStartup();
    announce("تعذر تحميل بعض بيانات الحساب: " + (error.message || "خطأ غير معروف"), "error");
  }
  finishOAuthPopup();
}

async function touchLastSeen() {
  if (!currentUser || document.visibilityState !== "visible") return;
  const now = new Date().toISOString();
  const { error } = await supabase.from("profiles").update({ last_seen_at: now }).eq("id", currentUser.id);
  if (error) console.warn("تعذر تحديث آخر ظهور:", error.message);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") void touchLastSeen();
  else if(currentUser) void syncCallChannels();
});

function formatLastSeen(value) {
  if (!value) return "آخر ظهور غير متوفر";
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const sameYesterday = date.toDateString() === yesterday.toDateString();
  const english = localStorage.getItem("mersal-language") === "en";
  const locale = english ? "en-US" : "ar-JO";
  const time = date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (sameDay) return english ? "Last seen today at " + time : "آخر ظهور اليوم الساعة " + time;
  if (sameYesterday) return english ? "Last seen yesterday at " + time : "آخر ظهور أمس الساعة " + time;
  return (english ? "Last seen " : "آخر ظهور ") + date.toLocaleDateString(locale, { day: "numeric", month: "long" }) + (english ? " at " : " الساعة ") + time;
}
function updateChatPartnerPresence() {
  if ((!activePartner && !activeConversation?.is_group) || !chatPartnerPresence) return;
  if (activeConversation?.is_group) {
    chatPartnerPresence.textContent = "مجموعة";
    chatPartnerPresence.classList.remove("is-online", "is-offline");
    updateGroupHeaderAccessibleLabel();
    return;
  }
  const reciprocalHidden = privacySettingsLoaded && privacySettings.last_seen_visibility === "nobody";
  if (!presenceDataLoaded && !reciprocalHidden) {
    chatPartnerPresence.textContent = "";
    chatPartnerPresence.classList.remove("is-online", "is-offline");
    chatPartnerAccessible.setAttribute("aria-label", chatPartnerName.textContent);
    return;
  }
  const details = presenceDetails.get(activePartner.id);
  const online = reciprocalHidden ? false : Boolean(details?.is_online);
  const visibleLastSeen = reciprocalHidden ? null : details?.last_seen_at || null;
  const english = localStorage.getItem("mersal-language") === "en";
  const presenceLabel = online
    ? (english ? "Online now" : "متصل الآن")
    : visibleLastSeen
      ? formatLastSeen(visibleLastSeen)
      : (english ? "Presence hidden" : "حالة الظهور مخفية");
  chatPartnerPresence.textContent = presenceLabel;
  chatPartnerPresence.classList.toggle("is-online", online);
  chatPartnerPresence.classList.toggle("is-offline", !online);
  chatPartnerAccessible.setAttribute("aria-label", chatPartnerName.textContent + (english ? ", " : "، ") + presenceLabel);
}

function updateGroupHeaderAccessibleLabel() {
  if (!activeConversation?.is_group || !chatPartnerAccessible) return;
  const name = chatPartnerName.textContent || activeConversation.group_name || "مجموعة";
  const english = localStorage.getItem("mersal-language") === "en";
  const countLabel = activeGroupMemberCount === null
    ? ""
    : (english ? "Members " : "عدد الأعضاء ") + new Intl.NumberFormat(english ? "en-US" : "ar-JO").format(activeGroupMemberCount);
  chatPartnerAccessible.setAttribute("aria-label", countLabel ? name + (english ? ", " : "، ") + countLabel : name);
}
async function refreshGroupHeaderMemberCount(conversationId = activeConversation?.id) {
  if (!conversationId || !currentUser || !activeConversation?.is_group || activeConversation.id !== conversationId) return;
  const { count, error } = await supabase.from("conversation_members")
    .select("user_id", { count: "exact", head: true })
    .eq("conversation_id", conversationId);
  if (error) {
    console.warn("تعذر تحميل عدد أعضاء المجموعة:", error.message);
    return;
  }
  if (!activeConversation?.is_group || activeConversation.id !== conversationId) return;
  activeGroupMemberCount = count || 0;
  updateGroupHeaderAccessibleLabel();
}

async function refreshVisiblePresence() {
  if (!currentUser) return;
  if(privacySettingsLoaded&&privacySettings.last_seen_visibility==="nobody"){
    presenceDetails = new Map();
    presenceDataLoaded = true;
    onlineUserIds = new Set();
    activePartnerLastSeenAt = null;
    if (activePartner) updateChatPartnerPresence();
    if(activeConversation&&!activeConversation.is_group)setConversationInfoValue(conversationInfoStatus,"حالة الظهور مخفية");
    conversationList.querySelectorAll(".conversation-presence").forEach(node=>node.remove());
    renderPeople(); return;
  }
  const { data, error } = await supabase.rpc("get_visible_presence");
  if (error) throw error;
  presenceDetails = new Map((data || []).map(row => [row.user_id, row]));
  presenceDataLoaded = true;
  onlineUserIds = new Set((data || []).filter(row => row.is_online).map(row => row.user_id));
  if (activePartner) {
    activePartnerLastSeenAt = presenceDetails.get(activePartner.id)?.last_seen_at || null;
    updateChatPartnerPresence();
  }
  if (activeConversation && !activeConversation.is_group && activePartner) {
    const details = presenceDetails.get(activePartner.id);
    setConversationInfoValue(conversationInfoStatus, details?.is_online ? "متصل الآن" : details?.last_seen_at ? formatLastSeen(details.last_seen_at) : "حالة الظهور مخفية");
  }
  conversationList.querySelectorAll(".conversation-button[data-partner-id]").forEach(button => {
    const online = onlineUserIds.has(button.dataset.partnerId);
    const existing = button.querySelector(".conversation-presence");
    if (online && !existing) button.append(safeText("span", "conversation-presence is-online", "متصل الآن"));
    else if (!online && existing) existing.remove();
  });
}
async function startPresence() {
  if (!currentUser) return;
  if (presenceChannel) { await supabase.removeChannel(presenceChannel); presenceChannel = null; }
  if (presenceRefreshTimer) clearInterval(presenceRefreshTimer);
  await refreshVisiblePresence();
  renderPeople();
  presenceRefreshTimer = window.setInterval(() => {
    void refreshVisiblePresence().then(() => renderPeople())
      .catch(error => console.warn("تعذر تحديث الحضور:", error.message));
  }, 45000);
}

async function syncPushNotificationState() {
  if (!currentUser) return;
  if (!("Notification" in window) || !("PushManager" in window)) {
    pushNotificationsButton.textContent = "إشعارات الهاتف غير مدعومة";
    pushNotificationsButton.disabled = true;
    return;
  }
  try {
    const registration = await serviceWorkerReady;
    let subscription = registration ? await registration.pushManager.getSubscription() : null;
    if (subscription?.options?.applicationServerKey) {
      const currentKey = new Uint8Array(subscription.options.applicationServerKey);
      const expectedKey = applicationServerKeyFromBase64(VAPID_PUBLIC_KEY);
      const keyMatches = currentKey.length === expectedKey.length && currentKey.every((byte, index) => byte === expectedKey[index]);
      if (!keyMatches) {
        await supabase.from("push_subscriptions").delete().eq("user_id", currentUser.id).eq("endpoint", subscription.endpoint);
        await subscription.unsubscribe();
        subscription = null;
        pushNotificationsHelp.textContent = "تم تحديث مفتاح الإشعارات لأسباب أمنية. شغّل الإشعارات مجددًا لإعادة ربط هذا الجهاز.";
      }
    }
    if (Notification.permission === "granted" && subscription) {
      const { error } = await supabase.from("push_subscriptions").upsert({
        user_id: currentUser.id,
        endpoint: subscription.endpoint,
        subscription: subscription.toJSON()
      }, { onConflict: "endpoint" });
      if (error) throw error;
      pushNotificationsButton.textContent = "إيقاف إشعارات الهاتف";
      pushNotificationsHelp.textContent = "إشعارات الهاتف مفعّلة على هذا الجهاز.";
      pushNotificationsButton.disabled = false;
      pushNotificationsButton.setAttribute("aria-pressed", "true");
      return;
    }
    pushNotificationsButton.textContent = "تشغيل إشعارات الهاتف";
    pushNotificationsButton.disabled = false;
    pushNotificationsButton.setAttribute("aria-pressed", "false");
    if (Notification.permission === "denied") {
      pushNotificationsHelp.textContent = "الإشعارات محظورة من إعدادات الجهاز. اسمح بها لمرسال من إعدادات الإشعارات.";
    } else if (Notification.permission === "granted") {
      pushNotificationsHelp.textContent = "الإشعارات متوقفة على هذا الجهاز. يمكنك تشغيلها من هنا.";
    } else {
      pushNotificationsHelp.textContent = "يمكنك تشغيل إشعارات الرسائل أو إيقافها من هذا الزر.";
    }
  } catch (error) {
    console.warn("Could not restore push notification state:", error);
    pushNotificationsButton.textContent = "تشغيل إشعارات الهاتف";
    pushNotificationsButton.disabled = false;
    pushNotificationsButton.setAttribute("aria-pressed", "false");
  }
}

function applicationServerKeyFromBase64(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

pushNotificationsButton.addEventListener("click", async () => {
  if (!currentUser) return;
  if (!("Notification" in window) || !("PushManager" in window)) {
    pushNotificationsHelp.textContent = "هذا المتصفح لا يدعم إشعارات الهاتف.";
    return;
  }
  pushNotificationsButton.disabled = true;
  try {
    const registration = await serviceWorkerReady;
    if (!registration) throw new Error("تعذر تجهيز خدمة الإشعارات.");
    const existingSubscription = await registration.pushManager.getSubscription();

    if (existingSubscription) {
      const { error } = await supabase.from("push_subscriptions")
        .delete()
        .eq("user_id", currentUser.id)
        .eq("endpoint", existingSubscription.endpoint);
      if (error) throw error;
      const unsubscribed = await existingSubscription.unsubscribe();
      if (!unsubscribed) throw new Error("لم يتم إيقاف اشتراك الإشعارات. حاول مرة أخرى.");
      pushNotificationsButton.textContent = "تشغيل إشعارات الهاتف";
      pushNotificationsButton.setAttribute("aria-pressed", "false");
      pushNotificationsHelp.textContent = "تم إيقاف إشعارات الهاتف على هذا الجهاز.";
      pushNotificationsButton.disabled = false;
      return;
    }

    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isInstalled = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    if (isIOS && !isInstalled) {
      pushNotificationsHelp.textContent = "أضف مرسال إلى الشاشة الرئيسية أولًا، ثم افتحه من الأيقونة وشغّل الإشعارات من هنا.";
      pushNotificationsButton.disabled = false;
      return;
    }
    if (Notification.permission === "denied") {
      pushNotificationsHelp.textContent = "الإشعارات محظورة من إعدادات الجهاز. اسمح بها لمرسال من إعدادات الإشعارات ثم أعد المحاولة.";
      pushNotificationsButton.disabled = false;
      return;
    }
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") {
      pushNotificationsHelp.textContent = "لم يتم السماح بالإشعارات. يمكنك تفعيلها من إعدادات الجهاز.";
      pushNotificationsButton.disabled = false;
      return;
    }
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKeyFromBase64(VAPID_PUBLIC_KEY)
    });
    const { error } = await supabase.from("push_subscriptions").upsert({
      user_id: currentUser.id,
      endpoint: subscription.endpoint,
      subscription: subscription.toJSON()
    }, { onConflict: "endpoint" });
    if (error) {
      await subscription.unsubscribe();
      throw error;
    }
    pushNotificationsButton.textContent = "إيقاف إشعارات الهاتف";
    pushNotificationsButton.setAttribute("aria-pressed", "true");
    pushNotificationsHelp.textContent = "تم تشغيل إشعارات الهاتف على هذا الجهاز.";
    pushNotificationsButton.disabled = false;
  } catch (error) {
    pushNotificationsHelp.textContent = "تعذر تغيير إعداد الإشعارات: " + (error.message || "حاول مرة أخرى.");
    pushNotificationsButton.disabled = false;
    await syncPushNotificationState();
  }
});

async function loadNotifications() {
  const userId = currentUser?.id;
  if (!userId) return;
  const requestId = (loadNotifications.sequence = (loadNotifications.sequence || 0) + 1);
  const isCurrent = () => loadNotifications.sequence === requestId && currentUser?.id === userId;
  const { data, error } = await supabase.from("notifications")
    .select("id,recipient_id,sender_id,conversation_id,message_id,preview,created_at,read_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!isCurrent()) return;
  if (error) throw error;
  const loadedNotifications = data || [];
  const senderIds = [...new Set(loadedNotifications.map(item => item.sender_id))];
  let profileMap = new Map();
  if (senderIds.length) {
    const { data: profiles, error: profileError } = await supabase.from("profiles")
      .select("id,display_name").in("id", senderIds);
    if (!isCurrent()) return;
    if (profileError) throw profileError;
    profileMap = new Map((profiles || []).map(profile => [profile.id, profile]));
  }
  if (!isCurrent()) return;
  notifications = loadedNotifications;
  renderNotifications(profileMap);
}
function renderNotifications(profileMap = new Map()) {
  notificationsList.replaceChildren();
  const unread = notifications.filter(item => !item.read_at).length;
  notificationCount.hidden = unread === 0;
  notificationCount.textContent = String(unread);
  notificationsToggle.setAttribute("aria-label", unread ? "الإشعارات، " + unread + " غير مقروءة" : "الإشعارات");
  markAllReadButton.hidden = unread === 0;
  if (!notifications.length) {
    notificationsList.append(safeText("li", "empty-item", "لا توجد إشعارات بعد."));
    return;
  }
  for (const notification of notifications) {
    const sender = profileMap.get(notification.sender_id) || { display_name: "مستخدم مرسال" };
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "notification-item" + (notification.read_at ? " is-read" : " is-unread");
    const safePreview = (!privacySettingsLoaded || privacySettings.hide_notification_preview) ? "رسالة جديدة" : (notification.preview || "أرسل رسالة جديدة");
    button.setAttribute("aria-label", (notification.read_at ? "مقروء: " : "غير مقروء: ") + displayName(sender) + ". " + safePreview);button.setAttribute("data-no-translate-aria-label","");
    const senderNode=safeText("span", "notification-sender", displayName(sender));senderNode.setAttribute("data-no-translate","");button.append(senderNode);
    const previewNode=safeText("span", "notification-preview", safePreview);previewNode.setAttribute("data-no-translate","");button.append(previewNode);
    button.append(safeText("time", "notification-time", new Date(notification.created_at).toLocaleString("ar-JO", { dateStyle: "short", timeStyle: "short" })));
    button.addEventListener("click", () => { void openNotification(notification, sender); });
    item.append(button);
    notificationsList.append(item);
  }
}
async function openNotification(notification, sender) {
  const userId = currentUser?.id;
  if (!userId || !notification?.conversation_id) return;
  const requestId = (openNotification.sequence = (openNotification.sequence || 0) + 1);
  const isCurrent = () => openNotification.sequence === requestId && currentUser?.id === userId;
  notificationsPanel.hidden = true;
  const { data: conversation, error } = await supabase.from("conversations")
    .select("id,user_one,user_two,created_at,last_message_at,is_group,group_name")
    .eq("id", notification.conversation_id).single();
  if (!isCurrent()) return;
  if (error) {
    announce("تعذر فتح المحادثة من الإشعار: " + error.message, "error");
    return;
  }
  await selectConversation(conversation, sender);
  if (!isCurrent() || activeConversation?.id !== conversation.id) return;
  if (conversation.is_group) {
    chatPartnerName.textContent = conversation.group_name || "مجموعة";
    chatPartnerPresence.textContent = "مجموعة";
    chatPartnerAccessible.setAttribute("aria-label", chatPartnerName.textContent + "، مجموعة");
  }
}
function startNotificationsRealtime() {
  const userId = currentUser?.id;
  if (!userId) return;
  const isCurrent = () => currentUser?.id === userId && notificationChannel?.topic === "realtime:notifications-" + userId;
  if (notificationChannel) void supabase.removeChannel(notificationChannel);
  notificationChannel = supabase.channel("notifications-" + userId)
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications",
      filter: "recipient_id=eq." + userId
    }, async (payload) => {
      try {
        if (!isCurrent()) return;
        if(payload.new?.message_id && payload.new.sender_id !== userId){
          const {error:deliveryError}=await supabase.from("message_deliveries").upsert(
            {message_id:payload.new.message_id,user_id:userId},
            {onConflict:"message_id,user_id",ignoreDuplicates:true}
          );
          if (!isCurrent()) return;
          if(deliveryError)console.warn("تعذر تسجيل تسليم الرسالة من الإشعار:",deliveryError.message);
        }
        await loadNotifications();
        if (!isCurrent()) return;
        const { data } = await supabase.from("profiles").select("display_name")
          .eq("id", payload.new.sender_id).maybeSingle();
        if (!isCurrent()) return;
        announce("إشعار جديد من " + (data?.display_name || "مستخدم مرسال"));
      } catch (error) {
        if (isCurrent()) announce("وصلك إشعار جديد، لكن تعذر تحديث القائمة: " + error.message, "error");
      }
    })
    // When an administrator approves a group join request, the approved
    // user's membership row is inserted. Refresh that user's conversation
    // list immediately so the newly available group appears without reload.
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "conversation_members",
      filter: "user_id=eq." + userId
    }, payload => {
      if (!isCurrent() || !payload.new?.conversation_id) return;
      void loadConversations().catch(error =>
        console.warn("تعذر إظهار المجموعة بعد الموافقة على طلب الانضمام:", error)
      );
    })
    .on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "messages"
    }, payload => {
      if (!isCurrent() || !payload.new?.is_deleted) return;
      void loadConversations().catch(error => console.warn("تعذر تحديث معاينة الرسالة المحذوفة:", error));
    })
    .subscribe();
}
function closeNotifications() {
  if (notificationsPanel.hidden) return;
  notificationsPanel.hidden = true;
  notificationsToggle.focus();
}
notificationsToggle.addEventListener("click", async () => {
  const opening = notificationsPanel.hidden;
  notificationsPanel.hidden = !opening;
  if (opening) {
    closeNotificationsButton.focus();
    try { await loadNotifications(); }
    catch (error) { announce("تعذر تحميل الإشعارات: " + error.message, "error"); }
  }
});
closeNotificationsButton.addEventListener("click", closeNotifications);
notificationsPanel.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    closeNotifications();
  }
});
markAllReadButton.addEventListener("click", async () => {
  markAllReadButton.disabled = true;
  const { error } = await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) announce("تعذر تحديث الإشعارات: " + error.message, "error");
  else {
    await loadNotifications();
    announce("تم التحديد.", "success");
  }
  markAllReadButton.disabled = false;
});
async function markConversationNotificationsRead(conversationId) {
  if (!currentUser) return;
  const { error } = await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId).is("read_at", null);
  if (error) throw error;
  await loadNotifications();
}

function applyTextSize(size) {
  document.documentElement.classList.remove("text-large", "text-xlarge");
  if (size === "large") document.documentElement.classList.add("text-large");
  if (size === "xlarge") document.documentElement.classList.add("text-xlarge");
}

function applyTheme(choice) {
  const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const resolved = choice === "system" ? (prefersLight ? "light" : "dark") : choice;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themeChoice = choice;
}


async function loadPrivacySettings() {
  const userId = currentUser?.id;
  if (!userId) return;
  const requestId = (loadPrivacySettings.sequence = (loadPrivacySettings.sequence || 0) + 1);
  const isCurrent = () => loadPrivacySettings.sequence === requestId && currentUser?.id === userId;
  const { data, error } = await supabase.from("privacy_settings").select("*").eq("user_id", userId).maybeSingle();
  if (!isCurrent()) return;
  if (error) throw error;
  if (data) privacySettings = { ...privacySettings, ...data };
  if (privacySettings.status_visibility === "custom") privacySettings.status_visibility = "contacts_except";
  if (privacySettings.group_add_visibility === "nobody") privacySettings.group_add_visibility = "contacts_except";
  // WhatsApp has no separate "Nobody" status audience; an empty "Only share with" list means nobody.
  if (privacySettings.status_visibility === "nobody") privacySettings.status_visibility = "only_share";
  privacySettingsLoaded = true;
  privacyLastSeenSelect.value = privacySettings.last_seen_visibility;
  privacyOnlineSelect.value = ["same_as_last_seen","everyone"].includes(privacySettings.online_visibility) ? privacySettings.online_visibility : "same_as_last_seen";
  privacyReadReceiptsInput.checked = privacySettings.read_receipts_enabled;
  privacyGroupAddSelect.value = privacySettings.group_add_visibility;
  privacyHidePreviewInput.checked = privacySettings.hide_notification_preview;
  privacyWhoCanMessageSelect.value = privacySettings.who_can_message || "everyone";
  privacyMessageExpirySelect.value = privacySettings.message_expiry || "off";
  privacyStatusSelect.value = privacySettings.status_visibility;
  privacyProfilePhotoSelect.value = privacySettings.profile_photo_visibility || "everyone";
  privacyAboutSelect.value = privacySettings.about_visibility || "everyone";
  privacyLinksSelect.value = privacySettings.links_visibility || "everyone";
  linksExclusionsArea.hidden = privacyLinksSelect.value !== "contacts_except";
  profilePhotoExclusionsArea.hidden = privacySettings.profile_photo_visibility !== "contacts_except";
  aboutExclusionsArea.hidden = privacySettings.about_visibility !== "contacts_except";
  lastSeenExclusionsArea.hidden = privacySettings.last_seen_visibility !== "contacts_except";
  groupAddExclusionsArea.hidden = privacySettings.group_add_visibility !== "contacts_except";
  statusExclusionsArea.hidden = !["contacts_except","only_share"].includes(privacySettings.status_visibility);
  statusAudienceHelp.textContent = privacySettings.status_visibility === "only_share"
    ? "حدد الأشخاص الذين سيتمكنون من مشاهدة حالاتك فقط."
    : "حدد الأشخاص الذين لن يتمكنوا من مشاهدة حالاتك.";
  await Promise.all([renderPrivacyExclusionChoices("last_seen",false), renderPrivacyExclusionChoices("group_add",false), renderPrivacyExclusionChoices("profile_photo",false), renderPrivacyExclusionChoices("about",false), renderPrivacyExclusionChoices("links",false), renderStatusAudienceChoices(false)]);
  if (!isCurrent()) return;
  if (notifications.length) renderNotifications();
  updatePrivacySaveButtons();
}
async function savePrivacySettings() {
  if (!currentUser) return;
  const next = { user_id:currentUser.id, last_seen_visibility:privacyLastSeenSelect.value,
    online_visibility:privacyOnlineSelect.value, read_receipts_enabled:privacyReadReceiptsInput.checked,
    group_add_visibility:privacyGroupAddSelect.value, hide_notification_preview:privacyHidePreviewInput.checked,
    status_visibility:privacyStatusSelect.value, profile_photo_visibility:privacyProfilePhotoSelect.value,
    about_visibility:privacyAboutSelect.value, links_visibility:privacyLinksSelect.value, who_can_message:privacyWhoCanMessageSelect.value,
    message_expiry:privacyMessageExpirySelect.value, updated_at:new Date().toISOString() };
  const { error } = await supabase.from("privacy_settings").upsert(next,{onConflict:"user_id"});
  if (error) throw error;
  privacySettings = { ...privacySettings, ...next };
  privacySettingsLoaded = true;
  lastSeenExclusionsArea.hidden = next.last_seen_visibility !== "contacts_except";
  groupAddExclusionsArea.hidden = next.group_add_visibility !== "contacts_except";
  profilePhotoExclusionsArea.hidden = next.profile_photo_visibility !== "contacts_except";
  aboutExclusionsArea.hidden = next.about_visibility !== "contacts_except";
  linksExclusionsArea.hidden = next.links_visibility !== "contacts_except";
  statusExclusionsArea.hidden = !["contacts_except","only_share"].includes(next.status_visibility);
  statusAudienceHelp.textContent = next.status_visibility === "only_share"
    ? "حدد الأشخاص الذين سيتمكنون من مشاهدة حالاتك فقط."
    : "حدد الأشخاص الذين لن يتمكنوا من مشاهدة حالاتك.";
  announce("تم حفظ إعدادات الخصوصية.");
  await refreshVisiblePresence().catch(error => console.warn("تعذر تحديث الحضور بعد حفظ الخصوصية:", error.message));
  renderPeople();
  if (!privacySettings.read_receipts_enabled && !activeConversation?.is_group) {
    messagesList.querySelectorAll(".message-read-state").forEach(node => node.remove());
  }
  if (activeConversation) await loadMessages();
  if (notifications.length) renderNotifications();
}
async function loadPrivacyContacts() {
  if (!people.length) await loadPeople();
  const { data, error } = await supabase.from("conversations")
    .select("user_one,user_two")
    .eq("is_group", false)
    .or("user_one.eq." + currentUser.id + ",user_two.eq." + currentUser.id);
  if (error) throw error;
  const contactIds = new Set((data || []).map(row => row.user_one === currentUser.id ? row.user_two : row.user_one));
  return people.filter(person => contactIds.has(person.id));
}
async function renderChoiceList(list, selectedSet, title, focusTarget) {
  privacyContactPickerList.replaceChildren();
  privacyContactPickerTitle.textContent = title;
  const contacts = await loadPrivacyContacts();
  if (!contacts.length) {
    privacyContactPickerList.append(safeText("li","empty-item","لا توجد جهات اتصال في مرسال للاختيار منها."));
  } else {
    for (const person of contacts) {
      const li=document.createElement("li"),choice=document.createElement("label"),cb=document.createElement("input");
      choice.className="privacy-person-choice"; cb.type="checkbox"; cb.checked=selectedSet.has(person.id);
      cb.setAttribute("aria-label",displayName(person));
      cb.addEventListener("change",()=>{if(cb.checked)selectedSet.add(person.id);else selectedSet.delete(person.id);updatePrivacySaveButtons();});
      choice.append(cb,document.createTextNode(displayName(person))); li.append(choice); privacyContactPickerList.append(li);
    }
  }
  privacyContactPicker.hidden=false;
  document.body.classList.add("privacy-contact-picker-open");
  closePrivacyContactPickerButton.focus();
  activePrivacyPicker={focusTarget};
}
function closePrivacyContactPicker(restoreSelection=true) {
  if (!activePrivacyPicker) return;
  if (restoreSelection) {
    const key=activePrivacyPicker.key;
    if (key==="status") selectedStatusExclusions=new Set(storedStatusExclusions);
    else {
      const state=getPrivacyExclusionState(key);
      state.selected.clear(); for(const id of state.stored) state.selected.add(id);
    }
  }
  privacyContactPicker.hidden=true;
  document.body.classList.remove("privacy-contact-picker-open");
  const target=activePrivacyPicker.focusTarget;
  activePrivacyPicker=null;
  updatePrivacySaveButtons();
  target?.focus();
}
function privacySelectionChanged(selected, stored) {
  return selected.size !== stored.size || [...selected].some(id => !stored.has(id));
}
function updatePrivacySaveButtons() {
  const states = {
    last_seen: privacySelectionChanged(selectedLastSeenExclusions, storedLastSeenExclusions),
    group_add: privacySelectionChanged(selectedGroupAddExclusions, storedGroupAddExclusions),
    profile_photo: privacySelectionChanged(selectedProfilePhotoExclusions, storedProfilePhotoExclusions),
    about: privacySelectionChanged(selectedAboutExclusions, storedAboutExclusions),
    links: privacySelectionChanged(selectedLinksExclusions, storedLinksExclusions),
    status: privacySelectionChanged(selectedStatusExclusions, storedStatusExclusions)
  };
  for (const [key, button] of Object.entries({
    last_seen: saveLastSeenExclusionsButton,
    group_add: saveGroupAddExclusionsButton,
    profile_photo: saveProfilePhotoExclusionsButton,
    about: saveAboutExclusionsButton,
    links: saveLinksExclusionsButton,
    status: saveStatusExclusionsButton
  })) {
    if (button) button.disabled = !states[key] || privacySaveInProgress.has(key);
  }
  if (savePrivacyContactPickerButton) {
    const key = activePrivacyPicker?.key;
    savePrivacyContactPickerButton.disabled = !key || !states[key] || privacySaveInProgress.has(key);
  }
}
function getPrivacyExclusionState(settingKey) {
  const map = {
    last_seen:{list:lastSeenExclusionsList,selected:selectedLastSeenExclusions,stored:storedLastSeenExclusions},
    group_add:{list:groupAddExclusionsList,selected:selectedGroupAddExclusions,stored:storedGroupAddExclusions},
    profile_photo:{list:profilePhotoExclusionsList,selected:selectedProfilePhotoExclusions,stored:storedProfilePhotoExclusions},
    about:{list:aboutExclusionsList,selected:selectedAboutExclusions,stored:storedAboutExclusions},
    links:{list:linksExclusionsList,selected:selectedLinksExclusions,stored:storedLinksExclusions}
  };
  if(!map[settingKey])throw new Error("إعداد الخصوصية غير معروف.");
  return map[settingKey];
}
async function renderPrivacyExclusionChoices(settingKey, openPicker=true) {
  const {list,selected,stored}=getPrivacyExclusionState(settingKey);
  const {data,error}=await supabase.from("privacy_exclusions").select("excluded_user_id").eq("owner_id",currentUser.id).eq("setting_key",settingKey);
  if(error)throw error;
  stored.clear(); for(const row of data||[])stored.add(row.excluded_user_id);
  selected.clear(); for(const id of stored)selected.add(id);
  if(openPicker){
    await renderChoiceList(list,selected,({last_seen:"استثناءات آخر ظهور",group_add:"استثناءات إضافتك إلى المجموعات",profile_photo:"استثناءات صورة ملفك الشخصي",about:"استثناءات النبذة",links:"استثناءات رؤية الروابط"})[settingKey],({last_seen:privacyLastSeenSelect,group_add:privacyGroupAddSelect,profile_photo:privacyProfilePhotoSelect,about:privacyAboutSelect,links:privacyLinksSelect})[settingKey]);
    activePrivacyPicker.key=settingKey;
    updatePrivacySaveButtons();
  }
}
async function savePrivacyExclusionChoices(settingKey) {
  const {selected,stored}=getPrivacyExclusionState(settingKey);
  if (!privacySelectionChanged(selected, stored) || privacySaveInProgress.has(settingKey)) return;
  privacySaveInProgress.add(settingKey);
  updatePrivacySaveButtons();
  try {
  const added=[...selected].filter(id=>!stored.has(id));
  if(added.length){
    const {error}=await supabase.from("privacy_exclusions").insert(added.map(excluded_user_id=>({owner_id:currentUser.id,excluded_user_id,setting_key:settingKey})));
    if(error)throw error;
  }
  const removed=[...stored].filter(id=>!selected.has(id));
  if(removed.length){
    const {error}=await supabase.from("privacy_exclusions").delete().eq("owner_id",currentUser.id).eq("setting_key",settingKey).in("excluded_user_id",removed);
    if(error)throw error;
  }
  stored.clear(); for(const id of selected)stored.add(id);
  if(settingKey==="last_seen"){await refreshVisiblePresence().catch(()=>{});renderPeople();}
  if(settingKey==="profile_photo"){await Promise.all([loadPeople(),loadConversations()]);}
  if((settingKey==="about"||settingKey==="links")&&activePartner)await updateConversationInfo();
  announce("تم حفظ الاستثناءات.");
  closePrivacyContactPicker(false);
  } finally {
    privacySaveInProgress.delete(settingKey);
    updatePrivacySaveButtons();
  }
}

async function renderStatusAudienceChoices(openPicker=true) {
  if (!currentUser) return;
  const isOnlyShare = privacyStatusSelect.value === "only_share";
  const table = isOnlyShare ? "status_privacy_inclusions" : "status_privacy_exclusions";
  const idColumn = isOnlyShare ? "included_user_id" : "excluded_user_id";
  const {data,error}=await supabase.from(table).select(idColumn).eq("owner_id",currentUser.id);
  if(error)throw error;
  storedStatusExclusions = new Set((data||[]).map(row=>row[idColumn]));
  selectedStatusExclusions = new Set(storedStatusExclusions);
  if(openPicker){
    await renderChoiceList(statusExclusionsList,selectedStatusExclusions,privacySettings.status_visibility==="only_share"?"اختيار من يستطيع مشاهدة حالاتك":"استثناءات مشاهدة الحالات",privacyStatusSelect);
    activePrivacyPicker.key="status";
    updatePrivacySaveButtons();
  }
}
async function saveStatusExclusions() {
  if (!currentUser) return;
  if (!privacySelectionChanged(selectedStatusExclusions, storedStatusExclusions) || privacySaveInProgress.has("status")) return;
  privacySaveInProgress.add("status");
  updatePrivacySaveButtons();
  try {
    const isOnlyShare=privacySettings.status_visibility==="only_share";
    const table=isOnlyShare?"status_privacy_inclusions":"status_privacy_exclusions";
    const idColumn=isOnlyShare?"included_user_id":"excluded_user_id";
    const added=[...selectedStatusExclusions].filter(id=>!storedStatusExclusions.has(id));
    if(added.length){
      const {error}=await supabase.from(table).insert(added.map(id=>({owner_id:currentUser.id,[idColumn]:id})));
      if(error)throw error;
    }
    const removed=[...storedStatusExclusions].filter(id=>!selectedStatusExclusions.has(id));
    if(removed.length){
      const {error}=await supabase.from(table).delete().eq("owner_id",currentUser.id).in(idColumn,removed);
      if(error)throw error;
    }
    storedStatusExclusions=new Set(selectedStatusExclusions);
    announce("تم حفظ جمهور الحالات.");
    closePrivacyContactPicker(false);
  } catch(error){announce("تعذر حفظ جمهور الحالات: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{privacySaveInProgress.delete("status");updatePrivacySaveButtons();}
}
async function renderBlockedUsers() {
  if (!currentUser) return;
  const {data,error}=await supabase.from("user_blocks").select("blocked_id").eq("blocker_id",currentUser.id);
  if(error)throw error;
  blockedUsersList.replaceChildren();
  const ids=(data||[]).map(row=>row.blocked_id);
  if(!ids.length){blockedUsersList.append(safeText("li","empty-item","لا يوجد أشخاص محظورون."));return;}
  const {data:profiles,error:profileError}=await supabase.from("profiles").select("id,display_name").in("id",ids);
  if(profileError)throw profileError;
  const names=new Map((profiles||[]).map(row=>[row.id,row.display_name]));
  for(const id of ids){
    const li=document.createElement("li"),row=document.createElement("div");
    row.className="blocked-user-row"; row.append(safeText("span","blocked-user-name",names.get(id)||"مستخدم مرسال"));
    const button=safeText("button","quiet-button","إلغاء الحظر"); button.type="button";
    button.addEventListener("click",async()=>{
      button.disabled=true;
      const result=await supabase.from("user_blocks").delete().eq("blocker_id",currentUser.id).eq("blocked_id",id);
      if(result.error){button.disabled=false;announce("تعذر إلغاء الحظر: "+result.error.message,"error");return;}
      await renderBlockedUsers(); announce("تم إلغاء الحظر.");
    });
    row.append(button);li.append(row);blockedUsersList.append(li);
  }
}

function openSettings() {
  mersalTools.closeTool(false);
  mersalChannels.close();
  mersalPosts.close({ restoreFocus: false });
  mersalCommunities.close();
  if (!currentUser) return;
  closeHelpSupportForNavigation();
  closeNewChatForNavigation();
  statusView.hidden = true;
  document.body.classList.remove("status-open");
  if (toolsView) toolsView.hidden = true;
  document.body.classList.remove("tools-open");
  if (callsView) callsView.hidden = true;
  document.body.classList.remove("calls-open");
  // Close an active private or broadcast chat before opening the settings overlay.
  // The broadcast chat uses the same fullscreen body state and must run its own cleanup.
  if (document.body.classList.contains("chat-fullscreen") && backToChatsButton) {
    backToChatsButton.click();
  }
  settingsReturnFocus = document.activeElement;
  settingsEmail.value = currentUser.email || "";
  textSizeSelect.value = localStorage.getItem("mersal-text-size") || "normal";
  themeSelect.value = localStorage.getItem("mersal-theme") || "system";
  settingsLanguageSelect.value = localStorage.getItem("mersal-language") || "ar";
  applyTextSize(textSizeSelect.value);
  applyTheme(themeSelect.value);
  settingsHome.hidden = false;
  generalSettingsView.hidden = true;
  privacySettingsView.hidden = true;
  chatsSettingsView.hidden = true;
  profileSettingsView.hidden = true;
  accountSettingsView.hidden = true;
  settingsPanel.hidden = false;
  document.body.classList.add("settings-open");
  setActiveBottomTab("settings");
  $("#open-account-settings").focus();
}
async function loadOwnProfile() {
  const userId = currentUser?.id;
  if (!userId) return;
  const requestId = (loadOwnProfile.sequence = (loadOwnProfile.sequence || 0) + 1);
  const isCurrent = () => loadOwnProfile.sequence === requestId && currentUser?.id === userId;
  const visibleProfile = await supabase.rpc("get_visible_profiles",{p_user_ids:[userId]});
  if (!isCurrent()) return;
  if(visibleProfile.error)throw visibleProfile.error;
  const profile = visibleProfile.data?.[0] || null;
  displayNameInput.value=profile?.display_name||currentUser.email?.split("@")[0]||"";
  settingsAboutInput.value=profile?.about||"";
  updateSettingsAboutCount();
  profileSavedName = displayNameInput.value.trim();
  profileSavedAbout = settingsAboutInput.value.trim();
  updateProfileSaveButton();
  currentProfilePhotoPath = profile?.avatar_url && !/^https?:\/\//i.test(profile.avatar_url) ? profile.avatar_url : null;
  currentProfilePhotoExternal = Boolean(profile?.avatar_url && !currentProfilePhotoPath);
  const ownPhoto = await resolveProfileAvatar({ avatar_url: profile?.avatar_url || null });
  if (!isCurrent()) return;
  setProfilePhotoPreview(ownPhoto?.avatar_url || null);
}

let mersalTools = {
  closeTool() {},
  openTool() {
    announce(document.documentElement.lang === "en" ? "Tools are temporarily unavailable. Please try again later." : "الأدوات غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.", "error");
  }
};
let mersalChannels = { open() {}, close() {} };
let mersalCommunities = { open() {}, close() {} };
let mersalPosts = { open() {}, close() {} };
let toolsInitializationPromise = null;
let channelsInitializationPromise = null;
let communitiesInitializationPromise = null;
let postsInitializationPromise = null;

// Optional sections are downloaded only when opened. Keeping them out of the
// main module dependency graph lets the chat screen and saved session start first.
function ensureMersalTools() {
  if (!toolsInitializationPromise) {
    toolsInitializationPromise = import("./tools.js?v=20261204-driving-prototype-v1")
      .then(({ initMersalTools }) => {
        mersalTools = initMersalTools({ supabase, getCurrentUser: () => currentUser, announce, safeText });
        return mersalTools;
      })
      .catch(error => {
        console.error("Mersal tools could not be loaded:", error);
        announce("تعذر تحميل الأدوات. حاول فتحها مرة أخرى لاحقًا.", "error");
        return mersalTools;
      });
  }
  return toolsInitializationPromise;
}
function ensureMersalChannels() {
  if (!channelsInitializationPromise) {
    channelsInitializationPromise = import("./channels.js?v=20261116-voiceover-clean-v16")
      .then(({ initMersalChannels }) => {
        mersalChannels = initMersalChannels({ supabase, getCurrentUser: () => currentUser, getConversations: () => conversations, announce, safeText });
        return mersalChannels;
      })
      .catch(error => {
        console.error("Mersal channels could not be loaded:", error);
        announce("تعذر تحميل القنوات. حاول مرة أخرى لاحقًا.", "error");
        return mersalChannels;
      });
  }
  return channelsInitializationPromise;
}
function ensureMersalPosts() {
  if (!postsInitializationPromise) {
    postsInitializationPromise = import("./posts.js?v=20261121-voiceover-clean-v2")
      .then(({ initMersalPosts }) => {
        mersalPosts = initMersalPosts({ supabase, getCurrentUser: () => currentUser, announce, safeText });
        return mersalPosts;
      })
      .catch(error => {
        console.error("Mersal public posts could not be loaded:", error);
        announce("تعذر تحميل المنشورات العامة. حاول فتحها مرة أخرى لاحقًا.", "error");
        return mersalPosts;
      });
  }
  return postsInitializationPromise;
}
function ensureMersalCommunities() {
  if (!communitiesInitializationPromise) {
    communitiesInitializationPromise = import("./communities.js?v=20261116-voiceover-clean-v9")
      .then(({ initMersalCommunities }) => {
        mersalCommunities = initMersalCommunities({ supabase, getCurrentUser: () => currentUser, announce, safeText });
        return mersalCommunities;
      })
      .catch(error => {
        console.error("Mersal communities could not be loaded:", error);
        announce("تعذر تحميل المجتمعات. حاول فتحها مرة أخرى لاحقًا.", "error");
        return mersalCommunities;
      });
  }
  return communitiesInitializationPromise;
}
createChannelFromNewChatButton?.addEventListener("click", () => {
  void openChannelsTab().then(() => { document.querySelector("#channels-panel")?.classList.add("from-new-chat"); document.querySelector("#channel-create-button")?.click(); });
});
createCommunityFromNewChatButton?.addEventListener("click", () => {
  void openCommunitiesTab().then(() => { document.querySelector("#communities-panel")?.classList.add("from-new-chat"); document.querySelector("#community-create-button")?.click(); });
});
["#channel-create-cancel","#channels-close","#channel-create-save"].forEach(selector=>document.querySelector(selector)?.addEventListener("click",()=>document.querySelector("#channels-panel")?.classList.remove("from-new-chat")));["#community-create-cancel","#communities-close","#community-create-save"].forEach(selector=>document.querySelector(selector)?.addEventListener("click",()=>document.querySelector("#communities-panel")?.classList.remove("from-new-chat")));document.querySelector("#close-broadcast-panel")?.addEventListener("click",()=>document.querySelector("#broadcast-panel")?.classList.remove("from-new-chat"));
settingsLanguageSelect.addEventListener("change", () => {
  applyMersalLanguage(settingsLanguageSelect.value);
  updateChatPartnerPresence();
  updateGroupHeaderAccessibleLabel();
  announce(settingsLanguageSelect.value==="en"?"تم تغيير اللغة إلى الإنجليزية.":"تم تغيير اللغة إلى العربية.");
});
settingsTabButton.addEventListener("click", openSettings);
postsTabButton.addEventListener("click", openPostsTab);
channelsTabButton.addEventListener("click", openChannelsTab);
communitiesTabButton.addEventListener("click", openCommunitiesTab);
statusTabButton.addEventListener("click", openStatusTab);
toolsTabButton.addEventListener("click", openToolsTab);
callsTabButton.addEventListener("click", openCallsTab);

homeTabButton.addEventListener("click", returnToHomeTab);
callsSearchInput.addEventListener("input", renderCallsList);
refreshCallsButton.addEventListener("click", async () => {
  if (!currentUser) return;
  refreshCallsButton.disabled = true;
  try {
    await loadConversations();
    renderCallsList();
    await loadCallHistory();
  } catch (error) { announce("تعذر تحميل قائمة المكالمات: " + (error.message || "حاول مرة أخرى."), "error"); }
  finally { refreshCallsButton.disabled = false; }
});
function openLegalSettingsView(view, focusTarget) {
  settingsHome.hidden = true;
  accountSettingsView.hidden = true;
  profileSettingsView.hidden = true;
  privacySettingsView.hidden = true;
  chatsSettingsView.hidden = true;
  generalSettingsView.hidden = true;
  privacyPolicyView.hidden = view !== privacyPolicyView;
  termsOfServiceView.hidden = view !== termsOfServiceView;
  view.hidden = false;
  focusTarget?.focus();
}
function closeLegalSettingsView(view, returnButton) {
  view.hidden = true;
  settingsHome.hidden = false;
  returnButton?.focus();
}
privacyPolicyButton?.addEventListener("click", () => openLegalSettingsView(privacyPolicyView, backPrivacyPolicyButton));
termsOfServiceButton?.addEventListener("click", () => openLegalSettingsView(termsOfServiceView, backTermsOfServiceButton));
backPrivacyPolicyButton?.addEventListener("click", () => closeLegalSettingsView(privacyPolicyView, privacyPolicyButton));
backTermsOfServiceButton?.addEventListener("click", () => closeLegalSettingsView(termsOfServiceView, termsOfServiceButton));
privacyPolicyView?.addEventListener("keydown", event => {
  if (event.key === "Escape") closeLegalSettingsView(privacyPolicyView, privacyPolicyButton);
});
termsOfServiceView?.addEventListener("keydown", event => {
  if (event.key === "Escape") closeLegalSettingsView(termsOfServiceView, termsOfServiceButton);
});

openGeneralSettingsButton.addEventListener("click", () => {
  settingsHome.hidden = true; accountSettingsView.hidden = true; profileSettingsView.hidden = true; privacySettingsView.hidden = true; chatsSettingsView.hidden = true;
  generalSettingsView.hidden = false; backGeneralSettingsButton.focus();
});
openChatsSettingsButton.addEventListener("click", () => {
  settingsHome.hidden = true; accountSettingsView.hidden = true; profileSettingsView.hidden = true; privacySettingsView.hidden = true; generalSettingsView.hidden = true;
  loadChatSettings();
  chatsSettingsView.hidden = false;
  chatMessageTextSizeSelect.focus();
});
backChatsSettingsButton.addEventListener("click", () => {
  chatsSettingsView.hidden = true;
  settingsHome.hidden = false;
  openChatsSettingsButton.focus();
});
chatsSettingsView.addEventListener("keydown", event => {
  if (event.key === "Escape") backChatsSettingsButton.click();
});
chatMessageTextSizeSelect.addEventListener("change", () => {
  applyChatMessageTextSize(chatMessageTextSizeSelect.value);
  announce("تم تحديث حجم نص الرسائل.");
});
chatEnterToSendInput.addEventListener("change", () => {
  localStorage.setItem("mersal-chat-enter-to-send", String(chatEnterToSendInput.checked));
  announce(chatEnterToSendInput.checked ? "تم تشغيل الإرسال بالضغط على Enter." : "تم إيقاف الإرسال بالضغط على Enter.");
});
chatConfirmDeleteInput.addEventListener("change", () => {
  localStorage.setItem("mersal-chat-confirm-delete", String(chatConfirmDeleteInput.checked));
  announce(chatConfirmDeleteInput.checked ? "تم تشغيل تأكيد حذف الرسائل." : "تم إيقاف تأكيد حذف الرسائل.");
});
chatShowMessageTimeInput.addEventListener("change", () => {
  applyChatMessageTimeVisibility(chatShowMessageTimeInput.checked);
  announce(chatShowMessageTimeInput.checked ? "تم تشغيل إظهار وقت الرسائل." : "تم إيقاف إظهار وقت الرسائل.");
});
chatCompactLayoutInput.addEventListener("change", () => {
  applyChatCompactLayout(chatCompactLayoutInput.checked);
  announce(chatCompactLayoutInput.checked ? "تم تفعيل العرض المضغوط للرسائل." : "تم إيقاف العرض المضغوط للرسائل.");
});
privacySettingsView.addEventListener("keydown", event => {
  if (event.key === "Escape") backPrivacySettingsButton.click();
});
openPrivacySettingsButton.addEventListener("click", async () => {
  settingsHome.hidden=true; accountSettingsView.hidden=true; profileSettingsView.hidden=true; generalSettingsView.hidden=true; chatsSettingsView.hidden=true;
  privacySettingsView.hidden=false;
  try { await loadPrivacySettings(); privacyLastSeenSelect.focus(); }
  catch(error){announce("تعذر تحميل إعدادات الخصوصية: "+error.message,"error");}
});
backPrivacySettingsButton.addEventListener("click",()=>{privacySettingsView.hidden=true;settingsHome.hidden=false;openPrivacySettingsButton.focus();});
openBlockedUsersButton.addEventListener("click", async () => {
  privacySettingsView.hidden=true;
  blockedUsersView.hidden=false;
  try { await renderBlockedUsers(); backBlockedUsersButton.focus(); }
  catch(error){announce("تعذر تحميل قائمة الأشخاص المحظورين: "+(error.message||"حاول مرة أخرى."),"error");}
});
backBlockedUsersButton.addEventListener("click",()=>{blockedUsersView.hidden=true;privacySettingsView.hidden=false;openBlockedUsersButton.focus();});
for(const control of [privacyLastSeenSelect,privacyOnlineSelect,privacyReadReceiptsInput,privacyGroupAddSelect,privacyHidePreviewInput,privacyStatusSelect,privacyProfilePhotoSelect,privacyAboutSelect,privacyLinksSelect,privacyWhoCanMessageSelect,privacyMessageExpirySelect]){
  control.addEventListener("change",async()=>{
    try{
      await savePrivacySettings();
      if(control===privacyLastSeenSelect && privacyLastSeenSelect.value==="contacts_except")await renderPrivacyExclusionChoices("last_seen");
      if(control===privacyGroupAddSelect && privacyGroupAddSelect.value==="contacts_except")await renderPrivacyExclusionChoices("group_add");
      if(control===privacyProfilePhotoSelect && privacyProfilePhotoSelect.value==="contacts_except")await renderPrivacyExclusionChoices("profile_photo");
      if(control===privacyAboutSelect && privacyAboutSelect.value==="contacts_except")await renderPrivacyExclusionChoices("about");
      if(control===privacyLinksSelect && privacyLinksSelect.value==="contacts_except")await renderPrivacyExclusionChoices("links");
      if(control===privacyStatusSelect && ["contacts_except","only_share"].includes(privacyStatusSelect.value))await renderStatusAudienceChoices();
    }catch(error){
      privacyLastSeenSelect.value=privacySettings.last_seen_visibility;
      privacyOnlineSelect.value=["everyone","same_as_last_seen"].includes(privacySettings.online_visibility)?privacySettings.online_visibility:"same_as_last_seen";
      privacyReadReceiptsInput.checked=privacySettings.read_receipts_enabled;
      privacyLinksSelect.value=privacySettings.links_visibility||"everyone";
      privacyGroupAddSelect.value=privacySettings.group_add_visibility;
      privacyHidePreviewInput.checked=privacySettings.hide_notification_preview;
      privacyStatusSelect.value=privacySettings.status_visibility;
      privacyProfilePhotoSelect.value=privacySettings.profile_photo_visibility||"everyone";
      privacyAboutSelect.value=privacySettings.about_visibility||"everyone";
      profilePhotoExclusionsArea.hidden=privacySettings.profile_photo_visibility!=="contacts_except";
      aboutExclusionsArea.hidden=privacySettings.about_visibility!=="contacts_except";
      lastSeenExclusionsArea.hidden=privacySettings.last_seen_visibility!=="contacts_except";
      groupAddExclusionsArea.hidden=privacySettings.group_add_visibility!=="contacts_except";
      statusExclusionsArea.hidden=!["contacts_except","only_share"].includes(privacySettings.status_visibility);
      statusAudienceHelp.textContent=privacySettings.status_visibility==="only_share"
        ? "حدد الأشخاص الذين سيتمكنون من مشاهدة حالاتك فقط."
        : "حدد الأشخاص الذين لن يتمكنوا من مشاهدة حالاتك.";
      announce("تعذر حفظ إعداد الخصوصية: "+error.message,"error");
    }
  });
}
saveLastSeenExclusionsButton.addEventListener("click",()=>void savePrivacyExclusionChoices("last_seen").catch(error=>announce("تعذر الحفظ: "+error.message,"error")));
saveGroupAddExclusionsButton.addEventListener("click",()=>void savePrivacyExclusionChoices("group_add").catch(error=>announce("تعذر الحفظ: "+error.message,"error")));
saveProfilePhotoExclusionsButton.addEventListener("click",()=>void savePrivacyExclusionChoices("profile_photo").catch(error=>announce("تعذر الحفظ: "+error.message,"error")));
saveAboutExclusionsButton.addEventListener("click",()=>void savePrivacyExclusionChoices("about").catch(error=>announce("تعذر الحفظ: "+error.message,"error")));
saveLinksExclusionsButton.addEventListener("click",()=>void savePrivacyExclusionChoices("links").catch(error=>announce("تعذر الحفظ: "+error.message,"error")));
saveStatusExclusionsButton.addEventListener("click",()=>{void saveStatusExclusions();});
closePrivacyContactPickerButton.addEventListener("click",()=>closePrivacyContactPicker(true));
savePrivacyContactPickerButton.addEventListener("click",()=>{
  if(!activePrivacyPicker)return;
  if(activePrivacyPicker.key==="status") void saveStatusExclusions();
  else void savePrivacyExclusionChoices(activePrivacyPicker.key).catch(error=>announce("تعذر الحفظ: "+error.message,"error"));
});
backGeneralSettingsButton.addEventListener("click", () => {
  generalSettingsView.hidden = true;
  settingsHome.hidden = false;
  openGeneralSettingsButton.focus();
});

const profileLinkLabelInput = $("#profile-link-label");
const profileLinkUrlInput = $("#profile-link-url");
const addProfileLinkButton = $("#add-profile-link");
const profileLinksList = $("#profile-links-list");
let editingProfileLinkId = null;
async function renderOwnProfileLinks() {
  if (!currentUser) return;
  const owner = currentUser.id;
  const { data, error } = await supabase.from("profile_links").select("id,label,url,sort_order").eq("user_id", owner).order("sort_order").order("created_at");
  if (owner !== currentUser?.id) return;
  if (error) throw error;
  profileLinksList.replaceChildren();
  if (!(data || []).length) {
    profileLinksList.append(safeText("li","empty-item","لا توجد روابط مضافة."));
    return;
  }
  for (const link of data) {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = link.label || link.url;
    const edit = document.createElement("button");
    edit.type = "button"; edit.className = "quiet-button"; edit.textContent = "تعديل"; edit.setAttribute("aria-label", (localStorage.getItem("mersal-language")==="en" ? "Edit link: " : "تعديل الرابط: ") + (link.label || link.url));
    edit.addEventListener("click", () => {
      editingProfileLinkId = link.id;
      profileLinkLabelInput.value = link.label || "";
      profileLinkUrlInput.value = link.url;
      addProfileLinkButton.textContent = "حفظ الرابط";
      profileLinkLabelInput.focus();
    });
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "quiet-button"; remove.textContent = "حذف الرابط"; remove.setAttribute("aria-label", (localStorage.getItem("mersal-language")==="en" ? "Delete link: " : "حذف الرابط: ") + (link.label || link.url));
    remove.addEventListener("click", async () => {
      try {
        const result = await supabase.from("profile_links").delete().eq("id", link.id).eq("user_id", owner);
        if (result.error) throw result.error;
        if (owner !== currentUser?.id) return;
        announce("تم حذف الرابط.");
        await renderOwnProfileLinks();
      } catch (error) { announce("تعذر حذف الرابط. " + (error.message || ""), "error"); }
    });
    li.append(label,edit,remove);
    profileLinksList.append(li);
  }
}
addProfileLinkButton.addEventListener("click", async () => {
  const owner = currentUser?.id;
  if (!owner) return;
  const label = profileLinkLabelInput.value.trim();
  const rawUrl = profileLinkUrlInput.value.trim();
  if (!rawUrl) { announce("أدخل الرابط أولًا.","error"); profileLinkUrlInput.focus(); return; }
  let url;
  try {
    const parsed = new URL(rawUrl);
    if (!["http:","https:"].includes(parsed.protocol) || !parsed.hostname) throw new Error();
    url = parsed.href;
  } catch { announce("اكتب رابطًا صحيحًا يبدأ بـ https:// أو http://","error"); profileLinkUrlInput.focus(); return; }
  addProfileLinkButton.disabled = true;
  try {
    const payload = { user_id:owner,label,url,sort_order:0 };
    const result = editingProfileLinkId
      ? await supabase.from("profile_links").update({label,url}).eq("id",editingProfileLinkId).eq("user_id",owner)
      : await supabase.from("profile_links").insert(payload);
    if (result.error) throw result.error;
    if (owner !== currentUser?.id) return;
    editingProfileLinkId = null;
    profileLinkLabelInput.value = ""; profileLinkUrlInput.value = "";
    addProfileLinkButton.textContent = "إضافة رابط";
    announce("تم حفظ الرابط.");
    await renderOwnProfileLinks();
  } catch (error) { announce("تعذر حفظ الرابط. " + (error.message || ""), "error"); }
  finally { addProfileLinkButton.disabled = false; }
});

openProfileSettingsButton.addEventListener("click", async () => {
  settingsHome.hidden = true; accountSettingsView.hidden = true; generalSettingsView.hidden = true; privacySettingsView.hidden = true; chatsSettingsView.hidden = true;
  profileSettingsView.hidden = false;
  try { await Promise.all([loadOwnProfile(),renderOwnProfileLinks()]); displayNameInput.focus(); }
  catch (error) { announce("تعذر تحميل الملف الشخصي: " + error.message, "error"); }
});
backProfileSettingsButton.addEventListener("click", () => {
  profileSettingsView.hidden = true; settingsHome.hidden = false; openProfileSettingsButton.focus();
});
$("#open-account-settings").addEventListener("click", () => {
  settingsHome.hidden = true; generalSettingsView.hidden = true; privacySettingsView.hidden = true; chatsSettingsView.hidden = true; profileSettingsView.hidden = true;
  accountSettingsView.hidden = false; settingsEmail.focus();
});
$("#back-settings-home").addEventListener("click", () => { accountSettingsView.hidden = true; settingsHome.hidden = false; $("#open-account-settings").focus(); });
accountLogoutButton.addEventListener("click", async () => {
  accountLogoutButton.disabled = true;
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) announce("تعذر تسجيل الخروج: " + error.message, "error");
  else {
    settingsPanel.hidden = true;
    showLoggedOut("تم تسجيل الخروج.");
  }
  accountLogoutButton.disabled = false;
});
function openDeleteAccountPanel() {
  deleteAccountConfirmation.value = "";
  confirmDeleteAccountButton.disabled = true;
  deleteAccountPanel.hidden = false;
  deleteAccountConfirmation.focus();
}
function closeDeleteAccountPanel() {
  deleteAccountPanel.hidden = true;
  deleteAccountButton.focus();
}
deleteAccountButton.addEventListener("click", openDeleteAccountPanel);
closeDeleteAccountButton.addEventListener("click", closeDeleteAccountPanel);
cancelDeleteAccountButton.addEventListener("click", closeDeleteAccountPanel);
deleteAccountConfirmation.addEventListener("input", () => {
  confirmDeleteAccountButton.disabled = deleteAccountConfirmation.value.trim() !== "حذف حسابي";
});
deleteAccountPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") closeDeleteAccountPanel();
});
confirmDeleteAccountButton.addEventListener("click", async () => {
  if (!currentUser || deleteAccountConfirmation.value.trim() !== "حذف حسابي") return;
  confirmDeleteAccountButton.disabled = true;
  closeDeleteAccountButton.disabled = true;
  cancelDeleteAccountButton.disabled = true;
  try {
    const { error } = await supabase.functions.invoke("delete-account", {
      body: { confirmation: "حذف حسابي" }
    });
    if (error) throw error;
    deleteAccountPanel.hidden = true;
    await supabase.auth.signOut();
    showLoggedOut("تم حذف الحساب نهائيًا.");
  } catch (error) {
    announce("تعذر حذف الحساب: " + (error?.message || "حاول مرة أخرى."), "error");
    confirmDeleteAccountButton.disabled = false;
  } finally {
    closeDeleteAccountButton.disabled = false;
    cancelDeleteAccountButton.disabled = false;
  }
});
settingsPanel.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!privacyPolicyView.hidden) {
    closeLegalSettingsView(privacyPolicyView, privacyPolicyButton);
    return;
  }
  if (!termsOfServiceView.hidden) {
    closeLegalSettingsView(termsOfServiceView, termsOfServiceButton);
    return;
  }
  if (!profileSettingsView.hidden) {
    profileSettingsView.hidden = true;
    settingsHome.hidden = false;
    openProfileSettingsButton.focus();
    return;
  }
  if (!accountSettingsView.hidden) {
    accountSettingsView.hidden = true;
    settingsHome.hidden = false;
    $("#open-account-settings").focus();
    return;
  }
  if (!chatsSettingsView.hidden) {
    chatsSettingsView.hidden = true;
    settingsHome.hidden = false;
    openChatsSettingsButton.focus();
    return;
  }
  if (!privacySettingsView.hidden) {
    privacySettingsView.hidden = true;
    settingsHome.hidden = false;
    openPrivacySettingsButton.focus();
    return;
  }
  if (!generalSettingsView.hidden) {
    generalSettingsView.hidden = true;
    settingsHome.hidden = false;
    openGeneralSettingsButton.focus();
    return;
  }
  settingsPanel.hidden = true;
  document.body.classList.remove("settings-open");
  setActiveBottomTab("home");
  settingsReturnFocus?.focus?.();
});
textSizeSelect.addEventListener("change", () => {
  applyTextSize(textSizeSelect.value);
  localStorage.setItem("mersal-text-size", textSizeSelect.value);
});
themeSelect.addEventListener("change", () => {
  applyTheme(themeSelect.value);
  localStorage.setItem("mersal-theme", themeSelect.value);
});
window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", () => {
  if ((localStorage.getItem("mersal-theme") || "system") === "system") applyTheme("system");
});
chooseProfilePhotoButton.addEventListener("click", () => profilePhotoInput.click());
let pendingProfilePhotoFile = null;
let pendingProfilePhotoPreviewUrl = null;
const saveProfilePhotoButton = document.createElement("button");
saveProfilePhotoButton.id = "save-profile-photo";
saveProfilePhotoButton.type = "button";
saveProfilePhotoButton.className = "primary-button";
saveProfilePhotoButton.textContent = "حفظ الصورة";
saveProfilePhotoButton.disabled = true;
removeProfilePhotoButton.after(saveProfilePhotoButton);
profilePhotoInput.addEventListener("change", () => {
  const file = profilePhotoInput.files?.[0];
  profilePhotoInput.value = "";
  if (!file || !currentUser) return;
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) {
    announce("اختر صورة بصيغة JPG أو PNG أو WebP أو GIF.", "error");
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    announce("حجم الصورة يجب ألا يتجاوز 50 ميغابايت.", "error");
    return;
  }
  if (pendingProfilePhotoPreviewUrl) URL.revokeObjectURL(pendingProfilePhotoPreviewUrl);
  pendingProfilePhotoFile = file;
  pendingProfilePhotoPreviewUrl = URL.createObjectURL(file);
  setProfilePhotoPreview(pendingProfilePhotoPreviewUrl);
  saveProfilePhotoButton.disabled = false;
  announce("تم اختيار الصورة. اضغط حفظ الصورة لتطبيقها.");
});
saveProfilePhotoButton.addEventListener("click", async () => {
  const file = pendingProfilePhotoFile;
  if (!file || !currentUser) return;
  chooseProfilePhotoButton.disabled = true;
  removeProfilePhotoButton.disabled = true;
  saveProfilePhotoButton.disabled = true;
  announce("جارٍ حفظ الصورة الشخصية…");
  let uploadedPath = null;
  let profileUpdated = false;
  try {
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[file.type];
    uploadedPath = currentUser.id + "/" + crypto.randomUUID() + "." + extension;
    const { error: uploadError } = await supabase.storage.from("mersal-profile-photos").upload(uploadedPath, file, {
      contentType: file.type, upsert: false
    });
    if (uploadError) throw uploadError;
    const { data: signed, error: signedError } = await supabase.storage.from("mersal-profile-photos").createSignedUrl(uploadedPath, 3600);
    if (signedError) throw signedError;
    const { error: updateError } = await supabase.from("profiles").update({
      avatar_url: uploadedPath, updated_at: new Date().toISOString()
    }).eq("id", currentUser.id);
    if (updateError) throw updateError;
    profileUpdated = true;
    const previousPath = currentProfilePhotoPath;
    currentProfilePhotoPath = uploadedPath;
    currentProfilePhotoExternal = false;
    setProfilePhotoPreview(signed.signedUrl);
    pendingProfilePhotoFile = null;
    if (pendingProfilePhotoPreviewUrl) URL.revokeObjectURL(pendingProfilePhotoPreviewUrl);
    pendingProfilePhotoPreviewUrl = null;
    saveProfilePhotoButton.disabled = true;
    if (previousPath && previousPath !== uploadedPath) {
      const { error: removeError } = await supabase.storage.from("mersal-profile-photos").remove([previousPath]);
      if (removeError) console.warn("تعذر حذف الصورة السابقة:", removeError.message);
    }
    await Promise.all([loadPeople(), loadConversations()]);
    announce("تم حفظ الصورة الشخصية.");
  } catch (error) {
    if (uploadedPath && !profileUpdated) await supabase.storage.from("mersal-profile-photos").remove([uploadedPath]).catch(() => {});
    saveProfilePhotoButton.disabled = !pendingProfilePhotoFile;
    announce("تعذر حفظ الصورة الشخصية: " + (error.message || "حاول مرة أخرى."), "error");
  } finally {
    chooseProfilePhotoButton.disabled = false;
    removeProfilePhotoButton.disabled = false;
  }
});
removeProfilePhotoButton.addEventListener("click", async () => {
  if (!currentUser || (!currentProfilePhotoPath && !currentProfilePhotoExternal)) return;
  removeProfilePhotoButton.disabled = true;
  chooseProfilePhotoButton.disabled = true;
  try {
    const previousPath = currentProfilePhotoPath;
    const { error } = await supabase.from("profiles").update({
      avatar_url: null, updated_at: new Date().toISOString()
    }).eq("id", currentUser.id);
    if (error) throw error;
    if (previousPath) {
      const { error: removeError } = await supabase.storage.from("mersal-profile-photos").remove([previousPath]);
      if (removeError) console.warn("تعذر حذف ملف الصورة السابقة:", removeError.message);
    }
    currentProfilePhotoPath = null;
    currentProfilePhotoExternal = false;
    setProfilePhotoPreview(null);
    await Promise.all([loadPeople(), loadConversations()]);
    announce("تمت إزالة الصورة الشخصية.");
  } catch (error) {
    announce("تعذرت إزالة الصورة الشخصية: " + (error.message || "حاول مرة أخرى."), "error");
  } finally {
    removeProfilePhotoButton.disabled = false;
    chooseProfilePhotoButton.disabled = false;
  }
});
settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser || profileNameSaveInProgress) return;
  const name = displayNameInput.value.trim();
  if (name.length < 2 || name.length > 40) {
    announce("الاسم يجب أن يكون بين حرفين و40 حرفًا.", "error");
    displayNameInput.focus();
    return;
  }
  if (profileSavedName === name) return;
  const owner = currentUser.id;
  profileNameSaveInProgress = true;
  updateProfileSaveButton();
  try {
    const { error } = await supabase.from("profiles").update({
      display_name: name, updated_at: new Date().toISOString()
    }).eq("id", owner);
    if (error) throw error;
    if (owner !== currentUser?.id) return;
    profileSavedName = name;
    await Promise.allSettled([loadPeople(), loadConversations()]);
    announce("تم حفظ الاسم.", "success");
  } catch (error) {
    announce("تعذر حفظ الاسم: " + (error.message || "حاول مرة أخرى."), "error");
  } finally {
    profileNameSaveInProgress = false;
    updateProfileSaveButton();
  }
});
applyTextSize(localStorage.getItem("mersal-text-size") || "normal");
applyTheme(localStorage.getItem("mersal-theme") || "system");

function finishOAuthPopup() {
  if (!isMersalAuthPopup || !window.opener) return;
  try {
    window.opener.postMessage({ type: "mersal-auth-complete" }, window.location.origin);
  } catch (error) {
    console.warn("Could not notify the original Mersal window:", error);
  }
  window.close();
}
let sessionHandlingQueue = Promise.resolve();
function queueSessionHandling(session, event = "UNKNOWN") {
  sessionHandlingQueue = sessionHandlingQueue
    .then(async () => {
      await handleSession(session, event);
      await processPendingGroupInvite();
    })
    .catch(error => {
      console.error("Mersal session handling failed:", error);
      announce("تعذر إكمال تسجيل الدخول: " + (error?.message || "حاول مرة أخرى."), "error");
      finishStartup();
    });
  return sessionHandlingQueue;
}
window.addEventListener("message", event => {
  if (event.origin !== window.location.origin || event.data?.type !== "mersal-auth-complete") return;
  void supabase.auth.getSession().then(({ data, error }) => {
    if (error) announce("تعذر استعادة جلسة تسجيل الدخول: " + error.message, "error");
    else void queueSessionHandling(data.session, "SIGNED_IN");
  });
});
window.addEventListener("focus", () => {
  if (!authPanel.hidden) loginButton.disabled = false;
});

loginButton.addEventListener("click", async () => {
  loginButton.disabled = true;
  announce("جارٍ فتح Google لتسجيل الدخول…");
  // Opening the OAuth window synchronously keeps the callback in the installed iOS web app.
  // The parent window remains available to receive the resulting Supabase session.
  const authWindow = window.open("about:blank", "mersal-google-auth");
  if (authWindow) authWindow.name = "mersal-google-auth";
  try {
    const redirectTo = new URL(window.location.href).toString();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" }
      }
    });
    if (error) throw error;
    if (!data?.url) throw new Error("تعذر الحصول على رابط تسجيل الدخول من Google.");
    if (authWindow && !authWindow.closed) authWindow.location.replace(data.url);
    else window.location.assign(data.url);
  } catch (error) {
    try { authWindow?.close(); } catch {}
    announce("تعذر بدء تسجيل الدخول: " + (error?.message || "خطأ غير معروف"), "error");
    loginButton.disabled = false;
  }
});

async function loadPeople() {
  const userId = currentUser?.id;
  if (!userId) return;
  const requestId = (loadPeople.sequence = (loadPeople.sequence || 0) + 1);
  const isCurrent = () => loadPeople.sequence === requestId && currentUser?.id === userId;
  const { data, error } = await supabase.from("profiles")
    .select("id,display_name")
    .neq("id", userId)
    .order("display_name", { ascending: true })
    .limit(100);
  if (!isCurrent()) return;
  if (error) throw error;
  const ids=(data||[]).map(person=>person.id);
  let visibleProfiles=[];
  if(ids.length){
    const result=await supabase.rpc("get_visible_profiles",{p_user_ids:ids});
    if (!isCurrent()) return;
    if(result.error)throw result.error;
    visibleProfiles=result.data||[];
  }
  visibleProfiles = await resolveProfileAvatars(visibleProfiles);
  if (!isCurrent()) return;
  const visibleMap=new Map(visibleProfiles.map(profile=>[profile.id,profile]));
  people=(data||[]).map(person=>({...person,...(visibleMap.get(person.id)||{})}));
  renderPeople();
}

let usernameSearchTimer, usernameSearchSequence=0;
let newChatSearchResults=[];
async function searchPeople(){
 const raw=peopleSearch.value.trim(),term=raw.replace(/^@/,"").toLowerCase(),seq=++usernameSearchSequence,owner=currentUser?.id;
 newChatSearchResults=[];
 if(!owner||term.length<2){renderPeople();return;}
 const isCurrent=()=>seq===usernameSearchSequence&&owner===currentUser?.id&&peopleSearch.value.trim()===raw;
 const results=[];
 if(!raw.startsWith("@")){
  const matches=await supabase.from("profiles").select("id,display_name").neq("id",owner).ilike("display_name",`%${term.replace(/[\\%_]/g,"\\$&")}%`).order("display_name",{ascending:true}).limit(30);
  if(!isCurrent())return;
  if(!matches.error&&matches.data?.length){
   const visible=await supabase.rpc("get_visible_profiles",{p_user_ids:matches.data.map(p=>p.id)});
   if(!isCurrent())return;
   if(!visible.error){
    const visibleMap=new Map((visible.data||[]).map(p=>[p.id,p]));
    for(const profile of matches.data){const allowed=visibleMap.get(profile.id);if(allowed)results.push({...profile,...allowed});}
   }
  }
 }
 if(/^[a-z0-9_]{3,30}$/.test(term)){
  const found=await supabase.rpc("find_user_by_username",{p_username:term});
  if(!isCurrent())return;
  const id=found.data?.[0]?.user_id;
  if(!found.error&&id&&id!==owner&&!results.some(p=>p.id===id)){
   const visible=await supabase.rpc("get_visible_profiles",{p_user_ids:[id]});
   if(!isCurrent())return;
   if(!visible.error&&visible.data?.length){
    const [person]=await resolveProfileAvatars(visible.data);
    if(person)results.push({...person,username:term});
   }
  }
 }
 if(!isCurrent())return;
 newChatSearchResults=await resolveProfileAvatars(results);
 if(!isCurrent())return;
 renderPeople();
}
function renderPeople(){
 const raw=peopleSearch.value.trim(),term=raw.toLocaleLowerCase();peopleList.replaceChildren();
 if(term.length<2){peopleList.append(safeText("li","empty-item","اكتب اسم الشخص أو اسم المستخدم للبحث."));return;}
 if(!newChatSearchResults.length){peopleList.append(safeText("li","empty-item","لا يوجد أشخاص بهذا الاسم أو اسم المستخدم."));return;}
 for(const person of newChatSearchResults){
  const item=document.createElement("li"),button=document.createElement("button");
  button.type="button";button.className="person-button";appendProfileAvatar(button,person);
  button.append(safeText("span","person-button-name",displayName(person)));
  if(person.username)button.append(safeText("span","person-button-username","@"+person.username));
  if(onlineUserIds.has(person.id))button.append(safeText("span","person-button-presence","متصل الآن"));
  button.addEventListener("click",()=>{closeNewChat();void openConversation(person);});item.append(button);peopleList.append(item);
 }
}
let groupPeopleSearchTimer,groupPeopleSearchSequence=0,groupPeopleResults=[];
async function searchGroupPeople(){
 const raw=groupPeopleSearch.value.trim(),term=raw.toLocaleLowerCase(),seq=++groupPeopleSearchSequence,owner=currentUser?.id;
 groupPeopleResults=[];
 if(!owner||term.length<2){renderGroupPeople();return;}
 const matches=await supabase.from("profiles").select("id,display_name").neq("id",owner)
  .ilike("display_name",`%${term.replace(/[\\%_]/g,"\\$&")}%`)
  .order("display_name",{ascending:true}).limit(30);
 if(seq!==groupPeopleSearchSequence||owner!==currentUser?.id||groupPeopleSearch.value.trim()!==raw)return;
 if(matches.error)throw matches.error;
 const ids=(matches.data||[]).map(p=>p.id);
 if(ids.length){
  const visible=await supabase.rpc("get_visible_profiles",{p_user_ids:ids});
  if(seq!==groupPeopleSearchSequence||owner!==currentUser?.id||groupPeopleSearch.value.trim()!==raw)return;
  if(visible.error)throw visible.error;
  const visibleMap=new Map((visible.data||[]).map(p=>[p.id,p]));
  groupPeopleResults=await resolveProfileAvatars((matches.data||[]).filter(p=>visibleMap.has(p.id)).map(p=>({...p,...visibleMap.get(p.id)})));
 }
 if(seq!==groupPeopleSearchSequence||owner!==currentUser?.id||groupPeopleSearch.value.trim()!==raw)return;
 renderGroupPeople();
}
function renderGroupPeople(){
 const term=groupPeopleSearch.value.trim();groupPeopleList.replaceChildren();
 if(term.length<2){groupPeopleList.append(safeText("li","empty-item","اكتب اسم الشخص للبحث."));return;}
 if(!groupPeopleResults.length){groupPeopleList.append(safeText("li","empty-item","لا يوجد أشخاص بهذا الاسم."));return;}
 for(const person of groupPeopleResults){
   const item=document.createElement("li"),label=document.createElement("label");
   label.className="group-person-choice";
   const cb=document.createElement("input");cb.type="checkbox";cb.checked=selectedGroupMembers.has(person.id);
   cb.addEventListener("change",()=>{if(cb.checked)selectedGroupMembers.add(person.id);else selectedGroupMembers.delete(person.id);});
   label.append(cb);
   appendProfileAvatar(label,person);
   label.append(document.createTextNode(displayName(person)));
   item.append(label);groupPeopleList.append(item);
 }
}

function updateBroadcastSelectedCount() {
  const english = document.documentElement.lang === "en";
  const count = selectedBroadcastRecipients.size;
  broadcastSelectedCount.textContent = english
    ? (count ? count + (count === 1 ? " recipient selected" : " recipients selected") : "No recipients selected")
    : (count ? "تم اختيار " + count + " مستلم" : "لم يتم اختيار مستلمين");
}
function renderBroadcastPeople() {
  const english = document.documentElement.lang === "en";
  const term = broadcastPeopleSearch.value.trim().toLocaleLowerCase();
  broadcastPeopleList.replaceChildren();
  if (term.length < 2) {
    broadcastPeopleList.append(safeText("li", "empty-item", english ? "Enter a person's name to search." : "اكتب اسم الشخص للبحث."));
    return;
  }
  const filtered = people.filter(person => displayName(person).toLocaleLowerCase().includes(term));
  if (!filtered.length) {
    broadcastPeopleList.append(safeText("li", "empty-item", english ? "No people found." : "لا يوجد أشخاص بهذا الاسم."));
    return;
  }
  for (const person of filtered) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    label.className = "broadcast-person-choice";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selectedBroadcastRecipients.has(person.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedBroadcastRecipients.add(person.id);
      else selectedBroadcastRecipients.delete(person.id);
      updateBroadcastSelectedCount();
    });
    label.append(checkbox);
    appendProfileAvatar(label, person);
    label.append(document.createTextNode(displayName(person)));
    item.append(label);
    broadcastPeopleList.append(item);
  }
}
async function loadBroadcastLists() {
  const english = document.documentElement.lang === "en";
  const userId = currentUser?.id;
  if (!userId || broadcastPanel.hidden) return;
  const loadId = ++broadcastListLoadSequence;
  broadcastLists.replaceChildren();
  const { data: lists, error } = await supabase.from("broadcast_lists")
    .select("id,name,created_at").eq("owner_id", userId).order("created_at", { ascending: false });
  if (loadId !== broadcastListLoadSequence || currentUser?.id !== userId || broadcastPanel.hidden) return;
  if (error) {
    broadcastLists.append(safeText("li", "empty-item", english ? "Could not load broadcast lists." : "تعذر تحميل قوائم الرسائل الجماعية."));
    return;
  }
  if (!lists?.length) {
    broadcastLists.append(safeText("li", "empty-item", english ? "No broadcast lists yet." : "لا توجد قوائم رسائل جماعية بعد."));
    return;
  }
  const { data: members, error: membersError } = await supabase.from("broadcast_list_members")
    .select("broadcast_list_id,recipient_id").in("broadcast_list_id", lists.map(list => list.id));
  if (loadId !== broadcastListLoadSequence || currentUser?.id !== userId || broadcastPanel.hidden) return;
  if (membersError) {
    broadcastLists.append(safeText("li", "empty-item", english ? "Could not load broadcast recipients." : "تعذر تحميل مستلمي قوائم الرسائل الجماعية."));
    return;
  }
  const counts = new Map();
  for (const member of members || []) counts.set(member.broadcast_list_id, (counts.get(member.broadcast_list_id) || 0) + 1);
  for (const list of lists) {
    const item = document.createElement("li");
    item.className = "broadcast-list-item";
    const send = safeText("button", "broadcast-list-send", list.name + " — " + (counts.get(list.id) || 0) + (english ? " recipients" : " مستلمين"));
    send.type = "button";
    send.dataset.broadcastListId = list.id;
    send.dataset.broadcastListName = list.name;
    send.dataset.broadcastMemberCount = String(counts.get(list.id) || 0);
    // Broadcast list opening is handled by broadcast-chat.js; keep this button out of the legacy prompt-based sender.
    const edit = safeText("button", "quiet-button", english ? "Edit" : "تعديل القائمة");
    edit.type = "button";
    edit.setAttribute("aria-label", (english ? "Edit broadcast list " : "تعديل قائمة الرسائل الجماعية ") + list.name);
    edit.addEventListener("click", async () => {
      if (currentUser?.id !== userId || broadcastPanel.hidden) return;
      edit.disabled = true;
      try {
        const memberResult = await supabase.from("broadcast_list_members").select("recipient_id").eq("broadcast_list_id", list.id);
        if (currentUser?.id !== userId || broadcastPanel.hidden) return;
        if (memberResult.error) throw memberResult.error;
        editingBroadcastListId = list.id;
        broadcastListNameInput.value = list.name;
        broadcastPeopleSearch.value = "";
        selectedBroadcastRecipients = new Set((memberResult.data || []).map(row => row.recipient_id));
        if (!people.length) await loadPeople();
        if (currentUser?.id !== userId || broadcastPanel.hidden) return;
        renderBroadcastPeople();
        updateBroadcastSelectedCount();
        saveBroadcastListButton.textContent = english ? "Save changes" : "حفظ التعديلات";
        broadcastListsView.hidden = true;
        broadcastCreateView.hidden = false;
        broadcastListNameInput.focus();
      } catch (error) {
        announce((english ? "Could not open list editing: " : "تعذر فتح تعديل القائمة: ") + (error.message || ""), "error");
      } finally {
        edit.disabled = false;
      }
    });
    const remove = safeText("button", "quiet-button", english ? "Delete list" : "حذف قائمة الرسائل الجماعية");
    remove.type = "button";
    remove.setAttribute("aria-label", (english ? "Delete broadcast list " : "حذف قائمة الرسائل الجماعية ") + list.name);
    remove.addEventListener("click", async () => {
      if (currentUser?.id !== userId) return;
      if (!window.confirm(english ? "Delete this broadcast list?" : "هل تريد حذف قائمة الرسائل الجماعية؟")) return;
      remove.disabled = true;
      const result = await supabase.from("broadcast_lists").delete().eq("id", list.id).eq("owner_id", userId);
      if (currentUser?.id !== userId) return;
      if (result.error) {
        remove.disabled = false;
        announce((english ? "Could not delete the list: " : "تعذر حذف القائمة: ") + result.error.message, "error");
        return;
      }
      item.remove();
      if (!broadcastLists.children.length) broadcastLists.append(safeText("li", "empty-item", english ? "No broadcast lists yet." : "لا توجد قوائم رسائل جماعية بعد."));
      announce(english ? "Broadcast list deleted." : "تم حذف قائمة الرسائل الجماعية.");
    });
    item.append(send, edit, remove);
    broadcastLists.append(item);
  }
}
let broadcastReturnFocus = null;
function openBroadcastPanel(returnElement = newChatButton) {
  if (!newChatPanel.hidden) closeNewChat();
  broadcastReturnFocus = returnElement || newChatButton;
  broadcastPanel.hidden = false;
  if(broadcastPanel.classList.contains("from-new-chat")) setNewChatNavigationHidden(true);
  broadcastListsView.hidden = false;
  broadcastCreateView.hidden = true;
  void loadBroadcastLists();
  closeBroadcastPanelButton.focus();
}
newBroadcastListButton.addEventListener("click", () => { document.querySelector("#broadcast-panel")?.classList.add("from-new-chat"); openBroadcastPanel(newChatButton); });
$("#open-broadcast-settings")?.addEventListener("click", () => openBroadcastPanel($("#open-broadcast-settings")));
closeBroadcastPanelButton.addEventListener("click", () => {
  const returnElement = broadcastReturnFocus?.isConnected ? broadcastReturnFocus : newChatButton;
  resetBroadcastPanel();
  returnElement.focus();
});
broadcastPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    const returnElement = broadcastReturnFocus?.isConnected ? broadcastReturnFocus : newChatButton;
    resetBroadcastPanel();
    returnElement.focus();
  }
});
createBroadcastListButton.addEventListener("click", async () => {
  const ownerId = currentUser?.id;
  if (!ownerId || broadcastPanel.hidden) return;
  selectedBroadcastRecipients.clear();
  editingBroadcastListId = null;
  saveBroadcastListButton.textContent = document.documentElement.lang === "en" ? "Save broadcast list" : "حفظ قائمة الرسائل الجماعية";
  broadcastListNameInput.value = "";
  broadcastPeopleSearch.value = "";
  if (!people.length) await loadPeople();
  if (currentUser?.id !== ownerId || broadcastPanel.hidden) return;
  renderBroadcastPeople();
  updateBroadcastSelectedCount();
  broadcastListsView.hidden = true;
  broadcastCreateView.hidden = false;
  broadcastListNameInput.focus();
});
broadcastPeopleSearch.addEventListener("input", renderBroadcastPeople);
cancelBroadcastCreateButton.addEventListener("click", () => {
  editingBroadcastListId = null;
  saveBroadcastListButton.textContent = document.documentElement.lang === "en" ? "Save broadcast list" : "حفظ قائمة الرسائل الجماعية";
  broadcastCreateView.hidden = true;
  broadcastListsView.hidden = false;
  createBroadcastListButton.focus();
});
saveBroadcastListButton.addEventListener("click", async () => {
  const ownerId = currentUser?.id;
  if (!ownerId || broadcastPanel.hidden) return;
  const english = document.documentElement.lang === "en";
  const name = broadcastListNameInput.value.trim();
  const recipients = [...selectedBroadcastRecipients];
  const editingId = editingBroadcastListId;
  if (!name) {
    announce(english ? "Enter a name for the broadcast list." : "اكتب اسمًا لقائمة الرسائل الجماعية.", "error");
    broadcastListNameInput.focus();
    return;
  }
  if (!recipients.length) {
    announce(english ? "Choose at least one recipient." : "اختر مستلمًا واحدًا على الأقل.", "error");
    return;
  }
  saveBroadcastListButton.disabled = true;
  try {
    if (editingId) {
      const current = await supabase.from("broadcast_list_members").select("recipient_id").eq("broadcast_list_id", editingId);
      if (current.error) throw current.error;
      if (currentUser?.id !== ownerId || broadcastPanel.hidden) return;
      const previous = new Set((current.data || []).map(row => row.recipient_id));
      const next = new Set(recipients);
      const additions = recipients.filter(id => !previous.has(id));
      const removals = [...previous].filter(id => !next.has(id));
      if (additions.length) {
        const added = await supabase.from("broadcast_list_members").insert(
          additions.map(recipient_id => ({ broadcast_list_id: editingId, recipient_id }))
        );
        if (added.error) throw added.error;
      }
      if (currentUser?.id !== ownerId || broadcastPanel.hidden) return;
      if (removals.length) {
        const removed = await supabase.from("broadcast_list_members").delete().eq("broadcast_list_id", editingId).in("recipient_id", removals);
        if (removed.error) throw removed.error;
      }
      const renamed = await supabase.from("broadcast_lists").update({ name }).eq("id", editingId).eq("owner_id", ownerId);
      if (renamed.error) throw renamed.error;
      announce(english ? "Broadcast list updated." : "تم تحديث قائمة الرسائل الجماعية.", "success");
    } else {
      const created = await supabase.from("broadcast_lists").insert({ owner_id: ownerId, name }).select("id").single();
      if (created.error) throw created.error;
      if (currentUser?.id !== ownerId || broadcastPanel.hidden) return;
      const members = await supabase.from("broadcast_list_members").insert(
        recipients.map(recipient_id => ({ broadcast_list_id: created.data.id, recipient_id }))
      );
      if (members.error) {
        await supabase.from("broadcast_lists").delete().eq("id", created.data.id).eq("owner_id", ownerId);
        throw members.error;
      }
      announce(english ? "Broadcast list saved." : "تم حفظ قائمة الرسائل الجماعية.", "success");
    }
    if (currentUser?.id !== ownerId || broadcastPanel.hidden) return;
    editingBroadcastListId = null;
    saveBroadcastListButton.textContent = english ? "Save broadcast list" : "حفظ قائمة الرسائل الجماعية";
    broadcastCreateView.hidden = true;
    broadcastListsView.hidden = false;
    await loadBroadcastLists();
    if (currentUser?.id === ownerId && !broadcastPanel.hidden) createBroadcastListButton.focus();
  } catch (error) {
    if (currentUser?.id === ownerId) {
      announce((english ? "Could not save the broadcast list: " : "تعذر حفظ قائمة الرسائل الجماعية: ") + (error.message || ""), "error");
    }
  } finally {
    saveBroadcastListButton.disabled = false;
  }
});
function setNewChatNavigationHidden(hidden){const nav=document.querySelector("#bottom-navigation");if(!nav)return;if(hidden){nav.hidden=true;nav.setAttribute("aria-hidden","true");nav.inert=true;}else{nav.removeAttribute("aria-hidden");nav.inert=false;nav.hidden=!currentUser;}}
function openNewChat(){setNewChatNavigationHidden(true);closeNewChatButton.textContent="إغلاق";newChatPanel.classList.remove("new-chat-subview");newChatReturnFocus=newChatButton;newChatPanel.hidden=false;privateChatView.hidden=true;groupChatView.hidden=true;if(mersalAIView)mersalAIView.hidden=true;newPrivateChatButton.hidden=false;newGroupChatButton.hidden=false;newBroadcastListButton.hidden=false;if(createChannelFromNewChatButton)createChannelFromNewChatButton.hidden=false;if(createCommunityFromNewChatButton)createCommunityFromNewChatButton.hidden=false;closeNewChatButton.focus();}
function closeNewChat(){newChatPanel.hidden=true;setNewChatNavigationHidden(false);if(newChatReturnFocus?.isConnected)newChatReturnFocus.focus();}
newChatButton.addEventListener("click",openNewChat);closeNewChatButton.addEventListener("click",()=>{if(!privateChatView.hidden||!groupChatView.hidden||(mersalAIView&&!mersalAIView.hidden))openNewChat();else closeNewChat();});
newChatPanel.addEventListener("keydown",e=>{if(e.key==="Escape")closeNewChat();});
selfChatButton?.addEventListener("click", async ()=>{
  if (!currentUser) return;
  selfChatButton.disabled = true;
  try {
    const userId = currentUser.id;
    let {data,error} = await supabase.from("conversations").select("id,user_one,user_two,last_message_at,message_expiry").eq("user_one",userId).eq("user_two",userId).eq("is_group",false).maybeSingle();
    if (error) throw error;
    if (!data) {
      const created = await supabase.from("conversations").insert({user_one:userId,user_two:userId,is_group:false}).select("id,user_one,user_two,last_message_at,message_expiry").single();
      if (created.error && created.error.code !== "23505") throw created.error;
      data = created.data;
      if (!data) {
        const retry = await supabase.from("conversations").select("id,user_one,user_two,last_message_at,message_expiry").eq("user_one",userId).eq("user_two",userId).eq("is_group",false).single();
        if (retry.error) throw retry.error;
        data = retry.data;
      }
    }
    if (!data || currentUser?.id !== userId) return;
    const profile = people.find(person => person.id === userId) || {id:userId,display_name:"ملاحظاتي"};
    // Close the new-chat overlay before selecting the conversation. Closing it
    // restores bottom navigation, so doing it afterward would reveal the tabs
    // over a chat that should remain full-screen.
    closeNewChat();
    await selectConversation(data,{...profile,display_name:"ملاحظاتي"});
    await loadConversations();
  } catch(error) {
    announce("تعذر فتح محادثتك مع نفسك: " + (error.message || "حاول مرة أخرى."), "error");
  } finally { selfChatButton.disabled = false; }
});

const MERSAL_AI_HISTORY_KEY_PREFIX="mersal-ai-history-v1:";
function readMersalAIHistory(){
  if(!currentUser?.id)return [];
  try{
    const stored=JSON.parse(localStorage.getItem(MERSAL_AI_HISTORY_KEY_PREFIX+currentUser.id)||"[]");
    return Array.isArray(stored)?stored.filter(item=>item&&["user","assistant"].includes(item.role)&&typeof item.content==="string").slice(-30):[];
  }catch{return [];}
}
function saveMersalAIHistory(history){
  if(!currentUser?.id)return;
  try{localStorage.setItem(MERSAL_AI_HISTORY_KEY_PREFIX+currentUser.id,JSON.stringify(history.slice(-30)));}catch{}
}
function appendMersalAIMessage(role,content){
  const item=document.createElement("div");
  item.className="mersal-ai-message "+(role==="user"?"is-user":"is-assistant");
  const name=document.createElement("span");
  name.className="mersal-ai-message-author";
  name.textContent=role==="user"?(localStorage.getItem("mersal-language")==="en"?"You":"أنت"):"Mersal AI";
  const body=document.createElement("p");
  body.className="mersal-ai-message-content";
  body.textContent=content;
  item.append(name,body);
  mersalAIMessages.append(item);
  mersalAIMessages.scrollTop=mersalAIMessages.scrollHeight;
  return item;
}
function renderMersalAIHistory(){
  if(!mersalAIMessages)return;
  mersalAIMessages.replaceChildren();
  const history=readMersalAIHistory();
  if(!history.length){
    const welcome=document.createElement("p");
    welcome.className="mersal-ai-welcome";
    welcome.textContent=localStorage.getItem("mersal-language")==="en"?"Hello! I'm Mersal AI, your smart assistant from Mersal. How can I help?":"مرحبًا! أنا Mersal AI، مساعدك الذكي من مرسال. كيف أقدر أساعدك؟";
    mersalAIMessages.append(welcome);
  }else history.forEach(item=>appendMersalAIMessage(item.role,item.content));
}
mersalAIOpenButton?.addEventListener("click",()=>{
  if(!currentUser){announce("أنت غير مسجل الدخول. سجّل الدخول لاستخدام Mersal AI.","error");return;}
  newChatPanel.classList.add("new-chat-subview");
  closeNewChatButton.textContent="رجوع";
  privateChatView.hidden=true;groupChatView.hidden=true;mersalAIView.hidden=false;
  newPrivateChatButton.hidden=true;newGroupChatButton.hidden=true;newBroadcastListButton.hidden=true;
  if(createChannelFromNewChatButton)createChannelFromNewChatButton.hidden=true;
  if(createCommunityFromNewChatButton)createCommunityFromNewChatButton.hidden=true;
  renderMersalAIHistory();
  mersalAIInput.focus();
});
mersalAIForm?.addEventListener("submit",async event=>{
  event.preventDefault();
  const text=mersalAIInput.value.trim(),owner=currentUser?.id;
  if(!text){announce("لا يمكن إرسال رسالة فارغة.","error");return;}
  if(!owner||!mersalAIView||mersalAIView.hidden)return;
  const history=readMersalAIHistory();
  history.push({role:"user",content:text});
  saveMersalAIHistory(history);
  appendMersalAIMessage("user",text);
  mersalAIInput.value="";
  mersalAISend.disabled=true;
  mersalAIInput.disabled=true;
  mersalAIStatus.textContent="Mersal AI يكتب…";
  const pending=appendMersalAIMessage("assistant", "…");
  pending.classList.add("is-pending");
  try{
    const {data,error}=await supabase.auth.getSession();
    if(error)throw error;
    const accessToken=data?.session?.access_token;
    if(!accessToken)throw new Error("not-authenticated");
    const response=await fetch("/api/mersal-ai",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+accessToken},body:JSON.stringify({messages:history.slice(-16)})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok){
      if(response.status===503&&result.code==="cloudflare-ai-not-configured")throw new Error("cloudflare-ai-not-configured");
      if((response.status===401||response.status===403)&&result.code==="cloudflare-auth-failed")throw new Error("cloudflare-auth-failed");
      if(response.status===429&&result.code==="cloudflare-rate-limit")throw new Error("cloudflare-rate-limit");
      if(response.status===503&&result.code==="cloudflare-ai-unavailable")throw new Error("cloudflare-ai-unavailable");
      if(response.status===401)throw new Error("not-authenticated");
      if(response.status===429)throw new Error("rate-limit");
      if(response.status===413)throw new Error("conversation-too-long");
      throw new Error("request-failed");
    }
    const reply=String(result.reply||"").trim();
    if(!reply)throw new Error("request-failed");
    pending.remove();
    mersalAIStatus.textContent="";
    history.push({role:"assistant",content:reply});
    saveMersalAIHistory(history);
    appendMersalAIMessage("assistant",reply);
  }catch(error){
    pending.remove();
    const isEnglish=localStorage.getItem("mersal-language")==="en";
    const message=error.message==="cloudflare-ai-not-configured"?(isEnglish?"Cloudflare Workers AI credentials are not configured for this deployment yet.":"بيانات ربط Cloudflare Workers AI غير مضبوطة لهذا النشر بعد."):error.message==="cloudflare-auth-failed"?(isEnglish?"Cloudflare AI authentication failed. Check the API token and account ID.":"فشلت مصادقة Cloudflare AI. تحقق من رمز API ومعرّف الحساب."):error.message==="cloudflare-rate-limit"?(isEnglish?"The free Cloudflare AI usage limit has been reached. Try again later.":"تم بلوغ حد الاستخدام المجاني لـ Cloudflare AI. حاول لاحقًا."):error.message==="cloudflare-ai-unavailable"?(isEnglish?"Cloudflare AI is temporarily unavailable. Try again shortly.":"خدمة Cloudflare AI غير متاحة مؤقتًا. حاول بعد قليل."):error.message==="not-authenticated"?(isEnglish?"You are signed out. Sign in to use Mersal AI.":"أنت غير مسجل الدخول. سجّل الدخول لاستخدام Mersal AI."):error.message==="rate-limit"?(isEnglish?"Too many messages were sent. Wait a moment and try again.":"تم إرسال رسائل كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا."):error.message==="conversation-too-long"?(isEnglish?"This conversation is too long. Start a new one to continue.":"المحادثة طويلة جدًا. ابدأ محادثة جديدة للمتابعة."):(isEnglish?"Could not connect to Mersal AI. Please try again.":"تعذر الاتصال بـ Mersal AI. حاول مرة أخرى.");
    mersalAIStatus.textContent=message;
  }finally{
    mersalAISend.disabled=false;mersalAIInput.disabled=false;
    if(currentUser?.id===owner)mersalAIInput.focus();
  }
});
mersalAIInput?.addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();if(!mersalAISend.disabled)mersalAIForm.requestSubmit();}
});

newPrivateChatButton.addEventListener("click",()=>{newChatPanel.classList.add("new-chat-subview");closeNewChatButton.textContent="رجوع";privateChatView.hidden=false;groupChatView.hidden=true;if(mersalAIView)mersalAIView.hidden=true;newPrivateChatButton.hidden=true;newGroupChatButton.hidden=true;newBroadcastListButton.hidden=true;if(createChannelFromNewChatButton)createChannelFromNewChatButton.hidden=true;if(createCommunityFromNewChatButton)createCommunityFromNewChatButton.hidden=true;peopleSearch.value="";usernameSearchSequence++;renderPeople();peopleSearch.focus();});
newGroupChatButton.addEventListener("click",()=>{if(!currentUser)return;selectedGroupMembers.clear();groupPeopleSearch.value="";groupPeopleResults=[];groupPeopleSearchSequence++;if(createChannelFromNewChatButton)createChannelFromNewChatButton.hidden=true;if(createCommunityFromNewChatButton)createCommunityFromNewChatButton.hidden=true;groupNameInput.value="";newGroupDescriptionInput.value="";groupPeopleSearch.value="";selectedGroupCreationPhoto=null;newGroupPhotoInput.value="";if(newGroupPhotoPreviewUrl){URL.revokeObjectURL(newGroupPhotoPreviewUrl);newGroupPhotoPreviewUrl=null;}newGroupPhotoPreview.removeAttribute("src");newGroupPhotoPreview.hidden=true;newGroupPhotoRemoveButton.hidden=true;newChatPanel.classList.add("new-chat-subview");closeNewChatButton.textContent="رجوع";privateChatView.hidden=true;groupChatView.hidden=false;if(mersalAIView)mersalAIView.hidden=true;newPrivateChatButton.hidden=true;newGroupChatButton.hidden=true;newBroadcastListButton.hidden=true;renderGroupPeople();groupNameInput.focus();});
peopleSearch.addEventListener("input",()=>{clearTimeout(usernameSearchTimer);usernameSearchSequence++;newChatSearchResults=[];renderPeople();usernameSearchTimer=setTimeout(()=>{void searchPeople().catch(error=>console.warn("تعذر البحث عن الأشخاص:",error));},300);});groupPeopleSearch.addEventListener("input",()=>{clearTimeout(groupPeopleSearchTimer);groupPeopleSearchSequence++;groupPeopleResults=[];renderGroupPeople();groupPeopleSearchTimer=setTimeout(()=>{void searchGroupPeople().catch(error=>console.warn("تعذر البحث عن أعضاء المجموعة:",error));},300);});
newGroupPhotoChooseButton.addEventListener("click",()=>newGroupPhotoInput.click());
newGroupPhotoInput.addEventListener("change",()=>{
 const file=newGroupPhotoInput.files?.[0];if(!file)return;
 if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)){announce("صورة المجموعة يجب أن تكون بصيغة JPG أو PNG أو WebP أو GIF.","error");newGroupPhotoInput.value="";return;}
 if(file.size>50*1024*1024){announce("حجم صورة المجموعة يجب ألا يتجاوز 50 ميغابايت.","error");newGroupPhotoInput.value="";return;}
 selectedGroupCreationPhoto=file;
 if(newGroupPhotoPreviewUrl)URL.revokeObjectURL(newGroupPhotoPreviewUrl);
 newGroupPhotoPreviewUrl=URL.createObjectURL(file);newGroupPhotoPreview.src=newGroupPhotoPreviewUrl;newGroupPhotoPreview.alt="معاينة صورة المجموعة المحددة";newGroupPhotoPreview.hidden=false;newGroupPhotoRemoveButton.hidden=false;
});
newGroupPhotoRemoveButton.addEventListener("click",()=>{
 selectedGroupCreationPhoto=null;newGroupPhotoInput.value="";
 if(newGroupPhotoPreviewUrl){URL.revokeObjectURL(newGroupPhotoPreviewUrl);newGroupPhotoPreviewUrl=null;}
 newGroupPhotoPreview.removeAttribute("src");newGroupPhotoPreview.hidden=true;newGroupPhotoRemoveButton.hidden=true;
});
createGroupButton.addEventListener("click",async()=>{
 if(!currentUser)return;const ids=[...selectedGroupMembers],name=groupNameInput.value.trim(),description=newGroupDescriptionInput.value.trim();
 if(!name){announce("اكتب اسم المجموعة.","error");groupNameInput.focus();return;}
 if(description.length>500){announce("وصف المجموعة يجب ألا يتجاوز 500 حرف.","error");newGroupDescriptionInput.focus();return;}
 if(ids.length<1){announce("اختر شخصًا واحدًا على الأقل لإنشاء المجموعة.","error");return;}
 createGroupButton.disabled=true;
 try{
  const {data:conv,error}=await supabase.from("conversations").insert({user_one:currentUser.id,user_two:ids[0],is_group:true,group_name:name,group_description:description||null}).select("id,user_one,user_two,last_message_at,is_group,group_name,group_description,group_photo_path,created_at").single();if(error)throw error;
  const rows=[currentUser.id,...ids].map(user_id=>({conversation_id:conv.id,user_id,role:user_id===currentUser.id?"admin":"member"}));
  const {error:memberError}=await supabase.from("conversation_members").insert(rows);
  if(memberError){
    await supabase.rpc("delete_group",{p_conversation_id:conv.id,p_delete_for_everyone:true}).catch(()=>{});
    if(memberError.code==="42501")throw new Error("تعذر إضافة أحد الأشخاص؛ قد تمنع إعدادات الخصوصية أو الحظر إضافته مباشرة إلى المجموعة.");
    throw memberError;
  }
  let photoWarning="";
  if(selectedGroupCreationPhoto){
    let uploadedPath=null;
    try{
      const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"}[selectedGroupCreationPhoto.type];
      uploadedPath=conv.id+"/"+currentUser.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:uploadError}=await supabase.storage.from("mersal-group-photos").upload(uploadedPath,selectedGroupCreationPhoto,{contentType:selectedGroupCreationPhoto.type,upsert:false});
      if(uploadError)throw uploadError;
      const {data:updateData,error:updateError}=await supabase.from("conversations").update({group_photo_path:uploadedPath}).eq("id",conv.id).eq("user_one",currentUser.id).select("id").maybeSingle();
      if(updateError||!updateData)throw updateError||new Error("تعذر ربط الصورة بالمجموعة.");
      conv.group_photo_path=uploadedPath;
    }catch(photoError){
      if(uploadedPath)await supabase.storage.from("mersal-group-photos").remove([uploadedPath]).catch(()=>{});
      photoWarning=" تم إنشاء المجموعة، لكن تعذر حفظ الصورة: "+(photoError.message||"حاول مرة أخرى.");
    }
  }
  const {data:person,error:profileError}=await supabase.from("profiles").select("id,display_name").eq("id",ids[0]).single();if(profileError)throw profileError;
  selectedGroupCreationPhoto=null;newGroupPhotoInput.value="";
  if(newGroupPhotoPreviewUrl){URL.revokeObjectURL(newGroupPhotoPreviewUrl);newGroupPhotoPreviewUrl=null;}
  newGroupPhotoPreview.removeAttribute("src");newGroupPhotoPreview.hidden=true;newGroupPhotoRemoveButton.hidden=true;
  await selectConversation(conv,{...person,display_name:name});await loadConversations();closeNewChat();
  announce(photoWarning||"تم إنشاء المجموعة.",photoWarning?"error":"success");
 }catch(error){announce("تعذر إنشاء المجموعة: "+(error.message||"حاول مرة أخرى."),"error");}finally{createGroupButton.disabled=false;}
});


let selectedStatusKind = "text";
let selectedStatusFile = null;
let selectedStatusGroupConversationId = null;
let statusComposerReturnFocus = null;
let statusExpiryTimer = null;
let statusLoadSequence = 0;
let statusViewerRequestId = 0;
let statusViewerReturnFocus = null;
let activeViewedStatus = null;
function statusKindLabel(kind) { return kind === "image" ? "صورة" : kind === "video" ? "فيديو" : "نص"; }
function statusTimeLabel(value) {
  return new Date(value).toLocaleString("ar-JO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
async function loadStatuses() {
  if (!currentUser || !statusList) return;
  const loadId = ++statusLoadSequence;
  const userId = currentUser.id;
  if (statusExpiryTimer) clearTimeout(statusExpiryTimer);
  const { data, error } = await supabase.from("statuses")
    .select("id,user_id,kind,content,media_path,media_type,created_at,expires_at,group_conversation_id")
    .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
  if (loadId !== statusLoadSequence || currentUser?.id !== userId) return;
  if (error) throw error;
  const rows = data || [];
  const nextExpiry = rows.reduce((nearest, row) => Math.min(nearest, new Date(row.expires_at).getTime()), Infinity);
  if (Number.isFinite(nextExpiry)) {
    statusExpiryTimer = setTimeout(() => {
      void loadStatuses().catch(error => announce("تعذر تحديث الحالات: " + error.message, "error"));
    }, Math.max(1000, nextExpiry - Date.now() + 1000));
  }
  const ids = [...new Set(rows.map(row => row.user_id))];
  const groupIds = [...new Set(rows.map(row => row.group_conversation_id).filter(Boolean))];
  let profiles = new Map();
  let groupNames = new Map();
  if (ids.length) {
    const result = await supabase.from("profiles").select("id,display_name").in("id", ids);
    if (loadId !== statusLoadSequence || currentUser?.id !== userId) return;
    if (result.error) throw result.error;
    profiles = new Map((result.data || []).map(profile => [profile.id, profile]));
  }
  if (groupIds.length) {
    const result = await supabase.from("conversations").select("id,group_name").in("id", groupIds);
    if (loadId !== statusLoadSequence || currentUser?.id !== userId) return;
    if (result.error) console.warn("تعذر تحميل أسماء مجموعات الحالات:", result.error.message);
    else groupNames = new Map((result.data || []).map(group => [group.id, group.group_name || "مجموعة"]));
  }
  if (loadId !== statusLoadSequence || currentUser?.id !== userId) return;
  statusList.replaceChildren();
  if (!rows.length) { statusList.append(safeText("li", "empty-item", "لا توجد حالات حاليًا.")); return; }
  for (const row of rows) {
    const own = row.user_id === currentUser.id;
    const author = own ? "أنت" : displayName(profiles.get(row.user_id));
    const name = row.group_conversation_id
      ? "حالة المجموعة: " + (groupNames.get(row.group_conversation_id) || "مجموعة") + "، من " + author
      : own ? "حالتي" : author;
    const button = safeText("button", "status-entry", name + "، " + statusKindLabel(row.kind) + "، " + statusTimeLabel(row.created_at));
    button.type = "button";
    button.addEventListener("click", () => { void openStatusViewer(row, name, button); });
    const item = document.createElement("li"); item.append(button); statusList.append(item);
  }
}
function openStatusComposer(groupConversationId = null, returnFocus = document.activeElement) {
  selectedStatusKind = "text"; selectedStatusFile = null;
  selectedStatusGroupConversationId = groupConversationId;
  statusComposerReturnFocus = returnFocus;
  statusTextInput.value = ""; statusImageInput.value = ""; statusVideoInput.value = "";
  $("#status-selected-media").textContent = "";
  $("#status-text-mode").setAttribute("aria-pressed", "true");
  $("#status-image-mode").setAttribute("aria-pressed", "false");
  $("#status-video-mode").setAttribute("aria-pressed", "false");
  statusTextInput.placeholder = "اكتب حالتك";
  statusComposerPanel.setAttribute("aria-label", groupConversationId ? "إضافة حالة للمجموعة" : "إضافة حالة");
  $("#publish-status-button").textContent = groupConversationId ? "نشر حالة المجموعة" : "نشر الحالة";
  statusComposerPanel.hidden = false; $("#close-status-composer").focus();
}
function closeStatusComposer() {
  statusComposerPanel.hidden = true;
  statusComposerPanel.setAttribute("aria-label", "إضافة حالة");
  $("#publish-status-button").textContent = "نشر الحالة";
  const target = statusComposerReturnFocus?.isConnected ? statusComposerReturnFocus : $("#add-status-button");
  statusComposerReturnFocus = null;
  selectedStatusGroupConversationId = null;
  target?.focus?.();
}
function setStatusKind(kind) {
  selectedStatusKind = kind; selectedStatusFile = null;
  statusImageInput.value = ""; statusVideoInput.value = "";
  $("#status-selected-media").textContent = "";
  $("#status-text-mode").setAttribute("aria-pressed", String(kind === "text"));
  $("#status-image-mode").setAttribute("aria-pressed", String(kind === "image"));
  $("#status-video-mode").setAttribute("aria-pressed", String(kind === "video"));
  statusTextInput.placeholder = kind === "text" ? "اكتب حالتك" : "أضف وصفًا اختياريًا";
  if (kind === "image") statusImageInput.click();
  if (kind === "video") statusVideoInput.click();
}
$("#add-status-button").addEventListener("click", () => openStatusComposer());
$("#close-status-composer").addEventListener("click", closeStatusComposer);
$("#status-text-mode").addEventListener("click", () => setStatusKind("text"));
$("#status-image-mode").addEventListener("click", () => setStatusKind("image"));
$("#status-video-mode").addEventListener("click", () => setStatusKind("video"));
statusImageInput.addEventListener("change", () => {
  selectedStatusFile = statusImageInput.files?.[0] || null;
  $("#status-selected-media").textContent = selectedStatusFile ? selectedStatusFile.name : "";
});
statusVideoInput.addEventListener("change", () => {
  selectedStatusFile = statusVideoInput.files?.[0] || null;
  $("#status-selected-media").textContent = selectedStatusFile ? selectedStatusFile.name : "";
});
$("#publish-status-button").addEventListener("click", async () => {
  if (!currentUser) return;
  const groupConversationId = selectedStatusGroupConversationId;
  const content = statusTextInput.value.trim();
  if (selectedStatusKind === "text" && !content) { announce("اكتب نص الحالة أولًا.", "error"); statusTextInput.focus(); return; }
  if (selectedStatusKind !== "text" && !selectedStatusFile) { announce("اختر صورة أو فيديو أولًا.", "error"); return; }
  if (selectedStatusFile && selectedStatusFile.size > 50 * 1024 * 1024) { announce("حجم الملف أكبر من 50 ميغابايت.", "error"); return; }
  if (selectedStatusFile && !(selectedStatusKind === "image" ? selectedStatusFile.type.startsWith("image/") : selectedStatusFile.type.startsWith("video/"))) {
    announce("نوع الملف لا يطابق نوع الحالة المختار.", "error"); return;
  }
  const button = $("#publish-status-button"); button.disabled = true;
  let uploadedPath = null;
  try {
    let mediaType = null;
    if (selectedStatusFile) {
      mediaType = selectedStatusFile.type;
      const extension = String(selectedStatusFile.name || "").match(/\.([a-zA-Z0-9]{1,10})$/)?.[1]?.toLowerCase() || "bin";
      const unique = crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2);
      uploadedPath = "statuses/" + currentUser.id + "/" + unique + "." + extension;
      const upload = await supabase.storage.from("mersal-attachments").upload(uploadedPath, selectedStatusFile, { contentType: mediaType, upsert: false });
      if (upload.error) throw upload.error;
    }
    const { error } = await supabase.from("statuses").insert({
      user_id: currentUser.id, kind: selectedStatusKind, content: content || null,
      media_path: uploadedPath, media_type: mediaType,
      group_conversation_id: groupConversationId,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });
    if (error) throw error;
    statusComposerPanel.hidden = true;
    statusComposerPanel.setAttribute("aria-label", "إضافة حالة");
    $("#publish-status-button").textContent = "نشر الحالة";
    const focusTarget = statusComposerReturnFocus;
    statusComposerReturnFocus = null;
    selectedStatusGroupConversationId = null;
    await loadStatuses();
    (focusTarget?.isConnected ? focusTarget : $("#add-status-button"))?.focus?.();
    announce(groupConversationId ? "تم نشر حالة المجموعة." : "تم نشر الحالة.");
  } catch (error) {
    if (uploadedPath) await supabase.storage.from("mersal-attachments").remove([uploadedPath]);
    announce("تعذر نشر الحالة: " + (error.message || "حاول مرة أخرى."), "error");
  } finally { button.disabled = false; }
});
async function renderStatusInteractions(row, own, requestId = statusViewerRequestId) {
  const host = $("#status-viewer-interactions");
  const isCurrent = () => requestId === statusViewerRequestId && activeViewedStatus?.id === row?.id && Boolean(currentUser);
  if (!host || !row?.id || !isCurrent()) return;
  const english = document.documentElement.lang === "en";
  host.replaceChildren();
  const reactionsHeading = safeText("p", "status-interaction-heading", english ? "Status reactions" : "تفاعلات الحالة");
  host.append(reactionsHeading);
  if (!own) {
    const reactionsResult = await supabase.from("status_reactions")
      .select("user_id,emoji").eq("status_id", row.id);
    if (!isCurrent()) return;
    if (reactionsResult.error) {
      host.append(safeText("p", "empty-item", english ? "Could not load status reactions." : "تعذر تحميل تفاعلات الحالة."));
      return;
    }
    const currentReaction = (reactionsResult.data || []).find(item => item.user_id === currentUser.id);
    const counts = new Map();
    for (const item of reactionsResult.data || []) counts.set(item.emoji, (counts.get(item.emoji) || 0) + 1);
    const reactionGroup = document.createElement("div");
    reactionGroup.className = "status-reaction-buttons";
    for (const emoji of ["👍", "❤️", "😂", "😮", "😢", "🙏"]) {
      const count = counts.get(emoji) || 0;
      const button = safeText("button", "status-reaction-button", emoji + (count ? " " + count : ""));
      button.type = "button";
      button.dataset.emoji = emoji;
      button.setAttribute("aria-pressed", String(currentReaction?.emoji === emoji));
      button.setAttribute("aria-label", (english ? "React with " : "التفاعل بـ ") + emoji + (count ? (english ? ", " + count + " reactions" : "، " + count + " تفاعلات") : ""));
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          let result;
          if (currentReaction?.emoji === emoji) {
            result = await supabase.from("status_reactions").delete()
              .eq("status_id", row.id).eq("user_id", currentUser.id);
          } else if (currentReaction) {
            result = await supabase.from("status_reactions").update({ emoji })
              .eq("status_id", row.id).eq("user_id", currentUser.id);
          } else {
            result = await supabase.from("status_reactions").insert({
              status_id: row.id, user_id: currentUser.id, emoji
            });
          }
          if (result.error) throw result.error;
          if (!isCurrent()) return;
          await renderStatusInteractions(row, false, requestId);
          host.querySelector('button[data-emoji="' + emoji + '"]')?.focus();
        } catch (error) {
          announce((english ? "Could not update the reaction: " : "تعذر تحديث التفاعل: ") + (error.message || ""), "error");
          button.disabled = false;
        }
      });
      reactionGroup.append(button);
    }
    host.append(reactionGroup);
  }
  const repliesHeading = safeText("p", "status-interaction-heading", english ? "Status replies" : "ردود الحالة");
  const repliesList = document.createElement("ul");
  repliesList.className = "status-replies-list";
  repliesList.setAttribute("aria-label", english ? "Status replies" : "ردود الحالة");
  const repliesResult = await supabase.from("status_replies")
    .select("id,sender_id,body,created_at")
    .eq("status_id", row.id)
    .order("created_at", { ascending: true });
  if (!isCurrent()) return;
  if (repliesResult.error) {
    repliesList.append(safeText("li", "empty-item", english ? "Could not load replies." : "تعذر تحميل الردود."));
  } else if (!repliesResult.data?.length) {
    repliesList.append(safeText("li", "empty-item", english ? "No replies yet." : "لا توجد ردود بعد."));
  } else {
    const ids = [...new Set(repliesResult.data.map(reply => reply.sender_id))];
    const profilesResult = await supabase.from("profiles").select("id,display_name").in("id", ids);
    if (!isCurrent()) return;
    const names = new Map((profilesResult.data || []).map(profile => [profile.id, profile.display_name]));
    for (const reply of repliesResult.data) {
      const name = reply.sender_id === currentUser.id
        ? (english ? "You" : "أنت")
        : (names.get(reply.sender_id) || (english ? "Mersal user" : "مستخدم مرسال"));
      const item = document.createElement("li");
      item.className = "status-reply-item";
      item.append(
        safeText("span", "status-reply-author", name),
        safeText("p", "status-reply-body", reply.body),
        safeText("time", "status-reply-time", new Intl.DateTimeFormat(english ? "en" : "ar-JO", { dateStyle: "short", timeStyle: "short" }).format(new Date(reply.created_at)))
      );
      if (own || reply.sender_id === currentUser.id) {
        const remove = safeText("button", "quiet-button status-reply-delete", english ? "Delete reply" : "حذف الرد");
        remove.type = "button";
        remove.setAttribute("aria-label", (english ? "Delete reply from " : "حذف رد ") + name);
        remove.addEventListener("click", async () => {
          remove.disabled = true;
          const deleted = await supabase.from("status_replies").delete().eq("id", reply.id).select("id").maybeSingle();
          if (deleted.error || !deleted.data) {
            remove.disabled = false;
            announce((english ? "Could not delete reply: " : "تعذر حذف الرد: ") + (deleted.error?.message || ""), "error");
            return;
          }
          item.remove();
          if (!repliesList.children.length) repliesList.append(safeText("li", "empty-item", english ? "No replies yet." : "لا توجد ردود بعد."));
          announce(english ? "Reply deleted." : "تم حذف الرد.", "success");
        });
        item.append(remove);
      }
      repliesList.append(item);
    }
  }
  host.append(repliesHeading, repliesList);
  if (!own) {
    const form = document.createElement("form");
    form.className = "status-reply-form";
    const label = safeText("label", "", english ? "Reply to status" : "الرد على الحالة");
    const input = document.createElement("textarea");
    input.rows = 2;
    input.maxLength = 500;
    input.required = true;
    input.placeholder = english ? "Write a reply to this status" : "اكتب ردك على الحالة";
    input.setAttribute("aria-label", label.textContent);
    const send = safeText("button", "primary-button", english ? "Send reply" : "إرسال الرد");
    send.type = "submit";
    label.append(input);
    form.append(label, send);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const body = input.value.trim();
      if (!body || body.length > 500) return;
      send.disabled = true;
      const result = await supabase.from("status_replies").insert({
        status_id: row.id, sender_id: currentUser.id, body
      });
      if (result.error) {
        announce((english ? "Could not send the reply: " : "تعذر إرسال الرد: ") + result.error.message, "error");
        send.disabled = false;
        return;
      }
      announce(english ? "Your status reply was sent." : "تم إرسال ردك على الحالة.", "success");
      if (!isCurrent()) return;
      await renderStatusInteractions(row, false, requestId);
      if (isCurrent()) host.querySelector(".status-reply-form textarea")?.focus();
    });
    host.append(form);
  }
}
async function openStatusViewer(row, name, trigger) {
  const requestId = ++statusViewerRequestId;
  const isCurrent = () => requestId === statusViewerRequestId && activeViewedStatus?.id === row?.id;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await loadStatuses();
    if (requestId === statusViewerRequestId) announce("انتهت صلاحية هذه الحالة.");
    return;
  }
  statusViewerReturnFocus = trigger; activeViewedStatus = row;
  $("#status-viewer-content").replaceChildren(); $("#status-viewer-views").replaceChildren();
  $("#status-viewer-caption").textContent = row.content || "";
  $("#status-viewer-meta").textContent = name + "، " + statusTimeLabel(row.created_at);
  void renderStatusInteractions(row, row.user_id === currentUser.id, requestId).catch(error => console.warn("Status interactions could not be loaded:", error));
  const own = row.user_id === currentUser.id;
  $("#delete-status-button").hidden = !own;
  if (!own && privacySettings.read_receipts_enabled) {
    const viewed = await supabase.from("status_views").insert({ status_id: row.id, viewer_id: currentUser.id });
    if (!isCurrent()) return;
    if (viewed.error && viewed.error.code !== "23505") console.warn("تعذر تسجيل مشاهدة الحالة:", viewed.error.message);
  }
  if (!isCurrent()) return;
  if (row.kind === "text") {
    $("#status-viewer-content").append(safeText("p", "status-viewer-text", row.content || ""));
  } else if (row.media_path) {
    const remaining = Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000);
    if (remaining <= 0) {
      $("#status-viewer-content").append(safeText("p", "empty-item", "انتهت صلاحية هذه الحالة."));
    } else {
      const signed = await supabase.storage.from("mersal-attachments").createSignedUrl(row.media_path, Math.min(3600, remaining));
      if (!isCurrent()) return;
      if (signed.error || !signed.data?.signedUrl) {
        $("#status-viewer-content").append(safeText("p", "empty-item", "تعذر فتح الحالة."));
      } else if (row.kind === "image") {
        const media = document.createElement("img"); media.src = signed.data.signedUrl;
        media.alt = "صورة الحالة من " + name; media.className = "status-viewer-image";
        $("#status-viewer-content").append(media);
      } else {
        const media = document.createElement("video"); media.src = signed.data.signedUrl;
        media.className = "status-viewer-video";
        $("#status-viewer-content").append(createInlineVideoPlayer(media, "فيديو الحالة من " + name));
      }
    }
  }
  if (own && !privacySettings.read_receipts_enabled) {
    $("#status-viewer-views").append(safeText("li","empty-item","أوقفت مؤشرات القراءة؛ لذلك لا يمكنك مشاهدة من شاهد حالتك."));
  } else if (own) {
    const result = await supabase.from("status_views").select("viewer_id,viewed_at").eq("status_id", row.id).order("viewed_at", { ascending: false });
    if (!isCurrent()) return;
    if (result.error) $("#status-viewer-views").append(safeText("li", "empty-item", "تعذر تحميل المشاهدات."));
    else if (!result.data?.length) $("#status-viewer-views").append(safeText("li", "empty-item", "لم يشاهدها أحد بعد."));
    else {
      const ids = [...new Set(result.data.map(view => view.viewer_id))];
      const profiles = await supabase.from("profiles").select("id,display_name").in("id", ids);
      if (!isCurrent()) return;
      const names = new Map((profiles.data || []).map(profile => [profile.id, profile.display_name]));
      for (const view of result.data) $("#status-viewer-views").append(safeText("li", "status-viewer-person",
        (names.get(view.viewer_id) || "مستخدم مرسال") + "، " + statusTimeLabel(view.viewed_at)));
    }
  }
  if (!isCurrent()) return;
  statusViewerPanel.hidden = false; $("#close-status-viewer").focus();
}
function closeStatusViewer() {
  statusViewerRequestId++;
  statusViewerPanel.hidden = true; activeViewedStatus = null; $("#status-viewer-content").replaceChildren(); $("#status-viewer-interactions").replaceChildren();
  if (statusViewerReturnFocus?.isConnected) statusViewerReturnFocus.focus();
}
$("#close-status-viewer").addEventListener("click", closeStatusViewer);
$("#delete-status-button").addEventListener("click", async () => {
  const row = activeViewedStatus; if (!row || row.user_id !== currentUser?.id) return;
  const button = $("#delete-status-button"); button.disabled = true;
  try {
    const { error } = await supabase.from("statuses").delete().eq("id", row.id).eq("user_id", currentUser.id);
    if (error) throw error;
    if (row.media_path) {
      const removed = await supabase.storage.from("mersal-attachments").remove([row.media_path]);
      if (removed.error) console.warn("تعذر حذف ملف الحالة:", removed.error.message);
    }
    closeStatusViewer();
    await loadStatuses();
    $("#add-status-button").focus();
    announce("تم حذف الحالة.");
  } catch (error) { announce("تعذر حذف الحالة: " + (error.message || "حاول مرة أخرى."), "error"); }
  finally { button.disabled = false; }
});
statusComposerPanel.addEventListener("keydown", event => { if (event.key === "Escape") closeStatusComposer(); });
statusViewerPanel.addEventListener("keydown", event => { if (event.key === "Escape") closeStatusViewer(); });

async function loadConversations() {
  const userId = currentUser?.id;
  if (!userId) return;
  const loadId = (loadConversations.sequence = (loadConversations.sequence || 0) + 1);
  const isCurrent = () => loadConversations.sequence === loadId && currentUser?.id === userId;
  // Fetch the independent parts of the conversation list together to avoid
  // serial network round-trips during sign-in.
  const [
    { data, error },
    { data: memberships, error: membershipError },
    { data: hiddenRows, error: hiddenError }
  ] = await Promise.all([
    supabase.from("conversations")
      .select("id,user_one,user_two,last_message_at,is_group,group_name,group_description,group_photo_path,created_at")
      .or("user_one.eq." + userId + ",user_two.eq." + userId)
      .order("last_message_at", { ascending: false }),
    supabase.from("conversation_members").select("conversation_id").eq("user_id", userId),
    supabase.from("conversation_hidden_for").select("conversation_id,hidden_at").eq("user_id", userId)
  ]);
  if (!isCurrent()) return;
  if (error) throw error;
  if (membershipError) throw membershipError;
  if (hiddenError) throw hiddenError;
  const baseConversations = data || [];
  const groupIds=(memberships||[]).map(m=>m.conversation_id);
  let groupRows=[];
  if(groupIds.length){
    const result=await supabase.from("conversations").select("id,user_one,user_two,last_message_at,is_group,group_name,group_description,group_photo_path,created_at").in("id",groupIds);
    if (!isCurrent()) return;
    if(result.error)throw result.error;
    groupRows=result.data||[];
  }
  let loadedConversations=[...new Map([...baseConversations,...groupRows].map(c=>[c.id,c])).values()].sort((a,b)=>new Date(b.last_message_at||b.created_at||0)-new Date(a.last_message_at||a.created_at||0));
  const hiddenMap=new Map((hiddenRows||[]).map(row=>[row.conversation_id,row.hidden_at]));
  const visibleConversations=[];
  for(const conversation of loadedConversations){
    const hiddenAt=hiddenMap.get(conversation.id);
    if(!hiddenAt){visibleConversations.push(conversation);continue;}
    const latestAt=conversation.last_message_at||conversation.created_at||0;
    if(new Date(latestAt)>new Date(hiddenAt)){
      visibleConversations.push(conversation);
      void supabase.from("conversation_hidden_for").delete().eq("conversation_id",conversation.id).eq("user_id",userId);
    }
  }
  loadedConversations=visibleConversations;
  if (!loadedConversations.length) {
    conversations = [];
    callsProfileCache = new Map();
    conversationList.replaceChildren(safeText("li", "empty-item", "لا توجد محادثات بعد."));
    renderCallsList();
    return;
  }
  const partnerIds = loadedConversations.filter(c=>!c.is_group).map(c => c.user_one === userId ? c.user_two : c.user_one);
  const conversationIds = loadedConversations.map(conversation => conversation.id);
  const emptyResult = { data: [], error: null };

  // Load independent conversation data in one network round-trip group.
  // Previously profile lookups and avatar resolution completed before the
  // latest-message and unread-notification requests even started.
  const [profilesResult, visibleResult, latestMessagesResult, unreadNotificationsResult] = await Promise.all([
    partnerIds.length
      ? supabase.from("profiles").select("id,display_name").in("id", partnerIds)
      : Promise.resolve(emptyResult),
    partnerIds.length
      ? supabase.rpc("get_visible_profiles", { p_user_ids: partnerIds })
      : Promise.resolve(emptyResult),
    supabase.from("messages")
      .select("id,conversation_id,sender_id,body,created_at,is_deleted")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("notifications")
      .select("conversation_id")
      .eq("recipient_id", userId)
      .is("read_at", null)
      .in("conversation_id", conversationIds)
  ]);
  if (!isCurrent()) return;
  if (profilesResult.error) throw profilesResult.error;
  if (visibleResult.error) throw visibleResult.error;
  if (latestMessagesResult.error) throw latestMessagesResult.error;
  if (unreadNotificationsResult.error) throw unreadNotificationsResult.error;

  const latestMessageByConversation = new Map();
  for (const message of latestMessagesResult.data || []) {
    if (!latestMessageByConversation.has(message.conversation_id)) {
      latestMessageByConversation.set(message.conversation_id, message);
    }
  }
  const unreadCountByConversation = new Map();
  for (const notification of unreadNotificationsResult.data || []) {
    unreadCountByConversation.set(
      notification.conversation_id,
      (unreadCountByConversation.get(notification.conversation_id) || 0) + 1
    );
  }

  const latestMessageIds = [...latestMessageByConversation.values()].map(message => message.id);
  const [resolvedProfiles, hiddenMessagesResult] = await Promise.all([
    resolveProfileAvatars(visibleResult.data || []),
    latestMessageIds.length
      ? supabase.from("message_hidden_for")
          .select("message_id")
          .eq("user_id", userId)
          .in("message_id", latestMessageIds)
      : Promise.resolve(emptyResult)
  ]);
  if (!isCurrent()) return;
  if (hiddenMessagesResult.error) throw hiddenMessagesResult.error;

  const visibleMap = new Map(resolvedProfiles.map(profile => [profile.id, profile]));
  const profileMap = new Map((profilesResult.data || []).map(profile => [
    profile.id,
    { ...profile, ...(visibleMap.get(profile.id) || {}) }
  ]));
  conversations = loadedConversations;
  callsProfileCache = profileMap;
  void syncCallChannels().catch(error=>console.warn("Voice call channel sync:",error));

  const hiddenMessageIds = new Set((hiddenMessagesResult.data || []).map(row => row.message_id));
  if (!isCurrent()) return;
  conversationList.replaceChildren();
  for (const conversation of loadedConversations) {
    const partnerId = conversation.user_one === userId ? conversation.user_two : conversation.user_one;
    const isSelfChat = !conversation.is_group && conversation.user_one === userId && conversation.user_two === userId;
    const person = conversation.is_group ? {id:partnerId,display_name:conversation.group_name||"مجموعة"} : (profileMap.get(partnerId) || { id: partnerId, display_name: "مستخدم مرسال" });
    if (isSelfChat) person.display_name = "ملاحظاتي";
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "conversation-button";
    button.dataset.partnerId = partnerId;
    if(conversation.is_group)appendGroupAvatar(button,conversation);else appendProfileAvatar(button,person);
    if (isSelfChat) button.setAttribute("aria-label", localStorage.getItem("mersal-language") === "en" ? "Message yourself" : "ملاحظاتي");
    const personNameNode=safeText("span", "conversation-person-name", displayName(person));personNameNode.setAttribute("data-no-translate","");button.append(personNameNode);
    const latestMessage = latestMessageByConversation.get(conversation.id);
    const unreadCount = unreadCountByConversation.get(conversation.id) || 0;
    let lastMessageText = "لا توجد رسائل بعد";
    if (latestMessage?.is_deleted) {
      lastMessageText = "تم حذف هذه الرسالة";
    } else if (latestMessage && !hiddenMessageIds.has(latestMessage.id)) {
      lastMessageText = getMessagePreviewText(latestMessage.body || "").trim() || "رسالة غير نصية";
      if (latestMessage.sender_id === userId) lastMessageText = "أنت: " + lastMessageText;
    } else if (latestMessage) {
      lastMessageText = "آخر رسالة مخفية";
    }
    lastMessageText = lastMessageText.length > 180 ? lastMessageText.slice(0, 180) + "…" : lastMessageText;
    const accessibleConversationLabel = displayName(person) +
      ". آخر رسالة: " + lastMessageText +
      (unreadCount ? ". لديك " + unreadCount + " رسائل غير مقروءة" : ". لا توجد رسائل غير مقروءة");
    button.setAttribute("aria-label", accessibleConversationLabel);button.setAttribute("data-no-translate-aria-label","");
    const isOnline = !isSelfChat && onlineUserIds.has(partnerId);
    if (isOnline) {
      const presence = safeText("span", "conversation-presence is-online", "متصل الآن");
      button.append(presence);
    }
    button.addEventListener("click", () => { void selectConversation(conversation, person).then(()=>{if(conversation.is_group){chatPartnerName.textContent=conversation.group_name||"مجموعة";chatPartnerPresence.textContent="مجموعة";chatPartnerAccessible.setAttribute("aria-label",chatPartnerName.textContent+", مجموعة");}}).catch(error=>reportChatOpenFailure(error,conversation)); });
    item.append(button);
    conversationList.append(item);
  }
  renderCallsList();
}
function renderCallsList() {
  if (!callsList) return;
  callsList.replaceChildren();
  const query = (callsSearchInput?.value || "").trim().toLocaleLowerCase();
  const entries = conversations.filter(conversation => {
    if (conversation.user_one === currentUser?.id && conversation.user_two === currentUser?.id) return false;
    const partnerId = conversation.user_one === currentUser?.id ? conversation.user_two : conversation.user_one;
    const person = callsProfileCache.get(partnerId) || people.find(item => item.id === partnerId);
    const name = conversation.is_group ? (conversation.group_name || "مجموعة") : (person ? displayName(person) : "مستخدم مرسال");
    return !query || name.toLocaleLowerCase().includes(query);
  });
  if (!entries.length) {
    callsList.append(safeText("li", "empty-item", query ? "لا توجد نتائج مطابقة." : "لا توجد محادثات متاحة للمكالمات."));
    return;
  }
  const english = localStorage.getItem("mersal-language") === "en";
  for (const conversation of entries) {
    const partnerId = conversation.user_one === currentUser?.id ? conversation.user_two : conversation.user_one;
    const person = callsProfileCache.get(partnerId) || people.find(item => item.id === partnerId);
    const name = conversation.is_group ? (conversation.group_name || "مجموعة") : (person ? displayName(person) : "مستخدم مرسال");
    const item = document.createElement("li");
    item.className = "calls-list-item";
    const details = document.createElement("div");
    details.className = "calls-conversation-details";
    const title = safeText("span", "calls-conversation-name", name);
    title.setAttribute("data-no-translate", "");
    const kind = safeText("span", "calls-conversation-kind", conversation.is_group ? "مكالمة جماعية" : "محادثة فردية");
    details.append(title, kind);
    const actions = document.createElement("div");
    actions.className = "calls-start-actions";
    const audioButton = safeText("button", "primary-button calls-start-button", "اتصال صوتي");
    audioButton.type = "button";
    audioButton.setAttribute("aria-label", (english ? "Start audio call with " : "بدء مكالمة صوتية مع ") + name);
    audioButton.setAttribute("data-no-translate-aria-label", "");
    audioButton.addEventListener("click", () => { void startVoiceCall(conversation, audioButton, "audio"); });
    const videoButton = safeText("button", "quiet-button calls-start-button calls-video-button", "مكالمة مرئية");
    videoButton.type = "button";
    videoButton.setAttribute("aria-label", (english ? "Start video call with " : "بدء مكالمة مرئية مع ") + name);
    videoButton.setAttribute("data-no-translate-aria-label", "");
    videoButton.addEventListener("click", () => { void startVoiceCall(conversation, videoButton, "video"); });
    actions.append(audioButton, videoButton);
    item.append(details, actions);
    callsList.append(item);
  }
}
function callHistoryText(call) {
  const english = localStorage.getItem("mersal-language") === "en";
  const type = call.call_type === "video" ? (english ? "Video call" : "مكالمة مرئية") : (english ? "Audio call" : "مكالمة صوتية");
  const direction = call.initiated_by === currentUser?.id ? (english ? "Outgoing" : "صادرة") : (english ? "Incoming" : "واردة");
  const statusLabels = english
    ? {completed:"Completed",missed:"Missed",declined:"Declined",cancelled:"Cancelled",failed:"Failed",ringing:"Not completed"}
    : {completed:"مكتملة",missed:"فائتة",declined:"مرفوضة",cancelled:"ملغاة",failed:"فشلت",ringing:"لم تكتمل"};
  const date = new Intl.DateTimeFormat(english ? "en" : "ar", {dateStyle:"medium",timeStyle:"short"}).format(new Date(call.started_at));
  return [direction,type,statusLabels[call.status]||statusLabels.ringing,date].join(" · ");
}
function renderCallHistory(rows) {
  if (!callsHistoryList) return;
  callsHistoryList.replaceChildren();
  if (!rows?.length) {
    callsHistoryList.append(safeText("li","empty-item","لا توجد مكالمات سابقة."));
    return;
  }
  const english = localStorage.getItem("mersal-language") === "en";
  for (const call of rows) {
    const conversation = conversations.find(item => item.id === call.conversation_id);
    if (!conversation) continue;
    const partnerId = conversation.user_one === currentUser?.id ? conversation.user_two : conversation.user_one;
    const person = callsProfileCache.get(partnerId) || people.find(item => item.id === partnerId);
    const name = conversation.is_group ? (conversation.group_name || (english ? "Group" : "مجموعة")) : (person ? displayName(person) : (english ? "Mersal user" : "مستخدم مرسال"));
    const item = document.createElement("li");
    item.className = "calls-list-item calls-history-item";
    const details = document.createElement("div");
    details.className = "calls-conversation-details";
    const title = safeText("span","calls-conversation-name",name);
    title.setAttribute("data-no-translate","");
    const meta = safeText("span","calls-conversation-kind",callHistoryText(call));
    meta.setAttribute("data-no-translate","");
    details.append(title,meta);
    const retry = safeText("button","quiet-button calls-start-button","إعادة الاتصال");
    retry.type = "button";
    retry.setAttribute("aria-label",(english ? "Call again: " : "إعادة الاتصال بـ ") + name);
    retry.setAttribute("data-no-translate-aria-label","");
    retry.addEventListener("click",()=>{ void startVoiceCall(conversation,retry,call.call_type==="video"?"video":"audio"); });
    item.append(details,retry);
    callsHistoryList.append(item);
  }
  if (!callsHistoryList.children.length) callsHistoryList.append(safeText("li","empty-item",english ? "No previous calls." : "لا توجد مكالمات سابقة."));
}
async function loadCallHistory() {
  const userId = currentUser?.id;
  if (!userId || !callsHistoryList) return;
  const requestId = (loadCallHistory.sequence = (loadCallHistory.sequence || 0) + 1);
  const {data,error}=await supabase.from("call_logs")
    .select("id,conversation_id,initiated_by,call_type,status,started_at,ended_at")
    .order("started_at",{ascending:false}).limit(100);
  if (loadCallHistory.sequence !== requestId || currentUser?.id !== userId) return;
  if(error)throw error;
  renderCallHistory(data||[]);
}
async function updateCallLogStatus(callLogId,statusValue) {
  if(!callLogId||!currentUser)return;
  const userId=currentUser.id;
  const {error}=await supabase.from("call_logs")
    .update({status:statusValue,ended_at:new Date().toISOString()}).eq("id",callLogId);
  if(currentUser?.id!==userId)return;
  if(error){console.warn("Call history update:",error);return;}
  if(callsView&&!callsView.hidden)void loadCallHistory().catch(error=>console.warn("Call history refresh:",error));
}

async function openConversation(person) {
  const userId = currentUser?.id;
  if (!userId || !person || person.id === userId) return;
  const requestId = (openConversation.sequence = (openConversation.sequence || 0) + 1);
  const isCurrentRequest = () => openConversation.sequence === requestId && currentUser?.id === userId;
  const [one, two] = [userId, person.id].sort();
  let { data, error } = await supabase.from("conversations")
    .select("id,user_one,user_two,last_message_at,message_expiry")
    .eq("user_one", one).eq("user_two", two).maybeSingle();
  if (!isCurrentRequest()) return;
  if (error) {
    announce("تعذر فتح المحادثة: " + error.message, "error");
    return;
  }
  if (!data) {
    const created = await supabase.from("conversations")
      .insert({ user_one: one, user_two: two })
      .select("id,user_one,user_two,last_message_at,message_expiry").single();
    if (!isCurrentRequest()) return;
    if (created.error && created.error.code !== "23505") {
      announce("تعذر إنشاء المحادثة: " + created.error.message, "error");
      return;
    }
    data = created.data;
    if (!data) {
      const retry = await supabase.from("conversations")
        .select("id,user_one,user_two,last_message_at,message_expiry")
        .eq("user_one", one).eq("user_two", two).single();
      if (!isCurrentRequest()) return;
      if (retry.error) {
        announce("تعذر استرجاع المحادثة: " + retry.error.message, "error");
        return;
      }
      data = retry.data;
    }
  }
  if (!isCurrentRequest() || !data) return;
  await selectConversation(data, person);
  if (isCurrentRequest() && activeConversation?.id === data.id) await loadConversations();
}
function reportChatOpenFailure(error, conversation) {
  const english = localStorage.getItem("mersal-language") === "en";
  let panel = document.getElementById("chat-open-diagnostic");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "chat-open-diagnostic";
    panel.setAttribute("role", "alert");
    panel.setAttribute("aria-live", "assertive");
    panel.setAttribute("aria-atomic", "true");
    panel.dir = english ? "ltr" : "rtl";
    Object.assign(panel.style, {
      position: "fixed", inset: "max(12px, env(safe-area-inset-top)) 12px auto",
      zIndex: "2147483647", maxHeight: "70vh", overflow: "auto",
      padding: "18px", border: "2px solid #b45309", borderRadius: "14px",
      background: "#fff7ed", color: "#431407", boxShadow: "0 8px 35px #0006",
      font: "16px/1.6 system-ui, sans-serif", textAlign: "start"
    });
    const title = document.createElement("p");
    title.style.fontWeight = "800";
    title.textContent = english ? "Mersal could not display this conversation" : "تعذر عرض المحادثة في مرسال";
    const details = document.createElement("pre");
    details.id = "chat-open-diagnostic-details";
    details.style.whiteSpace = "pre-wrap";
    details.style.overflowWrap = "anywhere";
    details.style.font = "14px/1.5 ui-monospace, monospace";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = english ? "Close diagnostic" : "إغلاق معلومات الفحص";
    Object.assign(close.style, { minHeight: "44px", padding: "8px 14px", font: "inherit" });
    close.addEventListener("click", () => { panel.hidden = true; });
    panel.append(title, details, close);
    document.body.append(panel);
  }
  const describe = (node) => {
    if (!node) return "missing";
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return "hidden=" + Boolean(node.hidden) + ", display=" + style.display +
      ", visibility=" + style.visibility + ", size=" +
      Math.round(rect.width) + "x" + Math.round(rect.height);
  };
  const lines = [
    (english ? "Conversation: " : "المحادثة: ") + (conversation?.is_group ? (english ? "group" : "جماعية") : (english ? "individual" : "فردية")),
    "workspace: " + describe(document.getElementById("workspace")),
    "chat panel: " + describe(document.querySelector("#workspace .chat-panel")),
    "chat view: " + describe(document.getElementById("chat-view")),
    "body classes: " + document.body.className,
    "focus: " + (document.activeElement?.id || document.activeElement?.tagName || "none"),
    "error: " + (error?.message || String(error || (english ? "Chat view is not visible" : "واجهة المحادثة غير ظاهرة")))
  ];
  const details = panel.querySelector("#chat-open-diagnostic-details");
  if (details) details.textContent = lines.join("\n");
  panel.hidden = false;
  panel.querySelector("button")?.focus();
}

async function selectConversation(conversation, person) {
  const selectionId = (selectConversation.sequence = (selectConversation.sequence || 0) + 1);
  const isCurrentSelection = () => selectConversation.sequence === selectionId && activeConversation?.id === conversation.id;

  if (!groupAddPanel.hidden) { groupAddPanel.hidden=true; document.body.classList.remove("group-add-fullscreen"); }

  // Clear any previous full-screen tab state before showing the conversation.
  // These states intentionally hide .chat-panel or the whole workspace; if one
  // survives navigation, the selected conversation becomes a completely blank screen.
  statusView.hidden = true;
  if (toolsView) toolsView.hidden = true;
  settingsPanel.hidden = true;
  if (helpSupportPanel) helpSupportPanel.hidden = true;
  document.body.classList.remove(
    "status-open",
    "tools-open",
    "settings-open",
    "help-support-open",
    "calls-open",
    "conversation-info-fullscreen"
  );
  if (callsView) callsView.hidden = true;

  // Open the chat immediately. Cleanup and secondary data must never hold the screen transition.
  closeGroupMoreOptions();
  activeConversation = conversation;
  activePartner = person;
  // A self-chat is a personal notes space, so calling controls do not apply.
  const isSelfConversation = !conversation.is_group &&
    conversation.user_one === currentUser?.id &&
    conversation.user_two === currentUser?.id;
  if (voiceCallButton) voiceCallButton.hidden = isSelfConversation;
  if (videoCallButton) videoCallButton.hidden = isSelfConversation;
  activeGroupMemberCount = null;
  chatPartnerName.textContent = displayName(person);
  chatPartnerAccessible.setAttribute("aria-label", chatPartnerName.textContent);
  updateChatPartnerPresence();
  chatEmpty.hidden = true;
  chatView.hidden = false;
  workspace.classList.add("chat-open");
  document.body.classList.add("chat-fullscreen");
  bottomNavigation.hidden = true;
  conversationInfoPanel.hidden = true;
  document.body.classList.remove("conversation-info-fullscreen");
  messageSchedulePanel.hidden = true;
  scheduledMessagesPanel.hidden = true;
  status.textContent = "";
  // Keep iOS Safari from opening the software keyboard during navigation.
  // Move focus to the conversation title so keyboard and VoiceOver users get
  // the selected chat context without forcing text entry.
  chatPartnerAccessible.focus();

  // Expose a readable diagnostic only if the chat is still visually hidden after layout.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const viewStyle = getComputedStyle(chatView);
    const viewRect = chatView.getBoundingClientRect();
    if (chatView.hidden || viewStyle.display === "none" || viewStyle.visibility === "hidden" ||
        viewRect.width < 10 || viewRect.height < 10) {
      reportChatOpenFailure(null, conversation);
    }
  }));

  // These requests are independent of rendering the conversation; run them in the background.
  void supabase.from("conversation_hidden_for").delete()
    .eq("conversation_id",conversation.id).eq("user_id",currentUser.id)
    .then(({error})=>{if(error)console.warn("Could not unhide conversation:",error.message);});
  if (conversation.is_group) void refreshGroupHeaderMemberCount(conversation.id);
  // Render messages and retire the previous realtime channel in the background.
  // Neither operation may delay opening the selected conversation on mobile.
  void loadMessages().catch(error => {
    if (isCurrentSelection()) announce("تعذر تحميل الرسائل: " + (error.message || "حاول مرة أخرى."), "error");
  });

  // Details, read-state updates, and call setup must not block access to the chat.
  void updateConversationInfo().catch(error=>console.warn("تعذر تحميل معلومات المحادثة:",error.message));
  void markConversationNotificationsRead(conversation.id).catch(error=>console.warn("تعذر تحديث إشعارات المحادثة:",error.message));

  const previousRealtimeChannel = realtimeChannel;
  realtimeChannel = null;
  if (previousRealtimeChannel) {
    void supabase.removeChannel(previousRealtimeChannel).catch(error => console.warn("تعذر إنهاء قناة المحادثة السابقة:", error.message));
  }
  if (!isCurrentSelection()) return;
  realtimeChannel = supabase.channel("messages-" + conversation.id)
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "messages",
      filter: "conversation_id=eq." + conversation.id
    }, async (payload) => {
      if (!isCurrentSelection()) return;
      const { data: hidden } = await supabase.from("message_hidden_for").select("message_id")
        .eq("message_id", payload.new.id).eq("user_id", currentUser.id).maybeSingle();
      if (!hidden && isCurrentSelection()) {
        appendMessage(payload.new);
        if(payload.new.sender_id!==currentUser.id){
          void supabase.from("message_deliveries").upsert({message_id:payload.new.id,user_id:currentUser.id},{onConflict:"message_id,user_id",ignoreDuplicates:true})
            .then(({error})=>{if(error)console.warn("تعذر تسجيل تسليم الرسالة:",error.message);});
          if(privacySettings.read_receipts_enabled||conversation.is_group){
            void supabase.from("message_reads").upsert({message_id:payload.new.id,user_id:currentUser.id},{onConflict:"message_id,user_id",ignoreDuplicates:true});
          }
        }
      }
    })
    .on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "messages",
      filter: "conversation_id=eq." + conversation.id
    }, () => { if(isCurrentSelection()) void loadMessages(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, payload => {
      if (!isCurrentSelection()) return;
      const messageId = payload.new?.message_id || payload.old?.message_id;
      const item = messageId ? messagesList.querySelector('[data-message-id="' + messageId + '"]') : null;
      if (item) {
        const message = { id: messageId };
        void refreshMessageInteractions(message, item);
      }
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_view_once_views" }, payload => {
      if (!isCurrentSelection()) return;
      const item = payload.new?.message_id
        ? messagesList.querySelector('[data-message-id="' + payload.new.message_id + '"]')
        : null;
      if (item) void loadMessages();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "message_pins" }, payload => {
      if (!isCurrentSelection()) return;
      const messageId = payload.new?.message_id || payload.old?.message_id;
      const item = messageId ? messagesList.querySelector('[data-message-id="' + messageId + '"]') : null;
      if (item) void refreshMessageInteractions({ id: messageId }, item);
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "group_poll_votes" }, payload => {
      if (!isCurrentSelection()) return;
      const pollId = payload.new?.poll_id || payload.old?.poll_id;
      if (!pollId) return;
      const host = messagesList.querySelector('.message-poll[data-poll-id="' + pollId + '"]');
      if (host) {
        const focused = document.activeElement?.closest?.(".message-poll") === host;
        const index = focused ? Number(document.activeElement.dataset.optionIndex) : null;
        void renderConversationPoll(pollId, host, host.dataset.messageId, Number.isInteger(index) ? index : null);
      }
    })
    .on("postgres_changes", { event:"INSERT", schema:"public", table:"message_deliveries", ...(conversation.is_group ? {} : { filter:"user_id=eq."+(person?.id||"") }) }, async payload => {
      if(!isCurrentSelection())return;
      const messageNode=document.querySelector('[data-message-id="'+payload.new.message_id+'"]');
      if(!messageNode || !messageNode.classList.contains("mine"))return;
      const result=await supabase.from("message_deliveries").select("user_id").eq("message_id",payload.new.message_id);
      if(!result.error && isCurrentSelection()){
        setOutgoingMessageStatus(messageNode,(result.data||[]).length,0,conversation.is_group);
      }
    })
    .on("postgres_changes", { event:"INSERT", schema:"public", table:"message_reads", ...(conversation.is_group ? {} : { filter:"user_id=eq."+(person?.id||"") }) }, async payload => {
      if (!isCurrentSelection() || (!privacySettings.read_receipts_enabled&&!conversation.is_group))return;
      const messageNode=document.querySelector('[data-message-id="'+payload.new.message_id+'"]');
      if(!messageNode || !messageNode.classList.contains("mine"))return;
      if(conversation.is_group){
        const result=await supabase.from("message_reads").select("user_id").eq("message_id",payload.new.message_id);
        if(!result.error && isCurrentSelection()){
          setOutgoingMessageStatus(messageNode,Number(messageNode.dataset.deliveredCount||0),(result.data||[]).length,true);
        }
      }else{
        setOutgoingMessageStatus(messageNode,Number(messageNode.dataset.deliveredCount||0),1,false);
      }
    })
    .on("postgres_changes", {
      event:"UPDATE",schema:"public",table:"conversations",filter:"id=eq."+conversation.id
    }, payload => {
      if(!isCurrentSelection()||!conversation.is_group)return;
      activeConversation={...activeConversation,...payload.new};
      chatPartnerName.textContent=activeConversation.group_name||"مجموعة";
      updateGroupHeaderAccessibleLabel();
      void updateConversationInfo().catch(error=>announce("تعذر تحديث معلومات المجموعة: "+(error.message||"حاول مرة أخرى."),"error"));
      void loadConversations().catch(error=>console.warn("تعذر تحديث قائمة المجموعات:",error.message));
    })
    .subscribe((state) => {
      if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        announce("الاتصال المباشر بالرسائل غير مستقر. استخدم زر تحديث الرسائل للمزامنة.", "error");
      }
    });
  // A slow Realtime subscription must not keep the chat-opening action pending.
  void ensureCallChannel(conversation.id).catch(error => console.warn("Voice call channel:",error));
}
function setConversationInfoValue(element, value) {
  if(!element)return;
  element.textContent = value;
  const group = element.parentElement;
  const label = group?.querySelector(".conversation-info-label")?.textContent?.trim();
  if (group && label) group.setAttribute("aria-label", label + "، " + value);
}

async function loadBlockState(){
  activeBlockState={blockedByMe:false,blockedByThem:false};
  if(!activeConversation||activeConversation.is_group||!activePartner){updateBlockedControls();return;}
  const {data,error}=await supabase.from("user_blocks").select("blocker_id,blocked_id")
    .or("and(blocker_id.eq."+currentUser.id+",blocked_id.eq."+activePartner.id+"),and(blocker_id.eq."+activePartner.id+",blocked_id.eq."+currentUser.id+")");
  if(error)throw error;
  for(const row of data||[]){
    if(row.blocker_id===currentUser.id)activeBlockState.blockedByMe=true;
    if(row.blocker_id===activePartner.id)activeBlockState.blockedByThem=true;
  }
  updateBlockedControls();
}
function isPrivateConversationBlocked(){
  return Boolean(activeConversation&&!activeConversation.is_group&&(activeBlockState.blockedByMe||activeBlockState.blockedByThem));
}
function updateSendButtonVisibility(){
  if(!sendButton)return;
  sendButton.hidden=!messageInput.value.trim();
}
function updateBlockedControls(){
  if(!blockPersonButton)return;
  const blocked=isPrivateConversationBlocked();
  messageInput.disabled=blocked;
  sendButton.disabled=blocked;
  attachButton.disabled=blocked;
  updateSendButtonVisibility();
  if (confirmMessageScheduleButton) confirmMessageScheduleButton.disabled=blocked;
  voiceCallButton.disabled=blocked;
  messageInput.placeholder=blocked?"لا يمكن إرسال الرسائل بسبب الحظر.":"اكتب رسالتك هنا…";
  blockPersonButton.textContent=activeBlockState.blockedByMe?"إلغاء الحظر":activeBlockState.blockedByThem?"هذا الشخص حظرك":"حظر الشخص";
  blockPersonButton.disabled=activeBlockState.blockedByThem&&!activeBlockState.blockedByMe;
  blockPersonButton.setAttribute("aria-label",blockPersonButton.textContent);
}
let conversationInfoLoadSequence = 0;

function setGroupInviteUrl(token){
  const url=new URL("/",window.location.origin);
  url.searchParams.set("group_invite",token);
  groupInviteUrl.value=url.href;
}
async function loadGroupInviteLink(conversationId,isAdmin){
  if(!groupInviteUrl)return;
  if(groupInviteShareCard)groupInviteShareCard.hidden=false;
  if(groupInviteShareButton){groupInviteShareButton.hidden=false;groupInviteShareButton.disabled=true;}
  if(groupInviteShareHelp){groupInviteShareHelp.hidden=true;groupInviteShareHelp.textContent="";}

  // Let the database RPC be the single source of truth for invite permissions.

  if(groupInviteShareButton){groupInviteShareButton.hidden=false;groupInviteShareButton.disabled=true;}
  if(groupInviteShareHelp)groupInviteShareHelp.hidden=true;
  if(groupInviteResetButton)groupInviteResetButton.hidden=true;

  const showToken=token=>{
    if(activeConversation?.id!==conversationId)return;
    setGroupInviteUrl(token);
    if(groupInviteShareButton)groupInviteShareButton.disabled=false;
    if(groupInviteShareHelp)groupInviteShareHelp.hidden=true;

  };
  const cachedToken=groupInviteTokenCache.get(conversationId);
  if(cachedToken){showToken(cachedToken);return;}

  let request=groupInviteRequests.get(conversationId);
  if(!request){
    request=(async()=>{
      let timeoutId=null;
      try{
        // The RPC enforces the group's add-members permission before returning a token.
        const rpc=supabase.rpc("get_or_create_group_invite",{p_conversation_id:conversationId});
        const timeout=new Promise((_,reject)=>{
          timeoutId=window.setTimeout(()=>reject(new Error("انتهت مهلة تحميل رابط الدعوة.")),12000);
        });
        const {data,error}=await Promise.race([rpc,timeout]);
        if(error)throw error;
        const token=typeof data==="string"?data:Array.isArray(data)?(data[0]?.token||data[0]?.get_or_create_group_invite||data[0]||null):(data?.token||data?.get_or_create_group_invite||null);
        if(typeof token!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)){
          throw new Error("لم تُرجع خدمة الدعوات رمزًا صالحًا.");
        }
        groupInviteTokenCache.set(conversationId,token);
        return token;
      }finally{
        if(timeoutId!==null)window.clearTimeout(timeoutId);
      }
    })();
    groupInviteRequests.set(conversationId,request);
  }
  try{
    const token=await request;
    showToken(token);
  }catch(error){
    if(activeConversation?.id!==conversationId)return;
    groupInviteUrl.value="";
    if(groupInviteShareButton){groupInviteShareButton.hidden=false;groupInviteShareButton.disabled=false;}
    if(groupInviteShareHelp)groupInviteShareHelp.hidden=true;

    console.warn("تعذر تحميل رابط دعوة المجموعة:",error);
  }finally{
    if(groupInviteRequests.get(conversationId)===request)groupInviteRequests.delete(conversationId);
  }
}
async function copyGroupInviteLink(){
  const value=groupInviteUrl?.value||"";
  if(!value)return;
  try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);
    else{
      const temporary=document.createElement("textarea");
      temporary.value=value;temporary.setAttribute("readonly","");
      temporary.style.position="fixed";temporary.style.opacity="0";
      document.body.append(temporary);temporary.select();
      const copied=document.execCommand("copy");temporary.remove();
      if(!copied)throw new Error("Clipboard unavailable");
    }

    announce("تم نسخ رابط الدعوة.");
  }catch(error){announce("تعذر نسخ الرابط. يمكنك تحديده ونسخه يدويًا.","error");}
}

async function shareGroupInviteLink(){
  const value=groupInviteUrl?.value||"";
  if(!value)return;
  if(typeof navigator.share!=="function"){await copyGroupInviteLink();return;}
  try{
    await navigator.share({title:activeConversation?.group_name||"مرسال",text:"دعوة للانضمام إلى المجموعة",url:value});
    announce("تمت مشاركة رابط الدعوة.");
  }catch(error){
    if(error?.name!=="AbortError")announce("تعذرت مشاركة رابط الدعوة. يمكنك نسخه بدلًا من ذلك.","error");
  }
}
function openGroupInviteShareOptions(){
  if(!activeConversation?.is_group||!groupInviteUrl?.value)return;
  const english=document.documentElement.lang==="en";
  const trigger=groupInviteShareButton;
  const overlay=document.createElement("div");
  overlay.className="message-forward-overlay";
  overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-modal","true");
  overlay.setAttribute("aria-label",english?"Group invite link options":"خيارات مشاركة رابط الدعوة");
  const card=document.createElement("div");
  card.className="message-forward-card";
  const title=safeText("p","message-forward-title",english?"Group invite link":"رابط دعوة المجموعة");
  const close=safeText("button","quiet-button",english?"Close":"إغلاق");
  close.type="button";
  const finish=()=>{overlay.remove();if(trigger?.isConnected)trigger.focus();};
  close.addEventListener("click",finish);
  card.append(title,close);
  const inviteUrl=groupInviteUrl.value;
  const addOption=(label,action,closeAfter=true)=>{
    const button=safeText("button","message-forward-destination",label);
    button.type="button";
    button.addEventListener("click",async()=>{
      button.disabled=true;
      try{await action();if(closeAfter&&overlay.isConnected)finish();else button.disabled=false;}
      catch(error){button.disabled=false;announce((english?"Could not complete: ":"تعذر تنفيذ العملية: ")+(error?.message||""),"error");}
    });
    card.append(button);
    return button;
  };
  addOption(english?"Reset invite link":"إعادة تعيين رابط الدعوة",resetGroupInviteLink);
  addOption(english?"Send link via Mersal":"إرسال الرابط عبر مرسال",async()=>{
    const destinations=(conversations||[]).filter(item=>item.id!==activeConversation?.id);
    if(!destinations.length){announce(english?"There are no other conversations to send to.":"لا توجد محادثات أخرى لإرسال الرابط إليها.");return;}
    overlay.classList.add("group-invite-forward-overlay");
    card.classList.add("group-invite-forward-card");
    card.replaceChildren();
    const header=document.createElement("div");header.className="group-invite-forward-header";
    const pickerTitle=safeText("p","message-forward-title",english?"Forward invite link":"إرسال رابط الدعوة");
    const pickerClose=safeText("button","quiet-button",english?"Close":"إغلاق");pickerClose.type="button";
    pickerClose.addEventListener("click",finish);
    header.append(pickerTitle,pickerClose);
    const search=document.createElement("input");search.type="search";search.className="message-forward-search";
    search.placeholder=english?"Search people and groups":"البحث عن أشخاص ومجموعات";
    search.setAttribute("aria-label",search.placeholder);
    const selectionStatus=safeText("p","group-invite-selection-status",english?"0 selected":"لم يتم تحديد أي شخص");
    selectionStatus.setAttribute("aria-live","polite");
    const list=document.createElement("div");list.className="group-invite-forward-list";
    list.setAttribute("aria-label",english?"Conversations":"المحادثات");
    const send=safeText("button","message-forward-destination group-invite-send-selected",english?"Send to selected":"إرسال إلى المحددين");
    send.type="button";send.disabled=true;
    const entries=[];
    const selected=new Set();
    const updateSelection=()=>{
      const count=selected.size;
      selectionStatus.textContent=english?(count+" selected"):(count?("تم تحديد "+count+" محادثة"):"لم يتم تحديد أي شخص");
      send.disabled=count===0;
      send.textContent=english?("Send to "+count+" selected"):(count?("إرسال الرابط إلى "+count+" محدد"):"إرسال إلى المحددين");
    };
    for(const destination of destinations){
      const partnerId=destination.user_one===currentUser.id?destination.user_two:destination.user_one;
      const person=destination.is_group?null:(callsProfileCache.get(partnerId)||null);
      const label=destination.is_group?(destination.group_name||(english?"Group":"مجموعة")):(person?.display_name||(english?"Private conversation":"محادثة فردية"));
      const row=document.createElement("label");row.className="group-invite-forward-choice";
      const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.value=destination.id;
      checkbox.setAttribute("aria-label",label);
      const name=document.createElement("span");name.textContent=label;
      row.append(checkbox,name);list.append(row);
      checkbox.addEventListener("change",()=>{
        if(checkbox.checked)selected.add(destination.id);else selected.delete(destination.id);
        updateSelection();
      });
      entries.push({row,label});
    }
    search.addEventListener("input",()=>{
      const query=search.value.trim().toLocaleLowerCase();
      for(const entry of entries)entry.row.hidden=!entry.label.toLocaleLowerCase().includes(query);
    });
    send.addEventListener("click",async()=>{
      const targets=destinations.filter(item=>selected.has(item.id));
      if(!targets.length)return;
      send.disabled=true;search.disabled=true;
      for(const entry of entries){const box=entry.row.querySelector("input");if(box)box.disabled=true;}
      let sent=0;const failures=[];
      for(const destination of targets){
        try{
          const prefix=english?"Group invitation link:\n":"رابط دعوة المجموعة:\n";
          const {data,error}=await supabase.from("messages").insert({conversation_id:destination.id,sender_id:currentUser.id,body:prefix+inviteUrl}).select("id").single();
          if(error)throw error;
          if(data?.id){
            const {error:pushError}=await supabase.functions.invoke("send-push",{body:{message_id:data.id}});
            if(pushError)console.warn("Invite forwarding push failed:",pushError.message);
          }
          sent++;
        }catch(error){failures.push(error?.message||label);}
      }
      void loadConversations().catch(error=>console.warn("Invite forwarding refresh:",error));
      if(sent)announce(english?("Invitation link sent to "+sent+" conversations."):"تم إرسال رابط الدعوة إلى "+sent+" محادثة.","success");
      if(failures.length)announce(english?("Could not send to "+failures.length+" conversations."):"تعذر الإرسال إلى "+failures.length+" محادثة.","error");
      finish();
    });
    const footer=document.createElement("div");footer.className="group-invite-forward-footer";
    footer.append(selectionStatus,send);
    card.append(header,search,list,footer);
    search.focus();
  },false);
  addOption(english?"Share link":"مشاركة الرابط",shareGroupInviteLink);
  addOption(english?"Copy link":"نسخ الرابط",copyGroupInviteLink);
  overlay.append(card);
  overlay.addEventListener("click",event=>{if(event.target===overlay)finish();});
  overlay.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();finish();return;}
    if(event.key!=="Tab")return;
    const controls=[...card.querySelectorAll("button:not([disabled]),input:not([disabled])")];
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  });
  document.body.append(overlay);
  close.focus();
}
if(groupInviteShareButton)groupInviteShareButton.addEventListener("click",async()=>{
  const conversation=activeConversation;
  if(!conversation?.is_group)return;
  if(!groupInviteUrl?.value){
    const permissions=await getCurrentGroupPermissions();
    if(activeConversation?.id!==conversation.id)return;
    await loadGroupInviteLink(conversation.id,permissions.isAdmin);
  }
  if(activeConversation?.id!==conversation.id)return;
  if(groupInviteUrl?.value)openGroupInviteShareOptions();
  else announce("تعذر تحميل رابط الدعوة. حاول مرة أخرى.","error");
});
async function resetGroupInviteLink(){
  const conversationId=activeConversation?.id;
  if(!activeConversation?.is_group||!conversationId||!groupInviteUrl||groupInviteResetButton?.disabled)return;
  if(groupInviteResetButton)groupInviteResetButton.disabled=true;
  try{
    const permissions=await getCurrentGroupPermissions();
    if(!permissions.isAdmin||activeConversation?.id!==conversationId)return;
    if(!window.confirm("سيصبح رابط الدعوة الحالي غير صالح. هل تريد إنشاء رابط جديد؟"))return;
    const {data,error}=await supabase.rpc("reset_group_invite",{p_conversation_id:conversationId});
    if(error)throw error;
    const token=typeof data==="string"?data:Array.isArray(data)?(data[0]?.token||data[0]?.get_or_create_group_invite||data[0]||null):(data?.token||data?.get_or_create_group_invite||null);
    if(typeof token!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token))throw new Error("لم يتم تجديد رابط الدعوة.");
    groupInviteTokenCache.set(conversationId,token);
    if(activeConversation?.id!==conversationId)return;
    setGroupInviteUrl(token);
    announce("تم تجديد رابط الدعوة.");
  }catch(error){
    if(activeConversation?.id===conversationId)announce("تعذر تجديد رابط الدعوة: "+(error.message||"حاول مرة أخرى."),"error");
  }finally{if(groupInviteResetButton)groupInviteResetButton.disabled=false;}
}
function clearGroupInviteQuery() {
  const url = new URL(window.location.href);
  url.searchParams.delete("group_invite");
  history.replaceState({}, document.title, url.pathname + url.search + url.hash);
}
function closeGroupInvitePreview(clearQuery = true) {
  if (!groupInvitePreviewPanel) return;
  groupInvitePreviewPanel.hidden = true;
  groupInvitePreviewPanel.setAttribute("aria-hidden", "true");
  document.body.classList.remove("group-invite-preview-open");
  if (clearQuery) clearGroupInviteQuery();
  pendingGroupInviteToken = null;
  pendingGroupInvitePreview = null;
}
async function openJoinedGroupConversation(conversationId) {
  const { data: conversation, error } = await supabase.from("conversations")
    .select("id,user_one,user_two,last_message_at,is_group,group_name,group_description,group_photo_path,created_at")
    .eq("id", conversationId).eq("is_group", true).single();
  if (error || !conversation) throw error || new Error("Group could not be loaded.");
  const partnerId = conversation.user_one === currentUser.id ? conversation.user_two : conversation.user_one;
  const person = { id: partnerId, display_name: conversation.group_name || "مجموعة" };
  await selectConversation(conversation, person);
  chatPartnerName.textContent = conversation.group_name || "مجموعة";
  chatPartnerPresence.textContent = "مجموعة";
  chatPartnerAccessible.setAttribute("aria-label", chatPartnerName.textContent + ", مجموعة");
  void loadConversations().catch(loadError => console.warn("Could not refresh conversations after opening invite:", loadError));
}
async function showGroupInvitePreview(token, preview) {
  pendingGroupInviteToken = token;
  pendingGroupInvitePreview = preview;
  groupInvitePreviewName.textContent = preview.group_name || "مجموعة";
  groupInvitePreviewDescription.textContent = preview.group_description || "";
  groupInvitePreviewDescription.hidden = !preview.group_description;
  const count = Number(preview.member_count || 0);
  groupInvitePreviewCount.textContent = "عدد الأعضاء: " + new Intl.NumberFormat(document.documentElement.lang === "en" ? "en-US" : "ar-JO").format(count);
  groupInvitePreviewAvatar.replaceChildren();
  const placeholder = safeText("span", "group-invite-preview-placeholder", document.documentElement.lang === "en" ? "M" : "م");
  groupInvitePreviewAvatar.append(placeholder);
  if (preview.group_photo_path) {
    const avatar = document.createElement("span");
    avatar.className = "group-avatar group-invite-preview-photo";
    avatar.setAttribute("aria-hidden", "true");
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "eager";
    image.referrerPolicy = "no-referrer";
    avatar.append(image);
    groupInvitePreviewAvatar.append(avatar);
    void resolveGroupPhotoUrl(preview.group_photo_path).then(url => {
      if (url && image.isConnected) {
        image.src = url;
        placeholder.hidden = true;
      } else if (!url && avatar.isConnected) {
        avatar.remove();
      }
    });
  }
  const isPending = preview.request_status === "pending" && Boolean(preview.require_admin_approval);
  groupInvitePreviewStatus.textContent = isPending
    ? "طلبك قيد انتظار موافقة المشرف."
    : preview.require_admin_approval
      ? "هذه المجموعة تتطلب موافقة المشرف قبل الانضمام."
      : "";
  groupInvitePreviewJoinButton.hidden = isPending;
  groupInvitePreviewJoinButton.disabled = false;
  groupInvitePreviewCancelButton.textContent = isPending ? "إغلاق" : "إلغاء";
  groupInvitePreviewPanel.hidden = false;
  groupInvitePreviewPanel.setAttribute("aria-hidden", "false");
  document.body.classList.add("group-invite-preview-open");
  (isPending ? groupInvitePreviewCancelButton : groupInvitePreviewJoinButton).focus();
}
async function processPendingGroupInvite(){
  if (pendingGroupInviteInProgress || !currentUser || (groupInvitePreviewPanel && !groupInvitePreviewPanel.hidden)) return;
  const params=new URLSearchParams(window.location.search);
  const token=params.get("group_invite");
  if(!token)return;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)){
    clearGroupInviteQuery();
    announce("تعذر تحميل دعوة المجموعة. قد يكون الرابط غير صالح أو تم إلغاؤه.","error");
    return;
  }
  pendingGroupInviteInProgress=true;
  try{
    const {data,error}=await supabase.rpc("get_group_invite_preview",{p_token:token});
    if(error)throw error;
    const preview=Array.isArray(data)?data[0]:data;
    if(!preview?.conversation_id)throw new Error("Invalid group invitation.");
    if(preview.is_member){
      clearGroupInviteQuery();
      await openJoinedGroupConversation(preview.conversation_id);
      return;
    }
    await showGroupInvitePreview(token,preview);
  }catch(error){
    clearGroupInviteQuery();
    announce("تعذر تحميل دعوة المجموعة. قد يكون الرابط غير صالح أو تم إلغاؤه."+(error?.message?" "+error.message:""),"error");
  }finally{pendingGroupInviteInProgress=false;}
}
if(groupInvitePreviewCancelButton)groupInvitePreviewCancelButton.addEventListener("click",()=>closeGroupInvitePreview(true));
if(groupInvitePreviewJoinButton)groupInvitePreviewJoinButton.addEventListener("click",async()=>{
  const token=pendingGroupInviteToken;
  if(!token||groupInvitePreviewJoinButton.disabled)return;
  groupInvitePreviewJoinButton.disabled=true;
  groupInvitePreviewStatus.textContent="جارٍ تحميل الدعوة…";
  try{
    const {data,error}=await supabase.rpc("request_group_join_by_invite",{p_token:token});
    if(error)throw error;
    const result=Array.isArray(data)?data[0]:data;
    if(result?.status==="joined"){
      const conversationId=result.conversation_id||pendingGroupInvitePreview?.conversation_id;
      closeGroupInvitePreview(true);
      announce("تم الانضمام إلى المجموعة.");
      await openJoinedGroupConversation(conversationId);
      return;
    }
    if(result?.status==="pending"){
      clearGroupInviteQuery();
      groupInvitePreviewStatus.textContent="تم إرسال طلب الانضمام. بانتظار موافقة المشرف.";
      groupInvitePreviewJoinButton.hidden=true;
      groupInvitePreviewCancelButton.textContent="إغلاق";
      groupInvitePreviewCancelButton.focus();
      announce("تم إرسال طلب الانضمام. بانتظار موافقة المشرف.");
      return;
    }
    throw new Error("Unexpected group invitation response.");
  }catch(error){
    groupInvitePreviewStatus.textContent="تعذر إرسال طلب الانضمام. حاول مرة أخرى.";
    announce("تعذر إرسال طلب الانضمام. حاول مرة أخرى."+(error?.message?" "+error.message:""),"error");
  }finally{
    groupInvitePreviewJoinButton.disabled=false;
  }
});
if(groupInvitePreviewPanel)groupInvitePreviewPanel.addEventListener("keydown",event=>{
  if(event.key==="Escape")closeGroupInvitePreview(true);
});

async function updateConversationInfo() {
  if (!activeConversation || (!activePartner && !activeConversation.is_group)) return;
  const conversation = activeConversation;
  const partner = activePartner;
  const conversationId = conversation.id;
  const loadSequence = ++conversationInfoLoadSequence;
  const isCurrent = () => activeConversation?.id === conversationId && loadSequence === conversationInfoLoadSequence;
  const isGroup = Boolean(conversation.is_group);

  // Clear context-specific values immediately so the previous conversation cannot
  // remain visible while the next conversation's private/group data is loading.
  if (conversationInfoAbout) setConversationInfoValue(conversationInfoAbout, "—");
  if (conversationInfoLinksRow) conversationInfoLinksRow.hidden = true;
  if (conversationInfoLinks) conversationInfoLinks.replaceChildren();
  if (conversationInfoUsernameRow) conversationInfoUsernameRow.hidden = true;
  if (conversationInfoUsername) setConversationInfoValue(conversationInfoUsername, "—");
  if (conversationInfoStatus) setConversationInfoValue(conversationInfoStatus, "—");
  if (conversationInfoPhoto) {
    conversationInfoPhoto.removeAttribute("src");
    conversationInfoPhoto.alt = "";
    conversationInfoPhoto.hidden = true;
  }
  if (groupInfoPhoto) {
    groupInfoPhoto.removeAttribute("src");
    groupInfoPhoto.alt = "";
    groupInfoPhoto.setAttribute("aria-hidden", "true");
    groupInfoPhoto.hidden = true;
  }
  setConversationInfoValue(groupInfoDescription, "—");
  groupInfoPhotoRow.hidden = true;
  if(groupInfoPhotoPlaceholder)groupInfoPhotoPlaceholder.hidden=false;
  groupInfoDescriptionRow.hidden = true;

  if(groupInviteUrl)groupInviteUrl.value="";

  const { isOwner, isAdmin } = isGroup ? await getCurrentGroupPermissions() : { isOwner: false, isAdmin: false };
  if (!isCurrent()) return;

  let groupAddPermission = "admins";
  if (isGroup) {
    const { data: groupSettingsForAdd, error: groupSettingsForAddError } = await supabase
      .from("group_settings")
      .select("add_members_by,status_enabled,status_posting_by")
      .eq("conversation_id", conversationId)
      .maybeSingle();
    if (!isCurrent()) return;
    if (groupSettingsForAddError) console.warn("تعذر تحميل صلاحية إضافة الأعضاء:", groupSettingsForAddError.message);
    else {
      groupAddPermission = groupSettingsForAdd?.add_members_by || "admins";
      groupSettingsStatusEnabledCheckbox.checked = groupSettingsForAdd?.status_enabled !== false;
      groupSettingsStatusPostingSelect.value = groupSettingsForAdd?.status_posting_by || "everyone";
      updateGroupStatusPublishButton(isAdmin);
    }
  }
  groupAddMembersButton.hidden = !(isAdmin || (isGroup && groupAddPermission === "everyone"));
  if (groupSettingsOpenButton) groupSettingsOpenButton.hidden = !isGroup;
  if(groupMoreOptionsOpenButton)groupMoreOptionsOpenButton.hidden=!isGroup;
  const isSelfConversation = !isGroup && conversation.user_one === currentUser?.id && conversation.user_two === currentUser?.id;
  blockPersonButton.hidden = isGroup || isSelfConversation;
  conversationDeleteButton.hidden = false;
  conversationInfoNameLabel.textContent = isGroup ? "اسم المجموعة" : "اسم الشخص";
  if(conversationInfoNameRow)conversationInfoNameRow.hidden=isGroup;
  if(conversationInfoNameCard) {
    conversationInfoNameCard.hidden = isGroup;
    conversationInfoNameCard.setAttribute("aria-hidden", isGroup ? "true" : "false");
  }
  if(conversationInfoNameValueRow)conversationInfoNameValueRow.hidden=isGroup;
  conversationInfoStatusRow.hidden = isGroup;
  if (conversationInfoCreatedRow) conversationInfoCreatedRow.hidden = !isGroup;
  if (conversationInfoJoined?.parentElement) conversationInfoJoined.parentElement.hidden = isGroup;
  if (conversationInfoPhotoRow) conversationInfoPhotoRow.hidden = isGroup;
  individualConversationInfoList.hidden = isGroup;
  groupConversationInfoList.hidden = !isGroup;
   if(groupInviteShareCard)groupInviteShareCard.hidden=!isGroup;
  groupInfoPhotoRow.hidden = !isGroup;
  if(groupInfoPhotoPlaceholder){
    const groupNameForPlaceholder=String(conversation.group_name||"مجموعة").trim();
    groupInfoPhotoPlaceholder.textContent=Array.from(groupNameForPlaceholder)[0]||"م";
    groupInfoPhotoPlaceholder.hidden=Boolean(conversation.group_photo_path);
  }
  groupInfoDescriptionRow.hidden = !isGroup;
  setConversationInfoValue(conversationInfoName, isGroup ? (conversation.group_name || "مجموعة") : displayName(partner));
  if(groupInfoName)groupInfoName.textContent=conversation.group_name||"مجموعة";

  if (isGroup) {
    setConversationInfoValue(groupInfoDescription, conversation.group_description?.trim() || "لا يوجد وصف للمجموعة.");
    if (conversation.group_photo_path) {
      const url = await resolveGroupPhotoUrl(conversation.group_photo_path);
      if (!isCurrent()) return;
      if (url) {
        groupInfoPhoto.src = url;
        groupInfoPhoto.alt = "";
        groupInfoPhoto.setAttribute("aria-hidden", "true");
        groupInfoPhoto.hidden = false;
        if(groupInfoPhotoPlaceholder)groupInfoPhotoPlaceholder.hidden=true;
      } else {
        groupInfoPhoto.removeAttribute("src");
        groupInfoPhoto.alt = "";
        groupInfoPhoto.hidden = true;
        if(groupInfoPhotoPlaceholder)groupInfoPhotoPlaceholder.hidden=false;
      }
    }
  }
  if(isGroup) await loadGroupInviteLink(conversationId,isAdmin);

  if (!isGroup) {
    const visibleProfile = await supabase.rpc("get_visible_profiles", { p_user_ids: [partner.id] });
    if (!isCurrent()) return;
    if (visibleProfile.error) console.warn("تعذر تحميل بيانات الحساب:", visibleProfile.error.message);
    const partnerProfile = await resolveProfileAvatar(visibleProfile.data?.[0]);
    if (!isCurrent()) return;
    const usernameResult = await supabase.rpc("get_conversation_username", { p_user_id: partner.id });
    if (!isCurrent()) return;
    if (!usernameResult.error && usernameResult.data) {
      setConversationInfoValue(conversationInfoUsername, "@" + usernameResult.data);
      conversationInfoUsernameRow.hidden = false;
    } else if (usernameResult.error) console.warn("تعذر تحميل اسم المستخدم للمحادثة:", usernameResult.error.message);
    const joinDateResult = await supabase.rpc("get_profile_join_date", { p_user_id: partner.id });
    if (!isCurrent()) return;
    const joinedAt = joinDateResult.error ? null : joinDateResult.data;
    setConversationInfoValue(conversationInfoJoined, joinedAt ? new Date(joinedAt).toLocaleDateString(localStorage.getItem("mersal-language")==="en"?"en-US":"ar-JO", { dateStyle: "long" }) : "غير متوفر");
    setConversationInfoValue(conversationInfoAbout, partnerProfile?.about || "لا توجد نبذة متاحة.");
    const linksResult = await supabase.rpc("get_visible_profile_links", { p_user_id: partner.id });
    if (!isCurrent()) return;
    if (!linksResult.error && Array.isArray(linksResult.data) && linksResult.data.length) {
      conversationInfoLinks.replaceChildren();
      for (const link of linksResult.data) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = link.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = link.label?.trim() || (() => { try { return new URL(link.url).hostname; } catch { return link.url; } })();
        a.setAttribute("aria-label", (link.label?.trim() || link.url) + (localStorage.getItem("mersal-language")==="en" ? ", external link" : "، رابط خارجي"));
        li.append(a);
        conversationInfoLinks.append(li);
      }
      conversationInfoLinksRow.hidden = false;
    } else if (linksResult.error) console.warn("تعذر تحميل روابط الملف الشخصي:", linksResult.error.message);

    if (partnerProfile?.avatar_url) {
      conversationInfoPhoto.src = partnerProfile.avatar_url;
      conversationInfoPhoto.alt = "الصورة الشخصية لـ " + displayName(partner);
      conversationInfoPhoto.hidden = false;
    }
    const presence = presenceDetails.get(partner.id);
    const reciprocalHidden = privacySettingsLoaded && privacySettings.last_seen_visibility === "nobody";
    setConversationInfoValue(conversationInfoStatus, reciprocalHidden ? "حالة الظهور مخفية" : presence?.is_online ? "متصل الآن" : presence?.last_seen_at ? formatLastSeen(presence.last_seen_at) : "حالة الظهور مخفية");
  }

  if (!isCurrent()) return;
  syncConversationExpiryLanguage();
  const expiryResult = await supabase.from("conversations").select("message_expiry").eq("id", conversationId).maybeSingle();
  if (!isCurrent()) return;
  if (expiryResult.error) {
    conversationMessageExpirySaved = "inherit";
    conversationExpiryCustomMode = false;
    if (conversationMessageExpirySelect) conversationMessageExpirySelect.value = "inherit";
    if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent = "تعذر تحميل إعداد الاختفاء لهذه المحادثة.";
  } else {
    conversationMessageExpirySaved = expiryResult.data?.message_expiry || "inherit";
    conversation.message_expiry = conversationMessageExpirySaved;
    const savedCustomExpiry = parseConversationExpiryCustom(conversationMessageExpirySaved);
    conversationExpiryCustomMode = Boolean(savedCustomExpiry);
    if (conversationMessageExpirySelect) conversationMessageExpirySelect.value = savedCustomExpiry ? "inherit" : conversationMessageExpirySaved;
    if (savedCustomExpiry) {
      if (conversationExpiryCustomAmount) conversationExpiryCustomAmount.value = String(savedCustomExpiry.amount);
      if (conversationExpiryCustomUnit) conversationExpiryCustomUnit.value = savedCustomExpiry.unit;
    }
    if (conversationMessageExpiryHelp) conversationMessageExpiryHelp.textContent =
      (document.documentElement.lang === "en" ? "Current setting for everyone: " : "الإعداد الحالي للطرفين: ") +
      conversationExpiryLabel(conversationMessageExpirySaved) + ".";
  }
  updateConversationMessageExpirySaveButton();

  const createdAt = conversation.created_at;
  setConversationInfoValue(conversationInfoCreated, createdAt ? new Date(createdAt).toLocaleDateString(localStorage.getItem("mersal-language")==="en"?"en-US":"ar-JO", { dateStyle: "long" }) : "غير متوفر");
  setConversationInfoValue(conversationInfoCount, "جارٍ التحميل…");
  conversationSearchArea.hidden = true;
  conversationSearchInput.value = "";
  conversationSearchResults.replaceChildren();
  conversationSearchStatus.textContent = "اكتب كلمة لعرض النتائج.";
  groupAdminTools.hidden = !(isGroup && isOwner);
  groupMemberList.hidden = !isGroup;
  groupLeaveButton.hidden = !isGroup;
  groupDeleteEveryoneButton.hidden = !(isGroup && isOwner);
  groupRenameInput.hidden = !(isGroup && isOwner);
  groupRenameInput.previousElementSibling.hidden = !(isGroup && isOwner);
  groupRenameSaveButton.hidden = !(isGroup && isOwner);
  groupMemberList.replaceChildren();
  groupAddPeople.replaceChildren();
  groupAddSearch.value = "";
  if (isGroup) {
    activeBlockState = { blockedByMe: false, blockedByThem: false };
    updateBlockedControls();
  } else {
    await loadBlockState();
    if (!isCurrent()) return;
  }

  selectedAdditionalMembers.clear();
  groupRenameInput.value = conversation.group_name || "";
  groupDescriptionInput.value = conversation.group_description || "";
  groupDescriptionSavedValue = groupDescriptionInput.value.trim();
  updateGroupDescriptionSaveButton();
  groupPhotoSavedPath = conversation.group_photo_path || null;
  selectedGroupPhotoFile = null;
  groupPhotoRemoveRequested = false;
  groupPhotoInput.value = "";
  if (groupPhotoPreviewObjectUrl) {
    URL.revokeObjectURL(groupPhotoPreviewObjectUrl);
    groupPhotoPreviewObjectUrl = null;
  }
  if (groupPhotoSavedPath) {
    const previewUrl = await resolveGroupPhotoUrl(groupPhotoSavedPath);
    if (!isCurrent()) return;
    if (previewUrl) {
      groupPhotoPreview.src = previewUrl;
      groupPhotoPreview.hidden = false;
    } else {
      groupPhotoPreview.removeAttribute("src");
      groupPhotoPreview.hidden = true;
    }
  } else {
    groupPhotoPreview.removeAttribute("src");
    groupPhotoPreview.hidden = true;
  }
  if (!isCurrent()) return;
  groupPhotoRemoveButton.hidden = !groupPhotoSavedPath;
  updateGroupPhotoSaveButton();
  updateGroupRenameSaveButton();

  const [{ count, error }, { data: preference, error: preferenceError }] = await Promise.all([
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", conversationId),
    supabase.from("conversation_preferences").select("muted").eq("conversation_id", conversationId).eq("user_id", currentUser.id).maybeSingle()
  ]);
  if (!isCurrent()) return;
  if (error) setConversationInfoValue(conversationInfoCount, "تعذر تحميل العدد");
  else setConversationInfoValue(conversationInfoCount, new Intl.NumberFormat(localStorage.getItem("mersal-language")==="en"?"en-US":"ar-JO").format(count || 0));
  if (preferenceError) {
    activeConversationMuted = false;
    announce("تعذر تحميل إعداد الإشعارات لهذه المحادثة.", "error");
  } else activeConversationMuted = Boolean(preference?.muted);
  conversationInfoMuteButton.textContent = activeConversationMuted ? "تشغيل إشعارات المحادثة" : "كتم إشعارات المحادثة";
  if (isGroup && isCurrent()) await loadGroupManagement(conversationId);
}

function getGroupSettingsSnapshot() {
  return JSON.stringify({
    send_messages_by: groupSettingsSendSelect?.value || "everyone",
    add_members_by: groupSettingsAddSelect?.value || "admins",
    require_admin_approval: Boolean(groupSettingsApprovalCheckbox?.checked),
    status_enabled: Boolean(groupSettingsStatusEnabledCheckbox?.checked),
    status_posting_by: groupSettingsStatusPostingSelect?.value || "everyone"
  });
}
function updateGroupSettingsSaveButton() {
  if (!groupSettingsSaveButton) return;
  groupSettingsSaveButton.disabled = groupSettingsSaving || !groupSettingsSnapshot ||
    getGroupSettingsSnapshot() === groupSettingsSnapshot ||
    groupSettingsSendSelect.disabled || groupSettingsApprovalCheckbox.disabled ||
    groupSettingsStatusEnabledCheckbox.disabled || groupSettingsStatusPostingSelect.disabled;
}
function updateGroupStatusPublishButton(canManage = false) {
  groupStatusPublishingAllowed = Boolean(
    groupSettingsStatusEnabledCheckbox?.checked &&
    (groupSettingsStatusPostingSelect?.value === "everyone" || canManage)
  );
  if (groupInfoStatusPublishButton) groupInfoStatusPublishButton.hidden = !groupStatusPublishingAllowed;
}
async function openGroupSettings() {
  if (!activeConversation?.is_group || !currentUser || !groupSettingsPanel) return;
  const conversationId = activeConversation.id;
  groupSettingsMemberManagement.hidden = true;
  groupSettingsAddMembers.hidden = true;
  groupSettingsReturnFocus = document.activeElement;
  if (groupSettingsPermissionsSection) {
    groupSettingsPermissionsSection.hidden = false;
    groupSettingsPermissionsSection.setAttribute("aria-hidden", "false");
    groupSettingsPermissionsSection.removeAttribute("inert");
  }
  document.body.classList.add("group-settings-open");
  groupSettingsPanel.hidden = false;
  groupSettingsPanel.setAttribute("aria-hidden", "false");
  groupSettingsPanel.scrollTop = 0;
  groupSettingsSendSelect.disabled = true;
  groupSettingsAddSelect.disabled = true;
  groupSettingsApprovalCheckbox.disabled = true;
  groupSettingsStatusEnabledCheckbox.disabled = true;
  groupSettingsStatusPostingSelect.disabled = true;
  groupSettingsSaveButton.disabled = true;
  try {
    const permissions = await getCurrentGroupPermissions();
    if (!activeConversation?.is_group || activeConversation.id !== conversationId) {
      closeGroupSettings();
      return;
    }
    const canManage = Boolean(permissions.isAdmin);
    if (groupSettingsPermissionsSection) groupSettingsPermissionsSection.hidden = !canManage;
    const { data, error } = await supabase.from("group_settings")
      .select("send_messages_by,add_members_by,require_admin_approval,status_enabled,status_posting_by")
      .eq("conversation_id", conversationId)
      .maybeSingle();
    if (error) throw error;
    if (!activeConversation?.is_group || activeConversation.id !== conversationId) {
      closeGroupSettings();
      return;
    }
    groupSettingsSendSelect.value = data?.send_messages_by || "everyone";
    groupSettingsAddSelect.value = data?.add_members_by || "admins";
    groupSettingsApprovalCheckbox.checked = Boolean(data?.require_admin_approval);
    groupSettingsStatusEnabledCheckbox.checked = data?.status_enabled !== false;
    groupSettingsStatusPostingSelect.value = data?.status_posting_by || "everyone";
    groupSettingsSendSelect.disabled = !canManage;
    groupSettingsAddSelect.disabled = !canManage;
    groupSettingsApprovalCheckbox.disabled = !canManage;
    groupSettingsStatusEnabledCheckbox.disabled = !canManage;
    groupSettingsStatusPostingSelect.disabled = !canManage;
    groupJoinRequestsSection.hidden = !canManage;
    updateGroupStatusPublishButton(canManage);
    groupSettingsSnapshot = getGroupSettingsSnapshot();
    updateGroupSettingsSaveButton();
    if (canManage) void loadGroupJoinRequests(conversationId);
    groupSettingsCloseButton.focus();
  } catch (error) {
    announce("تعذر تحميل إعدادات المجموعة." + (error?.message ? " " + error.message : ""), "error");
    closeGroupSettings();
  }
}
function closeGroupSettings() {
  if (!groupSettingsPanel) return;
  groupSettingsPanel.hidden = true;
  groupSettingsPanel.setAttribute("aria-hidden", "true");
  groupSettingsMemberManagement.hidden = true;
  groupSettingsAddMembers.hidden = true;
  groupStatusPublishingAllowed = false;
  document.body.classList.remove("group-settings-open");
  const target = groupSettingsReturnFocus?.isConnected ? groupSettingsReturnFocus : groupSettingsOpenButton;
  groupSettingsReturnFocus = null;
  target?.focus?.();
}

async function openGroupMoreOptions(){
  if(!activeConversation?.is_group||!currentUser||!groupMoreOptionsPanel)return;
  groupMoreOptionsReturnFocus=document.activeElement;
  const conversationId=activeConversation.id;
  groupMoreOptionsPanel.hidden=false;
  groupMoreOptionsPanel.setAttribute("aria-hidden","false");
  document.body.classList.add("group-settings-open");
  groupMoreOptionsPanel.scrollTop=0;
  const tools=$("#group-admin-tools");
  if(tools)tools.hidden=true;
  try{
    const permissions=await getCurrentGroupPermissions();
    if(!activeConversation?.is_group||activeConversation.id!==conversationId){closeGroupMoreOptions();return;}
    if(tools)tools.hidden=!permissions.isOwner;
    if(groupSettingsInfoSection){
      groupSettingsInfoSection.hidden=false;
      groupSettingsInfoSection.setAttribute("aria-hidden","false");
      groupSettingsInfoSection.removeAttribute("inert");
    }
    groupMoreOptionsCloseButton?.focus();
  }catch(error){
    closeGroupMoreOptions();
    announce("تعذر تحميل المزيد من خيارات المجموعة: "+(error.message||"حاول مرة أخرى."),"error");
  }
}
function closeGroupMoreOptions(){
  if(!groupMoreOptionsPanel||groupMoreOptionsPanel.hidden)return;
  groupMoreOptionsPanel.hidden=true;
  groupMoreOptionsPanel.setAttribute("aria-hidden","true");
  if(groupSettingsInfoSection){
    groupSettingsInfoSection.hidden=true;
    groupSettingsInfoSection.setAttribute("aria-hidden","true");
    groupSettingsInfoSection.setAttribute("inert","");
  }
  document.body.classList.remove("group-settings-open");
  const target=groupMoreOptionsReturnFocus?.isConnected?groupMoreOptionsReturnFocus:groupMoreOptionsOpenButton;
  groupMoreOptionsReturnFocus=null;
  target?.focus?.();
}
if(groupMoreOptionsOpenButton)groupMoreOptionsOpenButton.addEventListener("click",()=>void openGroupMoreOptions());
if(groupMoreOptionsCloseButton)groupMoreOptionsCloseButton.addEventListener("click",closeGroupMoreOptions);
if(groupMoreOptionsPanel)groupMoreOptionsPanel.addEventListener("keydown",event=>{if(event.key==="Escape")closeGroupMoreOptions();});

if (groupSettingsOpenButton) groupSettingsOpenButton.addEventListener("click", () => void openGroupSettings());
if (groupSettingsCloseButton) groupSettingsCloseButton.addEventListener("click", closeGroupSettings);
if (groupSettingsPanel) groupSettingsPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") closeGroupSettings();
});
[groupSettingsSendSelect, groupSettingsAddSelect, groupSettingsApprovalCheckbox, groupSettingsStatusEnabledCheckbox, groupSettingsStatusPostingSelect].forEach(control => {
  control?.addEventListener("change", updateGroupSettingsSaveButton);
});
if (groupInfoStatusPublishButton) groupInfoStatusPublishButton.addEventListener("click", () => {
  if (!groupStatusPublishingAllowed || !activeConversation?.is_group) return;
  openStatusComposer(activeConversation.id, groupInfoStatusPublishButton);
});
if (groupSettingsSaveButton) groupSettingsSaveButton.addEventListener("click", async () => {
  if (!activeConversation?.is_group || !currentUser || groupSettingsSaving || groupSettingsSendSelect.disabled) return;
  groupSettingsSaving = true;
  updateGroupSettingsSaveButton();
  try {
    const conversationId = activeConversation.id;
    const payload = {
      conversation_id: conversationId,
      send_messages_by: groupSettingsSendSelect.value,
      add_members_by: groupSettingsAddSelect.value,
      require_admin_approval: groupSettingsApprovalCheckbox.checked,
      status_enabled: groupSettingsStatusEnabledCheckbox.checked,
      status_posting_by: groupSettingsStatusPostingSelect.value,
      updated_by: currentUser.id
    };
    const { error } = await supabase.from("group_settings").upsert(payload, { onConflict: "conversation_id" });
    if (error) throw error;
    groupInviteTokenCache.delete(conversationId);
    if (activeConversation?.id === conversationId) {
      const permissions = await getCurrentGroupPermissions();
      if (activeConversation?.id === conversationId) await loadGroupInviteLink(conversationId, permissions.isAdmin);
    }
    const savedPermissions = await getCurrentGroupPermissions();
    updateGroupStatusPublishButton(Boolean(savedPermissions.isAdmin));
    groupSettingsSnapshot = getGroupSettingsSnapshot();
    updateGroupSettingsSaveButton();
    announce("تم حفظ إعدادات المجموعة.");
  } catch (error) {
    announce("تعذر حفظ إعدادات المجموعة." + (error?.message ? " " + error.message : ""), "error");
  } finally {
    groupSettingsSaving = false;
    updateGroupSettingsSaveButton();
  }
});

if (groupJoinRequestsRefreshButton) groupJoinRequestsRefreshButton.addEventListener("click", () => {
  if (activeConversation?.is_group) void loadGroupJoinRequests(activeConversation.id);
});

async function loadGroupJoinRequests(conversationId) {
  if (!groupJoinRequestsList || !groupJoinRequestsSection || !currentUser) return;
  if (activeConversation?.id !== conversationId) return;
  groupJoinRequestsList.replaceChildren();
  groupJoinRequestsStatus.textContent = "جارٍ تحميل طلبات الانضمام…";
  groupJoinRequestsRefreshButton.disabled = true;
  try {
    const { data, error } = await supabase.rpc("list_group_join_requests", { p_conversation_id: conversationId });
    if (error) throw error;
    if (activeConversation?.id !== conversationId) return;
    const requests = Array.isArray(data) ? data : [];
    groupJoinRequestsList.replaceChildren();
    if (!requests.length) {
      groupJoinRequestsStatus.textContent = "لا توجد طلبات انضمام معلقة.";
      return;
    }
    groupJoinRequestsStatus.textContent = "";
    for (const request of requests) {
      const item = document.createElement("li");
      item.className = "group-join-request-item";
      const identity = document.createElement("div");
      identity.className = "group-join-request-identity";
      const name = safeText("span", "group-join-request-name", request.display_name || "مستخدم مرسال");
      name.setAttribute("data-no-translate", "");
      identity.append(name);
      const date = safeText("span", "group-join-request-date", request.requested_at ? new Date(request.requested_at).toLocaleString(document.documentElement.lang === "en" ? "en-US" : "ar-JO", { dateStyle: "medium", timeStyle: "short" }) : "");
      identity.append(date);
      item.append(identity);
      const actions = document.createElement("div");
      actions.className = "group-join-request-actions";
      for (const [approve, label] of [[true, "موافقة"], [false, "رفض"]]) {
        const button = safeText("button", approve ? "quiet-button group-join-approve" : "quiet-button group-join-reject", label);
        button.type = "button";
        button.setAttribute("aria-label", (approve ? "الموافقة على الانضمام" : "رفض طلب الانضمام") + ": " + (request.display_name || "مستخدم مرسال"));
        button.addEventListener("click", async () => {
          if (button.disabled || activeConversation?.id !== conversationId) return;
          actions.querySelectorAll("button").forEach(control => control.disabled = true);
          try {
            const { error: reviewError } = await supabase.rpc("review_group_join_request", { p_request_id: request.request_id, p_approve: approve });
            if (reviewError) throw reviewError;
            announce(approve ? "تمت الموافقة على طلب الانضمام." : "تم رفض طلب الانضمام.");
            await loadGroupJoinRequests(conversationId);
            if (approve && activeConversation?.id === conversationId) {
              await loadGroupManagement(conversationId);
              await refreshGroupHeaderMemberCount(conversationId);
            }
          } catch (error) {
            announce("تعذر تحديث طلب الانضمام." + (error?.message ? " " + error.message : ""), "error");
            actions.querySelectorAll("button").forEach(control => control.disabled = false);
          }
        });
        actions.append(button);
      }
      item.append(actions);
      groupJoinRequestsList.append(item);
    }
  } catch (error) {
    if (activeConversation?.id === conversationId) {
      groupJoinRequestsStatus.textContent = "تعذر تحميل طلبات الانضمام.";
      announce("تعذر تحميل طلبات الانضمام." + (error?.message ? " " + error.message : ""), "error");
    }
  } finally {
    groupJoinRequestsRefreshButton.disabled = false;
  }
}

async function getCurrentGroupPermissions(){
  if(!activeConversation?.is_group||!currentUser)return {isOwner:false,isAdmin:false};
  const isOwner=activeConversation.user_one===currentUser.id;
  if(isOwner)return {isOwner:true,isAdmin:true};
  const {data,error}=await supabase.from("conversation_members").select("role").eq("conversation_id",activeConversation.id).eq("user_id",currentUser.id).maybeSingle();
  if(error){console.warn("تعذر التحقق من صلاحية مشرف المجموعة:",error.message);return {isOwner:false,isAdmin:false};}
  return {isOwner:false,isAdmin:data?.role==="admin"};
}
async function loadGroupManagement(expectedConversationId = activeConversation?.id){
  const conversation = activeConversation;
  if(!conversation?.is_group||!currentUser||conversation.id!==expectedConversationId)return;
  const permissions=await getCurrentGroupPermissions();
  if(activeConversation?.id!==expectedConversationId)return;
  const {data:members,error}=await supabase.from("conversation_members").select("user_id,role").eq("conversation_id",expectedConversationId);
  if(activeConversation?.id!==expectedConversationId)return;
  if(error){announce("تعذر تحميل أعضاء المجموعة: "+error.message,"error");return;}
  // The group creator is a participant even when they do not have a row in conversation_members.
  const displayMembers=[...(members||[])];
  const ownerId=conversation.user_one;
  if(ownerId&&!displayMembers.some(member=>member.user_id===ownerId)){
    displayMembers.unshift({user_id:ownerId,role:"owner"});
  }
  activeGroupMemberIds=new Set(displayMembers.map(member=>member.user_id));
  if (activeConversation?.id === expectedConversationId) {
    activeGroupMemberCount = displayMembers.length;
    if(groupMemberCountLabel)groupMemberCountLabel.textContent=new Intl.NumberFormat(localStorage.getItem("mersal-language")==="en"?"en-US":"ar-JO").format(displayMembers.length);
    updateGroupHeaderAccessibleLabel();
  }
  const ids=[...activeGroupMemberIds];let profiles=[];
  if(ids.length){const result=await supabase.from("profiles").select("id,display_name").in("id",ids);if(activeConversation?.id!==expectedConversationId)return;if(result.error){announce("تعذر تحميل أسماء الأعضاء.","error");return;}profiles=result.data||[];}
  const profileMap=new Map(profiles.map(profile=>[profile.id,profile]));groupMemberList.replaceChildren();
  for(const member of displayMembers){
    const isSelf=member.user_id===currentUser.id,isGroupOwner=member.user_id===ownerId;
    const name=profileMap.get(member.user_id)?.display_name||"مستخدم مرسال";
    const roleLabel=isGroupOwner?"منشئ المجموعة":member.role==="admin"?"مشرف":"عضو";
    const item=document.createElement("li");
    const memberButton=safeText("button","group-member-name","");
    memberButton.type="button";
    const memberName=safeText("span","group-member-display-name",name);
    memberName.setAttribute("data-no-translate","");
    memberButton.append(memberName);
    if(isSelf)memberButton.append(document.createTextNode(localStorage.getItem("mersal-language")==="en"?" (You)":" (أنت)"));
    const english = localStorage.getItem("mersal-language") === "en";
    memberButton.setAttribute("aria-label", name + (isSelf ? (english ? ", you" : "، أنت") : "") + (english ? ", " : "، ") + (english ? (isGroupOwner ? "Group creator" : member.role === "admin" ? "Admin" : "Member") : roleLabel));
    memberButton.addEventListener("click",()=>openGroupMemberOptions(member.user_id,name,roleLabel,member.role,isGroupOwner,permissions,memberButton));
    const roleText = safeText("span","group-member-role",roleLabel);
    roleText.setAttribute("aria-hidden","true");
    item.append(memberButton,roleText);
    groupMemberList.append(item);
  }
  renderGroupAddPeople();
}
function renderGroupAddPeople(){
  const term=groupAddSearch.value.trim().toLocaleLowerCase();groupAddPeople.replaceChildren();
  const available=people.filter(person=>!activeGroupMemberIds.has(person.id)&&displayName(person).toLocaleLowerCase().includes(term));
  if(!available.length){groupAddPeople.append(safeText("li","empty-item","لا يوجد أشخاص متاحون للإضافة."));return;}
  for(const person of available){
    const item=document.createElement("li"),label=document.createElement("label"),checkbox=document.createElement("input");
    label.className="group-person-choice";checkbox.type="checkbox";checkbox.checked=selectedAdditionalMembers.has(person.id);
    checkbox.addEventListener("change",()=>{if(checkbox.checked)selectedAdditionalMembers.add(person.id);else selectedAdditionalMembers.delete(person.id);});
    label.append(checkbox,document.createTextNode(displayName(person)));item.append(label);groupAddPeople.append(item);
  }
}
async function openGroupMemberOptions(userId,name,roleLabel,role,isGroupOwner,permissions,returnFocus){
  groupMemberOptionsReturnFocus=returnFocus;
  const isSelf=userId===currentUser?.id;
  // Keep member actions inside the member-options dialog; never jump to Group Settings.
  let livePermissions=permissions;
  if(!isSelf && !isGroupOwner && permissions.isAdmin){
    livePermissions=await getCurrentGroupPermissions();
    if(!livePermissions.isAdmin || !activeConversation?.is_group)return;
  }
  groupMemberOptionsName.textContent=name;
  groupMemberOptionsRole.textContent=roleLabel;
  groupMemberOptionsActions.replaceChildren();
  if(!isSelf && livePermissions.isAdmin && !isGroupOwner){
    if(livePermissions.isOwner){
      const roleButton=safeText("button","quiet-button group-member-action",role==="admin"?"إزالة صفة المشرف":"تعيين مشرف");
      roleButton.type="button";
      roleButton.addEventListener("click",()=>{void manageGroupMember(userId,name,role==="admin"?"demote":"promote");});
      groupMemberOptionsActions.append(roleButton);
    }
    if(livePermissions.isOwner || role!=="admin"){
      const remove=safeText("button","danger-button group-member-remove","إزالة من المجموعة");
      remove.type="button";
      remove.addEventListener("click",()=>{void manageGroupMember(userId,name,"remove");});
      groupMemberOptionsActions.append(remove);
    }
  }
  if(!isSelf){
    const messageButton=safeText("button","primary-button group-member-action","مراسلة");
    messageButton.type="button";
    messageButton.addEventListener("click",()=>{
      closeGroupMemberOptions();
      void openConversation({id:userId,display_name:name});
    });
    groupMemberOptionsActions.append(messageButton);
  }
  if(!groupMemberOptionsActions.childElementCount){
    groupMemberOptionsActions.append(safeText("p","group-member-no-actions","لا توجد إجراءات متاحة لهذا العضو."));
  }
  groupMemberOptionsPanel.hidden=false;
  document.body.classList.add("group-member-options-fullscreen");
  closeGroupMemberOptionsButton.focus();
}
function closeGroupMemberOptions(){
  groupMemberOptionsPanel.hidden=true;
  document.body.classList.remove("group-member-options-fullscreen");
  if(groupMemberOptionsReturnFocus?.isConnected)groupMemberOptionsReturnFocus.focus();
}
function closeGroupSettingsMemberManagement(){
  groupSettingsMemberManagement.hidden=true;
  groupSettingsMemberActions.replaceChildren();
  groupSettingsCloseButton?.focus();
}
groupSettingsMemberBackButton.textContent = "العودة إلى معلومات المجموعة";
groupSettingsMemberBackButton.setAttribute("aria-label", "العودة إلى معلومات المجموعة");
groupSettingsMemberBackButton.addEventListener("click", closeGroupSettings);
closeGroupMemberOptionsButton.addEventListener("click",closeGroupMemberOptions);
groupMemberOptionsPanel.addEventListener("keydown",event=>{if(event.key==="Escape")closeGroupMemberOptions();});
async function manageGroupMember(userId,name,action){
  if(!activeConversation?.is_group||!currentUser)return;
  const prompts={promote:"هل تريد تعيين "+name+" مشرفًا في المجموعة؟",demote:"هل تريد إزالة صفة المشرف عن "+name+"؟",remove:"هل تريد إزالة "+name+" من المجموعة؟"};
  if(!window.confirm(prompts[action]||"تأكيد الإجراء؟"))return;
  const {error}=await supabase.rpc("manage_group_member",{p_conversation_id:activeConversation.id,p_target_user_id:userId,p_action:action});
  if(error){announce("تعذر تنفيذ الإجراء: "+(error.message||"حاول مرة أخرى."),"error");return;}
  if(!groupSettingsMemberManagement.hidden)closeGroupSettingsMemberManagement();
  else closeGroupMemberOptions();
  await loadGroupManagement();await loadConversations();
  announce(action==="promote"?"تم تعيينه مشرفًا.":action==="demote"?"تمت إزالة صفة المشرف.":"تمت إزالة العضو.");
}
groupAddSearch.addEventListener("input",renderGroupAddPeople);
async function canCurrentUserAddGroupMembers(){
  if(!activeConversation?.is_group||!currentUser)return false;
  const permissions=await getCurrentGroupPermissions();
  if(permissions.isAdmin)return true;
  const {data,error}=await supabase.from("group_settings").select("add_members_by").eq("conversation_id",activeConversation.id).maybeSingle();
  if(error){console.warn("تعذر التحقق من صلاحية إضافة الأعضاء:",error.message);return false;}
  return data?.add_members_by==="everyone";
}
groupAddMembersButton.addEventListener("click",async()=>{
  if(!activeConversation?.is_group||!(await canCurrentUserAddGroupMembers()))return;
  closeGroupMoreOptions();
  await openGroupSettings();
  if(groupSettingsPanel.hidden||!activeConversation?.is_group||!(await canCurrentUserAddGroupMembers()))return;
  groupSettingsAddMembers.hidden=false;
  renderGroupAddPeople();
  groupSettingsAddMembers.scrollIntoView({block:"start",behavior:"auto"});
  groupAddSearch.focus();
});
function closeGroupAddPanel(){
  groupSettingsAddMembers.hidden=true;
  groupSettingsCloseButton?.focus();
}
closeGroupAddButton.addEventListener("click",closeGroupAddPanel);
groupAddPanel.addEventListener("keydown",event=>{if(event.key==="Escape")closeGroupAddPanel();});
groupAddSelectedButton.addEventListener("click",async()=>{
  if(!activeConversation?.is_group||!(await canCurrentUserAddGroupMembers()))return;
  const ids=[...selectedAdditionalMembers].filter(id=>!activeGroupMemberIds.has(id));
  if(!ids.length){announce("اختر شخصًا واحدًا على الأقل.","error");return;}
  groupAddSelectedButton.disabled=true;
  try{const rows=ids.map(user_id=>({conversation_id:activeConversation.id,user_id,role:"member"}));const {error}=await supabase.from("conversation_members").insert(rows);if(error)throw error;selectedAdditionalMembers.clear();await loadGroupManagement();await loadConversations();closeGroupAddPanel();announce("تمت إضافة الأعضاء.");}
  catch(error){announce("تعذرت إضافة الأعضاء: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{groupAddSelectedButton.disabled=false;}
});
let groupRenameSaveInProgress = false;
function updateGroupDescriptionSaveButton(){
  groupDescriptionSaveButton.disabled=groupDescriptionSaveInProgress||!activeConversation?.is_group||activeConversation.user_one!==currentUser?.id||groupDescriptionInput.value.trim()===groupDescriptionSavedValue;
}
groupDescriptionInput.addEventListener("input",updateGroupDescriptionSaveButton);
groupDescriptionSaveButton.addEventListener("click",async()=>{
  if(!activeConversation?.is_group||activeConversation.user_one!==currentUser?.id||groupDescriptionSaveInProgress)return;
  const description=groupDescriptionInput.value.trim();if(description===groupDescriptionSavedValue)return;
  groupDescriptionSaveInProgress=true;updateGroupDescriptionSaveButton();
  try{
    const {data,error}=await supabase.from("conversations").update({group_description:description||null}).eq("id",activeConversation.id).eq("user_one",currentUser.id).select("id").maybeSingle();
    if(error||!data)throw error||new Error("لا تملك صلاحية تعديل وصف المجموعة.");
    activeConversation.group_description=description||null;groupDescriptionSavedValue=description;
    await loadConversations();await updateConversationInfo();announce("تم حفظ وصف المجموعة.");
  }catch(error){announce("تعذر حفظ وصف المجموعة: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{groupDescriptionSaveInProgress=false;updateGroupDescriptionSaveButton();}
});
function updateGroupPhotoSaveButton(){
  groupPhotoSaveButton.disabled=groupPhotoSaveInProgress||!activeConversation?.is_group||activeConversation.user_one!==currentUser?.id||(!selectedGroupPhotoFile&&!groupPhotoRemoveRequested);
}
groupPhotoChooseButton.addEventListener("click",()=>{if(activeConversation?.is_group&&activeConversation.user_one===currentUser?.id)groupPhotoInput.click();});
groupPhotoInput.addEventListener("change",()=>{
  const file=groupPhotoInput.files?.[0];if(!file)return;
  if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)){announce("صورة المجموعة يجب أن تكون بصيغة JPG أو PNG أو WebP أو GIF.","error");groupPhotoInput.value="";return;}
  if(file.size>50*1024*1024){announce("حجم صورة المجموعة أكبر من 50 ميغابايت.","error");groupPhotoInput.value="";return;}
  selectedGroupPhotoFile=file;groupPhotoRemoveRequested=false;
  if(groupPhotoPreviewObjectUrl)URL.revokeObjectURL(groupPhotoPreviewObjectUrl);
  groupPhotoPreviewObjectUrl=URL.createObjectURL(file);groupPhotoPreview.src=groupPhotoPreviewObjectUrl;groupPhotoPreview.alt="معاينة صورة المجموعة المحددة";groupPhotoPreview.hidden=false;
  groupPhotoRemoveButton.hidden=!groupPhotoSavedPath;updateGroupPhotoSaveButton();
});
groupPhotoRemoveButton.addEventListener("click",()=>{
  if(!groupPhotoSavedPath)return;selectedGroupPhotoFile=null;groupPhotoRemoveRequested=true;groupPhotoInput.value="";
  if(groupPhotoPreviewObjectUrl){URL.revokeObjectURL(groupPhotoPreviewObjectUrl);groupPhotoPreviewObjectUrl=null;}
  groupPhotoPreview.removeAttribute("src");groupPhotoPreview.hidden=true;updateGroupPhotoSaveButton();
});
groupPhotoSaveButton.addEventListener("click",async()=>{
  if(!activeConversation?.is_group||activeConversation.user_one!==currentUser?.id||groupPhotoSaveInProgress)return;
  const conversationId=activeConversation.id,oldPath=groupPhotoSavedPath;groupPhotoSaveInProgress=true;updateGroupPhotoSaveButton();
  let uploadedPath=null;
  try{
    let nextPath=oldPath;
    if(selectedGroupPhotoFile){
      const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"}[selectedGroupPhotoFile.type];
      uploadedPath=conversationId+"/"+currentUser.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:uploadError}=await supabase.storage.from("mersal-group-photos").upload(uploadedPath,selectedGroupPhotoFile,{contentType:selectedGroupPhotoFile.type,upsert:false});
      if(uploadError)throw uploadError;nextPath=uploadedPath;
    }else if(groupPhotoRemoveRequested)nextPath=null;
    const {data,error}=await supabase.from("conversations").update({group_photo_path:nextPath}).eq("id",conversationId).eq("user_one",currentUser.id).select("id").maybeSingle();
    if(error||!data)throw error||new Error("لا تملك صلاحية تعديل صورة المجموعة.");
    activeConversation.group_photo_path=nextPath;groupPhotoSavedPath=nextPath;selectedGroupPhotoFile=null;groupPhotoRemoveRequested=false;groupPhotoInput.value="";
    if(groupPhotoPreviewObjectUrl){URL.revokeObjectURL(groupPhotoPreviewObjectUrl);groupPhotoPreviewObjectUrl=null;}
    if(oldPath&&oldPath!==nextPath)await supabase.storage.from("mersal-group-photos").remove([oldPath]);
    if(nextPath){groupPhotoUrlCache.delete(nextPath);const url=await resolveGroupPhotoUrl(nextPath);if(url){groupPhotoPreview.src=url;groupPhotoPreview.hidden=false;}else groupPhotoPreview.hidden=true;}
    else{groupPhotoPreview.removeAttribute("src");groupPhotoPreview.hidden=true;}
    groupPhotoRemoveButton.hidden=!nextPath;await loadConversations();await updateConversationInfo();
    announce(nextPath?"تم حفظ صورة المجموعة.":"تمت إزالة صورة المجموعة.");
  }catch(error){
    if(uploadedPath)await supabase.storage.from("mersal-group-photos").remove([uploadedPath]).catch(()=>{});
    announce("تعذر حفظ صورة المجموعة: "+(error.message||"حاول مرة أخرى."),"error");
  }finally{groupPhotoSaveInProgress=false;updateGroupPhotoSaveButton();}
});
function updateGroupRenameSaveButton() {
  if (!groupRenameSaveButton) return;
  const original = String(activeConversation?.group_name || "").trim();
  const current = groupRenameInput.value.trim();
  groupRenameSaveButton.disabled = groupRenameSaveInProgress || !activeConversation?.is_group || current.length < 2 || current === original;
}
groupRenameInput.addEventListener("input", updateGroupRenameSaveButton);
groupRenameSaveButton.addEventListener("click",async()=>{
  if(!activeConversation?.is_group||activeConversation.user_one!==currentUser.id)return;
  const name=groupRenameInput.value.trim();
  if(name.length<2){announce("اسم المجموعة يجب أن يتكون من حرفين على الأقل.","error");groupRenameInput.focus();return;}
  if (name === String(activeConversation.group_name || "").trim() || groupRenameSaveInProgress) return;
  groupRenameSaveInProgress = true;
  updateGroupRenameSaveButton();
  try{const {data,error}=await supabase.from("conversations").update({group_name:name}).eq("id",activeConversation.id).eq("user_one",currentUser.id).select("id").maybeSingle();if(error||!data)throw error||new Error("لا تملك صلاحية تغيير الاسم.");activeConversation.group_name=name;chatPartnerName.textContent=name;updateGroupHeaderAccessibleLabel();await loadConversations();await updateConversationInfo();announce("تم تغيير اسم المجموعة.");}
  catch(error){announce("تعذر تغيير اسم المجموعة: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{groupRenameSaveInProgress=false;updateGroupRenameSaveButton();}
});
async function deleteActiveGroup(deleteForEveryone){
  if(!activeConversation?.is_group||!currentUser)return;
  if(deleteForEveryone&&activeConversation.user_one!==currentUser.id)return;
  const confirmation=deleteForEveryone
    ?"سيتم حذف المجموعة نهائيًا من عند جميع الأعضاء، بما في ذلك الرسائل والملفات. لا يمكن التراجع. هل تريد المتابعة؟"
    :"سيتم حذف المجموعة من قائمتك وإزالتك منها فقط. ستبقى المجموعة وباقي الرسائل متاحة للأعضاء الآخرين. هل تريد المتابعة؟";
  if(!window.confirm(confirmation))return;
  const button=deleteForEveryone?groupDeleteEveryoneButton:groupLeaveButton;
  button.disabled=true;
  try{
    const id=activeConversation.id;
    const result=await supabase.rpc("delete_group",{p_conversation_id:id,p_delete_for_everyone:deleteForEveryone});
    if(result.error)throw result.error;
    if(activeCall)await endVoiceCall(true);
    if(realtimeChannel){await supabase.removeChannel(realtimeChannel);realtimeChannel=null;}
    await closeCallChannel(id);
    conversationInfoPanel.hidden=true;
    document.body.classList.remove("conversation-info-fullscreen","chat-fullscreen");
    workspace.classList.remove("chat-open");
    chatView.hidden=true;chatEmpty.hidden=false;
    activeConversation=null;activePartner=null;
    await loadConversations();
    announce(deleteForEveryone?"تم حذف المجموعة للجميع.":"تم حذف المجموعة من عندك.");
  }catch(error){
    announce("تعذر حذف المجموعة: "+(error.message||"حاول مرة أخرى."),"error");
  }finally{button.disabled=false;}
}
groupLeaveButton.addEventListener("click",()=>{closeGroupMoreOptions();deleteActiveGroup(false);});
groupDeleteEveryoneButton.addEventListener("click",()=>{closeGroupMoreOptions();deleteActiveGroup(true);});

blockPersonButton.addEventListener("click",async()=>{
  if(!activeConversation||activeConversation.is_group||!activePartner||!currentUser||activeBlockState.blockedByThem&&!activeBlockState.blockedByMe)return;
  if(!activeBlockState.blockedByMe&&!window.confirm("لن يتمكن هذا الشخص من مراسلتك أو الاتصال بك عبر مرسال. هل تريد حظره؟"))return;
  blockPersonButton.disabled=true;
  try{
    if(activeBlockState.blockedByMe){
      const {error}=await supabase.from("user_blocks").delete().eq("blocker_id",currentUser.id).eq("blocked_id",activePartner.id);
      if(error)throw error;
    }else{
      const {error}=await supabase.from("user_blocks").insert({blocker_id:currentUser.id,blocked_id:activePartner.id});
      if(error&&error.code!=="23505")throw error;
    }
    await loadBlockState();
    if(isPrivateConversationBlocked()&&activeCall){await endVoiceCall(true);updateBlockedControls();}
    announce(activeBlockState.blockedByMe?"تم حظر الشخص.":"تم إلغاء الحظر.");
  }catch(error){announce("تعذر تغيير الحظر: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{blockPersonButton.disabled=activeBlockState.blockedByThem&&!activeBlockState.blockedByMe;}
});

conversationDeleteButton.addEventListener("click",async()=>{
  if(!activeConversation||!currentUser)return;
  const id=activeConversation.id,isGroup=Boolean(activeConversation.is_group);
  const label=isGroup?"المجموعة":"الدردشة";
  if(!window.confirm("سيتم حذف "+label+" من قائمتك فقط. لن تُحذف لدى بقية المشاركين، وستظهر مجددًا عند وصول رسالة جديدة. هل تريد المتابعة؟"))return;
  conversationDeleteButton.disabled=true;
  try{
    const {error}=await supabase.from("conversation_hidden_for").insert({conversation_id:id,user_id:currentUser.id});
    if(error&&error.code!=="23505")throw error;
    if(activeCall)await endVoiceCall(true);
    if(realtimeChannel){await supabase.removeChannel(realtimeChannel);realtimeChannel=null;}
    await closeCallChannel(id);
    conversationInfoPanel.hidden=true;
    groupAddPanel.hidden=true;
    document.body.classList.remove("conversation-info-fullscreen","group-add-fullscreen","chat-fullscreen");
    workspace.classList.remove("chat-open");
    chatView.hidden=true;chatEmpty.hidden=false;
    activeConversation=null;activePartner=null;
    activeBlockState={blockedByMe:false,blockedByThem:false};
    await loadConversations();
    announce("تم حذف الدردشة من قائمتك.");
  }catch(error){announce("تعذر حذف الدردشة: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{conversationDeleteButton.disabled=false;}
});

conversationInfoMuteButton.addEventListener("click",async()=>{
  if(!activeConversation||!currentUser)return;
  conversationInfoMuteButton.disabled=true;const muted=!activeConversationMuted;
  try{const {error}=await supabase.from("conversation_preferences").upsert({conversation_id:activeConversation.id,user_id:currentUser.id,muted,updated_at:new Date().toISOString()},{onConflict:"conversation_id,user_id"});if(error)throw error;activeConversationMuted=muted;conversationInfoMuteButton.textContent=muted?"تشغيل إشعارات المحادثة":"كتم إشعارات المحادثة";announce(muted?"تم كتم إشعارات المحادثة.":"تم تشغيل إشعارات المحادثة.");}
  catch(error){announce("تعذر تغيير الإشعارات: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{conversationInfoMuteButton.disabled=false;}
});
conversationInfoClearButton.addEventListener("click",async()=>{
  if(!activeConversation||!currentUser)return;
  if(!window.confirm("سيتم إخفاء رسائل هذه المحادثة من جهازك فقط، ولن تُحذف عند الطرف الآخر. هل تريد المتابعة؟"))return;
  conversationInfoClearButton.disabled=true;
  try{
    const id=activeConversation.id;let all=[];
    for(let offset=0;;offset+=500){const {data,error}=await supabase.from("messages").select("id").eq("conversation_id",id).order("created_at",{ascending:true}).range(offset,offset+499);if(error)throw error;all=all.concat(data||[]);if(!data||data.length<500)break;}
    const {data:hidden,error:hiddenError}=await supabase.from("message_hidden_for").select("message_id").eq("user_id",currentUser.id);if(hiddenError)throw hiddenError;
    const hiddenIds=new Set((hidden||[]).map(row=>row.message_id)),rows=all.filter(message=>!hiddenIds.has(message.id)).map(message=>({message_id:message.id,user_id:currentUser.id}));
    for(let i=0;i<rows.length;i+=100){const {error}=await supabase.from("message_hidden_for").insert(rows.slice(i,i+100));if(error)throw error;}
    await loadMessages();conversationInfoPanel.hidden=true;document.body.classList.remove("conversation-info-fullscreen");announce("تم مسح المحادثة من جهازك.");
  }catch(error){announce("تعذر مسح المحادثة: "+(error.message||"حاول مرة أخرى."),"error");}
  finally{conversationInfoClearButton.disabled=false;}
});
conversationSearchInput.addEventListener("input", () => {
  const term = conversationSearchInput.value.trim().toLocaleLowerCase();
  conversationSearchResults.replaceChildren();
  if (!term) {
    conversationSearchArea.hidden = true;
    conversationSearchStatus.textContent = "اكتب كلمة لعرض النتائج.";
    return;
  }
  conversationSearchArea.hidden = false;
  const matches = [...messagesList.querySelectorAll(".message")].filter(item => {
    const text = [...item.querySelectorAll(".message-body, .attachment-file-name")]
      .map(node => node.textContent || "").join(" ").toLocaleLowerCase();
    return text.includes(term);
  });
  conversationSearchStatus.textContent = matches.length
    ? "عدد النتائج: " + new Intl.NumberFormat("ar-JO").format(matches.length)
    : "لا توجد نتائج ضمن الرسائل المحمّلة حاليًا.";
  for (const item of matches) {
    const messageText = [...item.querySelectorAll(".message-body, .attachment-file-name")]
      .map(node => node.textContent || "").join(" ").trim() || "مرفق";
    const time = item.querySelector(".message-time")?.textContent || "";
    const result = document.createElement("li");
    const button = safeText("button", "conversation-search-result", messageText.slice(0, 180) + (time ? "، " + time : ""));
    button.type = "button";
    button.addEventListener("click", () => {
      conversationInfoPanel.hidden = true;
      document.body.classList.remove("conversation-info-fullscreen");
      item.tabIndex = -1;
      item.scrollIntoView({ behavior: "smooth", block: "center" });
      item.focus();
    });
    result.append(button);
    conversationSearchResults.append(result);
  }
});
conversationInfoExportButton.addEventListener("click", async () => {
  if (!activeConversation || !currentUser) return;
  conversationInfoExportButton.disabled = true;
  try {
    const { data, error } = await supabase.from("messages")
      .select("id,sender_id,body,created_at,is_deleted")
      .eq("conversation_id", activeConversation.id)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw error;
    const rows = data || [];
    const { data: hiddenRows, error: hiddenError } = await supabase.from("message_hidden_for")
      .select("message_id").eq("user_id", currentUser.id);
    if (hiddenError) throw hiddenError;
    const hiddenIds = new Set((hiddenRows || []).map(row => row.message_id));
    const visible = rows.filter(row => !hiddenIds.has(row.id));
    const senderIds = [...new Set(visible.map(row => row.sender_id).filter(Boolean))];
    let names = new Map();
    if (senderIds.length) {
      const { data: profiles, error: profileError } = await supabase.from("profiles")
        .select("id,display_name").in("id", senderIds);
      if (profileError) throw profileError;
      names = new Map((profiles || []).map(profile => [profile.id, profile.display_name || "مستخدم مرسال"]));
    }
    const title = activeConversation.is_group
      ? (activeConversation.group_name || "مجموعة")
      : displayName(activePartner);
    const lines = ["مرسال - " + title, "آخر " + visible.length + " رسالة", ""];
    for (const message of visible) {
      const date = new Date(message.created_at).toLocaleString("ar-JO");
      const body = message.is_deleted ? "تم حذف هذه الرسالة." : getMessagePreviewText(message.body || "");
      const sender = message.sender_id === currentUser.id ? "أنت" : (names.get(message.sender_id) || "مستخدم مرسال");
      lines.push(date + " — " + sender + ": " + body);
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mersal-conversation-" + new Date().toISOString().slice(0, 10) + ".txt";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    announce("تم تجهيز سجل المحادثة.");
  } catch (error) {
    announce("تعذر تجهيز سجل المحادثة: " + (error.message || "حاول مرة أخرى."), "error");
  } finally {
    conversationInfoExportButton.disabled = false;
  }
});
backToChatsButton.addEventListener("click", async () => {
  setActiveBottomTab("home");
  if (activeCall) await endVoiceCall(true);
  await closeCallChannel();
  document.body.classList.remove("chat-fullscreen");
  workspace.classList.remove("chat-open");
  bottomNavigation.hidden = false;
  chatView.hidden = true;
  chatEmpty.hidden = false;
  conversationInfoPanel.hidden = true;
  const chatHeader = chatView.querySelector(".chat-header");
  if (chatHeader) {
    chatHeader.removeAttribute("aria-hidden");
    chatHeader.removeAttribute("inert");
  }
  messageSchedulePanel.hidden = true;
  scheduledMessagesPanel.hidden = true;
  document.body.classList.remove("conversation-info-fullscreen");
  peopleSearch.focus();
});
chatPartnerAccessible.addEventListener("click", async () => {
  if (!activeConversation) return;
  if (status.textContent) status.textContent = "";
  restoreConversationInfo();
  conversationInfoLinksPanel.hidden = true;
  restoreConversationInfo();
  conversationInfoPanel.hidden = false;
  const chatHeader = chatView.querySelector(".chat-header");
  if (chatHeader) {
    chatHeader.setAttribute("aria-hidden", "true");
    chatHeader.setAttribute("inert", "");
  }
  document.body.classList.add("conversation-info-fullscreen");
  await updateConversationInfo();
  closeConversationInfoButton.focus();
});
closeConversationInfoButton.addEventListener("click", () => {
  restoreConversationInfo();
  conversationInfoPanel.hidden = true;
  document.body.classList.remove("conversation-info-fullscreen");
  const chatHeader = chatView.querySelector(".chat-header");
  if (chatHeader) {
    chatHeader.removeAttribute("aria-hidden");
    chatHeader.removeAttribute("inert");
  }
  chatPartnerAccessible.focus();
});


const CALL_RINGTONE_URLS = {
  incoming: "/assets/mersal-call-incoming.mp3",
  outgoing: "/assets/mersal-call-outgoing.mp3"
};
let callRingtonePlayer = null;
function playCallRingtone(kind) {
  stopCallRingtone();
  const source = CALL_RINGTONE_URLS[kind];
  if (!source) return;
  const player = new Audio(source);
  player.loop = true;
  player.preload = "auto";
  player.setAttribute("aria-hidden", "true");
  callRingtonePlayer = player;
  void player.play().catch(error => console.info("Call ringtone playback was blocked by the browser:", error));
}
function stopCallRingtone() {
  if (!callRingtonePlayer) return;
  callRingtonePlayer.pause();
  callRingtonePlayer.currentTime = 0;
  callRingtonePlayer.src = "";
  callRingtonePlayer = null;
}

function updateVoiceCallPanel() {
  if (!activeCall) { voiceCallPanel.hidden = true; return; }
  voiceCallPanel.hidden = false;
  voiceCallAcceptButton.hidden = activeCall.accepted || !activeCall.incoming;
  voiceCallRejectButton.hidden = activeCall.accepted || !activeCall.incoming;
  voiceCallMuteButton.hidden = !activeCall.accepted;
  voiceCallEndButton.hidden = !activeCall.accepted;
  voiceCallMuteButton.textContent = activeCall.muted ? "تشغيل الميكروفون" : "كتم الميكروفون";
  voiceCallPanel.setAttribute("aria-label",activeCall.callType==="video"?"مكالمة مرئية":"المكالمة الصوتية");
  voiceCallVideoGrid.hidden=activeCall.callType!=="video";
  voiceCallCameraButton.hidden=!activeCall.accepted||activeCall.callType!=="video";
  if(activeCall.callType==="video")voiceCallCameraButton.textContent=activeCall.cameraEnabled?"إيقاف الكاميرا":"تشغيل الكاميرا";
  const callConversation=conversations.find(item=>item.id===activeCall.conversationId);
  voiceCallEndButton.textContent = activeCall.isGroup && activeCall.initiatorId !== currentUser.id ? "مغادرة المكالمة" : "إنهاء المكالمة";
  voiceCallParticipants.replaceChildren();
  for (const id of activeCall.participants) {
    const profile = people.find(person => person.id === id);
    const name = id === currentUser.id ? "أنت" : (profile ? displayName(profile) : "مشارك في المكالمة");
    voiceCallParticipants.append(safeText("li", "voice-call-participant", name));
  }
}
function setVoiceCallStatus(message) {
  voiceCallStatus.textContent = message;
}
async function ensureCallChannel(conversationId) {
  const existing=callChannels.get(conversationId);
  if(existing?.ready)return;
  if(existing?.promise)return existing.promise;
  if(existing?.channel){callChannels.delete(conversationId);await supabase.removeChannel(existing.channel);}
  await supabase.realtime.setAuth();
  const channel=supabase.channel("mersal-call:"+conversationId,{config:{private:true}});
  const entry={channel,ready:false,promise:null};
  callChannels.set(conversationId,entry);
  entry.promise=new Promise((resolve,reject)=>{
    let settled=false;
    channel.on("broadcast",{event:"call-signal"},message=>{
      void handleCallSignal(message?.payload||message).catch(error=>{
        console.warn("Voice call signal:",error);
        if(activeCall?.conversationId===conversationId)setVoiceCallStatus("حدثت مشكلة في الاتصال الصوتي.");
      });
    });
    channel.subscribe(state=>{
      if(state==="SUBSCRIBED"){
        entry.ready=true;
        if(!settled){settled=true;resolve();}
      }else if(state==="CHANNEL_ERROR"||state==="TIMED_OUT"||state==="CLOSED"){
        entry.ready=false;entry.promise=null;
        if(!settled){settled=true;reject(new Error("تعذر الاتصال بقناة المكالمة."));}
        else console.warn("Voice call channel disconnected:",conversationId,state);
      }
    });
  });
  try{await entry.promise;}
  catch(error){
    if(callChannels.get(conversationId)===entry)callChannels.delete(conversationId);
    await supabase.removeChannel(channel);throw error;
  }
}
async function syncCallChannels(){
  if(!currentUser)return;
  const required=new Set(conversations.map(item=>item.id));
  if(activeCall?.conversationId)required.add(activeCall.conversationId);
  const stale=[...callChannels.keys()].filter(id=>!required.has(id));
  await Promise.all(stale.map(id=>closeCallChannel(id)));
  await Promise.all([...required].map(id=>ensureCallChannel(id).catch(error=>console.warn("تعذر تجهيز قناة المكالمة:",id,error.message))));
}
async function closeCallChannel(conversationId=null){
  const entries=conversationId?[callChannels.get(conversationId)].filter(Boolean):[...callChannels.values()];
  if(conversationId)callChannels.delete(conversationId);else callChannels.clear();
  await Promise.all(entries.map(entry=>supabase.removeChannel(entry.channel)));
}
async function sendCallSignal(type,to,details={},callId=activeCall?.id,conversationId=activeCall?.conversationId){
  if(!to||!callId||!conversationId)throw new Error("بيانات المكالمة غير مكتملة.");
  let entry=callChannels.get(conversationId);
  if(!entry?.ready){await ensureCallChannel(conversationId);entry=callChannels.get(conversationId);}
  if(!entry?.ready)throw new Error("قناة المكالمة غير جاهزة.");
  const result=await entry.channel.send({type:"broadcast",event:"call-signal",payload:{type,callId,conversationId,from:currentUser.id,to,details}});
  if(result!=="ok")throw new Error("تعذر إرسال إشارة المكالمة.");
}
async function sendCallSignalToAll(type, details = {}) {
  if (!activeCall) return;
  const targets = [...activeCall.participants].filter(id => id !== currentUser.id);
  await Promise.all(targets.map(id => sendCallSignal(type, id, details)));
}
async function getVoiceCallParticipantIds(conversation=activeConversation) {
  if(!conversation||!currentUser)return [];
  if(!conversation.is_group){
    const partnerId=conversation.user_one===currentUser.id?conversation.user_two:conversation.user_one;
    return [partnerId].filter(id=>id&&id!==currentUser.id);
  }
  const {data,error}=await supabase.from("conversation_members").select("user_id").eq("conversation_id",conversation.id);
  if(error)throw error;
  return [...new Set([conversation.user_one,...(data||[]).map(row=>row.user_id)].filter(id=>id&&id!==currentUser.id))];
}
function getCallMediaError(error,callType="audio") {
  if(["NotAllowedError","PermissionDeniedError","SecurityError"].includes(error?.name)) {
    return callType==="video"?"اسمح لمرسال باستخدام الميكروفون والكاميرا.":"اسمح لمرسال باستخدام الميكروفون.";
  }
  if(error?.name==="NotFoundError")return callType==="video"?"لم يتم العثور على كاميرا أو ميكروفون متاح.":"لم يتم العثور على ميكروفون متاح.";
  return error?.message||"تحقق من إذن الميكروفون.";
}
async function startVoiceCall(conversation = activeConversation, launchButton = voiceCallButton, callType = "audio") {
  if (!conversation || !currentUser || activeCall) return;
  callType = callType === "video" ? "video" : "audio";
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
    announce(callType==="video"?"المكالمات المرئية تحتاج متصفحًا آمنًا يدعم الميكروفون والكاميرا.":"المكالمات الصوتية تحتاج متصفحًا آمنًا يدعم الميكروفون.", "error"); return;
  }
  if (launchButton) launchButton.disabled = true;
  voiceCallReturnFocus = launchButton;
  let callLogId = null;
  let pendingLocalStream = null;
  try {
    await ensureCallChannel(conversation.id);
    if (!conversation.is_group) {
      const otherId = conversation.user_one === currentUser.id ? conversation.user_two : conversation.user_one;
      const [blockedByMe, blockedByThem] = await Promise.all([
        supabase.from("user_blocks").select("blocker_id").eq("blocker_id", currentUser.id).eq("blocked_id", otherId).maybeSingle(),
        supabase.from("user_blocks").select("blocker_id").eq("blocker_id", otherId).eq("blocked_id", currentUser.id).maybeSingle()
      ]);
      if (blockedByMe.error || blockedByThem.error) throw blockedByMe.error || blockedByThem.error;
      if (blockedByMe.data || blockedByThem.data) throw new Error("لا يمكن الاتصال بهذا الشخص بسبب الحظر.");
    }
    const participants = await getVoiceCallParticipantIds(conversation);
    if (!participants.length) throw new Error("لا يوجد مشاركون متاحون في هذه المحادثة.");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: callType === "video" ? { facingMode:"user", width:{ideal:1280}, height:{ideal:720} } : false
    });
    pendingLocalStream=stream;
    const {data:callLog,error:callLogError}=await supabase.from("call_logs").insert({
      conversation_id:conversation.id, initiated_by:currentUser.id, call_type:callType, status:"ringing"
    }).select("id").single();
    if(callLogError)throw callLogError;
    callLogId=callLog.id;
    const participantSet = new Set([currentUser.id, ...participants]);
    activeCall = {
      id: callLog.id, logId:callLog.id, callType, conversationId: conversation.id, isGroup: Boolean(conversation.is_group),
      initiatorId: currentUser.id, participants: participantSet, accepted: true,
      incoming: false, muted: false, cameraEnabled:callType==="video", localStream: stream, peers: new Map(),
      readyUsers: new Set([currentUser.id]), pendingOffers: new Map(), pendingIce: new Map(), everConnected:false
    };
    if(callType==="video"){
      voiceCallVideoGrid.hidden=false;
      voiceCallLocalVideo.srcObject=stream;
      void voiceCallLocalVideo.play().catch(()=>{});
    }
    playCallRingtone("outgoing");
    updateVoiceCallPanel();
    voiceCallEndButton.focus();
    setVoiceCallStatus("جارٍ الاتصال بالمشاركين…");
    await Promise.all(participants.map(id => sendCallSignal("invite", id, {
      participants: [...participantSet], initiatorId: currentUser.id, callType, callLogId:callLog.id
    })));
    await sendCallSignalToAll("ready");
  } catch (error) {
    if (activeCall) { activeCall.finalStatus="failed"; await endVoiceCall(true); }
    else {
      if(pendingLocalStream)for(const track of pendingLocalStream.getTracks())track.stop();
      if(callLogId)void updateCallLogStatus(callLogId,"failed");
      await finishVoiceCall();
    }
    announce("تعذر بدء المكالمة: " + getCallMediaError(error,callType), "error");
  } finally {
    if (launchButton) launchButton.disabled = false;
  }
}
function createVoicePeer(peerId) {
  if (!activeCall || activeCall.peers.has(peerId)) return activeCall?.peers.get(peerId) || null;
  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:global.stun.twilio.com:3478" }
    ]
  });
  activeCall.peers.set(peerId, pc);
  for (const track of activeCall.localStream.getTracks()) pc.addTrack(track, activeCall.localStream);
  pc.onicecandidate = event => {
    if (event.candidate && activeCall?.peers.get(peerId) === pc) {
      void sendCallSignal("ice", peerId, { candidate: event.candidate.toJSON() }).catch(error => console.warn(error));
    }
  };
  pc.ontrack = event => {
    if (activeCall?.peers.get(peerId) !== pc) return;
    const remoteStream=event.streams[0];
    if(event.track.kind==="video"){
      let video=voiceCallRemoteVideos.querySelector('[data-peer-id="' + peerId + '"]');
      if(!video){
        video=document.createElement("video");
        video.className="voice-call-remote-video";
        video.autoplay=true;video.playsInline=true;video.muted=true;
        video.dataset.peerId=peerId;
        video.setAttribute("aria-label","فيديو مشارك في المكالمة");
        voiceCallRemoteVideos.append(video);
      }
      video.srcObject=remoteStream;
      void video.play().catch(()=>{});
      return;
    }
    let audio = voiceCallAudio.querySelector('[data-peer-id="' + peerId + '"]');
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true; audio.playsInline = true;
      audio.dataset.peerId = peerId;
      voiceCallAudio.append(audio);
    }
    audio.srcObject = remoteStream;
    void audio.play().then(() => {
      if (voiceCallEnableAudioButton) voiceCallEnableAudioButton.hidden = true;
    }).catch(() => {
      if (voiceCallEnableAudioButton) voiceCallEnableAudioButton.hidden = false;
      setVoiceCallStatus("تم الاتصال. اضغط تشغيل صوت المكالمة لسماع الطرف الآخر.");
    });
  };
  pc.onconnectionstatechange = () => {
    if (activeCall?.peers.get(peerId) !== pc) return;
    const states = [...activeCall.peers.values()].map(peer => peer.connectionState);
    if (states.includes("connected")) {
      activeCall.everConnected=true;
      setVoiceCallStatus(activeCall.callType==="video"?"المكالمة المرئية متصلة.":"المكالمة الصوتية متصلة.");
    }
    else if (states.some(state => state === "failed" || state === "disconnected")) {
      setVoiceCallStatus("الاتصال بأحد المشاركين غير مستقر. تحقق من الشبكة.");
    }
  };
  return pc;
}
async function flushVoiceIce(peerId, pc) {
  const pending = activeCall?.pendingIce.get(peerId) || [];
  if (!activeCall) return;
  activeCall.pendingIce.delete(peerId);
  for (const candidate of pending) {
    try { await pc.addIceCandidate(candidate); } catch (error) { console.warn("ICE candidate:", error); }
  }
}
async function maybeCreateVoiceOffer(peerId) {
  if (!activeCall?.accepted || !activeCall.readyUsers.has(peerId) || currentUser.id.localeCompare(peerId) >= 0) return;
  if (activeCall.peers.has(peerId)) return;
  const pc = createVoicePeer(peerId);
  if (!pc) return;
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await sendCallSignal("offer", peerId, { description: pc.localDescription.toJSON() });
}
async function handleVoiceOffer(from, description) {
  if (!activeCall?.accepted) { activeCall?.pendingOffers.set(from, description); return; }
  const pc = createVoicePeer(from);
  if (!pc || pc.remoteDescription) return;
  await pc.setRemoteDescription(description);
  await flushVoiceIce(from, pc);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await sendCallSignal("answer", from, { description: pc.localDescription.toJSON() });
}
async function handleCallSignal(signal) {
  if(!signal||!currentUser||signal.to!==currentUser.id||signal.from===currentUser.id||!signal.conversationId)return;
  const from=signal.from,details=signal.details||{};
  if(signal.type==="invite"){
    const callConversation=conversations.find(item=>item.id===signal.conversationId);
    if(!callConversation)return;
    if(!callConversation.is_group){
      const otherId=callConversation.user_one===currentUser.id?callConversation.user_two:callConversation.user_one;
      const [blockedByMe,blockedByThem]=await Promise.all([
        supabase.from("user_blocks").select("blocker_id").eq("blocker_id",currentUser.id).eq("blocked_id",otherId).maybeSingle(),
        supabase.from("user_blocks").select("blocker_id").eq("blocker_id",otherId).eq("blocked_id",currentUser.id).maybeSingle()
      ]);
      if(blockedByMe.error||blockedByThem.error)throw blockedByMe.error||blockedByThem.error;
      if(blockedByMe.data||blockedByThem.data)return;
    }
    const validParticipants=await getVoiceCallParticipantIds(callConversation);
    if(!validParticipants.includes(from))return;
    if (activeCall) {
      if (activeCall.id !== signal.callId) {
        try { await sendCallSignal("busy", from, {}, signal.callId, signal.conversationId); } catch {}
      }
      return;
    }
    const incomingCallType=details.callType==="video"?"video":"audio";
    activeCall = {
      id: signal.callId, logId:details.callLogId||signal.callId, callType:incomingCallType, conversationId: signal.conversationId, isGroup: Boolean(callConversation.is_group),
      initiatorId: from,
      participants: new Set([currentUser.id,...validParticipants]),
      accepted: false, incoming: true, muted: false, cameraEnabled:incomingCallType==="video", localStream: null,
      peers: new Map(), readyUsers: new Set([from]),
      pendingOffers: new Map(), pendingIce: new Map(), everConnected:false
    };
    playCallRingtone("incoming");
    updateVoiceCallPanel();
    setVoiceCallStatus((people.find(person => person.id === from) ? displayName(people.find(person => person.id === from)) : "أحد المشاركين") + (incomingCallType==="video"?" يتصل بك مرئيًا.":" يتصل بك صوتيًا."));
    voiceCallAcceptButton.focus();
    return;
  }
  if (!activeCall || activeCall.id !== signal.callId || activeCall.conversationId !== signal.conversationId || !activeCall.participants.has(from)) return;
  if (signal.type === "ready") {
    stopCallRingtone();
    activeCall.readyUsers.add(from);
    if (activeCall.accepted) await maybeCreateVoiceOffer(from);
  } else if (signal.type === "offer") {
    if (!activeCall.accepted) activeCall.pendingOffers.set(from, details.description);
    else await handleVoiceOffer(from, details.description);
  } else if (signal.type === "answer") {
    const pc = activeCall.peers.get(from);
    if (pc && !pc.remoteDescription) {
      await pc.setRemoteDescription(details.description);
      await flushVoiceIce(from, pc);
    }
  } else if (signal.type === "ice") {
    const pc = activeCall.peers.get(from);
    if (pc?.remoteDescription) {
      try { await pc.addIceCandidate(details.candidate); } catch (error) { console.warn("ICE candidate:", error); }
    } else {
      const queue = activeCall.pendingIce.get(from) || [];
      queue.push(details.candidate); activeCall.pendingIce.set(from, queue);
    }
  } else if (signal.type === "decline") {
    setVoiceCallStatus("رفض أحد المشاركين المكالمة.");
    if (!activeCall.isGroup) { activeCall.finalStatus="declined"; await finishVoiceCall(); }
  } else if (signal.type === "busy") {
    setVoiceCallStatus("أحد المشاركين مشغول حاليًا.");
  } else if (signal.type === "leave") {
    const pc = activeCall.peers.get(from); if (pc) pc.close();
    activeCall.peers.delete(from); activeCall.participants.delete(from); activeCall.readyUsers.delete(from);
    voiceCallAudio.querySelector('[data-peer-id="' + from + '"]')?.remove();
    voiceCallRemoteVideos.querySelector('[data-peer-id="' + from + '"]')?.remove();
    updateVoiceCallPanel();
    if (activeCall.participants.size <= 1) { activeCall.finalStatus=activeCall.everConnected?"completed":"cancelled"; await finishVoiceCall(); }
  } else if (signal.type === "end") {
    activeCall.finalStatus=activeCall.everConnected?"completed":(activeCall.incoming?"missed":"cancelled");
    await finishVoiceCall();
  }
}
async function acceptVoiceCall() {
  if (!activeCall?.incoming || activeCall.accepted) return;
  voiceCallAcceptButton.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: activeCall.callType==="video" ? { facingMode:"user", width:{ideal:1280}, height:{ideal:720} } : false
    });
    activeCall.localStream = stream;
    if(activeCall.callType==="video"){
      voiceCallVideoGrid.hidden=false;
      voiceCallLocalVideo.srcObject=stream;
      void voiceCallLocalVideo.play().catch(()=>{});
    }
    activeCall.accepted = true;
    stopCallRingtone();
    activeCall.readyUsers.add(currentUser.id);
    updateVoiceCallPanel();
    voiceCallMuteButton.focus();
    setVoiceCallStatus("تم الانضمام. جارٍ توصيل الصوت…");
    await sendCallSignalToAll("ready");
    for (const [peerId, description] of [...activeCall.pendingOffers]) {
      activeCall.pendingOffers.delete(peerId);
      await handleVoiceOffer(peerId, description);
    }
    for (const peerId of activeCall.readyUsers) await maybeCreateVoiceOffer(peerId);
  } catch (error) {
    announce("تعذر الرد على المكالمة: " + getCallMediaError(error,activeCall?.callType||"audio"), "error");
    await rejectVoiceCall();
  } finally {
    voiceCallAcceptButton.disabled = false;
  }
}
async function rejectVoiceCall() {
  if (!activeCall) return;
  const caller = activeCall.initiatorId;
  try { await sendCallSignal("decline", caller); } catch {}
  activeCall.finalStatus="declined";
  await finishVoiceCall();
}
function toggleVoiceCallMute() {
  if (!activeCall?.localStream) return;
  activeCall.muted = !activeCall.muted;
  for (const track of activeCall.localStream.getAudioTracks()) track.enabled = !activeCall.muted;
  updateVoiceCallPanel();
  setVoiceCallStatus(activeCall.muted ? "الميكروفون مكتوم." : "الميكروفون يعمل.");
}
async function endVoiceCall(notifyOthers = true) {
  if (!activeCall) { voiceCallPanel.hidden = true; return; }
  if (notifyOthers) {
    const wasAccepted = activeCall.accepted;
    const caller = activeCall.initiatorId;
    const shouldEndForEveryone = !activeCall.isGroup || caller === currentUser?.id;
    try {
      if (wasAccepted && shouldEndForEveryone) await sendCallSignalToAll("end");
      else if (wasAccepted) await sendCallSignalToAll("leave");
      else await sendCallSignal("decline", caller);
    } catch (error) { console.warn("End call signal:", error); }
  }
  if(!activeCall.finalStatus)activeCall.finalStatus=activeCall.everConnected?"completed":(activeCall.incoming&&!activeCall.accepted?"missed":"cancelled");
  await finishVoiceCall();
}
async function finishVoiceCall() {
  stopCallRingtone();
  const call = activeCall;
  activeCall = null;
  if (call?.logId && (call.initiatorId===currentUser?.id || call.finalStatus==="declined")) {
    void updateCallLogStatus(call.logId,call.finalStatus||(call.everConnected?"completed":(call.incoming?"missed":"cancelled")));
  }
  if (call?.peers) for (const pc of call.peers.values()) pc.close();
  if (call?.localStream) for (const track of call.localStream.getTracks()) track.stop();
  voiceCallAudio.replaceChildren();
  voiceCallRemoteVideos.replaceChildren();
  voiceCallLocalVideo.pause();
  voiceCallLocalVideo.srcObject=null;
  voiceCallVideoGrid.hidden=true;
  if(voiceCallCameraButton){voiceCallCameraButton.hidden=true;voiceCallCameraButton.setAttribute("aria-pressed","false");}
  if (voiceCallEnableAudioButton) voiceCallEnableAudioButton.hidden = true;
  voiceCallPanel.hidden = true;
  const returnFocus = voiceCallReturnFocus;
  voiceCallReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
  else if (voiceCallButton?.isConnected && !chatView.hidden) voiceCallButton.focus();
}
voiceCallButton.addEventListener("click", () => { void startVoiceCall(activeConversation, voiceCallButton); });
videoCallButton?.addEventListener("click", () => { void startVoiceCall(activeConversation, videoCallButton, "video"); });
$("#group-info-call-button")?.addEventListener("click", () => { if (!voiceCallButton.disabled) voiceCallButton.click(); });
voiceCallAcceptButton.addEventListener("click", () => { void acceptVoiceCall(); });
voiceCallRejectButton.addEventListener("click", () => { void rejectVoiceCall(); });
voiceCallMuteButton.addEventListener("click", toggleVoiceCallMute);
voiceCallCameraButton?.addEventListener("click", () => {
  if(!activeCall?.localStream||activeCall.callType!=="video")return;
  activeCall.cameraEnabled=!activeCall.cameraEnabled;
  for(const track of activeCall.localStream.getVideoTracks())track.enabled=activeCall.cameraEnabled;
  voiceCallCameraButton.textContent=activeCall.cameraEnabled?"إيقاف الكاميرا":"تشغيل الكاميرا";
  voiceCallCameraButton.setAttribute("aria-pressed",String(activeCall.cameraEnabled));
});
voiceCallEndButton.addEventListener("click", () => { void endVoiceCall(); });
voiceCallEnableAudioButton?.addEventListener("click", async () => {
  voiceCallEnableAudioButton.disabled = true;
  try {
    const players = [...voiceCallAudio.querySelectorAll("audio")];
    if (!players.length) throw new Error("لم يصل الصوت من الطرف الآخر بعد.");
    await Promise.all(players.map(async audio => {
      audio.muted = false;
      audio.volume = 1;
      await audio.play();
    }));
    voiceCallEnableAudioButton.hidden = true;
    setVoiceCallStatus("تم تشغيل صوت المكالمة.");
  } catch (error) {
    setVoiceCallStatus(error.message || "تعذر تشغيل الصوت. تحقق من مستوى صوت الهاتف.");
  } finally {
    voiceCallEnableAudioButton.disabled = false;
  }
});
voiceCallPanel.addEventListener("keydown", event => {
  if (event.key === "Escape" && activeCall) { event.preventDefault(); void endVoiceCall(); }
});

function closeMessageOptions(menu, toggle) {
  menu.classList.remove("is-open");
  menu.hidden = true;
  menu.removeAttribute("role");
  menu.removeAttribute("aria-modal");
  if (menu._home && menu.parentElement !== menu._home) menu._home.append(menu);
  toggle.setAttribute("aria-expanded", "false");
  if (toggle.isConnected) toggle.focus();
}
async function deleteMessageForMe(message, item, menu, toggle) {
  if (!currentUser || !activeConversation) return;
  if (localStorage.getItem("mersal-chat-confirm-delete") !== "false" && !window.confirm("هل تريد حذف هذه الرسالة من محادثتك فقط؟")) return;
  const { error } = await supabase.from("message_hidden_for").insert({
    message_id: message.id, user_id: currentUser.id
  });
  if (error && error.code !== "23505") {
    announce("تعذر حذف الرسالة لديك: " + error.message, "error");
    return;
  }
  item.remove();
  closeMessageOptions(menu, toggle);
  if (!messagesList.querySelector(".message")) messagesList.append(safeText("li", "empty-item", "هذه بداية المحادثة. أرسل أول رسالة."));
  announce("تم الحذف.", "success");
}
async function deleteMessageForEveryone(message, item, menu, toggle) {
  if (!currentUser || message.sender_id !== currentUser.id) {
    announce("يمكنك حذف رسائلك أنت لدى الجميع فقط.", "error");
    return;
  }
  if (localStorage.getItem("mersal-chat-confirm-delete") !== "false" && !window.confirm("سيتم حذف محتوى الرسالة من محادثتك ومحادثة الطرف الآخر. هل تريد المتابعة؟")) return;
  const { data, error } = await supabase.from("messages")
    .update({ is_deleted: true }).eq("id", message.id).eq("sender_id", currentUser.id)
    .select("id").maybeSingle();
  if (error || !data) {
    announce("تعذر حذف الرسالة لدى الجميع: " + (error?.message || "لم يتم تحديث الرسالة."), "error");
    return;
  }
  const pollMessage = parsePollMessageBody(message.body || "");
  if (pollMessage) {
    const { error: pollDeleteError } = await supabase.from("group_polls").delete().eq("id", pollMessage.pollId);
    if (pollDeleteError) console.warn("Could not remove deleted poll data:", pollDeleteError.message);
  }
  item.replaceChildren(safeText("p", "message-body deleted-message", "تم حذف هذه الرسالة."));
  const deletedAt = new Date(message.created_at);
  const deletedTime = deletedAt.toLocaleString("ar-JO", { dateStyle: "full", timeStyle: "short" });
  const deletedFooter = document.createElement("div");
  deletedFooter.className = "message-footer";
  const deletedTimeElement = safeText("time", "message-time", deletedTime);
  deletedTimeElement.dateTime = deletedAt.toISOString();
  deletedTimeElement.setAttribute("aria-label", "تاريخ ووقت الإرسال: " + deletedTime);
  deletedFooter.append(deletedTimeElement);
  item.append(deletedFooter);
  item.classList.add("message-deleted");
  closeMessageOptions(menu, toggle);
  void loadConversations().catch(error => console.warn("تعذر تحديث معاينة المحادثة بعد الحذف:", error));
  announce("تم الحذف.", "success");
}

function normalizeMessageLineBreaks(value) {
  return String(value ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}
function parsePollMessageBody(body) {
  const raw = normalizeMessageLineBreaks(body);
  const match = raw.match(/(?:^|\n)MERSAL_POLL:([0-9a-f-]{36})\s*$/i);
  if (!match) return null;
  return { pollId: match[1], preview: raw.slice(0, match.index).trim() };
}
const MERSAL_STICKERS = [
  { emoji: "😂", name: "ضحك", english: "Laughing" },
  { emoji: "❤️", name: "حب", english: "Love" },
  { emoji: "🥰", name: "فرح", english: "Happy" },
  { emoji: "👏", name: "تصفيق", english: "Clapping" },
  { emoji: "🤔", name: "تفكير", english: "Thinking" },
  { emoji: "😮", name: "دهشة", english: "Surprised" },
  { emoji: "😢", name: "حزن", english: "Sad" },
  { emoji: "🎉", name: "احتفال", english: "Celebration" },
  { emoji: "🙏", name: "شكر", english: "Thank you" },
  { emoji: "👌", name: "موافقة", english: "Okay" },
  { emoji: "🔥", name: "نار", english: "Fire" },
  { emoji: "⭐", name: "نجمة", english: "Star" },
  { emoji: "😍", name: "إعجاب", english: "Admiration" },
  { emoji: "🤣", name: "ضحك شديد", english: "ROFL" },
  { emoji: "🤗", name: "عناق", english: "Hug" },
  { emoji: "💪", name: "قوة", english: "Strong" },
  { emoji: "🥳", name: "عيد", english: "Party" },
  { emoji: "😎", name: "رائع", english: "Cool" },
  { emoji: "🌹", name: "وردة", english: "Rose" },
  { emoji: "💯", name: "مئة", english: "One hundred" }
];
function parseStickerMessageBody(body) {
  const match = String(body || "").match(/^MERSAL_STICKER:([\s\S]+)$/);
  if (!match) return null;
  return MERSAL_STICKERS.find(sticker => sticker.emoji === match[1]) || null;
}
function getMessagePreviewText(body) {
  const raw = normalizeMessageLineBreaks(body);
  const pollMessage = parsePollMessageBody(raw);
  if (pollMessage) return pollMessage.preview || "استطلاع رأي";
  const sticker = parseStickerMessageBody(raw);
  if (sticker) return (document.documentElement.lang === "en" ? "Sticker: " : "ملصق: ") + (document.documentElement.lang === "en" ? sticker.english : sticker.name);
  const attachmentMarker = "MERSAL_ATTACHMENT:";
  const attachmentIndex = raw.indexOf(attachmentMarker);
  if (attachmentIndex >= 0) {
    try {
      const attachment = JSON.parse(raw.slice(attachmentIndex + attachmentMarker.length));
      return "[مرفق: " + (attachment.name || "ملف") + "]";
    } catch {
      return "[مرفق]";
    }
  }
  return raw;
}
async function renderConversationPoll(pollId, host, messageId, focusOptionIndex = null) {
  if (!host?.isConnected) return;
  const english = document.documentElement.lang === "en";
  try {
    const { data: poll, error } = await supabase.from("group_polls")
      .select("id,conversation_id,question,options,created_at,closes_at,created_by,group_poll_votes(user_id,option_index)")
      .eq("id", pollId).maybeSingle();
    if (error) throw error;
    if (!poll) {
      host.replaceChildren(safeText("p", "poll-meta", english ? "This poll is no longer available." : "لم يعد هذا الاستطلاع متاحًا."));
      return;
    }
    const card = document.createElement("div");
    card.className = "poll-card";
    const question = safeText("p", "poll-question", poll.question);
    question.setAttribute("data-no-translate", "");
    card.append(question);
    const votes = poll.group_poll_votes || [];
    const total = votes.length;
    const ownVote = votes.find(vote => vote.user_id === currentUser?.id);
    const closed = Boolean(poll.closes_at && new Date(poll.closes_at) <= new Date());
    (Array.isArray(poll.options) ? poll.options : []).forEach((option, index) => {
      const count = votes.filter(vote => vote.option_index === index).length;
      const percent = total ? Math.round(count * 100 / total) : 0;
      const row = document.createElement("div");
      row.className = "poll-option-row";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "poll-vote-button";
      button.dataset.optionIndex = String(index);
      button.disabled = closed || (activeConversation?.id === poll.conversation_id && isPrivateConversationBlocked());
      button.setAttribute("aria-pressed", String(ownVote?.option_index === index));
      const optionLabel = safeText("span", "poll-option-label", option);
      optionLabel.setAttribute("data-no-translate", "");
      const countText = english
        ? count + " of " + total + " votes · " + percent + "%"
        : count + " من " + total + " أصوات · " + percent + "%";
      const countLabel = safeText("span", "poll-option-count", countText);
      button.setAttribute("aria-label", (english ? "Vote for " : "التصويت لخيار ") + option + ". " + countText);
      button.append(optionLabel, countLabel);
      button.addEventListener("click", () => void castConversationPollVote(poll.id, index, host, messageId));
      const track = document.createElement("div");
      track.className = "poll-result-track";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("span");
      fill.className = "poll-result-fill";
      fill.style.width = percent + "%";
      track.append(fill);
      row.append(button, track);
      card.append(row);
    });
    const meta = safeText("p", "poll-meta", english
      ? "Total votes: " + total + (ownVote ? " · Your vote: " + (poll.options[ownVote.option_index] || "") : "") + (closed ? " · Poll closed" : "")
      : "إجمالي الأصوات: " + total + (ownVote ? " · تصويتك: " + (poll.options[ownVote.option_index] || "") : "") + (closed ? " · انتهى الاستطلاع" : ""));
    meta.setAttribute("data-no-translate", "");
    card.append(meta);
    host.replaceChildren(card);
    if (focusOptionIndex !== null) host.querySelector('[data-option-index="' + focusOptionIndex + '"]')?.focus();
  } catch (error) {
    console.error("Loading conversation poll failed:", error);
    host.replaceChildren(safeText("p", "poll-meta", english ? "Could not load the poll." : "تعذر تحميل الاستطلاع."));
  }
}
async function castConversationPollVote(pollId, optionIndex, host, messageId) {
  if (!currentUser) return;
  if (activeConversation && !activeConversation.is_group && isPrivateConversationBlocked()) {
    announce(document.documentElement.lang === "en" ? "You cannot vote in this chat because of a block." : "لا يمكنك التصويت في هذه المحادثة بسبب الحظر.", "error");
    return;
  }
  try {
    const { error } = await supabase.from("group_poll_votes").upsert(
      { poll_id: pollId, user_id: currentUser.id, option_index: optionIndex },
      { onConflict: "poll_id,user_id" }
    );
    if (error) throw error;
    await renderConversationPoll(pollId, host, messageId, optionIndex);
    announce(document.documentElement.lang === "en" ? "Your vote has been recorded." : "تم تسجيل صوتك.");
  } catch (error) {
    console.error("Voting in conversation poll failed:", error);
    announce(document.documentElement.lang === "en" ? "Could not record your vote. Please try again." : "تعذر تسجيل التصويت. حاول مرة أخرى.", "error");
  }
}

function setOutgoingMessageStatus(messageNode, deliveredCount = 0, readCount = 0, isGroup = Boolean(activeConversation?.is_group)) {
  const footer = messageNode?.querySelector(".message-footer");
  if (!footer) return;
  const delivered = Math.max(0, Number(deliveredCount) || 0);
  const read = Math.max(0, Number(readCount) || 0);
  messageNode.dataset.deliveredCount = String(delivered);
  const canShowRead = Boolean(isGroup || privacySettings.read_receipts_enabled);
  const isEnglish = document.documentElement.lang === "en";
  const hasBeenRead = canShowRead && read > 0;
  const hasBeenDelivered = delivered > 0;
  const className = hasBeenRead ? "message-read-state" : "message-delivery-state";
  const label = footer.querySelector(".message-read-state, .message-delivery-state") || safeText("span", className, "");
  label.className = className;
  const tick = document.createElement("span");
  tick.className = "message-status-ticks";
  tick.setAttribute("aria-hidden", "true");
  tick.textContent = hasBeenRead || hasBeenDelivered ? "✓✓" : "✓";
  const statusText = document.createElement("span");
  statusText.className = "message-status-text";
  statusText.textContent = hasBeenRead
    ? (isGroup ? (isEnglish ? "Read by " + read : "مقروء من " + read) : (isEnglish ? "Read" : "تمت القراءة"))
    : isGroup
      ? (hasBeenDelivered ? (isEnglish ? "Delivered to " + delivered : "تم التسليم إلى " + delivered) : (isEnglish ? "Sent" : "تم الإرسال"))
      : (hasBeenDelivered ? (isEnglish ? "Delivered" : "تم التسليم") : (isEnglish ? "Sent" : "تم الإرسال"));
  const accessibleStatus = statusText.textContent;
  label.replaceChildren(tick, statusText);
  label.setAttribute("aria-label", accessibleStatus);
  label.setAttribute("title", accessibleStatus);
  if (!label.isConnected) footer.append(label);
}

async function refreshOutgoingMessageStatus(messageId, conversation = activeConversation, partner = activePartner) {
  if (!currentUser || !messageId || !conversation) return;
  const isGroup = Boolean(conversation.is_group);
  let deliveryQuery = supabase.from("message_deliveries").select("user_id").eq("message_id", messageId);
  if (!isGroup && partner?.id) deliveryQuery = deliveryQuery.eq("user_id", partner.id);
  const deliveryResult = await deliveryQuery;
  if (deliveryResult.error) {
    console.warn("تعذر تحديث حالة تسليم الرسالة:", deliveryResult.error.message);
    return;
  }
  let readCount = 0;
  if (isGroup || privacySettings.read_receipts_enabled) {
    let readQuery = supabase.from("message_reads").select("user_id").eq("message_id", messageId);
    if (!isGroup && partner?.id) readQuery = readQuery.eq("user_id", partner.id);
    const readResult = await readQuery;
    if (readResult.error) {
      console.warn("تعذر تحديث حالة قراءة الرسالة:", readResult.error.message);
      return;
    }
    readCount = (readResult.data || []).length;
  }
  if (activeConversation?.id !== conversation.id) return;
  const messageNode = messagesList.querySelector('[data-message-id="' + messageId + '"]');
  if (messageNode?.classList.contains("mine")) {
    setOutgoingMessageStatus(messageNode, (deliveryResult.data || []).length, readCount, isGroup);
  }
}

async function refreshMessageInteractions(message, item) {
  if (!message?.id || !item?.isConnected || !currentUser || !activeConversation) return;
  const conversationId = activeConversation.id;
  const [reactionsResult, starResult, pinResult] = await Promise.all([
    supabase.from("message_reactions").select("emoji,user_id").eq("message_id", message.id),
    supabase.from("starred_messages").select("message_id").eq("message_id", message.id).eq("user_id", currentUser.id).maybeSingle(),
    supabase.from("message_pins").select("message_id").eq("message_id", message.id).eq("conversation_id", conversationId).maybeSingle()
  ]);
  if (!item.isConnected || activeConversation?.id !== conversationId) return;
  if (reactionsResult.error || starResult.error || pinResult.error) {
    console.warn("Message interaction refresh failed:", reactionsResult.error || starResult.error || pinResult.error);
    return;
  }
  const reactionHost = item.querySelector(".message-reactions");
  if (reactionHost) {
    const counts = new Map();
    const own = new Set();
    for (const row of reactionsResult.data || []) {
      const current = counts.get(row.emoji) || { count: 0, mine: false };
      current.count++;
      if (row.user_id === currentUser.id) current.mine = true;
      counts.set(row.emoji, current);
      if (row.user_id === currentUser.id) own.add(row.emoji);
    }
    const common = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
    const emojis = [...new Set([...common.filter(emoji => counts.has(emoji)), ...counts.keys()])];
    reactionHost.replaceChildren();
    for (const emoji of emojis) {
      const info = counts.get(emoji) || { count: 0, mine: false };
      const button = safeText("button", "message-reaction-button", emoji + (info.count > 1 ? " " + info.count : ""));
      button.type = "button";
      button.dataset.emoji = emoji;
      const english = document.documentElement.lang === "en";
      button.setAttribute("aria-label", emoji + (info.count ? " " + info.count : "") + (info.mine ? (english ? ", remove your reaction" : "، إزالة تفاعلك") : (english ? ", add your reaction" : "، إضافة تفاعلك")));
      button.setAttribute("aria-pressed", String(info.mine));
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const result = info.mine
            ? await supabase.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", currentUser.id).eq("emoji", emoji)
            : await supabase.from("message_reactions").insert({ message_id: message.id, user_id: currentUser.id, emoji });
          if (result.error) throw result.error;
          await refreshMessageInteractions(message, item);
        } catch (error) {
          announce("تعذر حفظ التفاعل: " + (error.message || ""), "error");
          button.disabled = false;
        }
      });
      reactionHost.append(button);
    }
  }
  item.classList.toggle("message-starred-by-me", Boolean(starResult.data));
  item.classList.toggle("message-pinned", Boolean(pinResult.data));
  const english = document.documentElement.lang === "en";
  const starControl = item.querySelector(".message-star-button");
  if (starControl) {
    starControl.textContent = starResult.data ? (english ? "Remove star" : "إزالة النجمة") : (english ? "Star message" : "تمييز بنجمة");
    starControl.setAttribute("aria-label", starControl.textContent);
  }
  const pinControl = item.querySelector(".message-pin-button");
  if (pinControl) {
    pinControl.textContent = pinResult.data ? (english ? "Unpin message" : "إلغاء تثبيت الرسالة") : (english ? "Pin message" : "تثبيت الرسالة");
    pinControl.setAttribute("aria-label", pinControl.textContent);
  }
  const indicators = item.querySelector(".message-state-indicators");
  if (indicators) {
    indicators.replaceChildren();
    if (starResult.data) indicators.append(safeText("span", "message-state-indicator starred-indicator", english ? "★ Starred message" : "★ رسالة مميزة بنجمة"));
    if (pinResult.data) indicators.append(safeText("span", "message-state-indicator pinned-indicator", english ? "📌 Pinned message" : "📌 رسالة مثبتة"));
    indicators.hidden = !indicators.childNodes.length;
  }
}
async function refreshPinnedMessageBanner(conversationId = activeConversation?.id) {
  if (!pinnedMessageBanner || !pinnedMessageButton) return;
  if (!conversationId || !currentUser) {
    pinnedMessageBanner.hidden = true;
    pinnedMessageBanner.removeAttribute("data-message-id");
    return;
  }
  const { data: pin, error } = await supabase.from("message_pins")
    .select("message_id").eq("conversation_id", conversationId).limit(1).maybeSingle();
  if (activeConversation?.id !== conversationId) return;
  if (error) {
    console.warn("تعذر تحميل الرسالة المثبتة:", error.message);
    pinnedMessageBanner.hidden = true;
    return;
  }
  if (!pin?.message_id) {
    pinnedMessageBanner.hidden = true;
    pinnedMessageBanner.removeAttribute("data-message-id");
    return;
  }
  const { data: pinnedMessage, error: messageError } = await supabase.from("messages")
    .select("id,body,is_deleted").eq("id", pin.message_id).maybeSingle();
  if (activeConversation?.id !== conversationId) return;
  if (messageError || !pinnedMessage || pinnedMessage.is_deleted) {
    pinnedMessageBanner.hidden = true;
    pinnedMessageBanner.removeAttribute("data-message-id");
    return;
  }
  const english = document.documentElement.lang === "en";
  const preview = getMessagePreviewText(pinnedMessage.body || "");
  pinnedMessageBanner.dataset.messageId = pinnedMessage.id;
  pinnedMessageButton.textContent = (english ? "📌 Pinned message: " : "📌 رسالة مثبتة: ") + preview;
  pinnedMessageButton.setAttribute("aria-label", (english ? "Go to pinned message: " : "الانتقال إلى الرسالة المثبتة: ") + preview);
  pinnedMessageBanner.hidden = false;
}
async function editMessage(message, item, menu, toggle) {
  const english = document.documentElement.lang === "en";
  if (message.sender_id !== currentUser?.id) return;
  if (parsePollMessageBody(message.body || "") || parseStickerMessageBody(message.body || "") || String(message.body || "").includes("MERSAL_ATTACHMENT:")) {
    announce(english ? "Polls and attachments cannot be edited." : "لا يمكن تعديل استطلاع أو مرفق.", "error");
    closeMessageOptions(menu, toggle);
    return;
  }
  const sentAt = new Date(message.created_at).getTime();
  if (!Number.isFinite(sentAt) || Date.now() - sentAt > 15 * 60 * 1000) {
    announce(english ? "Messages can only be edited within 15 minutes of sending." : "يمكن تعديل الرسالة خلال 15 دقيقة من إرسالها فقط.", "error");
    closeMessageOptions(menu, toggle);
    return;
  }
  const edited = window.prompt(english ? "Edit message" : "تعديل الرسالة", message.body || "");
  if (edited === null) { closeMessageOptions(menu, toggle); return; }
  const nextBody = edited.trim();
  if (!nextBody || nextBody.length > 5000) {
    announce(english ? "Enter a message between 1 and 5000 characters." : "اكتب رسالة من حرف واحد إلى 5000 حرف.", "error");
    return;
  }
  const result = await supabase.from("messages")
    .update({ body: nextBody, edited_at: new Date().toISOString() })
    .eq("id", message.id)
    .eq("sender_id", currentUser.id)
    .select("id")
    .maybeSingle();
  if (result.error || !result.data) {
    announce((english ? "The message edit was not saved: " : "لم يتم حفظ تعديل الرسالة: ") + (result.error?.message || ""), "error");
    return;
  }
  closeMessageOptions(menu, toggle);
  await loadMessages();
  announce(english ? "Message edited." : "تم تعديل الرسالة.", "success");
}
async function toggleMessageStar(message, item, menu, toggle) {
  const existing = await supabase.from("starred_messages").select("message_id")
    .eq("message_id", message.id).eq("user_id", currentUser.id).maybeSingle();
  if (existing.error) { announce("تعذر تحديث النجمة: " + existing.error.message, "error"); return; }
  const result = existing.data
    ? await supabase.from("starred_messages").delete().eq("message_id", message.id).eq("user_id", currentUser.id)
    : await supabase.from("starred_messages").insert({ message_id: message.id, user_id: currentUser.id });
  if (result.error) { announce("تعذر تحديث النجمة: " + result.error.message, "error"); return; }
  await refreshMessageInteractions(message, item);
  closeMessageOptions(menu, toggle);
  announce(existing.data ? "تمت إزالة النجمة." : "تمت إضافة النجمة.", "success");
}
async function toggleMessagePin(message, item, menu, toggle) {
  const conversationId = activeConversation?.id;
  if (!conversationId) return;
  const existing = await supabase.from("message_pins").select("message_id")
    .eq("message_id", message.id).eq("conversation_id", conversationId).maybeSingle();
  if (existing.error) { announce("تعذر تثبيت الرسالة: " + existing.error.message, "error"); return; }
  const result = existing.data
    ? await supabase.from("message_pins").delete().eq("message_id", message.id).eq("conversation_id", conversationId).select("message_id").maybeSingle()
    : await supabase.from("message_pins").insert({ message_id: message.id, conversation_id: conversationId, pinned_by: currentUser.id });
  if (result.error || (existing.data && !result.data)) {
    announce((existing.data ? "تعذر إلغاء تثبيت الرسالة: " : "تعذر تثبيت الرسالة: ") + (result.error?.message || "يمكن لمن ثبّت الرسالة أو مشرف المجموعة إلغاء تثبيتها فقط."), "error");
    return;
  }
  await refreshMessageInteractions(message, item);
  await refreshPinnedMessageBanner(conversationId);
  closeMessageOptions(menu, toggle);
  announce(existing.data ? "تم إلغاء تثبيت الرسالة." : "تم تثبيت الرسالة.", "success");
}
function openForwardMessageDialog(message, menu, toggle) {
  const rawBody = String(message?.body || "");
  if (parsePollMessageBody(rawBody) || rawBody.includes("MERSAL_ATTACHMENT:")) {
    announce("لا يمكن إعادة توجيه استطلاع أو مرفق بهذه الطريقة حاليًا.", "error");
    closeMessageOptions(menu, toggle);
    return;
  }
  const destinations = (conversations || []).filter(conversation => conversation.id !== activeConversation?.id);
  const english = document.documentElement.lang === "en";
  const overlay = document.createElement("div");
  overlay.className = "message-forward-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", english ? "Forward message" : "إعادة توجيه الرسالة");
  const card = document.createElement("div");
  card.className = "message-forward-card";
  const title = safeText("p", "message-forward-title", english ? "Choose a conversation to forward to" : "اختر محادثة لإعادة التوجيه إليها");
  const close = safeText("button", "quiet-button", english ? "Close" : "إغلاق");
  close.type = "button";
  close.addEventListener("click", () => { overlay.remove(); toggle.focus(); });
  card.append(title, close);
  if (!destinations.length) {
    card.append(safeText("p", "message-forward-empty", english ? "There are no other conversations to forward to." : "لا توجد محادثات أخرى لإعادة التوجيه إليها."));
  }
  for (const conversation of destinations) {
    const partnerId = conversation.user_one === currentUser.id ? conversation.user_two : conversation.user_one;
    const person = conversation.is_group
      ? null
      : (callsProfileCache.get(partnerId) || null);
    const label = conversation.is_group
      ? (conversation.group_name || (english ? "Group" : "مجموعة"))
      : (person?.display_name || (english ? "Private conversation" : "محادثة فردية"));
    const button = safeText("button", "message-forward-destination", label);
    button.type = "button";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const prefix = english ? "Forwarded message:\n" : "رسالة مُعاد توجيهها:\n";
        const { data, error } = await supabase.from("messages").insert({
          conversation_id: conversation.id,
          sender_id: currentUser.id,
          body: prefix + getMessagePreviewText(rawBody)
        }).select("id").single();
        if (error) throw error;
        overlay.remove();
        closeMessageOptions(menu, toggle);
        void loadConversations().catch(error => console.warn("Forwarded conversation refresh:", error));
        if (data?.id) {
          const { error: pushError } = await supabase.functions.invoke("send-push", { body: { message_id: data.id } });
          if (pushError) console.warn("Forward push notification failed:", pushError.message);
        }
        announce(english ? "Message forwarded." : "تمت إعادة توجيه الرسالة.", "success");
      } catch (error) {
        button.disabled = false;
        announce((english ? "Could not forward the message: " : "تعذر إعادة توجيه الرسالة: ") + (error.message || ""), "error");
      }
    });
    card.append(button);
  }
  overlay.append(card);
  overlay.addEventListener("click", event => {
    if (event.target === overlay) { overlay.remove(); toggle.focus(); }
  });
  overlay.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); overlay.remove(); toggle.focus(); return; }
    trapDialogTabKey(event, overlay);
  });
  closeMessageOptions(menu, toggle);
  document.body.append(overlay);
  close.focus();
}
async function renderViewOnceAttachment(message, attachment, host, fileName) {
  const english = document.documentElement.lang === "en";
  const label = (ar, en) => english ? en : ar;
  if (message._viewOnceViewsError) {
    host.append(safeText("p", "attachment-unavailable", label("تعذر التحقق من حالة العرض مرة واحدة.", "Could not check view-once status.")));
    return;
  }
  let views = message._viewOnceViews;
  if (!Array.isArray(views)) {
    const result = await supabase.from("message_view_once_views")
      .select("viewer_id,viewed_at").eq("message_id", message.id);
    if (result.error) {
      host.append(safeText("p", "attachment-unavailable", label("تعذر التحقق من حالة العرض مرة واحدة.", "Could not check view-once status.")));
      return;
    }
    views = result.data || [];
  }
  if (message.sender_id === currentUser.id) {
    host.append(safeText("p", "view-once-status", views.length
      ? label("تم فتح الوسائط مرة واحدة.", "This media has been opened.")
      : label("وسائط مرسلة للعرض مرة واحدة.", "Media sent for one-time viewing.")));
    return;
  }
  const alreadyViewed = views.some(row => row.viewer_id === currentUser.id);
  if (alreadyViewed) {
    host.append(safeText("p", "view-once-status", label("تم فتح هذه الوسائط. لا يمكن فتحها مجددًا.", "This media has already been opened and cannot be viewed again.")));
    return;
  }
  const button = safeText("button", "attachment-open-button view-once-open-button", label("عرض لمرة واحدة", "View once"));
  button.type = "button";
  button.setAttribute("aria-label", label("عرض ", "View ") + fileName + label(" لمرة واحدة داخل مرسال", " once inside Mersal"));
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const signed = await supabase.storage.from("mersal-attachments").createSignedUrl(attachment.path, 300);
      if (signed.error || !signed.data?.signedUrl) throw signed.error || new Error(label("تعذر تجهيز الوسائط.", "Could not prepare the media."));
      const marked = await supabase.from("message_view_once_views")
        .insert({ message_id: message.id, viewer_id: currentUser.id });
      if (marked.error) {
        if (marked.error.code === "23505") {
          button.replaceWith(safeText("p", "view-once-status", label("تم فتح هذه الوسائط. لا يمكن فتحها مجددًا.", "This media has already been opened and cannot be viewed again.")));
          return;
        }
        throw marked.error;
      }
      button.textContent = label("تم فتح الوسائط مرة واحدة.", "This media has been opened.");
      button.setAttribute("aria-label", button.textContent);
      openAttachmentViewer(signed.data.signedUrl, attachment.type || "", fileName, button);
    } catch (error) {
      button.disabled = false;
      announce(label("تعذر فتح الوسائط: ", "Could not open media: ") + (error.message || ""), "error");
    }
  });
  host.append(button);
}
function appendMessage(message) {
  if (!message || document.querySelector('[data-message-id="' + message.id + '"]')) return;
  messagesList.querySelectorAll(".empty-item").forEach(node => node.remove());
  const item = document.createElement("li");
  item.className = message.sender_id === currentUser.id ? "message mine" : "message theirs";
  item.dataset.messageId = message.id;
  if (message.is_deleted) {
    item.classList.add("message-deleted");
    item.append(safeText("p", "message-body deleted-message", "تم حذف هذه الرسالة."));
    const deletedAt = new Date(message.created_at);
    const deletedTime = deletedAt.toLocaleString("ar-JO", { dateStyle: "full", timeStyle: "short" });
    const deletedFooter = document.createElement("div");
    deletedFooter.className = "message-footer";
    const deletedTimeElement = safeText("time", "message-time", deletedTime);
    deletedTimeElement.dateTime = deletedAt.toISOString();
    deletedTimeElement.setAttribute("aria-label", "تاريخ ووقت الإرسال: " + deletedTime);
    deletedFooter.append(deletedTimeElement);
    item.append(deletedFooter);
    messagesList.append(item);
    messagesList.scrollTop = messagesList.scrollHeight;
    return;
  }
  const pollMessage = parsePollMessageBody(message.body);
  const stickerMessage = parseStickerMessageBody(message.body);
  let pollHost = null;
  const attachmentPrefix = "MERSAL_ATTACHMENT:";
  const attachmentIndex = (message.body || "").indexOf(attachmentPrefix);
  let attachment = null;
  if (attachmentIndex >= 0) {
    try { attachment = JSON.parse(message.body.slice(attachmentIndex + attachmentPrefix.length)); } catch { attachment = null; }
  }
  const isPlainTextMessage = !pollMessage && !stickerMessage && attachmentIndex < 0;
  if (stickerMessage) {
    item.classList.add("message-sticker-message");
    const english = document.documentElement.lang === "en";
    const sticker = safeText("span", "message-sticker", stickerMessage.emoji);
    sticker.setAttribute("role", "img");
    sticker.setAttribute("aria-label", (english ? "Sticker: " : "ملصق: ") + (english ? stickerMessage.english : stickerMessage.name));
    item.append(sticker);
  } else if (pollMessage) {
    pollHost = document.createElement("div");
    pollHost.className = "message-poll";
    pollHost.dataset.pollId = pollMessage.pollId;
    pollHost.dataset.messageId = message.id;
    item.append(pollHost);
  } else if (attachment?.path) {
    const attachmentView = document.createElement("div");
    attachmentView.className = "message-attachment";
    const fileName = attachment.name || "ملف مرفق";
    const fileInfo = safeText("p", "attachment-file-name", "📎 " + fileName);fileInfo.setAttribute("data-no-translate","");
    attachmentView.append(fileInfo);
    if (message.view_once) {
      void renderViewOnceAttachment(message, attachment, attachmentView, fileName);
    } else {
      void supabase.storage.from("mersal-attachments").createSignedUrl(attachment.path, 3600).then(({ data, error }) => {
        if (error || !data?.signedUrl) {
          attachmentView.append(safeText("p", "attachment-unavailable", "تعذر فتح المرفق."));
          return;
        }
        const previewButton = safeText("button", "attachment-open-button",
          attachment.type?.startsWith("image/") ? "عرض الصورة داخل مرسال" :
          attachment.type?.startsWith("video/") ? "تشغيل الفيديو داخل مرسال" :
          attachment.type?.startsWith("audio/") || attachment.kind === "voice" ? "تشغيل الصوت داخل مرسال" :
          "عرض الملف داخل مرسال");
        previewButton.type = "button";
        previewButton.setAttribute("aria-label", (attachment.type?.startsWith("image/") ? "عرض الصورة " : attachment.type?.startsWith("video/") ? "تشغيل الفيديو " : attachment.type?.startsWith("audio/") || attachment.kind === "voice" ? "تشغيل الصوت " : "عرض الملف ") + fileName + " داخل المحادثة");
        previewButton.addEventListener("click", () => openAttachmentViewer(data.signedUrl, attachment.type || "", fileName, previewButton));
        if (attachment.type?.startsWith("image/")) {
          const preview = document.createElement("img");
          preview.src = data.signedUrl; preview.alt = "صورة مرفقة: " + fileName;
          preview.loading = "lazy"; preview.className = "attachment-image";
          previewButton.prepend(preview);
        } else {
          previewButton.prepend(safeText("span", "attachment-preview-icon", attachment.type?.startsWith("video/") ? "▶" : attachment.type?.startsWith("audio/") || attachment.kind === "voice" ? "♫" : "📄"));
        }
        attachmentView.insertBefore(previewButton, fileInfo);
      }).catch(() => attachmentView.append(safeText("p", "attachment-unavailable", "تعذر فتح المرفق.")));
    }
    item.append(attachmentView);
  } else {
    const messageBodyNode=safeText("p", "message-body", getMessagePreviewText(message.body));messageBodyNode.setAttribute("data-no-translate","");item.append(messageBodyNode);
  }
  const sentAt = new Date(message.created_at);
  const time = sentAt.toLocaleString("ar-JO", { dateStyle: "full", timeStyle: "short" });
  const messageFooter = document.createElement("div");
  messageFooter.className = "message-footer";
  const timeElement = safeText("time", "message-time", time);
  timeElement.dateTime = sentAt.toISOString();
  timeElement.setAttribute("aria-label", "تاريخ ووقت الإرسال: " + time);
  messageFooter.append(timeElement);
  if (message.edited_at) messageFooter.append(safeText("span", "message-edited-label", "تم التعديل"));
  if (message.sender_id === currentUser.id) {
    setTimeout(() => setOutgoingMessageStatus(item, message._deliveredCount || 0, message._readCount || (message._readByPartner ? 1 : 0), Boolean(activeConversation?.is_group)), 0);
  }
  const actions = document.createElement("div");
  actions.className = "message-actions";
  const toggle = safeText("button", "message-options-toggle", "خيارات الرسالة");
  toggle.type = "button";
  toggle.setAttribute("aria-label", "خيارات الرسالة");
  toggle.setAttribute("aria-haspopup", "dialog");
  toggle.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div");
  menu.className = "message-options";
  menu.setAttribute("aria-label", "خيارات الرسالة");
  menu.hidden = true;
  menu._home = actions;
  const closeButton = safeText("button", "message-option-button message-options-close", "إغلاق الخيارات");
  closeButton.type = "button";
  closeButton.addEventListener("click", () => closeMessageOptions(menu, toggle));
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); closeMessageOptions(menu, toggle); return; }
    trapDialogTabKey(event, menu);
  });
  toggle.addEventListener("click", () => {
    menu.hidden = false;
    menu.classList.add("is-open");
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    toggle.setAttribute("aria-expanded", "true");
    document.body.append(menu);
    closeButton.focus();
  });
  const copyButton = safeText("button", "message-option-button", "نسخ الرسالة");
  copyButton.setAttribute("aria-label", "نسخ الرسالة");
  copyButton.type = "button";
  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(getMessagePreviewText(message.body || ""));
      announce("تم نسخ الرسالة.");
    } catch {
      announce("تعذر نسخ الرسالة من هذا المتصفح.", "error");
    }
    closeMessageOptions(menu, toggle);
  });
  const replyButton = safeText("button", "message-option-button", "الرد على الرسالة");
  replyButton.setAttribute("aria-label", "الرد على الرسالة");
  replyButton.type = "button";
  replyButton.addEventListener("click", () => {
    replyingToMessage = { id: message.id, body: getMessagePreviewText(message.body || "") };
    replyingToText.textContent = "الرد على: " + getMessagePreviewText(message.body || "");
    replyingTo.hidden = false;
    closeMessageOptions(menu, toggle);
    messageInput.focus();
    announce("اكتب ردك على الرسالة المحددة.");
  });
  const deleteMineButton = safeText("button", "message-option-button message-delete-button", "حذف لدي");
  deleteMineButton.setAttribute("aria-label", "حذف الرسالة لدي فقط");
  deleteMineButton.type = "button";
  deleteMineButton.addEventListener("click", () => { void deleteMessageForMe(message, item, menu, toggle); });
  const deleteEveryoneButton = safeText("button", "message-option-button message-delete-everyone-button", "حذف لدى الجميع");
  deleteEveryoneButton.setAttribute("aria-label", "حذف الرسالة لدى الجميع");
  deleteEveryoneButton.type = "button";
  deleteEveryoneButton.disabled = message.sender_id !== currentUser.id;
  deleteEveryoneButton.setAttribute("aria-label", message.sender_id === currentUser.id ? "حذف هذه الرسالة لدى الجميع" : "حذف لدى الجميع، متاح لرسائلك أنت فقط");
  deleteEveryoneButton.addEventListener("click", () => { void deleteMessageForEveryone(message, item, menu, toggle); });
  let editButton = null;
  if (message.sender_id === currentUser.id && isPlainTextMessage) {
    editButton = safeText("button", "message-option-button", "تعديل الرسالة");
    editButton.type = "button";
    editButton.addEventListener("click", () => { void editMessage(message, item, menu, toggle); });
  }
  const starButton = safeText("button", "message-option-button message-star-button", "تمييز بنجمة");
  starButton.type = "button";
  starButton.addEventListener("click", () => { void toggleMessageStar(message, item, menu, toggle); });
  const pinButton = safeText("button", "message-option-button message-pin-button", "تثبيت الرسالة");
  pinButton.type = "button";
  pinButton.addEventListener("click", () => { void toggleMessagePin(message, item, menu, toggle); });
  const reactionPicker = document.createElement("div");
  reactionPicker.className = "message-reaction-picker";
  reactionPicker.hidden = true;
  for (const emoji of ["👍", "❤️", "😂", "😮", "😢", "🙏"]) {
    const reactionChoice = safeText("button", "message-reaction-choice", emoji);
    reactionChoice.type = "button";
    reactionChoice.setAttribute("aria-label", (document.documentElement.lang === "en" ? "React with " : "التفاعل بـ ") + emoji);
    reactionChoice.addEventListener("click", async () => {
      reactionChoice.disabled = true;
      try {
        const existing = await supabase.from("message_reactions").select("emoji")
          .eq("message_id", message.id).eq("user_id", currentUser.id).eq("emoji", emoji).maybeSingle();
        if (existing.error) throw existing.error;
        const result = existing.data
          ? await supabase.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", currentUser.id).eq("emoji", emoji)
          : await supabase.from("message_reactions").insert({ message_id: message.id, user_id: currentUser.id, emoji });
        if (result.error) throw result.error;
        reactionPicker.hidden = true;
        await refreshMessageInteractions(message, item);
        item.querySelector('.message-reaction-button[data-emoji="' + emoji + '"]')?.focus();
      } catch (error) {
        announce((document.documentElement.lang === "en" ? "Could not save reaction: " : "تعذر حفظ التفاعل: ") + (error.message || ""), "error");
        reactionChoice.disabled = false;
      }
    });
    reactionPicker.append(reactionChoice);
  }
  const reactionPickerButton = safeText("button", "message-option-button", document.documentElement.lang === "en" ? "Add reaction" : "إضافة تفاعل");
  reactionPickerButton.type = "button";
  reactionPickerButton.addEventListener("click", () => {
    closeMessageOptions(menu, toggle);
    reactionPicker.hidden = !reactionPicker.hidden;
    if (!reactionPicker.hidden) reactionPicker.querySelector("button")?.focus();
  });
  const forwardingPrivacyButton = safeText("button", "message-option-button", message.allow_forwarding === false ? "السماح بإعادة التوجيه" : "منع إعادة التوجيه");
  forwardingPrivacyButton.type = "button";
  forwardingPrivacyButton.hidden = message.sender_id !== currentUser.id;
  forwardingPrivacyButton.addEventListener("click", async () => {
    forwardingPrivacyButton.disabled = true;
    try {
      const nextAllowed = message.allow_forwarding === false;
      const { error } = await supabase.from("messages").update({allow_forwarding:nextAllowed}).eq("id",message.id).eq("sender_id",currentUser.id);
      if (error) throw error;
      message.allow_forwarding = nextAllowed;
      forwardingPrivacyButton.textContent = nextAllowed ? "منع إعادة التوجيه" : "السماح بإعادة التوجيه";
      forwardButton.disabled = !nextAllowed;
      announce(nextAllowed ? "أصبحت إعادة توجيه الرسالة مسموحة." : "تم منع إعادة توجيه الرسالة من مرسال.");
    } catch (error) {
      announce("تعذر تحديث إعداد إعادة التوجيه: " + (error.message || ""), "error");
    } finally { forwardingPrivacyButton.disabled = false; }
  });
  const forwardButton = safeText("button", "message-option-button", "إعادة توجيه");
  forwardButton.disabled = message.allow_forwarding === false;
  if (message.allow_forwarding === false) forwardButton.setAttribute("aria-label","إعادة التوجيه معطلة لهذه الرسالة");
  forwardButton.type = "button";
  forwardButton.addEventListener("click", () => openForwardMessageDialog(message, menu, toggle));
  actions.append(toggle, menu);
  messageFooter.append(actions);
  const stateIndicators = document.createElement("div");
  stateIndicators.className = "message-state-indicators";
  stateIndicators.hidden = true;
  menu.append(closeButton, copyButton, replyButton, ...(editButton ? [editButton] : []), starButton, pinButton, deleteMineButton, deleteEveryoneButton, reactionPickerButton, forwardingPrivacyButton, forwardButton);
  const reactionHost = document.createElement("div");
  reactionHost.className = "message-reactions";
  item.append(stateIndicators, reactionHost, reactionPicker, messageFooter);
  messagesList.append(item);
  void refreshMessageInteractions(message, item);
  if (pollHost) void renderConversationPoll(pollMessage.pollId, pollHost, message.id);
  messagesList.scrollTop = messagesList.scrollHeight;
}
async function loadMessages() {
  const userId = currentUser?.id;
  if (!userId || !activeConversation) return;
  // Do not hold chat rendering while account-wide privacy controls are still loading.
  // The session starts with the same safe defaults used by the privacy settings loader.
  const conversation = activeConversation;
  const conversationId = conversation.id;
  const partner = activePartner;
  const isCurrent = () => currentUser?.id === userId && activeConversation?.id === conversationId;
  messagesList.replaceChildren();
  pinnedMessageBanner.hidden = true;
  pinnedMessageBanner.removeAttribute("data-message-id");
  void refreshPinnedMessageBanner(conversationId);
  // Keep the first chat render lightweight on mobile: fetch only the newest
  // 50 messages, then restore chronological order for the conversation view.
  const { data: newestFirst, error } = await supabase.from("messages")
    .select("id,conversation_id,sender_id,body,created_at,edited_at,is_deleted,view_once,expires_at,allow_forwarding")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(50);
  const data = newestFirst ? [...newestFirst].reverse() : newestFirst;
  if (!isCurrent()) return;
  if (error) {
    announce("تعذر تحميل الرسائل: " + error.message, "error");
    return;
  }
  const messageIds = (data || []).map(message => message.id);
  let hiddenRows = [];
  if (messageIds.length) {
    const hiddenResult = await supabase.from("message_hidden_for")
      .select("message_id").eq("user_id", currentUser.id).in("message_id", messageIds);
    if (!isCurrent()) return;
    if (hiddenResult.error) {
      announce("تعذر تحميل إعدادات إخفاء الرسائل: " + hiddenResult.error.message, "error");
      return;
    }
    hiddenRows = hiddenResult.data || [];
  }
  const hiddenIds = new Set(hiddenRows.map(row => row.message_id));
  const visibleMessages = (data || []).filter(message => !hiddenIds.has(message.id) && (!message.expires_at || new Date(message.expires_at).getTime() > Date.now()));
  const viewOnceMessages = visibleMessages.filter(message => message.view_once);
  if (viewOnceMessages.length) {
    const viewOnceResult = await supabase.from("message_view_once_views")
      .select("message_id,viewer_id,viewed_at")
      .in("message_id", viewOnceMessages.map(message => message.id));
    if (!isCurrent()) return;
    if (viewOnceResult.error) {
      viewOnceMessages.forEach(message => { message._viewOnceViewsError = true; });
    } else {
      const groupedViews = new Map();
      for (const view of viewOnceResult.data || []) {
        if (!groupedViews.has(view.message_id)) groupedViews.set(view.message_id, []);
        groupedViews.get(view.message_id).push(view);
      }
      viewOnceMessages.forEach(message => { message._viewOnceViews = groupedViews.get(message.id) || []; });
    }
  }
  if (!isCurrent()) return;
  if (!visibleMessages.length) messagesList.append(safeText("li", "empty-item", "هذه بداية المحادثة. أرسل أول رسالة."));
  for (const message of visibleMessages) appendMessage(message);

  // Delivery receipts are independent of read-receipt privacy and never block chat rendering.
  void (async () => {
    const incomingIds=visibleMessages.filter(message => message.sender_id !== currentUser.id && !message.is_deleted).map(message => message.id);
    if(incomingIds.length){
      const deliveries=await supabase.from("message_deliveries").upsert(incomingIds.map(message_id=>({message_id,user_id:currentUser.id})),{onConflict:"message_id,user_id",ignoreDuplicates:true});
      if(deliveries.error)console.warn("تعذر تسجيل تسليم الرسائل:",deliveries.error.message);
    }
    if (!isCurrent()) return;
    if ((privacySettings.read_receipts_enabled || conversation.is_group) && incomingIds.length) {
      const receipts=await supabase.from("message_reads").upsert(incomingIds.map(message_id=>({message_id,user_id:currentUser.id})),{onConflict:"message_id,user_id",ignoreDuplicates:true});
      if(receipts.error)console.warn("تعذر تسجيل قراءة الرسائل:",receipts.error.message);
    }
    if (!isCurrent()) return;
    const ownIds=visibleMessages.filter(message => message.sender_id === currentUser.id).map(message => message.id);
    if(!ownIds.length)return;
    let deliveryQuery=supabase.from("message_deliveries").select("message_id,user_id").in("message_id",ownIds);
    if(!conversation.is_group&&partner)deliveryQuery=deliveryQuery.eq("user_id",partner.id);
    const deliveryRows=await deliveryQuery;
    if (!isCurrent() || deliveryRows.error) return;
    const deliveredCounts=new Map();
    for(const row of deliveryRows.data||[])deliveredCounts.set(row.message_id,(deliveredCounts.get(row.message_id)||0)+1);
    for(const message of visibleMessages){
      if(message.sender_id!==currentUser.id)continue;
      const node=messagesList.querySelector('[data-message-id="'+message.id+'"]');
      if(node)setOutgoingMessageStatus(node,deliveredCounts.get(message.id)||0,0,conversation.is_group);
    }
    if (!(privacySettings.read_receipts_enabled || conversation.is_group)) return;
    let readQuery=supabase.from("message_reads").select("message_id,user_id").in("message_id",ownIds);
    if(!conversation.is_group&&partner)readQuery=readQuery.eq("user_id",partner.id);
    const readRows=await readQuery;
    if (!isCurrent() || readRows.error) return;
    const readCounts=new Map();
    for(const row of readRows.data||[])readCounts.set(row.message_id,(readCounts.get(row.message_id)||0)+1);
    for(const message of visibleMessages){
      if(message.sender_id!==currentUser.id)continue;
      const node=messagesList.querySelector('[data-message-id="'+message.id+'"]');
      if(node)setOutgoingMessageStatus(node,deliveredCounts.get(message.id)||0,readCounts.get(message.id)||0,conversation.is_group);
    }
  })().catch(error=>console.warn("Delivery/read receipt refresh:",error));
}
cancelReplyButton.addEventListener("click", () => { replyingToMessage = null; replyingTo.hidden = true; messageInput.focus(); });

function localDateTimeValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function currentMessageBody() {
  const typedBody = messageInput.value.trim();
  return typedBody ? (replyingToMessage ? "ردًا على: " + replyingToMessage.body + "\n\n" + typedBody : typedBody) : "";
}
function openMessageSchedulePanel() {
  if (!activeConversation || !currentUser) return;
  if (isPrivateConversationBlocked()) {
    announce("لا يمكنك جدولة رسائل في هذه المحادثة بسبب الحظر.", "error");
    return;
  }
  const body = currentMessageBody();
  if (!body) {
    announce("اكتب الرسالة أولًا ثم اضغط مطولًا على زر الإرسال لجدولتها.", "error");
    messageInput.focus();
    return;
  }
  const minDate = new Date(Date.now() + 60 * 1000);
  const defaultDate = new Date(Date.now() + 10 * 60 * 1000);
  messageScheduleTimeInput.min = localDateTimeValue(minDate);
  messageScheduleTimeInput.value = localDateTimeValue(defaultDate);
  messageSchedulePreview.textContent = body;
  messageScheduleHelp.textContent = "اختر التاريخ والوقت، وسيتم إرسال الرسالة تلقائيًا حتى لو أغلقت مرسال.";
  messageSchedulePanel.hidden = false;
  closeMessageScheduleButton.focus();
}
function closeMessageSchedulePanel() {
  messageSchedulePanel.hidden = true;
  sendButton.focus();
}
closeMessageScheduleButton.addEventListener("click", closeMessageSchedulePanel);
messageSchedulePanel.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    closeMessageSchedulePanel();
  }
});
confirmMessageScheduleButton.addEventListener("click", async () => {
  const conversation = activeConversation;
  const sender = currentUser;
  if (!conversation || !sender) return;
  const body = currentMessageBody();
  const scheduledAt = new Date(messageScheduleTimeInput.value);
  if (!body) {
    announce("اكتب الرسالة أولًا.", "error");
    closeMessageSchedulePanel();
    messageInput.focus();
    return;
  }
  if (!messageScheduleTimeInput.value || Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now() + 30000) {
    messageScheduleHelp.textContent = "اختر وقتًا لاحقًا من الوقت الحالي بدقيقة على الأقل.";
    messageScheduleTimeInput.focus();
    return;
  }
  if (isPrivateConversationBlocked()) {
    announce("لا يمكنك جدولة رسائل في هذه المحادثة بسبب الحظر.", "error");
    return;
  }
  confirmMessageScheduleButton.disabled = true;
  try {
    const { error } = await supabase.from("scheduled_messages").insert({
      conversation_id: conversation.id,
      sender_id: sender.id,
      body,
      scheduled_at: scheduledAt.toISOString()
    });
    if (error) throw error;
    if (currentUser?.id === sender.id && activeConversation?.id === conversation.id && !messageSchedulePanel.hidden) {
      messageInput.value = "";
      updateSendButtonVisibility();
      replyingToMessage = null;
      replyingTo.hidden = true;
      closeMessageSchedulePanel();
    }
    announce("تمت جدولة الرسالة.", "success");
  } catch (error) {
    messageScheduleHelp.textContent = "تعذرت جدولة الرسالة: " + (error.message || "حاول مرة أخرى.");
  } finally {
    confirmMessageScheduleButton.disabled = isPrivateConversationBlocked();
  }
});
const starredMessagesButton = $("#starred-messages-button");
const conversationStarredMessagesButton = $("#conversation-starred-messages-button");
const starredMessagesPanel = $("#starred-messages-panel");
const starredMessagesList = $("#starred-messages-list");
const closeStarredMessagesButton = $("#close-starred-messages");
let starredMessagesReturnFocus = starredMessagesButton;
let starredConversationFilter = null;
let starredMessagesLoadSequence = 0;
async function loadStarredMessages(conversationId = null) {
  if (!currentUser || !starredMessagesList) return;
  const sequence = ++starredMessagesLoadSequence;
  const userId = currentUser.id;
  const isCurrent = () => sequence === starredMessagesLoadSequence && currentUser?.id === userId && starredConversationFilter === conversationId && !starredMessagesPanel.hidden;
  starredMessagesList.replaceChildren();
  const english = document.documentElement.lang === "en";
  const { data: stars, error: starsError } = await supabase.from("starred_messages")
    .select("message_id,created_at").eq("user_id", currentUser.id).order("created_at", { ascending: false });
  if (starsError) {
    if (!isCurrent()) return;
    starredMessagesList.append(safeText("li", "empty-item", english ? "Could not load starred messages." : "تعذر تحميل الرسائل المميزة بنجمة."));
    return;
  }
  if (!stars?.length) {
    if (!isCurrent()) return;
    starredMessagesList.append(safeText("li", "empty-item", english ? "No starred messages." : "لا توجد رسائل مميزة بنجمة."));
    return;
  }
  const ids = stars.map(star => star.message_id);
  const [{ data: messages, error: messagesError }, { data: hidden, error: hiddenError }] = await Promise.all([
    supabase.from("messages").select("id,conversation_id,sender_id,body,created_at,is_deleted").in("id", ids),
    supabase.from("message_hidden_for").select("message_id").eq("user_id", currentUser.id).in("message_id", ids)
  ]);
  if (!isCurrent()) return;
  if (messagesError || hiddenError) {
    if (!isCurrent()) return;
    starredMessagesList.append(safeText("li", "empty-item", english ? "Could not load starred messages." : "تعذر تحميل الرسائل المميزة بنجمة."));
    return;
  }
  const hiddenIds = new Set((hidden || []).map(row => row.message_id));
  const messageMap = new Map((messages || []).map(message => [message.id, message]));
  const ordered = ids.map(id => messageMap.get(id)).filter(message => message && !hiddenIds.has(message.id) && (!conversationId || message.conversation_id === conversationId));
  if (!ordered.length) {
    if (!isCurrent()) return;
    starredMessagesList.append(safeText("li", "empty-item", english ? "No starred messages." : "لا توجد رسائل مميزة بنجمة."));
    return;
  }
  for (const message of ordered) {
    const conversation = conversations.find(item => item.id === message.conversation_id);
    const item = document.createElement("li");
    item.className = "starred-message-item";
    const conversationName = conversation
      ? (conversation.is_group
        ? (conversation.group_name || (english ? "Group" : "مجموعة"))
        : (callsProfileCache.get(conversation.user_one === currentUser.id ? conversation.user_two : conversation.user_one)?.display_name || (english ? "Private chat" : "محادثة فردية")))
      : (english ? "Conversation" : "محادثة");
    const preview = message.is_deleted
      ? (english ? "This message was deleted" : "تم حذف هذه الرسالة")
      : getMessagePreviewText(message.body || "");
    const open = safeText("button", "starred-message-open", conversationName + " — " + preview);
    open.type = "button";
    open.setAttribute("aria-label", (english ? "Open conversation: " : "افتح المحادثة: ") + conversationName + ". " + preview);
    open.addEventListener("click", async () => {
      if (!conversation) {
        announce(english ? "The conversation is unavailable." : "المحادثة غير متاحة.", "error");
        return;
      }
      const partnerId = conversation.user_one === currentUser.id ? conversation.user_two : conversation.user_one;
      const person = conversation.is_group
        ? { id: partnerId, display_name: conversation.group_name || (english ? "Group" : "مجموعة") }
        : (callsProfileCache.get(partnerId) || people.find(person => person.id === partnerId) || { id: partnerId, display_name: english ? "Mersal user" : "مستخدم مرسال" });
      starredMessagesPanel.hidden = true;
      await selectConversation(conversation, person);
      const target = messagesList.querySelector('[data-message-id="' + message.id + '"]');
      if (target) {
        target.setAttribute("tabindex", "-1");
        target.scrollIntoView({ block: "center" });
        target.focus();
      } else {
        announce(english ? "This message is older than the messages currently loaded. It remains starred." : "هذه الرسالة أقدم من الرسائل المحمّلة حاليًا، وما زالت مميزة بنجمة.");
      }
    });
    const remove = safeText("button", "quiet-button", english ? "Remove star" : "إزالة النجمة");
    remove.type = "button";
    remove.setAttribute("aria-label", (english ? "Remove star from message in " : "إزالة النجمة عن رسالة في ") + conversationName);
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      const result = await supabase.from("starred_messages").delete().eq("user_id", currentUser.id).eq("message_id", message.id);
      if (result.error) {
        remove.disabled = false;
        announce((english ? "Could not remove star: " : "تعذر إزالة النجمة: ") + result.error.message, "error");
        return;
      }
      const nextFocus = item.nextElementSibling?.querySelector("button") || item.previousElementSibling?.querySelector("button") || closeStarredMessagesButton;
      item.remove();
      if (!starredMessagesList.children.length) starredMessagesList.append(safeText("li", "empty-item", english ? "No starred messages." : "لا توجد رسائل مميزة بنجمة."));
      nextFocus.focus();
      announce(english ? "Star removed." : "تمت إزالة النجمة.", "success");
    });
    item.append(open, remove);
    starredMessagesList.append(item);
  }
}
starredMessagesButton.addEventListener("click", async () => {
  starredConversationFilter = null;
  starredMessagesReturnFocus = starredMessagesButton;
  starredMessagesPanel.hidden = false;
  await loadStarredMessages();
  closeStarredMessagesButton.focus();
});
conversationStarredMessagesButton.addEventListener("click", async () => {
  if (!activeConversation?.id) return;
  starredConversationFilter = activeConversation.id;
  starredMessagesReturnFocus = conversationStarredMessagesButton;
  starredMessagesPanel.hidden = false;
  await loadStarredMessages(starredConversationFilter);
  closeStarredMessagesButton.focus();
});
closeStarredMessagesButton.addEventListener("click", () => {
  starredMessagesPanel.hidden = true;
  starredMessagesReturnFocus?.focus();
});
starredMessagesPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    starredMessagesPanel.hidden = true;
    starredMessagesReturnFocus?.focus();
  }
});
let scheduledMessagesLoadSequence = 0;
async function loadScheduledMessages() {
  const conversationId = activeConversation?.id;
  const senderId = currentUser?.id;
  if (!conversationId || !senderId) return;
  const sequence = ++scheduledMessagesLoadSequence;
  const isCurrent = () => sequence === scheduledMessagesLoadSequence &&
    activeConversation?.id === conversationId && currentUser?.id === senderId && !scheduledMessagesPanel.hidden;
  scheduledMessagesList.replaceChildren();
  const { data, error } = await supabase.from("scheduled_messages")
    .select("id,body,scheduled_at,status,failure_reason")
    .eq("conversation_id", conversationId)
    .eq("sender_id", senderId)
    .in("status", ["pending", "failed"])
    .order("scheduled_at", { ascending: true });
  if (!isCurrent()) return;
  if (error) {
    scheduledMessagesList.append(safeText("li", "empty-item", "تعذر تحميل الرسائل المجدولة: " + error.message));
    return;
  }
  if (!data?.length) {
    if (!isCurrent()) return;
    scheduledMessagesList.append(safeText("li", "empty-item", "لا توجد رسائل مجدولة في هذه المحادثة."));
    return;
  }
  for (const scheduled of data) {
    if (!isCurrent()) return;
    const item = document.createElement("li");
    item.className = "scheduled-message-item";
    const body = safeText("p", "scheduled-message-body", normalizeMessageLineBreaks(scheduled.body));
    const time = safeText("p", "scheduled-message-time", "موعد الإرسال: " + new Intl.DateTimeFormat("ar-JO", { dateStyle: "long", timeStyle: "short" }).format(new Date(scheduled.scheduled_at)));
    const failed = scheduled.status === "failed";
    const status = safeText("p", "scheduled-message-time", failed
      ? "لم تُرسل الرسالة: " + (scheduled.failure_reason || "تعذر الإرسال.")
      : "حالة الرسالة: بانتظار الإرسال.");
    if (failed) {
      item.classList.add("scheduled-message-failed");
      item.append(body, time, status);
    } else {
      const cancel = safeText("button", "danger-button", "إلغاء الجدولة");
      cancel.type = "button";
      cancel.addEventListener("click", async () => {
        cancel.disabled = true;
        const { data: updated, error: updateError } = await supabase.from("scheduled_messages")
          .update({ status: "cancelled" })
          .eq("id", scheduled.id)
          .eq("sender_id", senderId)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();
        if (updateError || !updated) {
          cancel.disabled = false;
          announce("تعذر إلغاء جدولة الرسالة: " + (updateError?.message || "ربما حان موعد إرسالها."), "error");
          return;
        }
        announce("تم إلغاء جدولة الرسالة.", "success");
        await loadScheduledMessages();
      });
      item.append(body, time, status, cancel);
    }
    scheduledMessagesList.append(item);
  }
}
scheduledMessagesButton.addEventListener("click", async () => {
  if (!activeConversation) return;
  scheduledMessagesPanel.hidden = false;
  await loadScheduledMessages();
  closeScheduledMessagesButton.focus();
});
closeScheduledMessagesButton.addEventListener("click", () => {
  scheduledMessagesPanel.hidden = true;
  scheduledMessagesButton.focus();
});
scheduledMessagesPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    scheduledMessagesPanel.hidden = true;
    scheduledMessagesButton.focus();
  }
});
let sendLongPressTimer = null;
let suppressScheduledSendClick = false;
function clearSendLongPress() {
  if (sendLongPressTimer !== null) clearTimeout(sendLongPressTimer);
  sendLongPressTimer = null;
}
sendButton.addEventListener("pointerdown", event => {
  if (sendButton.disabled || event.button !== 0) return;
  suppressScheduledSendClick = false;
  clearSendLongPress();
  sendLongPressTimer = window.setTimeout(() => {
    suppressScheduledSendClick = true;
    window.setTimeout(() => { suppressScheduledSendClick = false; }, 1000);
    openMessageSchedulePanel();
  }, 650);
});
for (const eventName of ["pointerup", "pointercancel", "pointerleave"]) {
  sendButton.addEventListener(eventName, clearSendLongPress);
}
sendButton.addEventListener("contextmenu", event => {
  event.preventDefault();
  clearSendLongPress();
  openMessageSchedulePanel();
});
sendButton.addEventListener("keydown", event => {
  if (event.key === "ContextMenu" || (event.altKey && event.key === "ArrowDown") || (event.shiftKey && event.key === "F10")) {
    event.preventDefault();
    openMessageSchedulePanel();
  }
});
sendButton.addEventListener("click", event => {
  if (suppressScheduledSendClick) {
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressScheduledSendClick = false;
  }
});


function closeAttachmentChooser() {
  attachmentChooser.hidden = true;
  attachButton.focus();
}
attachButton.addEventListener("click", () => {
  attachmentChooser.hidden = false;
  closeAttachmentChooserButton.focus();
});
closeAttachmentChooserButton.addEventListener("click", closeAttachmentChooser);

function updatePollComposerOptionButtons() {
  pollComposerAddOption.disabled = pollComposerOptionCount >= 10;
  pollComposerRemoveOption.disabled = pollComposerOptionCount <= 2;
}
function addPollComposerOption(number) {
  const english = document.documentElement.lang === "en";
  const labelText = number === 1 ? (english ? "Option one" : "الخيار الأول")
    : number === 2 ? (english ? "Option two" : "الخيار الثاني")
    : (english ? "Option " : "الخيار ") + number;
  const label = safeText("label", "", labelText);
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 120;
  input.className = "poll-option-input";
  input.id = "poll-option-" + number;
  input.placeholder = labelText;
  input.setAttribute("aria-label", labelText);
  label.htmlFor = input.id;
  pollComposerOptions.append(label, input);
}
function resetPollComposerOptions() {
  pollComposerOptions.replaceChildren();
  pollComposerOptionCount = 2;
  addPollComposerOption(1);
  addPollComposerOption(2);
  updatePollComposerOptionButtons();
}
function closePollComposer() {
  pollComposerPanel.hidden = true;
  attachButton.focus();
}
function openPollComposer() {
  if (!currentUser || !activeConversation) return;
  closeAttachmentChooser();
  pollComposerQuestion.value = "";
  resetPollComposerOptions();
  pollComposerPanel.hidden = false;
  pollComposerQuestion.focus();
}
createPollFromAttachmentsButton.addEventListener("click", openPollComposer);
$("#close-poll-composer").addEventListener("click", closePollComposer);
pollComposerPanel.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    closePollComposer();
    return;
  }
  trapDialogTabKey(event, pollComposerPanel);
});
pollComposerAddOption.addEventListener("click", () => {
  if (pollComposerOptionCount >= 10) return;
  pollComposerOptionCount += 1;
  addPollComposerOption(pollComposerOptionCount);
  updatePollComposerOptionButtons();
  $("#poll-option-" + pollComposerOptionCount).focus();
});
pollComposerRemoveOption.addEventListener("click", () => {
  if (pollComposerOptionCount <= 2) return;
  const lastId = "poll-option-" + pollComposerOptionCount;
  pollComposerOptions.querySelector('label[for="' + lastId + '"]')?.remove();
  $("#" + lastId)?.remove();
  pollComposerOptionCount -= 1;
  updatePollComposerOptionButtons();
  $("#poll-option-" + pollComposerOptionCount)?.focus();
});
pollComposerForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = currentUser;
  const conversation = activeConversation;
  if (!user || !conversation) return;
  const english = document.documentElement.lang === "en";
  const question = pollComposerQuestion.value.trim();
  const options = [...pollComposerOptions.querySelectorAll("input")].map(input => input.value.trim());
  if (!question) {
    announce(english ? "Enter a poll question." : "أدخل سؤال الاستطلاع.", "error");
    pollComposerQuestion.focus();
    return;
  }
  if (options.length < 2) {
    announce(english ? "Add at least two options." : "أضف خيارين على الأقل.", "error");
    return;
  }
  if (options.length > 10) {
    announce(english ? "A poll can have no more than ten options." : "لا يمكن أن يتجاوز الاستطلاع 10 خيارات.", "error");
    return;
  }
  if (options.some(option => !option)) {
    announce(english ? "Complete every poll option." : "املأ جميع خيارات الاستطلاع.", "error");
    pollComposerOptions.querySelector("input:placeholder-shown")?.focus();
    return;
  }
  if (new Set(options.map(option => option.toLocaleLowerCase())).size !== options.length) {
    announce(english ? "Poll options must be different." : "يجب أن تكون خيارات الاستطلاع مختلفة.", "error");
    return;
  }
  if (!conversation.is_group && isPrivateConversationBlocked()) {
    announce(english ? "You cannot create a poll in this chat because of a block." : "لا يمكنك إنشاء استطلاع في هذه المحادثة بسبب الحظر.", "error");
    return;
  }
  pollComposerCreateButton.disabled = true;
  try {
    const { data: poll, error: pollError } = await supabase.from("group_polls").insert({
      conversation_id: conversation.id,
      created_by: user.id,
      question,
      options
    }).select("id").single();
    if (pollError) throw pollError;
    const body = "📊 " + question + "\nMERSAL_POLL:" + poll.id;
    const { data: message, error: messageError } = await supabase.from("messages").insert({
      conversation_id: conversation.id,
      sender_id: user.id,
      body
    }).select("id,conversation_id,sender_id,body,created_at,is_deleted").single();
    if (messageError) {
      const { error: cleanupError } = await supabase.from("group_polls").delete().eq("id", poll.id);
      if (cleanupError) console.warn("Could not clean up an unposted poll:", cleanupError.message);
      throw messageError;
    }
    closePollComposer();
    if (activeConversation?.id === conversation.id) {
      appendMessage(message);
      void refreshOutgoingMessageStatus(message.id, activeConversation, activePartner).catch(error => console.warn("Could not refresh poll message status:", error));
    }
    void loadConversations().catch(error => console.warn("Could not refresh conversations after poll creation:", error));
    const { error: pushError } = await supabase.functions.invoke("send-push", { body: { message_id: message.id } });
    if (pushError) console.warn("Poll push notification could not be sent:", pushError.message);
    announce(english ? "Poll created." : "تم إنشاء الاستطلاع.");
  } catch (error) {
    console.error("Creating conversation poll failed:", error);
    announce(english ? "Could not create the poll. Please try again." : "تعذر إنشاء الاستطلاع. حاول مرة أخرى.", "error");
  } finally {
    pollComposerCreateButton.disabled = false;
  }
});
resetPollComposerOptions();

attachmentChooser.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAttachmentChooser();
});
$("#choose-images").addEventListener("click", () => imageFileInput.click());
$("#choose-videos").addEventListener("click", () => videoFileInput.click());
$("#choose-files").addEventListener("click", () => documentFileInput.click());

async function uploadAttachments(fileList, options = {}) {
  const files = [...(fileList || [])];
  const conversation = activeConversation;
  const sender = currentUser;
  const partner = activePartner;
  if (!files.length || !sender || !conversation) return;
  if(isPrivateConversationBlocked()){announce("لا يمكنك إرسال مرفقات في هذه المحادثة بسبب الحظر.","error");return;}
  closeAttachmentChooser();
  for (const file of files) {
    if (currentUser?.id !== sender.id) {
      announce("توقف رفع المرفقات لأن الحساب تغيّر. لم يتم إرسال الملفات المتبقية.", "error");
      break;
    }
    const useViewOnce = Boolean(options.viewOnce);
    const isPhotoOrVideo = file.type?.startsWith("image/") || file.type?.startsWith("video/");
    if (useViewOnce && !isPhotoOrVideo) {
      announce("هذا الخيار متاح للصور والفيديوهات فقط.", "error");
      continue;
    }
    if (file.size > 50 * 1024 * 1024) {
      announce("حجم الملف " + file.name + " أكبر من 50 ميغابايت.", "error");
      continue;
    }
    sendButton.disabled = true;
    attachButton.disabled = true;
    announce("جارٍ رفع " + file.name + "…");
    try {
      // Use an ASCII-only storage object key. Keep the original filename only as message metadata.
      const extensionMatch = String(file.name || "").match(/\.([a-zA-Z0-9]{1,10})$/);
      const safeExtension = extensionMatch ? "." + extensionMatch[1].toLowerCase() : "";
      const unique = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
      const path = conversation.id + "/" + sender.id + "/" + unique + safeExtension;
      const { data: uploaded, error: uploadError } = await supabase.storage.from("mersal-attachments").upload(path, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false
      });
      if (uploadError) throw uploadError;
      const attachment = { path: uploaded.path, name: file.name, type: file.type || "application/octet-stream", size: file.size, ...(options.voiceMessage ? { kind: "voice" } : {}) };
      const body = (options.voiceMessage ? "رسالة صوتية" : "📎 " + file.name) + "\nMERSAL_ATTACHMENT:" + JSON.stringify(attachment);
      if (currentUser?.id !== sender.id) {
        await supabase.storage.from("mersal-attachments").remove([uploaded.path]);
        throw new Error("تغيّر الحساب أثناء رفع الملف؛ لم يتم إرسال المرفق.");
      }
      const { data, error } = await supabase.from("messages").insert({
        conversation_id: conversation.id, sender_id: sender.id, body, view_once: useViewOnce
      }).select("id,conversation_id,sender_id,body,created_at,view_once").single();
      if (error) {
        await supabase.storage.from("mersal-attachments").remove([uploaded.path]);
        throw error;
      }
      if (activeConversation?.id === conversation.id && currentUser?.id === sender.id) {
        appendMessage(data);
        void refreshOutgoingMessageStatus(data.id, conversation, partner).catch(error => console.warn("Could not refresh attachment message status:", error));
      }
      void loadConversations().catch(error => console.warn("Could not refresh conversations after attachment send:", error));
      try {
        const { error: pushError } = await supabase.functions.invoke("send-push", { body: { message_id: data.id } });
        if (pushError) console.warn("Push notification could not be sent:", pushError.message);
      } catch (pushError) {
        console.warn("Push notification request failed after attachment send:", pushError);
      }
      announce("تم الإرسال.", "success");
    } catch (error) {
      announce("تعذر إرسال الملف " + file.name + ": " + (error.message || "حاول مرة أخرى."), "error");
    } finally {
      sendButton.disabled = false;
      attachButton.disabled = false;
    }
  }
}
for (const input of [imageFileInput, videoFileInput, documentFileInput]) {
  input.addEventListener("change", () => {
    const viewOnce = Boolean(viewOnceAttachmentInput?.checked);
    if (viewOnceAttachmentInput) viewOnceAttachmentInput.checked = false;
    void uploadAttachments(input.files, { viewOnce });
    input.value = "";
  });
}

messageInput.addEventListener("input", updateSendButtonVisibility);
updateSendButtonVisibility();

messageInput.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || !chatEnterToSendInput.checked) return;
  event.preventDefault();
  messageForm.requestSubmit();
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const typedBody = messageInput.value.trim();
  if (!typedBody) {
    announce("اكتب رسالتك قبل الإرسال.");
    return;
  }
  const conversation = activeConversation;
  const sender = currentUser;
  const partner = activePartner;
  if (!conversation || !sender) return;
  if (isPrivateConversationBlocked()) { announce("لا يمكنك إرسال رسائل في هذه المحادثة بسبب الحظر.", "error"); return; }
  const isStickerMessage = typedBody.startsWith("MERSAL_STICKER:");
  const replySnapshot = replyingToMessage;
  const body = replySnapshot && !isStickerMessage ? "ردًا على: " + replySnapshot.body + "\n\n" + typedBody : typedBody;
  sendButton.disabled = true;
  try {
    const { data, error } = await supabase.from("messages").insert({
      conversation_id: conversation.id, sender_id: sender.id, body
    }).select("id,conversation_id,sender_id,body,created_at,expires_at,allow_forwarding").single();
    if (error) throw error;
    if (activeConversation?.id === conversation.id && currentUser?.id === sender.id) {
      if (messageInput.value.trim() === typedBody) messageInput.value = "";
      if (replyingToMessage?.id === replySnapshot?.id) {
        replyingToMessage = null;
        replyingTo.hidden = true;
      }
      appendMessage(data);
    }
    void refreshOutgoingMessageStatus(data.id, conversation, partner).catch(error => console.warn("Could not refresh sent message status:", error));
    await loadConversations();
    const { error: pushError } = await supabase.functions.invoke("send-push", { body: { message_id: data.id } });
    if (pushError) console.warn("Push notification could not be sent:", pushError.message);
    announce("تم الإرسال.", "success");
  } catch (error) {
    announce("تعذر إرسال الرسالة: " + (error?.message || "حدث خطأ غير متوقع."), "error");
  } finally {
    sendButton.disabled = false;
    if (activeConversation?.id === conversation.id && !chatView.hidden) messageInput.focus();
  }
});




const removeAppPinButton = $("#remove-privacy-app-pin");
const appPinFeedback = $("#privacy-app-lock-feedback");
const appLockOverlay = $("#mersal-app-lock");
const appLockPinInput = $("#mersal-app-lock-pin");
const appLockSubmit = $("#mersal-app-lock-submit");
const appLockFeedback = $("#mersal-app-lock-feedback");
const appLockDelaySelect = $("#privacy-app-lock-delay");

const registerDeviceUnlockButton = $("#register-device-unlock");
const appLockDeviceButton = $("#mersal-app-lock-device");
const appLockUsePinButton = $("#mersal-app-lock-use-pin");
const APP_PIN_KEY = "mersal-device-pin-v1";
const APP_LOCK_DELAY_KEY = "mersal-device-lock-delay-v1";
const APP_LOCK_BACKGROUND_KEY = "mersal-device-lock-background-v1";
const APP_LOCK_METHOD_KEY = "mersal-device-lock-method-v1";
const APP_DEVICE_CREDENTIAL_KEY = "mersal-device-credential-v1";
const APP_RP_ID = location.hostname;
function getAppLockDelay() {
  const value = Number(localStorage.getItem(APP_LOCK_DELAY_KEY) ?? "0");
  return [0, 60000, 300000, 900000].includes(value) ? value : 0;
}
function getAppLockMethod() {
  return localStorage.getItem(APP_LOCK_METHOD_KEY) === "device" && localStorage.getItem(APP_DEVICE_CREDENTIAL_KEY) ? "device" : "pin";
}
function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function base64UrlToBytes(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}
function randomChallenge() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64Url(bytes);
}
function derEcdsaToRaw(signature) {
  const bytes = new Uint8Array(signature);
  if (bytes[0] !== 0x30) throw new Error("صيغة توقيع المصادقة غير مدعومة.");
  let offset = 2;
  if (bytes[1] & 0x80) offset += (bytes[1] & 0x7f);
  if (bytes[offset++] !== 0x02) throw new Error("تعذر قراءة توقيع المصادقة.");
  const rLength = bytes[offset++];
  let r = bytes.slice(offset, offset + rLength);
  offset += rLength;
  if (bytes[offset++] !== 0x02) throw new Error("تعذر قراءة توقيع المصادقة.");
  const sLength = bytes[offset++];
  let s = bytes.slice(offset, offset + sLength);
  while (r.length > 32 && r[0] === 0) r = r.slice(1);
  while (s.length > 32 && s[0] === 0) s = s.slice(1);
  if (r.length > 32 || s.length > 32) throw new Error("حجم توقيع المصادقة غير صالح.");
  const raw = new Uint8Array(64);
  raw.set(r, 32 - r.length);
  raw.set(s, 64 - s.length);
  return raw;
}
function isAppLockEnabled() { return Boolean(localStorage.getItem(APP_DEVICE_CREDENTIAL_KEY) && getAppLockMethod() === "device") || Boolean(localStorage.getItem(APP_PIN_KEY)); }
async function isDeviceUnlockAvailable() {
  try {
    return Boolean(window.isSecureContext && window.PublicKeyCredential &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}
async function refreshAppLockMethodOptions() {
  const available = await isDeviceUnlockAvailable();
  if (registerDeviceUnlockButton) registerDeviceUnlockButton.hidden = !available;
}
if (appLockDelaySelect) appLockDelaySelect.value = String(getAppLockDelay());
appLockDelaySelect?.addEventListener("change", () => {
  const delay = Number(appLockDelaySelect.value);
  if (![0, 60000, 300000, 900000].includes(delay)) return;
  localStorage.setItem(APP_LOCK_DELAY_KEY, String(delay));
  appPinFeedback.textContent = "تم حفظ مدة قفل مرسال على هذا الجهاز.";
});
async function digestAppPin(pin, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:210000,hash:"SHA-256"},material,256);
  return [...new Uint8Array(bits)].map(value => value.toString(16).padStart(2,"0")).join("");
}
async function registerDeviceUnlock() {
  if (!await isDeviceUnlockAvailable()) {
    appPinFeedback.textContent = "مصادقة الجهاز غير متاحة في هذا المتصفح أو على هذا الجهاز.";
    return;
  }
  registerDeviceUnlockButton.disabled = true;
  try {
    const challenge = randomChallenge();
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: base64UrlToBytes(challenge),
        rp: { name: "مرسال", id: APP_RP_ID },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "mersal-device", displayName: "مرسال" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
        timeout: 60000,
        attestation: "none"
      }
    });
    const publicKey = credential?.response?.getPublicKey?.();
    const algorithm = credential?.response?.getPublicKeyAlgorithm?.();
    if (!credential || !publicKey || algorithm !== -7) throw new Error("هذا الجهاز لا يوفر مفتاح مصادقة متوافقًا مع مرسال.");
    const stored = {
      id: bytesToBase64Url(new Uint8Array(credential.rawId)),
      publicKey: bytesToBase64Url(new Uint8Array(publicKey)),
      algorithm,
      rpId: APP_RP_ID
    };
    localStorage.setItem(APP_DEVICE_CREDENTIAL_KEY, JSON.stringify(stored));
    localStorage.setItem(APP_LOCK_METHOD_KEY, "device");
    localStorage.removeItem(APP_PIN_KEY);
    await refreshAppLockMethodOptions();

    appPinFeedback.textContent = "تم إعداد مصادقة الجهاز وإزالة رمز مرسال. قد يطلب نظام جهازك رمز الجهاز.";
  } catch (error) {
    console.warn("Mersal device authentication setup failed:", error);
    appPinFeedback.textContent = error?.name === "NotAllowedError" ? "تم إلغاء إعداد مصادقة الجهاز أو لم يكتمل." : (error?.message || "تعذر إعداد مصادقة الجهاز.");
  } finally {
    registerDeviceUnlockButton.disabled = false;
  }
}
function removeAppPin() {
  localStorage.removeItem(APP_PIN_KEY);
  localStorage.removeItem(APP_LOCK_BACKGROUND_KEY);
  localStorage.removeItem(APP_DEVICE_CREDENTIAL_KEY);
  localStorage.removeItem(APP_LOCK_METHOD_KEY);

  appPinFeedback.textContent = "تم إيقاف قفل مرسال على هذا الجهاز.";
  appLockOverlay.hidden = true;

}
async function verifyDeviceUnlock() {
  const saved = JSON.parse(localStorage.getItem(APP_DEVICE_CREDENTIAL_KEY) || "null");
  if (!saved || saved.rpId !== APP_RP_ID) throw new Error("مصادقة الجهاز غير مُعدة لهذا النطاق.");
  const challenge = randomChallenge();
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToBytes(challenge),
      rpId: APP_RP_ID,
      allowCredentials: [{ type: "public-key", id: base64UrlToBytes(saved.id) }],
      userVerification: "required",
      timeout: 60000
    }
  });
  if (!credential || bytesToBase64Url(new Uint8Array(credential.rawId)) !== saved.id) throw new Error("لم يتم التعرف على بيانات مصادقة هذا الجهاز.");
  const clientData = JSON.parse(new TextDecoder().decode(credential.response.clientDataJSON));
  if (clientData.type !== "webauthn.get" || clientData.challenge !== challenge || clientData.origin !== location.origin) throw new Error("فشل التحقق من طلب مصادقة الجهاز.");
  const authData = new Uint8Array(credential.response.authenticatorData);
  const expectedRpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(APP_RP_ID)));
  if (authData.length < 37 || authData.slice(0,32).some((byte,index) => byte !== expectedRpHash[index]) || !(authData[32] & 0x04)) {
    throw new Error("لم يؤكد الجهاز تحقق المستخدم.");
  }
  const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", credential.response.clientDataJSON));
  const signed = new Uint8Array(authData.length + clientDataHash.length);
  signed.set(authData);
  signed.set(clientDataHash, authData.length);
  const key = await crypto.subtle.importKey("spki", base64UrlToBytes(saved.publicKey), {name:"ECDSA",namedCurve:"P-256"}, false, ["verify"]);
  const valid = await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"}, key, derEcdsaToRaw(credential.response.signature), signed);
  if (!valid) throw new Error("تعذر التحقق من توقيع مصادقة الجهاز.");
  return true;
}
function completeAppUnlock() {
  appLockPinInput.value = "";
  appLockFeedback.textContent = "";
  appLockOverlay.hidden = true;
  localStorage.removeItem(APP_LOCK_BACKGROUND_KEY);
}
async function unlockApp() {
  if (!localStorage.getItem(APP_PIN_KEY)) { appLockOverlay.hidden = true; return true; }
  const entered = appLockPinInput.value.trim();
  if (!/^\d{6}$/.test(entered)) { appLockFeedback.textContent = "أدخل رمز PIN الاحتياطي المكون من 6 أرقام."; return false; }
  const saved = JSON.parse(localStorage.getItem(APP_PIN_KEY) || "null");
  const hash = await digestAppPin(entered, saved.salt);
  if (hash !== saved.hash) { appLockFeedback.textContent = "الرمز غير صحيح."; appLockPinInput.value = ""; appLockPinInput.focus(); return false; }
  completeAppUnlock();
  return true;
}
async function unlockWithDevice() {
  appLockDeviceButton.disabled = true;
  try {
    await verifyDeviceUnlock();
    localStorage.removeItem(APP_PIN_KEY);
    completeAppUnlock();
  } catch (error) {
    appLockFeedback.textContent = error?.name === "NotAllowedError" ? "لم تكتمل مصادقة الجهاز. حاول مجددًا." : (error?.message || "تعذر فتح مرسال بمصادقة الجهاز. حاول مجددًا.");
  } finally {
    appLockDeviceButton.disabled = false;
  }
}
function lockAppIfRequired(force = false) {
  if (!isAppLockEnabled()) return;
  const backgroundAt = Number(localStorage.getItem(APP_LOCK_BACKGROUND_KEY) || "0");
  const shouldLock = force || !backgroundAt || Date.now() - backgroundAt >= getAppLockDelay();
  if (shouldLock) {
    appLockOverlay.hidden = false;
    const deviceMode = getAppLockMethod() === "device";
    appLockDeviceButton.hidden = !deviceMode;
    appLockUsePinButton.hidden = true;
    appLockPinInput.hidden = deviceMode;
    if (appLockPinInput.previousElementSibling) appLockPinInput.previousElementSibling.hidden = deviceMode;
    appLockSubmit.hidden = deviceMode;
    if (document.visibilityState !== "hidden") {
      if (deviceMode) appLockDeviceButton.focus();
      else appLockPinInput?.focus();
    }
  }
}
registerDeviceUnlockButton?.addEventListener("click", () => void registerDeviceUnlock());
removeAppPinButton?.addEventListener("click", removeAppPin);
appLockSubmit?.addEventListener("click", () => void unlockApp());
appLockDeviceButton?.addEventListener("click", () => void unlockWithDevice());
appLockUsePinButton?.addEventListener("click", () => {
  appLockDeviceButton.hidden = true;
  appLockUsePinButton.hidden = true;
  appLockPinInput.hidden = false;
  appLockSubmit.hidden = false;
  appLockPinInput.focus();
});
appLockPinInput?.addEventListener("keydown", event => { if (event.key === "Enter") void unlockApp(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && isAppLockEnabled()) {
    localStorage.setItem(APP_LOCK_BACKGROUND_KEY, String(Date.now()));
    if (getAppLockDelay() === 0) appLockOverlay.hidden = true;
  } else if (document.visibilityState === "visible") {
    lockAppIfRequired(false);
  }
});
window.addEventListener("pageshow", () => {
  if (isAppLockEnabled() && currentUser) lockAppIfRequired(false);
});
void refreshAppLockMethodOptions();
// All session-dependent UI and handlers are now initialized. Process the earliest
// captured auth event immediately; future auth events go straight to the queue.
authHandlingReady = true;
if (pendingAuthState) {
  const firstAuthState = pendingAuthState;
  pendingAuthState = null;
  void queueSessionHandling(firstAuthState.session, firstAuthState.event);
}

// Do not block application startup on getSession(). Supabase emits INITIAL_SESSION
// through onAuthStateChange after restoring persisted auth state.
window.__mersalAuthWatchdog = window.setTimeout(() => {
  if (currentUser) return;
  showLoggedOut("تأخر استعادة جلسة الدخول تلقائيًا. يمكنك إعادة المحاولة أو تسجيل الدخول باستخدام Google.");
}, 12000);
const params = getCallbackParams();
if (params.has("error") || params.has("error_code")) {
  announce("فشل تسجيل الدخول: " + (params.get("error_description") || params.get("error_code") || params.get("error") || "رفض Google الطلب"), "error");
}

const profileForm=document.querySelector("#settings-form");
const profileBack=document.querySelector("#back-profile-settings");
const photoSection=profileForm.querySelector(".profile-photo-editor");
const aboutSection=profileForm.querySelector(".account-about-section");
const photoEditor=document.createElement("section");photoEditor.className="settings-section";photoEditor.hidden=true;photoEditor.append(photoSection);
const aboutEditor=document.createElement("form");aboutEditor.className="profile-settings-form";aboutEditor.hidden=true;aboutEditor.append(aboutSection);
const aboutSave=document.createElement("button");aboutSave.id="save-profile-about";aboutSave.type="submit";aboutSave.className="primary-button";aboutSave.textContent="حفظ النبذة";aboutEditor.append(aboutSave);
profileForm.after(photoEditor,aboutEditor);
const photoEntry=document.createElement("button"),aboutEntry=document.createElement("button"),linksEntry=document.createElement("button");
for(const [button,label] of [[photoEntry,"الصورة الشخصية"],[aboutEntry,"النبذة"],[linksEntry,"روابطي"]]){button.type="button";button.className="settings-menu-button";button.textContent=label;}
profileForm.before(photoEntry,aboutEntry,linksEntry);
aboutEditor.addEventListener("submit",async e=>{e.preventDefault();if(!currentUser)return;profileAboutSaveInProgress=true;updateProfileSaveButton();try{const owner=currentUser.id;const about=settingsAboutInput.value.trim();if(about.length>200){announce("النبذة يجب ألا تتجاوز 200 حرفًا.","error");return;}const {error}=await supabase.from("profiles").update({about,updated_at:new Date().toISOString()}).eq("id",owner);if(error)throw error;if(owner!==currentUser?.id)return;profileSavedAbout=about;await Promise.allSettled([loadPeople(),loadConversations()]);announce("تم حفظ النبذة.","success");}catch(error){announce("تعذر حفظ النبذة: "+(error.message||"حاول مرة أخرى."),"error");}finally{profileAboutSaveInProgress=false;updateProfileSaveButton();}});
const nameLabel=profileForm.querySelector('label[for="settings-display-name"]');
const nameField=document.createElement("div");nameField.className="profile-settings-form";nameLabel.before(nameField);nameField.append(nameLabel,displayNameInput);
const nameSave=document.createElement("button");nameSave.id="save-profile-name";nameSave.type="button";nameSave.className="primary-button";nameSave.textContent="حفظ الاسم";nameField.append(nameSave);
const usernameForm=document.createElement("form");usernameForm.className="profile-settings-form";
usernameForm.innerHTML='<label for="mersal-username">اسم المستخدم</label><input id="mersal-username" name="username" type="text" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false" dir="ltr" aria-describedby="mersal-username-help"><p id="mersal-username-help" class="settings-help">من 3 إلى 30 حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية. اتركه فارغًا لإزالته.</p><button type="submit" class="primary-button">حفظ اسم المستخدم</button>';
const nameEntry=document.createElement("button"),usernameEntry=document.createElement("button");
for(const [button,label] of [[nameEntry,"الاسم"],[usernameEntry,"اسم المستخدم"]]){button.type="button";button.className="settings-menu-button";button.textContent=label;}
profileForm.before(nameEntry,usernameEntry,usernameForm);
let profileEditor=null;
function showProfileEditor(editor){
 profileEditor=editor;
 const linksEditor=document.querySelector("#profile-links-editor"); if(linksEditor)linksEditor.hidden=editor!=="links";nameEntry.hidden=usernameEntry.hidden=photoEntry.hidden=aboutEntry.hidden=linksEntry.hidden=!!editor;
 photoEditor.hidden=editor!=="photo";aboutEditor.hidden=editor!=="about";
 photoSection.hidden=editor!=="photo";aboutSection.hidden=editor!=="about";
 usernameForm.hidden=editor!=="username";nameField.hidden=editor!=="name";
 for(const child of profileForm.children)if(child!==nameField)child.hidden=!!editor;
 profileForm.hidden=editor==="username"||editor==="links";
 displayNameInput.required=editor==="name";
 if(editor==="photo")chooseProfilePhotoButton.focus();else if(editor==="about")settingsAboutInput.focus();else if(editor==="name")displayNameInput.focus();else if(editor==="username"){usernameInput.disabled=true;usernameSave.disabled=true;void loadOwnUsername().then(()=>usernameInput.focus());}
 else if(editor==="links")linksEntry.focus();else nameEntry.focus();
}
showProfileEditor(null);
nameEntry.addEventListener("click",()=>showProfileEditor("name"));
photoEntry.addEventListener("click",()=>showProfileEditor("photo"));
aboutEntry.addEventListener("click",()=>showProfileEditor("about"));
usernameEntry.addEventListener("click",()=>showProfileEditor("username"));
linksEntry.addEventListener("click",()=>{showProfileEditor("links");void renderOwnProfileLinks().catch(error=>announce("تعذر تحميل الروابط: "+error.message,"error"));});
nameSave.addEventListener("click",()=>{if(displayNameInput.reportValidity())settingsForm.requestSubmit();});
profileBack.addEventListener("click",e=>{if(profileEditor){e.stopImmediatePropagation();profileSettingsView.hidden=false;settingsHome.hidden=true;showProfileEditor(null);}},true);
document.querySelector("#open-profile-settings").addEventListener("click",()=>{if(!profileEditor)nameEntry.focus();});
const usernameInput=usernameForm.elements.username,usernameSave=usernameForm.querySelector("button");
let usernameSaved="",usernameOwner=null;
async function loadOwnUsername(){
 const owner=currentUser?.id;if(!owner)return;usernameOwner=owner;
 const {data,error}=await supabase.from("usernames").select("username").eq("user_id",owner).maybeSingle();
 if(owner!==currentUser?.id||usernameOwner!==owner)return;
 if(error){usernameInput.disabled=true;usernameSave.disabled=true;return;}
 usernameSaved=data?.username||"";usernameInput.value=usernameSaved;usernameInput.disabled=false;usernameSave.disabled=false;
}
usernameInput.addEventListener("input",()=>{usernameInput.value=usernameInput.value.toLowerCase();});
usernameForm.addEventListener("submit",async e=>{
 e.preventDefault();const owner=currentUser?.id;if(!owner)return;
 const value=usernameInput.value.trim().toLowerCase().replace(/^@/,"");
 if(value&&!/^[a-z0-9_]{3,30}$/.test(value)){announce("اسم المستخدم غير صالح.","error");return;}
 if(value===usernameSaved){announce("لم يتغير اسم المستخدم.");return;}
 usernameSave.disabled=true;
 try{
  const result=value?await supabase.from("usernames").upsert({user_id:owner,username:value},{onConflict:"user_id"}):await supabase.from("usernames").delete().eq("user_id",owner);
  if(result.error)throw result.error;if(owner!==currentUser?.id)return;
  usernameSaved=value;usernameInput.value=value;people=people.filter(p=>!p.username);announce(value?"تم حفظ اسم المستخدم.":"تمت إزالة اسم المستخدم.");
 }catch(error){announce(error?.code==="23505"?"اسم المستخدم محجوز، اختر اسمًا آخر.":"تعذر حفظ اسم المستخدم. حاول مرة أخرى.","error");}
 finally{if(owner===currentUser?.id)usernameSave.disabled=false;}
});

