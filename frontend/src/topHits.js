const MAX_SONGS = 500; // the ones not heard for longest are dropped

// songPlays: [{ ...song, plays }], last heard first
export const addPlay = (songPlays, song) => {
  const plays = songPlays.find(s => s.id === song.id)?.plays ?? 0;
  return [{ ...song, plays: plays + 1 }, ...songPlays.filter(s => s.id !== song.id)].slice(0, MAX_SONGS);
};

// Most played first; for equal counts, last heard first
export const topHits = (songPlays) => [...songPlays].sort((a, b) => b.plays - a.plays).slice(0, 15);
