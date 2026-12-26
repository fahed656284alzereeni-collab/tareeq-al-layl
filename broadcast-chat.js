import { supabase } from "./supabase-client.js?v=20261116-auth-bootstrap-v1";

(() => {
  const $ = selector => document.querySelector(selector);
  const listHost = $("#broadcast-lists");
  const panel = $("#broadcast-panel");
  const listsView = $("#broadcast-lists-view");
  const closePanel = $("#close-broadcast-panel");
  const chatView = $("#chat-view");
  const chatEmpty = $("#chat-empty");
  const workspace = $("#workspace");
  const bottomNavigation = $("#bottom-navigation");
  const backButton = $("#back-to-chats");
  const titleButton = $("#chat-partner-accessible");
  const title = $("#chat-partner-name");
  const presence = $("#chat-partner-presence");
  const messages = $("#messages");
  const form = $("#message-form");
  const input = $("#message-input");
  const sendButton = $("#send-button");
  const attachButton = $("#attach-button");
  const calls = [$("#voice-call-button"), $("#video-call-button")].filter(Boolean);
  const status = $("#status");
  if (!listHost || !panel || !chatView || !form || !input || !messages) return;

  let activeList = null;
  let returnButton = null;
  let suspendedSettingsPanel = false;
  let sending = false;

  const english = () => document.documentElement.lang === "en";
  const say = (ar, en = ar) => {
    if (status) status.textContent = english() ? en : ar;
  };
  const safe = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value ?? "";
    return node;
  };
  const formatTime = value => new Date(value).toLocaleTimeString(
    english() ? "en-US" : "ar-JO", { hour: "numeric", minute: "2-digit" }
  );

  function renderMessage(row) {
    const item = safe("li", "message mine", "");
    item.dataset.broadcastMessageId = row.id;
    item.append(safe("p", "message-body", row.body));
    const footer = safe("div", "message-footer", "");
    footer.append(safe("time", "message-time", formatTime(row.created_at)));
    const state = safe("span", "message-delivery-state", "");
    const sentCount = Number(row.sent_count) || 0;
    const failedCount = Number(row.failed_count) || 0;
    const statusText = failedCount
      ? (english() ? `Sent to ${sentCount} of ${sentCount + failedCount}; ${failedCount} failed` : `تم الإرسال إلى ${sentCount} من ${sentCount + failedCount}، وتعذر الإرسال إلى ${failedCount}`)
      : (english() ? `Sent to all ${sentCount} recipients` : `تم الإرسال إلى جميع المستلمين وعددهم ${sentCount}`);
    state.setAttribute("aria-label", statusText);
    state.append(safe("span", "message-status-text", statusText));
    footer.append(state);
    const remove = safe("button", "broadcast-delete-message", english() ? "Delete" : "حذف");
    remove.type = "button";
    remove.style.cssText = "min-height:36px;padding:6px 12px;border:1px solid var(--border-color,#bbb);border-radius:10px;background:transparent;color:inherit;font:inherit;";
    remove.setAttribute("aria-label", english() ? "Delete broadcast message" : "حذف رسالة القائمة");
    remove.addEventListener("click", () => showDeleteChoices(row));
    footer.append(remove);
    item.append(footer);
    return item;
  }

  function showDeleteChoices(row) {
    if (document.getElementById("broadcast-delete-dialog")) return;
    const overlay = safe("div", "broadcast-delete-overlay", "");
    overlay.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.58);";
    overlay.id = "broadcast-delete-dialog";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", english() ? "Delete message options" : "خيارات حذف الرسالة");
    const dialog = safe("div", "broadcast-delete-dialog", "");
    dialog.style.cssText = "width:min(100%,420px);display:flex;flex-direction:column;gap:14px;padding:22px;border-radius:18px;background:var(--panel-bg,#fff);color:var(--text-color,#111);box-shadow:0 12px 48px rgba(0,0,0,.25);";
    overlay.append(dialog);
    document.body.append(overlay);

    const close = () => overlay.remove();
    const addButton = (label, action, danger = false) => {
      const control = safe("button", danger ? "danger-button" : "secondary-button", label);
      control.type = "button";
      control.style.cssText = "min-height:48px;padding:10px 16px;border:1px solid var(--border-color,#bbb);border-radius:12px;background:var(--button-bg,#f3f3f3);color:inherit;font:inherit;text-align:center;";
      if (danger) control.style.cssText += "border-color:#b42318;color:#b42318;";
      control.addEventListener("click", async () => {
        control.disabled = true;
        try {
          await action();
        } catch (error) {
          const message = error?.message || "حاول مرة أخرى.";
          say("تعذر حذف الرسالة: " + message, "Could not delete message: " + message);
          const errorText = safe("p", "broadcast-delete-error", "تعذر الحذف: " + message);
          errorText.setAttribute("role", "alert");
          errorText.style.cssText = "color:#b42318;overflow-wrap:anywhere;";
          dialog.prepend(errorText);
          control.disabled = false;
        }
      });
      dialog.append(control);
      return control;
    };

    const renderChoices = () => {
      dialog.replaceChildren(safe("p", "", english()
        ? "Choose where you want to delete this message."
        : "اختر أين تريد حذف هذه الرسالة."));
      addButton(english() ? "Delete for me" : "حذف لديّ", async () => {
        await deleteBroadcastMessage(row, false);
        close();
      });
      addButton(english() ? "Delete for everyone" : "حذف لدى الجميع", () => {
        renderEveryoneConfirmation();
      }, true);
      addButton(english() ? "Cancel" : "إلغاء", close);
    };

    const renderEveryoneConfirmation = () => {
      dialog.replaceChildren(safe("p", "", english()
        ? "Confirm deleting this message from every recipient's chat."
        : "هل تؤكد حذف هذه الرسالة من محادثات جميع المستلمين؟"));
      addButton(english() ? "Yes, delete for everyone" : "نعم، احذف لدى الجميع", async () => {
        await deleteBroadcastMessage(row, true);
        close();
      }, true);
      addButton(english() ? "Back" : "رجوع", renderChoices);
      addButton(english() ? "Cancel" : "إلغاء", close);
      dialog.querySelector("button")?.focus();
    };

    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
    overlay.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
    renderChoices();
    dialog.querySelector("button")?.focus();
  }

  async function deleteBroadcastMessage(row, forEveryone) {
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    const user = userResult?.user;
    if (userError || !user) throw userError || new Error("انتهت جلسة تسجيل الدخول.");
    if (forEveryone) {
      const { data: deliveries, error: deliveryError } = await supabase
        .from("broadcast_message_deliveries")
        .select("message_id")
        .eq("broadcast_message_id", row.id);
      if (deliveryError) throw deliveryError;
      if (!deliveries?.length) {
        throw new Error(english()
          ? "This older message has no delivery links, so copies in recipients' chats cannot be safely identified."
          : "هذه رسالة قديمة لا تملك روابط للنسخ المرسلة، لذلك لا يمكن تحديدها بأمان في محادثات المستلمين.");
      }
      const ids = deliveries.map(entry => entry.message_id);
      const { data: updatedRows, error: updateError } = await supabase.from("messages")
        .update({ is_deleted: true })
        .in("id", ids)
        .eq("sender_id", user.id)
        .select("id");
      if (updateError) throw updateError;
      if (!updatedRows || updatedRows.length !== ids.length) {
        throw new Error(english()
          ? "Only " + (updatedRows?.length || 0) + " of " + ids.length + " delivered copies could be marked deleted. The broadcast record was kept."
          : "تم تحديث " + (updatedRows?.length || 0) + " من أصل " + ids.length + " نسخة مرسلة فقط. أبقينا سجل البث ولم نحذفه."); 
      }
    }
    const { error } = await supabase.from("broadcast_messages")
      .delete().eq("id", row.id);
    if (error) throw error;
    document.querySelector(`[data-broadcast-message-id="${row.id}"]`)?.remove();
    if (!messages.children.length) {
      messages.append(safe("li", "empty-item", english() ? "No messages yet." : "لا توجد رسائل بعد."));
    }
    say(forEveryone ? "تم حذف الرسالة لدى الجميع." : "تم حذف الرسالة من عندك فقط.",
      forEveryone ? "Message deleted for everyone." : "Message deleted for you only.");
  }

  async function loadHistory(list) {
    messages.replaceChildren(safe("li", "empty-item", english() ? "Loading messages…" : "جارٍ تحميل رسائل القائمة…"));
    const { data, error } = await supabase.from("broadcast_messages")
      .select("id,body,created_at,sent_count,failed_count")
      .eq("broadcast_list_id", list.id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (activeList?.id !== list.id) return;
    messages.replaceChildren();
    if (error) {
      messages.append(safe("li", "empty-item", english() ? "Could not load list messages." : "تعذر تحميل رسائل القائمة."));
      say("تعذر تحميل رسائل القائمة: " + error.message, "Could not load broadcast messages: " + error.message);
      return;
    }
    if (!data?.length) messages.append(safe("li", "empty-item", english() ? "This is the beginning of the conversation. Send the first message." : "هذه بداية المحادثة. أرسل أول رسالة."));
    for (const row of [...(data || [])].reverse()) messages.append(renderMessage(row));
    messages.scrollTop = messages.scrollHeight;
  }

  async function getOrCreateConversation(recipientId, ownerId) {
    const [one, two] = [ownerId, recipientId].sort();
    // Legacy data may contain duplicate conversation rows for the same pair.
    // Limit before maybeSingle so one recipient's duplicate rows cannot abort a list send.
    const existing = await supabase.from("conversations").select("id")
      .eq("user_one", one).eq("user_two", two)
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return existing.data.id;
    const created = await supabase.from("conversations").insert({ user_one: one, user_two: two })
      .select("id").single();
    if (!created.error) return created.data.id;
    if (created.error.code !== "23505") throw created.error;
    const retry = await supabase.from("conversations").select("id")
      .eq("user_one", one).eq("user_two", two)
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (retry.error) throw retry.error;
    return retry.data.id;
  }

  async function sendToList(body) {
    const list = activeList;
    if (!list || sending) return;
    // Lock immediately so rapid taps cannot create duplicate deliveries.
    sending = true;
    sendButton.disabled = true;
    let sent = 0;
    let failed = 0;
    const failureReasons = [];
    const deliveredMessageIds = [];
    try {
      const { data: userResult, error: userError } = await supabase.auth.getUser();
      const sender = userResult?.user;
      if (userError || !sender) throw userError || new Error("انتهت جلسة تسجيل الدخول.");
      const { data: members, error } = await supabase.from("broadcast_list_members")
        .select("recipient_id").eq("broadcast_list_id", list.id);
      if (error) throw error;
      if (!members?.length) throw new Error("قائمة الرسائل الجماعية لا تحتوي على مستلمين.");

      for (const member of members) {
        if (activeList?.id !== list.id) return;
        try {
          const conversationId = await getOrCreateConversation(member.recipient_id, sender.id);
          const result = await supabase.from("messages").insert({
            conversation_id: conversationId, sender_id: sender.id, body
          }).select("id").single();
          if (result.error) throw result.error;
          sent++;
          deliveredMessageIds.push({ message_id: result.data.id, recipient_id: member.recipient_id });
          void supabase.functions.invoke("send-push", { body: { message_id: result.data.id } })
            .then(({ error: pushError }) => { if (pushError) console.warn("Broadcast push:", pushError.message); })
            .catch(pushError => console.warn("Broadcast push request:", pushError));
        } catch (deliveryError) {
          failed++;
          failureReasons.push(deliveryError?.message || "سبب غير معروف");
          console.warn("Broadcast recipient delivery failed:", deliveryError?.message || deliveryError);
        }
      }
      const saved = await supabase.from("broadcast_messages").insert({
          broadcast_list_id: list.id, sender_id: sender.id, body,
          sent_count: sent, failed_count: failed
        }).select("id,body,created_at,sent_count,failed_count").single();
        if (saved.error) throw saved.error;
      if (deliveredMessageIds.length) {
        const linked = await supabase.from("broadcast_message_deliveries").insert(
          deliveredMessageIds.map(delivery => ({
            broadcast_message_id: saved.data.id,
            message_id: delivery.message_id,
            recipient_id: delivery.recipient_id
          }))
        );
        if (linked.error) {
          console.error("Could not link broadcast deliveries for later deletion:", linked.error);
          say("أُرسلت الرسالة، لكن تعذر تجهيز حذف النسخ لدى الجميع لهذه الرسالة.", "Message sent, but delete-for-everyone could not be prepared for this message.");
        }
      }
      if (activeList?.id === list.id) {
        messages.querySelector(".empty-item")?.remove();
        messages.append(renderMessage(saved.data));
        messages.scrollTop = messages.scrollHeight;
        input.value = "";
        say(
          failed ? "تم إرسال الرسالة إلى " + sent + " من " + members.length + "، وتعذر الإرسال إلى " + failed + ". السبب: " + (failureReasons[0] || "غير معروف") : "تم إرسال الرسالة إلى جميع المستلمين وعددهم " + sent + ".",
          failed ? "Message sent to " + sent + " of " + members.length + "; " + failed + " failed. Reason: " + (failureReasons[0] || "unknown") : "Message sent to all " + sent + " recipients."
        );
      }
    } finally {
      sending = false;
      sendButton.disabled = false;
      if (activeList?.id === list.id && !input.disabled) input.focus();
    }
  }

  function openList(list, button) {
    // Render the conversation synchronously; network requests must never block opening.
    activeList = { ...list, memberCount: Number(list.memberCount) || 0 };
    const openedListId = activeList.id;
    for (const channel of supabase.getChannels()) {
      if (String(channel.topic || "").includes("messages-")) void supabase.removeChannel(channel);
    }
    returnButton = button;
    // A broadcast list can be opened from Settings. The settings overlay hides
    // the workspace (body.settings-open .workspace), so close that layer before
    // switching the workspace into the full-screen conversation.
    const settingsPanel = $("#settings-panel");
    if (settingsPanel && !settingsPanel.hidden) {
      suspendedSettingsPanel = true;
      settingsPanel.hidden = true;
    }
    document.body.classList.remove("settings-open");
    panel.hidden = true;
    chatEmpty.hidden = true;
    chatView.hidden = false;
    workspace.classList.add("chat-open");
    document.body.classList.add("chat-fullscreen");
    bottomNavigation.hidden = true;
    title.textContent = list.name;
    titleButton.setAttribute("aria-label", list.name + (english() ? ", broadcast list" : "، قائمة رسائل جماعية"));
    presence.textContent = english()
      ? "Broadcast list · " + activeList.memberCount + " recipients"
      : "قائمة رسائل جماعية · " + activeList.memberCount + " مستلمين";
    calls.forEach(button => { button.hidden = true; });
    if (attachButton) attachButton.hidden = true;
    input.disabled = false;
    input.placeholder = english() ? "Write a message to the list…" : "اكتب رسالتك للقائمة…";
    messages.setAttribute("aria-label", english() ? "Broadcast list messages" : "رسائل القائمة الجماعية");
    titleButton.focus();
    void loadHistory(activeList);
    void supabase.from("broadcast_list_members").select("recipient_id")
      .eq("broadcast_list_id", openedListId)
      .then(({ data, error }) => {
        if (activeList?.id !== openedListId) return;
        if (error) {
          say("تعذر تحميل عدد المستلمين: " + error.message, "Could not load recipient count: " + error.message);
          return;
        }
        activeList.memberCount = data?.length || 0;
        presence.textContent = english()
          ? "Broadcast list · " + activeList.memberCount + " recipients"
          : "قائمة رسائل جماعية · " + activeList.memberCount + " مستلمين";
      })
      .catch(error => {
        if (activeList?.id === openedListId) say("تعذر تحميل عدد المستلمين: " + (error.message || ""), "Could not load recipient count.");
      });
  }

  document.addEventListener("click", event => {
    const button = event.target.closest(".broadcast-list-send");
    if (!button || !listHost.contains(button)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const listId = button.dataset.broadcastListId;
    if (!listId) {
      say("تعذر تحديد القائمة. حدّث الصفحة وحاول مرة أخرى.", "Could not identify the list. Refresh and try again.");
      return;
    }
    const listName = button.dataset.broadcastListName || button.textContent.split(" — ")[0] || "قائمة الرسائل الجماعية";
    openList({
      id: listId,
      name: listName,
      memberCount: Number(button.dataset.broadcastMemberCount) || 0
    }, button);
  }, true);

  form.addEventListener("submit", event => {
    if (!activeList) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const body = input.value.trim();
    if (!body) {
      say("اكتب رسالتك قبل الإرسال.", "Write a message before sending.");
      input.focus();
      return;
    }
    if (body.length > 5000) {
      say("الحد الأقصى للرسالة 5000 حرف.", "Messages can contain up to 5000 characters.");
      return;
    }
    void sendToList(body).catch(error => say("تعذر إرسال الرسالة: " + (error.message || "حاول مرة أخرى."), "Could not send message: " + (error.message || "Try again.")));
  }, true);

  titleButton?.addEventListener("click", event => {
    if (!activeList) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    say("هذه معلومات قائمة الرسائل الجماعية. عدد المستلمين: " + activeList.memberCount, "Broadcast list. Recipients: " + activeList.memberCount);
  }, true);

  backButton.addEventListener("click", event => {
    if (!activeList) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    activeList = null;
    chatView.hidden = true;
    chatEmpty.hidden = false;
    workspace.classList.remove("chat-open");
    document.body.classList.remove("chat-fullscreen");
    bottomNavigation.hidden = false;
    calls.forEach(button => { button.hidden = false; });
    if (attachButton) attachButton.hidden = false;
    panel.hidden = false;
    if (listsView) listsView.hidden = false;
    if (returnButton?.isConnected) returnButton.focus();
    else closePanel?.focus();
  }, true);

  closePanel?.addEventListener("click", () => {
    if (!suspendedSettingsPanel) return;
    const settingsPanel = $("#settings-panel");
    if (settingsPanel) settingsPanel.hidden = false;
    document.body.classList.add("settings-open");
    suspendedSettingsPanel = false;
  }, true);

  panel.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !suspendedSettingsPanel) return;
    const settingsPanel = $("#settings-panel");
    if (settingsPanel) settingsPanel.hidden = false;
    document.body.classList.add("settings-open");
    suspendedSettingsPanel = false;
  }, true);

  $("#conversation-list")?.addEventListener("click", () => { activeList = null; }, true);
  $("#new-chat-button")?.addEventListener("click", () => { activeList = null; }, true);
})();
