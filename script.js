
// ============================================
// ECOCHAT AI - COMPLETE STREAMING CHATBOT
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
// INPUT CONTROLS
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
// MARKDOWN + CODE FORMATTING
// ============================================

function renderMarkdown(element, markdown) {

    if (!window.marked || !window.DOMPurify) {

        element.textContent = markdown;

        console.error("Markdown libraries unavailable.");

        return;

    }


    const html = window.marked.parse(markdown, {
        breaks: true,
        gfm: true
    });


    element.innerHTML =
        window.DOMPurify.sanitize(html);


    // Highlight programming code
    element.querySelectorAll("pre code").forEach(code => {

        if (window.hljs) {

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

                const original =
                    languageClass.replace("language-", "");

                const language =
                    aliases[original] || original;

                code.classList.remove(languageClass);

                if (window.hljs.getLanguage(language)) {
                    code.classList.add("language-" + language);
                }

            }

            try {
                window.hljs.highlightElement(code);
            } catch (error) {
                console.warn("Highlight error:", error);
            }

        }


        // Create individual code copy button
        const pre = code.closest("pre");

        if (!pre || !pre.parentNode) return;

        const wrapper = document.createElement("div");

        wrapper.className = "code-block-wrapper";

        pre.parentNode.insertBefore(wrapper, pre);

        wrapper.appendChild(pre);

        const codeCopyButton =
            document.createElement("button");

        codeCopyButton.type = "button";

        codeCopyButton.className = "code-copy-button";

        codeCopyButton.textContent = "Copy code";

        codeCopyButton.addEventListener("click", async () => {

            try {

                await copyText(code.textContent);

                codeCopyButton.textContent = "Copied!";

                setTimeout(() => {
                    codeCopyButton.textContent = "Copy code";
                }, 1500);

            } catch {
                codeCopyButton.textContent = "Copy failed";
            }

        });

        wrapper.appendChild(codeCopyButton);

    });

}


// ============================================
// DISPLAY MESSAGE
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
        prompt: prompt,
        rawResponse: ""
    };


    // Response action buttons
    if (type === "assistant") {

        const actions = document.createElement("div");

        actions.className = "message-actions";


        // Copy complete response
        const copyButton = document.createElement("button");

        copyButton.type = "button";

        copyButton.className =
            "response-action copy-button";

        copyButton.textContent = "▢ Copy";

        copyButton.disabled = !prompt;

        copyButton.addEventListener("click", async () => {

            try {

                await copyText(
                    result.rawResponse || content.innerText
                );

                copyButton.textContent = "✓ Copied";

                setTimeout(() => {
                    copyButton.textContent = "▢ Copy";
                }, 1500);

            } catch {
                copyButton.textContent = "Copy failed";
            }

        });


        // Regenerate response
        const regenerateButton =
            document.createElement("button");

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
// PARSE GEMINI SSE EVENTS
// ============================================

function processSSEEvent(eventBlock, onText) {

    eventBlock = eventBlock.replace(/^\uFEFF/, "");

    const dataLines = eventBlock
        .split(/\r?\n/)
        .filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).trimStart());

    if (dataLines.length === 0) return;


    const dataText = dataLines.join("\n").trim();

    if (!dataText || dataText === "[DONE]") return;


    let data;

    try {

        data = JSON.parse(dataText);

    } catch {

        throw new Error("Invalid Gemini streaming event.");

    }


    if (data.error) {
        throw new Error(
            data.error.message || "Gemini streaming error."
        );
    }


    if (data.promptFeedback?.blockReason) {
        throw new Error(
            "Gemini blocked this prompt: " +
            data.promptFeedback.blockReason
        );
    }


    const candidates = data.candidates || [];

    for (const candidate of candidates) {

        const parts = candidate.content?.parts || [];

        for (const part of parts) {

            // Ignore internal thought parts
            if (
                typeof part.text === "string" &&
                part.thought !== true &&
                part.text.length > 0
            ) {
                onText(part.text);
            }

        }

    }

}


// ============================================
// READ GEMINI STREAM
// ============================================

