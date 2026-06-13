import axios from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30_000,
});

api.interceptors.request.use((config) => {
  // Attach auth token when needed
  // const token = getAuthToken();
  // if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const message =
      error.response?.data?.error || error.message || "Request failed";

    console.log("message", message);

    return Promise.reject(new Error(message));
  },
);

export interface JobStatus {
  job_id: string;
  status: "pending" | "processing" | "completed" | "failed";
  download_url?: string;
  error?: string;
}

export interface UploadResponse {
  job_id: string;
  status: "pending";
}

export interface DownloadResponse {
  blob: Blob;
  filename: string;
}

export async function uploadImage(file: File): Promise<UploadResponse> {
  const formData = new FormData();

  console.log("image", file);
  formData.append("image", file);

  const { data } = await api.post<UploadResponse>("/api/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

  return data;
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const { data } = await api.get<JobStatus>(`/api/jobs/${jobId}/status`);

  // Backend returns relative URLs (e.g. "/api/download/abc") —
  // prepend the backend origin so the frontend can reach it.
  if (data.download_url && !data.download_url.startsWith("http")) {
    data.download_url = `${API_BASE}${data.download_url}`;
  }

  return data;
}

export async function downloadImage(jobId: string): Promise<DownloadResponse> {
  const { data, headers } = await api.get<Blob>(`/api/download/${jobId}`, {
    responseType: "blob",
  });

  const contentDisposition = headers["content-disposition"];
  const filename = contentDisposition
    ? contentDisposition.split("filename=")[1]?.replace(/"/g, "") || "result"
    : "result";

  return { blob: data, filename };
}
