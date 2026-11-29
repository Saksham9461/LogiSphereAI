// ==============================================================================
// LogiSphere AI — Real-time Team Communications (Internal Chat)
// Direct messaging, user roster, unread counters, typing, and WebSocket stream
// Backed by /api/chat and /ws/chat
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Search,
  CheckCheck,
  Check,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { chatService } from '../../services/chatService';
import type { ChatUser, ChatMessage, ConversationSummary } from '../../types';
import { FullScreenLoader } from '../../components/Loader';

export const ChatView: React.FC = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typingStates, setTypingStates] = useState<Record<string, boolean>>({});

  // Scoped container ref to prevent whole-page scrolling
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const selectedUserRef = useRef<ChatUser | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  // Auto-scroll ONLY the chat messages container (never scrolls the browser window)
  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, typingStates, activeConversationId]);

  // Initial load & WebSocket subscription
  useEffect(() => {
    const initChat = async () => {
      setLoading(true);
      try {
        const [uList, cList] = await Promise.all([
          chatService.getUsers(),
          chatService.getConversations(),
        ]);
        const currentId = user?.id || user?.userId;
        const otherUsers = uList.filter((u) => u.id !== currentId);
        setUsers(otherUsers);
        setConversations(cList);

        setOnlineUserIds((prev) => {
          const next = new Set(prev);
          otherUsers.forEach((u) => {
            if (u.isOnline) next.add(u.id);
          });
          return next;
        });

        if (otherUsers.length > 0 && !selectedUserRef.current) {
          handleSelectUser(otherUsers[0], cList);
        }
      } catch (err) {
        console.error('Failed to init chat', err);
      } finally {
        setLoading(false);
      }
    };

    initChat();

    const cleanupWs = chatService.connectChatWs({
      onConnected: () => setWsConnected(true),
      onDisconnected: () => setWsConnected(false),
      onAuthSuccess: (data) => {
        if (Array.isArray(data?.onlineUsers)) {
          setOnlineUserIds(new Set(data.onlineUsers.map(String)));
        }
      },
      onUserStatus: (data) => {
        if (!data?.userId) return;
        const uid = String(data.userId);
        setOnlineUserIds((prev) => {
          const next = new Set(prev);
          if (data.status === 'ONLINE') next.add(uid);
          else next.delete(uid);
          return next;
        });
      },
      onTyping: (data) => {
        if (!data?.conversationId) return;
        setTypingStates((prev) => ({
          ...prev,
          [String(data.conversationId)]: Boolean(data.isTyping),
        }));
      },
      onDelivered: (data) => {
        if (!data?.messageId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId
              ? { ...m, status: m.status === 'READ' ? 'READ' : 'DELIVERED', deliveredAt: data.deliveredAt || m.deliveredAt }
              : m
          )
        );
      },
      onRead: (data) => {
        if (!data?.conversationId) return;
        if (activeConversationIdRef.current === data.conversationId) {
          setMessages((prev) =>
            prev.map((m) =>
              !data.messageIds || data.messageIds.length === 0 || data.messageIds.includes(m.id)
                ? { ...m, status: 'READ', readAt: data.readAt || m.readAt || new Date().toISOString() }
                : m
            )
          );
        }
        setConversations((prev) =>
          prev.map((c) => (c.id === data.conversationId ? { ...c, unreadCount: 0 } : c))
        );
      },
      onMessageReceived: (msg) => {
        const currentId = user?.id || user?.userId;
        const isMe = msg.senderId === currentId;
        const isCurrentOpen = activeConversationIdRef.current === msg.conversationId;

        if (isCurrentOpen) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          if (!isMe && msg.conversationId) {
            chatService.markRead(msg.conversationId);
          }
        }

        setConversations((prev) => {
          const idx = prev.findIndex((c) => c.id === msg.conversationId);
          if (idx === -1) return prev;
          const target = prev[idx];
          const updated: ConversationSummary = {
            ...target,
            lastMessage: {
              id: msg.id,
              message: msg.message,
              senderId: msg.senderId,
              receiverId: msg.receiverId,
              createdAt: msg.createdAt,
            },
            unreadCount: isCurrentOpen || isMe ? 0 : (target.unreadCount || 0) + 1,
            updatedAt: msg.createdAt,
          };
          return [updated, ...prev.filter((_, i) => i !== idx)];
        });
      },
    });

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (cleanupWs) cleanupWs();
    };
  }, []);

  const handleSelectUser = async (targetUser: ChatUser, convList = conversations) => {
    setSelectedUser(targetUser);
    try {
      const existingConv = convList.find((c) => c.participant?.id === targetUser.id);
      let convId = existingConv?.id;

      if (!convId) {
        convId = await chatService.getOrCreateConversation(targetUser.id);
      }

      if (convId) {
        setActiveConversationId(convId);
        // Optimistically clear unread badge
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
        const msgList = await chatService.getMessages(convId);
        setMessages(msgList);
        await chatService.markRead(convId);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      console.error('Failed to load conversation', err);
    }
  };

  const handleInputChange = (val: string) => {
    setInputMessage(val);
    if (activeConversationId && selectedUser) {
      chatService.sendTypingIndicator(activeConversationId, selectedUser.id, true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        if (activeConversationIdRef.current && selectedUserRef.current) {
          chatService.sendTypingIndicator(activeConversationIdRef.current, selectedUserRef.current.id, false);
        }
      }, 2000);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || !selectedUser || sending) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (activeConversationId) {
      chatService.sendTypingIndicator(activeConversationId, selectedUser.id, false);
    }

    const text = inputMessage.trim();
    setInputMessage('');
    setSending(true);

    const tempId = `temp-${Date.now()}`;
    const currentId = user?.id || user?.userId || '';
    const optimisticMsg: ChatMessage = {
      id: tempId,
      conversationId: activeConversationId || 'temp',
      senderId: currentId,
      receiverId: selectedUser.id,
      message: text,
      createdAt: new Date().toISOString(),
      status: 'SENT',
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const sentMsg = await chatService.sendMessage(
        activeConversationId || selectedUser.id,
        text,
        selectedUser.id
      );

      if (sentMsg) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? sentMsg : m))
        );
        if (!activeConversationId && sentMsg.conversationId) {
          setActiveConversationId(sentMsg.conversationId);
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === (sentMsg.conversationId || activeConversationId)
              ? {
                  ...c,
                  lastMessage: {
                    id: sentMsg.id,
                    message: sentMsg.message,
                    senderId: sentMsg.senderId,
                    receiverId: sentMsg.receiverId,
                    createdAt: sentMsg.createdAt,
                  },
                  updatedAt: sentMsg.createdAt,
                }
              : c
          )
        );
      }
    } catch (err) {
      console.error('Failed to send message', err);
    } finally {
      setSending(false);
    }
  };

  const filteredUsers = users.filter((u) =>
    (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.role || '').toLowerCase().includes(search.toLowerCase())
  );

  const isSelectedOnline = selectedUser
    ? onlineUserIds.has(selectedUser.id) || Boolean(selectedUser.isOnline)
    : false;
  const isSelectedTyping = activeConversationId ? Boolean(typingStates[activeConversationId]) : false;

  const renderDeliveryStatus = (status: ChatMessage['status']) => {
    if (status === 'READ') {
      return <CheckCheck size={13} color="#F59E0B" />;
    }
    if (status === 'DELIVERED') {
      return <CheckCheck size={13} color="#9CA3AF" />;
    }
    return <Check size={13} color="#9CA3AF" />;
  };

  return (
    <div>
      {/* Full-Screen Loader matching App/ while data is loading */}
      <FullScreenLoader
        show={loading}
        text="Connecting Fleet Team Directory..."
        subtext="Syncing colleague roster and active direct messages..."
      />

      {/* Top Action Header */}
      <div className="chat-header-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Chat
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Real-time team messaging • Messages auto-expire after 24 hours.
          </p>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: wsConnected ? '#D1FAE5' : '#FEF3C7',
            color: wsConnected ? '#065F46' : '#B45309',
            padding: '0.35rem 0.85rem',
            borderRadius: 999,
            fontSize: '0.75rem',
            fontWeight: 800,
            letterSpacing: '0.04em',
            border: `1px solid ${wsConnected ? '#A7F3D0' : '#FDE68A'}`,
          }}
        >
          <Radio size={14} className={wsConnected ? 'animate-pulse' : ''} />
          <span>{wsConnected ? 'LIVE' : 'CONNECTING'}</span>
        </div>
      </div>

      {/* Main Split Chat Layout */}
      <div
        className="app-card chat-two-col-grid"
        style={{
          padding: 0,
          height: 'calc(100vh - 220px)',
          minHeight: 520,
          maxHeight: 'calc(100vh - 180px)',
          overflow: 'hidden',
          borderRadius: 12,
          border: '1px solid #E5E7EB',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        }}
      >
        {/* Left Column: Team Directory */}
        <div
          className="chat-roster-column"
          style={{
            borderRight: '1px solid #E5E7EB',
            display: 'flex',
            flexDirection: 'column',
            background: '#F9FAFB',
            minWidth: 0,
            height: '100%',
            overflow: 'hidden',
          }}
        >
          {/* Search Directory */}
          <div
            className="chat-roster-search"
            style={{
              padding: '0.75rem 1rem',
              borderBottom: '1px solid #E5E7EB',
              background: '#FFFFFF',
              height: 60,
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0,
            }}
          >
            <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
              <Search size={15} color="#9CA3AF" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search staff & drivers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '0 0.65rem 0 2rem',
                  borderRadius: 8,
                  border: '1px solid #D1D5DB',
                  fontSize: '0.82rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#FFFFFF',
                }}
              />
            </div>
          </div>

          {/* User List */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {filteredUsers.length > 0 ? (
              filteredUsers.map((u) => {
                const isSelected = u.id === selectedUser?.id;
                const conv = conversations.find((c) => c.participant?.id === u.id);
                const unreadCount = conv?.unreadCount || 0;
                const isOnline = onlineUserIds.has(u.id) || Boolean(u.isOnline);
                const lastTime = conv?.lastMessage?.createdAt
                  ? new Date(conv.lastMessage.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
                  : null;

                return (
                  <div
                    key={u.id}
                    onClick={() => handleSelectUser(u)}
                    style={{
                      padding: '0.85rem 1rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      cursor: 'pointer',
                      background: isSelected ? '#FEF3C7' : 'transparent',
                      borderBottom: '1px solid #F3F4F6',
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          background: isSelected ? '#F59E0B' : '#E5E7EB',
                          color: isSelected ? '#FFFFFF' : '#374151',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                        }}
                      >
                        {u.name ? u.name.slice(0, 2).toUpperCase() : 'US'}
                      </div>
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          right: 0,
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: isOnline ? '#10B981' : '#9CA3AF',
                          border: '2px solid #FFFFFF',
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: isSelected ? '#92400E' : '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {u.name}
                        </div>
                        {lastTime && (
                          <span style={{ fontSize: '0.68rem', color: '#9CA3AF', flexShrink: 0 }}>
                            {lastTime}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginTop: 2 }}>
                        <div style={{ fontSize: '0.74rem', color: isSelected ? '#B45309' : '#6B7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {conv?.lastMessage?.message || u.role?.replace(/ROLE_/g, '').replace(/_/g, ' ').toLowerCase()}
                        </div>
                        {unreadCount > 0 && (
                          <span
                            style={{
                              background: '#F59E0B',
                              color: '#FFFFFF',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              borderRadius: 999,
                              padding: '0.1rem 0.45rem',
                              minWidth: 18,
                              textAlign: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#6B7280', fontSize: '0.8rem' }}>
                {loading ? 'Loading team directory...' : 'No colleagues found.'}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Chat History & Input */}
        {selectedUser ? (
          <div
            className="chat-conversation-column"
            style={{
              display: 'flex',
              flexDirection: 'column',
              background: '#FFFFFF',
              minWidth: 0,
              height: '100%',
              overflow: 'hidden',
            }}
          >
            {/* Conversation Header */}
            <div
              className="chat-conv-header"
              style={{
                height: 60,
                boxSizing: 'border-box',
                padding: '0 1.25rem',
                borderBottom: '1px solid #E5E7EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      background: '#FEF3C7',
                      border: '1px solid #FDE68A',
                      color: '#B45309',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                    }}
                  >
                    {selectedUser.name ? selectedUser.name.slice(0, 2).toUpperCase() : 'US'}
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: 0,
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: isSelectedOnline ? '#10B981' : '#9CA3AF',
                      border: '2px solid #FFFFFF',
                    }}
                  />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#111827', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {selectedUser.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: isSelectedTyping ? '#D97706' : isSelectedOnline ? '#059669' : '#6B7280', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: isSelectedOnline ? '#10B981' : '#9CA3AF' }} />
                    <span>
                      {isSelectedTyping
                        ? 'typing...'
                        : isSelectedOnline
                          ? 'Online'
                          : 'Offline • 24h Message Policy Active'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Message Thread Scroll Area */}
            <div
              ref={messagesContainerRef}
              className="chat-conv-thread"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
              }}
            >
              {messages.length > 0 ? (
                messages.map((m) => {
                  const currentId = user?.id || user?.userId;
                  const isMine = m.senderId === currentId;

                  return (
                    <div
                      key={m.id || m.tempId}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isMine ? 'flex-end' : 'flex-start',
                      }}
                    >
                      {!isMine && (
                        <span style={{ fontSize: '0.7rem', color: '#6B7280', fontWeight: 600, marginBottom: 3, marginLeft: 4 }}>
                          {selectedUser.name}
                        </span>
                      )}
                      <div
                        style={{
                          maxWidth: '72%',
                          padding: '0.65rem 0.95rem',
                          borderRadius: isMine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                          background: isMine ? '#F59E0B' : '#F3F4F6',
                          color: isMine ? '#FFFFFF' : '#111827',
                          border: isMine ? 'none' : '1px solid #E5E7EB',
                          fontSize: '0.875rem',
                          lineHeight: 1.45,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                        }}
                      >
                        {m.message}
                      </div>

                      <div style={{ fontSize: '0.68rem', color: '#9CA3AF', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4, marginInline: 4 }}>
                        <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
                        {isMine && renderDeliveryStatus(m.status)}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', margin: 'auto', color: '#9CA3AF', fontSize: '0.85rem' }}>
                  No messages yet. Send a direct dispatch message to begin conversation.
                </div>
              )}
            </div>

            {/* Typing Indicator Bar */}
            {isSelectedTyping && (
              <div style={{ padding: '0.35rem 1.25rem', fontSize: '0.75rem', color: '#D97706', fontStyle: 'italic', background: '#FFFBEB', borderTop: '1px solid #FEF3C7' }}>
                {selectedUser.name} is typing...
              </div>
            )}

            {/* Input Bar — Pinned with flexShrink: 0 and boxSizing */}
            <form
              onSubmit={handleSendMessage}
              className="chat-conv-form"
              style={{
                padding: '0.75rem 1.25rem',
                borderTop: '1px solid #E5E7EB',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                background: '#FFFFFF',
                flexShrink: 0,
                boxSizing: 'border-box',
              }}
            >
              <input
                type="text"
                placeholder={`Type a message to ${selectedUser.name}...`}
                value={inputMessage}
                onChange={(e) => handleInputChange(e.target.value)}
                style={{
                  flex: 1,
                  height: 42,
                  padding: '0 0.85rem',
                  borderRadius: 8,
                  border: '1px solid #D1D5DB',
                  fontSize: '0.875rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#FFFFFF',
                }}
              />
              <button
                type="submit"
                disabled={!inputMessage.trim() || sending}
                className="btn-primary"
                style={{
                  padding: '0 1.25rem',
                  height: 42,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  flexShrink: 0,
                }}
              >
                <Send size={15} />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="chat-conversation-column" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B7280', fontSize: '0.875rem', padding: '2rem' }}>
            Select a team member to open chat.
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatView;
