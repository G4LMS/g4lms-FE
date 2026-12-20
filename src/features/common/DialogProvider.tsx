import { AlertTriangle } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type DialogRequest =
  | { kind: 'confirm'; title: string; message: string; confirmLabel?: string; cancelLabel?: string }
  | { kind: 'alert'; title: string; message: string; confirmLabel?: string }
  | { kind: 'prompt'; title: string; message: string; defaultValue?: string; confirmLabel?: string; cancelLabel?: string };

interface DialogContextValue {
  confirm: (message: string, title?: string) => Promise<boolean>;
  alert: (message: string, title?: string) => Promise<void>;
  prompt: (message: string, defaultValue?: string, title?: string) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [inputValue, setInputValue] = useState('');
  const resolverRef = useRef<((value: unknown) => void) | null>(null);

  const close = useCallback((result: unknown) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(result);
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close(request.kind === 'confirm' ? false : request.kind === 'prompt' ? null : undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, close]);

  const confirm = useCallback((message: string, title = 'Xác nhận thao tác') => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve as (value: unknown) => void;
      setRequest({ kind: 'confirm', title, message });
    });
  }, []);

  const alert = useCallback((message: string, title = 'Thông báo') => {
    return new Promise<void>((resolve) => {
      resolverRef.current = resolve as (value: unknown) => void;
      setRequest({ kind: 'alert', title, message });
    });
  }, []);

  const prompt = useCallback((message: string, defaultValue = '', title = 'Nhập thông tin') => {
    return new Promise<string | null>((resolve) => {
      resolverRef.current = resolve as (value: unknown) => void;
      setInputValue(defaultValue);
      setRequest({ kind: 'prompt', title, message, defaultValue });
    });
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!request) return;
    if (request.kind === 'prompt') close(inputValue);
    else if (request.kind === 'confirm') close(true);
    else close(undefined);
  };

  return (
    <DialogContext.Provider value={{ confirm, alert, prompt }}>
      {children}
      {request && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => close(request.kind === 'confirm' ? false : request.kind === 'prompt' ? null : undefined)}
        >
          <form
            className="dialog-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="g4-dialog-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleSubmit}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {request.kind === 'confirm' && /xóa|gỡ|hủy/i.test(request.message) && (
                <span className="dialog-warn-icon" aria-hidden="true">
                  <AlertTriangle size={18} color="var(--red)" />
                </span>
              )}
              <h2 id="g4-dialog-title" className="dialog-title">{request.title}</h2>
            </div>
            <p className="dialog-message">{request.message}</p>
            {request.kind === 'prompt' && (
              <input
                className="dialog-input"
                autoFocus
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
              />
            )}
            <div className="dialog-actions">
              {request.kind !== 'alert' && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => close(request.kind === 'confirm' ? false : null)}
                >
                  {request.cancelLabel ?? 'Hủy'}
                </button>
              )}
              <button
                type="submit"
                className={request.kind === 'confirm' && /xóa|gỡ|hủy/i.test(request.message) ? 'btn btn-danger' : 'btn btn-primary'}
                autoFocus={request.kind !== 'prompt'}
              >
                {request.confirmLabel ?? (/xóa/i.test(request.message) ? 'Xóa' : 'Xác nhận')}
              </button>
            </div>
          </form>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
}
