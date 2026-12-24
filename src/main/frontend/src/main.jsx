import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Markdown from 'react-markdown';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  Copy,
  Gift,
  GitCompareArrows,
  Globe2,
  Heart,
  Menu,
  MessageCircle,
  PanelLeft,
  Plus,
  RotateCcw,
  Settings2,
  Shuffle,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Cards, Catalog, Details, Featured, money } from './Products';
import Composer from './Composer';
import { ask } from './chat';
import './styles.css';

const home = 'Shopping assistant';
const navigation = [
  [home, MessageCircle],
  ['Explore products', Compass],
  ['Saved items', Heart],
  ['Compare', GitCompareArrows],
];
const languages = ['English', 'Hindi', 'Tamil'];
const defaults = { budget: '', category: '' };
const chatKey = 'shopmate-conversations-v1';

function useStored(key, initial, valid) {
  const [value, setValue] = useState(() => {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if (item != null && valid(item)) return item;
    } catch {
      /* Storage can be disabled. */
    }
    return initial;
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Retain in memory. */
    }
  }, [key, value]);
  return [value, setValue];
}

function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-body">
        <button className="icon close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Language({ value, change }) {
  return (
    <label className="language">
      <Globe2 size={17} />
      {value}
      <ChevronDown size={14} />
      <select aria-label="Reply language" value={value} onChange={(e) => change(e.target.value)}>
        {languages.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}

function Welcome({ children, shop, send }) {
  return (
    <section className="welcome">
      <svg className="waves" viewBox="0 0 1200 500" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="fade">
            <stop stopColor="#87adff" stopOpacity=".34" />
            <stop offset=".26" stopColor="#87adff" stopOpacity="0" />
            <stop offset=".74" stopColor="#b29afb" stopOpacity="0" />
            <stop offset="1" stopColor="#b29afb" stopOpacity=".36" />
          </linearGradient>
        </defs>
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            stroke="url(#fade)"
            strokeWidth=".85"
            d={`M-10 ${120 + i * 10} C190 ${110 + i * 5} 125 ${390 - i * 6} 425 305 S975 ${75 + i * 8} 1210 ${220 - i * 9}`}
          />
        ))}
      </svg>
      <img className="mascot" src="/images/mate.webp" alt="" />
      <h1>
        What are you <span>shopping for?</span>
      </h1>
      <p>Tell me what you need. I’ll find products, compare options, and help you choose.</p>
      {children}
      <div className="suggestions">
        <button onClick={() => send('Suggest a few useful gifts and tell me who each one would suit.')}>
          <Gift color="#de5688" />
          Gift ideas
        </button>
        <button onClick={() => send('What are the best picks under ₹1,000?')}>
          <Tag color="#06976e" />
          Under ₹1,000
        </button>
        <button onClick={() => shop.go('Compare')}>
          <GitCompareArrows color="#6254e9" />
          Compare products
        </button>
        <button
          onClick={() => {
            const options = shop.items.filter(
              (p) =>
                p.quantity > 0 &&
                (!shop.filters.category || p.category === shop.filters.category) &&
                (!shop.filters.budget || p.price <= Number(shop.filters.budget)),
            );
            const pick = options[Math.floor(Math.random() * options.length)];
            send('Surprise me with one product. What makes it useful?', pick ? [pick.id] : []);
          }}
        >
          <Shuffle color="#e88823" />
          Surprise me
        </button>
      </div>
    </section>
  );
}

