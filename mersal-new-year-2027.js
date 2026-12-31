(() => {
  const START = Date.parse("2027-01-01T00:00:00+03:00");
  const END = Date.parse("2027-01-02T00:00:00+03:00");
  const SEEN_KEY = "mersal-new-year-2027-dismissed";
  const language = (() => { try { return localStorage.getItem("mersal-language") === "en" ? "en" : "ar"; } catch { return "ar"; } })();
  const words = language === "en"
    ? { alt:"Mersal New Year 2027 greeting from Fahed Alzereeni", continue:"Continue to Mersal", label:"Mersal New Year greeting" }
    : { alt:"تهنئة مرسال بالعام الجديد 2027 من فهد الزرعيني", continue:"متابعة إلى مرسال", label:"تهنئة مرسال بالعام الجديد" };
  const now = Date.now();
  if (now < START || now >= END) return;
  try { if (localStorage.getItem(SEEN_KEY) === "1") return; } catch {}
  const style = document.createElement("style");
  style.textContent = `
    #mersal-new-year-2027{position:fixed;inset:0;z-index:20000;display:grid;place-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));background:rgba(2,13,11,.88);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
    #mersal-new-year-2027 .ny-card{width:min(100%,560px);max-height:100%;display:flex;flex-direction:column;align-items:center;gap:12px;overflow:auto;padding:12px;border:1px solid rgba(226,194,123,.38);border-radius:26px;background:linear-gradient(145deg,#082b23,#031a16);box-shadow:0 28px 90px rgba(0,0,0,.48)}
    #mersal-new-year-2027 img{display:block;width:100%;height:auto;max-height:calc(100dvh - 112px);object-fit:contain;border-radius:18px}
    #mersal-new-year-2027 button{width:100%;min-height:54px;border:1px solid #d9b66b;border-radius:16px;background:linear-gradient(135deg,#e9c878,#b78a3d);color:#14251d;font:800 17px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial,sans-serif}
    #mersal-new-year-2027 button:focus-visible{outline:3px solid #fff;outline-offset:4px}
    @media(min-width:600px){#mersal-new-year-2027 .ny-card{padding:16px}#mersal-new-year-2027 img{max-height:calc(100dvh - 126px)}}
    @media(prefers-reduced-motion:no-preference){#mersal-new-year-2027 .ny-card{animation:mersalNyEnter .35s ease-out}@keyframes mersalNyEnter{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}}
  `;
  document.head.append(style);
  const overlay = document.createElement("div");
  overlay.id = "mersal-new-year-2027";
  overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-modal","true");
  overlay.setAttribute("aria-label",words.label);
  const card = document.createElement("div");
  card.className = "ny-card";
  const image = document.createElement("img");
  image.src = "/mersal-new-year-2027.svg";
  image.alt = words.alt;
  image.width = 1000;
  image.height = 1000;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = words.continue;
  const close = () => {
    try { localStorage.setItem(SEEN_KEY,"1"); } catch {}
    overlay.remove();
    style.remove();
    document.body.style.overflow = "";
  };
  button.addEventListener("click",close);
  overlay.addEventListener("keydown",event => {
    if(event.key === "Escape"){event.preventDefault();close();}
    if(event.key === "Tab"){event.preventDefault();button.focus();}
  });
  card.append(image,button);
  overlay.append(card);
  const mount = () => {
    document.body.append(overlay);
    document.body.style.overflow = "hidden";
    button.focus({preventScroll:true});
  };
  if(document.body) mount();
  else document.addEventListener("DOMContentLoaded",mount,{once:true});
})();