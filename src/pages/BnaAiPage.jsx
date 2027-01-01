import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import BnaFormattedMessage from '../BNAComponents/BnaFormattedMessage';
import { NexusAvatar } from '../BNAComponents/BnaNexusMascot';
import {
  loadChatSessions,
  saveChatSessions,
  createNewSession,
  buildSessionTitle,
  requestBnaAiReply,
  formatSessionIdentity,
  getRoleStarterCards,
  createMessageId,
} from '../utils/bnaAiClient';

const BNA_NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Courses', to: '/courses' },
  { label: 'Programs', to: '/programs' },
  { label: 'Past Papers', to: '/past-papers' },
  { label: 'Account', to: '/account' },
];

export default function BnaAiPage() {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState(() => loadChatSessions('BNA AI Studio'));
  const [activeId, setActiveId] = useState(() => loadChatSessions('BNA AI Studio')[0].id);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth > 768 : true)
  );

  // Rename state
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  const threadRef = useRef(null);
  const followLatestRef = useRef(true);
  const scrollSessionRef = useRef(null);
  const heroExcitement = useRef(false);
  const identity = formatSessionIdentity(null);
  const starterCards = getRoleStarterCards(null);

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0] || createNewSession('BNA AI Studio');

  useEffect(() => {
    saveChatSessions(sessions);
  }, [sessions]);

  function handleThreadScroll() {
    const thread = threadRef.current;
    if (thread) followLatestRef.current = thread.scrollHeight - thread.clientHeight - thread.scrollTop <= 72;
  }

  // Scroll only the conversation container; do not reset on message count or
  // scroll the entire document. A visitor reading older replies stays in place.
  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    if (scrollSessionRef.current !== activeSession.id) {
      scrollSessionRef.current = activeSession.id;
      followLatestRef.current = true;
    }
    if (followLatestRef.current) thread.scrollTop = thread.scrollHeight;
  }, [activeSession.id, activeSession.messages.length, isTyping]);

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (followLatestRef.current) thread.scrollTop = thread.scrollHeight;
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, []);

  function handleSelectSession(sessionId) {
    setActiveId(sessionId);
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }

  function handleNewChat() {
    const fresh = createNewSession('BNA AI Studio');
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setEditingId(null);
    setInput('');
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }

  function startRename(session, e) {
    if (e) e.stopPropagation();
    setEditingId(session.id);
    setDraftTitle(session.title);
  }

  function commitRename(sessionId) {
    const cleaned = draftTitle.trim();
    if (cleaned) {
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, title: cleaned } : s))
      );
    }
    setEditingId(null);
    setDraftTitle('');
  }

  function handleDeleteSession(sessionId, e) {
    if (e) e.stopPropagation();
    if (editingId === sessionId) setEditingId(null);

    const filtered = sessions.filter((s) => s.id !== sessionId);
    if (filtered.length === 0) {
      const fresh = createNewSession('BNA AI Studio');
      setSessions([fresh]);
      setActiveId(fresh.id);
      return;
    }
    setSessions(filtered);
    if (activeId === sessionId) {
      setActiveId(filtered[0].id);
    }
  }

  function tryHandleNavCommand(text) {
    const lower = text.toLowerCase().trim();
    const navMatch = lower.match(
      /^(?:open|go to|take me to|visit)\s+(home|courses|programs|past papers|account)(?:\s+page)?$/
    );
    if (!navMatch) return false;

    const targetMap = {
      home: '/',
      courses: '/courses',
      programs: '/programs',
      'past papers': '/past-papers',
      account: '/account',
    };

    navigate(targetMap[navMatch[1]]);
    return true;
  }

  async function sendPrompt(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || isTyping) return;

    if (tryHandleNavCommand(trimmed)) {
      setInput('');
      return;
    }

    followLatestRef.current = true;
    const targetId = activeSession.id;
    const userMsg = { id: createMessageId('u'), role: 'user', text: trimmed };
    const nextMessages = [...activeSession.messages, userMsg];

    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetId
          ? {
              ...s,
              title: s.title === 'New Chat' ? buildSessionTitle(trimmed) : s.title,
              updatedAt: new Date().toISOString(),
              messages: nextMessages,
            }
          : s
      )
    );
    setInput('');
    setIsTyping(true);

    try {
      const reply = await requestBnaAiReply({
        pathname: '/bna-ai',
        messages: nextMessages,
      });

      const aiMsg = { id: createMessageId('a'), role: 'assistant', text: reply };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: [...nextMessages, aiMsg],
              }
            : s
        )
      );
    } finally {
      setIsTyping(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    sendPrompt(input);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendPrompt(input);
    }
  }

  const exciteHero = () => {
    heroExcitement.current = true;
  };
  const relaxHero = () => {
    heroExcitement.current = false;
  };

  return (
    <main className="bna-studio-page">
      {/* Mobile backdrop when sidebar drawer is open */}
      {sidebarOpen && (
        <div
          className="bna-studio-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Obsidian History Sidebar */}
      <aside className={`bna-studio-sidebar ${sidebarOpen ? 'is-open' : 'is-collapsed'}`}>
        <div className="bna-studio-sidebar-top">
          <button
            type="button"
            className="bna-studio-new-btn"
            onClick={handleNewChat}
            title="New Chat"
          >
            <i className="fa-solid fa-plus" aria-hidden="true"></i>
            {sidebarOpen && <span>New Chat</span>}
          </button>
          <button
            type="button"
            className="bna-studio-collapse-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle history sidebar"
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <i
              className={`fa-solid ${sidebarOpen ? 'fa-angles-left' : 'fa-angles-right'}`}
              aria-hidden="true"
            ></i>
          </button>
        </div>

        {sidebarOpen && (
          <>
            <div className="bna-studio-history-label">Conversations</div>
            <div className="bna-studio-history-list">
              {sessions.map((session) => {
                const isSelected = session.id === activeSession.id;
                const isEditing = editingId === session.id;

                return (
                  <div
                    key={session.id}
                    role="button"
                    tabIndex={0}
                    className={`bna-studio-history-item ${isSelected ? 'is-active' : ''}`}
                    onClick={() => !isEditing && handleSelectSession(session.id)}
                    onDoubleClick={(e) => startRename(session, e)}
                    onKeyDown={(e) => {
                      if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleSelectSession(session.id);
                      }
                    }}
                  >
                    <div className="bna-studio-history-title">
                      <i className="fa-regular fa-message" aria-hidden="true"></i>
                      {isEditing ? (
                        <input
                          type="text"
                          className="bna-studio-rename-input"
                          value={draftTitle}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => commitRename(session.id)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') commitRename(session.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                        />
                      ) : (
                        <span title={session.title}>{session.title}</span>
                      )}
                    </div>

                    <div className="bna-studio-item-actions">
                      <button
                        type="button"
                        className="bna-studio-action-icon"
                        onClick={(e) => startRename(session, e)}
                        title="Rename chat"
                        aria-label={`Rename ${session.title}`}
                      >
                        <i className="fa-solid fa-pen" aria-hidden="true"></i>
                      </button>
                      <button
                        type="button"
                        className="bna-studio-action-icon is-delete"
                        onClick={(e) => handleDeleteSession(session.id, e)}
                        title="Delete chat"
                        aria-label={`Delete ${session.title}`}
                      >
                        <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bna-studio-sidebar-foot">
              <div className="bna-studio-id-card">
                <span className="bna-studio-id-badge">{identity.shortBadge}</span>
                <div>
                  <strong>{identity.role === 'guest' ? 'Public Mode' : identity.label}</strong>
                  <small>Brilliance Nexus Studio</small>
                </div>
              </div>
              <Link to="/" className="bna-studio-foot-home">
                <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                <span>Back to BNA Site</span>
              </Link>
            </div>
          </>
        )}
      </aside>

      {/* Main Conversation Column */}
      <section className="bna-studio-main" aria-label="BNA AI Studio Workspace">
        <header className="bna-studio-topbar">
          <div className="bna-studio-topbar-left">
            <button
              type="button"
              className="bna-studio-mobile-menu"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Open chat history"
            >
              <i className="fa-solid fa-bars" aria-hidden="true"></i>
            </button>

            <div className="bna-studio-brand-corner">
              <NexusAvatar isExcited={isTyping} size={44} />
              <span className="bna-studio-brand-sep" aria-hidden="true" />
              <div className="bna-studio-brand-text">
                <h1>BNA AI</h1>
                <span>
                  {isTyping
                    ? 'Thinking through your question...'
                    : identity.role === 'guest'
                      ? 'Admissions & programmes'
                      : `Ask BNA · ${identity.label}`}
                </span>
              </div>
            </div>
          </div>

          <div className="bna-studio-topbar-actions">
            <Link to="/enrollment" className="bna-studio-back-link" aria-label="Apply to BNA" title="Apply to BNA">
              <i className="fa-solid fa-user-plus" aria-hidden="true"></i>
              <span>Apply to BNA</span>
            </Link>
            <Link to="/" className="bna-studio-back-link">
              <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
              <span>BNA Site</span>
            </Link>
            <button
              type="button"
              className="bna-studio-rename-active"
              onClick={(e) => startRename(activeSession, e)}
            >
              <i className="fa-solid fa-pen" aria-hidden="true"></i>
              <span>Rename</span>
            </button>
            <button
              type="button"
              className="bna-studio-delete-active"
              onClick={() => handleDeleteSession(activeSession.id)}
            >
              <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
              <span>Delete</span>
            </button>
          </div>
        </header>

        <div ref={threadRef} className="bna-studio-thread" onScroll={handleThreadScroll}>
          <div className="bna-studio-thread-inner">
            {activeSession.messages.length <= 1 && (
              <div className="bna-studio-hero">
                <div
                  className="bna-studio-hero-mascot"
                  onPointerEnter={exciteHero}
                  onPointerLeave={relaxHero}
                >
                  <NexusAvatar excitement={heroExcitement} isExcited={isTyping} size={184} />
                </div>
                <div className="bna-studio-hero-eyebrow">BNA AI &bull; INTERACTIVE STUDIO</div>
                <h2>Meet your Nexus.</h2>
                <p>
                  Find the programme that fits your goals, compare fees, explore Final Sprint and learn how to apply. This public assistant does not provide academic tutoring.
                </p>
                <div className="bna-studio-starter-grid">
                  {starterCards.map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      className="bna-studio-starter-card"
                      onPointerEnter={exciteHero}
                      onPointerLeave={relaxHero}
                      onClick={() => sendPrompt(card.prompt)}
                    >
                      <strong>{card.title}</strong>
                      <span>{card.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className={`bna-studio-msg ${msg.role === 'user' ? 'is-user' : 'is-ai'}`}
              >
                <div className="bna-studio-msg-avatar" aria-hidden="true">
                  {msg.role === 'assistant' ? (
                    <span className="bna-nexus-dot-glyph">✦</span>
                  ) : (
                    <i className="fa-solid fa-user"></i>
                  )}
                </div>
                <div className="bna-studio-msg-body">
                  {msg.role === 'assistant' ? (
                    <BnaFormattedMessage text={msg.text} publicLinks />
                  ) : (
                    <p>{msg.text}</p>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="bna-studio-msg is-ai">
                <div className="bna-studio-msg-avatar is-live" aria-hidden="true">
                  <NexusAvatar isExcited size={36} />
                </div>
                <div className="bna-studio-msg-body">
                  <div className="bna-ai-typing">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        <form className="bna-studio-composer-wrap" onSubmit={handleFormSubmit}>
          <div className="bna-studio-quick-nav" aria-label="Explore Brilliance Nexus Academy">
            <span>Explore BNA</span>
            {BNA_NAV_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="bna-studio-nav-pill">
                {item.label}
              </Link>
            ))}
          </div>

          <div className="bna-studio-composer">
            <span className="bna-studio-composer-lead" aria-hidden="true">
              ✦
            </span>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask BNA Nexus anything... (Enter to send, Shift+Enter for new line)"
              aria-label="Message BNA AI"
            />
            <button
              type="submit"
              className="bna-studio-send"
              disabled={isTyping || !input.trim()}
              aria-label="Send message"
            >
              <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
            </button>
          </div>
          <p className="bna-studio-disclaimer">
            BNA AI supports Brilliance Nexus Academy study &amp; teaching workflows. Verify exam
            answers against official AKU-EB syllabi.
          </p>
        </form>
      </section>
    </main>
  );
}