import { axiosInstance as api } from '..';

import type {
  DBTrainingCandidate,
  DBTrainingSettings,
  TrainingCandidateListQuery,
  TrainingCandidatePatchInput,
  TrainingSettingsPatchInput,
  TrainingSubmissionPage,
  TrainingSubmissionsQuery,
  TrainingSubmitResult,
} from '@shared/types';
import type { AxiosResponse } from 'axios';

const SUBMIT_BATCH = 200;

export async function getTrainingCandidates(params: TrainingCandidateListQuery = {}, { signal }: { signal?: AbortSignal } = {}): Promise<DBTrainingCandidate[]> {
  const response: AxiosResponse<DBTrainingCandidate[]> = await api.get('/training/candidates', { params, signal });
  return response.data;
}

export async function patchTrainingCandidate(id: string, patch: TrainingCandidatePatchInput): Promise<DBTrainingCandidate> {
  const response: AxiosResponse<DBTrainingCandidate> = await api.patch(`/training/candidates/${id}`, patch);
  return response.data;
}

export async function deleteTrainingCandidate(id: string): Promise<void> {
  await api.delete(`/training/candidates/${id}`);
}

export async function submitTrainingCandidates(ids: string[]): Promise<TrainingSubmitResult> {
  let queued = 0;
  for (let i = 0; i < ids.length; i += SUBMIT_BATCH) {
    const response: AxiosResponse<TrainingSubmitResult> = await api.post('/training/candidates/submit', { ids: ids.slice(i, i + SUBMIT_BATCH) });
    queued += response.data.queued;
  }
  return { queued };
}

export async function getTrainingSubmissions(params: TrainingSubmissionsQuery = {}, { signal }: { signal?: AbortSignal } = {}): Promise<TrainingSubmissionPage> {
  const response: AxiosResponse<TrainingSubmissionPage> = await api.get('/training/submissions', { params, signal });
  return response.data;
}

export async function deleteTrainingSubmission(id: string): Promise<void> {
  await api.delete(`/training/submissions/${id}`);
}

export async function getTrainingSettings({ signal }: { signal?: AbortSignal } = {}): Promise<DBTrainingSettings> {
  const response: AxiosResponse<DBTrainingSettings> = await api.get('/training/settings', { signal });
  return response.data;
}

export async function patchTrainingSettings(patch: TrainingSettingsPatchInput): Promise<DBTrainingSettings> {
  const response: AxiosResponse<DBTrainingSettings> = await api.patch('/training/settings', patch);
  return response.data;
}

export class TrainingQuery {
  private queryClient = useQueryClient();

  public getCandidatesQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['training-candidates'],
        queryFn: ({ signal }) => getTrainingCandidates({}, { signal }),
        staleTime: 5_000,
      },
      'training:read',
    );
  }

  public removeCandidatesFromCache(ids: string[]): boolean {
    const queryKey = ['training-candidates'];
    const state = this.queryClient.getQueryState<DBTrainingCandidate[]>(queryKey);
    if (!state?.data || state.status !== 'success' || state.fetchStatus !== 'idle' || state.isInvalidated) return false;
    const removed = new Set(ids);
    if (state.data.some((candidate) => removed.has(candidate.id) && candidate.status !== 'verified')) return false;
    this.queryClient.setQueryData<DBTrainingCandidate[]>(
      queryKey,
      state.data.filter((candidate) => !removed.has(candidate.id)),
    );
    return true;
  }

  public getSettingsQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['training-settings'],
        queryFn: ({ signal }) => getTrainingSettings({ signal }),
        staleTime: 30_000,
      },
      'training:read',
    );
  }

  public patchCandidateMutation() {
    return useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: TrainingCandidatePatchInput }) => patchTrainingCandidate(id, patch),
      onSuccess: async () => {
        await this.queryClient.refetchQueries({ queryKey: ['training-candidates'], exact: true });
      },
    });
  }

  public deleteCandidateMutation() {
    return useMutation({
      mutationFn: deleteTrainingCandidate,
      onSuccess: async () => {
        await this.queryClient.refetchQueries({ queryKey: ['training-candidates'], exact: true });
      },
    });
  }

  public deleteSubmissionMutation() {
    return useMutation({
      mutationFn: deleteTrainingSubmission,
    });
  }

  public submitCandidatesMutation() {
    return useMutation({
      mutationFn: submitTrainingCandidates,
      onSuccess: async () => {
        await this.queryClient.refetchQueries({ queryKey: ['training-candidates'], exact: true });
      },
    });
  }

  public patchSettingsMutation() {
    return useMutation({
      mutationFn: patchTrainingSettings,
      onSuccess: async () => {
        await this.queryClient.refetchQueries({ queryKey: ['training-settings'], exact: true });
      },
    });
  }
}