async function readGeminiStream(response, onText) {

    if (!response.body) {
        throw new Error("Gemini stream is empty.");
    }


    const reader = response.body.getReader();

    const decoder = new TextDecoder("utf-8");

    let buffer = "";

    let fullText = "";

    let completed = false;


    function handleEvent(eventBlock) {

        processSSEEvent(eventBlock, chunk => {

            fullText += chunk;

            onText(chunk);

        });

    }


    try {

        while (true) {

            const { done, value } = await reader.read();

            if (done) break;


            buffer += decoder.decode(value, {
                stream: true
            });


            // SSE events end with a blank line
            let boundary;

            while (
                (boundary = /\r?\n\r?\n/.exec(buffer)) !== null
            ) {

                const eventBlock =
                    buffer.slice(0, boundary.index);

                buffer = buffer.slice(
                    boundary.index + boundary[0].length
                );

                handleEvent(eventBlock);

            }

        }


        // Flush remaining decoder data
        buffer += decoder.decode();

        if (buffer.trim()) {
            handleEvent(buffer);
        }

        completed = true;

    } finally {

        if (!completed) {
            try {
                await reader.cancel();
            } catch {}
        }

        reader.releaseLock();

    }


    if (!fullText.trim()) {
        throw new Error(
            "Gemini finished without generating visible text."
        );
    }

    return fullText;

}


// ============================================
// GENERATE AND DISPLAY STREAMING RESPONSE
// ============================================

async function generateResponse(prompt, answerMessage) {

    if (isLoading) return;

    setLoading(true);


    answerMessage.content.textContent =
        "Connecting to Gemini...";

    answerMessage.content.classList.add("is-streaming");

    answerMessage.container.classList.remove("message-error");

    answerMessage.copyButton.disabled = true;

    answerMessage.regenerateButton.disabled = true;

    answerMessage.rawResponse = "";


    let fullText = "";

    let renderPending = false;

    let renderFrame = null;


    // Render no more than once per animation frame
    function scheduleRender() {

        if (renderPending) return;

        renderPending = true;

        renderFrame = requestAnimationFrame(() => {

            renderPending = false;

            renderFrame = null;

            renderMarkdown(
                answerMessage.content,
                fullText
            );

            chatMessages.scrollTop =
                chatMessages.scrollHeight;

        });

    }


    const controller = new AbortController();

    // Maximum request time
    const timeout = setTimeout(() => {
        controller.abort();
    }, 120000);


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


        // Handle API or Worker errors
        if (!response.ok) {

            const errorText = await response.text();

            let errorData;

            try {
                errorData = JSON.parse(errorText);
            } catch {
                errorData = {};
            }

            throw new Error(
                errorData.error ||
                `Server error: ${response.status}`
            );

        }


        // Confirm the correct response format
        const contentType =
            response.headers.get("Content-Type") || "";


        if (!contentType.toLowerCase().includes("text/event-stream")) {

            const raw = await response.text();

            let data = {};

            try {
                data = JSON.parse(raw);
            } catch {}


            throw new Error(
                data.error ||
                "Worker returned JSON instead of SSE. Please deploy the latest worker.js."
            );

        }


        // Read streaming chunks
        await readGeminiStream(response, chunk => {

            fullText += chunk;

            answerMessage.rawResponse = fullText;

            answerMessage.copyButton.disabled = false;

            scheduleRender();

        });


        // Ensure final Markdown is rendered
        if (renderFrame !== null) {
            cancelAnimationFrame(renderFrame);
            renderFrame = null;
            renderPending = false;
        }

        answerMessage.content.classList.remove("is-streaming");

        renderMarkdown(
            answerMessage.content,
            fullText
        );

        answerMessage.copyButton.disabled = false;


    } catch (error) {

        console.error("EcoChat streaming error:", error);


        if (renderFrame !== null) {
            cancelAnimationFrame(renderFrame);
        }


        answerMessage.content.classList.remove("is-streaming");


        const errorText =
            error.name === "AbortError"
                ? "Request timed out. Please try again."
                : error.message;


        if (fullText.trim()) {

            // Preserve text received before a stream interruption
            fullText +=
                "\n\n> **Connection interrupted:** " + errorText;

            answerMessage.rawResponse = fullText;

            renderMarkdown(
                answerMessage.content,
                fullText
            );

            answerMessage.copyButton.disabled = false;

        } else {

            answerMessage.content.textContent =
                "Sorry! " + errorText;

        }


        answerMessage.container.classList.add("message-error");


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
        "Connecting to Gemini...",
        "assistant",
        prompt
    );

    await generateResponse(prompt, answerMessage);

}


// ============================================
// REGENERATE RESPONSE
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

console.log(
    "EcoChat AI initialized: Streaming, Markdown, Copy and Regenerate enabled."
);
