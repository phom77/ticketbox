import { apiGet } from '../client';
import { managementBase } from './scope';
import type { ManagementApiScope } from './scope';

export type ArtistBioJobStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';

export type ArtistBioJob = {
  id: string;
  concertId: string | null;
  eventId?: string | null;
  /** Title of the native event the job belongs to. */
  eventTitle?: string | null;
  originalFileName: string;
  status: ArtistBioJobStatus;
  provider: string | null;
  model: string | null;
  extractedCharCount: number | null;
  resultBio: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  appliedAt: string | null;
  appliedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ArtistBioJobSubmission = {
  jobId: string;
  status: ArtistBioJobStatus;
  statusUrl: string;
};

export function getArtistBioJob(
  jobId: string,
  signal?: AbortSignal,
  scope: ManagementApiScope = 'admin',
) {
  return apiGet<ArtistBioJob>(
    `${managementBase(scope)}/artist-bio-jobs/${encodeURIComponent(jobId)}`,
    signal,
  );
}
