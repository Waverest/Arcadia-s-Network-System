const MODULE_NAME = 'arcadia_network';
const DEFAULT_DATA = {
    version: 2,
    profile: { name: 'Adventurer', status: 'Exploring Arcadia' },
    friends: [], messages: {}, posts: [], notifications: [], worldEvents: [],
    settings: { syncEnabled: true },
};

const SYNC_INSTRUCTION = `

[ARCADIA NETWORK — SELECTIVE WORLD EVENT SYNC]
Arcadia Network is NOT an activity log. Never publish routine player actions, ordinary combat, ordinary monster kills (including slimes), routine dialogue, private thoughts, inventory changes, level-ups, or every turn of the story.

Only publish these event categories when the event genuinely occurs in the story:
1) BOSS DEFEATED: publish only after the player or their party has actually defeated a clearly established BOSS. Never publish ordinary monsters as boss events. By default, do not reveal the player's identity; use "Unknown Adventurer" unless the story explicitly establishes that the identity is public.
2) PARTY REQUEST: an NPC/adventurer is actively recruiting companions for a specific outing, hunt, or expedition. Include their level if known and a meeting place if known.
3) HELP REQUEST: an NPC/adventurer is in immediate trouble and is explicitly asking for help. Include a grounded location and concise situation.
4) RUMOR / WORLD NEWS: a meaningful in-world rumor or public development that other adventurers could plausibly hear about. Do not turn ordinary narration into news.
5) RANDOM ADVENTURER EVENT: create an organic request, encounter, or public notice only when it makes sense for the current location, time, and ongoing world state. Do not force an event into every AI reply. Do not repeat the same event in successive replies.

Use exactly one HTML comment marker for each new event, at the very end of the response:
<!-- ARCADIA_EVENT {"action":"create","event_id":"stable-short-id","kind":"party_request","author":"Maria","level":8,"location":"Earl Village Gate","title":"Looking for a hunting party","text":"I'm looking for adventurers to hunt red worms with me. I'm level 8. Meet me at the gate if you're interested.","status":"open"} -->

Allowed kinds: boss_defeated, party_request, help_request, rumor, world_news.
Allowed status values: open, in_progress, completed, failed, expired.

When an existing event changes, emit an update marker using the SAME event_id and action "update". Example:
<!-- ARCADIA_EVENT {"action":"update","event_id":"maria-red-worm-hunt","status":"completed","text":"The red worm hunt is over. Thank you to everyone who joined."} -->

Only emit an update when the story actually establishes a status change. Do not invent outcomes. Keep event_id stable for the lifetime of an event. Do not recreate an event that is already open or resolved. If no qualifying event occurs, emit NO marker at all. Never explain these markers to the player.`;

