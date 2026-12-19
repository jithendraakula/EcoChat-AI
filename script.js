
// ============================================
// ECOCHAT AI - FAST STREAMING CHATBOT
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
// SEND BUTTON STATE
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
// PROCESS GEMINI STREAM EVENTS
// ============================================

function processStreamLine(line, onText) {
    line = line.replace(/\r$/, "");

    if (!line.startsWith("data:")) {
        return;
    }

    const payload = line.slice(5).trim();

    if (!payload || payload === "[DONE]") {
        return;
    }

    let data;

    try {
        data = JSON.parse(payload);
    } catch {
        throw new Error("Invalid data received from Gemini.");
    }

    if (data.error) {
        throw new Error(
            data.error.message || "Gemini generation failed."
        );
    }

    const parts =
        data.candidates?.[0]?.content?.parts || [];

    const text = parts
        .filter(part =>
            typeof part.text === "string" &&
            part.thought !== true
        )
        .map(part => part.text)
        .join("");

    if (text) {
        onText(text);
    }
}


// ============================================
// READ STREAM FROM WORKER
// ============================================

async function readGeminiStream(response, onText) {
    if (!response.body) {
        throw new Error("Response stream is unavailable.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let receivedText = false;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                break;
            }

            buffer += decoder.decode(value, {
                stream: true
            });

            const lines = buffer.split("\n");

            // Retain an incomplete line for the next chunk
            buffer = lines.pop() || "";

            for (const line of lines) {
                let gotText = false;

                processStreamLine(line, text => {
                    receivedText = true;
                    gotText = true;
                    onText(text);
                });

            }
        }

        // Process remaining decoded text
        buffer += decoder.decode();

        if (buffer.trim()) {
            processStreamLine(buffer, text => {
                receivedText = true;
                onText(text);
            });
        }

    } finally {
        reader.releaseLock();
    }

    if (!receivedText) {
        throw new Error(
            "Gemini finished without returning any text."
        );
    }
}


// ============================================
// SEND QUESTION TO GEMINI
// ============================================

async function sendMessage(text) {
    if (!text || isLoading) {
        return;
    }

    isLoading = true;
    messageInput.disabled = true;

    updateSendButton();

    addMessage(text, "user");

    const answer = addMessage(
        "Connecting to Gemini...",
        "assistant"
    );

    let hasReceivedText = false;

    const controller = new AbortController();

    // Prevent an indefinitely stuck request
    const timeout = setTimeout(() => {
        controller.abort();
    }, 90000);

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

        // Read errors returned by the Worker
        if (!response.ok) {
            const errorText = await response.text();

            let errorMessage = errorText;

            try {
                const errorData = JSON.parse(errorText);
                errorMessage =
                    errorData.error || errorText;
            } catch {}

            throw new Error(errorMessage);
        }

        const contentType =
            response.headers.get("Content-Type") || "";

        if (!contentType.includes("text/event-stream")) {
            throw new Error(
                "Worker did not return a streaming response."
            );
        }

        // Receive and display text as it arrives
        await readGeminiStream(response, chunk => {
            if (!hasReceivedText) {
                answer.content.textContent = "";
                hasReceivedText = true;
            }

            answer.content.textContent += chunk;

            chatMessages.scrollTop =
                chatMessages.scrollHeight;
        });

    } catch (error) {
        console.error("EcoChat error:", error);

        let message;

        if (error.name === "AbortError") {
            message = "Request timed out. Please try again.";
        } else {
            message = error.message;
        }

        answer.content.textContent =
            "Sorry! " + message;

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

    if (isLoading) {
        return;
    }

    const text = messageInput.value.trim();

    if (!text) {
        return;
    }

    messageInput.value = "";
    messageInput.style.height = "auto";

    updateSendButton();

    sendMessage(text);
});


// ============================================
// CLEAR CHAT
// ============================================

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


// ============================================
// SUGGESTED PROMPTS
// ============================================

document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", () => {
        if (isLoading) {
            return;
        }

        messageInput.value = button.dataset.prompt;

        updateSendButton();

        chatForm.requestSubmit();
    });
});


// ============================================
// INITIALIZE
// ============================================

updateSendButton();

console.log("EcoChat AI streaming chatbot ready.");
