const $ = (selector) => document.querySelector(selector);

export function initDrivingGame({ supabase, getCurrentUser, announce }) {
  const modePicker = $("#driving-game-mode-picker");
  const session = $("#driving-game-session");
  const status = $("#driving-game-status");
  const speedOutput = $("#driving-game-speed");
  const gearOutput = $("#driving-game-gear");
  const countOutput = $("#driving-game-player-count");
  const canvas = $("#driving-game-road");
  const sceneText = $("#driving-game-accessible-scene");
  const context = canvas?.getContext("2d");
  const playerList = $("#driving-game-player-list");
  const onlinePlayersPanel = $("#driving-game-online-players");
  const invitePanel = $("#driving-game-invite");
  const inviteText = $("#driving-game-invite-text");
  const accelerateButton = $("#driving-game-accelerate");

  let mode = null;
  let channel = null;
  let animationFrame = 0;
  let broadcastTimer = 0;
  let speed = 0;
  let lane = 0;
  let throttle = false;
  let gear = 1;
  let players = new Map();
  let currentInvite = null;
  let lastSceneAnnouncement = "";
  let stopped = true;

  // AI-generated CC0 engine audio. The first prototype streams these clips;
  // local offline caching will be added once the audio assets are bundled.
  const engineLoop = new Audio("https://sfxmint.com/dl/mechanical-engine-87.mp3");
  const engineStart = new Audio("https://sfxmint.com/dl/car-engine-start-03.mp3");
  const engineRev = new Audio("https://sfxmint.com/dl/mechanical-engine-91.mp3");
  const gearShiftSound = new Audio("https://sfxmint.com/dl/car-acceleration-01.mp3");
  const brakeSound = new Audio("https://sfxmint.com/dl/car-slowing-to-a-stop-01.mp3");
  const tyreSound = new Audio("https://sfxmint.com/dl/mechanical-tire-screech-02.mp3");
  engineLoop.loop = true;
  engineLoop.preload = "auto";
  engineStart.preload = "auto";
  engineRev.preload = "auto";
  gearShiftSound.preload = "auto";
  brakeSound.preload = "auto";
  tyreSound.preload = "auto";
  gearShiftSound.volume = 0.32;
  brakeSound.volume = 0.42;
  tyreSound.volume = 0.34;
  engineLoop.volume = 0.28;
  engineStart.volume = 0.65;
  engineRev.volume = 0.45;
  let audioEnabled = true;
  let audioReady = false;
  let lastThrottleForAudio = false;
  const soundToggle = document.createElement("button");
  soundToggle.type = "button";
  soundToggle.className = "quiet-button";
  soundToggle.textContent = document.documentElement.lang === "en" ? "Mute engine sounds" : "كتم أصوات المحرك";
  soundToggle.setAttribute("aria-pressed", "true");
  soundToggle.addEventListener("click", () => {
    audioEnabled = !audioEnabled;
    soundToggle.textContent = audioEnabled
      ? (document.documentElement.lang === "en" ? "Mute engine sounds" : "كتم أصوات المحرك")
      : (document.documentElement.lang === "en" ? "Enable engine sounds" : "تشغيل أصوات المحرك");
    soundToggle.setAttribute("aria-pressed", String(audioEnabled));
    if (!audioEnabled) {
      engineLoop.pause();
      engineStart.pause();
      engineRev.pause();
      gearShiftSound.pause();
      brakeSound.pause();
      tyreSound.pause();
    } else if (!stopped) {
      audioReady = true;
      void engineLoop.play().catch(() => {});
    }
  });
  if (session) session.insertBefore(soundToggle, session.firstChild);

  function startEngineAudio() {
    if (!audioEnabled || stopped) return;
    audioReady = true;
    engineStart.currentTime = 0;
    engineStart.onended = () => {
      if (!stopped && audioEnabled) void engineLoop.play().catch(() => {});
    };
    void engineStart.play().catch(() => {
      // Some browsers block remote media; the game remains playable silently.
    });
  }

  function updateEngineAudio() {
    if (!audioReady || !audioEnabled) return;
    engineLoop.playbackRate = Math.min(1.65, 0.78 + speed / 260 + (throttle ? 0.12 : 0));
    engineLoop.volume = Math.min(0.48, 0.22 + speed / 850);
    if (throttle && !lastThrottleForAudio) {
      engineRev.currentTime = 0;
      engineRev.playbackRate = Math.min(1.35, 0.9 + speed / 500);
      void engineRev.play().catch(() => {});
    }
    lastThrottleForAudio = throttle;
  }

  function stopEngineAudio() {
    for (const audio of [engineLoop, engineStart, engineRev, gearShiftSound, brakeSound, tyreSound]) {
      audio.pause();
      try { audio.currentTime = 0; } catch {}
    }
    audioReady = false;
    lastThrottleForAudio = false;
  }
  let lastBroadcastAt = 0;
  const localId = () => getCurrentUser()?.id || null;
  const isEnglish = () => document.documentElement.lang === "en";
  const say = (ar, en) => isEnglish() ? en : ar;
  const nameFor = (user) => {
    const metadata = user?.user_metadata || {};
    return String(metadata.display_name || metadata.full_name || metadata.name || "").trim().slice(0, 40) || say("سائق مرسال", "Mersal driver");
  };

  function setStatus(ar, en = ar) {
    if (status) status.textContent = say(ar, en);
  }

  function drawRoad() {
    if (!context || !canvas) return;
    const w = canvas.width, h = canvas.height;
    context.clearRect(0, 0, w, h);
    const sky = context.createLinearGradient(0, 0, 0, h * .58);
    sky.addColorStop(0, "#75b9d5");
    sky.addColorStop(1, "#d9e8df");
    context.fillStyle = sky;
    context.fillRect(0, 0, w, h);
    context.fillStyle = "#7da56b";
    context.fillRect(0, h * .55, w, h * .45);
    context.fillStyle = "#4b5057";
    context.beginPath();
    context.moveTo(w * .37, h * .36);
    context.lineTo(w * .63, h * .36);
    context.lineTo(w * .92, h);
    context.lineTo(w * .08, h);
    context.closePath();
    context.fill();
    context.strokeStyle = "#f6f1d4";
    context.lineWidth = 8;
    context.setLineDash([30, 24]);
    context.beginPath();
    context.moveTo(w * .5, h * .38);
    context.lineTo(w * .5, h);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = "#fff";
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(w * .39, h * .37);
    context.lineTo(w * .1, h);
    context.moveTo(w * .61, h * .37);
    context.lineTo(w * .9, h);
    context.stroke();
    const drawCar = (x, y, color, scale = 1) => {
      const carW = 42 * scale, carH = 74 * scale;
      context.fillStyle = "rgba(0,0,0,.25)";
      context.fillRect(x - carW / 2 + 4, y - carH / 2 + 5, carW, carH);
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(x - carW / 2, y - carH / 2, carW, carH, 9 * scale);
      context.fill();
      context.fillStyle = "#d7e7ef";
      context.fillRect(x - carW * .31, y - carH * .25, carW * .62, carH * .25);
      context.fillStyle = "#ffefb1";
      context.fillRect(x - carW * .38, y + carH * .34, carW * .2, 5 * scale);
      context.fillRect(x + carW * .18, y + carH * .34, carW * .2, 5 * scale);
    };
    for (const other of players.values()) {
      if (other.user_id === localId()) continue;
      const px = w * (.5 + Math.max(-.8, Math.min(.8, Number(other.lane) || 0)) * .28);
      drawCar(px, h * (.48 + ((Number(other.speed) || 0) % 70) / 210), "#d35c52", .72);
    }
    drawCar(w * (.5 + lane * .28), h * .79, "#1f6fd0", 1.18);
  }

  function renderPlayers() {
    if (!playerList) return;
    const others = [...players.values()].filter(player => player.user_id !== localId());
    countOutput.textContent = String(others.length + 1);
    playerList.replaceChildren();
    for (const player of others) {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = player.display_name || say("سائق", "Driver");
      const invite = document.createElement("button");
      invite.type = "button";
      invite.className = "quiet-button";
      invite.textContent = say("دعوة للقيادة", "Invite to drive");
      invite.setAttribute("aria-label", say("دعوة " + label.textContent + " للقيادة", "Invite " + label.textContent + " to drive"));
      invite.addEventListener("click", () => sendInvite(player.user_id, label.textContent));
      item.append(label, invite);
      playerList.append(item);
    }
    const scene = others.length
      ? say("يوجد " + others.length + " سائقين آخرين في العالم معك.", others.length + " other drivers are in the world with you.")
      : say("أنت أول سائق في العالم الآن.", "You are the first driver in the world right now.");
    if (scene !== lastSceneAnnouncement) {
      sceneText.textContent = scene;
      lastSceneAnnouncement = scene;
    }
    drawRoad();
  }

  function updateDashboard() {
    speedOutput.textContent = String(Math.round(speed));
    const nextGear = speed < 25 ? 1 : speed < 55 ? 2 : speed < 95 ? 3 : speed < 145 ? 4 : 5;
    if (nextGear !== gear && audioReady && audioEnabled && speed > 8) {
      gearShiftSound.currentTime = 0;
      void gearShiftSound.play().catch(() => {});
    }
    gear = nextGear;
    gearOutput.textContent = String(gear);
    updateEngineAudio();
  }

  function frame(now) {
    if (stopped) return;
    const delta = Math.min(.05, Math.max(.001, (now - (frame.last || now)) / 1000));
    frame.last = now;
    if (braking) speed = Math.max(0, speed - 42 * delta);
    else if (throttle) speed = Math.min(220, speed + 24 * delta);
    else speed = Math.max(0, speed - 3.5 * delta);
    updateDashboard();
    drawRoad();
    animationFrame = requestAnimationFrame(frame);
  }

  function moveLane(direction) {
    lane = Math.max(-.8, Math.min(.8, lane + direction * .2));
    drawRoad();
    const directionText = direction < 0 ? say("يسار", "left") : say("يمين", "right");
    setStatus("اتجهت إلى " + directionText + ".", "Moved " + directionText + ".");
  }

  function onPresenceSync() {
    if (!channel) return;
    const state = channel.presenceState();
    players = new Map();
    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        if (entry?.user_id) players.set(entry.user_id, entry);
      }
    }
    renderPlayers();
  }

  async function sendBroadcast(event, payload) {
    if (!channel) return;
    try {
      await channel.send({ type: "broadcast", event, payload });
    } catch (error) {
      console.warn("Driving game broadcast failed:", error);
    }
  }

  async function sendInvite(targetId, targetName) {
    if (!channel || !targetId) return;
    await sendBroadcast("game-invite", {
      target_user_id: targetId,
      sender_user_id: localId(),
      sender_name: nameFor(getCurrentUser()),
      created_at: Date.now()
    });
    setStatus("تم إرسال دعوة إلى " + targetName + ".", "Invitation sent to " + targetName + ".");
  }

  function receiveInvite(payload) {
    if (!payload || payload.target_user_id !== localId()) return;
    currentInvite = payload;
    inviteText.textContent = say(
      (payload.sender_name || "سائق") + " يدعوك للقيادة معه. هل تقبل؟",
      (payload.sender_name || "A driver") + " invited you to drive together. Accept?"
    );
    invitePanel.hidden = false;
    announce(say("وصلتك دعوة للقيادة من " + (payload.sender_name || "سائق") + ".", "You received a driving invitation from " + (payload.sender_name || "a driver") + "."));
  }

  async function startOnline() {
    const user = getCurrentUser();
    if (!user?.id) {
      setStatus("يجب تسجيل الدخول إلى مرسال لاستخدام الأونلاين.", "Sign in to Mersal to use online mode.");
      return;
    }
    mode = "online";
    stopped = false;
    startEngineAudio();
    modePicker.hidden = true;
    session.hidden = false;
    onlinePlayersPanel.hidden = false;
    setStatus("جارٍ الاتصال بعالم القيادة...", "Connecting to the driving world...");
    channel = supabase.channel("mersal-driving-world-v1", {
      config: {
        private: true,
        presence: { key: user.id },
        broadcast: { ack: true, self: false }
      }
    });
    channel
      .on("presence", { event: "sync" }, onPresenceSync)
      .on("broadcast", { event: "car-position" }, ({ payload }) => {
        if (!payload?.user_id || payload.user_id === localId()) return;
        players.set(payload.user_id, payload);
        renderPlayers();
      })
      .on("broadcast", { event: "game-invite" }, ({ payload }) => receiveInvite(payload))
      .on("broadcast", { event: "game-invite-response" }, ({ payload }) => {
        if (payload?.target_user_id !== localId()) return;
        setStatus(payload.accepted
          ? (payload.player_name || "سائق") + " قبل دعوتك."
          : (payload.player_name || "سائق") + " رفض الدعوة.",
          (payload.player_name || "A driver") + (payload.accepted ? " accepted your invitation." : " declined your invitation."));
      })
      .subscribe(async (state) => {
        if (state === "SUBSCRIBED" && channel) {
          await channel.track({
            user_id: user.id,
            display_name: nameFor(user),
            lane,
            speed,
            joined_at: new Date().toISOString()
          });
          setStatus("أنت متصل بعالم القيادة. عدد السائقين يتحدث تلقائيًا.", "You are connected to the driving world. The driver count updates automatically.");
          onPresenceSync();
          animationFrame = requestAnimationFrame(frame);
          broadcastTimer = window.setInterval(() => {
            if (!channel || stopped) return;
            const now = Date.now();
            if (now - lastBroadcastAt < 180) return;
            lastBroadcastAt = now;
            void sendBroadcast("car-position", {
              user_id: user.id,
              display_name: nameFor(user),
              lane,
              speed: Math.round(speed),
              sent_at: now
            });
          }, 200);
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          setStatus("تعذر الاتصال بالعالم. تحقق من الاتصال وحاول مجددًا.", "Could not connect to the world. Check your connection and try again.");
          announce(say("تعذر الاتصال بعالم القيادة.", "Could not connect to the driving world."), "error");
        }
      });
  }

  async function startOffline() {
    mode = "offline";
    stopped = false;
    startEngineAudio();
    modePicker.hidden = true;
    session.hidden = false;
    onlinePlayersPanel.hidden = true;
    countOutput.textContent = "1";
    setStatus("بدأت القيادة أوفلاين. لا تحتاج إلى اتصال بالإنترنت.", "Offline driving started. No internet connection is needed.");
    animationFrame = requestAnimationFrame(frame);
  }

  async function respondInvite(accepted) {
    if (!currentInvite) return;
    await sendBroadcast("game-invite-response", {
      target_user_id: currentInvite.sender_user_id,
      player_name: nameFor(getCurrentUser()),
      accepted
    });
    invitePanel.hidden = true;
    currentInvite = null;
    setStatus(accepted ? "قبلت الدعوة. أنتما الآن في عالم القيادة نفسه." : "رفضت الدعوة.",
      accepted ? "Invitation accepted. You are now in the same driving world." : "Invitation declined.");
  }

  async function exitGame() {
    await stop();
    modePicker.hidden = false;
    session.hidden = true;
    invitePanel.hidden = true;
    setStatus("انتهت جلسة القيادة.", "Driving session ended.");
  }

  async function stop() {
    stopped = true;
    stopEngineAudio();
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (broadcastTimer) clearInterval(broadcastTimer);
    broadcastTimer = 0;
    if (channel) {
      try { await channel.untrack(); } catch {}
      try { await supabase.removeChannel(channel); } catch {}
    }
    channel = null;
    players.clear();
    mode = null;
    speed = 0;
    lane = 0;
    throttle = false;
    braking = false;
    accelerateButton?.setAttribute("aria-pressed", "false");
    brakeButton?.setAttribute("aria-pressed", "false");
    if (speedOutput) speedOutput.textContent = "0";
    if (gearOutput) gearOutput.textContent = "1";
    if (countOutput) countOutput.textContent = "1";
    if (playerList) playerList.replaceChildren();
    if (sceneText) sceneText.textContent = say("أنت على الطريق. لا توجد سيارات قريبة.", "You are on the road. No nearby cars.");
    if (modePicker) modePicker.hidden = false;
    if (session) session.hidden = true;
    if (onlinePlayersPanel) onlinePlayersPanel.hidden = true;
    if (invitePanel) invitePanel.hidden = true;
    currentInvite = null;
    setStatus("اختر وضع القيادة للبدء.", "Choose a driving mode to start.");
    lastSceneAnnouncement = "";
    drawRoad();
  }

  $("#driving-game-offline")?.addEventListener("click", () => void startOffline());
  $("#driving-game-online")?.addEventListener("click", () => void startOnline());
  $("#driving-game-left")?.addEventListener("click", () => moveLane(-1));
  $("#driving-game-right")?.addEventListener("click", () => moveLane(1));
  $("#driving-game-center")?.addEventListener("click", () => { lane = 0; drawRoad(); setStatus("عدت إلى منتصف المسار.", "Returned to the center of the lane."); });
  const brakeButton = $("#driving-game-brake");
  let braking = false;
  function setThrottle(active, announceChange = false) {
    throttle = Boolean(active);
    accelerateButton?.setAttribute("aria-pressed", String(throttle));
    if (announceChange) setStatus(throttle ? "تضغط دواسة الوقود؛ السيارة تتسارع." : "رفعت قدمك عن دواسة الوقود.", throttle ? "Accelerating while pressed." : "Throttle released.");
  }
  function setBraking(active, announceChange = false) {
    const wasBraking = braking;
    braking = Boolean(active);
    if (braking && !wasBraking && audioReady && audioEnabled) {
      const effect = speed >= 75 ? tyreSound : brakeSound;
      effect.currentTime = 0;
      void effect.play().catch(() => {});
    }
    brakeButton?.setAttribute("aria-pressed", String(braking));
    if (announceChange) setStatus(braking ? "الضغط مستمر على الفرامل." : "تم تحرير الفرامل.", braking ? "Braking while pressed." : "Brakes released.");
  }
  function bindHoldControl(button, onStart, onEnd) {
    if (!button) return;
    button.addEventListener("pointerdown", event => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch {}
      onStart(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, () => onEnd(false));
    button.addEventListener("click", event => {
      if (event.detail !== 0) return;
      onStart("toggle");
    });
    button.addEventListener("contextmenu", event => event.preventDefault());
  }
  bindHoldControl(accelerateButton, active => active === "toggle" ? setThrottle(!throttle, true) : setThrottle(active, active), active => setThrottle(active, !active));
  bindHoldControl(brakeButton, active => active === "toggle" ? setBraking(!braking, true) : setBraking(active, active), active => setBraking(active, !active));
  $("#driving-game-exit")?.addEventListener("click", () => void exitGame());
  $("#driving-game-invite-accept")?.addEventListener("click", () => void respondInvite(true));
  $("#driving-game-invite-decline")?.addEventListener("click", () => void respondInvite(false));
  document.addEventListener("keydown", handleKeys);
  document.addEventListener("keyup", handleKeyUp);

  function handleKeyUp(event) {
    if (event.key === "ArrowUp" || event.key === "w" || event.key === "W" || event.key === " ") setThrottle(false);
    if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") setBraking(false);
  }

  function handleKeys(event) {
    if (session.hidden) return;
    if (["ArrowLeft", "a", "A"].includes(event.key)) { event.preventDefault(); moveLane(-1); }
    else if (["ArrowRight", "d", "D"].includes(event.key)) { event.preventDefault(); moveLane(1); }
    else if (event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
      event.preventDefault();
      setThrottle(true);
    } else if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
      event.preventDefault();
      setThrottle(false);
      setBraking(true);
    } else if (event.key === " ") {
      event.preventDefault();
      setThrottle(!throttle, true);
    }
  }

  drawRoad();
  return {
    stop() {
      void stop();
    }
  };
}
