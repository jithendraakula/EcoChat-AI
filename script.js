
// ============================================
// ECOCHAT AI - CHATGPT STYLE INPUT EXPERIENCE
// ============================================

const WORKER_URL =
    "https://ecochat-api.jithendraakula.workers.dev";

const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const chatMessages = document.getElementById("chatMessages");
const clearChatBtn = document.getElementById("clearChatBtn");
const welcomeCard = document.getElementById("welcomeCard");

let isLoading = false;


// ============================================
// AUTO FOCUS INPUT
// ============================================

function focusInput() {
    if (!isLoading) {
        messageInput.focus({ preventScroll: true });
    }
}

// Focus immediately when page opens
window.addEventListener("load", () => {
    focusInput();
});

// Also focus when returning to the tab
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        focusInput();
    }
});


// ============================================
// SEND BUTTON STATE
// ============================================

function updateSendButton() {
    sendButton.disabled =
        isLoading || !messageInput.value.trim();
}


// ============================================
// AUTO RESIZE INPUT
// ============================================

function resizeInput() {
    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 130) + "px";

    updateSendButton();
}

messageInput.addEventListener("input", resizeInput);


// ============================================
// DISPLAY MESSAGE
// ============================================

function addMessage(text, type) {

    welcomeCard.style.display = "none";

    const message = document.createElement("div");

    message.className =
        "message " +
        (type === "user"
            ? "message-user"
            : "message-assistant");

    const label = document.createElement("div");

    label.className = "message-label";

    label.textContent =
        type === "user" ? "You" : "✦ EcoChat AI";

    const content = document.createElement("div");

    content.className = "message-content";
    content.textContent = text;

    message.appendChild(label);
    message.appendChild(content);

    chatMessages.appendChild(message);

    message.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });

    return {
        container: message,
        content: content
    };
}


function renderMarkdown(element, text) {

    if (window.marked && window.DOMPurify) {

        const html = window.marked.parse(text, {
            breaks: true,
            gfm: true
        });

        element.innerHTML =
            window.DOMPurify.sanitize(html);

    } else {
        // Safe fallback if libraries fail to load
        element.textContent = text;
    }
}

// ============================================
// SEND MESSAGE TO GEMINI
// ============================================

async function sendMessage(text) {

    if (!text || isLoading) return;

    isLoading = true;

    messageInput.disabled = true;
    updateSendButton();

    addMessage(text, "user");

    const answer = addMessage(
        "Thinking...",
        "assistant"
    );

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, 60000);

    try {

        const response = await fetch(WORKER_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: text
            }),

            signal: controller.signal

        });

        const rawResponse = await response.text();

        let data;

        try {
            data = JSON.parse(rawResponse);
        } catch {
            throw new Error(
                "Invalid response from chatbot server."
            );
        }

        if (!response.ok) {
            throw new Error(
                data.error || "Gemini request failed."
            );
        }

        if (!data.reply) {
            throw new Error(
                data.error || "No response received."
            );
        }

      renderMarkdown(answer.content, data.reply);

    } catch (error) {

        console.error("EcoChat error:", error);

        answer.content.textContent =
            error.name === "AbortError"
                ? "Request timed out. Please try again."
                : "Sorry! " + error.message;

        answer.container.classList.add("message-error");

    } finally {

        clearTimeout(timeout);

        isLoading = false;

        messageInput.disabled = false;

        updateSendButton();

        // Automatically return focus after the response
        focusInput();
    }
}


// ============================================
// ENTER TO SEND
// SHIFT + ENTER FOR NEW LINE
// ============================================

messageInput.addEventListener("keydown", event => {

    if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing
    ) {

        event.preventDefault();

        if (!isLoading && messageInput.value.trim()) {
            chatForm.requestSubmit();
        }

    }

});


// ============================================
// FORM SUBMISSION
// ============================================

chatForm.addEventListener("submit", event => {

    event.preventDefault();

    if (isLoading) return;

    const text = messageInput.value.trim();

    if (!text) return;

    messageInput.value = "";

    messageInput.style.height = "auto";

    updateSendButton();

    sendMessage(text);

});


// ============================================
// CLICK EMPTY CHAT AREA TO FOCUS
// ============================================

document.addEventListener("pointerdown", event => {

    const clickedElement = event.target;

    const interactive = clickedElement.closest(
        "button, input, textarea, a, select, [contenteditable='true']"
    );

    if (!interactive) {
        focusInput();
    }

});


// ============================================
// TYPE ANYWHERE TO START WRITING
// ============================================

document.addEventListener("keydown", event => {

    const activeElement = document.activeElement;

    const isEditable =
        activeElement === messageInput ||
        activeElement?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
            activeElement?.tagName
        );

    if (isEditable) return;

    // Do not interfere with keyboard shortcuts
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    // Do not interfere with buttons or links
    if (
        activeElement?.closest?.(
            "button, a, [role='button']"
        )
    ) return;

    // Capture normal typed characters
    if (event.key.length === 1 && !event.isComposing) {

        event.preventDefault();

        focusInput();

        const end = messageInput.value.length;

        messageInput.setRangeText(
            event.key,
            end,
            end,
            "end"
        );

        resizeInput();
    }

});


// ============================================
// CLEAR CHAT
// ============================================

clearChatBtn.addEventListener("click", () => {

    if (isLoading) return;

    chatMessages.innerHTML = "";

    welcomeCard.style.display = "block";

    messageInput.value = "";

    messageInput.style.height = "auto";

    updateSendButton();

    focusInput();

});


// ============================================
// SUGGESTED QUESTIONS
// ============================================

document.querySelectorAll(".suggestion").forEach(button => {

    button.addEventListener("click", () => {

        if (isLoading) return;

        messageInput.value = button.dataset.prompt;

        updateSendButton();

        chatForm.requestSubmit();

    });

});


// ============================================
// INITIALIZE
// ============================================

updateSendButton();

focusInput();

console.log("EcoChat AI ready - keyboard input enabled.");
