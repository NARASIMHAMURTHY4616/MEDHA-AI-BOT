let currentChat = null;
let allChats = [];       // cache of chats from the last /api/chats fetch
let activeMenuChatId = null; // which chat's ⋮ menu owns the shared popup
let modalTargetChatId = null; // which chat a rename/delete modal is acting on

const chatList = document.getElementById("chatList");
const messages = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const newChatBtn = document.getElementById("newChatBtn");
const searchInput = document.getElementById("searchInput");

const chatItemMenu = document.getElementById("chatItemMenu");
const renameModal = document.getElementById("renameModal");
const renameInput = document.getElementById("renameInput");
const renameSaveBtn = document.getElementById("renameSaveBtn");
const deleteModal = document.getElementById("deleteModal");
const deleteConfirmBtn = document.getElementById("deleteConfirmBtn");

/* =========================================================
   LOAD / RENDER CHAT LIST
========================================================= */

async function loadChats() {
    const response = await fetch("/api/chats");
    const chats = await response.json();

    allChats = chats;

    renderChatList(filterChats(searchInput.value));

    if (!currentChat && chats.length > 0) {
        openChat(chats[0]._id);
    }
}

function filterChats(query) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return allChats;
    return allChats.filter(c => (c.title || "").toLowerCase().includes(q));
}

function renderChatList(chats) {
    chatList.innerHTML = "";

    if (chats.length === 0) {
        const empty = document.createElement("div");
        empty.className = "chat-list-empty";
        empty.textContent = allChats.length === 0 ? "No chats yet" : "No chats found";
        chatList.appendChild(empty);
        return;
    }

    chats.forEach(chat => {
        chatList.appendChild(buildChatItem(chat));
    });
}

function buildChatItem(chat) {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.dataset.chatId = chat._id;

    if (chat._id === currentChat) {
        item.classList.add("active");
    }

    const title = document.createElement("span");
    title.className = "chat-item-title";
    title.textContent = chat.title || "New Chat";

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "chat-item-menu-btn";
    menuBtn.innerHTML = "&#8942;"; // vertical ellipsis
    menuBtn.title = "Chat options";

    menuBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleChatMenu(chat._id, menuBtn);
    });

    item.appendChild(title);
    item.appendChild(menuBtn);

    item.addEventListener("click", () => {
        openChat(chat._id);
    });

    return item;
}

/* =========================================================
   THREE DOT POPUP MENU
========================================================= */

function toggleChatMenu(chatId, anchorBtn) {
    if (activeMenuChatId === chatId && !chatItemMenu.classList.contains("hidden")) {
        closeChatMenu();
        return;
    }

    activeMenuChatId = chatId;

    const rect = anchorBtn.getBoundingClientRect();

    chatItemMenu.style.top = `${rect.bottom + 6}px`;
    chatItemMenu.style.left = `${Math.max(rect.right - 170, 8)}px`;

    chatItemMenu.classList.remove("hidden");
    requestAnimationFrame(() => chatItemMenu.classList.add("open"));
}

function closeChatMenu() {
    chatItemMenu.classList.remove("open");
    chatItemMenu.classList.add("hidden");
    activeMenuChatId = null;
}

chatItemMenu.addEventListener("click", (event) => {
    const action = event.target.closest(".menu-option")?.dataset.action;
    if (!action || !activeMenuChatId) return;

    const chatId = activeMenuChatId;
    closeChatMenu();

    if (action === "rename") {
        openRenameModal(chatId);
    } else if (action === "delete") {
        openDeleteModal(chatId);
    }
});

// Close popup / modals on outside click
document.addEventListener("click", (event) => {
    if (!chatItemMenu.classList.contains("hidden") && !chatItemMenu.contains(event.target)) {
        closeChatMenu();
    }
});

// Close popup / modals on ESC
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    if (!chatItemMenu.classList.contains("hidden")) {
        closeChatMenu();
    }
    if (!renameModal.classList.contains("hidden")) {
        closeModal(renameModal);
    }
    if (!deleteModal.classList.contains("hidden")) {
        closeModal(deleteModal);
    }
});

/* =========================================================
   MODAL HELPERS
========================================================= */

function openModal(modal) {
    modal.classList.remove("hidden");
    requestAnimationFrame(() => modal.classList.add("open"));
}

function closeModal(modal) {
    modal.classList.remove("open");
    setTimeout(() => modal.classList.add("hidden"), 200);
}

document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => {
        closeModal(document.getElementById(btn.dataset.close));
    });
});

// Clicking the dark overlay (outside the modal card) closes it
[renameModal, deleteModal].forEach(overlay => {
    overlay.addEventListener("click", (event) => {
        if (event.target === overlay) {
            closeModal(overlay);
        }
    });
});

/* =========================================================
   RENAME CHAT
========================================================= */

function openRenameModal(chatId) {
    const chat = allChats.find(c => c._id === chatId);
    modalTargetChatId = chatId;
    renameInput.value = chat ? (chat.title || "") : "";
    openModal(renameModal);
    setTimeout(() => renameInput.focus(), 50);
}

