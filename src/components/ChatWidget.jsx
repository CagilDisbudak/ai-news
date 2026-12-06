import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bot, ExternalLink, Maximize2, Minimize2, Send, Sparkles, Trash2, X } from 'lucide-react';
import { getReply, getWelcomeMessage, QUICK_SUGGESTIONS } from '../utils/chatAssistant';
import { useNews } from '../context/NewsContext';
import { useMarket } from '../context/MarketContext';
import { usePreferences } from '../context/PreferencesContext';
import { readJSON, writeJSON, removeKey } from '../utils/storage';
import { OPEN_ASSISTANT_EVENT } from '../utils/events';

const STORAGE_KEY = 'ai-news-chat-history:v3';
const STREAM_CHARS_PER_TICK = 4;
const STREAM_TICK_MS = 12;
const MIN_THINK_MS = 350;
const session = typeof sessionStorage === 'undefined' ? null : sessionStorage;

function renderInline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>
  );
}

function RichText({ text }) {
  if (!text) return null;
  return text.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (trimmed === '') return <div key={idx} className="h-2" />;
    if (/^[•-]\s/.test(trimmed)) {
      return (
        <div key={idx} className="flex gap-2 my-0.5">
          <span className="text-gray-400 dark:text-gray-500 select-none">•</span>
          <span className="flex-1">{renderInline(trimmed.slice(2))}</span>
        </div>
      );
    }
    return <div key={idx}>{renderInline(line)}</div>;
  });
}

