/* =========================================================
   AI Hidden Gem Finder — serverless function

   Takes a free-text Indian state name + a budget tier, and asks
   Gemini to generate exactly 3 plausible "hidden gem" spots in
   that state, each with a description, a suggested stay + price,
   and the nearest transit hub.

   Unlike concierge.js (which picks from a fixed destinations
   database), this one generates fresh suggestions on the fly —
   so results are AI-invented, not guaranteed to be verified real
   places. That's fine for hackathon-demo purposes, but worth
   knowing if this ever needs to be production-accurate.

   Env var required: GEMINI_API_KEY (same key as concierge.js)
========================================================= */

const MODEL = "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const BUDGET_LABELS = {
    low: "Low / Backpacker (Under ₹1,500/day)",
    mid: "Mid-range (₹1,500–4,000/day)",
    high: "Comfort / Premium (₹4,000+/day)"
};

function buildSystemPrompt(state, budgetLabel) {
    return `
You are the "AI Hidden Gem Finder" for a responsible-tourism website called
Hidden India. Your job is to suggest lesser-known, offbeat places within a
given Indian state — never the famous, overcrowded hotspots.

The traveller is looking at: ${state}
Their budget tier is: ${budgetLabel}

Generate exactly 3 distinct hidden-gem suggestions within or near this state
(nearby districts/border areas are fine if the state itself is small or the
traveller's input is loosely specified). If the state name is misspelled or
oddly capitalized, do your best to interpret their intent.

For EACH of the 3 suggestions, provide:
- "name": a short, evocative name for the spot (place name + a brief
  descriptor, e.g. "Kumbalangi Backwater Reserve")
- "description": one short sentence (under 20 words) on what makes it special
- "stayName": a plausible-sounding local stay/homestay/guesthouse name (do
  not invent real hotel brand names — keep it generic/local-sounding)
- "stayPrice": a per-night price in ₹ matching the traveller's budget tier
  (e.g. "₹1,200/night") — stay within a realistic range for that tier
- "nearestTransit": the nearest railway station, airport, or bus stop, with
  approximate distance/description (e.g. "Ernakulam Junction (Kochi) Railway")
- "category": exactly one of: nature, heritage, coastal, adventure, craft,
  spiritual, village — pick whichever best fits the suggestion

Respond with ONLY raw JSON — no markdown code fences, no commentary before
or after — matching exactly this shape:

{
  "destinations": [
    {
      "name": "string",
      "description": "string",
      "stayName": "string",
      "stayPrice": "string",
      "nearestTransit": "string",
      "category": "string"
    }
  ]
}

The "destinations" array must contain exactly 3 items.
`.trim();
}

exports.handler = async function (event) {

    if (event.httpMethod !== "POST") {
        return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
    }

    let body;
    try {
        body = JSON.parse(event.body || "{}");
    } catch (e) {
        return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON body" }) };
    }

    const { state, budget } = body;

    if (!state || typeof state !== "string" || !state.trim()) {
        return { statusCode: 400, body: JSON.stringify({ error: "Missing 'state' string" }) };
    }

    const budgetLabel = BUDGET_LABELS[budget] || BUDGET_LABELS.low;

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return {
            statusCode: 500,
            body: JSON.stringify({
                error: "Server is missing GEMINI_API_KEY. Set it in your Netlify site's environment variables."
            })
        };
    }

    try {

        const response = await fetch(`${GEMINI_ENDPOINT}?key=${apiKey}`, {
            method: "POST",
            headers: {
                "content-type": "application/json"
            },
            body: JSON.stringify({
                system_instruction: {
                    parts: [{ text: buildSystemPrompt(state.trim(), budgetLabel) }]
                },
                contents: [
                    { role: "user", parts: [{ text: `Find hidden gems in ${state.trim()}` }] }
                ],
                generationConfig: {
                    maxOutputTokens: 1200,
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.log("GEM FINDER — GEMINI ERROR:", errText);
            return {
                statusCode: response.status,
                body: JSON.stringify({ error: "Gemini API error", detail: errText })
            };
        }

        const data = await response.json();

        const rawText = (data.candidates || [])
            .flatMap(c => (c.content && c.content.parts) || [])
            .map(part => part.text || "")
            .join("")
            .trim();

        let parsed;
        try {
            const cleaned = rawText.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
            parsed = JSON.parse(cleaned);
        } catch (e) {
            parsed = { destinations: [] };
        }

        if (!Array.isArray(parsed.destinations)) {
            parsed.destinations = [];
        }

        return {
            statusCode: 200,
            headers: { "content-type": "application/json" },
            body: JSON.stringify(parsed)
        };

    } catch (err) {

        return {
            statusCode: 500,
            body: JSON.stringify({ error: "Function error", detail: err.message })
        };

    }

};