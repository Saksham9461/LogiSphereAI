// ==============================================================================
// LogiSphere AI — Fleet AI Operations Assistant View
// Conversational Natural Language Querying backed by POST /api/ai/query
// ==============================================================================

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Send,
  RefreshCw,
  ExternalLink,
  MapPin,
  Layers,
  RotateCcw,
  Mic,
  MicOff,
  Radio,
  CircleAlert,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { aiService } from '../../services/aiService';
import type { FleetAiResponse } from '../../types';
import { CanonicalRole, normalizeRole } from '../../utils/rbac';

interface AiMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  response?: FleetAiResponse;
  timestamp: string;
  isError?: boolean;
  failedQuery?: string;
}

interface AIAssistantViewProps {
  onNavigate: (route: string) => void;
}

const MANAGER_PRIMARY_CHIPS = [
  '🚚 Show active vehicles',
  "🛣️ Today's trip summary",
  '📍 Track a vehicle',
  '⏱️ Driver attendance',
];

const MANAGER_MORE_CHIPS = [
  '🔧 Upcoming maintenance',
  '⛽ Fuel & expenses',
  '📊 Driver performance',
  '🚨 Fleet alerts',
  '🛣️ Route intelligence',
  '📋 Ask about a trip',
];

const DISPATCHER_PRIMARY_CHIPS = [
  '🚚 Show active vehicles',
  "🛣️ Today's trip summary",
  '📍 Track a vehicle',
  '🛣️ Route intelligence',
];

const DISPATCHER_MORE_CHIPS = [
  '📋 Ask about a trip',
  '🚨 Fleet alerts',
  '⏱️ Driver status',
  '🗺️ Delayed trips',
];

const SAFETY_OFFICER_PRIMARY_CHIPS = [
  '🚨 Fleet alerts',
  '⏱️ Driver attendance',
  '🔧 Upcoming maintenance',
  '📊 Safety score audit',
];

const SAFETY_OFFICER_MORE_CHIPS = [
  '📍 Track a vehicle',
  '⚠️ Unresolved SOS alerts',
  '📋 Trip incident reports',
  '🚚 Vehicle inspection status',
];

const FINANCE_PRIMARY_CHIPS = [
  '⛽ Fuel & expenses',
  '📊 Fleet monthly revenue',
  '🔧 Maintenance forecast',
  '🚚 Costliest vehicles',
];

const FINANCE_MORE_CHIPS = [
  '⛽ Fuel anomaly report',
  '📋 Trip expense audits',
  '🌱 Carbon intelligence',
  '📊 Financial KPI summary',
];

const DRIVER_PRIMARY_CHIPS = [
  '🛣️ My current trip',
  '📋 My assigned trips',
  '⏱️ My attendance',
  '🚛 My vehicle details',
];

