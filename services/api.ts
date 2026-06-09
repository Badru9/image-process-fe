const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface JobStatus {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress: number;
  error?: string;
  downloadUrl?: string;
  createdAt: string;
  completedAt?: string;
  failedAt?: string;
}

export async function uploadImage(file: File): Promise<{ jobId: string }> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Upload failed');
  }

  return res.json();
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/api/job/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to get job status');
  }

  return res.json();
}

export async function downloadImage(jobId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/download/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Download failed');
  }

  return res.blob();
}
