
const ALLOWED_ORIGIN = "https://jithendraakula.github.io";

function sendJSON(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
            "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
            "Cache-Control": "no-store",
            "Vary": "Origin"
        }
    });
}

export default {
    async fetch(request, env) {
        const origin = request.headers.get("Origin");

        // Check Worker status
        if (request.method === "GET") {
            return sendJSON({
                status: "online",
                service: "EcoChat AI",
                model: "gemini-3.5-flash-lite"
            });
        }

        // CORS preflight
        if (request.method === "OPTIONS") {
            if (origin !== ALLOWED_ORIGIN) {
                return new Response("Origin not allowed", {
                    status: 403
                });
            }

            return new Response(null, {
                status: 204,
                headers: {
                    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
                    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Max-Age": "86400"
                }
            });
        }

        if (origin !== ALLOWED_ORIGIN) {
            return sendJSON({
                error: "Website origin not allowed."
            }, 403);
        }

        if (request.method !== "POST") {
            return sendJSON({
                error: "Method not allowed."
            }, 405);
        }

        if (!env.GEMINI_API_KEY) {
            return sendJSON({
                error: "Gemini API key is missing."
            }, 500);
        }

        try {
            const body = await request.json();
            const message = body.message?.trim();

            if (!message || message.length > 4000) {
                return sendJSON({
                    error: "Enter a valid message."
                }, 400);
            }

            // Set request timeout
            const controller = new AbortController();

            const timeout = setTimeout(
                () => controller.abort(),
                45000
            );

            let geminiResponse;

            try {
                geminiResponse = await fetch(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
                    {
                        method: "POST",

                        headers: {
                            "Content-Type": "application/json",
                            "x-goog-api-key": env.GEMINI_API_KEY
                        },

                        body: JSON.stringify({
                            systemInstruction: {
                                parts: [{
                                    text:
                                        "You are EcoChat AI, a helpful assistant. " +
                                        "Give accurate, clear and useful answers. " +
                                        "Keep simple answers concise."
                                }]
                            },

                            contents: [{
                                role: "user",
                                parts: [{ text: message }]
                            }],

                            generationConfig: {
                                maxOutputTokens: 512
                            }
                        }),

                        signal: controller.signal
                    }
                );

            } finally {
                clearTimeout(timeout);
            }

            const data = await geminiResponse.json();

            if (!geminiResponse.ok) {
                console.error(
                    "Gemini error:",
                    geminiResponse.status,
                    data.error
                );

                return sendJSON({
                    error:
                        data.error?.message ||
                        "Gemini API request failed."
                }, 502);
            }

            const reply = data.candidates?.[0]?.content?.parts
                ?.filter(part => typeof part.text === "string")
                .map(part => part.text)
                .join("\n")
                .trim();

            if (!reply) {
                return sendJSON({
                    error:
                        "Gemini did not generate text. Check the API response."
                }, 502);
            }

            return sendJSON({ reply });

        } catch (error) {
            console.error("EcoChat Worker error:", error);

            return sendJSON({
                error:
                    error.name === "AbortError"
                        ? "Gemini request timed out. Please try again."
                        : error.message || "Internal server error."
            }, 500);
        }
    }
};
