import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { formatBytes, generateFileKey, saveDbFile } from '../utils/bnaCatalogStore';

const RECORD_WIDTH = 320;
const RECORD_HEIGHT = 240;
const RECORD_FPS = 10;
const VIDEO_BITRATE_BPS = 120000; // ~0.9 MB/min compressed WebM

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
}

function formatRecClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const QuizCameraRecorder = forwardRef(function QuizCameraRecorder(
  { quizId, studentId, initialStream = null, onStatusChange },
  ref
) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const mimeRef = useRef('video/webm');
  const statusRef = useRef('initializing');
  const bytesRef = useRef(0);
  const startedAtRef = useRef(0);
  const stoppedResultRef = useRef(null);
  const tickTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const [status, setStatus] = useState('initializing'); // 'initializing' | 'recording' | 'denied' | 'error'
  const [elapsedSec, setElapsedSec] = useState(0);
  const [approxBytes, setApproxBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  function reportStatus(next) {
    setStatus(next);
    if (onStatusChangeRef.current) onStatusChangeRef.current(next);
  }

  function stopTracks() {
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track cleanup error
        }
      });
      streamRef.current = null;
    }
  }

  function attachAndRecord(stream) {
    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }

    if (typeof MediaRecorder === 'undefined') {
      statusRef.current = 'error';
      reportStatus('error');
      setErrorMsg('Video recording is not supported in this browser.');
      return;
    }

    const mimeType = pickSupportedMimeType();
    const options = {
      videoBitsPerSecond: VIDEO_BITRATE_BPS,
      ...(mimeType ? { mimeType } : {}),
    };
    const recorder = new MediaRecorder(stream, options);
    mimeRef.current = recorder.mimeType || mimeType || 'video/webm';
    chunksRef.current = [];
    bytesRef.current = 0;
    startedAtRef.current = Date.now();
    stoppedResultRef.current = null;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
        bytesRef.current += ev.data.size;
        setApproxBytes(bytesRef.current);
      }
    };

    recorder.start(2000); // Emit compressed chunks every 2 seconds
    recorderRef.current = recorder;
    statusRef.current = 'recording';
    setErrorMsg('');
    reportStatus('recording');

    if (tickTimerRef.current) clearInterval(tickTimerRef.current);
    tickTimerRef.current = setInterval(() => {
      if (startedAtRef.current) {
        setElapsedSec(Math.round((Date.now() - startedAtRef.current) / 1000));
      }
    }, 1000);
  }

  async function requestAndStart(existingStream = null) {
    statusRef.current = 'initializing';
    reportStatus('initializing');
    setErrorMsg('');

    const hasLiveTrack = existingStream?.getVideoTracks?.().some((t) => t.readyState === 'live');
    if (hasLiveTrack) {
      attachAndRecord(existingStream);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      statusRef.current = 'error';
      reportStatus('error');
      setErrorMsg('Camera API not supported in this browser (HTTPS required).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: RECORD_WIDTH, max: 480 },
          height: { ideal: RECORD_HEIGHT, max: 360 },
          frameRate: { ideal: RECORD_FPS, max: 12 },
          facingMode: 'user',
        },
        audio: false, // Video-only keeps recordings ultra-compact
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      attachAndRecord(stream);
    } catch (err) {
      if (!mountedRef.current) return;
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      statusRef.current = isDenied ? 'camera_denied' : 'error';
      reportStatus(isDenied ? 'denied' : 'error');
      setErrorMsg(
        isDenied
          ? 'Camera blocked. Click the camera icon in Chrome address bar or retry below.'
          : 'No camera detected. Attempt will continue without video.'
      );
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    requestAndStart(initialStream);

    return () => {
      mountedRef.current = false;
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // ignore stop errors on unmount
      }
      stopTracks();
    };
    // Start once on mount; initialStream ownership transfers into this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status === 'recording' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [status]);

  useImperativeHandle(ref, () => ({
    async stopAndSave() {
      if (stoppedResultRef.current) return stoppedResultRef.current;

      const recorder = recorderRef.current;
      const durationSeconds = startedAtRef.current
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : 0;

      if (!recorder || statusRef.current !== 'recording') {
        stopTracks();
        const fallback = {
          recording_key: '',
          recording_name: '',
          recording_mime: '',
          recording_size_bytes: 0,
          recording_duration_seconds: durationSeconds,
          recording_status:
            statusRef.current === 'camera_denied' ? 'camera_denied' : 'error',
        };
        stoppedResultRef.current = fallback;
        return fallback;
      }

      const blob = await new Promise((resolve) => {
        const finalize = () => {
          const type = mimeRef.current || 'video/webm';
          resolve(new Blob(chunksRef.current, { type }));
        };
        if (recorder.state === 'inactive') {
          finalize();
          return;
        }
        recorder.addEventListener('stop', finalize, { once: true });
        try {
          recorder.stop();
        } catch {
          finalize();
        }
      });

      stopTracks();

      if (!blob || blob.size === 0) {
        const emptyResult = {
          recording_key: '',
          recording_name: '',
          recording_mime: '',
          recording_size_bytes: 0,
          recording_duration_seconds: durationSeconds,
          recording_status: 'error',
        };
        stoppedResultRef.current = emptyResult;
        return emptyResult;
      }

      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const safeName = `quiz-${quizId || 'exam'}-${studentId || 'student'}.${ext}`;
      const file = new File([blob], safeName, { type: blob.type || 'video/webm' });
      const key = generateFileKey('quiz-rec', safeName);

      try {
        await saveDbFile(key, file);
        const result = {
          recording_key: key,
          recording_name: safeName,
          recording_mime: file.type,
          recording_size_bytes: file.size,
          recording_duration_seconds: durationSeconds,
          recording_status: 'recorded',
        };
        stoppedResultRef.current = result;
        return result;
      } catch {
        const errResult = {
          recording_key: '',
          recording_name: '',
          recording_mime: '',
          recording_size_bytes: 0,
          recording_duration_seconds: durationSeconds,
          recording_status: 'error',
        };
        stoppedResultRef.current = errResult;
        return errResult;
      }
    },
  }));

  return (
    <div className="bna-proctor-panel" aria-live="polite">
      <div className="bna-proctor-preview">
        {status === 'recording' || status === 'initializing' ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="bna-proctor-video"
          />
        ) : (
          <div className="bna-proctor-placeholder">
            <i className="fa-solid fa-video-slash" aria-hidden="true"></i>
          </div>
        )}
      </div>

      <div className="bna-proctor-meta">
        <div className="bna-proctor-status-row">
          <span
            className={`bna-proctor-dot ${
              status === 'recording' ? 'is-live' : status === 'initializing' ? 'is-wait' : 'is-off'
            }`}
            aria-hidden="true"
          />
          <strong>
            {status === 'recording'
              ? 'Camera Recording'
              : status === 'initializing'
                ? 'Requesting Camera...'
                : 'Camera Unavailable'}
          </strong>
        </div>
        {status === 'recording' ? (
          <div className="bna-proctor-stats bna-mono">
            <span>{formatRecClock(elapsedSec)}</span>
            <span>·</span>
            <span>{formatBytes(approxBytes)}</span>
            <span>·</span>
            <span>240p compressed</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <p className="bna-proctor-msg" style={{ margin: 0 }}>
              {errorMsg || 'Connecting low-size video monitor (~0.9 MB/min).'}
            </p>
            {(status === 'denied' || status === 'error') && (
              <button
                type="button"
                className="bna-btn bna-btn-secondary bna-btn-sm"
                onClick={() => requestAndStart(null)}
              >
                <i className="fa-solid fa-video" aria-hidden="true"></i> Allow Camera
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default QuizCameraRecorder;
