
// ========================================
// ECOCHAT AI - MAIN JAVASCRIPT
// ========================================

// Cloudflare Worker URL
const WORKER_URL =
    "https://ecochat-api.jithendraakula.workers.dev";

// HTML Elements
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const chatMessages = document.getElementById("chatMessages");
const clearChatBtn = document.getElementById("clearChatBtn");
const welcomeCard = document.getElementById("welcomeCard");


// Application state
let isLoading = false;


// ========================================
// UPDATE SEND BUTTON
// ========================================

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


// ========================================
// DISPLAY MESSAGE
// ========================================

function addMessage(text, type) {

    welcomeCard.style.display = "none";

    const message = document.createElement("div");

    message.classList.add("message");

    message.classList.add(
        type === "user" ? "message-user" : "message-assistant"
    );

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


// ========================================
// SEND MESSAGE TO GEMINI THROUGH WORKER
// ========================================

async function sendMessage(text) {

    if (!text || isLoading) {
        return;
    }

    isLoading = true;

    updateSendButton();

    // Display user question
    addMessage(text, "user");

    // Display loading message
    const loadingMessage = addMessage(
        "Thinking...",
        "assistant"
    );

    try {

        // Send only the current question.
        // No chat history or database is used.

        const response = await fetch(WORKER_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: text
            })

        });

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.error || "Unable to connect to Gemini."
            );

        }

        if (!data.reply) {

            throw new Error(
                "No response received from Gemini."
            );

        }

        // Display AI response
        loadingMessage.content.textContent = data.reply;

    } catch (error) {

        console.error("Chatbot error:", error);

        loadingMessage.content.textContent =
            "Sorry! " + error.message;

        loadingMessage.container.classList.add("message-error");

    } finally {

        isLoading = false;

        messageInput.disabled = false;

        updateSendButton();

        messageInput.focus();

    }

}


// ========================================
// FORM SUBMISSION
// ========================================

chatForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (isLoading) {
        return;
    }

    const text = messageInput.value.trim();

    if (!text) {
        return;
    }

    messageInput.value = "";

    messageInput.style.height = "auto";

    await sendMessage(text);

});


// ========================================
// CLEAR CHAT
// ========================================

clearChatBtn.addEventListener("click", () => {

    if (isLoading) {
        return;
    }

    chatMessages.innerHTML = "";

    welcomeCard.style.display = "block";

    messageInput.value = "";

    messageInput.style.height = "auto";

    updateSendButton();

    messageInput.focus();

});


// ========================================
// SUGGESTION BUTTONS
// ========================================

document.querySelectorAll(".suggestion").forEach(button => {

    button.addEventListener("click", () => {

        const prompt = button.dataset.prompt;

        if (!isLoading && prompt) {

            messageInput.value = prompt;

            updateSendButton();

            chatForm.requestSubmit();

        }

    });

});


// ========================================
// INITIALIZATION
// ========================================

updateSendButton();

console.log("EcoChat AI initialized successfully.");
