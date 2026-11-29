// ==============================================================================
// LogiSphere AI Demo — Real-time Team Communications (Chat Screen)
// 100% Symmetrical with web/src/pages/app/ChatView.tsx in UI, theme, and layout
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Search,
  CheckCheck,
  Check,
  Radio,
} from 'lucide-react';
import { MOCK_CHAT_USERS, MOCK_CHAT_MESSAGES, DEMO_USER } from '../data/chat.mock';
import type { ChatUser, ChatMessage } from '../../../types';
import { notificationStore } from '../../../stores/notificationStore';

export const DemoChatScreen: React.FC = () => {
  const [users] = useState<ChatUser[]>(() => [...MOCK_CHAT_USERS]);
  const [selectedUser, setSelectedUser] = useState<ChatUser>(users[0]);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [...MOCK_CHAT_MESSAGES]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({
    'drv-marcus': 1,
  });
  const [typingUserIds, setTypingUserIds] = useState<Record<string, boolean>>({});
  const [inputMessage, setInputMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const selectedUserIdRef = useRef<string>(users[0].id);

  useEffect(() => {
    selectedUserIdRef.current = selectedUser.id;
  }, [selectedUser]);

  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, selectedUser, typingUserIds]);

  const handleSelectUser = (u: ChatUser) => {
    setSelectedUser(u);
    setUnreadCounts((prev) => {
      if (!prev[u.id]) return prev;
      return { ...prev, [u.id]: 0 };
    });
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || !selectedUser || sending) return;

    const targetUser = selectedUser;
    const text = inputMessage.trim();
    setInputMessage('');
    setSending(true);

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      conversationId: `conv-${targetUser.id}`,
      senderId: DEMO_USER.id,
      receiverId: targetUser.id,
      message: text,
      createdAt: new Date().toISOString(),
      status: 'SENT',
    };

    setMessages((prev) => [...prev, newMsg]);

    // Simulate immediate sent status, then delivered
    setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === newMsg.id ? { ...m, status: 'DELIVERED' } : m))
      );
      setSending(false);
    }, 400);

    // Simulate typing indicator before reply
    setTimeout(() => {
      setTypingUserIds((prev) => ({ ...prev, [targetUser.id]: true }));
    }, 700);

    // Realistic driver reply after 2.2 seconds
    setTimeout(() => {
      setTypingUserIds((prev) => ({ ...prev, [targetUser.id]: false }));
      setMessages((prev) =>
        prev.map((m) => (m.id === newMsg.id ? { ...m, status: 'READ' } : m))
      );

      const replyMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        conversationId: `conv-${targetUser.id}`,
        senderId: targetUser.id,
        receiverId: DEMO_USER.id,
        message: 'Understood, copy that. Continuing route.',
        createdAt: new Date().toISOString(),
        status: 'READ',
      };
      setMessages((prev) => [...prev, replyMsg]);

      if (selectedUserIdRef.current !== targetUser.id) {
        setUnreadCounts((prev) => ({
          ...prev,
          [targetUser.id]: (prev[targetUser.id] || 0) + 1,
        }));
      }

      notificationStore.pushNotification({
        type: 'CHAT',
        title: 'Team Dispatch Message',
        senderName: targetUser.name,
        message: replyMsg.message,
        routeTarget: 'chat',
      });
    }, 2200);
  };

  const filteredUsers = users.filter((u) =>
    (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.role || '').toLowerCase().includes(search.toLowerCase())
  );

  const activeMessages = messages.filter(
    (m) =>
      (m.senderId === selectedUser.id && m.receiverId === DEMO_USER.id) ||
      (m.senderId === DEMO_USER.id && m.receiverId === selectedUser.id)
  );

  const isSelectedTyping = Boolean(typingUserIds[selectedUser.id]);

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
      {/* Top Action Header */}
      <div
        className="chat-header-bar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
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
            background: '#D1FAE5',
            color: '#065F46',
            padding: '0.35rem 0.85rem',
            borderRadius: 999,
            fontSize: '0.75rem',
            fontWeight: 800,
            letterSpacing: '0.04em',
            border: '1px solid #A7F3D0',
          }}
        >
          <Radio size={14} className="animate-pulse" />
          <span>LIVE</span>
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
                const unreadCount = unreadCounts[u.id] || 0;
                const userMsgs = messages.filter(
                  (m) =>
                    (m.senderId === u.id && m.receiverId === DEMO_USER.id) ||
                    (m.senderId === DEMO_USER.id && m.receiverId === u.id)
                );
                const lastMsg = userMsgs.length > 0 ? userMsgs[userMsgs.length - 1] : null;
                const lastTime = lastMsg
                  ? new Date(lastMsg.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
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
                          background: u.isOnline ? '#10B981' : '#9CA3AF',
                          border: '2px solid #FFFFFF',
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '0.875rem',
                            color: isSelected ? '#92400E' : '#111827',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {u.name}
                        </div>
                        {lastTime && (
                          <span style={{ fontSize: '0.68rem', color: '#9CA3AF', flexShrink: 0 }}>
                            {lastTime}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginTop: 2 }}>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: isSelected ? '#B45309' : '#6B7280',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {lastMsg ? lastMsg.message : u.role?.replace(/ROLE_/g, '').replace(/_/g, ' ').toLowerCase()}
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
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#9CA3AF', fontSize: '0.85rem' }}>
                No colleagues matching "{search}"
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Chat Conversation */}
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
                padding: '0 1.25rem',
                borderBottom: '1px solid #E5E7EB',
                height: 60,
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
                background: '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ position: 'relative' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      background: '#FEF3C7',
                      color: '#B45309',
                      border: '1px solid #FDE68A',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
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
                      background: selectedUser.isOnline ? '#10B981' : '#9CA3AF',
                      border: '2px solid #FFFFFF',
                    }}
                  />
                </div>

                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#111827' }}>
                    {selectedUser.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: isSelectedTyping ? '#D97706' : selectedUser.isOnline ? '#059669' : '#6B7280' }}>
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: selectedUser.isOnline ? '#10B981' : '#9CA3AF' }} />
                    <span>
                      {isSelectedTyping
                        ? 'typing...'
                        : selectedUser.isOnline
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
              {activeMessages.length > 0 ? (
                activeMessages.map((m) => {
                  const isMine = m.senderId === DEMO_USER.id;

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

            {/* Input Bar */}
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
                onChange={(e) => setInputMessage(e.target.value)}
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
