import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import BnaFormattedMessage from '../BNAComponents/BnaFormattedMessage';
import { getActiveSession } from '../utils/authSession';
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
  { label: 'Account', to: '/account' },
];

export default function BnaAiPage() {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState(() => loadChatSessions('BNA AI Studio'));
  const [activeId, setActiveId] = useState(() => loadChatSessions('BNA AI Studio')[0].id);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Rename state
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  const endRef = useRef(null);
  const threadRef = useRef(null);
  const [authSession] = useState(() => getActiveSession());
  const identity = formatSessionIdentity(authSession);
  const starterCards = getRoleStarterCards(authSession);

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0] || createNewSession('BNA AI Studio');

  const prevMsgCountRef = useRef(activeSession.messages.length);

  useEffect(() => {
    saveChatSessions(sessions);
  }, [sessions]);

  const activeMsgCount = activeSession.messages.length;

  // Reset scroll position to top when switching chats or reloading the page
  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
    prevMsgCountRef.current = activeMsgCount;
  }, [activeSession.id, activeMsgCount]);

  // Only scroll to bottom when new messages arrive or typing starts
  useEffect(() => {
    if (activeSession.messages.length > prevMsgCountRef.current || isTyping) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMsgCountRef.current = activeSession.messages.length;
  }, [activeSession.messages, isTyping]);

  function handleNewChat() {
    const fresh = createNewSession('BNA AI Studio');
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setEditingId(null);
    setInput('');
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
      /^(?:open|go to|take me to|visit)\s+(home|courses|programs|account)(?:\s+page)?$/
    );
    if (!navMatch) return false;

    const targetMap = {
      home: '/',
      courses: '/courses',
      programs: '/programs',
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

  return (
    <main className="bna-studio-page">
      {/* History Sidebar */}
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
            <div className="bna-studio-history-label">Chat History</div>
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
                    onClick={() => !isEditing && setActiveId(session.id)}
                    onDoubleClick={(e) => startRename(session, e)}
                    onKeyDown={(e) => {
                      if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setActiveId(session.id);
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
          </>
        )}
      </aside>

      {/* Main Conversation Column */}
      <section className="bna-studio-main" aria-label="BNA AI Studio Workspace">
        <header className="bna-studio-topbar">
          <div className="bna-studio-topbar-left">
            <div className="bna-studio-brand-corner">
              <img
                src="/assets/optimized/logo.webp"
                alt="Brilliance Nexus Academy Logo"
                className="bna-studio-logo"
              />
              <div className="bna-studio-brand-text">
                <h1>BNA AI</h1>
                <span>{identity.role === 'guest' ? 'Guest Mode · Sign in for ID help' : identity.label}</span>
              </div>
            </div>
            <Link to="/" className="bna-studio-back-link">
              <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> BNA Site
            </Link>
          </div>

          <div className="bna-studio-topbar-actions">
            <button
              type="button"
              className="bna-studio-rename-active"
              onClick={(e) => startRename(activeSession, e)}
            >
              <i className="fa-solid fa-pen" aria-hidden="true"></i> Rename
            </button>
            <button
              type="button"
              className="bna-studio-delete-active"
              onClick={() => handleDeleteSession(activeSession.id)}
            >
              <i className="fa-solid fa-trash-can" aria-hidden="true"></i> Delete Chat
            </button>
          </div>
        </header>

        <div ref={threadRef} className="bna-studio-thread">
          <div className="bna-studio-thread-inner">
            {activeSession.messages.length <= 1 && (
              <div className="bna-studio-hero">
                <h2>What are we working on today?</h2>
                <p>
                  Ask step-by-step science or math questions, draft study guides, or explore BNA
                  resources. You can also say &ldquo;open courses&rdquo; or &ldquo;go to programs&rdquo;.
                </p>
                <div className="bna-studio-starter-grid">
                  {starterCards.map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      className="bna-studio-starter-card"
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
                    <i className="fa-solid fa-wand-magic-sparkles"></i>
                  ) : (
                    <i className="fa-solid fa-user"></i>
                  )}
                </div>
                <div className="bna-studio-msg-body">
                  {msg.role === 'assistant' ? (
                    <BnaFormattedMessage text={msg.text} />
                  ) : (
                    <p>{msg.text}</p>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="bna-studio-msg is-ai">
                <div className="bna-studio-msg-avatar" aria-hidden="true">
                  <i className="fa-solid fa-wand-magic-sparkles"></i>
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
            <div ref={endRef} />
          </div>
        </div>

        <form className="bna-studio-composer-wrap" onSubmit={handleFormSubmit}>
          <div className="bna-studio-quick-nav" aria-label="Explore Brilliance Nexus Academy">
            <span>Explore BNA:</span>
            {BNA_NAV_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="bna-studio-nav-pill">
                {item.label}
              </Link>
            ))}
          </div>

          <div className="bna-studio-composer">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message BNA AI... (Press Enter to send, Shift+Enter for new line)"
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
            BNA AI supports Brilliance Nexus Academy study &amp; teaching workflows. Always verify
            exam answers against official AKU-EB syllabi.
          </p>
        </form>
      </section>
    </main>
  );
}