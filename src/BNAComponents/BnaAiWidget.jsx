import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import BnaFormattedMessage from './BnaFormattedMessage';
import AcademicPractice from './AcademicPractice';
import BnaNexusLauncher, { NexusAvatar } from './BnaNexusMascot';
import { AUTH_EVENT, getActiveSession } from '../utils/authSession';
import { getAiWidgetScope, hasCurrentAiSession } from '../utils/bnaAiIdentity';
import { getSiteSettingsSync, SETTINGS_EVENT } from '../utils/bnaApi';
import {
  getPageMeta,
  isPublicAiPage,
  loadChatSessions,
  saveChatSessions,
  createNewSession,
  buildSessionTitle,
  requestBnaAiReply,
  formatSessionIdentity,
  getRoleQuickPrompts,
  createMessageId,
} from '../utils/bnaAiClient';

// This wrapper keeps the same public widget session across public routes but
// resets private UI immediately if the signed-in identity changes.
export default function BnaAiWidget({ pathname = '/' }) {
  const publicMode = isPublicAiPage(pathname);
  const [authSession, setAuthSession] = useState(() => getActiveSession());
  useEffect(() => {
    const syncSession = () => setAuthSession(getActiveSession());
    window.addEventListener(AUTH_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    window.addEventListener(SETTINGS_EVENT, syncSession);
    syncSession();
    return () => {
      window.removeEventListener(AUTH_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
      window.removeEventListener(SETTINGS_EVENT, syncSession);
    };
  }, []);
  const activeAuth = !publicMode && hasCurrentAiSession(authSession) ? authSession : null;
  return <BnaAiWidgetBody key={getAiWidgetScope(publicMode, activeAuth)}
    pathname={pathname} publicMode={publicMode} authSession={activeAuth} />;
}

function BnaAiWidgetBody({ pathname, publicMode, authSession }) {
  const currentPage = getPageMeta(pathname);
  const [aiEnabled, setAiEnabled] = useState(
    () => getSiteSettingsSync().siteSettings?.ai_assistant_enabled !== false
  );
  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState(() => loadChatSessions(currentPage.name, publicMode, authSession));
  const [activeId, setActiveId] = useState(() => sessions[0].id);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const messagesRef = useRef(null);
  const followLatestRef = useRef(true);
  const scrollSessionRef = useRef(null);
  const panelId = 'bna-ai-quick-panel';

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0] || createNewSession(currentPage.name, publicMode, authSession);
  const identity = formatSessionIdentity(publicMode ? null : authSession);
  const quickPrompts = getRoleQuickPrompts(publicMode ? null : authSession);
  const studentPractice = !publicMode && identity.role==='student';

  useEffect(() => {
    const syncSettings = () => {
      setAiEnabled(getSiteSettingsSync().siteSettings?.ai_assistant_enabled !== false);
    };
    window.addEventListener(SETTINGS_EVENT, syncSettings);
    window.addEventListener('storage', syncSettings);
    return () => {
      window.removeEventListener(SETTINGS_EVENT, syncSettings);
      window.removeEventListener('storage', syncSettings);
    };
  }, []);

  useEffect(() => {
    saveChatSessions(sessions, publicMode, authSession);
  }, [sessions, publicMode, authSession]);

  function handleMessageScroll() {
    const thread = messagesRef.current;
    if (thread) followLatestRef.current = thread.scrollHeight - thread.clientHeight - thread.scrollTop <= 72;
  }

  useLayoutEffect(() => {
    const thread = messagesRef.current;
    if (!isOpen || !thread) return;
    if (scrollSessionRef.current !== activeSession.id) {
      scrollSessionRef.current = activeSession.id;
      followLatestRef.current = true;
    }
    if (followLatestRef.current) thread.scrollTop = thread.scrollHeight;
  }, [activeSession.id, activeSession.messages.length, isTyping, isOpen]);

  useEffect(() => {
    const thread = messagesRef.current;
    if (!isOpen || !thread || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (followLatestRef.current) thread.scrollTop = thread.scrollHeight;
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, [isOpen, aiEnabled]);

  if (!aiEnabled) return null;

  function handleDeleteChat() {
    const fresh = createNewSession(currentPage.name, publicMode, authSession);
    const remaining = sessions.filter((s) => s.id !== activeSession.id);
    const nextSessions = remaining.length > 0 ? remaining : [fresh];
    setSessions(nextSessions);
    setActiveId(nextSessions[0].id);
  }

  async function sendMessage(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || isTyping) return;

    followLatestRef.current = true;
    const currentSessionId = activeSession.id;
    const userMsg = { id: createMessageId('u'), role: 'user', text: trimmed };
    const updatedMessages = [...activeSession.messages, userMsg];

    setSessions((prev) =>
      prev.map((s) =>
        s.id === currentSessionId
          ? {
              ...s,
              title: s.title === 'New Chat' ? buildSessionTitle(trimmed) : s.title,
              pageName: currentPage.name,
              updatedAt: new Date().toISOString(),
              messages: updatedMessages,
            }
          : s
      )
    );
    setInput('');
    setIsTyping(true);

    try {
      const replyText = await requestBnaAiReply({
        pathname,
        messages: updatedMessages,
      });

      const aiMsg = { id: createMessageId('a'), role: 'assistant', text: replyText };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSessionId
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: [...updatedMessages, aiMsg],
              }
            : s
        )
      );
    } finally {
      setIsTyping(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="bna-ai-root">
      {isOpen && (
        <section
          id={panelId}
          className="bna-ai-panel"
          role="dialog"
          aria-label="BNA AI Assistant"
        >
          <header className="bna-ai-header">
            <div className="bna-ai-brand">
              <div className="bna-ai-nexus-mini" aria-hidden="true">
                <NexusAvatar isExcited={isTyping} size={46} />
                <span className="bna-ai-online-dot"></span>
              </div>
              <div>
                <div className="bna-ai-title-row">
                  <h4>BNA AI</h4>
                  <span className="bna-ai-model-tag" title="Active identity context">
                    {identity.shortBadge}
                  </span>
                </div>
                <p className="bna-ai-page-indicator">
                  <i className="fa-regular fa-compass" aria-hidden="true"></i>{' '}
                  {isTyping ? 'Thinking...' : currentPage.name}
                </p>
              </div>
            </div>

            <div className="bna-ai-header-actions">
              <Link
                to={studentPractice?"/account/student?tab=mentor":"/bna-ai"}
                className="bna-ai-icon-btn"
                title="Open full BNA AI Studio"
                aria-label="Open full BNA AI Studio"
                onClick={() => setIsOpen(false)}
              >
                <i className="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i>
              </Link>
              <button
                type="button"
                className="bna-ai-icon-btn is-danger"
                onClick={handleDeleteChat}
                title="Clear chat"
                aria-label="Clear chat"
              >
                <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                className="bna-ai-icon-btn"
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close BNA AI"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>
          </header>

          <div className="bna-ai-cta-strip">
            <span className="bna-ai-active-identity" title={identity.role === 'guest' ? undefined : identity.label}>
              {identity.role === 'guest'
                ? 'Admissions & programme guidance'
                : `Active: ${identity.label}`}
            </span>
            <Link to={publicMode ? '/enrollment' : studentPractice ? '/account/student?tab=mentor' : '/bna-ai'} className="bna-ai-cta-link" onClick={() => setIsOpen(false)}>
              {publicMode ? 'Apply to BNA' : studentPractice ? 'Open Mentor' : 'Open Studio'} <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>
          </div>

          {studentPractice?<div className="bna-ai-messages"><p className="bna-ai-line">Open your private learning mentor to ask questions, review concepts, or practise in your enrolled subjects.</p><Link to="/account/student?tab=mentor" className="bna-ai-cta-link" onClick={()=>setIsOpen(false)}>Open BNA AI Mentor →</Link><AcademicPractice key={activeSession.id+':'+authSession.token} session={authSession} compact/></div>:<>
          <div className="bna-ai-messages" ref={messagesRef} onScroll={handleMessageScroll}>
            {activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className={`bna-ai-msg-row ${msg.role === 'user' ? 'is-user' : 'is-ai'}`}
              >
                {msg.role === 'assistant' && (
                  <span className="bna-ai-mini-avatar" aria-hidden="true">
                    <span className="bna-nexus-dot-glyph">✦</span>
                  </span>
                )}
                <div className="bna-ai-bubble">
                  {msg.role === 'assistant' ? (
                    <BnaFormattedMessage text={msg.text} publicLinks={publicMode} />
                  ) : (
                    msg.text
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="bna-ai-msg-row is-ai">
                <span className="bna-ai-mini-avatar" aria-hidden="true">
                  <span className="bna-nexus-dot-glyph">✦</span>
                </span>
                <div className="bna-ai-bubble bna-ai-typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}

          </div>

          <div className="bna-ai-chips">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="bna-ai-chip"
                onClick={() => sendMessage(prompt)}
                disabled={isTyping}
              >
                {prompt}
              </button>
            ))}
          </div>

          <form className="bna-ai-composer" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask BNA about ${currentPage.name}...`}
              aria-label="Message BNA AI"
            />
            <button
              type="submit"
              className="bna-ai-send-btn"
              disabled={isTyping || !input.trim()}
              aria-label="Send message"
            >
              <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
            </button>
          </form></>}
        </section>
      )}

      <BnaNexusLauncher
        isOpen={isOpen}
        controlsId={panelId}
        subtitle={identity.launcherSubtitle}
        onClick={() => { if (!isOpen) followLatestRef.current = true; setIsOpen((prev) => !prev); }}
      />
    </div>
  );
}