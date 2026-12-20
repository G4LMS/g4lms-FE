import { MessageSquare, Search, Send, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../auth/AuthContext';
import type { Role } from '../../types';

interface DirectRecipient {
  id: string;
  name: string;
  email: string;
  role: Role;
}

interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  body: string;
  createdAt: string;
}

interface DirectConversation {
  id: string;
  participantIds: string[];
  participants: DirectRecipient[];
  lastMessage: string;
  lastAt: string;
  unreadBy: Record<string, number>;
}

const ROLE_BADGE_LABEL: Record<Role, string> = {
  student: 'Sinh viên',
  teacher: 'Giảng viên',
  faculty: 'Cán bộ Khoa',
  admin: 'Phòng Đào tạo',
};

interface Props {
  open: boolean;
  onClose: () => void;
  onUnreadChanged?: () => void;
}

export function MessagesDrawer({ open, onClose, onUnreadChanged }: Props) {
  const { user } = useAuth();
  const [convs, setConvs] = useState<DirectConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [httpError, setHttpError] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setHttpError('');
    // TODO(BE-CONTRACT): Verify /conversations support for faculty & admin roles in Core LMS.
    try {
      const apiConvs = await api.getConversations();
      const mapped: DirectConversation[] = apiConvs.map((c) => ({
        id: c.id,
        participantIds: [user.id, c.participantId],
        participants: [
          { id: user.id, name: user.name, email: user.email, role: user.role },
          { id: c.participantId, name: c.participantName, email: '', role: 'student' },
        ],
        lastMessage: c.lastMessage ?? '',
        lastAt: c.lastMessageAt ?? '',
        unreadBy: { [user.id]: c.unreadCount ?? 0 },
      }));
      setConvs(mapped);
      setActiveConvId((prev) => (prev && mapped.some((c) => c.id === prev) ? prev : mapped[0]?.id ?? ''));
    } catch (reason) {
      setHttpError(reason instanceof Error ? reason.message : 'Chưa thể tải tin nhắn từ máy chủ.');
    }
  }, [user]);

  useEffect(() => {
    if (open) void loadData();
  }, [open, loadData]);

  useEffect(() => {
    if (!open || !activeConvId || !user) {
      setMessages([]);
      return;
    }
    void api.getConversationMessages(activeConvId).then((items) => {
      setMessages(
        items.map((m) => ({
          id: m.id,
          conversationId: m.conversationId,
          senderId: m.senderId,
          senderName: m.senderName,
          senderRole: 'student',
          body: m.body,
          createdAt: m.sentAt,
        })),
      );
    }).catch((reason) => {
      setHttpError(reason instanceof Error ? reason.message : 'Không thể tải lịch sử tin nhắn.');
    });
  }, [open, activeConvId, user, onUnreadChanged]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !user) return null;

  const filteredConvs = convs.filter((c) => {
    const other = c.participants.find((p) => p.id !== user.id) ?? c.participants[0];
    return `${other?.name ?? ''} ${c.lastMessage}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const activeConv = convs.find((c) => c.id === activeConvId);
  const otherParty = activeConv?.participants.find((p) => p.id !== user.id) ?? activeConv?.participants[0];

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !activeConvId) return;
    setDraft('');
    try {
      const sent = await api.sendMessage(activeConvId, text);
      setMessages((prev) => [
        ...prev,
        {
          id: sent.id,
          conversationId: sent.conversationId,
          senderId: sent.senderId,
          senderName: sent.senderName,
          senderRole: user.role,
          body: sent.body,
          createdAt: sent.sentAt,
        },
      ]);
    } catch (reason) {
      setHttpError(reason instanceof Error ? reason.message : 'Không thể gửi tin nhắn.');
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="msg-drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="msg-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Tin nhắn trực tiếp"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="msg-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={17} color="var(--primary)" />
            <strong>Tin nhắn 1–1</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-outline sm" onClick={onClose} aria-label="Đóng hộp thoại tin nhắn">
              <X size={14} />
            </button>
          </div>
        </header>

        {httpError && <p className="form-error" style={{ margin: '8px 14px 0' }}>{httpError}</p>}

        <div className="msg-drawer-body">
          <div className="msg-conv-list">
            <div className="msg-search-box">
              <Search size={13} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm hội thoại..." />
            </div>
            {filteredConvs.length === 0 ? (
              <p className="muted-s" style={{ padding: 12 }}>Chưa có cuộc hội thoại nào.</p>
            ) : (
              filteredConvs.map((c) => {
                const other = c.participants.find((p) => p.id !== user.id) ?? c.participants[0];
                const unread = c.unreadBy[user.id] ?? 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`msg-conv-item${c.id === activeConvId ? ' active' : ''}`}
                    onClick={() => setActiveConvId(c.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{other?.name ?? 'Người dùng'}</strong>
                      {unread > 0 && <span className="msg-unread-pill">{unread}</span>}
                    </div>
                    <span className="muted-xs">{other ? ROLE_BADGE_LABEL[other.role] : ''} · {c.lastAt}</span>
                    <p className="msg-conv-preview">{c.lastMessage || 'Bắt đầu trò chuyện...'}</p>
                  </button>
                );
              })
            )}
          </div>

          <div className="msg-chat-pane">
            {activeConv ? (
              <>
                <div className="msg-chat-header">
                  <strong>{otherParty?.name}</strong>
                  {otherParty && <span className="pill-badge">{ROLE_BADGE_LABEL[otherParty.role]}</span>}
                </div>
                <div className="msg-chat-history">
                  {messages.length === 0 ? (
                    <p className="muted-s" style={{ margin: 'auto' }}>Chưa có tin nhắn nào. Hãy gửi lời chào!</p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.senderId === user.id;
                      return (
                        <div key={m.id} className={`msg-bubble-row${mine ? ' mine' : ''}`}>
                          <div className={`msg-bubble${mine ? ' mine' : ''}`}>
                            <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                            <small className="msg-time">{m.createdAt}</small>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>
                <div className="msg-chat-input-row">
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Nhập tin nhắn (Enter để gửi, Shift+Enter xuống dòng)..."
                  />
                  <button type="button" className="btn btn-primary sm" disabled={!draft.trim()} onClick={() => void handleSend()}>
                    <Send size={13} /> Gửi
                  </button>
                </div>
              </>
            ) : (
              <div style={{ margin: 'auto', textAlign: 'center', padding: 20 }}>
                <MessageSquare size={28} color="var(--muted)" />
                <p className="muted-s" style={{ marginTop: 8 }}>Chọn một cuộc hội thoại hoặc bấm "+ Tin nhắn mới".</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
