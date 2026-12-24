import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Square, Trash2, Lock } from 'lucide-react';
import type { ChatMessageItem, ConversationItem } from '../types/uptime';
import { validateVoiceDuration } from '../lib/uptimeLogic';
import { useLanguage } from '../lib/i18nContext';

interface ChatPanelProps {
  conversation: ConversationItem;
  messages: ChatMessageItem[];
  currentRole: 'buyer' | 'supplier';
  counterpartLabel: string;
  onSendText: (conversationId: number, text: string) => Promise<void>;
  onSendVoice: (
    conversationId: number,
    voice: { mimeType: string; audioDataBase64: string; durationSeconds: number },
  ) => Promise<void>;
  onPurgeChat: (conversationId: number) => Promise<void>;
}

export function ChatPanel({
  conversation,
  messages,
  currentRole,
  counterpartLabel,
  onSendText,
  onSendVoice,
  onPurgeChat,
}: ChatPanelProps) {
  const { t, tStatus } = useLanguage();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const durationRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending || conversation.status !== 'open') return;
    setError(null);
    setSending(true);
    try {
      await onSendText(conversation.id, text.trim());
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chat.errSend'));
    } finally {
      setSending(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (conversation.status !== 'open') return;
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t('chat.errMicUnavailable'));
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      durationRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const finalSec = Math.max(1, Math.min(60, durationRef.current || 1));
        if (!validateVoiceDuration(finalSec)) {
          setError(t('chat.errVoiceDuration'));
          return;
        }
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result ?? '');
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          setSending(true);
          try {
            await onSendVoice(conversation.id, {
              mimeType,
              audioDataBase64: base64,
              durationSeconds: finalSec,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : t('chat.errVoiceSend'));
          } finally {
            setSending(false);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        durationRef.current += 1;
        setRecordSeconds(durationRef.current);
        if (durationRef.current >= 60) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setError(t('chat.errMicDenied'));
    }
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            {t('chat.title', { name: counterpartLabel })}
          </h4>
          <p className="text-xs text-slate-500">{t('chat.subtitle')}</p>
        </div>
        <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
          {conversation.status === 'open'
            ? t('chat.statusOpen')
            : conversation.status === 'closed_pending_deletion'
            ? t('chat.statusClosed')
            : t('chat.statusDeleted')}
        </span>
      </div>

      {conversation.status === 'deleted' ? (
        <div className="p-6 text-center text-sm text-slate-600">
          <Trash2 className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          <p className="font-medium text-slate-800">{t('chat.deletedTitle')}</p>
          <p className="mt-1 text-xs text-slate-500">{t('chat.deletedBody')}</p>
        </div>
      ) : (
        <>
          <div className="max-h-72 min-h-[180px] space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">{t('chat.empty')}</p>
            ) : (
              messages.map((m) => {
                const mine = m.senderRole === currentRole;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-lg border px-3.5 py-2.5 text-sm ${
                        mine
                          ? 'border-sky-700 bg-sky-700 text-white'
                          : 'border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {m.messageType === 'voice' && m.voice ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-xs opacity-90">
                            <span>{t('chat.voiceNote')}</span>
                            <span className="font-mono tabular-nums">{m.voice.durationSeconds}s</span>
                          </div>
                          <audio
                            controls
                            src={`data:${m.voice.mimeType};base64,${m.voice.audioDataBase64}`}
                            className="h-8 max-w-[240px]"
                          />
                        </div>
                      ) : (
                        <p>{m.bodyText}</p>
                      )}
                    </div>
                    <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      {tStatus(m.senderRole)} ·{' '}
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {conversation.status === 'closed_pending_deletion' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                <span>{t('chat.closedNotice')}</span>
              </div>
              <button
                type="button"
                onClick={() => onPurgeChat(conversation.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('chat.purgeCta')}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitText}
              className="flex flex-wrap items-center gap-2 border-t border-slate-200 p-3"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('chat.inputPlaceholder')}
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
              {recording ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">
                    {t('chat.stopRecording', { sec: recordSeconds })}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startRecording}
                  aria-label={t('chat.voiceAria')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Mic className="h-3.5 w-3.5" />
                  {t('chat.voiceBtn')}
                </button>
              )}
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {t('common.send')}
              </button>
            </form>
          )}

          {error && (
            <p className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