async function saveRename() {
    const chatId = modalTargetChatId;
    const title = renameInput.value.trim();

    if (!chatId || !title) {
        closeModal(renameModal);
        return;
    }

    const response = await fetch(`/api/chat/${chatId}/title`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title })
    });

    if (response.ok) {
        const cached = allChats.find(c => c._id === chatId);
        if (cached) cached.title = title.slice(0, 40);
        renderChatList(filterChats(searchInput.value));
    }

    closeModal(renameModal);
}

renameSaveBtn.addEventListener("click", saveRename);

renameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        saveRename();
    }
});

/* =========================================================
   DELETE CHAT
========================================================= */

function openDeleteModal(chatId) {
    modalTargetChatId = chatId;
    openModal(deleteModal);
}

async function confirmDelete() {
    const chatId = modalTargetChatId;
    if (!chatId) {
        closeModal(deleteModal);
        return;
    }

    const response = await fetch(`/api/chat/${chatId}`, { method: "DELETE" });

    if (response.ok) {
        allChats = allChats.filter(c => c._id !== chatId);

        const wasActive = currentChat === chatId;
        closeModal(deleteModal);

        if (wasActive) {
            currentChat = null;

            if (allChats.length > 0) {
                openChat(allChats[0]._id);
            } else {
                await newChat();
            }
        } else {
            renderChatList(filterChats(searchInput.value));
        }
    } else {
        closeModal(deleteModal);
    }
}

deleteConfirmBtn.addEventListener("click", confirmDelete);

/* =========================================================
   SEARCH
========================================================= */

searchInput.addEventListener("input", () => {
    renderChatList(filterChats(searchInput.value));
});

/* =========================================================
   CREATE / OPEN CHAT
========================================================= */

async function newChat() {
    const response = await fetch("/api/chat/new", {
        method: "POST"
    });

    const chat = await response.json();

    currentChat = chat._id;
    renderMessages([]);

    await loadChats();
}

async function openChat(chatId) {
    currentChat = chatId;

    const response = await fetch(`/api/chat/${chatId}`);
    const chat = await response.json();

    renderMessages(chat.messages || []);

    renderChatList(filterChats(searchInput.value));
}

/* =========================================================
   RENDER MESSAGES
========================================================= */

function renderMessages(chatMessages) {
    messages.innerHTML = "";

    if (!chatMessages || chatMessages.length === 0) {
        showEmptyState();
        return;
    }

    chatMessages.forEach(msg => {
        addMessage(msg.role, msg.content);
    });

    scrollBottom();
}

function showEmptyState() {
    messages.innerHTML = "";

    const empty = document.createElement("div");
    empty.className = "empty-chat";
    empty.innerHTML = `
        <h2>MEDHA-AI-BOT</h2>
        <p>Start the conversation by sending a message below.</p>
    `;

    messages.appendChild(empty);
}

function addMessage(role, text) {
    // Remove empty-state placeholder if present
    const emptyState = messages.querySelector(".empty-chat");
    if (emptyState) emptyState.remove();

    const div = document.createElement("div");
    div.className = `message ${role}`;

    div.innerHTML = marked.parse(text);

    div.querySelectorAll("pre code").forEach((block) => {
        hljs.highlightElement(block);
    });

    if (role === "assistant") {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "copy-btn";
        copyBtn.textContent = "Copy";

        copyBtn.addEventListener("click", () => {
            navigator.clipboard.writeText(text).then(() => {
                copyBtn.textContent = "Copied!";
                setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
            });
        });

        div.appendChild(copyBtn);
    }

    messages.appendChild(div);

    scrollBottom();
}

/* =========================================================
   SEND MESSAGE
========================================================= */

async function sendMessage() {

    if (!currentChat) {
        await newChat();
    }

    const text = messageInput.value.trim();

    if (text === "") return;

    addMessage("user", text);

    messageInput.value = "";
    messageInput.style.height = "auto";

    const typing = document.createElement("div");
    typing.className = "typing";
    typing.textContent = "Thinking";

    messages.appendChild(typing);

    scrollBottom();

    const response = await fetch(`/api/chat/${currentChat}/message`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            message: text
        })
    });

    const data = await response.json();

    typing.remove();

    if (data.reply) {
        addMessage("assistant", data.reply);
    } else {
        addMessage("assistant", "An error occurred.");
    }

    await loadChats();
}

/* =========================================================
   SCROLL
========================================================= */

function scrollBottom() {
    messages.scrollTop = messages.scrollHeight;
}

/* =========================================================
   EVENTS
========================================================= */

sendBtn.addEventListener("click", sendMessage);

newChatBtn.addEventListener("click", newChat);

messageInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = messageInput.scrollHeight + "px";
});

/* =========================================================
   THEME TOGGLE
========================================================= */

const themeBtn = document.getElementById("themeToggle");

const savedTheme = localStorage.getItem("theme");

if (savedTheme === "light") {
    document.body.classList.add("light");
    themeBtn.textContent = "☀️";
}

themeBtn.addEventListener("click", () => {
    document.body.classList.toggle("light");

    if (document.body.classList.contains("light")) {
        themeBtn.textContent = "☀️";
        localStorage.setItem("theme", "light");
    } else {
        themeBtn.textContent = "🌙";
        localStorage.setItem("theme", "dark");
    }
});

/* =========================================================
   INITIAL LOAD
========================================================= */

loadChats();
