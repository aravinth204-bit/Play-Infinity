// Songs that fit together, from YouTube Music:
//   /api/mix?mood=kuthu     curated Tamil playlists of that mood
//   /api/mix?id=<videoId>   songs similar to one song, closest first
const MOOD_PLAYLISTS = {
    trending: ["RDCLAK5uy_nTbyVypdXPQd00z15bTWjZr7pG-26yyQ4"], // Kollywood Hitlist, kept current by YouTube Music
    kuthu: ["RDCLAK5uy_kN3rj_6YsvWAESGFC1Zs2AZx5QX0QS21M", "RDCLAK5uy_kxyDfb8adHA-cigfDo_m-thB3GIvSiQSQ", "RDCLAK5uy_l_Og1UxQmP6Cuhb49kAjJJN-6s4pLr7TI", "RDCLAK5uy_l3-7a4W_W08b8o_dpGIpyJoblo-q1qQMQ"],
    sad: ["RDCLAK5uy_nm-giFQKA4i6JfvowrhofkVXuK7S2dgtA", "RDCLAK5uy_ke16A5yoAbauC7X_J9H2U4NWoiNQCDKW8"],
    love: ["RDCLAK5uy_lMjfjPj17StEIYtXOnCA673OOyVV73X9w", "RDCLAK5uy_lG9Y0ygyS7rido4vIJF0reMGFWunV1d2Y"],
    melody: ["RDCLAK5uy_m1eJBySLWvaO8-Xep8NPdZEPZPwo1jydA", "RDCLAK5uy_loiNKqyNhMgJVBJgrqV9PUMoj1LSpM8hI"],
    motivation: ["RDCLAK5uy_n97ux1V9RnqvuyvsYVFnyT9qud-IOwxKQ"],
    devotional: ["RDCLAK5uy_mxs19vwQF2bOiNMsbm7VlaJLcHrCouXd4", "RDCLAK5uy_kGruJ0AevR1js3_fm-UB5GyUVf68LjID0"],
    old: ["RDCLAK5uy_kdksr6U0N1-Obw-6sv68h4qg_EtKJnx5k", "RDCLAK5uy_kOZNV6ZRIRFAYIjWgzk5liNbfdOpM2XkM"],
};

const callYouTubeMusic = async (endpoint, body) => {
    const r = await fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20241127.01.00", hl: "en", gl: "IN" } } }),
        signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`YouTube Music failed: ${r.status}`);
    return r.json();
};

// The answer is deeply nested and its layout changes often, so look rows up by name
const findAll = (node, key, found = []) => {
    if (node && typeof node === "object") {
        if (node[key]) found.push(node[key]);
        for (const child of Object.values(node)) findAll(child, key, found);
    }
    return found;
};

const textOf = (node) => (node?.runs || []).map(run => run.text).join("");

const toSong = (id, title, byline, length) => ({
    id,
    title,
    artist: byline.split(" • ")[0], // the rest is album, views, likes
    duration: length,
    durationSeconds: length.split(":").reduce((total, part) => total * 60 + Number(part), 0),
    thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, // hqdefault has black bars
    url: `https://www.youtube.com/watch?v=${id}`,
});

const getPlaylistSongs = async (playlistId) => {
    const data = await callYouTubeMusic("browse", { browseId: `VL${playlistId}` });
    return findAll(data, "musicResponsiveListItemRenderer")
        .filter(row => row.playlistItemData?.videoId)
        .map(row => {
            const [title, byline] = row.flexColumns.map(c => textOf(c.musicResponsiveListItemFlexColumnRenderer.text));
            const length = textOf(row.fixedColumns?.[0].musicResponsiveListItemFixedColumnRenderer.text);
            return toSong(row.playlistItemData.videoId, title, byline || "", length);
        });
};

const getSimilarSongs = async (id) => {
    const data = await callYouTubeMusic("next", { videoId: id, playlistId: `RDAMVM${id}`, isAudioOnly: true });
    return findAll(data, "playlistPanelVideoRenderer")
        .filter(row => row.videoId !== id)
        .map(row => toSong(row.videoId, textOf(row.title), textOf(row.longBylineText), textOf(row.lengthText)));
};

const getMoodSongs = async (mood) => {
    const results = await Promise.allSettled(MOOD_PLAYLISTS[mood].map(getPlaylistSongs));
    return results.flatMap(r => (r.status === "fulfilled" ? r.value : []));
};

export default async function handler(req, res) {
    const { mood, id } = req.query;
    const isMood = typeof mood === "string" && Object.hasOwn(MOOD_PLAYLISTS, mood);
    if (!isMood && !/^[\w-]{11}$/.test(id)) {
        return res.status(400).json({ error: "A known mood or a video id is required" });
    }
    try {
        const songs = isMood ? await getMoodSongs(mood) : await getSimilarSongs(id);
        if (songs.length === 0) throw new Error("No songs found");
        res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
        return res.status(200).json(songs);
    } catch (err) {
        return res.status(502).json({ error: err.message });
    }
}
