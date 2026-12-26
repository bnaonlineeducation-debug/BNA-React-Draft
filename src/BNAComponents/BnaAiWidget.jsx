import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import BnaFormattedMessage from './BnaFormattedMessage';
import { getActiveSession } from '../utils/authSession';
import { getSiteSettingsSync, SETTINGS_EVENT } from '../utils/bnaApi';
import {
  getPageMeta,
  loadChatSessions,
  saveChatSessions,
  createNewSession,
  buildSessionTitle,
  requestBnaAiReply,
  formatSessionIdentity,
  getRoleQuickPrompts,
  createMessageId,
} from '../utils/bnaAiClient';

export default function BnaAiWidget({ pathname = '/' }) {
  const currentPage = getPageMeta(pathname);
  const [aiEnabled, setAiEnabled] = useState(
    () => getSiteSettingsSync().siteSettings?.ai_assistant_enabled !== false
  );
  const [authSession, setAuthSession] = useState(() => getActiveSession());

  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState(() => loadChatSessions(currentPage.name));
  const [activeId, setActiveId] = useState(() => loadChatSessions(currentPage.name)[0].id);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const listEndRef = useRef(null);

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0] || createNewSession(currentPage.name);
  const identity = formatSessionIdentity(authSession);
  const quickPrompts = getRoleQuickPrompts(authSession);

  useEffect(() => {
    const syncSettings = () => {
      setAiEnabled(getSiteSettingsSync().siteSettings?.ai_assistant_enabled !== false);
      setAuthSession(getActiveSession());
    };
    window.addEventListener(SETTINGS_EVENT, syncSettings);
    window.addEventListener('storage', syncSettings);
    return () => {
      window.removeEventListener(SETTINGS_EVENT, syncSettings);
      window.removeEventListener('storage', syncSettings);
    };
  }, []);

  useEffect(() => {
    saveChatSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession.messages, isTyping, isOpen]);

  if (!aiEnabled) return null;

  function handleDeleteChat() {
    const fresh = createNewSession(currentPage.name);
    const remaining = sessions.filter((s) => s.id !== activeSession.id);
    const nextSessions = remaining.length > 0 ? remaining : [fresh];
    setSessions(nextSessions);
    setActiveId(nextSessions[0].id);
  }

  async function sendMessage(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || isTyping) return;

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
        <section className="bna-ai-panel" aria-label="BNA AI Assistant">
          <header className="bna-ai-header">
            <div className="bna-ai-brand">
              <div className="bna-ai-avatar" aria-hidden="true">
                <img className="bna-ai-logo" src="/assets/optimized/logo.webp" alt="BNA Logo" />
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
                  <i className="fa-regular fa-compass" aria-hidden="true"></i> {currentPage.name}
                </p>
              </div>
            </div>

            <div className="bna-ai-header-actions">
              <Link
                to="/bna-ai"
                className="bna-ai-icon-btn"
                title="Open full AI workspace"
                aria-label="Open full AI workspace"
                onClick={() => setIsOpen(false)}
              >
                <i className="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i>
              </Link>
              <button
                type="button"
                className="bna-ai-icon-btn is-danger"
                onClick={handleDeleteChat}
                title="Delete chat"
                aria-label="Delete chat"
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

          {/* CTA Strip to /bna-ai */}
          <div className="bna-ai-cta-strip">
            <span>
              {identity.role === 'guest'
                ? 'Sign in for ID & role-aware help'
                : `Active: ${identity.label}`}
            </span>
            <Link to="/bna-ai" className="bna-ai-cta-link" onClick={() => setIsOpen(false)}>
              Open Studio <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </Link>
          </div>

          <div className="bna-ai-messages">
            {activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className={`bna-ai-msg-row ${msg.role === 'user' ? 'is-user' : 'is-ai'}`}
              >
                {msg.role === 'assistant' && (
                  <span className="bna-ai-mini-avatar" aria-hidden="true">
                    <i className="fa-solid fa-wand-magic-sparkles"></i>
                  </span>
                )}
                <div className="bna-ai-bubble">
                  {msg.role === 'assistant' ? (
                    <BnaFormattedMessage text={msg.text} />
                  ) : (
                    msg.text
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="bna-ai-msg-row is-ai">
                <span className="bna-ai-mini-avatar" aria-hidden="true">
                  <i className="fa-solid fa-wand-magic-sparkles"></i>
                </span>
                <div className="bna-ai-bubble bna-ai-typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}
            <div ref={listEndRef} />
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
              placeholder={`Ask about ${currentPage.name}...`}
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
          </form>
        </section>
      )}

      <button
        type="button"
        className={`bna-ai-fab ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close BNA AI' : 'Open BNA AI'}
      >
        <span className="bna-ai-fab-ring" aria-hidden="true"></span>
        <span className="bna-ai-fab-icon" aria-hidden="true">
          <i className={`fa-solid ${isOpen ? 'fa-chevron-down' : 'fa-wand-magic-sparkles'}`}></i>
        </span>
        <span className="bna-ai-fab-text">
          <strong>BNA AI</strong>
          <small>{identity.role === 'guest' ? 'Ask Academy AI' : identity.label}</small>
        </span>
      </button>
    </div>
  );
}