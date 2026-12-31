(() => {
  const START = Date.parse("2027-01-01T00:00:00+03:00");
  const END = Date.parse("2027-01-02T00:00:00+03:00");
  if (Date.now() < START || Date.now() >= END) return;
  const language = (() => { try { return localStorage.getItem("mersal-language") === "en" ? "en" : "ar"; } catch { return "ar"; } })();
  const words = language === "en"
    ? {heading:"Happy New Year 2027",first:"As 2027 begins, I wish you a year filled with hope, joy, and success.",second:"May the days ahead bring you beautiful new beginnings and the warmest wishes.",thanks:"Thank you for being part of the Mersal family.",signature:"Fahed Alzereeni",countdown:"This greeting ends in",hours:"hours",minutes:"minutes",seconds:"seconds"}
    : {heading:"كل عام وأنتم بخير",first:"مع بداية عام 2027، أتمنى لكم سنة مليئة بالأمل والفرح والنجاح.",second:"وأن تحمل لكم أيامها القادمة أجمل البدايات وأطيب الأمنيات.",thanks:"شكراً لكونكم جزءاً من عائلة مرسال.",signature:"فهد الزرعيني",countdown:"تنتهي التهنئة بعد",hours:"ساعة",minutes:"دقيقة",seconds:"ثانية"};
  const mount = () => {
    const notifications = document.getElementById("notifications-toggle");
    const host = notifications?.closest(".notifications-section");
    if (!host || document.getElementById("mersal-new-year-2027-card")) return;
    const style = document.createElement("style");
    style.id = "mersal-new-year-2027-style";
    style.textContent = `
      #mersal-new-year-2027-card{display:block;width:100%;margin:12px 0 16px;padding:18px 16px;border:1px solid rgba(194,157,77,.58);border-radius:20px;background:radial-gradient(ellipse at 90% 0%,rgba(220,183,105,.22),transparent 52%),linear-gradient(145deg,#0b382d,#06231d 72%,#031a16);color:#fff8e8;box-shadow:0 12px 30px rgba(3,30,24,.18);text-align:start;direction:inherit}
      #mersal-new-year-2027-card .ny-ornament{display:block;margin-bottom:7px;color:#e8c77e;font-size:13px;font-weight:800;letter-spacing:.08em}
      #mersal-new-year-2027-card h2{margin:0 0 11px;color:#f5d98e;font-size:clamp(19px,4vw,23px);font-weight:850;line-height:1.35}
      #mersal-new-year-2027-card p{margin:7px 0;color:#fff8e8;font-size:14px;line-height:1.75}
      #mersal-new-year-2027-card .ny-thanks{color:#f0d99e;font-weight:700}
      #mersal-new-year-2027-card .ny-countdown{margin-top:14px;padding:12px 10px;border:1px solid rgba(231,201,133,.3);border-radius:14px;background:rgba(255,255,255,.055)}
      #mersal-new-year-2027-card .ny-countdown-label{margin:0 0 9px;color:#f0d99e;font-size:13px;font-weight:750;text-align:center}
      #mersal-new-year-2027-card .ny-countdown-units{display:flex;justify-content:center;align-items:center;gap:8px}
      #mersal-new-year-2027-card .ny-time-unit{min-width:0;flex:1;text-align:center}
      #mersal-new-year-2027-card .ny-time-value{display:block;color:#f5d98e;font-size:clamp(21px,5vw,29px);font-weight:850;font-variant-numeric:tabular-nums;line-height:1.2}
      #mersal-new-year-2027-card .ny-time-name{display:block;margin-top:3px;color:#fff8e8;font-size:11px}
      #mersal-new-year-2027-card .ny-separator{color:#e8c77e;font-weight:800}
      #mersal-new-year-2027-card .ny-signature{margin-top:12px;padding-top:10px;border-top:1px solid rgba(231,201,133,.3);color:#e8c77e;font-size:14px;font-weight:850}
      @media(min-width:700px){#mersal-new-year-2027-card{padding:20px}}
    `;
    document.head.append(style);
    const card = document.createElement("section");
    card.id = "mersal-new-year-2027-card";
    card.lang = language;
    card.dir = language === "en" ? "ltr" : "rtl";
    const ornament = document.createElement("span");
    ornament.className = "ny-ornament";
    ornament.textContent = "✦ 2027 ✦";
    ornament.setAttribute("aria-hidden","true");
    const message = document.createElement("div");
    message.className = "ny-message";
    message.setAttribute("role","text");
    message.setAttribute("aria-label",[words.heading,words.first,words.second,words.thanks,words.signature].join(" "));
    const heading = document.createElement("h2");
    heading.textContent = words.heading;
    heading.setAttribute("aria-hidden","true");
    message.append(heading);
    for (const value of [words.first,words.second,words.thanks]) {
      const p = document.createElement("p");
      p.textContent = value;
      p.setAttribute("aria-hidden","true");
      if (value === words.thanks) p.className = "ny-thanks";
      message.append(p);
    }
    card.append(ornament,message);
    const countdown = document.createElement("div");
    countdown.className = "ny-countdown";
    countdown.setAttribute("role","text");
    countdown.setAttribute("aria-label",words.countdown);
    const countdownLabel = document.createElement("p");
    countdownLabel.className = "ny-countdown-label";
    countdownLabel.textContent = words.countdown;
    const units = document.createElement("div");
    units.className = "ny-countdown-units";
    const makeUnit = (name) => { const wrap=document.createElement("div"); wrap.className="ny-time-unit"; const value=document.createElement("span"); value.className="ny-time-value"; const label=document.createElement("span"); label.className="ny-time-name"; label.textContent=name; wrap.append(value,label); return {wrap,value}; };
    const hh=makeUnit(words.hours), mm=makeUnit(words.minutes), ss=makeUnit(words.seconds);
    for (const [unit,index] of [[hh,0],[mm,1],[ss,2]]) { if(index) { const sep=document.createElement("span"); sep.className="ny-separator"; sep.textContent=":"; units.append(sep); } units.append(unit.wrap); }
    countdownLabel.setAttribute("aria-hidden","true");
    units.setAttribute("aria-hidden","true");
    countdown.append(countdownLabel,units);
    const updateCountdown = () => { const remaining=Math.max(0,END-Date.now()); const total=Math.floor(remaining/1000); const h=String(Math.floor(total/3600)).padStart(2,"0"), m=String(Math.floor((total%3600)/60)).padStart(2,"0"), sec=String(total%60).padStart(2,"0"); hh.value.textContent=h; mm.value.textContent=m; ss.value.textContent=sec; countdown.setAttribute("aria-label", language==="en" ? `${words.countdown} ${h} ${words.hours}, ${m} ${words.minutes}, ${sec} ${words.seconds}` : `${words.countdown} ${h} ساعة و${m} دقيقة و${sec} ثانية`); if(remaining<=0){clearInterval(timer);card.remove();} };
    updateCountdown();
    const timer=setInterval(updateCountdown,1000);
    card.append(countdown);
    const signature = document.createElement("p");
    signature.className = "ny-signature";
    signature.textContent = words.signature;
    signature.setAttribute("aria-hidden","true");
    card.append(signature);
    const panel = document.getElementById("notifications-panel");
    if (panel) host.insertBefore(card,panel);
    else host.append(card);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount,{once:true});
  else mount();
})();