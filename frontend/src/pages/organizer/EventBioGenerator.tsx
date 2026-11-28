import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileUp, Sparkles } from 'lucide-react';
import { getArtistBioJob } from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import { submitEventArtistBioJob } from '../../api/eventContent';

const pollMs = 2_000;
const maxPolls = 60;

/**
 * Creates an artist biography draft from a PDF. The draft is placed in the bio field for the organizer to
 * review; it only reaches buyers once the event details are saved (and approved, after release).
 */
export function EventBioGenerator({
  eventId,
  currentBio,
  onGenerated,
}: {
  eventId?: string;
  /** The bio now in the form; a generated draft never replaces it without a confirmation. */
  currentBio: string;
  onGenerated: (bio: string) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState('');
  const [phase, setPhase] = useState<'idle' | 'sending' | 'working' | 'review' | 'done' | 'failed'>(
    'idle',
  );
  const [error, setError] = useState('');
  const [proposed, setProposed] = useState('');
  // The poll outlives many renders, so it reads the latest callback and bio instead of a stale closure.
  const latest = useRef({ currentBio, onGenerated });
  useEffect(() => {
    latest.current = { currentBio, onGenerated };
  });

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      getArtistBioJob(jobId, controller.signal, 'organizer')
        .then((job) => {
          if (controller.signal.aborted) return;
          if (job.status === 'DONE' && job.resultBio) {
            window.clearInterval(timer);
            if (latest.current.currentBio.trim()) {
              setProposed(job.resultBio);
              setPhase('review');
            } else {
              setPhase('done');
              latest.current.onGenerated(job.resultBio);
            }
          } else if (job.status === 'FAILED' || polls >= maxPolls) {
            window.clearInterval(timer);
            setPhase('failed');
            setError(job.errorMessage || t('event-content:bioFailed'));
          }
        })
        .catch((failure: unknown) => {
          if (isRequestCanceled(failure)) return;
          window.clearInterval(timer);
          setPhase('failed');
          setError(failure instanceof Error ? failure.message : t('event-content:bioFailed'));
        });
    }, pollMs);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
    // The latest callback is read through a ref; restarting the poll on every render would never finish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  async function generate() {
    if (!eventId || !file) return;
    setPhase('sending');
    setError('');
    try {
      const submitted = await submitEventArtistBioJob(eventId, file);
      setJobId(submitted.data.jobId);
      setPhase('working');
    } catch (failure) {
      setPhase('failed');
      setError(failure instanceof Error ? failure.message : t('event-content:bioFailed'));
    }
  }

  return (
    <div className="event-bio-generator performance-wide">
      <h4>{t('event-content:bioGenerateTitle')}</h4>
      {!eventId ? (
        <p className="performance-flow-help">{t('event-content:bioNeedsSavedEvent')}</p>
      ) : (
        <>
          <p className="performance-flow-help">{t('event-content:bioGenerateHelp')}</p>
          <div className="event-poster-actions">
            <label
              htmlFor={inputId}
              className="button button-secondary"
              aria-disabled={phase === 'sending' || phase === 'working'}
            >
              <FileUp size={17} aria-hidden="true" />
              {t('event-content:bioChoosePdf')}
            </label>
            <input
              id={inputId}
              className="event-visually-hidden"
              type="file"
              aria-label={t('event-content:bioFile')}
              accept="application/pdf,.pdf"
              disabled={phase === 'sending' || phase === 'working'}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPhase('idle');
                setJobId('');
              }}
            />
            <span className="event-bio-filename">{file?.name ?? t('event-content:bioNoFile')}</span>
            <button
              type="button"
              className="button button-secondary"
              disabled={!file || phase === 'sending' || phase === 'working'}
              onClick={() => void generate()}
            >
              <Sparkles size={17} aria-hidden="true" />
              {t(
                phase === 'working' || phase === 'sending'
                  ? 'event-content:bioWorking'
                  : 'event-content:bioGenerate',
              )}
            </button>
          </div>
          <p role="status" className="performance-flow-help">
            {phase === 'working' && t('event-content:bioWaiting')}
            {phase === 'done' && t('event-content:bioReady')}
          </p>
          {phase === 'review' && (
            <div role="alert" className="event-bio-replace">
              <p>{t('event-content:bioReplacePrompt')}</p>
              <blockquote className="event-content-excerpt">{proposed}</blockquote>
              <div className="performance-flow-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    setProposed('');
                    setPhase('idle');
                  }}
                >
                  {t('event-content:bioKeep')}
                </button>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => {
                    latest.current.onGenerated(proposed);
                    setProposed('');
                    setPhase('done');
                  }}
                >
                  {t('event-content:bioReplace')}
                </button>
              </div>
            </div>
          )}
          {phase === 'failed' && (
            <p className="performance-flow-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
