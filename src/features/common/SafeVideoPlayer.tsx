import { ExternalLink, FileText, PlayCircle, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';

type VideoSource =
  | { kind: 'direct'; src: string }
  | { kind: 'embed'; src: string; provider: 'YouTube' | 'Vimeo' }
  | { kind: 'external'; src: string };

function resolveSafeVideoSource(rawUrl: string): VideoSource | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (/\.(mp4|webm|ogg)$/i.test(path)) {
    return { kind: 'direct', src: parsed.toString() };
  }

  if (host === 'youtu.be') {
    const id = path.replace(/^\//, '').split('/')[0];
    if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${id}`, provider: 'YouTube' };
    }
  }

  if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
    if (path === '/watch') {
      const id = parsed.searchParams.get('v') ?? '';
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${id}`, provider: 'YouTube' };
      }
    }
    const embedMatch = path.match(/^\/embed\/([A-Za-z0-9_-]{6,20})/);
    if (embedMatch) {
      return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${embedMatch[1]}`, provider: 'YouTube' };
    }
  }

  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const vimeoMatch = path.match(/\/(?:video\/)?(\d{5,14})/);
    if (vimeoMatch) {
      return { kind: 'embed', src: `https://player.vimeo.com/video/${vimeoMatch[1]}`, provider: 'Vimeo' };
    }
  }

  return { kind: 'external', src: parsed.toString() };
}

export function SafeVideoPlayer({
  url,
  title,
  transcript,
}: {
  url: string;
  title: string;
  transcript?: string;
}) {
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);

  const source = useMemo(() => resolveSafeVideoSource(url), [url]);

  if (!source) {
    return (
      <div className="proposal-card" role="alert">
        <p className="form-error">Liên kết video không hợp lệ hoặc không an toàn.</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {loadFailed ? (
        <div className="proposal-card" role="alert">
          <p className="form-error">Không thể tải trình phát video. Kiểm tra kết nối mạng hoặc thử mở trực tiếp.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-outline sm"
              onClick={() => {
                setLoadFailed(false);
                setRetryKey((k) => k + 1);
              }}
            >
              <RotateCcw size={13} /> Thử lại
            </button>
            <a className="btn btn-outline sm" href={source.src} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> Mở liên kết gốc
            </a>
          </div>
        </div>
      ) : source.kind === 'direct' ? (
        <div className="video-embed-wrap">
          <video
            key={retryKey}
            controls
            preload="metadata"
            src={source.src}
            title={title}
            onError={() => setLoadFailed(true)}
            style={{ width: '100%', height: '100%', borderRadius: 10, background: '#0f172a' }}
          />
        </div>
      ) : source.kind === 'embed' ? (
        <div className="video-embed-wrap">
          <iframe
            key={retryKey}
            src={source.src}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onError={() => setLoadFailed(true)}
            style={{ width: '100%', height: '100%', border: 0, borderRadius: 10 }}
          />
        </div>
      ) : (
        <div className="proposal-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PlayCircle size={16} color="var(--primary)" />
              <span>Video nguồn ngoài: <strong>{title}</strong></span>
            </span>
            <a className="btn btn-outline sm" href={source.src} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> Mở video trong tab mới
            </a>
          </div>
        </div>
      )}

      {transcript && transcript.trim().length > 0 && (
        <div className="proposal-evidence">
          <button
            type="button"
            className="btn btn-outline sm"
            onClick={() => setShowTranscript((v) => !v)}
            style={{ marginBottom: showTranscript ? 8 : 0 }}
          >
            <FileText size={13} /> {showTranscript ? 'Ẩn Tóm tắt / Transcript' : 'Xem Tóm tắt / Transcript'}
          </button>
          {showTranscript && (
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{transcript}</div>
          )}
        </div>
      )}
    </div>
  );
}
