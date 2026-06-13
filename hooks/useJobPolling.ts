"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJobStatus, type JobStatus } from "@/services/api";

const INITIAL_DELAY_MS = 1_000;
const MAX_DELAY_MS = 10_000;

function backoffDelay(attempt: number): number {
  return Math.min(INITIAL_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
}

export type JobPollStatus = JobStatus["status"] | null;

export interface UseJobPollingResult {
  status: JobPollStatus;
  error: string | null;
  downloadUrl: string | null;
}

export interface UseJobPollingOptions {
  jobId: string | null;
  enabled?: boolean;
  onComplete?: (downloadUrl: string | null) => void;
  onError?: (error: string) => void;
}

export function useJobPolling({
  jobId,
  enabled = true,
  onComplete,
  onError,
}: UseJobPollingOptions): UseJobPollingResult {
  const [status, setStatus] = useState<JobPollStatus>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  // Stable callback refs to avoid re-triggering the effect
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);
  onCompleteRef.current = onComplete;
  onErrorRef.current = onError;

  // Timer handle for cleanup
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Guard against duplicate polling for the same jobId
  const activeJobRef = useRef<string | null>(null);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    // Nothing to poll
    if (!jobId || !enabled) {
      stopPolling();
      activeJobRef.current = null;
      return;
    }

    // Already polling this job — prevent duplicate loops
    if (activeJobRef.current === jobId) return;

    // Reset state for new job
    activeJobRef.current = jobId;
    setStatus("pending");
    setError(null);
    setDownloadUrl(null);

    let attempt = 0;
    let cancelled = false;

    async function poll() {
      if (cancelled) return;

      try {
        const data = await getJobStatus(jobId!);

        if (cancelled) return;

        setStatus(data.status);

        if (data.status === "completed") {
          setDownloadUrl(data.download_url ?? null);
          activeJobRef.current = null;
          onCompleteRef.current?.(data.download_url ?? null);
          return;
        }

        if (data.status === "failed") {
          const msg = data.error || "Processing failed";
          setError(msg);
          activeJobRef.current = null;
          onErrorRef.current?.(msg);
          return;
        }

        // Still pending / processing — schedule next poll
        attempt++;
        timerRef.current = setTimeout(poll, backoffDelay(attempt));
      } catch (err) {
        if (cancelled) return;

        const msg =
          err instanceof Error ? err.message : "Failed to check job status";
        setError(msg);
        setStatus("failed");
        activeJobRef.current = null;
        onErrorRef.current?.(msg);
      }
    }

    // Kick off first poll after initial delay
    timerRef.current = setTimeout(poll, backoffDelay(0));

    return () => {
      cancelled = true;
      stopPolling();
      activeJobRef.current = null;
    };
  }, [jobId, enabled, stopPolling]);

  return { status, error, downloadUrl };
}
