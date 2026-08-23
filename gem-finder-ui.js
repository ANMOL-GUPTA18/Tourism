/* =========================================================
   AI HIDDEN GEM FINDER — modal logic

   Talks to /.netlify/functions/gem-finder, which asks Gemini
   to generate 3 offbeat destination suggestions for whatever
   state + budget the user picks.
========================================================= */

const GEM_FINDER_ENDPOINT = "/.netlify/functions/gem-finder";

// A small curated pool of generic, reliable scenic photos, picked by
// category so each AI-generated destination still gets a fitting
// image without needing a real photo of a place that doesn't
// technically "exist" as a fixed database entry.
const GEM_CATEGORY_IMAGES = {
    nature: "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=600&q=80",
    heritage: "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=600&q=80",
    coastal: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=600&q=80",
    adventure: "https://images.unsplash.com/photo-1516026672322-bc52d61a55d5?auto=format&fit=crop&w=600&q=80",
    craft: "https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=600&q=80",
    spiritual: "https://images.unsplash.com/photo-1609947017136-9daf32a5eb16?auto=format&fit=crop&w=600&q=80",
    village: "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=600&q=80"
};

const GEM_FALLBACK_IMAGE = GEM_CATEGORY_IMAGES.nature;


function openGemFinder() {
    const overlay = document.getElementById("gemFinderOverlay");
    if (!overlay) return;
    overlay.classList.add("open");
    document.body.style.overflow = "hidden";
}


function closeGemFinder() {
    const overlay = document.getElementById("gemFinderOverlay");
    if (!overlay) return;
    overlay.classList.remove("open");
    document.body.style.overflow = "";
}


function renderGemLoading() {
    const results = document.getElementById("gemFinderResults");
    results.innerHTML = `
        <div class="gem-loading">
            <div class="gem-spinner"></div>
            <p>Scanning ${escapeGemHtml(document.getElementById("gemStateInput").value || "your state")} for hidden gems…</p>
        </div>
    `;
}


function renderGemError(message) {
    const results = document.getElementById("gemFinderResults");
    results.innerHTML = `<div class="gem-error">${escapeGemHtml(message)}</div>`;
}


function renderGemResults(destinations) {

    const results = document.getElementById("gemFinderResults");

    if (!destinations || destinations.length === 0) {
        renderGemError("Couldn't find suggestions for that state. Try a different spelling or a neighbouring state.");
        return;
    }

    results.innerHTML = destinations.map(dest => {

        const image = GEM_CATEGORY_IMAGES[dest.category] || GEM_FALLBACK_IMAGE;

        return `
            <div class="gem-card">

                <img src="${image}" alt="${escapeGemHtml(dest.name || "")}">

                <div class="gem-card-body">

                    <h4>${escapeGemHtml(dest.name || "Unnamed spot")}</h4>

                    <p class="gem-card-desc">${escapeGemHtml(dest.description || "")}</p>

                    <div class="gem-card-meta">

                        <div>
                            <span>🏠 Stay / Hotel:</span>
                            <strong>${escapeGemHtml(dest.stayName || "Local homestay")} (${escapeGemHtml(dest.stayPrice || "Price varies")})</strong>
                        </div>

                        <div>
                            <span>🚉 Nearest Transit:</span>
                            <strong>${escapeGemHtml(dest.nearestTransit || "Check local transport")}</strong>
                        </div>

                    </div>

                </div>

            </div>
        `;

    }).join("");

}


async function discoverGems() {

    const stateInput = document.getElementById("gemStateInput");
    const budgetSelect = document.getElementById("gemBudgetSelect");

    const state = stateInput.value.trim();

    if (!state) {
        renderGemError("Type a state name first — e.g. Himachal, Kerala, Meghalaya.");
        return;
    }

    renderGemLoading();

    try {

        const res = await fetch(GEM_FINDER_ENDPOINT, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state, budget: budgetSelect.value })
        });

        if (!res.ok) {
            renderGemError("The Gem Finder is temporarily unavailable. Please try again shortly.");
            return;
        }

        const data = await res.json();
        renderGemResults(data.destinations);

    } catch (err) {

        renderGemError("Couldn't reach the Gem Finder. If you're running this locally, make sure `netlify dev` is running.");

    }

}


function escapeGemHtml(str) {
    const div = document.createElement("div");
    div.innerText = str;
    return div.innerHTML;
}


/* =========================================
   WIRE UP
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const overlay = document.getElementById("gemFinderOverlay");
    if (!overlay) return;

    // Close when clicking the dark backdrop (not the modal itself)
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeGemFinder();
    });

    // Close on Escape key
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeGemFinder();
    });

    // Enter key in the state input triggers a search
    const stateInput = document.getElementById("gemStateInput");
    if (stateInput) {
        stateInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") discoverGems();
        });
    }

});