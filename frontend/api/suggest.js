// YouTube's own search-box suggestions. Goes through our server because browsers may not call it directly.
export const getSuggestions = async (query) => {
    // Tamil words alone bring recipes and home remedies; with "song" YouTube suggests songs
    const q = /\p{Script=Tamil}/u.test(query) ? `${query} song` : query;
    const params = new URLSearchParams({ client: "firefox", ds: "yt", hl: "en", gl: "IN", ie: "utf-8", oe: "utf-8", q });
    const r = await fetch(`https://suggestqueries.google.com/complete/search?${params}`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(`Suggestions failed: ${r.status}`);
    const [, suggestions] = await r.json();
    return suggestions;
};

export default async function handler(req, res) {
    const query = req.query.q;
    if (typeof query !== "string" || !query.trim() || query.length > 100) {
        return res.status(400).json({ error: "Query must be 1 to 100 characters" });
    }
    try {
        const suggestions = await getSuggestions(query);
        // Vercel answers the same letters itself for a day
        res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
        return res.status(200).json(suggestions);
    } catch (err) {
        return res.status(502).json({ error: err.message });
    }
}
