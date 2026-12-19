
const WORKER_URL =
    "https://ecochat-api.jithendraakula.workers.dev";

const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const chatMessages = document.getElementById("chatMessages");
const clearChatBtn = document.getElementById("clearChatBtn");
const welcomeCard = document.getElementById("welcomeCard");

let isLoading = false;

function updateSendButton() {
    sendButton.disabled =
        isLoading || !messageInput.value.trim();
}

function addMessage(text, type) {
    welcomeCard.style.display = "none";

    const message = document.createElement("div");
    message.className =
        "message " +
        (type === "user" ? "message-user" : "message-assistant");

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

    return { container: message, content };
}

async function sendMessage(text) {
    if (!text || isLoading) return;

    isLoading = true;
    messageInput.disabled = true;
    updateSendButton();

    addMessage(text, "user");

    const loading = addMessage("Connecting to Gemini...", "assistant");

    const controller = new AbortController();

    const timeoutId = setTimeout(
        () => controller.abort(),
        50000
    );

    try {
        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "text/plain;charset=UTF-8"
            },
            body: JSON.stringify({ message: text }),
            signal: controller.signal
        });

        const raw = await response.text();

        let data;

        try {
            data = JSON.parse(raw);
        } catch {
            throw new Error(
                `Invalid server response (HTTP ${response.status}).`
            );
        }

        if (!response.ok) {
            throw new Error(
                data.error || `Server error: ${response.status}`
            );
        }

        if (!data.reply) {
            throw new Error("Gemini returned an empty answer.");
        }

        loading.content.textContent = data.reply;

    } catch (error) {
        console.error("EcoChat error:", error);

        loading.content.textContent =
            error.name === "AbortError"
                ? "Request timed out. Please try again."
                : "Error: " + error.message;

        loading.container.classList.add("message-error");

    } finally {
        clearTimeout(timeoutId);

        isLoading = false;
        messageInput.disabled = false;

        updateSendButton();
        messageInput.focus();
    }
}

// Send message
chatForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (isLoading) return;

    const text = messageInput.value.trim();

    if (!text) return;

    messageInput.value = "";
    messageInput.style.height = "auto";

    await sendMessage(text);
});

// Input handling
messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 130) + "px";

    updateSendButton();
});

// Enter to send
messageInput.addEventListener("keydown", event => {
    if (
        event.key === "Enter" &&
        !event.shiftKey
    ) {
        event.preventDefault();
        chatForm.requestSubmit();
    }
});

// Clear chat
clearChatBtn.addEventListener("click", () => {
    if (isLoading) return;

    chatMessages.innerHTML = "";
    welcomeCard.style.display = "block";

    messageInput.value = "";
    messageInput.style.height = "auto";

    updateSendButton();
});

// Suggested questions
document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", () => {
        if (isLoading) return;

        messageInput.value = button.dataset.prompt;
        updateSendButton();

        chatForm.requestSubmit();
    });
});

updateSendButton();

console.log("EcoChat AI ready.");
