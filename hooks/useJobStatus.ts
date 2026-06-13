"use client";

import { useQuery } from "@tanstack/react-query";
import { getJobStatus, type JobStatus } from "@/services/api";

interface UseJobStatusOptions {
  jobId: string | null;
  enabled?: boolean;
}

export function useJobStatus({ jobId, enabled = true }: UseJobStatusOptions) {
  const isTerminal = (data?: JobStatus) =>
    data?.status === "completed" || data?.status === "failed";

  return useQuery({
    queryKey: ["job", jobId],
    queryFn: () => getJobStatus(jobId!),
    enabled: enabled && !!jobId,
    // Poll every 2s while job is still processing
    refetchInterval: (query) => {
      if (isTerminal(query.state.data)) return false;
      return 2000;
    },
    // Stop polling after job completes/failed
    refetchOnWindowFocus: false,
    // Keep completed data cached for 5 minutes
    staleTime: 5 * 60 * 1000,
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10_000),
  });
}
