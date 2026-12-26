import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
// Build ID: 2026-03-05-MEGAUPDATE
import ReactPlayer from 'react-player';
import { Home, Music, Search, User, Play, Pause, SkipBack, SkipForward, Heart, MoreHorizontal, MoreVertical, ArrowLeft, Shuffle, Repeat, Upload, List, Headphones, Book, Download, Clock, Settings, LogOut, Bell, ChevronRight, ChevronUp, ChevronDown, Plus, X, FolderPlus, Mic2, Share2, Wifi, WifiOff, History, Gauge, CheckCircle2, Camera, Instagram, Flame, Award, BarChart2, Trash2, FileText, Pencil, Volume2, VolumeX } from 'lucide-react';
import { formatTime } from './utils';
import { filterSongs, hasWord, isLikelySameSong, normalizeTitleKey } from './songFilters';
import { fetchLyrics } from './lyrics';
import LyricsText from './LyricsText';
import SearchBox from './SearchBox';
import { detectMood, MOOD_LABELS } from './mood';
import { addPlay, topHits } from './topHits';
import { toPng } from 'html-to-image';

const AnimatedHeart = ({ isFavorite, onClick, className = '', size = 16 }) => {
  const [particles, setParticles] = useState([]);
  const [isPopping, setIsPopping] = useState(false);

  const handleClick = (e) => {
    if (e) e.stopPropagation();
    onClick(e);
    if (!isFavorite) {
      setIsPopping(true);
      setTimeout(() => setIsPopping(false), 300);

      const newParticles = Array.from({ length: 8 }).map((_, i) => ({
        id: Date.now() + i,
        dx: (Math.random() - 0.5) * 80 + 'px',
        dy: (Math.random() - 1) * 80 + 'px',
      }));
      setParticles(p => [...p, ...newParticles]);
      setTimeout(() => setParticles([]), 800);
    }
  };

  return (
    <div className={`relative inline-flex items-center justify-center cursor-pointer ${className}`} onClick={handleClick}>
      <Heart
        size={size}
        fill={isFavorite ? 'var(--color-brand)' : 'transparent'}
        className={`${isFavorite ? 'text-brand drop-shadow-[0_0_8px_rgba(140,217,43,0.5)]' : 'text-white/65 hover:text-white'} ${isPopping ? 'animate-pop' : ''} transition-all`}
      />
      {particles.map(p => (
        <Heart
          key={p.id}
          size={size * 0.6}
          fill="var(--color-brand)"
          className="absolute text-brand pointer-events-none animate-float z-50"
          style={{ '--dx': p.dx, '--dy': p.dy }}
        />
      ))}
    </div>
  );
};

// Accent used until a song's own color is known. Same value as --color-brand in index.css.
const BRAND_COLOR = '#ffb347';

// Blurred cover of the song behind the glass panels
const Backdrop = ({ thumbnail }) => (
  <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-surface pointer-events-none">
    {thumbnail && <img key={thumbnail} src={thumbnail} alt="" className="backdrop-img" />}
    <div className="absolute inset-0 backdrop-shade" />
  </div>
);

// value and max: position of the slider. The filled part is drawn by .glass-range in index.css.
const GlassRange = ({ value, max, ...props }) => (
  <input type="range" min={0} max={max} step="any" value={value} className="glass-range" style={{ '--fill': `${(value / max) * 100}%` }} {...props} />
);

// The key replays the pop animation each time the icon changes
const PlayPauseIcon = ({ playing, size }) => playing
  ? <Pause key="pause" size={size} fill="currentColor" className="icon-pop" />
  : <Play key="play" size={size} fill="currentColor" className="icon-pop translate-x-[6%]" />;

const NAV_TABS = ['Home', 'Search', 'Player', 'Profile']; // bottom menu; Player opens the full-screen player

const SectionTitle = ({ children, onSeeAll }) => (
  <div className="flex items-center justify-between mb-4">
    <h2 className="flex items-center gap-2.5 text-lg font-bold text-white tracking-tight">
      <span className="w-1 h-5 rounded-full bg-gradient-to-b from-brand to-accent" />
      {children}
    </h2>
    {onSeeAll && <button onClick={onSeeAll} className="btn-soft h-9 px-4 rounded-full text-xs font-semibold text-brand">See all</button>}
  </div>
);

const SkeletonRow = () => (
  <div className="flex items-center gap-3 p-2">
    <div className="w-12 h-12 rounded-md skeleton shrink-0" />
    <div className="flex-1 space-y-2">
      <div className="h-4 w-3/4 rounded-sm skeleton" />
      <div className="h-3 w-1/2 rounded-sm skeleton" />
    </div>
  </div>
);

// Decorative bars: YouTube playback gives no audio data to analyse, so this is pure CSS
const Equalizer = ({ bars, playing, color, className, barClassName }) => (
  <div className={className}>
    {Array.from({ length: bars }).map((_, i) => (
      <div
        key={i}
        className={`eq-bar flex-1 h-full rounded-full ${barClassName}`}
        style={{
          backgroundColor: color,
          opacity: playing ? 1 : 0.3,
          animationDuration: `${700 + (i * 137) % 500}ms`,
          animationDelay: `-${(i * 211) % 900}ms`,
          animationPlayState: playing ? 'running' : 'paused'
        }}
      />
    ))}
  </div>
);

// Largest cover YouTube has. Many songs have no "maxres" one: YouTube then sends a grey 120px placeholder.
const highResCover = (thumbnail = '') => {
  const showSmaller = (e) => {
    e.target.onerror = null;
    e.target.src = thumbnail.replace(/(hq|sd)default\.jpg/i, 'mqdefault.jpg') || '/logo.png';
  };
  return {
    src: thumbnail.replace(/(hq|mq|sd)default\.jpg/i, 'maxresdefault.jpg'),
    onLoad: (e) => { if (e.target.naturalWidth === 120) showSmaller(e); },
    onError: showSmaller,
  };
};

const DesktopSongRow = React.memo(function DesktopSongRow({
  song,
  index,
  onSelect,
  isFavorite,
  onToggleFavorite
}) {
  return (
    <div
      onClick={onSelect}
      className="flex items-center gap-4 max-md:gap-3 hover:bg-card p-3 max-md:p-2 rounded-2xl cursor-pointer transition-all border border-transparent hover:border-line group hover:scale-[1.01] active:scale-[0.99]"
    >
      {index != null && (
        <span className="text-white/65 font-bold text-sm w-6 text-center opacity-70 group-hover:text-brand transition-colors">{String(index + 1).padStart(2, '0')}</span>
      )}
      <img src={song.thumbnail} alt={song.title} className="w-12 h-12 rounded-xl object-cover shadow-sm" />
      <div className="flex-1 overflow-hidden md:pr-4">
        <h4 className="font-semibold text-white text-sm truncate">{song.title}</h4>
        <p className="text-xs text-white/65 truncate mt-1">{song.artist}</p>
      </div>
      <div className="text-xs text-white/65 max-md:text-white/60 md:w-12 text-right md:mr-4">{formatTime(song.durationSeconds)}</div>
      <AnimatedHeart className="max-md:w-11 max-md:h-11" size={16} isFavorite={isFavorite} onClick={onToggleFavorite} />
      <div className="max-md:hidden text-white/65 hover:text-white transition-colors ml-4 mr-2"><MoreHorizontal size={16} /></div>
    </div>
  );
});

const cleanTitle = (title = '') => {
  return title.replace(/\s*\[[^\]]*\]|\([^)]*\)\s*/g, '').replace(/official|video|audio|lyric|lyrics/gi, '').trim();
};

const isAnirudhSong = (song) => hasWord(`${song.title} ${song.artist}`, 'anirudh');

// Throws on any failure, so callers never mistake an error for "no songs"
const searchSongs = async (query) => {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : (data.videos || []);
};

