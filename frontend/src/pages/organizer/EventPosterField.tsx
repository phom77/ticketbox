import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageUp, Trash2, Upload } from 'lucide-react';
import {
  PosterError,
  centeredFocal,
  decodePoster,
  posterFileName,
  posterFileProblem,
  renderPoster,
  type DecodedPoster,
  type Focal,
  type PosterFailure,
} from '../../features/event/posterImage';
import './EventDetailsStep.css';

type Draft = { file: File; decoded: DecodedPoster; sourceUrl: string };

/**
 * The poster in the two shapes buyers see it: a 3:4 card and a 16:9 banner, cut from one image. Any common
 * image is accepted; the organizer picks the focal point and the browser prepares a JPEG that fits the upload limit.
 */
export function EventPosterField({
  url,
  busy,
  onChoose,
  onRemove,
  hint,
}: {
  url: string | null;
  busy: boolean;
  onChoose: (file: File) => void;
  onRemove?: () => void;
  hint?: string;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [problem, setProblem] = useState<PosterFailure | ''>('');
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(
    () => () => {
      if (draft) {
        draft.decoded.close();
        URL.revokeObjectURL(draft.sourceUrl);
      }
    },
    [draft],
  );

  async function choose(file: File | undefined) {
    if (!file) return;
    const issue = posterFileProblem(file);
    if (issue) {
      setProblem(issue);
      return;
    }
    setProblem('');
    setReading(true);
    try {
      const decoded = await decodePoster(file);
      setDraft({ file, decoded, sourceUrl: URL.createObjectURL(file) });
    } catch (failure) {
      setProblem(failure instanceof PosterError ? failure.reason : 'unreadable');
    } finally {
      setReading(false);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!busy && !reading) void choose(event.dataTransfer.files[0]);
  }

  const problemText = problem && t(`event-content:poster_${problem}`);

  if (draft)
    return (
      <PosterEditor
        draft={draft}
        busy={busy}
        onCancel={() => setDraft(null)}
        onFailed={(reason) => {
          setProblem(reason);
          setDraft(null);
        }}
        onDone={(file) => {
          setDraft(null);
          onChoose(file);
        }}
      />
    );

  return (
    <fieldset className="event-poster" disabled={busy}>
      <legend className="performance-visually-hidden">{t('event-content:posterTitle')}</legend>
      <div
        className="event-poster-drop"
        data-dragging={dragging || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <div className="event-poster-previews">
          <figure>
            <div className="event-poster-frame event-poster-card" data-empty={!url || undefined}>
              {url ? <img src={url} alt="" /> : <ImageUp size={24} aria-hidden="true" />}
            </div>
            <figcaption>{t('event-content:posterCard')}</figcaption>
          </figure>
          <figure>
            <div className="event-poster-frame event-poster-banner" data-empty={!url || undefined}>
              {url ? <img src={url} alt="" /> : <ImageUp size={24} aria-hidden="true" />}
            </div>
            <figcaption>{t('event-content:posterBanner')}</figcaption>
          </figure>
        </div>
        <div className="event-poster-side">
          <p>{t(reading ? 'event-content:posterReading' : 'event-content:posterDrop')}</p>
          <div className="event-poster-actions">
            <label className="button button-secondary" htmlFor={inputId}>
              <Upload size={17} aria-hidden="true" />
              {t(url ? 'event-content:posterReplace' : 'event-content:posterChoose')}
            </label>
            <input
              id={inputId}
              className="event-visually-hidden"
              type="file"
              accept="image/*,.heic,.heif"
              disabled={reading}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            {url && onRemove && (
              <button type="button" className="button button-secondary" onClick={onRemove}>
                <Trash2 size={17} aria-hidden="true" />
                {t('event-content:posterRemove')}
              </button>
            )}
          </div>
          {hint && <p className="performance-flow-help">{hint}</p>}
        </div>
      </div>
      {problemText && (
        <p className="performance-flow-error" role="alert">
          {problemText}
        </p>
      )}
    </fieldset>
  );
}

function PosterEditor({
  draft,
  busy,
  onCancel,
  onFailed,
  onDone,
}: {
  draft: Draft;
  busy: boolean;
  onCancel: () => void;
  onFailed: (reason: PosterFailure) => void;
  onDone: (file: File) => void;
}) {
  const { t } = useTranslation();
  const [focal, setFocal] = useState<Focal>(centeredFocal);
  const [preview, setPreview] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    let made: string | null = null;
    void renderPoster(draft.decoded, focal, { maxEdge: 640 })
      .then((blob) => {
        if (!current) return;
        made = URL.createObjectURL(blob);
        setPreview(made);
      })
      .catch(() => undefined);
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [draft, focal]);

  function moveTo(clientX: number, clientY: number) {
    const box = stage.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    setFocal({
      x: Math.min(1, Math.max(0, (clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (clientY - box.top) / box.height)),
    });
  }

  function key(event: KeyboardEvent) {
    const step = 0.05;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    setFocal((current) => ({
      x: Math.min(1, Math.max(0, current.x + move[0])),
      y: Math.min(1, Math.max(0, current.y + move[1])),
    }));
  }

  async function apply() {
    setWorking(true);
    try {
      const blob = await renderPoster(draft.decoded, focal);
      onDone(new File([blob], posterFileName(draft.file.name), { type: 'image/jpeg' }));
    } catch (failure) {
      onFailed(failure instanceof PosterError ? failure.reason : 'processFailed');
    }
  }

  return (
    <fieldset className="event-poster" disabled={busy || working}>
      <legend>{t('event-content:posterPosition')}</legend>
      <div className="event-poster-editor">
        <div
          ref={stage}
          className="event-poster-stage"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            moveTo(event.clientX, event.clientY);
          }}
          onPointerMove={(event) => {
            if (event.buttons) moveTo(event.clientX, event.clientY);
          }}
        >
          <img src={draft.sourceUrl} alt="" draggable={false} />
          <button
            type="button"
            className="event-poster-focal"
            style={{ left: focal.x * 100 + '%', top: focal.y * 100 + '%' }}
            aria-label={t('event-content:posterFocal')}
            onKeyDown={key}
          />
        </div>
        <div className="event-poster-previews">
          <figure>
            <div className="event-poster-frame event-poster-card">
              {preview && <img src={preview} alt="" />}
            </div>
            <figcaption>{t('event-content:posterCard')}</figcaption>
          </figure>
          <figure>
            <div className="event-poster-frame event-poster-banner">
              {preview && <img src={preview} alt="" />}
            </div>
            <figcaption>{t('event-content:posterBanner')}</figcaption>
          </figure>
        </div>
      </div>
      <p className="performance-flow-help">{t('event-content:posterPositionHelp')}</p>
      <div className="event-poster-actions">
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t('event-content:posterCancel')}
        </button>
        <button type="button" className="button button-primary" onClick={() => void apply()}>
          {t(working ? 'event-content:posterPreparing' : 'event-content:posterUse')}
        </button>
      </div>
    </fieldset>
  );
}
