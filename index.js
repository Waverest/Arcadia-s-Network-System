const MODULE_NAME = 'arcadia_network';
const DEFAULT_DATA = {
    version: 1,
    profile: { name: 'Adventurer', status: 'Exploring Arcadia' },
    friends: [],
    messages: {},
    posts: [],
    notifications: []
};

let data;
let root;
let activeTab = 'home';
let activeFriendId = null;

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function getSettings() {
    const context = SillyTavern.getContext();
    if (!context.extensionSettings[MODULE_NAME]) {
        context.extensionSettings[MODULE_NAME] = clone(DEFAULT_DATA);
    }
    const saved = context.extensionSettings[MODULE_NAME];
    for (const [key, value] of Object.entries(DEFAULT_DATA)) {
        if (saved[key] === undefined) saved[key] = clone(value);
    }
    return saved;
}

function persist() {
    SillyTavern.getContext().saveSettingsDebounced();
}

function id() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

function timeLabel(timestamp) {
    try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' }).format(new Date(timestamp));
    } catch {
        return '';
    }
}

function notify(title, body) {
    data.notifications.unshift({ id: id(), title, body, time: Date.now(), read: false });
    data.notifications = data.notifications.slice(0, 100);
    persist();
}

function unreadCount() {
    return data.notifications.filter(item => !item.read).length;
}

function render() {
    if (!root) return;
    const tabs = [
        ['home', '⌂', 'Home'], ['friends', '♧', 'Friends'], ['messages', '✉', 'Messages'],
        ['forum', '▤', 'Forum'], ['news', '◈', 'News'], ['alerts', '♢', `Alerts${unreadCount() ? ` (${unreadCount()})` : ''}`]
    ];
    root.innerHTML = `
      <div class="an-device">
        <header class="an-topbar"><div><div class="an-brand">ARC<strong>ADIA</strong> <span>NETWORK</span></div><div class="an-subtitle">A world connected</div></div><button class="an-close" type="button" aria-label="Close">×</button></header>
        <main class="an-main">${renderPage()}</main>
        <nav class="an-nav">${tabs.map(([key, icon, label]) => `<button type="button" data-tab="${key}" class="${activeTab === key ? 'active' : ''}"><span>${icon}</span><small>${label}</small></button>`).join('')}</nav>
      </div>`;
    root.querySelector('.an-close').addEventListener('click', closePhone);
    root.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => { activeTab = button.dataset.tab; render(); }));
    bindPageEvents();
}

