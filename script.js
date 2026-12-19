
// ============================================
// ECOCHAT AI - COPY, REGENERATE & CODE HIGHLIGHT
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
// INPUT AND BUTTON CONTROLS
// ============================================

function updateSendButton() {
    sendButton.disabled =
        isLoading || !messageInput.value.trim();
}

function focusInput() {
    if (!isLoading && !document.hidden) {
        messageInput.focus({ preventScroll: true });
    }
}

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 130) + "px";

    updateSendButton();
});

function setLoading(value) {
    isLoading = value;
    messageInput.disabled = value;

    document.querySelectorAll(".regenerate-button")
        .forEach(button => {
            button.disabled = value;
        });

    updateSendButton();
}


// ============================================
// COPY TO CLIPBOARD
// ============================================

async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }

    // Fallback for browsers without Clipboard API
    const temporary = document.createElement("textarea");

    temporary.value = text;
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";

    document.body.appendChild(temporary);

    temporary.select();

    const copied = document.execCommand("copy");

    temporary.remove();

    if (!copied) {
        throw new Error("Unable to copy text.");
    }
}


// ============================================
// MARKDOWN RENDERING AND SYNTAX HIGHLIGHTING
// ============================================

function renderMarkdown(element, markdown) {

    // Safe fallback if libraries fail to load
    if (
        !window.marked ||
        !window.DOMPurify
    ) {
        element.textContent = markdown;
        return;
    }

    const html = window.marked.parse(markdown, {
        breaks: true,
        gfm: true
    });

    // Sanitize HTML before inserting into the page
    element.innerHTML = window.DOMPurify.sanitize(html, {
        USE_PROFILES: {
            html: true
        }
    });

    // Highlight programming code
    element.querySelectorAll("pre code").forEach(code => {

        if (window.hljs) {

            // Handle common language aliases
            const aliases = {
                "py": "python",
                "js": "javascript",
                "ts": "typescript",
                "cpp": "cpp",
                "c++": "cpp",
                "c#": "csharp",
                "sh": "bash"
            };

            const languageClass = Array.from(code.classList)
                .find(name => name.startsWith("language-"));

            if (languageClass) {
                const original = languageClass.replace(
                    "language-", ""
                );

                const language = aliases[original] || original;

                if (window.hljs.getLanguage(language)) {
                    code.classList.remove(languageClass);
                    code.classList.add("language-" + language);
                } else {
                    code.classList.remove(languageClass);
                }
            }

            try {
                window.hljs.highlightElement(code);
            } catch (error) {
                console.warn("Code highlighting error:", error);
            }
        }

        // Add a wrapper and individual copy button
        const pre = code.closest("pre");

        if (!pre || pre.parentElement.classList.contains("code-block-wrapper")) {
            return;
        }

        const wrapper = document.createElement("div");
        wrapper.className = "code-block-wrapper";

        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(pre);

        const codeCopyButton = document.createElement("button");

        codeCopyButton.type = "button";
        codeCopyButton.className = "code-copy-button";
        codeCopyButton.textContent = "Copy code";

        codeCopyButton.addEventListener("click", async () => {
            try {
                await copyText(code.innerText);

                codeCopyButton.textContent = "Copied!";

                setTimeout(() => {
                    codeCopyButton.textContent = "Copy code";
                }, 1500);

            } catch (error) {
                codeCopyButton.textContent = "Copy failed";
            }
        });

        wrapper.appendChild(codeCopyButton);
    });
}


// ============================================
// CREATE MESSAGE
// ============================================

function addMessage(text, type, prompt = "") {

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

    if (type === "assistant") {
        renderMarkdown(content, text);
    } else {
        content.textContent = text;
    }

    message.appendChild(label);
    message.appendChild(content);

    const result = {
        container: message,
        content: content,
        prompt: prompt
    };

    // Add response actions only to AI messages
    if (type === "assistant") {

        const actions = document.createElement("div");
        actions.className = "message-actions";

        const copyButton = document.createElement("button");

        copyButton.type = "button";
        copyButton.className = "response-action copy-button";
        copyButton.textContent = "▢ Copy";
        copyButton.disabled = !prompt;

        copyButton.addEventListener("click", async () => {

            try {
                await copyText(content.innerText);

                copyButton.textContent = "✓ Copied";

                setTimeout(() => {
                    copyButton.textContent = "▢ Copy";
                }, 1500);

            } catch {
                copyButton.textContent = "Copy failed";
            }
        });

        const regenerateButton = document.createElement("button");

        regenerateButton.type = "button";
        regenerateButton.className =
            "response-action regenerate-button";

        regenerateButton.textContent = "↻ Regenerate";
        regenerateButton.disabled = !prompt;

        regenerateButton.addEventListener("click", () => {
            regenerateResponse(prompt, result);
        });

        actions.appendChild(copyButton);
        actions.appendChild(regenerateButton);

        message.appendChild(actions);

        result.copyButton = copyButton;
        result.regenerateButton = regenerateButton;
    }

    chatMessages.appendChild(message);

    message.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });

    return result;
}


// ============================================
// REQUEST GEMINI RESPONSE
// ============================================

async function generateResponse(prompt, answerMessage) {

    if (isLoading) return;

    setLoading(true);

    answerMessage.content.textContent = "Thinking...";

    answerMessage.container.classList.remove("message-error");

    answerMessage.copyButton.disabled = true;
    answerMessage.regenerateButton.disabled = true;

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
                message: prompt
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
                "No answer received from Gemini."
            );
        }

        // Save response only in current page memory
        answerMessage.rawResponse = data.reply;

        // Render Markdown and highlighted code
        renderMarkdown(
            answerMessage.content,
            data.reply
        );

        answerMessage.copyButton.disabled = false;

    } catch (error) {

        console.error("EcoChat error:", error);

        answerMessage.content.textContent =
            error.name === "AbortError"
                ? "Request timed out. Please try again."
                : "Sorry! " + error.message;

        answerMessage.container.classList.add("message-error");

        // Allow retry using the original question
        answerMessage.regenerateButton.disabled = false;

    } finally {

        clearTimeout(timeout);

        setLoading(false);

        focusInput();
    }
}


// ============================================
// SEND NEW MESSAGE
// ============================================

async function sendMessage(prompt) {

    if (!prompt || isLoading) return;

    addMessage(prompt, "user");

    const answerMessage = addMessage(
        "Thinking...",
        "assistant",
        prompt
    );

    await generateResponse(prompt, answerMessage);
}


// ============================================
// REGENERATE EXISTING RESPONSE
// ============================================

async function regenerateResponse(prompt, answerMessage) {

    if (!prompt || isLoading) return;

    await generateResponse(prompt, answerMessage);
}


// ============================================
// FORM SUBMISSION
// ============================================

chatForm.addEventListener("submit", event => {

    event.preventDefault();

    if (isLoading) return;

    const prompt = messageInput.value.trim();

    if (!prompt) return;

    messageInput.value = "";
    messageInput.style.height = "auto";

    updateSendButton();

    sendMessage(prompt);
});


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

window.addEventListener("load", focusInput);

console.log("EcoChat AI: Copy, regenerate and code highlighting enabled.");