let data;
let root;
let activeTab = 'home';
let activeFriendId = null;
let currentChatKey = 'current-chat';
let currentChatLabel = 'Current SillyTavern chat';

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function getContext() { return SillyTavern.getContext(); }
function getSettings() {
    const context = getContext();
    if (!context.extensionSettings[MODULE_NAME]) context.extensionSettings[MODULE_NAME] = clone(DEFAULT_DATA);
    const saved = context.extensionSettings[MODULE_NAME];
    for (const [key, value] of Object.entries(DEFAULT_DATA)) {
        if (saved[key] === undefined) saved[key] = clone(value);
    }
    if (!saved.settings || typeof saved.settings !== 'object') saved.settings = clone(DEFAULT_DATA.settings);
    if (saved.settings.syncEnabled === undefined) saved.settings.syncEnabled = true;
    if (!Array.isArray(saved.worldEvents)) saved.worldEvents = [];
    return saved;
}
function persist() { getContext().saveSettingsDebounced(); }
function id() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function timeLabel(timestamp) {
    try { return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' }).format(new Date(timestamp)); }
    catch { return ''; }
}
function notify(title, body) {
    data.notifications.unshift({ id: id(), title, body, time: Date.now(), read: false });
    data.notifications = data.notifications.slice(0, 100);
    persist();
}
function unreadCount() { return data.notifications.filter(item => !item.read).length; }
function getChatLabel(context = getContext()) {
    return context?.chatMetadata?.chat_name || context?.name2 || context?.characterName || (context?.groupId ? 'Group chat' : 'Current chat');
}
function getChatKey(context = getContext()) {
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    const first = chat[0]?.mes || '';
    return `${context?.characterId ?? context?.groupId ?? context?.name2 ?? 'chat'}:${context?.chatMetadata?.chat_id ?? context?.chatMetadata?.chat_name ?? context?.name2 ?? 'active'}`;
}
function render() {
    if (!root) return;
    const tabs = [
        ['home', '⌂', 'Home'], ['feed', '◉', 'Live Feed'], ['friends', '♧', 'Friends'],
        ['messages', '✉', 'Messages'], ['forum', '▤', 'Forum'], ['settings', '⚙', 'Settings']
    ];
    root.innerHTML = `
      <div class="an-device">
        <header class="an-topbar"><div><div class="an-brand">ARC<strong>ADIA</strong> <span>NETWORK</span></div><div class="an-subtitle">A world connected · ${escapeHtml(currentChatLabel)}</div></div><button class="an-close" type="button" aria-label="Close">×</button></header>
        <main class="an-main">${renderPage()}</main>
        <nav class="an-nav">${tabs.map(([key, icon, label]) => `<button type="button" data-tab="${key}" class="${activeTab === key ? 'active' : ''}"><span>${icon}</span><small>${label}</small></button>`).join('')}</nav>
      </div>`;
    root.querySelector('.an-close').addEventListener('click', closePhone);
    root.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => { activeTab = button.dataset.tab; render(); }));
    bindPageEvents();
}
function renderPage() {
    if (activeTab === 'home') return `
      <section class="an-welcome"><div class="an-kicker">WELCOME BACK</div><h1>${escapeHtml(data.profile.name)}</h1><p>${escapeHtml(data.profile.status)}</p><p class="an-sync-state">${data.settings.syncEnabled ? '● Story sync enabled' : '○ Story sync paused'}</p></section>
      <div class="an-stat-grid"><div><strong>${data.friends.length}</strong><span>Friends</span></div><div><strong>${data.worldEvents.length}</strong><span>World events</span></div><div><strong>${data.posts.length}</strong><span>Forum posts</span></div></div>
      <section class="an-section"><div class="an-section-title">CURRENT CHAT</div><div class="an-context-card"><b>${escapeHtml(currentChatLabel)}</b><p>Arcadia Network listens for story events in this SillyTavern chat.</p><small>Only qualifying boss and adventurer/world events appear; ordinary player activity is ignored.</small></div></section>
      <section class="an-section"><div class="an-section-title">LATEST WORLD PULSE</div>${getActiveChatEvents().length ? renderEventCard(getActiveChatEvents()[0]) : '<div class="an-empty">No world events received yet.<br>Enable the Story Sync instruction in Settings to begin.</div>'}</section>
      <p class="an-footnote">Arcadia Network v0.2.0 · Story Sync prototype</p>`;

    if (activeTab === 'feed') return `
      <div class="an-page-heading"><div><div class="an-kicker">LIVE FROM YOUR STORY</div><h2>World Feed</h2></div><span class="an-live-dot">● LIVE</span></div>
      <p class="an-feed-note">Only boss victories and meaningful adventurer/world events appear here. Ordinary combat and routine player actions are ignored.</p>
      ${getActiveChatEvents().length ? getActiveChatEvents().map(renderEventCard).join('') : '<div class="an-empty">The network is quiet.<br>When an in-world event is reported by the AI, it will appear here.</div>'}`;

    if (activeTab === 'friends') return `
      <div class="an-page-heading"><div><div class="an-kicker">YOUR CIRCLE</div><h2>Friends</h2></div><button class="an-primary" id="an-add-friend">＋ Add</button></div>
      ${data.friends.length ? data.friends.map(friend => `<button class="an-friend-row" data-open-friend="${escapeHtml(friend.id)}"><span class="an-avatar">${escapeHtml((friend.name || '?').slice(0, 1).toUpperCase())}</span><span class="an-friend-info"><b>${escapeHtml(friend.name)}</b><small>${escapeHtml(friend.status || 'Adventurer')}</small></span><span class="an-chevron">›</span></button>`).join('') : '<div class="an-empty">No friends yet.<br>Add an adventurer to start building your network.</div>'}`;

    if (activeTab === 'messages') {
        const friend = data.friends.find(item => item.id === activeFriendId) || data.friends[0];
        if (!friend) return '<div class="an-empty">Add a friend first to start a conversation.</div>';
        activeFriendId = friend.id;
        const messages = data.messages[friend.id] || [];
        return `<div class="an-chat-head"><button id="an-back-friends">‹</button><span class="an-avatar">${escapeHtml(friend.name.slice(0, 1).toUpperCase())}</span><div><b>${escapeHtml(friend.name)}</b><small>${escapeHtml(friend.status || 'Adventurer')}</small></div></div>
          <div class="an-chat-log" id="an-chat-log">${messages.length ? messages.map(message => `<div class="an-bubble-wrap ${message.from === 'me' ? 'mine' : 'theirs'}"><div class="an-bubble">${escapeHtml(message.text)}</div><small>${timeLabel(message.time)}</small></div>`).join('') : '<div class="an-empty">No messages yet. Say hello!</div>'}</div>
          <form class="an-compose" id="an-send-form"><input id="an-message-input" maxlength="2000" autocomplete="off" placeholder="Write a message…" required><button class="an-primary" type="submit">Send</button></form>
          <p class="an-footnote">Local notes only. NPC messaging is not automated yet.</p>`;
    }

    if (activeTab === 'forum') return `
      <div class="an-page-heading"><div><div class="an-kicker">THE TOWN SQUARE</div><h2>Forum</h2></div><button class="an-primary" id="an-new-post">＋ Post</button></div>
      ${data.posts.length ? data.posts.map(post => `<article class="an-post"><div class="an-post-meta">${escapeHtml(post.author)} · ${timeLabel(post.time)}</div><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.body)}</p><div class="an-post-bottom"><span>♡ ${post.likes || 0}</span><span>${(post.comments || []).length} comments</span><button data-comment="${escapeHtml(post.id)}">Comment</button></div>${(post.comments || []).map(comment => `<div class="an-comment"><b>${escapeHtml(comment.author)}</b> ${escapeHtml(comment.body)}</div>`).join('')}</article>`).join('') : '<div class="an-empty">The forum is quiet for now. Start the first discussion!</div>'}`;

    if (activeTab === 'settings') return `
      <div class="an-page-heading"><div><div class="an-kicker">CONNECTION</div><h2>Story Sync</h2></div></div>
      <div class="an-context-card"><b>Active chat</b><p>${escapeHtml(currentChatLabel)}</p><small>Only qualifying events in the active SillyTavern chat are shown.</small></div>
      <label class="an-toggle-row"><span><b>Enable Story Sync</b><small>Read selective world-event markers from AI replies</small></span><input type="checkbox" id="an-sync-toggle" ${data.settings.syncEnabled ? 'checked' : ''}></label>
      <section class="an-section"><div class="an-section-title">SYSTEM PROMPT INSTRUCTION</div><p class="an-feed-note">Copy this instruction into your Arcadia RPG system prompt or an always-active Lorebook entry. Without it, the extension can listen to messages but the AI will not know how to publish network events.</p><textarea id="an-sync-prompt" class="an-prompt-box" readonly>${escapeHtml(SYNC_INSTRUCTION)}</textarea><button class="an-primary an-copy-prompt" id="an-copy-prompt">Copy instruction</button></section>
      <p class="an-footnote">The extension does not independently decide what happened. The AI must emit a valid event marker.</p>`;
    return '';
}
function renderEventCard(event) {
    const labels = { boss_defeated: 'BOSS DEFEATED', party_request: 'PARTY REQUEST', help_request: 'HELP REQUEST', rumor: 'RUMOR', world_news: 'WORLD NEWS' };
    const statuses = { open: 'OPEN', in_progress: 'IN PROGRESS', completed: 'COMPLETED', failed: 'FAILED', expired: 'EXPIRED' };
    return `<article class="an-world-event"><div class="an-event-top"><span>${escapeHtml(labels[event.kind] || 'WORLD EVENT')}</span><small>${timeLabel(event.time)}</small></div><h3>${escapeHtml(event.title || 'A message from the realm')}</h3><p>${escapeHtml(event.text || '')}</p><div class="an-event-meta">${escapeHtml(event.author || 'Unknown adventurer')} · ${escapeHtml(event.location || 'Unknown location')} · ${escapeHtml(statuses[event.status || 'open'] || 'OPEN')}</div></article>`;
}
function bindPageEvents() {
    root.querySelectorAll('[data-open-friend]').forEach(button => button.addEventListener('click', () => { activeFriendId = button.dataset.openFriend; activeTab = 'messages'; render(); }));
    root.querySelector('#an-add-friend')?.addEventListener('click', addFriend);
    root.querySelector('#an-back-friends')?.addEventListener('click', () => { activeTab = 'friends'; render(); });
    root.querySelector('#an-send-form')?.addEventListener('submit', event => {
        event.preventDefault(); const input = root.querySelector('#an-message-input'); const text = input.value.trim();
        if (!text || !activeFriendId) return;
        (data.messages[activeFriendId] ||= []).push({ id: id(), from: 'me', text, time: Date.now() }); persist(); render();
    });
    root.querySelector('#an-new-post')?.addEventListener('click', createPost);
    root.querySelectorAll('[data-comment]').forEach(button => button.addEventListener('click', () => addComment(button.dataset.comment)));
    root.querySelector('#an-sync-toggle')?.addEventListener('change', event => { data.settings.syncEnabled = event.target.checked; persist(); render(); });
    root.querySelector('#an-copy-prompt')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(SYNC_INSTRUCTION.trim()); root.querySelector('#an-copy-prompt').textContent = 'Copied!'; }
        catch { const box = root.querySelector('#an-sync-prompt'); box.focus(); box.select(); root.querySelector('#an-copy-prompt').textContent = 'Select and copy the text'; }
    });
}
function addFriend() {
    const name = prompt('Friend name:'); if (!name || !name.trim()) return;
    const cleanName = name.trim().slice(0, 60);
    if (data.friends.some(friend => friend.name.toLowerCase() === cleanName.toLowerCase())) { alert('This friend is already in your list.'); return; }
    const status = (prompt('Short status (optional):') || 'Adventurer').trim().slice(0, 100);
    const friend = { id: id(), name: cleanName, status }; data.friends.push(friend); activeFriendId = friend.id;
    notify('New friend added', `${cleanName} joined your friends list.`); activeTab = 'messages'; persist(); render();
}
function createPost() {
    const title = prompt('Post title:'); if (!title || !title.trim()) return;
    const body = prompt('What would you like to share?'); if (!body || !body.trim()) return;
    data.posts.unshift({ id: id(), author: data.profile.name, title: title.trim().slice(0, 100), body: body.trim().slice(0, 3000), time: Date.now(), likes: 0, comments: [] });
    notify('Forum post published', title.trim()); persist(); render();
}
function addComment(postId) {
    const post = data.posts.find(item => item.id === postId); if (!post) return;
    const body = prompt('Write a comment:'); if (!body || !body.trim()) return;
    post.comments ||= []; post.comments.push({ author: data.profile.name, body: body.trim().slice(0, 1000), time: Date.now() }); persist(); render();
}
function getActiveChatEvents() {
    return (data?.worldEvents || []).filter(event => event.chatKey === currentChatKey)
        .sort((a, b) => (b.time || 0) - (a.time || 0));
}
function processAssistantMessage(messageId) {
    if (!data?.settings?.syncEnabled) return;
    const context = getContext();
    const message = Array.isArray(context.chat) ? context.chat[Number(messageId)] : null;
    if (!message || message.is_user || typeof message.mes !== 'string') return;
    const text = message.mes;
    const regex = /<!--\s*ARCADIA_EVENT\s*([\s\S]*?)\s*-->/gi;
    let match; let changed = false;
    while ((match = regex.exec(text)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            const markers = Array.isArray(parsed) ? parsed : [parsed];
            for (const item of markers) {
                if (!item || typeof item !== 'object') continue;
                const action = item.action === 'update' ? 'update' : 'create';
                const eventId = String(item.event_id || '').trim().slice(0, 100);
                if (!eventId) continue;
                const existing = data.worldEvents.find(event => event.eventId === eventId && event.chatKey === currentChatKey);
                if (action === 'update') {
                    if (!existing) continue;
                    const allowedStatuses = ['open', 'in_progress', 'completed', 'failed', 'expired'];
                    if (allowedStatuses.includes(item.status)) existing.status = item.status;
                    if (typeof item.text === 'string' && item.text.trim()) existing.text = item.text.trim().slice(0, 600);
                    existing.updatedAt = Date.now();
                    changed = true;
                    continue;
                }
                const allowedKinds = ['boss_defeated', 'party_request', 'help_request', 'rumor', 'world_news'];
                if (!allowedKinds.includes(item.kind) || !String(item.text || '').trim()) continue;
                if (existing) continue;
                const status = ['open', 'in_progress', 'completed', 'failed', 'expired'].includes(item.status) ? item.status : 'open';
                data.worldEvents.unshift({
                    id: id(), eventId, kind: item.kind,
                    author: String(item.author || (item.kind === 'boss_defeated' ? 'Unknown adventurer' : 'Unknown adventurer')).slice(0, 80),
                    level: Number.isFinite(Number(item.level)) ? Number(item.level) : null,
                    location: String(item.location || 'Unknown location').slice(0, 100),
                    title: String(item.title || 'A message from the realm').slice(0, 140),
                    text: String(item.text).trim().slice(0, 600), status,
                    time: Date.now(), chatKey: currentChatKey,
                });
                changed = true;
            }
        } catch (error) { console.warn('[Arcadia Network] Invalid event marker in AI message.', error); }
    }
    if (changed) {
        data.worldEvents = data.worldEvents.slice(0, 200);
        notify('Arcadia Network updated', 'A qualifying world event was published or updated.');
        persist();
        if (root) render();
    }
}
function onChatChanged() {
    const context = getContext(); currentChatKey = getChatKey(context); currentChatLabel = getChatLabel(context);
    if (root) render();
}
function openPhone() { if (root) return; root = document.createElement('div'); root.id = 'arcadia-network-root'; document.body.appendChild(root); render(); }
function closePhone() { root?.remove(); root = null; }
function addLauncher() {
    if (document.getElementById('arcadia-network-launcher')) return;
    const button = document.createElement('button'); button.id = 'arcadia-network-launcher'; button.type = 'button'; button.title = 'Open Arcadia Network';
    button.innerHTML = '<span>✉</span><small>Arcadia</small>'; button.addEventListener('click', openPhone); document.body.appendChild(button);
}
function initialize() {
    data = getSettings();
    const context = getContext(); currentChatKey = getChatKey(context); currentChatLabel = getChatLabel(context);
    addLauncher();
    context.eventSource.on(context.event_types.MESSAGE_RECEIVED, processAssistantMessage);
    context.eventSource.on(context.event_types.CHAT_CHANGED, onChatChanged);
    console.info('[Arcadia Network] Story Sync v0.2.0 initialized.');
}
if (window.SillyTavern?.getContext) {
    const context = SillyTavern.getContext();
    context.eventSource.on(context.event_types.APP_READY, initialize);
} else {
    console.warn('[Arcadia Network] SillyTavern context is not available.');
}
