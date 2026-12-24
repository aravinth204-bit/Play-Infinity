import { useEffect, useRef, useState } from 'react';
import { activeLineIndex } from './lyrics';

const USER_SCROLL_PAUSE_MS = 4000;

// Shows lyrics. With timed lines and getTime (this song is the one playing), the current line
// is highlighted and followed, and tapping a line jumps to it.
export default function LyricsText({ lyrics, getTime, onSeek, className = '' }) {
  const isLive = Boolean(lyrics.synced && getTime);
  const [active, setActive] = useState(-1);
  const listRef = useRef(null);
  const userScrolledAtRef = useRef(0);
  const getTimeRef = useRef(getTime);
  useEffect(() => { getTimeRef.current = getTime; });

  // The player reports progress only once a second, too slow for lyrics
  useEffect(() => {
    if (!isLive) return;
    const tick = () => setActive(activeLineIndex(lyrics.synced, getTimeRef.current()));
    tick();
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
  }, [isLive, lyrics]);

  useEffect(() => {
    const line = listRef.current?.children[active];
    const scroller = line?.closest('.overflow-y-auto');
    if (!scroller || Date.now() - userScrolledAtRef.current < USER_SCROLL_PAUSE_MS) return;
    const offset = line.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTo({
      top: scroller.scrollTop + offset - scroller.clientHeight / 2 + line.clientHeight / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }, [active]);

  if (!isLive) {
    return <pre className={`text-white/80 leading-relaxed font-sans whitespace-pre-wrap break-words ${className}`}>{lyrics.plain}</pre>;
  }

  const onUserScroll = () => { userScrolledAtRef.current = Date.now(); };
  return (
    <div ref={listRef} onWheel={onUserScroll} onTouchMove={onUserScroll} className={className}>
      {lyrics.synced.map((line, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onSeek(line.time)}
          aria-current={i === active ? 'true' : undefined}
          className={`block w-full text-left py-1.5 leading-relaxed font-semibold transition-colors duration-300 ${i === active ? 'text-white' : 'text-white/35 hover:text-white/60'}`}
        >
          {line.text || '♪'}
        </button>
      ))}
    </div>
  );
}
