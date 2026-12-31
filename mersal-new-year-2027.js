(() => {
  const START = Date.parse("2027-01-01T00:00:00+03:00");
  const END = Date.parse("2027-01-02T00:00:00+03:00");
  const language = (() => { try { return localStorage.getItem("mersal-language") === "en" ? "en" : "ar"; } catch { return "ar"; } })();
  const words = language === "en"
    ? {trigger:"2027 greeting",label:"Mersal New Year greeting",heading:"Happy New Year 2027",lines:["As 2027 begins, I wish you a year filled with hope, joy, and success.","May the days ahead bring you beautiful new beginnings and the warmest wishes.","Thank you for being part of the Mersal family."],signature:"Fahed Alzereeni",close:"Close greeting"}
    : {trigger:"تهنئة 2027",label:"تهنئة مرسال بالعام الجديد",heading:"كل عام وأنتم بخير",lines:["مع بداية عام 2027، أتمنى لكم سنة مليئة بالأمل والفرح والنجاح،","وأن تحمل لكم أيامها القادمة أجمل البدايات وأطيب الأمنيات.","شكراً لكونكم جزءاً من عائلة مرسال."],signature:"فهد الزرعيني",close:"إغلاق التهنئة"};
  if (Date.now() < START || Date.now() >= END) return;
  const mount = () => {
    const notifications = document.getElementById("notifications-toggle");
    if (!notifications || document.getElementById("mersal-new-year-2027-trigger")) return;
    const style = document.createElement("style");
    style.id = "mersal-new-year-2027-style";
    style.textContent = `
      #mersal-new-year-2027-trigger{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:46px;margin:0 8px;padding:9px 14px;border:1px solid #c9a653;border-radius:14px;background:linear-gradient(135deg,#fff5d7,#e8c875);color:#24352b;font:800 14px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial,sans-serif;cursor:pointer}
      #mersal-new-year-2027-trigger:focus-visible,#mersal-new-year-2027-close:focus-visible{outline:3px solid #1686ff;outline-offset:3px}
      #mersal-new-year-2027{position:fixed;inset:0;z-index:20000;display:grid;place-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));background:rgba(2,13,11,.86);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
      #mersal-new-year-2027 .ny-card{position:relative;width:min(100%,560px);max-height:100%;display:flex;flex-direction:column;align-items:center;gap:12px;overflow:auto;padding:14px;border:1px solid rgba(226,194,123,.48);border-radius:26px;background:linear-gradient(145deg,#082b23,#031a16);box-shadow:0 28px 90px rgba(0,0,0,.48)}
      #mersal-new-year-2027 img{display:block;width:100%;height:auto;max-height:calc(100dvh - 130px);object-fit:contain;border-radius:18px}
      #mersal-new-year-2027 .ny-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:normal!important;border:0!important}
      #mersal-new-year-2027-close{width:100%;min-height:50px;border:1px solid #d9b66b;border-radius:15px;background:linear-gradient(135deg,#e9c878,#b78a3d);color:#14251d;font:800 16px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial,sans-serif}
      @media(max-width:480px){#mersal-new-year-2027-trigger{margin:6px 0;width:100%}}
    `;
    document.head.append(style);
    const trigger = document.createElement("button");
    trigger.id = "mersal-new-year-2027-trigger";
    trigger.type = "button";
    trigger.textContent = "✦ " + words.trigger;
    trigger.setAttribute("aria-haspopup","dialog");
    trigger.setAttribute("aria-label",words.label);
    notifications.insertAdjacentElement("afterend",trigger);
    const closeDialog = () => {
      document.getElementById("mersal-new-year-2027")?.remove();
      document.body.style.overflow = "";
      trigger.focus({preventScroll:true});
    };
    const openDialog = () => {
      if (document.getElementById("mersal-new-year-2027")) return;
      const overlay = document.createElement("div");
      overlay.id = "mersal-new-year-2027";
      overlay.setAttribute("role","dialog");
      overlay.setAttribute("aria-modal","true");
      overlay.setAttribute("aria-label",words.label);
      const card = document.createElement("div");
      card.className = "ny-card";
      const image = document.createElement("img");
      image.src = "/mersal-new-year-2027.svg";
      image.alt = "";
      image.width = 1000;
      image.height = 1000;
      const transcript = document.createElement("div");
      transcript.className = "ny-sr-only";
      transcript.lang = language;
      transcript.dir = language === "en" ? "ltr" : "rtl";
      const heading = document.createElement("h2");
      heading.textContent = words.heading;
      transcript.append(heading);
      for (const line of words.lines) {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        transcript.append(paragraph);
      }
      const signature = document.createElement("p");
      signature.textContent = words.signature;
      transcript.append(signature);
      const close = document.createElement("button");
      close.id = "mersal-new-year-2027-close";
      close.type = "button";
      close.textContent = words.close;
      close.addEventListener("click",closeDialog);
      overlay.addEventListener("click",event => { if(event.target === overlay) closeDialog(); });
      overlay.addEventListener("keydown",event => {
        if(event.key === "Escape"){event.preventDefault();closeDialog();}
        if(event.key === "Tab"){event.preventDefault();close.focus();}
      });
      card.append(image,transcript,close);
      overlay.append(card);
      document.body.append(overlay);
      document.body.style.overflow = "hidden";
      close.focus({preventScroll:true});
    };
    trigger.addEventListener("click",openDialog);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount,{once:true});
  else mount();
})();