function renderPage() {
    if (activeTab === 'home') return `
      <section class="an-welcome"><div class="an-kicker">WELCOME BACK</div><h1>${escapeHtml(data.profile.name)}</h1><p>${escapeHtml(data.profile.status)}</p></section>
      <div class="an-stat-grid"><div><strong>${data.friends.length}</strong><span>Friends</span></div><div><strong>${Object.values(data.messages).reduce((n, list) => n + list.length, 0)}</strong><span>Messages</span></div><div><strong>${data.posts.length}</strong><span>Forum posts</span></div></div>
      <section class="an-section"><div class="an-section-title">QUICK ACCESS</div><div class="an-shortcuts"><button data-go="friends">♧<span>Friends</span></button><button data-go="messages">✉<span>Messages</span></button><button data-go="forum">▤<span>Forum</span></button><button data-go="news">◈<span>News</span></button></div></section>
      <section class="an-section"><div class="an-section-title">RECENT ACTIVITY</div>${data.notifications.length ? data.notifications.slice(0, 3).map(item => `<article class="an-activity"><b>${escapeHtml(item.title)}</b><p>${escapeHtml(item.body)}</p><small>${timeLabel(item.time)}</small></article>`).join('') : '<div class="an-empty">Your adventures are just beginning. New activity will appear here.</div>'}</section>
      <p class="an-footnote">Prototype v0.1 · Local data on this SillyTavern profile</p>`;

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
          <p class="an-footnote">Messages are local notes for now. NPCs do not send AI-generated replies automatically in this version.</p>`;
    }

    if (activeTab === 'forum') return `
      <div class="an-page-heading"><div><div class="an-kicker">THE TOWN SQUARE</div><h2>Forum</h2></div><button class="an-primary" id="an-new-post">＋ Post</button></div>
      ${data.posts.length ? data.posts.map(post => `<article class="an-post"><div class="an-post-meta">${escapeHtml(post.author)} · ${timeLabel(post.time)}</div><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.body)}</p><div class="an-post-bottom"><span>♡ ${post.likes || 0}</span><span>${(post.comments || []).length} comments</span><button data-comment="${escapeHtml(post.id)}">Comment</button></div>${(post.comments || []).map(comment => `<div class="an-comment"><b>${escapeHtml(comment.author)}</b> ${escapeHtml(comment.body)}</div>`).join('')}</article>`).join('') : '<div class="an-empty">The forum is quiet for now. Start the first discussion!</div>'}`;

    if (activeTab === 'news') return `
      <div class="an-page-heading"><div><div class="an-kicker">ACROSS THE REALM</div><h2>News</h2></div></div>
      <div class="an-empty">No news bulletins have arrived yet.<br><small>World events and regional reports can be connected in a later version.</small></div>`;

    if (activeTab === 'alerts') return `
      <div class="an-page-heading"><div><div class="an-kicker">KEEP IN TOUCH</div><h2>Notifications</h2></div><button class="an-quiet" id="an-read-all">Mark all read</button></div>
      ${data.notifications.length ? data.notifications.map(item => `<article class="an-notice ${item.read ? '' : 'unread'}"><b>${escapeHtml(item.title)}</b><p>${escapeHtml(item.body)}</p><small>${timeLabel(item.time)}</small></article>`).join('') : '<div class="an-empty">You are all caught up.</div>'}`;
    return '';
}

function bindPageEvents() {
    root.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => { activeTab = button.dataset.go; render(); }));
    root.querySelector('#an-add-friend')?.addEventListener('click', addFriend);
    root.querySelectorAll('[data-open-friend]').forEach(button => button.addEventListener('click', () => { activeFriendId = button.dataset.openFriend; activeTab = 'messages'; render(); }));
    root.querySelector('#an-back-friends')?.addEventListener('click', () => { activeTab = 'friends'; render(); });
    root.querySelector('#an-send-form')?.addEventListener('submit', event => {
        event.preventDefault();
        const input = root.querySelector('#an-message-input');
        const text = input.value.trim();
        if (!text || !activeFriendId) return;
        const list = data.messages[activeFriendId] ||= [];
        list.push({ id: id(), from: 'me', text, time: Date.now() });
        persist();
        render();
        const log = root.querySelector('#an-chat-log');
        if (log) log.scrollTop = log.scrollHeight;
    });
    root.querySelector('#an-new-post')?.addEventListener('click', createPost);
    root.querySelectorAll('[data-comment]').forEach(button => button.addEventListener('click', () => addComment(button.dataset.comment)));
    root.querySelector('#an-read-all')?.addEventListener('click', () => { data.notifications.forEach(item => item.read = true); persist(); render(); });
}

function addFriend() {
    const name = prompt('Friend name:');
    if (!name || !name.trim()) return;
    const cleanName = name.trim().slice(0, 60);
    if (data.friends.some(friend => friend.name.toLowerCase() === cleanName.toLowerCase())) {
        alert('This friend is already in your list.');
        return;
    }
    const status = (prompt('Short status (optional):') || 'Adventurer').trim().slice(0, 100);
    const friend = { id: id(), name: cleanName, status };
    data.friends.push(friend);
    activeFriendId = friend.id;
    notify('New friend added', `${cleanName} joined your friends list.`);
    activeTab = 'messages';
    persist();
    render();
}

function createPost() {
    const title = prompt('Post title:');
    if (!title || !title.trim()) return;
    const body = prompt('What would you like to share?');
    if (!body || !body.trim()) return;
    data.posts.unshift({ id: id(), author: data.profile.name, title: title.trim().slice(0, 100), body: body.trim().slice(0, 3000), time: Date.now(), likes: 0, comments: [] });
    notify('Forum post published', title.trim());
    persist();
    render();
}

function addComment(postId) {
    const post = data.posts.find(item => item.id === postId);
    if (!post) return;
    const body = prompt('Write a comment:');
    if (!body || !body.trim()) return;
    post.comments ||= [];
    post.comments.push({ author: data.profile.name, body: body.trim().slice(0, 1000), time: Date.now() });
    persist();
    render();
}

function openPhone() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'arcadia-network-root';
    document.body.appendChild(root);
    render();
}

function closePhone() {
    root?.remove();
    root = null;
}

function addLauncher() {
    if (document.getElementById('arcadia-network-launcher')) return;
    const button = document.createElement('button');
    button.id = 'arcadia-network-launcher';
    button.type = 'button';
    button.title = 'Open Arcadia Network';
    button.innerHTML = '<span>✉</span><small>Arcadia</small>';
    button.addEventListener('click', openPhone);
    document.body.appendChild(button);
}

function initialize() {
    data = getSettings();
    addLauncher();
}

if (window.SillyTavern?.getContext) {
    const context = SillyTavern.getContext();
    context.eventSource.on(context.event_types.APP_READY, initialize);
} else {
    console.warn('[Arcadia Network] SillyTavern context is not available.');
}
