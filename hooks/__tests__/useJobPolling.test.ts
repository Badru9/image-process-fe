import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useJobPolling } from "@/hooks/useJobPolling";

// ── Mock the API module ─────────────────────────────────────────────────────

vi.mock("@/services/api", () => ({
  getJobStatus: vi.fn(),
}));

import { getJobStatus } from "@/services/api";

const mockGetJobStatus = vi.mocked(getJobStatus);

// ── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();
  mockGetJobStatus.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useJobPolling", () => {
  it("does nothing when jobId is null", () => {
    const { result } = renderHook(() => useJobPolling({ jobId: null }));

    expect(result.current.status).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.downloadUrl).toBeNull();
    expect(mockGetJobStatus).not.toHaveBeenCalled();
  });

  it("does nothing when enabled is false", () => {
    const { result } = renderHook(() =>
      useJobPolling({ jobId: "job-123", enabled: false }),
    );

    expect(result.current.status).toBeNull();
    expect(mockGetJobStatus).not.toHaveBeenCalled();
  });

  it("sets status to pending immediately and starts polling", async () => {
    mockGetJobStatus.mockResolvedValue({
      job_id: "job-123",
      status: "pending",
    });

    const { result } = renderHook(() =>
      useJobPolling({ jobId: "job-123" }),
    );

    // Status is set to "pending" immediately on mount
    expect(result.current.status).toBe("pending");
    expect(mockGetJobStatus).not.toHaveBeenCalled();

    // First poll fires after 1s
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(mockGetJobStatus).toHaveBeenCalledOnce();
    expect(mockGetJobStatus).toHaveBeenCalledWith("job-123");
  });

  it("polls through pending → processing → completed with backoff", async () => {
    mockGetJobStatus
      .mockResolvedValueOnce({ job_id: "job-123", status: "pending" })
      .mockResolvedValueOnce({ job_id: "job-123", status: "processing" })
      .mockResolvedValueOnce({
        job_id: "job-123",
        status: "completed",
        download_url: "/api/download/job-123",
      });

    const onComplete = vi.fn();
    const { result } = renderHook(() =>
      useJobPolling({ jobId: "job-123", onComplete }),
    );

    // Immediately pending
    expect(result.current.status).toBe("pending");

    // First poll at 1s
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(mockGetJobStatus).toHaveBeenCalledTimes(1);

    // Second poll at +2s (backoff attempt=1)
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(result.current.status).toBe("processing");
    expect(mockGetJobStatus).toHaveBeenCalledTimes(2);

    // Third poll at +4s (backoff attempt=2) → completed
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(result.current.status).toBe("completed");
    expect(result.current.downloadUrl).toBe("/api/download/job-123");
    expect(onComplete).toHaveBeenCalledWith("/api/download/job-123");

    // No more polling after terminal state
    const calls = mockGetJobStatus.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(mockGetJobStatus).toHaveBeenCalledTimes(calls);
  });

  it("stops polling on failed with error message", async () => {
    mockGetJobStatus.mockResolvedValueOnce({
      job_id: "job-123",
      status: "failed",
      error: "Image corrupted",
    });

    const onError = vi.fn();
    const { result } = renderHook(() =>
      useJobPolling({ jobId: "job-123", onError }),
    );

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.status).toBe("failed");
    expect(result.current.error).toBe("Image corrupted");
    expect(onError).toHaveBeenCalledWith("Image corrupted");

    // No more polling
    const calls = mockGetJobStatus.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(mockGetJobStatus).toHaveBeenCalledTimes(calls);
  });

  it("handles API errors gracefully", async () => {
    mockGetJobStatus.mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() =>
      useJobPolling({ jobId: "job-123" }),
    );

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.status).toBe("failed");
    expect(result.current.error).toBe("Network error");
  });

  it("cleans up timers on unmount", async () => {
    mockGetJobStatus.mockResolvedValue({
      job_id: "job-123",
      status: "processing",
    });

    const { unmount } = renderHook(() =>
      useJobPolling({ jobId: "job-123" }),
    );

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(mockGetJobStatus).toHaveBeenCalledOnce();

    unmount();

    // Advancing timers after unmount should not trigger more calls
    const calls = mockGetJobStatus.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(mockGetJobStatus).toHaveBeenCalledTimes(calls);
  });

  it("does not duplicate polls for same jobId on re-render", async () => {
    mockGetJobStatus.mockResolvedValue({
      job_id: "job-123",
      status: "processing",
    });

    const { rerender } = renderHook(
      ({ jobId }) => useJobPolling({ jobId }),
      { initialProps: { jobId: "job-123" as string | null } },
    );

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(mockGetJobStatus).toHaveBeenCalledOnce();

    // Re-render with same jobId — should NOT create a second loop
    rerender({ jobId: "job-123" });
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    // Only 2 calls: initial 1s poll + 2s backoff
    expect(mockGetJobStatus).toHaveBeenCalledTimes(2);
  });

  it("caps backoff delay at 10 seconds", async () => {
    mockGetJobStatus.mockResolvedValue({
      job_id: "job-123",
      status: "processing",
    });

    renderHook(() => useJobPolling({ jobId: "job-123" }));

    // attempt 0: 1s, 1: 2s, 2: 4s, 3: 8s, 4: 10s (capped), 5: 10s (capped)
    for (let i = 0; i < 6; i++) {
      const delay = Math.min(1000 * 2 ** i, 10000);
      await act(() => vi.advanceTimersByTimeAsync(delay));
      expect(mockGetJobStatus).toHaveBeenCalledTimes(i + 1);
    }
  });
});
