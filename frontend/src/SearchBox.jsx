import { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import { filterSuggestions } from './songFilters';

// Search input with YouTube suggestions. children: icons drawn over the input.
export default function SearchBox({ value, onChange, onSearch, inputClassName, children }) {
  const [suggestions, setSuggestions] = useState([]);
  const [isOpen, setIsOpen] = useState(false); // only typing opens it, so a finished search stays closed
  const [active, setActive] = useState(-1);
  const listId = useId();
  const query = value.trim();

  useEffect(() => {
    if (!isOpen || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(query.slice(0, 100))}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Suggestions failed: ${res.status}`);
        setSuggestions(filterSuggestions(await res.json()).slice(0, 7));
        setActive(-1);
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.warn(err); // search itself still works without suggestions
        setSuggestions([]);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen]);

  const shown = isOpen && query.length >= 2 ? suggestions : [];

  const close = () => {
    setIsOpen(false);
    setSuggestions([]);
    setActive(-1);
  };

  const search = (text) => {
    close();
    document.activeElement?.blur(); // hides the phone keyboard, so the results are visible
    onSearch(text);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || shown.length === 0) return;
    e.preventDefault();
    const step = e.key === 'ArrowDown' ? 1 : -1;
    // -1 is the typed text itself
    setActive(i => (i + 1 + step + shown.length + 1) % (shown.length + 1) - 1);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (query) search(shown[active] ?? query);
      }}
    >
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-label="Search songs"
          aria-autocomplete="list"
          aria-expanded={shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          value={value}
          onChange={(e) => { setIsOpen(true); onChange(e.target.value); }}
          onKeyDown={onKeyDown}
          onBlur={close}
          placeholder="Songs, artists, moods..."
          className={inputClassName}
        />
        {children}
        {shown.length > 0 && (
          <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full mt-2 z-50 py-2 rounded-2xl bg-[#1a1c2a] border border-[#262837] shadow-2xl overflow-hidden">
            {shown.map((text, i) => (
              <li
                key={text}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} // keep focus, or blur closes the list before the click
                onClick={() => search(text)}
                className={`flex items-center gap-3 px-4 py-3 text-sm text-white cursor-pointer hover:bg-white/10 ${i === active ? 'bg-white/10' : ''}`}
              >
                <Search size={14} className="shrink-0 text-white/40" />
                <span className="truncate">{text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