function Answer({ message, shop, live }) {
  const [copied, setCopied] = useState(false);
  const items = (message.productIds || []).map((id) => shop.items.find((p) => p.id === id)).filter(Boolean);
  const link = ({ href, children }) => {
    const item = items.find((p) => '/products/' + p.id === href);
    return item ? (
      <button className="inline" onClick={() => shop.inspect(item)}>
        {children}
      </button>
    ) : (
      <strong>{children}</strong>
    );
  };
  return (
    <article className="answer">
      <h3>
        <img src="/images/mate.webp" alt="" />
        ShopMate AI{message.mode === 'catalog' && <small>Catalog search</small>}
      </h3>
      <div className="answer-body">
        {live && !message.text ? (
          <span className="thinking">Checking the catalog…</span>
        ) : (
          <Markdown components={{ a: link, img: () => null }}>{message.text}</Markdown>
        )}
        {!!items.length && <Cards items={items} shop={shop} />}
        {!live && (
          <div className="reply-tools">
            <button
              className="icon"
              title="Copy answer"
              aria-label="Copy answer"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    message.text.replace(/\[([^\]]+)\]\(\/products\/\d+\)/g, '$1'),
                  );
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {
                  window.prompt('Copy answer', message.text);
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
            </button>
            {items.length > 1 && (
              <button className="link" onClick={() => shop.compareThese(items.slice(0, 3))}>
                <GitCompareArrows />
                Compare {Math.min(items.length, 3)} picks
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function App() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [capabilities, setCapabilities] = useState({});
  const [chats, setChats] = useStored(
    chatKey,
    [],
    (a) => Array.isArray(a) && a.every((c) => c?.id && Array.isArray(c.messages)),
  );
  const [saved, setSaved] = useStored('shopmate-saved', [], Array.isArray);
  const [compare, setCompare] = useStored('shopmate-compare', [], Array.isArray);
  const [language, setLanguage] = useStored('shopmate-language', 'English', (l) => languages.includes(l));
  const [name, setName] = useStored('shopmate-name', 'Shopper', (s) => typeof s === 'string' && s.trim());
  const [view, setView] = useState(home);
  const [current, setCurrent] = useState(null);
  const [filters, setFilters] = useState(defaults);
  const [modal, setModal] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [pending, setPending] = useState(null);
  const [draftKey, setDraftKey] = useState(0);
  const task = useRef(null);
  const input = useRef(null);
  const scroll = useRef(null);
  const sidebar = useRef(null);
  const chat = chats.find((c) => c.id === current);
  const messages = chat?.messages || [];
  const inChat = view === home && !!messages.length;

  async function loadCatalog() {
    setStatus('loading');
    try {
      const [inventory, capabilities] = await Promise.all(
        ['/api/products', '/api/chat/capabilities'].map(async (url) => {
          const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
          if (!response.ok) throw new Error();
          return response.json();
        }),
      );
      if (!Array.isArray(inventory)) throw new Error();
      setItems(inventory);
      setCapabilities(capabilities);
      setStatus(inventory.length ? 'ready' : 'empty');
    } catch {
      setStatus('error');
    }
  }
  useEffect(() => {
    loadCatalog();
  }, []);
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') setMobile(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openChat();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    sidebar.current?.querySelector('button')?.focus();
    const large = matchMedia('(min-width:901px)');
    const close = () => setMobile(false);
    large.addEventListener('change', close);
    return () => large.removeEventListener('change', close);
  }, [mobile]);
  useEffect(() => {
    const panel = scroll.current;
    if (inChat) panel.scrollTop = panel.scrollHeight;
    else panel.scrollTop = 0;
  }, [current, view, messages.length, !!pending]);
  useEffect(() => {
    const panel = scroll.current;
    if (pending && panel.scrollHeight - panel.clientHeight - panel.scrollTop < 160)
      panel.scrollTop = panel.scrollHeight;
  }, [pending]);

  function stop() {
    task.current?.abort();
    task.current = null;
    setPending(null);
  }
  function go(page) {
    stop();
    setView(page);
    setMobile(false);
    setModal(null);
  }
  function openChat(next) {
    go(home);
    setCurrent(next?.id || null);
    setFilters(next?.filters || defaults);
    setDraftKey((n) => n + 1);
    if (!next) requestAnimationFrame(() => input.current?.focus());
  }
  function save(id, title, turns, settings) {
    setChats((prev) =>
      [
        { id, title, messages: turns.slice(-100), updatedAt: Date.now(), filters: settings },
        ...prev.filter((c) => c.id !== id),
      ].slice(0, 30),
    );
  }

  async function send(text, productIds = [], fresh = false, retry = false) {
    if (!text || task.current) return;
    if (fresh) openChat();
    const id = (!fresh && current) || crypto.randomUUID?.() || String(Date.now());
    const title = (!fresh && chat?.title) || (text.length > 52 ? text.slice(0, 51) + '…' : text);
    const settings = fresh ? defaults : filters;
    const before = fresh ? [] : retry ? messages.slice(0, -1) : messages;
    const question = { role: 'user', text, productIds, ...settings };
    const turns = [...before, question];
    const controller = new AbortController();
    task.current = controller;
    setCurrent(id);
    setPending({ text: '' });
    save(id, title, turns, settings);
    let streamed = '';
    try {
      const result = await ask(
        {
          question: text,
          language,
          productIds,
          category: settings.category || null,
          budget: Number(settings.budget) || null,
          history: before
            .slice(-10)
            .map((m) => ({ role: m.role, text: m.text.slice(0, 4000), productIds: m.productIds || [] })),
        },
        controller.signal,
        (token) => {
          streamed += token;
          if (task.current === controller) setPending({ text: streamed });
        },
      );
      if (task.current === controller)
        save(
          id,
          title,
          [
            ...turns,
            {
              role: 'assistant',
              text: result.answer,
              productIds: result.productIds,
              mode: result.mode,
            },
          ],
          settings,
        );
    } catch {
      // An unanswered question remains in history and can be retried.
    } finally {
      if (task.current === controller) stop();
    }
  }

  const toggle = (set, id) =>
    set((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  const valid = (ids) => ids.filter((id) => items.some((p) => p.id === id));
  const shop = {
    items,
    go,
    filters,
    categories: [...new Set(items.map((p) => p.category).filter(Boolean))],
    saved: valid(saved),
    compare: valid(compare),
    toggleSave: (id) => toggle(setSaved, id),
    toggleCompare: (id) => {
      toggle(setCompare, id);
      if (view === 'Compare' && !compare.includes(id) && valid(compare).length >= 1) {
        scroll.current.scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }
    },
    inspect: (item) => setModal({ item }),
    compareThese: (products) => {
      setCompare(products.map((p) => p.id));
      go('Compare');
    },
    askAbout: (products) => {
      const names = products.map((p) => p.name).join(' and ');
      const prompt =
        products.length === 1
          ? 'Tell me about ' + names + '. Is it in stock?'
          : 'Compare ' + names + '. Which would you recommend and why?';
      send(
        prompt,
        products.map((p) => p.id),
        true,
      );
    },
  };
  const composer = (
    <Composer
      key={draftKey}
      inputRef={input}
      filters={filters}
      updateFilters={setFilters}
      categories={shop.categories}
      send={send}
      sending={!!pending}
      stop={stop}
      voice={capabilities.voice}
    />
  );
  const last = messages.at(-1);
  const configure = () => {
    setMobile(false);
    setModal({ settings: true });
  };
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
      {mobile && (
        <button
          className="scrim"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside ref={sidebar} aria-label="Shopping navigation">
        <div className="brand-row">
          <button className="brand" onClick={() => openChat()}>
            <svg viewBox="0 0 34 36" width="33" aria-hidden="true">
              <path d="M10 14V9a7 7 0 1 1 14 0v5" stroke="currentColor" fill="none" strokeWidth="3.3" />
              <path fill="currentColor" d="M3 12q.3-3 4-3h20q3.7 0 4 3l2 17q.5 6-6 6H7q-6.5 0-6-6z" />
              <path
                d="M11 21c1 7 11 7 12 0"
                stroke="white"
                strokeWidth="2.7"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            <span>
              ShopMate <b>AI</b>
            </span>
          </button>
          <button className="mobile icon" aria-label="Close menu" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <button className="primary new" onClick={() => openChat()}>
          <Plus size={19} />
          New chat<kbd>Ctrl K</kbd>
        </button>
        <nav>
          {navigation.map(([page, Icon]) => (
            <button key={page} aria-current={view === page ? 'page' : undefined} onClick={() => go(page)}>
              <Icon />
              {page}
              {page === 'Saved items' && !!shop.saved.length && <small>{shop.saved.length}</small>}
              {page === 'Compare' && !!shop.compare.length && <small>{shop.compare.length}</small>}
            </button>
          ))}
        </nav>
        <div className="history-head">
          <Clock3 size={15} />
          Recent chats
        </div>
        <div className="history">
          {!chats.length && <p>Your chats will appear here.</p>}
          {chats.map((c) => (
            <div key={c.id} className={c.id === current && inChat ? 'active' : ''}>
              <button onClick={() => openChat(c)} title={c.title}>
                {c.title}
              </button>
              <button
                aria-label={'Delete ' + c.title}
                className="icon"
                onClick={() => setModal({ remove: c })}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        <button className="account" onClick={configure} aria-label="Profile and settings">
          <span className="avatar">{name[0].toUpperCase()}</span>
          <span>
            {name}
            <small>Personal workspace</small>
          </span>
          <Settings2 />
        </button>
      </aside>
      <main inert={mobile}>
        <header>
          <button
            className="icon desktop"
            onClick={() => setCollapsed(!collapsed)}
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
          >
            <PanelLeft />
          </button>
          <button className="icon mobile" onClick={() => setMobile(true)} aria-label="Open navigation">
            <Menu />
          </button>
          <span className="divider" />
          <span className="page-name">{view}</span>
          {inChat && (
            <>
              <ChevronRight className="breadcrumb" size={15} />
              <span className="breadcrumb">{chat.title}</span>
            </>
          )}
          <Language value={language} change={setLanguage} />
        </header>
        <div className={'workspace' + (inChat ? ' talking' : '')} ref={scroll}>
          {view === home && !inChat && (
            <Welcome shop={shop} send={send}>
              {composer}
            </Welcome>
          )}
          {status !== 'ready' && (
            <div className="status" role="status">
              {status === 'loading' ? (
                'Loading products…'
              ) : (
                <>
                  {status === 'empty' ? 'The catalog is empty.' : 'Unable to load products.'}{' '}
                  <button className="link" onClick={loadCatalog}>
                    Retry
                  </button>
                </>
              )}
            </div>
          )}
          {view === home ? (
            inChat ? (
              <section className="conversation" aria-label="Conversation">
                {messages.map((m, i) =>
                  m.role === 'user' ? (
                    <div className="question" key={i}>
                      {m.text}
                      {(m.budget || m.category) && (
                        <small>
                          {[m.budget && 'Up to ' + money(m.budget), m.category].filter(Boolean).join(' · ')}
                        </small>
                      )}
                    </div>
                  ) : (
                    <Answer key={i} message={m} shop={shop} />
                  ),
                )}
                <div aria-live="polite">
                  {pending ? (
                    <Answer message={pending} shop={shop} live />
                  ) : (
                    last?.role === 'user' && (
                      <div className="retry">
                        No answer received.{' '}
                        <button
                          className="link"
                          onClick={() => send(last.text, last.productIds, false, true)}
                        >
                          <RotateCcw />
                          Try again
                        </button>
                      </div>
                    )
                  )}
                </div>
              </section>
            ) : (
              <Featured shop={shop} />
            )
          ) : (
            status === 'ready' && <Catalog key={view} view={view} shop={shop} />
          )}
        </div>
        {inChat && <div className="dock">{composer}</div>}
      </main>
      {modal && (
        <Dialog
          title={modal.item?.name || (modal.remove ? 'Delete conversation' : 'Settings')}
          close={() => setModal(null)}
        >
          {modal.item ? (
            <Details item={modal.item} shop={shop} />
          ) : modal.remove ? (
            <>
              <h2>Delete this chat?</h2>
              <p>“{modal.remove.title}” will be removed from this browser.</p>
              <div className="row">
                <button className="secondary" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button
                  className="primary danger"
                  onClick={() => {
                    if (current === modal.remove.id) openChat();
                    setChats((prev) => prev.filter((c) => c.id !== modal.remove.id));
                    setModal(null);
                  }}
                >
                  Delete
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setName(e.target.shopper.value.trim() || 'Shopper');
                setModal(null);
              }}
            >
              <h2>Workspace settings</h2>
              <label>
                Display name
                <input name="shopper" defaultValue={name} maxLength="32" />
              </label>
              <p>
                {capabilities.ai
                  ? 'AI replies with catalog search as a backup.'
                  : 'Catalog search is active. No AI provider connected.'}
              </p>
              <p>
                Chats, saved products and preferences are stored in this browser. Your last 10 messages are
                included with each question.
              </p>
              <button className="primary">Save changes</button>
            </form>
          )}
        </Dialog>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