// Songs of a mood ("mood=sad") or similar to a song ("id=..."); a normal search if that is down
const fetchMix = async (params, fallbackQuery) => {
  try {
    const res = await fetch(`/api/mix?${params}`);
    if (!res.ok) throw new Error(`Mix failed: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(err);
    return searchSongs(fallbackQuery);
  }
};

// Song id from a shared link (/?song=...), or null
const SHARED_SONG_ID = new URLSearchParams(window.location.search).get('song')?.match(/^[\w-]{11}$/)?.[0] ?? null;

// "&play=1" (sent by the Doom assistant) also starts the song
const SHARED_SONG_AUTOPLAY = new URLSearchParams(window.location.search).get('play') === '1';

const fetchSongById = async (id) => {
  const videoUrl = `https://www.youtube.com/watch?v=${id}`;
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl)}`);
  if (!res.ok) throw new Error(`Song not found: ${res.status}`);
  const data = await res.json();
  return { id, title: data.title, artist: data.author_name, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, url: videoUrl };
};

const GENRE_CHIPS = [
  { label: 'Trending', query: 'latest trending hit songs tamil audio' },
  { label: 'Melodies', query: 'evergreen melody hit songs tamil audio' },
  { label: 'Workout', query: 'workout motivational energetic hit songs tamil audio' },
  { label: 'Party', query: 'party dance hit songs tamil audio' },
  { label: 'Sad', query: 'sad emotional hit songs tamil audio' }
];

export default function App() {

  const [currentSong, setCurrentSong] = useState(null);
  const [isRepeat, setIsRepeat] = useState(false);
  const [songs, setSongs] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [queue, setQueue] = useState([]);
  const [isFetchingQueue, setIsFetchingQueue] = useState(false);
  const playerRef = useRef(null);
  // Position to jump to once a restored song starts (0 = nothing to restore)
  const resumeAtRef = useRef(0);
  // User or player asked for the next song while the queue was still loading
  const pendingNextRef = useRef(false);
  const playErrorCountRef = useRef(0);
  const loadFailedRef = useRef(false);
  const sessionPlayedIds = useRef(new Set());
  const playedTitlesRef = useRef([]);
  const searchIdRef = useRef(0);
  const searchedQueryRef = useRef(''); // search that produced `songs`
  const [queueMood, setQueueMood] = useState(null);
  const [volume, setVolume] = useState(1);
  const queueIdRef = useRef(0); // changes when the user starts a new queue
  const openDirectorIdRef = useRef(null);
  // Stack of songs played — for the ⏮ Previous button to navigate back
  const playHistoryStack = useRef([]);
  const [trendingSongs, setTrendingSongs] = useState([]);


  const [searchHistory, setSearchHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('musicHistory');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem('musicFavorites');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [playlists, setPlaylists] = useState(() => {
    try {
      const saved = localStorage.getItem('musicPlaylists');
      return saved ? (Array.isArray(JSON.parse(saved)) ? JSON.parse(saved) : []) : [
        { id: '1', name: 'Your Top Hits', isAuto: true, songs: [] },
        { id: '2', name: 'Trending Vibes', isAuto: true, songs: [] }
      ];
    } catch {
      return [
        { id: '1', name: 'Your Top Hits', isAuto: true, songs: [] },
        { id: '2', name: 'Trending Vibes', isAuto: true, songs: [] }
      ];
    }
  });

  const [showPlaylistModal, setShowPlaylistModal] = useState({ isOpen: false, songInfo: null });
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [openPlaylistId, setOpenPlaylistId] = useState(null);
  const currentViewPlaylist = playlists.find(p => p.id === openPlaylistId);
  const [renameDraft, setRenameDraft] = useState(null); // null = not renaming
  const [activeTab, setActiveTab] = useState('Home');
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);
  const [showSongOptions, setShowSongOptions] = useState(null);
  const [activeCategory, setActiveCategory] = useState('All');

  // Additional feature states
  const [sleepEndsAt, setSleepEndsAt] = useState(null); // timestamp in ms, null = off
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState(0);
  const [showSleepModal, setShowSleepModal] = useState(false);
  const [lyricsView, setLyricsView] = useState(null); // { song, follow, lyrics } — lyrics: undefined = loading, null = not found

  // Desktop right panel tab: 'info' | 'lyrics'
  const [desktopRightTab, setDesktopRightTab] = useState('info');
  const [desktopLyrics, setDesktopLyrics] = useState(null); // { plain, synced } or null = not found
  const lyricsSongIdRef = useRef(null); // song that desktopLyrics belongs to
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // PREMIUM INTERACTIVE FEATURES (Insta Story, Swipe, Profile, Visualizer)
  const [visualizerMode, setVisualizerMode] = useState(0); // 0=Equalizer, 1=Halo Only, 2=Off
  const [shareCardSong, setShareCardSong] = useState(null);
  const shareCardRef = useRef(null);
  const favoriteIds = useMemo(() => new Set(favorites.map(s => s.id)), [favorites]);
  const fallbackSongs = useMemo(() => {
    if (songs.length > 0) return songs;
    const historyIds = new Set(searchHistory.map(h => h.id));
    return [...searchHistory, ...trendingSongs.filter(t => !historyIds.has(t.id))].slice(0, 30);
  }, [songs, searchHistory, trendingSongs]);

  // FEATURE: Real Listening Time
  const [totalListeningSeconds, setTotalListeningSeconds] = useState(() => {
    try {
      const stored = localStorage.getItem('totalListeningSeconds');
      if (stored) return parseInt(stored, 10);
      const existingHistory = JSON.parse(localStorage.getItem('listenHistory') || '[]');
      return existingHistory.length * 240; // Approx baseline
    } catch { return 0; }
  });

  useEffect(() => {
    let interval;
    if (isPlaying && currentSong) {
      interval = setInterval(() => {
        setTotalListeningSeconds(prev => {
          const next = prev + 1;
          if (next % 10 === 0) localStorage.setItem('totalListeningSeconds', next.toString());
          return next;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isPlaying, currentSong]);

  const handleDownloadShareCard = async () => {
    if (!shareCardRef.current) return;
    try {
      const dataUrl = await toPng(shareCardRef.current, { quality: 1.0, pixelRatio: 3, skipFonts: false });
      const link = document.createElement('a');
      link.download = `ISAI_Story_${shareCardSong?.title?.slice(0, 15) || 'Track'}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error(err);
    }
  };

  // FEATURE: Dynamic UI & Audio Visualizer
  const [dominantColor, setDominantColor] = useState(BRAND_COLOR);

  // FEATURE: Toast Notifications
  const [toasts, setToasts] = useState([]);
  const showToast = useCallback((message, type = 'info', icon = null) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type, icon }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  // FEATURE: Offline Indicator
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // FEATURE: Playback Speed
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // FEATURE: Listen History (separate from search history)
  const [listenHistory, setListenHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('listenHistory') || '[]'); } catch { return []; }
  });

  // How often each song was heard, for "Your Top Hits"
  const [songPlays, setSongPlays] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('songPlays'));
      if (saved) return saved;
    } catch { /* unreadable: start from the history below */ }
    return listenHistory.map(s => ({ ...s, plays: 0 })); // not counted before: any song heard now ranks above these
  });
  const playCountedRef = useRef(true); // a song restored after reload is not counted again

  useEffect(() => {
    localStorage.setItem('songPlays', JSON.stringify(songPlays));
  }, [songPlays]);

  // Lifetime play counts for the Profile page (listenHistory keeps only the last 50 songs)
  const [playStats, setPlayStats] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('playStats'));
      if (saved) return saved;
    } catch { /* unreadable: start from the history below */ }
    return { total: listenHistory.length, trending: 0, anirudh: listenHistory.filter(isAnirudhSong).length };
  });

  useEffect(() => {
    localStorage.setItem('playStats', JSON.stringify(playStats));
  }, [playStats]);

  const countPlay = (song) => setPlayStats(s => ({
    total: s.total + 1,
    trending: s.trending + (trendingSongs.some(t => t.id === song.id) ? 1 : 0),
    anirudh: s.anirudh + (isAnirudhSong(song) ? 1 : 0),
  }));

  // FEATURE: Queue Persistence
  useEffect(() => {
    if (SHARED_SONG_ID) {
      window.history.replaceState(null, '', window.location.pathname);
      localStorage.removeItem('savedProgress'); // belongs to the previous song
      // Browsers usually block autoplay here, so a shared song is only opened: the user presses play
      fetchSongById(SHARED_SONG_ID)
        .then(song => {
          setCurrentSong(song);
          setIsPlayerExpanded(true);
          fetchQueue(song);
          if (!SHARED_SONG_AUTOPLAY) return;
          setIsPlaying(true);
          // Blocked after all: show the play button again instead of pretending to play
          setTimeout(() => {
            if (playerRef.current?.getCurrentTime()) return;
            setIsPlaying(false);
            showToast('Tap play to start', 'info');
          }, 8000);
        })
        .catch(err => {
          console.error(err);
          showToast('Could not open the shared song', 'error');
        });
      return;
    }
    try {
      const savedQueue = JSON.parse(localStorage.getItem('savedQueue') || '[]');
      const savedSong = JSON.parse(localStorage.getItem('savedCurrentSong') || 'null');
      const savedProg = parseFloat(localStorage.getItem('savedProgress') || '0');
      if (savedQueue.length > 0) setQueue(savedQueue);
      // Don't auto-play saved song — just restore it silently
      if (savedSong) {
        setCurrentSong(savedSong);
        if (savedProg > 0) {
          setProgress(savedProg);
          resumeAtRef.current = savedProg;
        }
      }
    } catch { }
  }, []);

  useEffect(() => {
    const beforeInstallHandler = (event) => {
      event.preventDefault();
      setInstallPromptEvent(event);
      showToast('Install ISAI from your browser menu for background play.', 'success');
    };

    window.addEventListener('beforeinstallprompt', beforeInstallHandler);
    return () => window.removeEventListener('beforeinstallprompt', beforeInstallHandler);
  }, [showToast]);

  // Save current song, queue, and progress to localStorage for restore
  useEffect(() => {
    if (currentSong) localStorage.setItem('savedCurrentSong', JSON.stringify(currentSong));
  }, [currentSong]);

  useEffect(() => {
    localStorage.setItem('savedQueue', JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    if (progress > 0) localStorage.setItem('savedProgress', progress.toString());
  }, [progress]);

  // ──────────────────────────────────────────────────────
  // FEATURE: Music Director Collections
  // ──────────────────────────────────────────────────────
  const MUSIC_DIRECTORS = [
    {
      id: 'anirudh', name: 'Anirudh', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎸', subtitle: 'Music Director',
      photo: '/anirudh.jpg',
      accentColor: '#8cd92b',
      query: 'Anirudh Ravichander latest trending tamil hits audio',
      queries: [
        'Anirudh Ravichander latest trending songs tamil audio',
        'Anirudh master beast jailer leo songs latest',
        'Anirudh Devara Vettaiyan latest tamil songs',
        'Anirudh Ravichander viral trending tamil songs',
      ]
    },
    {
      id: 'arrahman', name: 'A.R. Rahman', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎹', subtitle: 'Music Director',
      photo: '/ar.jpg',
      accentColor: '#22c7b5',
      query: 'AR Rahman evergreen trending tamil hits audio',
      queries: [
        'AR Rahman latest trending tamil songs audio',
        'AR Rahman Ponniyin Selvan Maamannan songs',
        'AR Rahman evergreen melody hits tamil trending',
        'AR Rahman Coke Studio Tamil latest',
      ]
    },
    {
      id: 'harris', name: 'Harris Jayaraj', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎻', subtitle: 'Music Director',
      photo: '/harrish.jpg',
      accentColor: '#f59e0b',
      query: 'Harris Jayaraj trending tamil hits audio',
      queries: [
        'Harris Jayaraj latest trending songs tamil',
        'Harris Jayaraj Dhruva Natchathiram songs audio',
        'Harris Jayaraj evergreen melody hits trending',
        'Harris Jayaraj viral tamil hits audio',
      ]
    },
    {
      id: 'yuvan', name: 'Yuvan Shankar Raja', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎵', subtitle: 'Music Director',
      photo: '/yuvan.jpg',
      accentColor: '#a855f7',
      query: 'Yuvan Shankar Raja trending tamil hits audio',
      queries: [
        'Yuvan Shankar Raja latest trending tamil songs',
        'Yuvan GOAT movie songs tamil audio',
        'Yuvan Shankar Raja viral hits tamil audio',
        'Yuvan drugs of yuvan latest songs tamil',
      ]
    },
    {
      id: 'deva', name: 'Deva', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🥁', subtitle: 'Music Director',
      photo: '/deva.jpg',
      accentColor: '#ef4444',
      query: 'Deva gaana hits trending tamil audio',
      queries: [
        'Deva latest trending gaana songs tamil',
        'Deva evergreen kuthu hits trending audio',
        'Deva remastered hit songs tamil trending',
        'Deva viral gaana songs tamil audio',
      ]
    },
    {
      id: 'ilayaraja', name: 'Ilaiyaraaja', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎼', subtitle: 'Music Director',
      photo: '/ilayaraja.jpg',
      accentColor: '#f97316',
      query: 'Ilaiyaraaja trending evergreen hits audio',
      queries: [
        'Ilaiyaraaja evergreen hits trending tamil',
        'Ilaiyaraaja remastered 80s 90s songs trending',
        'Ilaiyaraaja viral melody hits tamil audio',
        'Ilaiyaraaja Viduthalai Modern Love Chennai songs',
      ]
    },
    {
      id: 'gv', name: 'G.V. Prakash', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎤', subtitle: 'Music Director',
      photo: '/gv.jpg',
      accentColor: '#06b6d4',
      query: 'GV Prakash trending tamil hits audio',
      queries: [
        'GV Prakash latest trending songs tamil',
        'GV Prakash Vaathi Captain Miller songs audio',
        'GV Prakash viral melody hits tamil trending',
        'GV Prakash Thangalaan songs tamil audio',
      ]
    },
    {
      id: 'sid', name: 'Sid Sriram', color: 'from-[#1a1a2e] to-[#16213e]', emoji: '🎧', subtitle: 'Top Singer',
      photo: '/sid.jpg',
      accentColor: '#ec4899',
      query: 'Sid Sriram latest trending hits audio',
      queries: [
        'Sid Sriram latest trending songs tamil',
        'Sid Sriram viral melody hits tamil audio',
        'Sid Sriram latest movie songs tamil 2024',
        'Sid Sriram heart touching trending songs',
      ]
    },
  ];

  // ──────────────────────────────────────────────────────
  // FEATURE: Era Collections (80s, 90s, 2k)
  // ──────────────────────────────────────────────────────
  // ──────────────────────────────────────────────────────
  // ERA COLLECTION QUERIES — curated Tamil-only, no reels/shorts/other languages
  // Trending Now  : 2024-2025 popular Tamil film songs
  // 2K Kids       : Tamil movies released after 2015
  // 90s Hits      : Tamil songs 1990–2014
  // 80s Classics  : Tamil songs before 1990
  // ──────────────────────────────────────────────────────
  const ERA_COLLECTIONS = [
    {
      id: 'trending_now',
      name: 'Trending Now',
      color: 'from-[#ff8a3d] to-[#ff4d6d]',
      emoji: '🔥',
      subtitle: 'Current Hits',
      query: 'Anirudh tamil hit songs 2024 trending audio',
      queries: [
        'Anirudh 2024 tamil hit songs audio',
        'Yuvan GV Prakash 2024 tamil songs audio',
        'Ajith Vijay Dhanush 2024 tamil songs audio',
        'Sid Sriram Anirudh 2025 tamil songs audio',
      ]
    },
    {
      id: '2k_kids',
      name: '2K Kids',
      color: 'from-[#a855f7] to-[#ec4899]',
      emoji: '🎧',
      subtitle: 'After 2015',
      query: 'Anirudh Mersal Bigil tamil songs audio',
      queries: [
        'Mersal Bigil tamil songs Anirudh audio',
        'Master Vikram Beast tamil songs audio',
        'Jailer Darbar Petta Rajinikanth songs',
        'Dhanush Sivakarthikeyan 2016 2017 2018 tamil songs',
      ]
    },
    {
      id: '90s_hits',
      name: '90s Hits',
      color: 'from-[#14b8a6] to-[#3b82f6]',
      emoji: '📼',
      subtitle: '1990 – 2015',
      query: 'AR Rahman 90s tamil songs Roja Bombay audio',
      queries: [
        'AR Rahman Roja Bombay Kadhal Desam songs',
        'AR Rahman Mani Ratnam Ilaiyaraaja 2000s tamil songs',
        'Harris Jayaraj Yuvan 2000s tamil hit songs audio',
        'Shankar tamil songs Enthiran Sivaji audio',
      ]
    },
    {
      id: '80s_classics',
      name: '80s Classics',
      color: 'from-[#f59e0b] to-[#c2410c]',
      emoji: '📻',
      subtitle: 'Before 1990',
      query: 'Ilaiyaraaja classic 80s tamil songs audio',
      queries: [
        'Ilaiyaraaja Ninaithale Innikkum Moondram Pirai songs',
        'Ilaiyaraaja Nayagan Punnagai Mannan songs tamil',
        'Ilaiyaraaja Agni Natchathiram Thalapathi songs',
        'Ilaiyaraaja SPB 80s classic tamil melody songs',
      ]
    },
  ];

  const [directorSongs, setDirectorSongs] = useState([]);
  const [selectedDirector, setSelectedDirector] = useState(null);
  const [directorLoading, setDirectorLoading] = useState(false);

  const fetchDirectorSongs = async (director) => {
    openDirectorIdRef.current = director.id;
    const isStillOpen = () => openDirectorIdRef.current === director.id;
    setSelectedDirector(director);
    setActiveTab('DirectorSongs');
    setDirectorLoading(true);
    setDirectorSongs([]);
    try {
      const cacheKey = `director_v3_${director.id}`; // bump version to invalidate old bad cache
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setDirectorSongs(JSON.parse(cached));
        setDirectorLoading(false);
        return;
      }
      // Use multi-query parallel fetch if queries array exists, else fall back to single query
      const queryList = director.queries || [director.query];
      const results = await Promise.allSettled(
        queryList.map(q => {
          // Force strictly Tamil audio, block other languages and junk formats
          const strictQuery = `${q} tamil audio song -telugu -hindi -malayalam -kannada -status -shorts -reels -jukebox -mashup -nonstop`;
          return searchSongs(strictQuery);
        })
      );

      if (results.every(r => r.status === 'rejected')) throw results[0].reason;

      // Flatten all results and shuffle heavily to mix different movies up
      let rawPool = results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
      rawPool = rawPool.sort(() => 0.5 - Math.random());

      // Apply strict Tamil + quality filter first
      rawPool = filterSongs(rawPool);

      // Deduplicate by ID, normalized title, and similarity (prevent same song)
      const seenIds = new Set();
      const seenTitleKeys = new Set();
      const addedTitles = [];
      const combined = [];

      for (const s of rawPool) {
        if (!s || !s.id) continue;
        if (s.durationSeconds && s.durationSeconds < 90) continue;
        if (s.durationSeconds && s.durationSeconds > 480) continue;

        if (seenIds.has(s.id)) continue;

        const tk = normalizeTitleKey(s.title || '');
        if (tk && seenTitleKeys.has(tk)) continue;

        // Skip if it is essentially the same song as one we already added
        if (addedTitles.some(t => isLikelySameSong(s.title, t))) continue;

        seenIds.add(s.id);
        if (tk) seenTitleKeys.add(tk);
        addedTitles.push(s.title || '');
        combined.push(s);

        if (combined.length >= 25) break;
      }

      if (combined.length > 0) sessionStorage.setItem(cacheKey, JSON.stringify(combined));
      if (isStillOpen()) setDirectorSongs(combined);
    } catch (err) {
      console.error('Director songs fetch error:', err);
      if (isStillOpen()) showToast('Could not load songs. Please try again.', 'error');
    } finally {
      if (isStillOpen()) setDirectorLoading(false);
    }
  };



  const getColorFromImage = (url) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.src = url;
      img.onload = () => {
        try {
          const size = 50;
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          canvas.width = size;
          canvas.height = size;
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;

          let bestR = 140, bestG = 217, bestB = 43; // fallback green
          let bestScore = -1;

          // Sample pixels and find the most vibrant/bright non-dark one
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const brightness = (r * 299 + g * 587 + b * 114) / 1000;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const saturation = max === 0 ? 0 : (max - min) / max;
            // Prefer bright + saturated colors, skip near-black
            if (brightness > 60 && saturation > 0.2) {
              const score = brightness * 0.4 + saturation * 200;
              if (score > bestScore) {
                bestScore = score;
                bestR = r; bestG = g; bestB = b;
              }
            }
          }

          // If still too dark, boost it
          const brightness = (bestR * 299 + bestG * 587 + bestB * 114) / 1000;
          if (brightness < 80) {
            const boost = 80 / Math.max(brightness, 1);
            bestR = Math.min(255, Math.round(bestR * boost));
            bestG = Math.min(255, Math.round(bestG * boost));
            bestB = Math.min(255, Math.round(bestB * boost));
          }

          // Hex, because callers append an alpha suffix like `${dominantColor}33`
          resolve('#' + [bestR, bestG, bestB].map(v => v.toString(16).padStart(2, '0')).join(''));
        } catch {
          resolve(BRAND_COLOR);
        }
      };
      img.onerror = () => resolve(BRAND_COLOR);
    });
  };

  // FEATURE: Offline detection
  useEffect(() => {
    const goOnline = () => { setIsOnline(true); showToast('Back online! 🌐', 'success'); };
    const goOffline = () => { setIsOnline(false); showToast('No internet connection 📵', 'error'); };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, [showToast]);

  // FEATURE: Listen History persistence
  useEffect(() => {
    localStorage.setItem('listenHistory', JSON.stringify(listenHistory.slice(0, 50)));
  }, [listenHistory]);

  useEffect(() => {
    if (currentSong) localStorage.setItem('savedCurrentSong', JSON.stringify(currentSong));
  }, [currentSong]);

  useEffect(() => {
    localStorage.setItem('musicHistory', JSON.stringify(searchHistory));
  }, [searchHistory]);

  useEffect(() => {
    localStorage.setItem('musicFavorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('musicPlaylists', JSON.stringify(playlists));
  }, [playlists]);

  // Update auto playlists
  useEffect(() => {
    setPlaylists(prev => prev.map(p => {
      if (p.isAuto && p.name === 'Your Top Hits') return { ...p, songs: topHits(songPlays) };
      if (p.isAuto && p.name === 'Trending Vibes') return { ...p, songs: trendingSongs.slice(0, 15) };
      return p;
    }));
  }, [songPlays, trendingSongs]);

  const toggleFavorite = (e, song) => {
    if (e) e.stopPropagation();
    const alreadyFav = favorites.some(s => s.id === song.id);
    if (alreadyFav) {
      showToast('Removed from Liked Songs', 'info');
      setFavorites(prev => prev.filter(s => s.id !== song.id));
    } else {
      showToast('Added to Liked Songs ❤️', 'success');
      setFavorites(prev => [song, ...prev].slice(0, 100));
    }
  };

  const renamePlaylist = () => {
    const name = renameDraft.trim();
    if (!name) return;
    setPlaylists(prev => prev.map(p => (p.id === openPlaylistId ? { ...p, name } : p)));
    setRenameDraft(null);
  };

  const deletePlaylist = () => {
    if (!window.confirm(`Delete playlist "${currentViewPlaylist.name}"?`)) return;
    setPlaylists(prev => prev.filter(p => p.id !== openPlaylistId));
    setActiveTab('Playlists');
    showToast('Playlist deleted', 'info');
  };

  const removeFromPlaylist = (songId) => {
    setPlaylists(prev => prev.map(p => (p.id === openPlaylistId ? { ...p, songs: p.songs.filter(s => s.id !== songId) } : p)));
  };

  const createPlaylist = () => {
    if (!newPlaylistName.trim()) return;
    const newPlaylist = {
      id: Date.now().toString(),
      name: newPlaylistName.trim(),
      isAuto: false,
      songs: []
    };
    setPlaylists(prev => [...prev, newPlaylist]);
    setNewPlaylistName('');
    showToast(`Playlist "${newPlaylistName.trim()}" created! 🎵`, 'success');
  };

  const addToPlaylist = (playlistId, song) => {
    const pl = playlists.find(p => p.id === playlistId);
    setPlaylists(prev => prev.map(p => {
      if (p.id === playlistId) {
        if (p.songs.some(s => s.id === song.id)) { showToast('Already in playlist!', 'info'); return p; }
        return { ...p, songs: [song, ...p.songs] };
      }
      return p;
    }));
    if (pl && !pl.songs.some(s => s.id === song.id)) showToast(`Added to "${pl?.name}" 🎶`, 'success');
    setShowPlaylistModal({ isOpen: false, songInfo: null });
  };

  useEffect(() => {
    if (!sleepEndsAt) return;
    // Compare with the clock: background tabs slow intervals down
    const tick = () => {
      const left = Math.ceil((sleepEndsAt - Date.now()) / 60000);
      setSleepMinutesLeft(Math.max(left, 0));
      if (left <= 0) {
        setIsPlaying(false);
        setSleepEndsAt(null);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [sleepEndsAt]);



  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const cached = sessionStorage.getItem('trendingSongs_v3');
        if (cached) {
          setTrendingSongs(JSON.parse(cached));
          return;
        }
        const hits = filterSongs(await fetchMix('mood=trending', 'latest tamil hit songs')).slice(0, 20);
        setTrendingSongs(hits);
        if (hits.length > 0) sessionStorage.setItem('trendingSongs_v3', JSON.stringify(hits));
      } catch (err) {
        console.error("Fetch trending error:", err);
        if (window.location.protocol.startsWith('http')) {
          console.log("Trending failed:", err.message);
        }
      }
    };
    fetchTrending();
  }, []);

  // ── CLEAN TITLE: Strip YouTube junk from song titles ─────────────────────
  const cleanTitle = (raw = '') => {
    return raw
      .replace(/\s*[|\-–—•·]\s*(official|lyric|lyrics|video|audio|song|songs|hd|hq|4k|8k|full|feat\.?|ft\.?|starring|music video|video song|audio song|tamil song|tamil|whatsapp status|status|remaster|remastered|\d{4})[^|\-–—•·]*/gi, '')
      .replace(/\s*\([^)]{0,40}(official|lyric|audio|hd|remaster|\d{4})[^)]*\)/gi, '')
      .replace(/\s*\[[^\]]{0,40}(official|lyric|audio|hd|remaster|\d{4})[^\]]*\]/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  // ── QUICK GENRE SEARCH ────────────────────────────────────────────────────
  const GENRE_CHIPS = [
    { label: '💪 Motivation', query: 'tamil motivational inspiring workout energetic songs' },
    { label: '💃 Kuthu', query: 'tamil kuthu mass dance songs' },
    { label: '❤️ Love', query: 'tamil love melody romantic songs' },
    { label: '😢 Sad', query: 'tamil sad feeling songs' },
    { label: '🔥 Trending', query: 'Anirudh 2024 2025 tamil trending songs' },
    { label: '🎸 Anirudh', query: 'Anirudh Ravichander tamil hit songs' },
    { label: '🎹 Rahman', query: 'AR Rahman evergreen tamil songs' },
    { label: '🎻 Harris', query: 'Harris Jayaraj tamil melody songs' },
    { label: '🎵 Yuvan', query: 'Yuvan Shankar Raja tamil hit songs' },
    { label: '📻 Classic', query: 'Ilaiyaraaja classic 80s 90s tamil songs' },
    { label: '🎤 Sid', query: 'Sid Sriram tamil songs' },
  ];

  const searchYoutube = async (e, overrideQuery) => {
    if (e && e.preventDefault) e.preventDefault();
    const q = overrideQuery || searchQuery;
    if (!q.trim()) return;
    setActiveTab('Search');
    setLoading(true);
    const searchId = ++searchIdRef.current;
    try {
      const results = filterSongs(await searchSongs(q + ' tamil song'), q);
      if (searchId !== searchIdRef.current) return; // a newer search has started
      setSongs(results);
      searchedQueryRef.current = q;
      if (results.length === 0) showToast('No songs found', 'info');
    } catch (err) {
      console.error(err);
      if (searchId === searchIdRef.current) showToast('Search failed. Please try again.', 'error');
    } finally {
      if (searchId === searchIdRef.current) setLoading(false);
    }
  };

  const searchFor = (text) => {
    setSearchQuery(text);
    searchYoutube(null, text);
  };

  // mood: keep to songs of that mood; null: songs similar to this one
  const fetchQueue = async (song, mood = null) => {
    const queueId = queueIdRef.current;
    setIsFetchingQueue(true);
    try {
      const candidates = mood
        ? await fetchMix(`mood=${mood}`, `tamil ${mood} songs`)
        : await fetchMix(`id=${song.id}`, `${song.artist} tamil songs`);
      if (queueId !== queueIdRef.current) return; // the user started another song meanwhile
      // Similar songs come closest first, so only mood lists are shuffled
      if (mood) candidates.sort(() => 0.5 - Math.random());
      const rawPool = filterSongs(candidates, mood ?? '');

      const seenIds = new Set([song.id]);
      if (currentSong) seenIds.add(currentSong.id);
      sessionPlayedIds.current.forEach(id => seenIds.add(id));

      const seenTitleKeys = new Set();
      seenTitleKeys.add(normalizeTitleKey(song.title || ''));
      if (currentSong) seenTitleKeys.add(normalizeTitleKey(currentSong.title || ''));

      const deduped = [];
      for (const s of rawPool) {
        if (!s || !s.id) continue;
        if (seenIds.has(s.id)) continue;
        if (s.durationSeconds && s.durationSeconds < 90) continue;
        if (s.durationSeconds && s.durationSeconds > 480) continue;

        const titleKey = normalizeTitleKey(s.title || '');
        if (titleKey && seenTitleKeys.has(titleKey)) continue;
        if (isLikelySameSong(s.title, song.title)) continue;
        if (currentSong && isLikelySameSong(s.title, currentSong.title)) continue;

        // Skip songs already played this session
        if (playedTitlesRef.current.some(played => isLikelySameSong(played, s.title))) continue;

        if (deduped.some(d => isLikelySameSong(d.title, s.title))) continue;

        seenIds.add(s.id);
        if (titleKey) seenTitleKeys.add(titleKey);
        deduped.push(s);
        if (deduped.length >= 40) break;
      }

      setQueue(prevQueue => {
        const prevIds = new Set(prevQueue.map(s => s.id));
        prevIds.add(song.id);
        if (currentSong) prevIds.add(currentSong.id);
        sessionPlayedIds.current.forEach(id => prevIds.add(id));

        const prevTitleKeys = new Set(prevQueue.map(s => normalizeTitleKey(s.title || '')).filter(Boolean));
        if (currentSong) prevTitleKeys.add(normalizeTitleKey(currentSong.title || ''));
        prevTitleKeys.add(normalizeTitleKey(song.title || ''));

        const newEntries = deduped.filter(s => {
          if (prevIds.has(s.id)) return false;
          const tk = normalizeTitleKey(s.title || '');
          if (tk && prevTitleKeys.has(tk)) return false;
          if (isLikelySameSong(s.title, song.title)) return false;
          if (currentSong && isLikelySameSong(s.title, currentSong.title)) return false;
          if (prevQueue.some(p => isLikelySameSong(p.title, s.title))) return false;
          return true;
        });
        return [...prevQueue, ...newEntries];
      });

    } catch (err) {
      console.error('fetchQueue error:', err);
    } finally {
      if (queueId === queueIdRef.current) setIsFetchingQueue(false);
    }
  };


  // Position now; before a restored song starts, the position it will start from
  const getPlayerTime = () => resumeAtRef.current || playerRef.current?.getCurrentTime() || 0;

  const seekTo = (seconds) => {
    setProgress(seconds);
    if (resumeAtRef.current > 0) resumeAtRef.current = seconds; // not started yet: applied in onStart
    else playerRef.current?.seekTo(seconds, 'seconds');
  };

  // upcoming: play these songs next (playlist, liked songs) instead of similar ones
  const playSong = useCallback(async (song, fromQueue = false, skipHistory = false, upcoming = null) => {
    // Extract color for dynamic background
    getColorFromImage(song.thumbnail).then(color => setDominantColor(color));

    pendingNextRef.current = false;
    loadFailedRef.current = false;
    resumeAtRef.current = 0;
    // Same song again: the player URL does not change, so restart it by hand
    if (song.id === currentSong?.id) playerRef.current?.seekTo(0, 'seconds');
    setProgress(0);
    setCurrentSong(song);
    setIsPlaying(true);
    setIsPlayerExpanded(true);
    sessionPlayedIds.current.add(song.id);
    playedTitlesRef.current = [song.title, ...playedTitlesRef.current].slice(0, 80);

    // Push current song to history stack BEFORE switching (so ⏮ can go back)
    if (!skipHistory && currentSong && currentSong.id !== song.id && (!playHistoryStack.current.length || playHistoryStack.current[playHistoryStack.current.length - 1]?.id !== currentSong.id)) {
      playHistoryStack.current.push(currentSong);
      // Keep stack size reasonable
      if (playHistoryStack.current.length > 50) playHistoryStack.current.shift();
    }

    // Track listen history
    setListenHistory(prev => {
      const filtered = prev.filter(s => s.id !== song.id);
      return [{ ...song, playedAt: Date.now() }, ...filtered].slice(0, 50);
    });

    setSearchHistory(prev => {
      const filtered = prev.filter(s => s.id !== song.id);
      return [song, ...filtered].slice(0, 20);
    });

    // A song picked from a mood search keeps that mood until the user picks something else.
    // "kuthu" in the title counts too: similar songs of a dance hit are often Hindi or Telugu.
    let mood = queueMood;
    if (upcoming) mood = null;
    else if (!fromQueue) {
      const fromSearch = songs.some(s => s.id === song.id);
      mood = (fromSearch && detectMood(searchedQueryRef.current)) || (hasWord(song.title, 'kuthu') ? 'kuthu' : null);
    }
    setQueueMood(mood);
    if (!fromQueue) queueIdRef.current++;

    if (upcoming) {
      setQueue(upcoming);
      setIsFetchingQueue(false);
      if (upcoming.length <= 5) fetchQueue(song);
    } else if (!fromQueue) {
      setQueue([]);
      localStorage.removeItem('savedQueue'); // Clear stale queue — fresh start each song
      fetchQueue(song, mood);
    } else {
      setQueue(prev => prev.filter(s => s.id !== song.id));
      if (queue.length <= 5) {
        fetchQueue(song, mood);
      }
    }
  }, [currentSong, queue, queueMood, songs]);

  const playFromList = (list, index) => playSong(list[index], false, false, list.slice(index + 1));

  const listPlayButtons = (list) => list.length > 0 && (
    <div className="flex gap-3">
      <button onClick={() => playFromList(list, 0)} className="flex items-center gap-2 px-5 py-2.5 rounded-full btn-brand text-sm font-bold">
        <Play size={16} fill="currentColor" /> Play All
      </button>
      <button onClick={() => playFromList([...list].sort(() => 0.5 - Math.random()), 0)} className="flex items-center gap-2 px-5 py-2.5 rounded-full btn-soft text-white text-sm font-bold">
        <Shuffle size={16} /> Shuffle
      </button>
    </div>
  );

  const togglePlay = () => {
    if (currentSong) setIsPlaying(p => !p);
  };

  // FEATURE: Share Song
  const shareSong = async (song) => {
    if (!song) return;
    const shareData = {
      title: song.title,
      text: `🎵 Listening to "${song.title}" by ${song.artist} on ISAI`,
      url: `${window.location.origin}/?song=${song.id}`
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareData.text}\n${shareData.url}`);
        showToast('Link copied to clipboard! 📋', 'success');
      }
    } catch { }
  };

  const fetchDesktopLyrics = async (song) => {
    lyricsSongIdRef.current = song.id;
    setDesktopLyrics(null);
    setLyricsLoading(true);
    const lyrics = await fetchLyrics(song);
    if (lyricsSongIdRef.current !== song.id) return; // the song changed meanwhile
    setDesktopLyrics(lyrics);
    setLyricsLoading(false);
  };

  const openLyrics = async (song) => {
    // follow: opened for the playing song, so move on with the player
    const follow = song.id === currentSong?.id;
    setLyricsView({ song, follow, lyrics: undefined });
    const lyrics = await fetchLyrics(song);
    // Ignore the answer if the user closed the view or opened another song meanwhile
    setLyricsView(v => (v?.song.id === song.id ? { ...v, lyrics } : v));
  };

  useEffect(() => {
    if (lyricsView?.follow && currentSong && lyricsView.song.id !== currentSong.id) openLyrics(currentSong);
  }, [currentSong, lyricsView]);

  // Fetch lyrics when the lyrics tab is open and the song changes
  useEffect(() => {
    if (desktopRightTab === 'lyrics' && currentSong && lyricsSongIdRef.current !== currentSong.id) {
      fetchDesktopLyrics(currentSong);
    }
  }, [currentSong, desktopRightTab]);

  const handleProgress = (state) => {
    if (resumeAtRef.current > 0) return; // keep showing the restored position until playback starts
    setProgress(state.playedSeconds);
    // Heard for 30 seconds = one play, so skipped songs do not count and repeats do
    if (state.playedSeconds < 5) playCountedRef.current = false;
    else if (state.playedSeconds >= 30 && !playCountedRef.current) {
      playCountedRef.current = true;
      setSongPlays(prev => addPlay(prev, currentSong));
    }
  };

  const handleSeek = (e) => seekTo(parseFloat(e.target.value));

  // force: called by the player (song ended / failed), so the double-tap guard must not swallow it
  const playNext = useCallback((force) => {
    const now = Date.now();
    if (force !== true && now - lastSkipTimeRef.current < 600) return; // Prevent accidental double taps
    lastSkipTimeRef.current = now;
    if (queue.length > 0) {
      playSong(queue[0], true);
    } else if (isFetchingQueue) {
      pendingNextRef.current = true; // plays as soon as the queue arrives
      return;
    } else if (fallbackSongs.length > 0) {
      const idx = fallbackSongs.findIndex(s => s.id === currentSong?.id);
      if (idx !== -1 && idx < fallbackSongs.length - 1) {
        playSong(fallbackSongs[idx + 1]);
      } else {
        playSong(fallbackSongs[0]); // loop back
      }
    }
  }, [queue, isFetchingQueue, fallbackSongs, currentSong, playSong]);

  const playPrev = useCallback(() => {
    // Pop from the play history stack to go back to the previous song
    if (playHistoryStack.current.length > 0) {
      // Peek first — skip any duplicate of current song at top of stack
      while (
        playHistoryStack.current.length > 0 &&
        playHistoryStack.current[playHistoryStack.current.length - 1]?.id === currentSong?.id
      ) {
        playHistoryStack.current.pop();
      }
      if (playHistoryStack.current.length > 0) {
        const prev = playHistoryStack.current.pop();
        // Push current song to front of queue so ▶ Next can come back
        setQueue(q => [currentSong, ...q.filter(s => s.id !== currentSong?.id)].slice(0, 60));
        playSong(prev, true, true); // keep the queue, and don't push the current song back to history
        return;
      }
    }
    // Fallback: use search results / trending songs
    const pool = [...songs, ...trendingSongs];
    const idx = pool.findIndex(s => s.id === currentSong?.id);
    if (idx > 0) playSong(pool[idx - 1]);
  }, [currentSong, songs, trendingSongs, playSong]);


  useEffect(() => {
    if (pendingNextRef.current && (queue.length > 0 || !isFetchingQueue)) playNext(true);
  }, [queue, isFetchingQueue, playNext]);

  useEffect(() => {
    if (isPlaying && loadFailedRef.current) playNext(true);
  }, [isPlaying, playNext]);

  const handlePlayerError = (e) => {
    console.error('Player error:', e);
    if (!isPlaying) {
      loadFailedRef.current = true; // restored song is unplayable: skip it only once the user presses play
      return;
    }
    playErrorCountRef.current += 1;
    // Some videos block embedding: skip those, but stop if nothing plays (e.g. offline)
    if (playErrorCountRef.current > 5) {
      playErrorCountRef.current = 0;
      setIsPlaying(false);
      showToast('Unable to play songs right now', 'error');
      return;
    }
    playNext(true);
  };

  const shuffleQueue = () => {
    if (queue.length < 2) return;
    setQueue(q => [...q].sort(() => 0.5 - Math.random()));
    showToast('Queue shuffled 🔀', 'info');
  };

  const toggleRepeat = () => {
    setIsRepeat(!isRepeat);
    showToast(isRepeat ? 'Repeat off' : 'Repeating this song 🔁', 'info');
  };

  const lastSkipTimeRef = useRef(0);
  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  playNextRef.current = playNext;
  playPrevRef.current = playPrev;

  const openInYouTubeMusic = (song) => {
    if (song.id === currentSong?.id) setIsPlaying(false); // don't play the same song twice
    window.open(`https://music.youtube.com/watch?v=${song.id}`, '_blank', 'noopener');
  };

  // Media keys / notification controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const seekBy = (delta) => {
      const player = playerRef.current;
      if (player) player.seekTo(Math.max((player.getCurrentTime() || 0) + delta, 0), 'seconds');
    };
    const handlers = {
      play: () => setIsPlaying(true),
      pause: () => setIsPlaying(false),
      stop: () => setIsPlaying(false),
      previoustrack: () => playPrevRef.current(),
      nexttrack: () => playNextRef.current(),
      seekbackward: (d) => seekBy(-(d.seekOffset || 10)),
      seekforward: (d) => seekBy(d.seekOffset || 10),
      seekto: (d) => playerRef.current?.seekTo(d.seekTime, 'seconds'),
    };
    for (const [action, handler] of Object.entries(handlers)) {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* action not supported here */ }
    }
  }, []);

  // Update MediaSession metadata when song changes (lock screen title + artwork + next/prev)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return;
    const thumb = currentSong.thumbnail || '/logo.png';
    // Make thumbnail URLs absolute (required for lock screen display on mobile)
    const toAbsolute = (url) => url.startsWith('http') ? url : `${window.location.origin}${url}`;
    const absThumb = toAbsolute(thumb);
    const hiRes = absThumb.replace(/(mq|sd)default\.jpg/i, 'hqdefault.jpg'); // the largest size every video has
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentSong.title || 'Unknown Title',
      artist: (currentSong.artist || 'Unknown Artist').replace(/ - Topic| VEVO/gi, ''),
      album: 'ISAI இசை · Play Infinity',
      artwork: [
        { src: absThumb, sizes: '96x96',   type: 'image/jpeg' },
        { src: absThumb, sizes: '128x128', type: 'image/jpeg' },
        { src: absThumb, sizes: '192x192', type: 'image/jpeg' },
        { src: hiRes,    sizes: '512x512', type: 'image/jpeg' },
      ]
    });
  }, [currentSong]);

  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  // Keep the screen on while playing: phones stop YouTube playback when they lock
  useEffect(() => {
    if (!isPlaying || !('wakeLock' in navigator)) return;
    let lock = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.hidden) return;
      try {
        const newLock = await navigator.wakeLock.request('screen');
        if (cancelled) newLock.release();
        else lock = newLock;
      } catch { /* refused, e.g. battery saver: music still plays */ }
    };
    acquire();
    // The browser drops the lock whenever the page is hidden
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release();
    };
  }, [isPlaying]);


  useEffect(() => {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !currentSong || !duration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: playbackSpeed,
        position: Math.min(progress, duration)
      });
    } catch { }
  }, [progress, duration, currentSong, playbackSpeed]);

  const displaySongs = fallbackSongs;
  const hasActiveSearchResults = searchQuery.trim().length > 0 && songs.length > 0;
  const shouldShowQueue = Boolean(currentSong) && !hasActiveSearchResults;

  // FEATURE: Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); if (currentSong) setIsPlaying(p => !p); }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekTo(Math.min(progress + 10, duration));
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekTo(Math.max(progress - 10, 0));
      }
      if (e.code === 'KeyN') { e.preventDefault(); playNext(); }
      if (e.code === 'KeyB') { e.preventDefault(); playPrev(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentSong, progress, duration, playNext, playPrev]);

  // FEATURE: Swipe gestures on Now Playing
  const swipeTouchStartX = useRef(null);
  const swipeTouchStartY = useRef(null);

  const createPlaylistForm = (
          <form onSubmit={(e) => { e.preventDefault(); createPlaylist(); }} className="flex gap-2 mb-4 shrink-0">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name"
              aria-label="New playlist name"
              className="flex-1 min-w-0 bg-black/25 px-4 py-3 rounded-xl outline-none text-white text-sm border border-line focus:border-brand"
            />
            <button type="submit" disabled={!newPlaylistName.trim()} className="px-4 rounded-xl bg-brand text-black text-sm font-bold disabled:opacity-40">Create</button>
          </form>
  );

  // Views used by both the mobile and the desktop layout
  const heroSong = currentSong ?? trendingSongs[0]; // big card on the desktop home page

  // Keeps the end of a list clear of the bottom menu and mini player
  const mobileBottomSpace = `calc(${currentSong ? 12 : 8}rem + env(safe-area-inset-bottom))`;

  const sharedViews = (
    <>
          {/* DIRECTOR SONGS VIEW */}
          {activeTab === 'DirectorSongs' && selectedDirector && (
            <div className="overflow-x-hidden min-h-screen animate-fade-in animate-slide-up-premium">
              {/* Hero Header */}
              <div className={`relative px-5 pt-12 pb-8 overflow-hidden`} style={{ background: `linear-gradient(160deg, ${dominantColor}55 0%, transparent 100%)` }}>
                <div className={`absolute inset-0 bg-gradient-to-br ${selectedDirector.color} opacity-20`} />
                <button onClick={() => setActiveTab('Home')} className="relative z-10 mb-5 w-11 h-11 bg-black/20 rounded-full flex items-center justify-center hover:bg-black/40 active:scale-95 transition-all">
                  <ArrowLeft size={18} className="text-white" />
                </button>
                <div className="relative z-10 flex items-center gap-4">
                  <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${selectedDirector.color} flex items-center justify-center text-3xl shadow-2xl`}>
                    {selectedDirector.emoji}
                  </div>
                  <div>
                    <p className="text-white/50 text-[10px] uppercase tracking-widest font-bold mb-1">✨ {selectedDirector.subtitle || 'Collection'}</p>
                    <h1 className="text-2xl font-black text-white">{selectedDirector.name}</h1>
                    <p className="text-white/40 text-xs mt-0.5">{directorSongs.length > 0 ? `${directorSongs.length} songs` : 'Loading...'}</p>
                  </div>
                </div>
              </div>

              {/* Song List */}
              <div className="px-4 pb-24 space-y-1 mt-2">
                {directorLoading ? (
                  [...Array(8)].map((_, i) => (
                    <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                      <div className="w-12 h-12 rounded-xl bg-white/10 shrink-0" />
                      <div className="flex-1">
                        <div className="h-3 bg-white/10 rounded-full w-3/4 mb-2" />
                        <div className="h-2.5 bg-white/10 rounded-full w-1/2" />
                      </div>
                    </div>
                  ))
                ) : directorSongs.length === 0 ? (
                  <div className="text-center py-20 opacity-40">
                    <p className="text-white font-bold text-lg">{selectedDirector.emoji}</p>
                    <p className="text-white/60 text-sm mt-2">No songs found</p>
                  </div>
                ) : (
                  directorSongs.map((song, idx) => (
                    <div key={`dir-${song.id}-${idx}`} onClick={() => playSong(song)} className="flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-all active:scale-[0.98] active:bg-white/5 group">
                      <div className="relative shrink-0">
                        <img src={song.thumbnail} alt="" className="w-12 h-12 object-cover rounded-xl shadow-sm" />
                        {currentSong?.id === song.id && isPlaying && (
                          <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                            <div className="flex gap-0.5 items-end h-4">
                              {[0, 1, 2].map(b => <div key={b} className="w-[3px] rounded-full animate-bounce" style={{ height: `${6 + b * 3}px`, backgroundColor: dominantColor, animationDelay: `${b * 0.1}s` }} />)}
                            </div>
                          </div>
                        )}
                        <div className="absolute top-1 left-1 bg-black/60 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">
                          {idx + 1}
                        </div>
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <h4 className="text-white text-[13px] font-semibold truncate">{song.title}</h4>
                        <p className="text-white/40 text-[11px] truncate mt-0.5">{song.artist}</p>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }} className="p-2 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity active:opacity-100">
                        <MoreVertical size={16} className="text-white/40" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
          {/* PLAYLISTS VIEW */}
          {activeTab === 'Playlists' && (
            <div className="p-6 pt-10">
              <h1 className="text-2xl font-bold text-white mb-8">Your Playlists</h1>
              {createPlaylistForm}
              <div className="space-y-3 pb-6">
                {playlists.map((pl) => (
                  <div
                    key={pl.id}
                    onClick={() => {
                      setOpenPlaylistId(pl.id);
                      setRenameDraft(null);
                      setActiveTab('PlaylistDetails');
                    }}
                    className="flex items-center gap-4 bg-card p-4 rounded-2xl cursor-pointer border border-line"
                  >
                    <div className="w-12 h-12 bg-line rounded-xl flex items-center justify-center text-brand">
                      <List size={24} />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-white text-sm">{pl.name}</h4>
                      <p className="text-xs text-white/65">{pl.songs.length} songs</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PLAYLIST DETAILS VIEW */}
          {activeTab === 'PlaylistDetails' && currentViewPlaylist && (
            <div className="p-6 pt-10 h-full">
              <div className="flex items-center gap-4 mb-6">
                <button onClick={() => setActiveTab('Playlists')} aria-label="Back" className="shrink-0 w-10 h-10 flex items-center justify-center bg-card rounded-full text-white">
                  <ArrowLeft size={18} />
                </button>
                {renameDraft === null ? (
                  <h2 className="flex-1 text-xl font-bold text-white truncate">{currentViewPlaylist.name}</h2>
                ) : (
                  <form onSubmit={(e) => { e.preventDefault(); renamePlaylist(); }} className="flex-1 min-w-0 flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      aria-label="Playlist name"
                      className="flex-1 min-w-0 bg-black/25 px-4 py-2 rounded-xl outline-none text-white text-sm border border-line focus:border-brand"
                    />
                    <button type="submit" disabled={!renameDraft.trim()} className="px-4 rounded-xl bg-brand text-black text-sm font-bold disabled:opacity-40">Save</button>
                  </form>
                )}
                {!currentViewPlaylist.isAuto && renameDraft === null && (
                  <>
                    <button onClick={() => setRenameDraft(currentViewPlaylist.name)} aria-label="Rename playlist" className="p-2 text-white/60 hover:text-white"><Pencil size={18} /></button>
                    <button onClick={deletePlaylist} aria-label="Delete playlist" className="p-2 text-white/60 hover:text-red-400"><Trash2 size={18} /></button>
                  </>
                )}
              </div>
              <div className="mb-6">{listPlayButtons(currentViewPlaylist.songs)}</div>
              <div className="space-y-3 pb-10">
                {currentViewPlaylist.songs.length === 0 && (
                  <p className="text-white/50 text-sm text-center py-10">No songs yet. Use "Add to Playlist" in a song's ⋮ menu.</p>
                )}
                {currentViewPlaylist.songs.map((song, idx) => (
                  <div key={song.id} onClick={() => playFromList(currentViewPlaylist.songs, idx)} className="flex items-center gap-3 bg-card p-3 rounded-2xl cursor-pointer border border-line">
                    <img src={song.thumbnail} alt="" className="w-12 h-12 rounded-xl object-cover" />
                    <div className="flex-1 overflow-hidden">
                      <h4 className="font-semibold text-white text-sm truncate">{song.title}</h4>
                      <p className="text-xs text-white/65 truncate">{song.artist}</p>
                    </div>
                    {!currentViewPlaylist.isAuto && (
                      <button onClick={(e) => { e.stopPropagation(); removeFromPlaylist(song.id); }} aria-label={`Remove ${song.title} from playlist`} className="p-2 shrink-0 text-white/40 hover:text-red-400"><X size={16} /></button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* PROFILE (LISTENING STATS) VIEW */}
          {activeTab === 'Profile' && (
            <div className="p-6 pt-12 h-full overflow-y-auto no-scrollbar">
              <div className="text-center mb-10">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-brand to-accent mx-auto p-1 mb-4 shadow-xl">
                  <img src="/logo.png" className="w-full h-full rounded-full border-4 border-surface object-cover" alt="User" />
                </div>
                <h2 className="text-2xl font-black text-white">Music Lover</h2>
                <p className="text-white/50 text-sm font-bold mt-1">ISAI Premium User</p>
              </div>

              <h3 className="text-lg font-black text-white mb-4">Your Listening Stats 📊</h3>
              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="bg-card p-5 rounded-3xl border border-white/5">
                  <Headphones size={24} className="text-brand mb-3" />
                  <p className="text-white text-3xl font-black">{playStats.total}</p>
                  <p className="text-white/40 text-[11px] font-bold uppercase tracking-wider mt-1">Total Streams</p>
                </div>
                <div className="bg-card p-5 rounded-3xl border border-white/5">
                  <Clock size={24} className="text-accent mb-3" />
                  <p className="text-white text-3xl font-black">
                    {Math.floor(totalListeningSeconds / 3600)}h {Math.floor((totalListeningSeconds % 3600) / 60)}m
                  </p>
                  <p className="text-white/40 text-[11px] font-bold uppercase tracking-wider mt-1">Time Listened</p>
                </div>
              </div>

              <h3 className="text-lg font-black text-white mb-4">Badges & Achievements 🏆</h3>
              <div className="space-y-3 mb-10">
                {[
                  { emoji: '🔥', name: 'Trending Setter', count: playStats.trending, goal: 10, text: 'Play 10 songs from Trending Now.' },
                  { emoji: '🎸', name: 'Anirudh Fanatic', count: playStats.anirudh, goal: 50, text: 'Stream Anirudh 50 times.' },
                ].map(({ emoji, name, count, goal, text }) => {
                  const unlocked = count >= goal;
                  return (
                    <div key={name} className={`flex items-center gap-4 bg-card p-4 rounded-2xl border ${unlocked ? 'border-brand/30 shadow-[0_5px_20px_rgba(140,217,43,0.1)]' : 'border-white/5'}`}>
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${unlocked ? 'bg-brand/20' : 'bg-white/5 opacity-50'}`}>{emoji}</div>
                      <div>
                        <h4 className={`text-white font-bold ${unlocked ? '' : 'opacity-50'}`}>{name}{unlocked ? '' : ' (Locked)'}</h4>
                        <p className="text-white/50 text-xs mt-0.5">{text} {Math.min(count, goal)}/{goal}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
    </>
  );


  return (
    <div className="flex items-center justify-center relative overflow-hidden font-['Outfit']" style={{ height: '100dvh' }}>
      <Backdrop thumbnail={(currentSong ?? trendingSongs[0])?.thumbnail} />

      {/* YouTube player (kept off-screen; the UI below controls it) */}
      {currentSong && (
        <div className="absolute top-[-9999px] left-[-9999px] w-[200px] h-[200px] opacity-0 pointer-events-none overflow-hidden">
          <ReactPlayer
            ref={playerRef}
            url={`https://www.youtube.com/watch?v=${currentSong.id}`}
            playing={isPlaying}
            loop={isRepeat}
            playbackRate={playbackSpeed}
            playsinline
            onStart={() => {
              playErrorCountRef.current = 0;
              if (resumeAtRef.current > 0) {
                playerRef.current?.seekTo(resumeAtRef.current, 'seconds');
                resumeAtRef.current = 0;
              } else {
                countPlay(currentSong); // a song resumed after reload was already counted
              }
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onProgress={handleProgress}
            onDuration={(seconds) => {
              setDuration(seconds);
              // Songs opened from a shared link have no length yet; lyrics matching needs it
              setCurrentSong(s => (s.durationSeconds ? s : { ...s, durationSeconds: Math.round(seconds) }));
            }}
            onEnded={() => playNext(true)}
            onError={handlePlayerError}
            volume={volume}
            width="200px"
            height="200px"
          />
        </div>
      )}

      {/* App Container - Mobile Layout (Premium Dark Theme) */}
      <div className="w-full h-[100dvh] max-w-[450px] relative overflow-hidden flex flex-col md:hidden text-white/70">

        {/* Offline Banner */}
        {!isOnline && (
          <div className="absolute top-0 left-0 right-0 z-[90] bg-red-600/90 backdrop-blur-sm text-white text-xs font-bold text-center py-2 flex items-center justify-center gap-2">
            <WifiOff size={12} /> No internet connection
          </div>
        )}


        {/* Mobile Main Content Area */}
        <div
          className="flex-1 overflow-y-auto no-scrollbar overscroll-contain scroll-smooth"
          style={{ paddingBottom: activeTab === 'Search' ? 0 : mobileBottomSpace }} // the search list scrolls by itself
        >
          {/* HOME VIEW */}
          {activeTab === 'Home' && (() => {
            const hour = new Date().getHours();
            const greeting = hour < 12 ? 'Good Morning ☀️' : hour < 17 ? 'Good Afternoon 🌤️' : hour < 21 ? 'Good Evening 🌆' : 'Good Night 🌙';
            const playFeatured = () => {
              if (currentSong) setIsPlayerExpanded(true);
              else if (trendingSongs.length > 0) playFromList(trendingSongs, 0);
              else setActiveTab('Search');
            };
            return (
              <div className="overflow-x-hidden animate-fade-in">
                {/* Editorial Hero Header */}
                <div className="relative px-6 pt-12 pb-6 overflow-hidden">
                  {/* Top Bar */}
                  <div className="flex items-center justify-between mb-7 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img src="/logo.png" alt="Logo" className="w-12 h-12 rounded-[18px] shadow-2xl border border-white/10" />
                        {isPlaying && <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-brand rounded-full border-[3px] border-black animate-pulse" />}
                      </div>
                      <div>
                        <p className="text-white/70 text-[13px] font-medium">{greeting}</p>
                        <h1 className="text-2xl font-black tracking-tight text-white">ISAI <span className="text-gradient">இசை</span></h1>
                      </div>
                    </div>
                    <div className="flex gap-2.5">
                      <button onClick={() => setActiveTab('Search')} aria-label="Search" className="w-11 h-11 btn-soft flex items-center justify-center rounded-full">
                        <Search size={20} className="text-white" />
                      </button>
                      <button onClick={() => setActiveTab('Profile')} aria-label="Profile" className="w-11 h-11 btn-soft flex items-center justify-center rounded-full">
                        <User size={20} className="text-white" />
                      </button>
                    </div>
                  </div>

                  {/* Featured / Now Playing Spotlight Card */}
                  <div className="relative z-10 animate-slide-up-premium">
                    <div 
                      onClick={playFeatured}
                      className="glass-panel rounded-[28px] p-4 group cursor-pointer active:scale-[0.98] transition-all overflow-hidden relative"
                    >
                      {/* Dynamic Background Glow */}
                      <div 
                        className="absolute -right-8 -bottom-8 w-40 h-40 rounded-full blur-[60px] opacity-20 pointer-events-none transition-colors duration-1000" 
                        style={{ backgroundColor: dominantColor }}
                      />
                      
                      <div className="flex items-center gap-4 relative z-10">
                        <div className="w-24 h-24 rounded-2xl overflow-hidden shadow-2xl shrink-0 border border-white/10">
                          <img 
                            src={currentSong ? currentSong.thumbnail : (trendingSongs[0]?.thumbnail || "/logo.png")} 
                            className={`w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ${isPlaying && currentSong ? 'animate-pulse-slow' : ''}`} 
                            alt="" 
                          />
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <h3 className="text-lg font-bold text-white leading-tight truncate">
                            {currentSong ? cleanTitle(currentSong.title) : 'Tamil Hits'}
                          </h3>
                          <p className="text-white/70 text-[13px] truncate mt-0.5 mb-2">
                            {currentSong ? currentSong.artist?.replace(/ - Topic| VEVO/gi, '') : 'Latest songs'}
                          </p>
                          <span className="inline-block px-2.5 py-1 text-[11px] font-bold rounded-full text-brand bg-brand/15">
                            {!currentSong ? 'Trending' : isPlaying ? 'Now playing' : 'Paused'}
                          </span>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); if (currentSong) togglePlay(); else playFeatured(); }}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          className="w-14 h-14 rounded-full btn-brand flex items-center justify-center shrink-0"
                        >
                          <PlayPauseIcon playing={isPlaying && currentSong} size={24} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Interactive Category Chips */}
                <div className="px-6 pt-1 overflow-x-auto flex gap-2.5 no-scrollbar pb-3">
                  {['All', '90s Hits', 'Anirudh', 'AR Rahman', 'Romantic', 'Dance', 'Harris Jayaraj', 'Melody', '80s Classic'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setActiveCategory(cat);
                        if (cat !== 'All') {
                          setSearchQuery(cat);
                          searchYoutube(null, cat);
                        } else {
                          setSearchQuery('');
                        }
                      }}
                      className={`h-11 px-5 rounded-full text-sm font-semibold whitespace-nowrap ${activeCategory === cat ? 'btn-brand' : 'btn-soft text-white/80'}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Quick Access Grid */}
                <div className="px-6 mt-4 stagger">
                  <div className="grid grid-cols-2 gap-3 mb-9">
                    {[
                      { label: 'Liked Songs', icon: <Heart size={20} strokeWidth={2.4} />, tab: 'Favorites', count: `${favorites.length} songs`, color: 'from-[#ff7a8a] to-[#ff4d6d]' },
                      { label: 'History', icon: <History size={20} strokeWidth={2.4} />, tab: 'History', count: `${listenHistory.length} recent`, color: 'from-[#2dd4bf] to-[#0ea5b7]' },
                      { label: 'Playlists', icon: <List size={20} strokeWidth={2.4} />, tab: 'Playlists', count: `${playlists.length} lists`, color: 'from-[#b388ff] to-[#8b5cf6]' },
                      { label: 'Discover', icon: <Search size={20} strokeWidth={2.4} />, tab: 'Search', count: 'New music', color: 'from-[#ffc65c] to-[#ff8a3d]' },
                    ].map(({ label, icon, tab, count, color }) => (
                      <button key={tab} onClick={() => setActiveTab(tab)} className="btn-soft rounded-[20px] p-3 flex items-center gap-3 text-left">
                        <span className={`w-11 h-11 rounded-[14px] bg-gradient-to-br ${color} flex items-center justify-center shrink-0 text-white shadow-lg`}>
                          {icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-white text-sm font-semibold truncate">{label}</span>
                          <span className="block text-white/60 text-xs">{count}</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* 🎬 Music Directors */}
                  <div className="mb-10">
                    <SectionTitle>Music Directors</SectionTitle>
                    <div className="flex overflow-x-auto gap-4 no-scrollbar pb-2 -mx-6 px-6">
                      {MUSIC_DIRECTORS.map((director) => (
                        <div
                          key={director.id}
                          onClick={() => fetchDirectorSongs(director)}
                          className="flex flex-col items-center gap-3 shrink-0 active:scale-95 transition-all group cursor-pointer"
                        >
                          <div
                            className="relative w-24 h-24 rounded-full overflow-hidden shadow-xl transition-all group-active:scale-90"
                            style={{ border: `2px solid ${director.accentColor}55` }}
                          >
                            <img
                              src={director.photo}
                              alt={director.name}
                              className="absolute inset-0 w-full h-full object-cover object-top"
                              onError={(e) => { e.target.style.display = "none"; }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                            <div
                              className="absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                              style={{ boxShadow: `inset 0 0 0 2px ${director.accentColor}` }}
                            />
                          </div>
                          <span
                            className="text-white/90 text-[13px] font-semibold text-center leading-tight w-24 truncate"
                          >
                            {director.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 🕰️ Era Collections */}
                  <div className="mb-10">
                    <SectionTitle>Time Travel</SectionTitle>
                    <div className="flex overflow-x-auto gap-4 no-scrollbar pb-2 -mx-6 px-6">
                      {ERA_COLLECTIONS.map((era) => (
                        <div
                          key={era.id}
                          onClick={() => fetchDirectorSongs(era)}
                          className="flex-shrink-0 w-44 h-28 rounded-[24px] relative overflow-hidden cursor-pointer active:scale-95 transition-all shadow-2xl group border border-white/10"
                        >
                          <div className={`absolute inset-0 bg-gradient-to-br ${era.color} opacity-90`} />
                          <div className="absolute inset-0 bg-black/10" />
                          <div className="absolute inset-0 p-4 flex flex-col justify-between">
                            <span className="text-2xl drop-shadow-2xl group-active:scale-125 transition-transform">{era.emoji}</span>
                            <div>
                              <h3 className="text-white font-bold text-base leading-none">{era.name}</h3>
                              <p className="text-white/90 text-xs font-medium mt-1">{era.subtitle}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Jump Back In */}
                  {(searchHistory.length > 0 || listenHistory.length > 0) && (
                    <div className="mb-6">
                      <SectionTitle onSeeAll={() => setActiveTab('History')}>Jump Back In</SectionTitle>
                      <div className="flex overflow-x-auto gap-3 no-scrollbar pb-2 -mx-6 px-6">
                        {(listenHistory.length > 0 ? listenHistory : searchHistory).slice(0, 8).map((song, i) => (
                          <div key={`jump-${i}`} onClick={() => playSong(song)} className="flex flex-col w-[110px] shrink-0 cursor-pointer group active:scale-95 transition-all">
                            <div className="relative w-[110px] h-[110px] mb-2 rounded-2xl overflow-hidden shadow-lg">
                              <img src={song.thumbnail} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                              {currentSong?.id === song.id && (
                                <div className="absolute inset-0 bg-black/50 flex items-center justify-center" style={{ background: `${dominantColor}66` }}>
                                  {isPlaying ? <Pause size={24} fill="white" className="text-white drop-shadow" /> : <Play size={24} fill="white" className="text-white drop-shadow ml-1" />}
                                </div>
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                            </div>
                            <span className="text-white text-[13px] font-semibold truncate leading-tight">{cleanTitle(song.title)}</span>
                            <span className="text-white/60 text-xs truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggested For You — based on listen history mood */}
                  {listenHistory.length >= 3 && trendingSongs.length > 0 && (() => {
                    // Pick mood from most recent song listened
                    const recentTitle = (listenHistory[0]?.title || '').toLowerCase();
                    const isLove = /love|kadhal|romantic|melody|vaseegara|nenjukkul|hosanna|un perai/.test(recentTitle);
                    const isKuthu = /kuthu|mass|dance|rowdy|vaathi|verithanam|appadi/.test(recentTitle);
                    const suggestedLabel = isLove ? 'More Love Songs' : isKuthu ? 'More Kuthu Bangers' : 'Picked For You';
                    // Filter trending that don't overlap with listenHistory
                    const playedIds = new Set(listenHistory.map(s => s.id));
                    const suggested = trendingSongs.filter(s => !playedIds.has(s.id)).slice(0, 10);
                    if (suggested.length < 3) return null;
                    return (
                      <div className="mb-6">
                        <SectionTitle>{suggestedLabel}</SectionTitle>
                        <div className="flex overflow-x-auto gap-3 no-scrollbar pb-2 -mx-6 px-6">
                          {suggested.map((song, i) => (
                            <div key={`sug-${i}`} onClick={() => playSong(song)} className="flex flex-col w-[130px] shrink-0 cursor-pointer group active:scale-95 transition-all">
                              <div className="relative w-[130px] h-[130px] mb-2 rounded-2xl overflow-hidden shadow-lg">
                                <img src={song.thumbnail} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                                {currentSong?.id === song.id && isPlaying && (
                                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                    <div className="flex gap-[2px] items-end h-5">
                                      {[0, 1, 2].map(b => <div key={b} className="w-1 rounded-full animate-bounce" style={{ height: `${8 + b * 4}px`, backgroundColor: dominantColor, animationDelay: `${b * 0.1}s` }} />)}
                                    </div>
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                              </div>
                              <span className="text-white text-[13px] font-semibold truncate leading-tight">{cleanTitle(song.title)}</span>
                              <span className="text-white/60 text-xs truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}


                  {/* Trending Now */}
                  {trendingSongs.length > 0 && (
                    <div className="mb-6">
                      <SectionTitle>Trending Now</SectionTitle>
                      <div className="flex overflow-x-auto gap-3 no-scrollbar pb-2 -mx-6 px-6">
                        {trendingSongs.slice(0, 10).map((song, i) => (
                          <div key={`trend-${i}`} onClick={() => playSong(song)} className="flex flex-col w-[130px] shrink-0 cursor-pointer group active:scale-95 transition-all">
                            <div className="relative w-[130px] h-[130px] mb-2 rounded-2xl overflow-hidden shadow-lg">
                              <img src={song.thumbnail} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                              <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-sm text-white text-[10px] font-black px-2 py-0.5 rounded-full">#{i + 1}</div>
                              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                            </div>
                            <span className="text-white text-[13px] font-semibold truncate leading-tight">{song.title}</span>
                            <span className="text-white/60 text-xs truncate mt-0.5">{song.artist}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Your Playlists */}
                  {playlists.length > 0 && (
                    <div className="mb-6">
                      <SectionTitle onSeeAll={() => setActiveTab('Playlists')}>Your Playlists</SectionTitle>
                      <div className="flex overflow-x-auto gap-3 no-scrollbar pb-2 -mx-6 px-6">
                        {playlists.map((pl, i) => (
                          <div key={pl.id} onClick={() => { setOpenPlaylistId(pl.id); setRenameDraft(null); setActiveTab('PlaylistDetails'); }} className="flex flex-col w-[110px] shrink-0 cursor-pointer active:scale-95 transition-all">
                            <div className="w-[110px] h-[110px] mb-2 rounded-2xl overflow-hidden shadow-lg bg-[#2a2a2a] flex items-center justify-center relative">
                              {pl.songs.length > 0 ? (
                                <div className="grid grid-cols-2 w-full h-full">
                                  {pl.songs.slice(0, 4).map((s, si) => <img key={si} src={s.thumbnail} alt="" className="w-full h-full object-cover" />)}
                                </div>
                              ) : (
                                <div className={`w-full h-full bg-gradient-to-br ${['from-purple-600 to-blue-500', 'from-green-600 to-teal-500', 'from-orange-600 to-pink-500', 'from-red-600 to-yellow-500'][i % 4]} flex items-center justify-center`}>
                                  <List size={32} className="text-white/80" />
                                </div>
                              )}
                            </div>
                            <span className="text-white text-[13px] font-semibold truncate">{pl.name}</span>
                            <span className="text-white/60 text-xs mt-0.5">{pl.songs.length} songs</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggestions for you (fallback songs) */}
                  <div className="mb-24">
                    <SectionTitle>Suggested for You</SectionTitle>
                    <div className="space-y-1">
                      {fallbackSongs.slice(0, 10).map((song, i) => (
                        <div key={`sugg-${song.id}`} onClick={() => playSong(song)} className="flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-all active:scale-[0.98] active:bg-white/5 group">
                          <div className="relative shrink-0">
                            <img src={song.thumbnail} alt="" className="w-12 h-12 object-cover rounded-xl shadow-sm" />
                            {currentSong?.id === song.id && isPlaying && (
                              <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                                <div className="flex gap-0.5 items-end h-4">
                                  {[0, 1, 2].map(b => <div key={b} className="w-[3px] rounded-full animate-bounce" style={{ height: `${6 + b * 3}px`, backgroundColor: dominantColor, animationDelay: `${b * 0.1}s` }} />)}
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <h4 className="text-white text-[13px] font-semibold truncate">{song.title}</h4>
                            <p className="text-white/60 text-xs truncate mt-0.5">{song.artist}</p>
                          </div>
                          <button onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }} className="p-2 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity active:opacity-100">
                            <MoreVertical size={16} className="text-white/60" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* FAVORITES VIEW */}
          {activeTab === 'Favorites' && (
            <div className="overflow-x-hidden min-h-screen animate-fade-in animate-slide-up-premium">
              <div className="px-5 pt-12 pb-6 flex flex-col justify-end" style={{ background: `linear-gradient(to bottom, ${dominantColor}66 0%, transparent 100%)` }}>
                <div onClick={() => setActiveTab('Home')} className="mb-6 bg-black/20 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer hover:bg-black/40 active:scale-95 transition-all">
                  <ArrowLeft size={20} className="text-white" />
                </div>
                <h1 className="text-3xl font-bold text-white tracking-tight leading-tight">Liked Songs</h1>
                <p className="text-sm text-white/70 mt-1 mb-4 font-medium">{favorites.length} songs</p>
                {listPlayButtons(favorites)}
              </div>
              <div className="px-4 pb-24 space-y-1">
                {favorites.length > 0 ? favorites.map((song, idx) => (
                  <DesktopSongRow key={song.id} song={song} onSelect={() => playFromList(favorites, idx)} isFavorite={true} onToggleFavorite={(e) => toggleFavorite(e, song)} />
                )) : (
                  <div className="flex flex-col items-center justify-center pt-16 pb-8 text-center px-6">
                    <div className="relative mb-6">
                      <div className="w-28 h-28 rounded-full flex items-center justify-center" style={{ background: `${dominantColor}22`, border: `2px solid ${dominantColor}44` }}>
                        <Heart size={44} className="text-brand" />
                      </div>
                      <div className="absolute -top-1 -right-1 text-2xl animate-bounce">🎵</div>
                      <div className="absolute -bottom-1 -left-2 text-xl animate-bounce" style={{ animationDelay: '0.2s' }}>🎶</div>
                    </div>
                    <h3 className="text-white font-bold text-lg mb-2">No liked songs yet</h3>
                    <p className="text-white/60 text-sm leading-relaxed mb-6">Tap the ♥ heart on any song while it's playing to save it here</p>
                    <button
                      onClick={() => setActiveTab('Search')}
                      className="px-6 py-3 rounded-full font-bold text-sm text-black"
                      style={{ background: dominantColor }}
                    >
                      🔍 Discover Songs
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LISTEN HISTORY VIEW */}
          {activeTab === 'History' && (
            <div className="overflow-x-hidden min-h-screen animate-fade-in animate-slide-up-premium">
              <div className="px-5 pt-12 pb-6" style={{ background: `linear-gradient(to bottom, ${dominantColor}55 0%, transparent 100%)` }}>
                <button onClick={() => setActiveTab('Home')} className="mb-4 w-11 h-11 bg-black/20 rounded-full flex items-center justify-center hover:bg-black/30 active:scale-95 transition-all">
                  <ArrowLeft size={18} className="text-white" />
                </button>
                <h1 className="text-3xl font-bold text-white">Recently Played</h1>
                <p className="text-sm text-white/50 mt-1 font-medium">{listenHistory.length} songs</p>
              </div>
              <div className="px-4 pb-24 space-y-1">
                {listenHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center pt-20 text-center opacity-40">
                    <History size={48} className="mb-4 text-white/60" />
                    <p className="text-white font-bold">No history yet</p>
                    <p className="text-white/60 text-sm mt-1">Play a song to see it here</p>
                  </div>
                ) : (
                  listenHistory.map((song, idx) => (
                    <div key={`${song.id}-${idx}`} onClick={() => playSong(song)} className="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all active:scale-[0.98]">
                      <div className="relative shrink-0">
                        <img src={song.thumbnail} alt="" className="w-12 h-12 object-cover rounded-xl shadow-sm" />
                        {currentSong?.id === song.id && isPlaying && (
                          <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                            <div className="flex gap-0.5 items-end h-4">
                              {[0, 1, 2].map(b => <div key={b} className="w-[3px] rounded-full animate-bounce" style={{ height: `${6 + b * 4}px`, backgroundColor: dominantColor, animationDelay: `${b * 0.1}s` }} />)}
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <h4 className="font-semibold text-white text-[14px] truncate">{song.title}</h4>
                        <p className="text-[12px] text-white/60 truncate mt-0.5">{song.artist}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <p className="text-[10px] text-white/60">
                          {song.playedAt ? new Date(song.playedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </p>
                        <button onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }} className="p-1.5">
                          <MoreVertical size={14} className="text-white/60" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {sharedViews}

          {/* SEARCH VIEW */}
          {activeTab === 'Search' && (
            <div className="p-4 pb-0 pt-10 flex flex-col h-full animate-fade-in animate-slide-up-premium">
              <h1 className="text-3xl font-bold text-white tracking-tight mb-4">Search</h1>
              <div className="mb-4 shrink-0">
                <SearchBox
                  value={searchQuery}
                  onChange={setSearchQuery}
                  onSearch={searchFor}
                  inputClassName="w-full h-13 bg-card text-white placeholder:text-white/55 pl-12 pr-12 rounded-full outline-none font-medium text-base border border-line focus:border-brand focus:ring-4 focus:ring-brand/15 transition-all"
                >
                  <Search className="absolute left-4 top-4 text-brand pointer-events-none" size={20} />
                  {searchQuery && (
                    <button type="button" aria-label="Clear search" onClick={() => { setSearchQuery(''); setSongs([]); }} className="absolute right-1 top-1 w-11 h-11 flex items-center justify-center text-white/60 active:scale-90 transition-transform">
                      <X size={20} />
                    </button>
                  )}
                </SearchBox>
              </div>

              {/* Quick Genre Chips */}
              {songs.length === 0 && !loading && (
                <div className="mb-4 shrink-0">
                  <p className="text-xs text-white/60 font-bold uppercase tracking-wider mb-2">Browse by mood</p>
                  <div className="flex overflow-x-auto gap-2 no-scrollbar pb-1">
                    {GENRE_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        onClick={() => { setSearchQuery(chip.label); searchYoutube(null, chip.query); }}
                        className="shrink-0 h-11 px-4 rounded-full text-sm font-semibold btn-soft text-white whitespace-nowrap"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto no-scrollbar overscroll-contain" style={{ paddingBottom: mobileBottomSpace }}>
                {songs.length === 0 && searchHistory.length > 0 && (
                  <div className="mb-6 mt-2 px-1 animate-fade-in">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider">Recent</h3>
                      <button
                        onClick={() => { setSearchHistory([]); localStorage.removeItem('musicHistory'); }}
                        className="text-[10px] uppercase font-bold text-brand hover:opacity-70 transition-opacity"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="space-y-1">
                      {searchHistory.slice(0, 5).map((item, i) => (
                        <div
                          key={i}
                          onClick={() => { setSearchQuery(item.title || item); searchYoutube(null, item.title || item); }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 cursor-pointer transition-all active:scale-[0.98]"
                        >
                          <div className="w-9 h-9 bg-[#2a2a2a] rounded-lg flex items-center justify-center shrink-0">
                            <Clock size={14} className="text-white/60" />
                          </div>
                          <span className="text-white text-sm font-medium truncate">{typeof item === 'string' ? item : item.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {loading ? (
                  <div className="space-y-2 mt-4 px-1">
                    {[...Array(6)].map((_, i) => <SkeletonRow key={i} />)}
                  </div>
                ) : (
                  <>
                    {(songs.length > 0 || fallbackSongs.length > 0) && (
                      <h3 className="text-xs font-bold text-white/60 mb-3 px-1 uppercase tracking-wider">
                        {songs.length > 0 ? `${songs.length} results` : 'Suggestions for you'}
                      </h3>
                    )}
                    <div className="space-y-1">
                      {(songs.length > 0 ? songs : fallbackSongs).map((song) => (
                        <div key={song.id} onClick={() => playSong(song)} className="flex items-center gap-3 p-2 hover:bg-[#ffffff0a] rounded-xl cursor-pointer transition-all active:scale-[0.98] active:opacity-80">
                          <div className="relative shrink-0">
                            <img src={song.thumbnail} alt="" className="w-12 h-12 object-cover rounded-xl shadow-sm" />
                            {currentSong?.id === song.id && isPlaying && (
                              <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                                <div className="flex gap-[2px] items-end h-4">
                                  {[0, 1, 2].map(b => <div key={b} className="w-[3px] rounded-full animate-bounce" style={{ height: `${7 + b * 3}px`, backgroundColor: dominantColor, animationDelay: `${b * 0.1}s` }} />)}
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <h4 className="font-semibold text-white text-[13px] truncate leading-snug">{cleanTitle(song.title)}</h4>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="text-xs text-white/60 truncate">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                              {song.durationSeconds > 0 && (
                                <span className="text-xs text-white/60 shrink-0 tabular-nums">{Math.floor(song.durationSeconds / 60)}:{String(song.durationSeconds % 60).padStart(2, '0')}</span>
                              )}
                            </div>
                          </div>
                          <button onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }} className="p-2 text-white/60 shrink-0">
                            <MoreVertical size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

        </div>

        {/* NOW PLAYING FULL-SCREEN OVERLAY (Spotify/YouTube Music style slide-up) */}
        {currentSong && (
          <div
            className="absolute inset-0 z-50 flex flex-col bg-surface transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
            style={{ transform: isPlayerExpanded ? 'translateY(0)' : 'translateY(100%)' }}
            onTouchStart={(e) => { swipeTouchStartX.current = e.touches[0].clientX; swipeTouchStartY.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => {
              if (swipeTouchStartX.current === null) return;
              const dx = e.changedTouches[0].clientX - swipeTouchStartX.current;
              const dy = e.changedTouches[0].clientY - swipeTouchStartY.current;
              // Swipe down to minimize player
              if (dy > Math.abs(dx) && dy > 80) {
                setIsPlayerExpanded(false);
              }
              // Swipe left/right for Next/Prev
              else if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 60) {
                if (dx < 0) { playNext(); showToast('Next song ⏭', 'info'); }
                else { playPrev(); showToast('Previous song ⏮', 'info'); }
              }
              swipeTouchStartX.current = null;
              swipeTouchStartY.current = null;
            }}
          >
            <Backdrop thumbnail={currentSong.thumbnail} />
            {/* Drag Handle */}
            <div className="flex justify-center pt-4 pb-2 z-10 relative cursor-pointer" onClick={() => setIsPlayerExpanded(false)}>
              <div className="w-10 h-1 rounded-full bg-white/25" />
            </div>
            <div className="flex items-center justify-between px-5 pb-2 z-10 relative">
              <button onClick={() => setIsPlayerExpanded(false)} aria-label="Close player" className="w-11 h-11 btn-soft rounded-full flex items-center justify-center text-white">
                <ChevronDown size={24} />
              </button>
              <div className="text-center flex flex-col text-white font-semibold flex-1">
                <span className="text-xs font-medium text-white/60">Now Playing</span>
                <span className="text-xs truncate max-w-[200px] mx-auto">{cleanTitle(currentSong.title)}</span>
              </div>
              <button onClick={() => setShareCardSong(currentSong)} aria-label="Make a share card" className="w-11 h-11 btn-soft rounded-full flex items-center justify-center text-white">
                <Instagram size={20} />
              </button>
            </div>

            {currentSong ? (
              <div className="flex-1 flex flex-col items-center px-4 relative z-10 w-full overflow-y-auto no-scrollbar pb-24">
                {/* PREMIUM: Audio Visualizer / Glowing Halo around Image */}
                <div
                  onDoubleClick={() => {
                    setVisualizerMode(prev => (prev + 1) % 3);
                    showToast(['Visualizer: Equalizer 🎚', 'Visualizer: Halo Pulse 🟢', 'Visualizer: Minimal ⚪'][visualizerMode === 2 ? 0 : visualizerMode + 1]);
                  }}
                  className={`mt-2 mb-2 w-[min(310px,75vw)] aspect-square relative mx-auto rounded-3xl overflow-hidden bg-card shrink-0 border border-[#ffffff1a] transition-[box-shadow] duration-700 ${isPlaying ? 'art-breathe' : ''}`}
                  style={{
                    boxShadow: visualizerMode !== 2 && isPlaying
                      ? `0 20px 60px -10px ${dominantColor}60, 0 0 40px ${dominantColor}50`
                      : `0 30px 60px rgba(0,0,0,0.7)`
                  }}
                >
                  <img
                    key={currentSong.id}
                    {...highResCover(currentSong.thumbnail)}
                    alt="Cover"
                    className="animate-fade-in w-full h-full object-cover block absolute inset-0 z-0 select-none pointer-events-none"
                  />

                  {visualizerMode === 0 && (
                    <Equalizer bars={24} playing={isPlaying} color={dominantColor} barClassName="max-w-[4px]"
                      className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end justify-center gap-[3px] px-8 pb-4 z-10 pointer-events-none" />
                  )}
                </div>

                <p className="text-xs text-white/50 mt-3">Double tap art to change theme</p>

                <div className="glass-panel rounded-[32px] w-full max-w-[380px] shrink-0 mt-5 mb-7 p-4 flex flex-col items-center">
                {/* Song Info */}
                <div key={`info-${currentSong.id}`} className="w-full max-w-[340px] mt-1 mb-4 flex items-center gap-3 rise">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-[22px] font-bold text-white truncate leading-tight">{cleanTitle(currentSong.title)}</h2>
                    <p className="text-[16px] text-white/60 font-medium mt-1 truncate">{currentSong.artist?.replace(/ - Topic| VEVO/gi, '') || 'Unknown Artist'}</p>
                  </div>
                  <div className="shrink-0">
                    <AnimatedHeart className="w-12 h-12 btn-soft rounded-full" size={22} isFavorite={favoriteIds.has(currentSong.id)} onClick={(e) => toggleFavorite(e, currentSong)} />
                  </div>
                </div>

                {/* Progress Bar (Line) — thicker with scrub thumb */}
                <div className="w-full max-w-[340px] relative mt-2 group px-2">
                  <input
                    type="range" min={0} max={duration || 1} value={progress} onChange={handleSeek}
                    className="absolute inset-x-2 top-0 h-8 -mt-2 opacity-0 z-20 cursor-pointer w-[calc(100%-16px)]"
                  />
                  <div className="w-full h-[5px] bg-white/10 rounded-full relative mb-1 mt-3">
                    {/* Filled track */}
                    <div
                      className="h-full rounded-full absolute top-0 left-0 transition-all duration-200 pointer-events-none"
                      style={{
                        width: `${(progress / (duration || 1)) * 100}%`,
                        backgroundColor: dominantColor,
                        boxShadow: `0 0 8px ${dominantColor}88`
                      }}
                    />
                    {/* Thumb dot */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full shadow-xl border-2 border-black pointer-events-none transition-all duration-200"
                      style={{
                        left: `calc(${(progress / (duration || 1)) * 100}% - 8px)`,
                        backgroundColor: dominantColor,
                        boxShadow: `0 0 12px ${dominantColor}`
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-white/60 font-bold tracking-widest mt-3">
                    <span>{formatTime(progress)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-between w-full max-w-[340px] mt-5 mb-6">
                  <button onClick={shuffleQueue} aria-label="Shuffle queue" className="w-11 h-11 flex items-center justify-center text-white/70 transition-transform active:scale-75"><Shuffle size={20} /></button>
                  <button onClick={playPrev} aria-label="Previous song" className="w-13 h-13 btn-soft rounded-full flex items-center justify-center text-white"><SkipBack size={24} fill="currentColor" /></button>

                  <button
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className={`w-[76px] h-[76px] flex items-center justify-center rounded-full btn-brand ${isPlaying ? 'play-ring' : ''}`}
                  >
                    <PlayPauseIcon playing={isPlaying} size={32} />
                  </button>

                  <button onClick={playNext} aria-label="Next song" className="w-13 h-13 btn-soft rounded-full flex items-center justify-center text-white"><SkipForward size={24} fill="currentColor" /></button>
                  <button onClick={toggleRepeat} aria-label="Repeat song" aria-pressed={isRepeat} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-75 ${isRepeat ? 'text-brand bg-brand/15' : 'text-white/70'}`}><Repeat size={20} /></button>
                </div>

                {/* Bottom Tool Bar */}
                <div className="grid grid-cols-6 w-full max-w-[340px] relative rounded-[24px] bg-black/20 border border-white/10 py-1.5">
                  <button onClick={() => setShowSleepModal(true)} className={`tool-btn ${sleepMinutesLeft > 0 ? 'text-brand' : ''}`}>
                    <Clock size={20} className={sleepMinutesLeft > 0 ? 'animate-pulse' : ''} />
                    <span>{sleepMinutesLeft > 0 ? `${sleepMinutesLeft}m` : 'Timer'}</span>
                  </button>

                  <button onClick={() => openLyrics(currentSong)} className="tool-btn">
                    <Mic2 size={20} />
                    <span>Lyrics</span>
                  </button>

                  {/* Speed Picker */}
                  <div className="relative">
                    <button
                      onClick={() => setShowSpeedMenu(s => !s)}
                      className={`tool-btn w-full ${playbackSpeed !== 1 ? 'text-brand' : ''}`}
                    >
                      <Gauge size={20} />
                      <span>{playbackSpeed}x</span>
                    </button>
                    {showSpeedMenu && (
                      <div className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-sheet border border-line rounded-2xl shadow-2xl p-2 z-50 flex flex-col gap-1 min-w-[80px]">
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map(s => (
                          <button key={s} onClick={() => { setPlaybackSpeed(s); setShowSpeedMenu(false); showToast(`Speed: ${s}x 🎚️`, 'info'); }}
                            className={`text-sm font-bold px-3 py-1.5 rounded-xl transition-all ${playbackSpeed === s ? 'bg-brand text-black' : 'text-white hover:bg-line'}`}
                          >{s}x</button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button onClick={() => shareSong(currentSong)} className="tool-btn">
                    <Share2 size={20} />
                    <span>Share</span>
                  </button>

                  <button onClick={() => document.getElementById('up-next')?.scrollIntoView({ behavior: 'smooth' })} className="tool-btn">
                    <List size={20} />
                    <span>Queue</span>
                  </button>

                  <button onClick={() => openInYouTubeMusic(currentSong)} aria-label="Open in YouTube Music" className="tool-btn">
                    <Headphones size={20} />
                    <span>YT Music</span>
                  </button>
                </div>

                </div>

                {/* Mobile Up Next Mini preview */}
                {queue.length > 0 && (
                  <div id="up-next" className="w-full max-w-[340px] mt-2 mb-8 text-left">
                    <div className="flex items-center justify-between text-[14px] font-bold text-white mb-4">
                      <span className="flex items-center gap-2 text-lg tracking-tight"><span className="w-1 h-5 rounded-full bg-gradient-to-b from-brand to-accent" />Up Next {queueMood && `· ${MOOD_LABELS[queueMood]}`}</span>
                      {isFetchingQueue && <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                    </div>

                    <div className="space-y-3 relative z-10 pb-4">
                      {queue.map((song, qi) => (
                        <div
                          key={song.id}
                          onClick={() => playSong(song, true)}
                          className="flex items-center gap-3 p-1.5 rounded-xl cursor-pointer transition-all hover:bg-white/5 active:scale-[0.98]"
                        >
                          <div className="relative w-11 h-11 min-w-[44px] rounded-xl overflow-hidden bg-[#2a2a2a] shrink-0 shadow-sm">
                            <img src={song.thumbnail} alt={song.title} className="w-full h-full object-cover" />
                            <div className="absolute top-0.5 left-0.5 bg-black/70 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full leading-tight">{qi + 1}</div>
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <h4 className="font-semibold text-white text-[13px] truncate leading-snug">{cleanTitle(song.title)}</h4>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="text-xs text-white/60 truncate">{song.artist?.replace(/ - Topic| VEVO/gi, '') || 'Unknown'}</p>
                              {song.durationSeconds > 0 && (
                                <span className="text-xs text-white/60 shrink-0 tabular-nums">{Math.floor(song.durationSeconds / 60)}:{String(song.durationSeconds % 60).padStart(2, '0')}</span>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); setQueue(prev => prev.filter(q => q.id !== song.id)); }}
                            aria-label="Remove from queue"
                            className="w-11 h-11 -mr-2 flex items-center justify-center text-white/50 active:text-red-400 transition-colors shrink-0"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-8 z-10">
                <div className="w-32 h-32 bg-[#2a2a2a] rounded-full flex items-center justify-center mb-6">
                  <Music size={40} className="text-white/60" />
                </div>
                <h3 className="text-lg font-bold text-white">No Track Selected</h3>
              </div>
            )}
          </div>
        )}

        {/* SLEEP TIMER MODAL */}
        {showSleepModal && (
          <div className="absolute inset-0 z-50 bg-panel/90 backdrop-blur-sm flex flex-col justify-end transition-all">
            <div className="bg-sheet rounded-t-3xl p-6 border-t border-line animate-slide-up shadow-[0_-20px_40px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-white font-bold text-lg flex items-center gap-2"><Clock size={20} className="text-brand" /> Sleep Timer</h3>
                <button onClick={() => setShowSleepModal(false)} className="p-2 bg-line rounded-full text-white/65 hover:text-white transition-colors">
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3 pb-6 border-b border-line mb-6">
                {[15, 30, 45, 60].map(mins => (
                  <button key={mins} onClick={() => { setSleepEndsAt(Date.now() + mins * 60000); setShowSleepModal(false); showToast(`Music stops in ${mins} minutes`, 'success'); }} className="w-full flex items-center justify-between p-4 bg-line/50 hover:bg-line rounded-2xl text-white font-medium transition-colors border border-transparent hover:border-brand/50">
                    <span>{mins} Minutes</span>
                  </button>
                ))}
                {sleepEndsAt && (
                  <button onClick={() => { setSleepEndsAt(null); setSleepMinutesLeft(0); setShowSleepModal(false); showToast('Sleep timer off', 'info'); }} className="w-full p-4 rounded-2xl text-red-400 font-medium border border-red-400/40 hover:bg-red-400/10 transition-colors">
                    Turn off ({sleepMinutesLeft}m left)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Frosted zone, so scrolling content cannot be read around the bottom menu and mini player */}
        <div
          className="absolute inset-x-0 bottom-0 z-30 pointer-events-none bottom-frost"
          style={{ height: currentSong ? 'calc(12.25rem + env(safe-area-inset-bottom))' : 'calc(7.5rem + env(safe-area-inset-bottom))' }}
        />

        {/* PREMIUM MOBILE MINI PLAYER (Floating Control with sleek Glassmorphism) */}
        {currentSong && !isPlayerExpanded && (
          <div
            onClick={() => setIsPlayerExpanded(true)}
            className="absolute left-4 right-4 glass-panel rounded-[24px] p-2.5 flex items-center gap-3 z-40 cursor-pointer animate-slide-up overflow-hidden group"
            style={{ bottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
          >
            {/* Dynamic Ambient Glow behind art */}
            <div className="absolute top-20 -left-20 w-80 h-80 rounded-full blur-[120px] opacity-20 pointer-events-none" style={{ backgroundColor: dominantColor }} />
            <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full blur-[120px] opacity-10 pointer-events-none" style={{ backgroundColor: dominantColor }} />

            <div className="relative w-11 h-11 shrink-0">
              <img src={currentSong.thumbnail} alt="" className={`w-full h-full rounded-full object-cover ring-2 ring-white/15 disc ${isPlaying ? '' : 'disc-paused'}`} />
            </div>

            <div className="flex-1 overflow-hidden">
              <h4 className="text-white text-sm font-semibold truncate leading-tight">{cleanTitle(currentSong.title)}</h4>
              <p className="text-xs text-white/60 truncate mt-0.5">{currentSong.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 pr-1">
              <button onClick={(e) => { e.stopPropagation(); togglePlay(); }} aria-label={isPlaying ? 'Pause' : 'Play'} className="w-11 h-11 flex items-center justify-center btn-brand rounded-full">
                <PlayPauseIcon playing={isPlaying} size={20} />
              </button>
              <button onClick={(e) => { e.stopPropagation(); playNext(); }} aria-label="Next song" className="w-11 h-11 flex items-center justify-center text-white/80 active:scale-75 transition-transform">
                <SkipForward size={20} fill="currentColor" />
              </button>
            </div>

            {/* Mini Progress Bar */}
            <div className="absolute bottom-0 left-0 h-[3px] bg-white/5 w-full">
              <div
                className="h-full progress-glow transition-all duration-200"
                style={{ width: `${(progress / (duration || 1)) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* PREMIUM FLOATING NAVIGATION ISLAND — hidden under the full player, where it covered the buttons */}
        {!(currentSong && isPlayerExpanded) && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-[min(380px,94%)] h-16 glass-panel rounded-full grid grid-cols-4 p-1.5 z-[60] animate-slide-up-premium">
          {/* Highlight that slides to the open tab */}
          <span
            aria-hidden="true"
            className={`absolute inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/4)] rounded-full bg-gradient-to-br from-brand/30 to-accent/25 nav-slide ${NAV_TABS.includes(activeTab) ? '' : 'opacity-0'}`}
            style={{ transform: `translateX(${Math.max(NAV_TABS.indexOf(activeTab), 0) * 100}%)` }}
          />
          {[Home, Search, Headphones, User].map((Icon, i) => {
            const tab = NAV_TABS[i];
            const isPlayer = tab === 'Player';
            return (
              <button
                key={tab}
                onClick={() => isPlayer ? setIsPlayerExpanded(true) : setActiveTab(tab)}
                disabled={isPlayer && !currentSong}
                aria-current={activeTab === tab ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-all active:scale-90 disabled:opacity-40 ${activeTab === tab ? 'text-brand' : 'text-white/65'}`}
              >
                {isPlayer && isPlaying
                  ? <Equalizer bars={4} playing color="var(--color-brand)" barClassName="max-w-[3px]" className="h-[22px] w-[22px] flex items-end justify-center gap-[3px] pb-0.5" />
                  : <Icon size={22} />}
                {tab}
              </button>
            );
          })}
        </div>
        )}

      </div >

      {/* App Container - Desktop Layout */}
      <div className="hidden md:flex w-full h-full relative overflow-hidden text-white/75">

        {/* LEFT SIDEBAR */}
        <div className="w-28 bg-black/25 flex flex-col items-center py-7 px-3 border-r border-white/10 shrink-0 z-10">
          <img src="/logo.png" alt="Isai" className="h-12 w-12 object-cover rounded-2xl shadow-xl mb-9" />

          {/* Nav Links */}
          <nav className="w-full space-y-2">
            {[
              { icon: <Home size={22} />, label: 'Explore', tab: 'Home' },
              { icon: <Search size={22} />, label: 'Search', tab: 'Search' },
              { icon: <Heart size={22} />, label: 'Favorites', tab: 'Favorites' },
              { icon: <History size={22} />, label: 'History', tab: 'History' },
              { icon: <List size={22} />, label: 'Playlists', tab: 'Playlists' },
            ].map((item) => (
              <button
                key={item.tab}
                onClick={() => setActiveTab(item.tab)}
                aria-current={activeTab === item.tab ? 'page' : undefined}
                className={`w-full flex flex-col items-center gap-1.5 py-3 rounded-2xl text-xs font-medium transition-all ${
                  activeTab === item.tab ? 'glass-panel text-brand' : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

        </div>

        {/* MIDDLE COLUMN */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Top Bar — with Search always visible at top */}
          <div className="flex items-center gap-4 px-8 pt-6 pb-4 shrink-0">
            {/* Greeting + Title */}
            <div className="shrink-0">
              <p className="text-white/65 text-[10px] font-black uppercase tracking-widest">
                {(() => { const h = new Date().getHours(); return h < 12 ? 'Good Morning ☀️' : h < 17 ? 'Good Afternoon 🌤️' : h < 21 ? 'Good Evening 🌆' : 'Good Night 🌙'; })()}
              </p>
              <h1 className="text-white text-base font-black mt-0.5 whitespace-nowrap">Explore &amp; Discover</h1>
            </div>

            {/* Search Bar — center/fill */}
            <div className="flex-1">
              <SearchBox
                value={searchQuery}
                onChange={setSearchQuery}
                onSearch={searchFor}
                inputClassName="w-full bg-card pl-10 pr-4 py-2.5 rounded-full outline-none text-white placeholder:text-white/60 text-sm border border-line focus:border-brand transition-colors"
              >
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/65" size={15} />
              </SearchBox>
            </div>

            {/* Profile icon */}
            <button onClick={() => setActiveTab('Profile')} className="w-9 h-9 bg-card rounded-full flex items-center justify-center text-white/65 hover:text-white transition-all border border-line shrink-0">
              <User size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar px-8 pb-8 pt-6">

            {/* ═══ HOME / EXPLORE TAB ═══ */}
            {activeTab === 'Home' && (
              <div className="animate-fade-in">
                {heroSong && (
                  <div className="glass-panel glass-blur rounded-[32px] flex min-h-[380px] mb-9 overflow-hidden rise">
                    <div className="relative w-[40%] shrink-0 rounded-[32px] overflow-hidden border-r border-white/20">
                      <img key={heroSong.id} {...highResCover(heroSong.thumbnail)} alt="" className="absolute inset-0 w-full h-full object-cover animate-fade-in" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center p-6 lg:p-10">
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2.5 text-xs font-medium uppercase tracking-wider text-white/70 mb-2">
                            <Equalizer bars={4} playing={isPlaying} color="var(--color-brand)" barClassName="max-w-[3px]" className="h-5 w-6 flex items-end gap-[3px]" />
                            {!currentSong ? 'Trending now' : isPlaying ? 'Now playing' : 'Paused'}
                          </div>
                          <h2 className="text-white text-2xl lg:text-4xl font-bold tracking-tight leading-tight line-clamp-2">{cleanTitle(heroSong.title)}</h2>
                          <p className="text-white/75 lg:text-lg truncate mt-1.5">{heroSong.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                        </div>
                        <AnimatedHeart className="w-12 h-12 btn-soft rounded-full shrink-0" size={20} isFavorite={favoriteIds.has(heroSong.id)} onClick={(e) => toggleFavorite(e, heroSong)} />
                        <button onClick={() => setShowSongOptions(heroSong)} aria-label="More options" className="w-12 h-12 btn-soft rounded-full shrink-0 flex items-center justify-center text-white"><MoreHorizontal size={20} /></button>
                      </div>

                      <div className="mt-7">
                        <GlassRange aria-label="Song position" value={progress} max={duration || 1} onChange={handleSeek} disabled={!currentSong} />
                        <div className="flex justify-between text-sm text-white/75 tabular-nums mt-2">
                          <span>{formatTime(progress)}</span>
                          <span>{formatTime(duration || heroSong.durationSeconds)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-3">
                        <button onClick={shuffleQueue} aria-label="Shuffle queue" className="w-11 h-11 flex items-center justify-center text-white/75 hover:text-white active:scale-75 transition-all"><Shuffle size={21} /></button>
                        <button onClick={playPrev} aria-label="Previous song" className="w-12 h-12 flex items-center justify-center text-white active:scale-75 transition-all"><SkipBack size={28} fill="currentColor" /></button>
                        <button
                          onClick={() => currentSong ? togglePlay() : playFromList(trendingSongs, 0)}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          className={`w-20 h-20 rounded-full btn-brand flex items-center justify-center ${isPlaying ? 'play-ring' : ''}`}
                        >
                          <PlayPauseIcon playing={isPlaying} size={34} />
                        </button>
                        <button onClick={playNext} aria-label="Next song" className="w-12 h-12 flex items-center justify-center text-white active:scale-75 transition-all"><SkipForward size={28} fill="currentColor" /></button>
                        <button onClick={toggleRepeat} aria-label="Repeat song" aria-pressed={isRepeat} className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-75 transition-all ${isRepeat ? 'text-brand bg-brand/15' : 'text-white/75 hover:text-white'}`}><Repeat size={21} /></button>
                      </div>

                      <div className="mt-6 h-14 px-4 rounded-full bg-black/20 border border-white/15 flex items-center gap-3">
                        <button onClick={() => setVolume(v => (v > 0 ? 0 : 1))} aria-label={volume > 0 ? 'Mute' : 'Unmute'} className="text-white/85 hover:text-white p-2">
                          {volume > 0 ? <Volume2 size={20} /> : <VolumeX size={20} />}
                        </button>
                        <div className="flex-1 max-w-[220px]"><GlassRange aria-label="Volume" value={volume} max={1} onChange={(e) => setVolume(Number(e.target.value))} /></div>
                        <span className="flex-1" />
                        <button onClick={() => openLyrics(heroSong)} aria-label="Lyrics" title="Lyrics" className="text-white/85 hover:text-white p-2"><Mic2 size={20} /></button>
                        <button onClick={() => shareSong(heroSong)} aria-label="Share" title="Share" className="text-white/85 hover:text-white p-2"><Share2 size={20} /></button>
                        <button onClick={() => openInYouTubeMusic(heroSong)} aria-label="Open in YouTube Music" title="YouTube Music" className="text-white/85 hover:text-white p-2"><Headphones size={20} /></button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Music Directors */}
                <div className="mb-7">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white font-bold text-base">Music Directors</h2>
                  </div>
                  <div className="flex gap-5 overflow-x-auto no-scrollbar pb-1">
                    {MUSIC_DIRECTORS.slice(0, 6).map((director) => (
                      <button
                        key={director.id}
                        onClick={() => fetchDirectorSongs(director)}
                        className="flex flex-col items-center gap-2 shrink-0 group cursor-pointer"
                      >
                        <div
                          className="w-[72px] h-[72px] rounded-full overflow-hidden shadow-lg relative transition-all group-hover:scale-105"
                          style={{ border: `2.5px solid ${director.accentColor}66` }}
                        >
                          <img src={director.photo} alt={director.name} className="w-full h-full object-cover object-top" onError={(e) => { e.target.style.display = 'none'; }} />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                        </div>
                        <span className="text-[11px] font-semibold text-white/70 group-hover:text-white transition-colors w-16 text-center truncate leading-tight">{director.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Up Next / Queue */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white font-bold text-base flex items-center gap-2">
                      <List size={15} className="inline-block text-brand" /> Up Next {queueMood && queue.length > 0 && `· ${MOOD_LABELS[queueMood]}`}
                    </h2>
                    {isFetchingQueue && (
                      <div className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: dominantColor, borderTopColor: 'transparent' }} />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    {(() => {
                      const displayList = queue.length > 0 ? queue : (trendingSongs.length > 0 ? trendingSongs : fallbackSongs);
                      return displayList.slice(0, 15).map((song, idx) => (
                        <div
                          key={song.id || idx}
                          onClick={() => playSong(song, queue.length > 0)}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all group border border-transparent hover:border-line ${
                            currentSong?.id === song.id ? 'bg-card border-line' : 'hover:bg-card'
                          }`}
                        >
                          <span className="text-[11px] font-bold text-white/55 w-5 text-center shrink-0 group-hover:hidden">
                            {currentSong?.id === song.id ? '' : idx + 1}
                          </span>
                          <Play size={11} fill="currentColor" className="text-white/65 shrink-0 hidden group-hover:block w-5" />

                          <div className="relative shrink-0">
                            <img src={song.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover shadow-sm" />
                            {currentSong?.id === song.id && isPlaying && (
                              <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                                <div className="flex gap-[2px] items-end h-3.5">
                                  {[0,1,2].map(b => (
                                    <div key={b} className="w-[2px] rounded-full animate-bounce"
                                      style={{ height: `${5+b*3}px`, backgroundColor: dominantColor, animationDelay: `${b*0.12}s` }} />
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h4 className={`text-[13px] font-semibold truncate leading-snug ${currentSong?.id === song.id ? 'text-white' : 'text-white/80'}`}
                              style={currentSong?.id === song.id ? { color: dominantColor } : {}}>
                              {cleanTitle(song.title)}
                            </h4>
                            <p className="text-white/65 text-[11px] truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                          </div>

                          {song.durationSeconds > 0 && (
                            <span className="text-[10px] text-white/55 font-mono shrink-0 group-hover:hidden">
                              {Math.floor(song.durationSeconds / 60)}:{String(song.durationSeconds % 60).padStart(2,'0')}
                            </span>
                          )}

                          <button
                            onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }}
                            className="text-white/65 hover:text-white transition-colors shrink-0 opacity-0 group-hover:opacity-100 p-1"
                          >
                            <MoreVertical size={14} />
                          </button>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* ═══ SEARCH TAB ═══ */}
            {activeTab === 'Search' && (
              <div className="animate-fade-in">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-white font-bold text-base flex items-center gap-2">
                    {songs.length > 0 && <><Search size={15} style={{ color: dominantColor }} /> Search Results <span className="text-[11px] font-normal text-white/65">({songs.length})</span></>}
                    {songs.length === 0 && <>Search for songs</>}
                  </h2>
                  {loading && <div className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: dominantColor, borderTopColor: 'transparent' }} />}
                </div>

                {songs.length > 0 ? (
                  <div className="space-y-0.5">
                    {songs.slice(0, 20).map((song, idx) => (
                      <div
                        key={song.id || idx}
                        onClick={() => playSong(song)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all group border border-transparent hover:border-line ${
                          currentSong?.id === song.id ? 'bg-card border-line' : 'hover:bg-card'
                        }`}
                      >
                        <span className="text-[11px] font-bold text-white/55 w-5 text-center shrink-0 group-hover:hidden">
                          {currentSong?.id === song.id ? '' : idx + 1}
                        </span>
                        <Play size={11} fill="currentColor" className="text-white/65 shrink-0 hidden group-hover:block w-5" />

                        <div className="relative shrink-0">
                          <img src={song.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover shadow-sm" />
                          {currentSong?.id === song.id && isPlaying && (
                            <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                              <div className="flex gap-[2px] items-end h-3.5">
                                {[0,1,2].map(b => (
                                  <div key={b} className="w-[2px] rounded-full animate-bounce"
                                    style={{ height: `${5+b*3}px`, backgroundColor: dominantColor, animationDelay: `${b*0.12}s` }} />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className={`text-[13px] font-semibold truncate leading-snug ${currentSong?.id === song.id ? 'text-white' : 'text-white/80'}`}
                            style={currentSong?.id === song.id ? { color: dominantColor } : {}}>
                            {cleanTitle(song.title)}
                          </h4>
                          <p className="text-white/65 text-[11px] truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                        </div>

                        {song.durationSeconds > 0 && (
                          <span className="text-[10px] text-white/55 font-mono shrink-0 group-hover:hidden">
                            {Math.floor(song.durationSeconds / 60)}:{String(song.durationSeconds % 60).padStart(2,'0')}
                          </span>
                        )}

                        <button
                          onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }}
                          className="text-white/65 hover:text-white transition-colors shrink-0 opacity-0 group-hover:opacity-100 p-1"
                        >
                          <MoreVertical size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: `${dominantColor}22` }}>
                      <Search size={32} style={{ color: dominantColor }} />
                    </div>
                    <p className="text-white/60 text-sm">Use the search bar above to find songs</p>
                  </div>
                )}
              </div>
            )}

            {/* ═══ FAVORITES TAB ═══ */}
            {activeTab === 'Favorites' && (
              <div className="animate-fade-in">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-white font-bold text-base flex items-center gap-2">
                    <Heart size={15} fill={dominantColor} style={{ color: dominantColor }} /> Liked Songs
                    {favorites.length > 0 && <span className="text-[11px] font-normal text-white/65">({favorites.length})</span>}
                  </h2>
                  {listPlayButtons(favorites)}
                </div>

                {favorites.length > 0 ? (
                  <div className="space-y-0.5">
                    {favorites.map((song, idx) => (
                      <div
                        key={song.id || idx}
                        onClick={() => playFromList(favorites, idx)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all group border border-transparent hover:border-line ${
                          currentSong?.id === song.id ? 'bg-card border-line' : 'hover:bg-card'
                        }`}
                      >
                        <span className="text-[11px] font-bold text-white/55 w-5 text-center shrink-0 group-hover:hidden">
                          {currentSong?.id === song.id ? '' : idx + 1}
                        </span>
                        <Play size={11} fill="currentColor" className="text-white/65 shrink-0 hidden group-hover:block w-5" />

                        <div className="relative shrink-0">
                          <img src={song.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover shadow-sm" />
                          {currentSong?.id === song.id && isPlaying && (
                            <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                              <div className="flex gap-[2px] items-end h-3.5">
                                {[0,1,2].map(b => (
                                  <div key={b} className="w-[2px] rounded-full animate-bounce"
                                    style={{ height: `${5+b*3}px`, backgroundColor: dominantColor, animationDelay: `${b*0.12}s` }} />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className={`text-[13px] font-semibold truncate leading-snug ${currentSong?.id === song.id ? 'text-white' : 'text-white/80'}`}
                            style={currentSong?.id === song.id ? { color: dominantColor } : {}}>
                            {cleanTitle(song.title)}
                          </h4>
                          <p className="text-white/65 text-[11px] truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                        </div>

                        {song.durationSeconds > 0 && (
                          <span className="text-[10px] text-white/55 font-mono shrink-0 group-hover:hidden">
                            {Math.floor(song.durationSeconds / 60)}:{String(song.durationSeconds % 60).padStart(2,'0')}
                          </span>
                        )}

                        <AnimatedHeart size={16} isFavorite={true} onClick={(e) => toggleFavorite(e, song)} className="shrink-0" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: `${dominantColor}22` }}>
                      <Heart size={32} style={{ color: dominantColor }} />
                    </div>
                    <p className="text-white font-bold text-sm mb-1">No liked songs yet</p>
                    <p className="text-white/65 text-xs max-w-[200px]">Songs you like will appear here</p>
                  </div>
                )}
              </div>
            )}

            {/* ═══ HISTORY / DOWNLOADS TAB ═══ */}
            {activeTab === 'History' && (
              <div className="animate-fade-in">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-white font-bold text-base flex items-center gap-2">
                    <Clock size={15} style={{ color: dominantColor }} /> Listen History
                    {listenHistory.length > 0 && <span className="text-[11px] font-normal text-white/65">({listenHistory.length})</span>}
                  </h2>
                </div>

                {listenHistory.length > 0 ? (
                  <div className="space-y-0.5">
                    {listenHistory.map((song, idx) => (
                      <div
                        key={song.id || idx}
                        onClick={() => playSong(song)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all group border border-transparent hover:border-line ${
                          currentSong?.id === song.id ? 'bg-card border-line' : 'hover:bg-card'
                        }`}
                      >
                        <span className="text-[11px] font-bold text-white/55 w-5 text-center shrink-0 group-hover:hidden">
                          {currentSong?.id === song.id ? '' : idx + 1}
                        </span>
                        <Play size={11} fill="currentColor" className="text-white/65 shrink-0 hidden group-hover:block w-5" />

                        <div className="relative shrink-0">
                          <img src={song.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover shadow-sm" />
                          {currentSong?.id === song.id && isPlaying && (
                            <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                              <div className="flex gap-[2px] items-end h-3.5">
                                {[0,1,2].map(b => (
                                  <div key={b} className="w-[2px] rounded-full animate-bounce"
                                    style={{ height: `${5+b*3}px`, backgroundColor: dominantColor, animationDelay: `${b*0.12}s` }} />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className={`text-[13px] font-semibold truncate leading-snug ${currentSong?.id === song.id ? 'text-white' : 'text-white/80'}`}
                            style={currentSong?.id === song.id ? { color: dominantColor } : {}}>
                            {cleanTitle(song.title)}
                          </h4>
                          <p className="text-white/65 text-[11px] truncate mt-0.5">{song.artist?.replace(/ - Topic| VEVO/gi, '')}</p>
                        </div>

                        {song.playedAt && (
                          <span className="text-[10px] text-white/55 font-mono shrink-0 group-hover:hidden">
                            {new Date(song.playedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                          </span>
                        )}

                        <button
                          onClick={(e) => { e.stopPropagation(); setShowSongOptions(song); }}
                          className="text-white/65 hover:text-white transition-colors shrink-0 opacity-0 group-hover:opacity-100 p-1"
                        >
                          <MoreVertical size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: `${dominantColor}22` }}>
                      <Clock size={32} style={{ color: dominantColor }} />
                    </div>
                    <p className="text-white font-bold text-sm mb-1">No history yet</p>
                    <p className="text-white/65 text-xs max-w-[200px]">Songs you play will be tracked here</p>
                  </div>
                )}
              </div>
            )}

            {sharedViews}

          </div>
        </div>

        {/* RIGHT PANEL — Now Playing. The home page has the big card instead. */}
        {currentSong && activeTab !== 'Home' && (
        <div className="w-[340px] glass-panel rounded-[28px] my-5 mr-5 flex flex-col shrink-0 z-10 overflow-hidden">
            <div className="flex flex-col h-full overflow-hidden">

              {/* ── TOP: Song Details (left) + Album Art (right) ── */}
              <div
                className="relative shrink-0 px-5 pt-6 pb-5 overflow-hidden"
                style={{ background: `linear-gradient(135deg, ${dominantColor}18 0%, transparent 80%)` }}
              >
                {/* Blurred ambient background */}
                <div
                  className="absolute inset-0 opacity-20 blur-[60px] pointer-events-none scale-150"
                  style={{ background: `radial-gradient(circle at 70% 30%, ${dominantColor} 0%, transparent 70%)` }}
                />

                <div className="relative z-10 flex items-start gap-3">
                  {/* LEFT: Song details */}
                  <div className="flex-1 min-w-0 pt-1">
                    <p className="text-[9px] font-black uppercase tracking-[0.18em] mb-1.5" style={{ color: dominantColor }}>Now Playing</p>
                    <h3 className="text-white font-black text-[15px] leading-snug line-clamp-2 mb-1">
                      {cleanTitle(currentSong.title)}
                    </h3>
                    <p className="text-white/65 text-[12px] font-medium truncate mb-3">
                      {currentSong.artist?.replace(/ - Topic| VEVO/gi, '') || 'Unknown Artist'}
                    </p>
                    <div className="flex items-center gap-2">
                      <AnimatedHeart size={16} isFavorite={favoriteIds.has(currentSong.id)} onClick={(e) => toggleFavorite(e, currentSong)} />
                      <button onClick={() => shareSong(currentSong)} aria-label="Share" className="text-white/65 hover:text-white transition-colors">
                        <Share2 size={15} />
                      </button>
                      <button onClick={() => setShowSongOptions(currentSong)} aria-label="More options" className="text-white/65 hover:text-white transition-colors">
                        <MoreHorizontal size={15} />
                      </button>
                    </div>
                  </div>

                  {/* RIGHT: Album Art */}
                  <div
                    className="w-[88px] h-[88px] rounded-2xl overflow-hidden shadow-2xl shrink-0 relative"
                    style={{
                      boxShadow: isPlaying
                        ? `0 8px 32px ${dominantColor}66, 0 0 0 2px ${dominantColor}44`
                        : '0 8px 24px rgba(0,0,0,0.6)'
                    }}
                  >
                    <img
                      {...highResCover(currentSong.thumbnail)}
                      alt=""
                      className={`w-full h-full object-cover transition-transform duration-700 ${isPlaying ? 'scale-[1.05]' : 'scale-100'}`}
                    />
                    {/* Spinning indicator ring when playing */}
                    {isPlaying && (
                      <div
                        className="absolute inset-0 rounded-2xl border-2 border-transparent pointer-events-none"
                        style={{ borderTopColor: dominantColor, animation: 'spin 3s linear infinite' }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* ── MIDDLE: Controls + Equalizer ── */}
              <div className="shrink-0 px-5 py-4">
                {/* Progress Bar */}
                <div className="mb-3">
                  <div className="relative w-full h-[5px] bg-white/15 rounded-full mb-1.5 cursor-pointer group">
                    <input
                      type="range"
                      min={0}
                      max={duration || 1}
                      value={progress}
                      onChange={handleSeek}
                      className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-pointer"
                    />
                    <div
                      className="h-full rounded-full transition-all duration-200 pointer-events-none"
                      style={{
                        width: `${(progress / (duration || 1)) * 100}%`,
                        backgroundColor: dominantColor,
                        boxShadow: `0 0 8px ${dominantColor}88`
                      }}
                    />
                    {/* Thumb */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{
                        left: `calc(${(progress / (duration || 1)) * 100}% - 6px)`,
                        backgroundColor: dominantColor
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-white/65 font-mono font-bold">
                    <span>{formatTime(progress)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Music Controls */}
                <div className="flex items-center justify-between mb-4">
                  <button onClick={shuffleQueue} aria-label="Shuffle queue" className="text-white/65 hover:text-white transition-all active:scale-75 p-1">
                    <Shuffle size={16} />
                  </button>
                  <button onClick={playPrev} className="text-white/85 hover:text-white transition-all active:scale-75 p-1">
                    <SkipBack size={22} fill="currentColor" />
                  </button>
                  <button
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-[52px] h-[52px] rounded-full btn-brand flex items-center justify-center"
                  >
                    <PlayPauseIcon playing={isPlaying} size={22} />
                  </button>
                  <button onClick={playNext} className="text-white/85 hover:text-white transition-all active:scale-75 p-1">
                    <SkipForward size={22} fill="currentColor" />
                  </button>
                  <button onClick={toggleRepeat} aria-label="Repeat song" aria-pressed={isRepeat} className={`${isRepeat ? 'text-brand' : 'text-white/65'} hover:text-white transition-all active:scale-75 p-1`}>
                    <Repeat size={16} />
                  </button>
                </div>

                <Equalizer bars={32} playing={isPlaying} color={dominantColor} barClassName="max-w-[5px]"
                  className="flex items-end justify-center gap-[2.5px] h-10 px-2" />
              </div>

              {/* ── BOTTOM: Info / Lyrics Tabs ── */}
              <div className="flex-1 min-h-0 flex flex-col border-t border-line overflow-hidden">

                {/* Tab bar */}
                <div className="flex shrink-0 px-5 pt-3 pb-0 gap-1">
                  {[
                    { id: 'info',   label: 'Info',   icon: <Music size={12} /> },
                    { id: 'lyrics', label: 'Lyrics', icon: <Mic2 size={12} /> },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setDesktopRightTab(tab.id)}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${
                        desktopRightTab === tab.id
                          ? 'text-[#0f1018]'
                          : 'text-white/65 hover:text-white hover:bg-card'
                      }`}
                      style={desktopRightTab === tab.id ? { backgroundColor: 'var(--color-brand)' } : {}}
                    >
                      {tab.icon}
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab content */}
                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 py-4">

                  {/* ── INFO TAB ── */}
                  {desktopRightTab === 'info' && (
                    <div className="space-y-4 animate-fade-in">

                      {/* Full album art */}
                      <div
                        className="w-full aspect-video rounded-2xl overflow-hidden relative shadow-xl"
                        style={{ boxShadow: `0 8px 32px ${dominantColor}44` }}
                      >
                        <img
                          {...highResCover(currentSong.thumbnail)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur-sm px-2.5 py-1 rounded-full">
                            {isPlaying ? (
                              <>
                                <div className="flex gap-[2px] items-end h-3">
                                  {[0,1,2].map(b => (
                                    <div key={b} className="w-[2px] rounded-full animate-bounce"
                                      style={{ height: `${4+b*2}px`, backgroundColor: dominantColor, animationDelay: `${b*0.1}s` }} />
                                  ))}
                                </div>
                                <span className="text-white text-[10px] font-bold">Playing</span>
                              </>
                            ) : (
                              <span className="text-white/60 text-[10px] font-bold">Paused</span>
                            )}
                          </div>
                          {currentSong.durationSeconds > 0 && (
                            <span className="text-white/60 text-[10px] font-mono bg-black/50 backdrop-blur-sm px-2 py-1 rounded-full">
                              {formatTime(currentSong.durationSeconds)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Song title & artist */}
                      <div>
                        <h3 className="text-white font-black text-[15px] leading-snug mb-1">
                          {cleanTitle(currentSong.title)}
                        </h3>
                        <p className="text-white/65 text-[12px] font-medium">
                          {currentSong.artist?.replace(/ - Topic| VEVO/gi, '') || 'Unknown Artist'}
                        </p>
                      </div>

                      {/* Action buttons */}
                      <div className="flex gap-2">
                        <button
                          onClick={(e) => toggleFavorite(e, currentSong)}
                          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border ${
                            favoriteIds.has(currentSong.id)
                              ? 'border-transparent text-[#0f1018]'
                              : 'border-line text-white/65 hover:border-line hover:text-white'
                          }`}
                          style={favoriteIds.has(currentSong.id) ? { backgroundColor: 'var(--color-brand)' } : {}}
                        >
                          <Heart size={13} fill={favoriteIds.has(currentSong.id) ? '#0f1018' : 'none'} />
                          {favoriteIds.has(currentSong.id) ? 'Liked' : 'Like'}
                        </button>
                        <button
                          onClick={() => shareSong(currentSong)}
                          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-line text-white/65 hover:border-line hover:text-white transition-all"
                        >
                          <Share2 size={13} />
                          Share
                        </button>
                        <button
                          onClick={() => setDesktopRightTab('lyrics')}
                          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-line text-white/65 hover:border-line hover:text-white transition-all"
                        >
                          <Mic2 size={13} />
                          Lyrics
                        </button>
                      </div>

                      {/* YouTube link */}
                      <a
                        href={`https://www.youtube.com/watch?v=${currentSong.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-line hover:border-line text-white/65 hover:text-white transition-all text-[11px] font-semibold"
                      >
                        <div className="w-5 h-5 bg-red-600 rounded-sm flex items-center justify-center shrink-0">
                          <Play size={9} fill="white" className="text-white ml-0.5" />
                        </div>
                        Watch on YouTube
                      </a>
                    </div>
                  )}

                  {/* ── LYRICS TAB ── */}
                  {desktopRightTab === 'lyrics' && (
                    <div className="animate-fade-in">
                      {lyricsLoading ? (
                        /* Loading shimmer */
                        <div className="space-y-2 pt-2">
                          {[80, 60, 75, 55, 70, 40, 65, 50].map((w, i) => (
                            <div key={i} className="h-3 rounded-full skeleton" style={{ width: `${w}%` }} />
                          ))}
                          <p className="text-[10px] text-white/65 font-bold mt-4 text-center uppercase tracking-widest">Fetching lyrics...</p>
                        </div>
                      ) : desktopLyrics ? (
                        /* Lyrics content */
                        <div>
                          <div className="flex items-center gap-2 mb-4">
                            <Mic2 size={13} style={{ color: dominantColor }} />
                            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-white/65">
                              {cleanTitle(currentSong.title)}
                            </span>
                          </div>
                          <LyricsText lyrics={desktopLyrics} getTime={getPlayerTime} onSeek={seekTo} className="text-[13px]" />
                        </div>
                      ) : (
                        /* Not available */
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                          <div
                            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                            style={{ backgroundColor: `${dominantColor}22` }}
                          >
                            <Mic2 size={24} style={{ color: dominantColor }} />
                          </div>
                          <p className="text-white font-bold text-sm mb-1">Lyrics not available</p>
                          <p className="text-white/65 text-[11px] leading-relaxed max-w-[200px]">
                            We couldn't find lyrics for this song right now.
                          </p>
                          <button
                            onClick={() => fetchDesktopLyrics(currentSong)}
                            className="mt-4 px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:opacity-80"
                            style={{ backgroundColor: `${dominantColor}33`, color: dominantColor }}
                          >
                            Try again
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              </div>

            </div>
        </div>
        )}

      </div>

      {/* Overlays shared by the mobile and desktop layouts */}
        {/* Toast Notifications */}
        <div className="fixed top-4 left-0 right-0 z-[110] flex flex-col items-center gap-2 pointer-events-none px-4">
          {toasts.map(toast => (
            <div key={toast.id} className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl backdrop-blur-xl text-sm font-bold animate-slide-up-premium pointer-events-auto border ${toast.type === 'success' ? 'bg-sheet/90 border-brand/30 text-brand' : toast.type === 'error' ? 'bg-[#2e1a1a]/90 border-red-500/30 text-red-400' : 'bg-sheet/90 border-white/10 text-white/80'}`}>
              {toast.type === 'success' ? <CheckCircle2 size={16} /> : toast.type === 'error' ? <WifiOff size={16} /> : <Bell size={16} />}
              <span>{toast.message}</span>
            </div>
          ))}
        </div>

        {/* LYRICS OVERLAY */}
        {lyricsView && (
          <div className="fixed inset-0 z-[100] bg-surface animate-slide-up-premium flex flex-col">
            <div
              className="absolute inset-0 z-0 opacity-40 blur-[120px] scale-150"
              style={{ background: `radial-gradient(circle at 30% 30%, ${dominantColor}ff 0%, var(--color-surface) 100%)` }}
            ></div>

            <div className="flex items-center justify-between p-6 z-10">
              <button onClick={() => setLyricsView(null)} className="p-2 bg-white/10 rounded-full text-white backdrop-blur-md">
                <ChevronDown size={24} />
              </button>
              <div className="text-center">
                <p className="text-[10px] uppercase tracking-widest text-[#a0a0a0] font-bold">Lyrics</p>
                <p className="text-xs text-white font-bold truncate max-w-[200px]">{lyricsView.song.title}</p>
              </div>
              <div className="w-10"></div>
            </div>

            <div className="flex-1 overflow-y-auto px-8 py-10 z-10 no-scrollbar text-left flex flex-col gap-8">
              <div>
                <p className="text-2xl font-bold text-white">{lyricsView.song.title}</p>
                <p className="text-white/60 font-semibold mt-2">By {lyricsView.song.artist}</p>
              </div>
              {lyricsView.lyrics ? (
                <LyricsText
                  lyrics={lyricsView.lyrics}
                  getTime={lyricsView.song.id === currentSong?.id ? getPlayerTime : null}
                  onSeek={seekTo}
                  className="text-xl"
                />
              ) : (
                <p className="text-white/80 text-lg">{lyricsView.lyrics === undefined ? 'Fetching lyrics...' : 'Lyrics not available for this song.'}</p>
              )}

              <div className="mt-auto pt-10 border-t border-white/5 space-y-2 opacity-40">
                <p className="text-sm">Enjoy the rhythm,</p>
                <p className="text-sm">Feel the soul of ISAI.</p>
              </div>
            </div>
          </div>
        )}

        {/* PREMIUM BOTTOM SHEET OPTIONS MENU */}
        {showSongOptions && (
          <div className="fixed inset-0 z-[100] animate-fade-in">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowSongOptions(null)} />
            <div className="absolute bottom-0 left-0 right-0 md:max-w-md md:mx-auto bg-sheet rounded-t-[40px] p-6 pb-[calc(2rem + env(safe-area-inset-bottom))] border-t border-white/10 animate-slide-up shadow-[0_-20px_60px_rgba(0,0,0,0.6)]">
              {/* Handle */}
              <div className="flex justify-center mb-6">
                <div className="w-12 h-1.5 rounded-full bg-white/20" />
              </div>

              <div className="flex items-center gap-4 mb-8">
                <img src={showSongOptions.thumbnail} className="w-16 h-16 rounded-2xl object-cover shadow-xl" alt="" />
                <div className="flex-1 overflow-hidden">
                  <h3 className="text-white font-black text-lg truncate leading-tight">{cleanTitle(showSongOptions.title)}</h3>
                  <p className="text-white/40 text-[11px] font-bold uppercase tracking-widest truncate mt-1">{showSongOptions.artist}</p>
                </div>
              </div>

              <div className="space-y-2">
                {[
                  { label: favoriteIds.has(showSongOptions.id) ? 'Remove from Favorites' : 'Add to Favorites', icon: <Heart size={20} fill={favoriteIds.has(showSongOptions.id) ? '#8cd92b' : 'none'} className={favoriteIds.has(showSongOptions.id) ? 'text-brand' : 'text-white'} />, action: () => { toggleFavorite(null, showSongOptions); setShowSongOptions(null); } },
                  { label: 'Share this Song', icon: <Share2 size={20} />, action: () => { setShareCardSong(showSongOptions); setShowSongOptions(null); } },
                  { label: 'Open in YouTube Music', icon: <Headphones size={20} />, action: () => { openInYouTubeMusic(showSongOptions); setShowSongOptions(null); } },
                  { label: 'View Lyrics', icon: <FileText size={20} />, action: () => { openLyrics(showSongOptions); setShowSongOptions(null); } },
                  { label: 'Add to Playlist', icon: <List size={20} />, action: () => { setShowPlaylistModal({ isOpen: true, songInfo: showSongOptions }); setShowSongOptions(null); } },
                  { label: 'Remove from History', icon: <Trash2 size={20} className="text-red-400" />, action: () => { setListenHistory(prev => prev.filter(s => s.id !== showSongOptions.id)); setShowSongOptions(null); } },
                ].map((option, i) => (
                  <button
                    key={i}
                    onClick={option.action}
                    className="w-full h-14 flex items-center gap-4 px-4 glass-card rounded-2xl active:scale-95 transition-all outline-none"
                  >
                    <div className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5">
                      {option.icon}
                    </div>
                    <span className="text-white/80 font-bold text-sm">{option.label}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setShowSongOptions(null)}
                className="w-full h-14 mt-4 flex items-center justify-center text-white/40 font-black uppercase tracking-widest text-[11px]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* PLAYLIST MODAL */}
        {showPlaylistModal.isOpen && (
          <div className="fixed inset-0 z-[100] bg-panel/90 backdrop-blur-sm flex flex-col justify-end transition-all">
            <div className="w-full md:max-w-md md:mx-auto bg-sheet rounded-t-3xl p-6 border-t border-line animate-slide-up shadow-[0_-20px_40px_rgba(0,0,0,0.5)] max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between mb-6 shrink-0">
                <h3 className="text-white font-bold text-lg">Add to Playlist</h3>
                <button onClick={() => setShowPlaylistModal({ isOpen: false, songInfo: null })} className="p-2 bg-line rounded-full text-white/65 hover:text-white transition-colors">
                  <X size={16} />
                </button>
              </div>
              <div className="flex items-center gap-3 mb-6 bg-panel p-3 rounded-2xl border border-line/50 shrink-0">
                <img src={showPlaylistModal.songInfo?.thumbnail} alt="" className="w-12 h-12 rounded-xl object-cover" />
                <div className="flex-1 overflow-hidden pr-2">
                  <h4 className="text-white text-sm font-semibold truncate">{showPlaylistModal.songInfo?.title}</h4>
                  <p className="text-xs text-white/65 truncate mt-0.5">{showPlaylistModal.songInfo?.artist}</p>
                </div>
              </div>
              {createPlaylistForm}
              <div className="space-y-2 overflow-y-auto no-scrollbar flex-1 pb-4">
                {playlists.filter(pl => !pl.isAuto).map(pl => (
                  <div key={pl.id} onClick={() => addToPlaylist(pl.id, showPlaylistModal.songInfo)} className="flex items-center justify-between p-3 bg-line/50 hover:bg-line rounded-xl cursor-pointer transition-colors border border-transparent hover:border-brand/50">
                    <div className="flex items-center gap-3">
                      <FolderPlus size={20} className="text-brand" />
                      <span className="text-white text-sm font-medium">{pl.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SHARE CARD / INSTA STORY GENERATOR MODAL */}
        {shareCardSong && (
          <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 animate-fade-in">
            <button onClick={() => setShareCardSong(null)} className="absolute top-12 right-6 p-3 bg-white/10 rounded-full text-white active:scale-90 transition-all">
              <X size={24} />
            </button>
            <h2 className="text-white text-xl font-bold mb-6">Share to Story</h2>

            {/* The Actual Rendered Card */}
            <div
              ref={shareCardRef}
              className="w-full max-w-[320px] aspect-[9/16] rounded-[32px] relative overflow-hidden shadow-2xl bg-surface flex flex-col border border-white/20"
            >
              <img {...highResCover(shareCardSong.thumbnail)} alt="bg" className="absolute inset-0 w-full h-full object-cover opacity-60 blur-2xl scale-[1.5]" />
              <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/60 to-surface" />

              <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-8 text-center mt-10">
                <img {...highResCover(shareCardSong.thumbnail)} alt="cover" className="w-[200px] h-[200px] rounded-2xl shadow-2xl mb-8 object-cover border border-white/10" />
                <h3 className="text-white font-black text-2xl leading-tight mb-2 drop-shadow-md">{shareCardSong.title}</h3>
                <p className="text-white/70 font-bold text-sm mb-4">{shareCardSong.artist}</p>
                <div className="w-full h-1 bg-white/20 rounded-full mt-4 overflow-hidden">
                  <div className="w-1/2 h-full bg-brand"></div>
                </div>
              </div>

              <div className="relative z-10 shrink-0 p-8 pt-0 flex flex-col items-center">
                <div className="flex items-center gap-2 mb-2">
                  <img src="/logo.png" alt="logo" className="w-8 h-8 rounded-lg" />
                  <span className="text-white font-black text-xl italic tracking-tighter">ISAI</span>
                </div>
                <p className="text-white/40 text-[10px] font-bold uppercase tracking-widest">Listen exclusively on Play Infinity</p>
              </div>
            </div>

            <button
              onClick={handleDownloadShareCard}
              className="mt-8 bg-gradient-to-r from-purple-500 to-brand text-black font-black text-lg py-4 px-10 rounded-full flex items-center gap-3 shadow-[0_10px_30px_rgba(140,217,43,0.3)] active:scale-95 transition-all"
            >
              <Camera size={24} /> Save to Gallery
            </button>
            <p className="text-white/50 text-[11px] font-bold mt-4">Downloads image so you can upload to WhatsApp/Insta</p>
            <button onClick={() => shareSong(shareCardSong)} className="mt-4 flex items-center gap-2 px-6 py-3 rounded-full btn-soft text-white text-sm font-bold">
              <Share2 size={16} /> Share song link
            </button>
          </div>
        )}

    </div>
  );
}