const DRIVER_MORE_CHIPS = [
  '📜 My trip history',
  '⚠️ Report an issue',
];

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const canonicalRole = normalizeRole(user?.role);
  const isDriver = canonicalRole === CanonicalRole.DRIVER;

  const { primaryChips, moreChips } = useMemo(() => {
    switch (canonicalRole) {
      case CanonicalRole.DRIVER:
        return { primaryChips: DRIVER_PRIMARY_CHIPS, moreChips: DRIVER_MORE_CHIPS };
      case CanonicalRole.DISPATCHER:
        return { primaryChips: DISPATCHER_PRIMARY_CHIPS, moreChips: DISPATCHER_MORE_CHIPS };
      case CanonicalRole.SAFETY_OFFICER:
        return { primaryChips: SAFETY_OFFICER_PRIMARY_CHIPS, moreChips: SAFETY_OFFICER_MORE_CHIPS };
      case CanonicalRole.FINANCE:
        return { primaryChips: FINANCE_PRIMARY_CHIPS, moreChips: FINANCE_MORE_CHIPS };
      case CanonicalRole.MANAGER:
      default:
        return { primaryChips: MANAGER_PRIMARY_CHIPS, moreChips: MANAGER_MORE_CHIPS };
    }
  }, [canonicalRole]);

  const buildWelcomeMessage = (): AiMessageItem => ({
    id: 'welcome',
    sender: 'assistant',
    text: isDriver
      ? "Hello! I am your LogiSphere Fleet Assistant. You can ask me about your assigned trips, your current vehicle, or your today's attendance status."
      : 'Welcome to the LogiSphere AI Operations Console. Ask me any natural-language question regarding active dispatches, live GPS tracking, vehicle maintenance, or driver shifts.',
    timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }),
  });

  const [messages, setMessages] = useState<AiMessageItem[]>(() => [buildWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAllActions, setShowAllActions] = useState(false);
  const [lastContext, setLastContext] = useState<any>(undefined);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showVoiceNotice = (msg: string, durationMs = 4000) => {
    setVoiceNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (durationMs > 0) {
      noticeTimerRef.current = setTimeout(() => setVoiceNotice(null), durationMs);
    }
  };

  const handleMicPress = () => {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      setVoiceNotice(null);
      return;
    }

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionCtor) {
      showVoiceNotice('Voice input is not supported in this browser. Please type your question.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        showVoiceNotice('Listening... Speak your fleet question now.', 0);
      };

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
        }
        setVoiceNotice(null);
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        const errCode = event?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          showVoiceNotice('Microphone permission denied. Please allow access or type your query.');
        } else if (errCode === 'no-speech') {
          showVoiceNotice('No speech detected. Tap the microphone and try again.');
        } else {
          showVoiceNotice('Voice recognition unavailable. Please type your question.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      showVoiceNotice('Unable to start voice recognition. Please type your question.');
    }
  };

  const handleSend = async (queryText?: string) => {
    const q = (queryText || input).trim();
    if (!q || loading) return;

    setInput('');
    setVoiceNotice(null);
    const userMsg: AiMessageItem = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await aiService.queryFleetAi(q, lastContext);
      if (res.context) {
        setLastContext(res.context);
      }

      const botMsg: AiMessageItem = {
        id: `b-${Date.now()}`,
        sender: 'assistant',
        text: res.message || 'Analysis complete.',
        response: res,
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      const errorMsg: AiMessageItem = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        text: err?.response?.data?.message || err?.message || 'Unable to analyze fleet intelligence. Please check your connection and retry.',
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }),
        isError: true,
        failedQuery: q,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleResetThread = () => {
    setMessages([buildWelcomeMessage()]);
    setLastContext(undefined);
    setInput('');
    setVoiceNotice(null);
  };

  const handleActionClick = (act: NonNullable<FleetAiResponse['actions']>[number]) => {
    if (act.actionType === 'track_vehicle') {
      onNavigate('tracking');
    } else if (act.actionType === 'query' && act.payload?.query) {
      handleSend(act.payload.query);
    } else if (act.actionType === 'navigate') {
      const screen = act.payload?.screen;
      if (screen === 'TripDispatcher') onNavigate('trips');
      else if (screen === 'AttendanceReport') onNavigate('attendance');
      else if (screen === 'Maintenance') onNavigate('maintenance');
      else if (screen === 'Chat') onNavigate('chat');
      else if (screen === 'LiveTracking') onNavigate('tracking');
      else if (screen === 'Vehicles') onNavigate('vehicles');
      else if (screen === 'Drivers') onNavigate('drivers');
      else if (screen === 'FuelExpenses') onNavigate('fuel-expenses');
      else if (screen === 'Carbon') onNavigate('carbon');
      else if (screen === 'Alerts') onNavigate('alerts');
      else if (screen === 'Dashboard') onNavigate('dashboard');
    }
  };

  const visibleSuggestions = showAllActions ? [...primaryChips, ...moreChips] : primaryChips;

  return (
    <div>
      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            AI Assistant
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            AI-powered operations conversational intelligence with full tenancy context.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleResetThread}
              className="btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.75rem',
                fontSize: '0.78rem',
                borderRadius: 999,
              }}
            >
              <RotateCcw size={13} />
              <span>New Thread</span>
            </button>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: '#FEF3C7',
              border: '1px solid #FDE68A',
              color: '#B45309',
              padding: '0.35rem 0.75rem',
              borderRadius: 999,
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
            <span>Intelligence Online</span>
          </div>
        </div>
      </div>

      {/* Main Chat Canvas */}
      <div
        className="app-card ai-chat-canvas"
        style={{
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: 'calc(100vh - 220px)',
          minHeight: 500,
          overflow: 'hidden',
        }}
      >
        {/* Messages Stream */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {messages.map((m) => {
            const isUser = m.sender === 'user';
            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: isUser ? 'flex-end' : 'flex-start',
                }}
              >
                <div style={{ display: 'flex', gap: '0.75rem', maxWidth: '85%' }}>
                  {!isUser && (
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        background: '#FEF3C7',
                        color: '#B45309',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      <Sparkles size={16} />
                    </div>
                  )}

                  <div
                    style={{
                      background: isUser ? '#F59E0B' : '#F9FAFB',
                      color: isUser ? '#FFFFFF' : '#111827',
                      border: isUser ? 'none' : '1px solid #E5E7EB',
                      borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      padding: '0.85rem 1.15rem',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                    }}
                  >
                    <div style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>{m.text}</div>

                    {/* AI Metric Highlights */}
                    {m.response?.metrics && Object.keys(m.response.metrics).length > 0 && (
                      <div
                        style={{
                          marginTop: '0.75rem',
                          paddingTop: '0.75rem',
                          borderTop: '1px solid #E5E7EB',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                          gap: '0.5rem',
                        }}
                      >
                        {Object.entries(m.response.metrics).map(([k, v]) => (
                          <div key={k} style={{ background: '#FFFFFF', padding: '0.45rem 0.65rem', borderRadius: 6, border: '1px solid #E5E7EB' }}>
                            <div style={{ fontSize: '0.68rem', color: '#6B7280', textTransform: 'uppercase', fontWeight: 700 }}>{k}</div>
                            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', marginTop: 2 }}>{v}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* AI Response Items (Cards) */}
                    {m.response?.items && m.response.items.length > 0 && (
                      <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {m.response.items.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              background: '#FFFFFF',
                              padding: '0.65rem 0.85rem',
                              borderRadius: 8,
                              border: '1px solid #E5E7EB',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.75rem',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#111827' }}>
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                            {item.badge && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  background: item.badgeColor ? `${item.badgeColor}20` : '#FEF3C7',
                                  color: item.badgeColor || '#B45309',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '0.2rem 0.55rem',
                                  borderRadius: 999,
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                }}
                              >
                                <span
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    background: item.badgeColor || '#F59E0B',
                                  }}
                                />
                                {item.badge}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* AI Response Action Buttons */}
                    {m.response?.actions && m.response.actions.length > 0 && (
                      <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {m.response.actions.map((act, i) => {
                          const isPrimary = act.actionType === 'track_vehicle';
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleActionClick(act)}
                              className={isPrimary ? 'btn-primary' : 'btn-secondary'}
                              style={{
                                padding: '0.35rem 0.75rem',
                                fontSize: '0.78rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                ...(isPrimary ? {} : { background: '#FFFFFF' }),
                              }}
                            >
                              {isPrimary ? <MapPin size={12} /> : <Layers size={12} />}
                              <span>{act.label}</span>
                              <ExternalLink size={11} />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Error Retry */}
                    {m.isError && m.failedQuery && (
                      <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <CircleAlert size={14} color="#EF4444" />
                        <button
                          type="button"
                          onClick={() => handleSend(m.failedQuery)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            background: 'transparent',
                            border: 'none',
                            color: '#D97706',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <RotateCcw size={12} />
                          <span>Retry query</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: '0.68rem', color: '#9CA3AF', marginTop: 4, marginInline: '2.5rem' }}>
                  {m.timestamp}
                </div>
              </div>
            );
          })}

          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#6B7280', fontSize: '0.85rem' }}>
              <RefreshCw size={16} className="animate-spin" />
              <span>Querying real-time fleet data...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion Chips */}
        <div style={{ padding: '0.55rem 1.25rem', borderTop: '1px solid #F3F4F6', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', background: '#FAFAFA' }}>
          {visibleSuggestions.map((sug, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSend(sug)}
              disabled={loading}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E5E7EB',
                borderRadius: 999,
                padding: '0.3rem 0.75rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#374151',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {sug}
            </button>
          ))}

          {moreChips.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllActions((prev) => !prev)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#D97706',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0.25rem 0.4rem',
                whiteSpace: 'nowrap',
              }}
            >
              {showAllActions ? 'Show fewer' : `+ More actions (${moreChips.length})`}
            </button>
          )}
        </div>

        {/* Voice Notice Banner */}
        {voiceNotice && (
          <div
            style={{
              padding: '0.45rem 1.25rem',
              background: '#FFFBEB',
              borderTop: '1px solid #FDE68A',
              color: '#92400E',
              fontSize: '0.78rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Radio size={13} color="#D97706" />
            <span>{voiceNotice}</span>
          </div>
        )}

        {/* Input Bar */}
        <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid #E5E7EB', display: 'flex', gap: '0.6rem', alignItems: 'center', background: '#FFFFFF' }}>
          <input
            type="text"
            placeholder={
              isDriver
                ? 'Ask about your trip, vehicle, or attendance...'
                : 'Ask about vehicles, trips, maintenance...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            style={{
              flex: 1,
              padding: '0.65rem 0.85rem',
              borderRadius: 8,
              border: '1px solid #D1D5DB',
              fontSize: '0.875rem',
              outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={handleMicPress}
            title={isListening ? 'Stop voice input' : 'Voice input'}
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              border: `1px solid ${isListening ? '#F59E0B' : '#D1D5DB'}`,
              background: isListening ? '#FEF3C7' : '#F9FAFB',
              color: isListening ? '#D97706' : '#4B5563',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {isListening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="btn-primary"
            style={{ padding: '0.65rem 1.25rem' }}
          >
            <Send size={15} />
            <span>Ask AI</span>
          </button>
        </form>
      </div>
    </div>
  );
};
