
// ============================================
// ECOCHAT AI - JSON RESPONSE VERSION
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
// SEND BUTTON
// ============================================

function updateSendButton() {
    sendButton.disabled =
        isLoading || !messageInput.value.trim();
}

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 130) + "px";

    updateSendButton();
});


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


// ============================================
// SEND MESSAGE TO CLOUDFLARE WORKER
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

        // Read normal JSON response
        const rawResponse = await response.text();

        let data;

        try {
            data = JSON.parse(rawResponse);
        } catch {
            throw new Error(
                "Worker returned an invalid response. Check Cloudflare deployment."
            );
        }

        if (!response.ok) {
            throw new Error(
                data.error || "Gemini API request failed."
            );
        }

        if (!data.reply) {
            throw new Error(
                data.error || "Gemini returned an empty response."
            );
        }

        // Display Gemini answer
        answer.content.textContent = data.reply;

    } catch (error) {

        console.error("EcoChat error:", error);

        if (error.name === "AbortError") {
            answer.content.textContent =
                "Request timed out. Please try again.";
        } else {
            answer.content.textContent =
                "Sorry! " + error.message;
        }

        answer.container.classList.add("message-error");

    } finally {

        clearTimeout(timeout);

        isLoading = false;
        messageInput.disabled = false;

        updateSendButton();
        messageInput.focus();
    }
}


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
// CLEAR CHAT
// ============================================

clearChatBtn.addEventListener("click", () => {
    if (isLoading) return;

    chatMessages.innerHTML = "";

    welcomeCard.style.display = "block";

    messageInput.value = "";
    messageInput.style.height = "auto";

    updateSendButton();
    messageInput.focus();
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
// INITIALIZATION
// ============================================

updateSendButton();

console.log("EcoChat AI initialized successfully.");
