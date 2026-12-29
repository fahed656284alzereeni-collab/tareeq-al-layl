import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert.match(html, /<label class="visually-hidden" for="conversation-search-input" aria-hidden="true">/,
  "The message-search label must not create a separate VoiceOver swipe stop");
assert.match(html, /id="conversation-search-input"[^>]*aria-label="البحث في الرسائل"/,
  "The message-search field must retain its accessible name");
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const idSet = new Set(ids);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
assert.deepEqual(duplicateIds, [], "index.html contains duplicate IDs");

const migrationFiles = readdirSync(new URL("../supabase/migrations/", import.meta.url))
  .filter(file => file.endsWith(".sql"));
assert.ok(migrationFiles.every(file => /^\d{14}_[a-z0-9_]+\.sql$/.test(file)),
  "Every Supabase migration must use a 14-digit version and a snake_case name");
const migrationVersions = migrationFiles.map(file => file.slice(0, 14));
const duplicateMigrationVersions = [...new Set(migrationVersions.filter((version, index) => migrationVersions.indexOf(version) !== index))];
assert.deepEqual(duplicateMigrationVersions, [], "Supabase migration versions must be unique");

const tabs = [...html.matchAll(/<button\b(?=[^>]*\brole=["']tab["'])[^>]*>/g)].map(match => match[0]);
assert.equal(tabs.length, 8, "The bottom navigation must expose exactly eight tabs");
for (const tab of tabs) {
  const control = tab.match(/\baria-controls=["']([^"']+)["']/)?.[1];
  assert.ok(control, "Every bottom navigation tab must identify its controlled panel");
  assert.ok(idSet.has(control), `Tab controls a missing panel: ${control}`);
}
const selectedTabs = tabs.filter(tab => /\baria-selected=["']true["']/.test(tab));
assert.equal(selectedTabs.length, 1, "Exactly one bottom navigation tab must be selected initially");
assert.ok(tabs.every(tab => !/\baria-description=/.test(tab)), "Bottom navigation tabs must not add a description prefix to VoiceOver");
assert.doesNotMatch(html, /role=["\']status["\']|role=["\']group["\']|role=["\']main["\']/, "Avoid redundant VoiceOver status, group, and landmark announcements");
const panelTags = [...html.matchAll(/<(?:div|section)\b[^>]*>/g)].map(match => match[0]);
for (const tab of tabs) {
  const tabId = tab.match(/\bid=["']([^"']+)["']/)?.[1];
  const panelId = tab.match(/\baria-controls=["']([^"']+)["']/)?.[1];
  const panel = panelTags.find(tag => tag.includes(`id="${panelId}"`) || tag.includes(`id='${panelId}'`));
  assert.ok(panel, `Tab panel not found: ${panelId}`);
  if (panelId === "workspace") {
    // The chats workspace is the main landmark. Labelling this large
    // container with the Chats tab repeats its name in VoiceOver.
    assert.ok(!panel.includes('role="main"') && !panel.includes("role='main'"), "The chats workspace must not create a VoiceOver landmark announcement");
    assert.ok(!panel.includes('aria-labelledby="home-tab"') && !panel.includes("aria-labelledby='home-tab'"), "The chats workspace must not repeat the Chats tab label");
  } else {
    assert.ok(panel.includes('role="tabpanel"') || panel.includes("role='tabpanel'"), `Tab target must expose role=tabpanel: ${panelId}`);
    assert.ok(panel.includes(`aria-labelledby="${tabId}"`) || panel.includes(`aria-labelledby='${tabId}'`) ||
      panel.includes('aria-label="') || panel.includes("aria-label='"),
      `Tab panel must have an accessible name: ${panelId}`);
  }
}
const modalDialogs = [...html.matchAll(/<(?:div|section|aside|form)\b[^>]*\brole=["']dialog["'][^>]*>/gi)].map(match => match[0]);
for (const dialog of modalDialogs.filter(dialog => /\baria-modal=["']true["']/.test(dialog))) {
  assert.ok(/\baria-label=["'][^"']+["']|\baria-labelledby=["'][^"']+["']/.test(dialog),
    "Every modal dialog must have an accessible name");
}


for (const id of ["privacy-policy-view", "terms-of-service-view"]) {
  const start = html.indexOf('id="' + id + '"');
  const end = html.indexOf('id="help-support-panel"', start);
  const legalPage = html.slice(start, end);
  assert.ok(start >= 0 && end > start, "Both legal pages must remain present");
  assert.doesNotMatch(legalPage, /<h[1-6]\\b|aria-labelledby=|role=["'](?:region|main|article)["']|<(?:article|section)\\b/i,
    "Legal pages must not expose heading levels or landmark/article semantics to VoiceOver: " + id);
  assert.match(legalPage, /legal-page-title|legal-section-title/, "Legal page titles must remain visible as plain text");
}

const baseCss = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
assert.ok(!baseCss.includes("body.calls-open #bottom-navigation { display:none !important; }"),
  "The primary tab bar must not be hidden while the calls tab is active");
assert.ok(baseCss.includes("grid-template-columns: repeat(8, minmax(0, 1fr))"),
  "The base navigation layout must allocate space for all eight tabs");

const experienceCss = readFileSync(new URL("../mersal-experience-v2.css", import.meta.url), "utf8");
assert.match(experienceCss, /#bottom-navigation\s*\{[^}]*z-index:\s*220/s,
  "The primary tab bar must stay above full-screen tab panels");
assert.match(experienceCss, /body\.settings-open #bottom-navigation,[\s\S]*?display:\s*flex !important/,
  "The primary tab bar must remain visible while settings are open");
assert.doesNotMatch(experienceCss, /body\.calls-open \.topbar,\s*body\.calls-open #bottom-navigation/,
  "The calls full-screen rule must not hide the primary tab bar");

assert.match(html, /id="profile-photo-help"[^>]*data-voiceover-for="choose-profile-photo"/,
  "Profile-photo format help must be merged into the visible choose-photo action, not the hidden remove button");
assert.match(html, /id="settings-about-count"[^>]*data-voiceover-for="settings-about"/,
  "The live bio character count must be associated with the bio field");
assert.match(html, /class="settings-help" data-voiceover-for="new-group-photo-choose"/,
  "New-group photo help must be associated with the visible choose-photo action");
assert.match(html, /class="settings-help" data-voiceover-for="group-photo-choose"/,
  "Group-photo help must be associated with the visible choose-photo action");

const supabaseClient = readFileSync(new URL("../supabase-client.js", import.meta.url), "utf8");
assert.match(supabaseClient, /async function importSupabaseWithTimeout/,
  "Supabase CDN imports must have a bounded startup timeout");
assert.match(supabaseClient, /Promise\.race\(\[/,
  "Supabase CDN imports must race the network request against the timeout");
assert.match(supabaseClient, /Primary Supabase CDN[\s\S]*?Fallback Supabase CDN/,
  "A stalled primary Supabase CDN must fall back to the secondary CDN");
assert.ok(supabaseClient.includes("Standalone Supabase CDN") && supabaseClient.includes("window.supabase?.createClient"),
  "If both ESM CDNs fail, the app must try the standalone browser build");
assert.ok(supabaseClient.includes("https://unpkg.com/@supabase/supabase-js@2.119.0/dist/umd/supabase.js"),
  "The final Supabase fallback must use the standalone UMD browser bundle");
assert.match(supabaseClient, /timeoutMs = 6000/,
  "Each Supabase CDN attempt must be bounded to six seconds");

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const broadcastChat = readFileSync(new URL("../broadcast-chat.js", import.meta.url), "utf8");
assert.match(app, /const explicitTarget = help\.dataset\.voiceoverFor[\s\S]*?document\.getElementById\(help\.dataset\.voiceoverFor\)/,
  "VoiceOver help merging must support explicit targets when the help paragraph is not adjacent to its control");
assert.match(app, /control\.labels \? \[\.\.\.control\.labels\]/,
  "Explicit VoiceOver help merging must use the field's real associated label");

assert.match(app, /aria-posinset/, "Bottom navigation tabs must expose their position in the tab set");
assert.match(app, /aria-setsize/, "Bottom navigation tabs must expose the total tab count");
assert.ok(app.includes('tab.setAttribute("aria-label", `${label}، ${index + 1} من ${total}`);'), "Every primary tab, including public posts, must announce its position");
assert.match(app, /tab\.removeAttribute\("aria-description"\)/, "Bottom navigation tabs must not add an extra VoiceOver description announcement");
assert.doesNotMatch(app, /from\(["']profiles["']\)\s*\.select\(["'][^"']*(?:about|last_seen_at|created_at)/,
  "Private profile fields must be read through visibility-checked RPCs");
assert.match(app, /async function loadOwnProfile\(\)[\s\S]*?supabase\.rpc\("get_visible_profiles",\{p_user_ids:\[userId\]\}\)[\s\S]*?const profile = visibleProfile\.data\?\.\[0\] \|\| null;/,
  "Own profile details and avatar paths must use the privacy-checked profile RPC");
const groupInviteLoader = app.match(/async function loadGroupInviteLink\(conversationId,isAdmin\)\{[\s\S]*?\n\}/)?.[0] || "";
assert.ok(groupInviteLoader.includes("groupInviteShareButton.hidden=false"), "Group invite sharing must be independently exposed in conversation info");
assert.doesNotMatch(groupInviteLoader, /groupInviteShareButton\.hidden\s*=\s*true/, "Invite-link loading must not hide the independent group share action");
assert.ok(app.includes('if(groupInviteShareButton)groupInviteShareButton.addEventListener("click",async()=>'), "The standalone group share action must retry loading its invite link");
assert.match(html, /<div id="group-invite-share-card"[^>]*info-section-card">/,
  "The group share action must live in its own visible information card");
assert.ok(app.includes("if(groupInviteShareCard)groupInviteShareCard.hidden=false"),
  "Opening group information must reveal the standalone share card");
assert.doesNotMatch(html, /id="(?:calls-list|calls-history-list|status-list|channel-posts|community-posts)"[^>]*aria-live=/,
  "Content lists must not announce every inserted item automatically");
for (const id of ["calls-title", "channels-title", "communities-title"]) {
  assert.match(html, new RegExp('id="' + id + '"[^>]*aria-hidden="true"'),
    "Duplicate page titles must stay visual-only when the tab already names the panel: " + id);
}
assert.doesNotMatch(html, /aria-label="[^"]*علامة تبويب \d من 8"/, "Tab labels must not repeat tab role and position announcements");
assert.doesNotMatch(baseCss + "\\n" + experienceCss, /body\.chat-fullscreen[^}]*#bottom-navigation|body\.conversation-info-fullscreen[^}]*bottom-navigation/, "The bottom navigation must remain visible in chats and conversation info");
const conversationLinksHandler = app.match(/conversationInfoLinksRow\?\.addEventListener\("click",\s*\(\)\s*=>\s*\{([\s\S]*?)\}\);/)?.[1] || "";
assert.match(app, /const conversationInfoLinksHome\s*=\s*conversationInfoLinksPanel\?\.parentElement/, "The links subview must retain its original chat-info parent for restoration");
assert.match(conversationLinksHandler, /\.filter\(el\s*=>\s*el\s*!==\s*conversationInfoLinksPanel\)/, "The links subview must keep its own panel visible while hiding sibling rows");
assert.match(conversationLinksHandler, /el\.style\.setProperty\("display",\s*"none",\s*"important"\)/, "The links subview must force-hide siblings even when layout CSS overrides the hidden attribute");
assert.match(conversationLinksHandler, /getPropertyValue\("display"\)[\s\S]*?getPropertyPriority\("display"\)/, "The links subview must preserve each sibling's inline display style");
assert.match(app, /el\.style\.removeProperty\("display"\)/, "Closing the links subview must restore the original display styling");
assert.match(app, /document\.body\.append\(conversationInfoLinksPanel\)/, "The links subview must detach from transformed chat-info ancestors to guarantee viewport coverage");
assert.doesNotMatch(conversationLinksHandler, /conversationInfoPanel\.children/, "The links subview must not hide its ancestor container");
assert.match(app, /conversationInfoLinksHome\.append\(conversationInfoLinksPanel\)/, "Closing the links subview must restore it to the original chat-info layout");
assert.ok(app.includes("let mersalTools =") && app.includes("mersalTools = initMersalTools("),
  "The core application must initialize its tools module");
assert.ok(app.includes("mersalChannels = initMersalChannels(") && app.includes("mersalCommunities = initMersalCommunities(") && app.includes("mersalPosts = initMersalPosts("),
  "The channels and communities modules must be initialized");
assert.ok(app.includes('settingsLanguageSelect.addEventListener("change"') && app.includes('openPrivacySettingsButton.addEventListener("click"'),
  "Settings controls must retain their event handlers");
assert.match(app, /async function loadConversations\(\) \{\s*const userId = currentUser\?\.id;[\s\S]*?const isCurrent = \(\) => loadConversations\.sequence === loadId && currentUser\?\.id === userId;[\s\S]*?if \(!isCurrent\(\)\) return;/,
  "Conversation list requests must be invalidated when a newer refresh or account switch occurs");
assert.match(app, /const baseConversations = data \|\| \[\];[\s\S]*?conversations = loadedConversations;/,
  "Conversation results must be committed only after the current request is validated");
assert.match(app, /Close every account-scoped view before showing the next account\.[\s\S]*?conversations = \[\];[\s\S]*?messagesList\.replaceChildren\(\);[\s\S]*?notificationsList\.replaceChildren\(\);/,
  "Switching accounts must clear the previous account's private interface state");
assert.match(app, /async function loadMessages\(\) \{\s*const userId = currentUser\?\.id;[\s\S]*?currentUser\?\.id === userId && activeConversation\?\.id === conversationId/,
  "Message loads must be invalidated when the active account or conversation changes");
assert.ok(app.includes("const isCurrent = () => loadPeople.sequence === requestId && currentUser?.id === userId;"),
  "People list requests must be invalidated when the active account changes");
assert.ok(app.includes('supabase.rpc("get_visible_profiles",{p_user_ids:[userId]})'),
  "Own profile settings must load the avatar path through the visibility-checked RPC");
assert.ok(app.includes("const isCurrent = () => loadOwnProfile.sequence === requestId && currentUser?.id === userId;"),
  "Own profile requests must not overwrite a different account's settings");
assert.ok(app.includes("const isCurrent = () => loadPrivacySettings.sequence === requestId && currentUser?.id === userId;"),
  "Privacy settings requests must not overwrite a different account's preferences");
assert.ok(app.includes("if (loadCallHistory.sequence !== requestId || currentUser?.id !== userId) return;"),
  "Call history requests must be invalidated when the active account changes");
assert.match(app, /async function updateCallLogStatus\(callLogId,statusValue\)[\s\S]*?\.update\(\{status:statusValue,ended_at:new Date\(\)\.toISOString\(\)\}\)/,
  "Call status updates must remain available after loading call history");
assert.equal((app.match(/closeHelpSupportForNavigation\(\);/g) || []).length, 9,
  "Every primary tab must close the Help & Support overlay and stop its realtime subscription");
assert.equal((app.match(/closeNewChatForNavigation\(\);/g) || []).length, 8,
  "Every primary tab must close the New Chat overlay before navigation");
assert.match(html, /id="scheduled-messages-button"[^>]*aria-controls="scheduled-messages-panel"/, "Scheduled messages must be available from conversation information");
assert.match(html, /id="conversation-info"[^]*id="scheduled-messages-button"/, "The scheduled-messages action must be inside conversation information");
assert.doesNotMatch(html, /id="refresh-chat"|id="scheduled-messages-button"[^]*class="chat-actions"/, "The chat header must not show refresh or scheduled-message actions");
assert.doesNotMatch(app, /\$\("#refresh-chat"\)/, "The removed refresh-messages button must not have an event handler");
assert.match(app, /\.in\("status", \["pending", "failed"\]\)/,
  "Scheduled messages must keep failed items visible to their sender");
assert.match(app, /scheduled\.failure_reason/,
  "Failed scheduled messages must show the reason they were not sent");
assert.match(app, /async function uploadAttachments\(fileList, options = \{\}\) \{[\s\S]*?const conversation = activeConversation;\s*const sender = currentUser;[\s\S]*?const path = conversation\.id \+ /,
  "Attachment uploads must remain bound to the conversation and account where they started");
assert.match(app, /if \(currentUser\?\.id !== sender\.id\) \{[\s\S]*?remove\(\[uploaded\.path\]\)[\s\S]*?تغيّر الحساب أثناء رفع الملف/,
  "An upload must be removed instead of being sent after the account changes");
assert.match(app, /let scheduledMessagesLoadSequence = 0;[\s\S]*?activeConversation\?\.id === conversationId && currentUser\?\.id === senderId && !scheduledMessagesPanel\.hidden/,
  "Scheduled-message results must not overwrite another conversation or closed panel");
assert.match(app, /conversation_id: conversation\.id,\s*sender_id: sender\.id,\s*body,\s*scheduled_at: scheduledAt\.toISOString\(\)[\s\S]*?if \(currentUser\?\.id === sender\.id && activeConversation\?\.id === conversation\.id && !messageSchedulePanel\.hidden\)/,
  "Finishing a scheduled send must not clear a different conversation's composer");
assert.match(app, /function getTopModalDialog\(/, "A topmost modal selector must be present");
assert.match(app, /document\.addEventListener\("focusin"/, "Modal focus must be restored when it escapes");
assert.match(app, /keepDialogFocusInside\(activeDialog, event\)/, "Tab focus must stay inside the topmost modal");
const channels = readFileSync(new URL("../channels.js", import.meta.url), "utf8");
assert.match(channels, /if \(activeChannel\?\.id !== channel\.id \|\| panel\.hidden \|\| getCurrentUser\(\)\?\.id !== user\.id\) return;/,
  "A late channel detail request must not replace the currently active page");
assert.match(channels, /if \(activeChannel\?\.id !== channelId \|\| detailView\.hidden\) return;/,
  "Late channel posts must not replace posts in another page");
assert.match(app, /openConversation\.sequence[\s\S]*?if \(!isCurrentRequest\(\)\) return;[\s\S]*?await selectConversation\(data, person\);/,
  "A stale contact lookup must not open a conversation after a newer selection");
assert.match(app, /loadNotifications\.sequence[\s\S]*?if \(!isCurrent\(\)\) return;[\s\S]*?notifications = loadedNotifications;/,
  "Notifications from an old account or request must not replace the current list");
assert.match(app, /async function openNotification\(notification, sender\)[\s\S]*?openNotification\.sequence[\s\S]*?if \(!isCurrent\(\)\) return;[\s\S]*?await selectConversation\(conversation, sender\);/,
  "Opening a notification must not switch accounts or conversations after a stale request");
assert.match(app, /function startNotificationsRealtime\(\) \{\s*const userId = currentUser\?\.id;[\s\S]*?if \(!isCurrent\(\)\) return;[\s\S]*?await loadNotifications\(\);[\s\S]*?if \(!isCurrent\(\)\) return;/,
  "A notification subscription from a previous account must not update the active account");
assert.match(app, /function startNotificationsRealtime\(\) \{\s*const userId = currentUser\?\.id;\s*if \(!userId\) return;\s*const isCurrent = \(\) =>[\s\S]*?table: "conversation_members",[\s\S]*?if \(!isCurrent\(\) \|\| !payload\.new\?\.conversation_id\) return;/,
  "Group-membership realtime events from an old account must be ignored");
assert.match(app, /table: "messages"[\s\S]*?\}, payload => \{\s*if \(!isCurrent\(\) \|\| !payload\.new\?\.is_deleted\) return;/,
  "Message realtime events from an old account must be ignored");
assert.match(app, /const loadId = \+\+statusLoadSequence;[\s\S]*?if \(loadId !== statusLoadSequence \|\| currentUser\?\.id !== userId\) return;/,
  "Stale status list requests must not overwrite a newer account or refresh");
assert.match(app, /const requestId = \+\+statusViewerRequestId;[\s\S]*?if \(!isCurrent\(\)\) return;/,
  "Late status viewer requests must not replace the currently selected status");
assert.match(app, /group_conversation_id: groupConversationId/,
  "Status publishing must attach group statuses to their selected group");
assert.match(app, /status_enabled,status_posting_by/,
  "Group settings must load group status visibility and posting permissions");
assert.match(html, /id="group-settings-status-enabled"/,
  "Group settings must expose an accessible toggle for group statuses");
assert.match(html, /id="group-settings-status-posting"/,
  "Group settings must expose who can publish group statuses");
assert.match(html, /id="group-info-status-publish"/,
  "Group information must provide the dedicated action to publish group statuses");
assert.doesNotMatch(html, /id="group-status-publish"/,
  "Group settings must not contain a duplicate group status publishing action");
const groupStatusMigration = readFileSync(new URL("../supabase/migrations/20261126150621_add_group_statuses_and_permissions.sql", import.meta.url), "utf8");
assert.match(groupStatusMigration, /private\.can_view_status_item[\s\S]*?s\.group_conversation_id[\s\S]*?public\.conversation_members/,
  "Group status visibility must be enforced by database membership checks");
assert.match(groupStatusMigration, /status_posting_by[\s\S]*?private\.is_group_admin/,
  "Group status publishing permissions must be enforced in the database");
assert.match(app, /function closeStatusViewer\(\) \{\s*statusViewerRequestId\+\+;/,
  "Closing a status viewer must invalidate pending requests");
assert.match(channels, /await stopPostsRealtime\(\);\s*if \(activeChannel\?\.id !== channelId \|\| detailView\.hidden \|\| panel\.hidden\) return;/,
  "A delayed channel realtime subscription must not survive navigation");
assert.match(channels, /const loadId = \+\+listLoadSequence;[\s\S]*?if \(loadId !== listLoadSequence \|\| panel\.hidden \|\| getCurrentUser\(\)\?\.id !== user\.id\) return;/,
  "Late channel list loads must not overwrite a newer navigation or session");
const communities = readFileSync(new URL("../communities.js", import.meta.url), "utf8");
const posts = readFileSync(new URL("../posts.js", import.meta.url), "utf8");
assert.match(posts, /from\("public_posts"\)[\s\S]*?from\("public_post_likes"\)[\s\S]*?from\("public_post_comments"\)/, "The public feed must load posts, likes, and comments from their dedicated tables");
assert.match(posts, /get_visible_profiles/, "Public post author details must use the visibility-checked profile RPC");
assert.match(posts, /aria-label/, "Public post controls must expose accessible names for VoiceOver");
assert.doesNotMatch(html, /id="posts-title"|id="posts-intro"/, "The public posts tab must not force extra heading or intro announcements");
assert.match(html, /id="posts-panel"[^>]*aria-label="المنشورات العامة"/, "The public posts panel must retain a concise accessible name");
assert.match(posts, /bodyInput\.focus\(\)/, "Opening public posts must focus the post composer instead of a heading or close button");
assert.doesNotMatch(html, /id="posts-close"/, "The public posts panel must not include a close button");
assert.doesNotMatch(posts, /closeButton/, "The public posts module must not depend on a close button");
assert.match(posts, /panel\.setAttribute\("aria-label", t\("المنشورات العامة", "Public posts"\)\)/, "The public posts panel label must follow the selected language");
assert.match(app, /tab\.setAttribute\("aria-posinset", String\(index \+ 1\)\)/, "Every primary tab, including public posts, must expose its position");
assert.ok(app.includes('tab.setAttribute("aria-label", `${label}، ${index + 1} من ${total}`);'), "Every primary tab, including public posts, must announce its position");
assert.ok(channels.includes('panel.removeAttribute("aria-label")') && communities.includes('panel.removeAttribute("aria-label")'),
  "Tab panels must use their existing aria-labelledby relationship without a duplicate label");
assert.match(posts, /likeButton\.setAttribute\("aria-pressed", String\(isLiked\)\)/, "Public post likes must expose their selected state to VoiceOver");
assert.match(posts, /commentsButton\.setAttribute\("aria-expanded", "false"\)/, "Public post comments toggles must expose their collapsed state");
assert.match(posts, /toggleButton\?\.setAttribute\("aria-expanded", "true"\)/, "Opening public post comments must update the expanded state");
assert.match(posts, /toggleButton\?\.setAttribute\("aria-expanded", "false"\)/, "Closing public post comments must update the collapsed state");
assert.match(posts, /Edit post by |تعديل منشور /, "Post edit actions must identify the post author contextually");
assert.match(posts, /Delete post by |حذف منشور /, "Post delete actions must identify the post author contextually");
assert.ok(communities.includes('setAttr(postsList, "aria-label", "منشورات المجتمع", "Community posts")'),
  "Community posts must not be announced as advertisements");
assert.match(html, /id="view-once-attachment" type="checkbox" aria-label="عرض الصور والفيديوهات لمرة واحدة"/, "The view-once attachment option must be one named VoiceOver control");
assert.match(html, /id="group-settings-send" aria-label="من يستطيع إرسال الرسائل؟"/, "Group message permissions must expose their label on the select control");
assert.match(html, /id="group-settings-add" aria-label="من يستطيع إضافة أعضاء؟"/, "Group member permissions must expose their label on the select control");
assert.match(html, /id="group-settings-approval" type="checkbox" aria-label="موافقة المشرف على طلبات الانضمام"/, "Group approval must be one named VoiceOver control");
assert.match(html, /id="group-settings-status-enabled" type="checkbox" aria-label="تفعيل حالات المجموعة"/, "Group status toggle must be one named VoiceOver control");
assert.match(html, /id="group-settings-status-posting" aria-label="من يستطيع نشر الحالات؟"/, "Group status posting permissions must expose their label on the select control");
assert.doesNotMatch(app, /setAttribute\("role",\s*"group"\)/, "Avoid redundant VoiceOver group announcements on generic content");
assert.doesNotMatch(app, /setAttribute\("role",\s*"status"\)/, "Avoid redundant status roles on static scheduled-message text");
assert.doesNotMatch(channels, /setAttribute\("role",\s*isError\s*\?\s*"alert"\s*:\s*"status"\)/, "Channel status updates must not create extra alert/status roles");
assert.doesNotMatch(communities, /setAttribute\("role",\s*error\s*\?\s*"alert"\s*:\s*"status"\)/, "Community status updates must not create extra alert/status roles");
assert.ok(!html.includes('<section id="channel-info-view"') && !html.includes('<section id="community-groups-section"'), "Informational containers must not create extra region landmarks");
assert.match(communities, /const loadId = \+\+listLoadSequence;[\s\S]*?if \(loadId !== listLoadSequence \|\| panel\.hidden \|\| getCurrentUser\(\)\?\.id !== user\.id\) return;/,
  "Late community list loads must not overwrite a newer navigation or session");
assert.match(communities, /if \(activeCommunity\?\.id !== community\.id \|\| panel\.hidden \|\| getCurrentUser\(\)\?\.id !== user\.id\) return;/,
  "A late community detail request must not replace the currently active page");
assert.match(communities, /if \(activeCommunity\?\.id !== communityId \|\| detailView\.hidden\) return;/,
  "Late community posts must not replace posts in another page");
assert.match(communities, /await stopRealtime\(\);\s*if \(activeCommunity\?\.id !== communityId \|\| detailView\.hidden \|\| panel\.hidden\) return;/,
  "A delayed community realtime subscription must not survive navigation");
assert.match(communities, /const communityId = activeCommunity\.id;[\s\S]*?\.eq\("community_id", communityId\)[\s\S]*?if \(activeCommunity\?\.id !== communityId \|\| detailView\.hidden \|\| panel\.hidden\) return;/,
  "Late community group lists must not replace data in another page");
assert.match(app, /async function loadBroadcastLists\(\)[\s\S]*?const userId = currentUser\?\.id;[\s\S]*?const loadId = \+\+broadcastListLoadSequence;[\s\S]*?currentUser\?\.id !== userId \|\| broadcastPanel\.hidden/,
  "Broadcast-list loads must be invalidated when the panel closes or the active account changes");
assert.match(broadcastChat, /async function getOrCreateConversation\(recipientId, ownerId\)[\s\S]*?\[ownerId, recipientId\]/,
  "Broadcast conversations must be created for the account that started the send");
assert.match(broadcastChat, /async function sendToList\(body\)[\s\S]*?const sender = userResult\?\.user;[\s\S]*?sender\.id/,
  "Broadcast sends must use the authenticated account that started the send");
assert.match(broadcastChat, /sending = true;[\s\S]*?sendButton\.disabled = true;/,
  "Broadcast sending must lock immediately to prevent duplicate sends");
assert.match(app, /editingBroadcastListId[\s\S]*?broadcast_list_members[\s\S]*?update\(\{ name \}\)/,
  "Broadcast lists must support editing names and recipients");
assert.ok(app.includes("const isPlainTextMessage = !pollMessage && !stickerMessage && attachmentIndex < 0;"), "Message editing must exclude polls, stickers, and all attachments");
assert.ok(app.includes("if (message.sender_id === currentUser.id && isPlainTextMessage)"), "Only the sender may see edit on plain text messages");
readFileSync(new URL("../tools.js", import.meta.url), "utf8");
assert.match(app, /function resetAccountScopedPanels\(\)[\s\S]*?resetBroadcastPanel\(\)[\s\S]*?mersalChannels\.close\(\{ restoreFocus: false \}\)[\s\S]*?mersalCommunities\.close\(\{ restoreFocus: false \}\)[\s\S]*?mersalPosts\.close\(\{ restoreFocus: false \}\)/,
  "Account changes and logout must close account-scoped panels");
assert.match(app, /function showLoggedOut\([\s\S]*?resetAccountScopedPanels\(\)/,
  "Logging out must reset private panels");
assert.match(app, /function showLoggedOut\([\s\S]*?finishStartup\(\);\s*if \(status\) status\.textContent = "";/,
  "The logged-out login screen must not retain the initial loading message");
assert.match(app, /if \(currentUser\?\.id && currentUser\.id !== session\.user\.id\) \{[\s\S]*?resetAccountScopedPanels\(\)/,
  "Switching accounts must reset private panels before loading the next account");
assert.match(app, /saveBroadcastListButton\.addEventListener\("click", async \(\) => \{\s*const ownerId = currentUser\?\.id;[\s\S]*?owner_id: ownerId[\s\S]*?currentUser\?\.id !== ownerId/,
  "Broadcast list creation must stay bound to the account that started it");
assert.match(channels, /function close\(\{ restoreFocus = true \} = \{\}\)[\s\S]*?rows = \[\];[\s\S]*?list\.replaceChildren\(\)/,
  "Closing channels must clear account-specific rendered state");
assert.match(communities, /function close\(\{ restoreFocus = true \} = \{\}\)[\s\S]*?communities = \[\];[\s\S]*?linkedCommunityGroups = \[\]/,
  "Closing communities must clear account-specific rendered state");
process.stdout.write("Static checks passed: JavaScript syntax, HTML IDs, navigation guards, account isolation, and large-file converter safeguards.\n");