function NewsLinkCard({ link, onClick }) {
  return (
    <Link
      to={link.href}
      onClick={onClick}
      className="group flex gap-2.5 p-2 -mx-1 border border-gray-200 dark:border-gray-700 hover:border-black dark:hover:border-white hover:bg-white dark:hover:bg-dark-bg transition-colors"
    >
      {link.image && (
        <img
          src={link.image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-12 h-12 object-cover shrink-0 bg-gray-200 dark:bg-gray-700"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold leading-snug line-clamp-2 group-hover:underline">{link.label}</p>
        {link.meta && <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">{link.meta}</p>}
      </div>
    </Link>
  );
}

function MessageBubble({ message, onLinkClick, isStreaming }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
      <div
        className={`max-w-[88%] px-3 py-2 text-sm leading-relaxed ${
          isUser ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100'
        }`}
      >
        {!isUser && (
          <div className="flex items-center gap-1.5 mb-1">
            <Sparkles size={10} className="text-gray-400 dark:text-gray-500" />
            <span className="text-[10px] uppercase tracking-wider text-gray-400 dark:text-gray-500">AI Asistan</span>
          </div>
        )}
        <div className="break-words">
          <RichText text={message.text} />
          {isStreaming && <span className="inline-block w-1.5 h-3.5 bg-current opacity-60 animate-pulse ml-0.5 align-middle" />}
        </div>
        {!isStreaming && message.links?.length > 0 && (
          <div className="mt-2 pt-2 border-t border-gray-300 dark:border-gray-600 space-y-1.5">
            {message.links.map((link, i) =>
              /^https?:/.test(link.href) ? (
                <a
                  key={`${link.href}-${i}`}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-70 text-xs"
                >
                  {link.label.replace(/\s*↗$/, '')} <ExternalLink size={11} aria-hidden="true" />
                </a>
              ) : link.image ? (
                <NewsLinkCard key={`${link.href}-${i}`} link={link} onClick={onLinkClick} />
              ) : (
                <Link key={`${link.href}-${i}`} to={link.href} onClick={onLinkClick} className="block font-semibold underline underline-offset-2 hover:opacity-70 text-xs">
                  {link.label}
                </Link>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex justify-start animate-fadeIn" role="status" aria-label="Asistan yazıyor">
      <div className="bg-gray-100 dark:bg-gray-800 px-3 py-2.5 text-gray-500 dark:text-gray-400 flex items-center gap-1">
        {[0, 150, 300].map((d) => (
          <span key={d} className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}

export default function ChatWidget() {
  const location = useLocation();
  const { items: news, loading, byId } = useNews();
  const market = useMarket();
  const { bookmarks } = usePreferences();

  const articleId = location.pathname.match(/^\/haber\/([^/]+)/)?.[1];
  const currentArticle = useMemo(
    () => (articleId ? byId.get(articleId) || bookmarks.find((b) => b.id === articleId) || null : null),
    [articleId, byId, bookmarks]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState(() => {
    const stored = readJSON(STORAGE_KEY, null, session);
    return Array.isArray(stored) && stored.length ? stored : [{ id: 'welcome', role: 'assistant', ...getWelcomeMessage(location.pathname) }];
  });
  const [isThinking, setIsThinking] = useState(false);
  const [streamingId, setStreamingId] = useState(null);

  const scrollRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const streamTimer = useRef(null);
  const requestId = useRef(0);

  // En güncel bağlamı ref'te tut: asenkron yanıt geldiğinde eski veriyle çalışılmasın
  const ctxRef = useRef({});
  ctxRef.current = { news, loading, currentArticle, market, bookmarks, pathname: location.pathname };

  const suggestions = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].suggestions?.length) return messages[i].suggestions;
    }
    return QUICK_SUGGESTIONS;
  }, [messages]);

  useEffect(() => {
    if (!isOpen) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isThinking, isOpen]);

  useEffect(() => {
    if (streamingId) return;
    writeJSON(STORAGE_KEY, messages.slice(-40), session);
  }, [messages, streamingId]);

  useEffect(() => () => clearTimeout(streamTimer.current), []);

  // Mobil alt sekme çubuğundaki "Asistan" düğmesi
  useEffect(() => {
    const open = () => setIsOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, open);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, open);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (isFullscreen) setIsFullscreen(false);
      else setIsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, isFullscreen]);

  useEffect(() => {
    if (!isOpen || isFullscreen) return undefined;
    const onDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [isOpen, isFullscreen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [isOpen]);

  const closePanel = () => {
    setIsOpen(false);
    setIsFullscreen(false);
  };

  const stopAll = () => {
    clearTimeout(streamTimer.current);
    requestId.current += 1;
    setIsThinking(false);
    setStreamingId(null);
  };

  const clearChat = () => {
    stopAll();
    removeKey(STORAGE_KEY, session);
    setMessages([{ id: `welcome-${Date.now()}`, role: 'assistant', ...getWelcomeMessage(location.pathname, currentArticle) }]);
  };

  const streamReply = useCallback((reply) => {
    const id = `assistant-${Date.now()}`;
    const full = reply.text || '';
    setStreamingId(id);
    setMessages((prev) => [...prev, { id, role: 'assistant', text: '', links: [] }]);
    let i = 0;
    const tick = () => {
      i = Math.min(i + STREAM_CHARS_PER_TICK, full.length);
      const done = i >= full.length;
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, text: full.slice(0, i), ...(done ? { links: reply.links || [], suggestions: reply.suggestions, context: reply.context } : {}) } : m))
      );
      if (done) setStreamingId(null);
      else streamTimer.current = setTimeout(tick, STREAM_TICK_MS);
    };
    tick();
  }, []);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || isThinking || streamingId) return;
    setMessages((prev) => [...prev, { id: `user-${Date.now()}`, role: 'user', text: trimmed }]);
    setInput('');
    setIsThinking(true);
    const myId = ++requestId.current;
    const started = Date.now();

    // Takip soruları için son yanıtın bağlamı ("peki ya Premier Lig?")
    const previous = [...messages].reverse().find((m) => m.role === 'assistant')?.context || null;
    let reply;
    try {
      reply = await getReply(trimmed, { ...ctxRef.current, previous });
    } catch {
      reply = { text: 'Bir şeyler ters gitti. Lütfen tekrar deneyin.' };
    }
    const wait = MIN_THINK_MS - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (myId !== requestId.current) return; // sohbet temizlendi
    setIsThinking(false);
    streamReply(reply);
  };

  const isBusy = isThinking || !!streamingId;
  const panelClass = isFullscreen
    ? 'fixed inset-2 sm:inset-6'
    : 'fixed inset-0 sm:static sm:inset-auto sm:mb-3 sm:w-[390px] sm:h-[580px] sm:max-h-[calc(100vh-6rem)]';

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50" ref={panelRef}>
      {isOpen && (
        <div
          className={`${panelClass} flex flex-col border-2 border-black dark:border-white bg-white dark:bg-dark-card shadow-2xl overflow-hidden animate-slideUp`}
          role="dialog"
          aria-label="AI Asistan"
          aria-modal={isFullscreen}
        >
          <header className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-dark-border shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bot size={20} className="text-black dark:text-white shrink-0" />
              <span className="font-serif font-bold text-black dark:text-white truncate">AI Asistan</span>
              <span className="ai-badge text-[9px] !py-0.5 shrink-0">Canlı veri</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={clearChat} className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white" aria-label="Sohbeti temizle" title="Sohbeti temizle">
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white hidden sm:inline-flex"
                aria-label={isFullscreen ? 'Küçült' : 'Tam ekran'}
                title={isFullscreen ? 'Küçült' : 'Tam ekran'}
              >
                {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
              <button type="button" onClick={closePanel} className="p-1.5 text-black dark:text-white hover:opacity-70" aria-label="Sohbeti kapat">
                <X size={18} />
              </button>
            </div>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
            <div className={`px-4 py-3 space-y-3 ${isFullscreen ? 'max-w-3xl mx-auto' : ''}`}>
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} onLinkClick={closePanel} isStreaming={msg.id === streamingId} />
              ))}
              {isThinking && <TypingIndicator />}
            </div>
          </div>

          <div className={`shrink-0 ${isFullscreen ? 'max-w-3xl w-full mx-auto' : ''}`}>
            <div className="flex gap-1.5 px-4 pb-2 pt-1 overflow-x-auto no-scrollbar">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={isBusy}
                  onClick={() => sendMessage(s)}
                  className="text-xs px-2.5 py-1 border border-black dark:border-white text-black dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  {s}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex gap-2 px-3 py-3 border-t border-gray-200 dark:border-dark-border"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={currentArticle ? 'Özetle, benzer haberler…' : 'Haber, kur, maç, hava, deprem…'}
                maxLength={300}
                className="flex-1 min-w-0 px-3 py-2 text-sm border-2 border-black dark:border-white bg-white dark:bg-dark-bg text-black dark:text-white placeholder-gray-400 focus:outline-none"
                aria-label="Mesaj yaz"
              />
              <button
                type="submit"
                disabled={!input.trim() || isBusy}
                className="p-2 bg-black text-white dark:bg-white dark:text-black border-2 border-black dark:border-white disabled:opacity-40 hover:opacity-80 transition-opacity"
                aria-label="Gönder"
              >
                <Send size={18} />
              </button>
            </form>
          </div>
        </div>
      )}

      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group relative hidden lg:flex items-center gap-2.5 h-[52px] pl-3.5 pr-5 border-2 border-black bg-hl text-ink font-extrabold text-sm shadow-hard dark:shadow-hard-paper hover:-translate-y-0.5 transition-transform"
          aria-label="AI Asistanı aç"
        >
          <Bot size={20} strokeWidth={2} />
          Asistana sor
        </button>
      )}
    </div>
  );
}
