import { useEffect, useState } from 'react';
import { fetchProtectedAssetBlobUrl } from '../utils/protectedAssets';

function getInitials(name) {
  const parts = String(name || 'ST')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminProtectedImage({
  src,
  alt,
  name,
  size = 40,
  className = '',
  onPreview,
}) {
  const [state, setState] = useState({ src: '', url: '', failed: false });

  useEffect(() => {
    let active = true;
    if (!src || src.startsWith('data:image/')) {
      return () => {
        active = false;
      };
    }
    fetchProtectedAssetBlobUrl(src).then(({ blobUrl, mimeType }) => {
      if (!active) return;
      if (blobUrl && (!mimeType || mimeType.startsWith('image/'))) {
        setState({ src, url: blobUrl, failed: false });
      } else {
        setState({ src, url: '', failed: true });
      }
    });
    return () => {
      active = false;
    };
  }, [src]);

  const directUrl = src && src.startsWith('data:image/') ? src : '';
  const resolvedUrl = directUrl || (state.src === src ? state.url : '');
  const failed = state.src === src ? state.failed : false;
  const showImg = Boolean(resolvedUrl && !failed);
  const styleSize = { width: size, height: size, minWidth: size, minHeight: size };

  if (showImg) {
    if (onPreview) {
      return (
        <button
          type="button"
          className={`bna-student-avatar-btn ${className}`}
          style={styleSize}
          onClick={() => onPreview(resolvedUrl, alt || name || 'Student Photo')}
          title="Click to enlarge student photo"
          aria-label={`View photo of ${name || 'student'}`}
        >
          <img
            src={resolvedUrl}
            alt={alt || name || 'Student Photo'}
            className="bna-student-avatar-img"
            onError={() => setState({ src: src || '', url: '', failed: true })}
          />
        </button>
      );
    }
    return (
      <div className={`bna-student-avatar-frame ${className}`} style={styleSize}>
        <img
          src={resolvedUrl}
          alt={alt || name || 'Student Photo'}
          className="bna-student-avatar-img"
          onError={() => setState({ src: src || '', url: '', failed: true })}
        />
      </div>
    );
  }

  return (
    <div
      className={`bna-student-avatar-fallback ${className}`}
      style={styleSize}
      aria-label={name ? `${name} (no photo uploaded)` : 'No photo uploaded'}
      title="No student photo uploaded"
    >
      {getInitials(name)}
    </div>
  );
}
