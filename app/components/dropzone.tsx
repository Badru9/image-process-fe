"use client";

import {
  Button,
  FieldError,
  Input,
  ProgressBar,
  TextField,
  toast,
} from "@heroui/react";
import {
  CheckCircleIcon,
  ImageIcon as PhImage,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { FileRejection, useDropzone } from "react-dropzone";
import { getJobStatus, uploadImage } from "@/services/api";

interface UploadedFile {
  id: string;
  file: File | null;
  name: string;
  size: string;
  progress: number;
  done: boolean;
  jobId?: string;
  status?: "pending" | "processing" | "completed" | "failed";
  error?: string;
  downloadUrl?: string;
}

function formatSize(bytes: number): string {
  if (bytes >= 1_048_576) return `${Math.round(bytes / 1_048_576)} MB`;
  if (bytes >= 1_024) return `${Math.round(bytes / 1_024)} KB`;
  return `${bytes} B`;
}

function generateId(): string {
  return Math.random().toString(36).slice(2, 9);
}

interface DropzoneProps {
  onUpload?: (files: UploadedFile[]) => void;
}

export default function Dropzone({ onUpload }: DropzoneProps) {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [urlValue, setUrlValue] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState("");
  const progressRefs = useRef<Record<string, ReturnType<typeof setInterval>>>(
    {},
  );

  // ── Simulate upload progress ──────────────────────────────────────────────

  const simulateProgress = useCallback((id: string) => {
    let progress = 0;
    const interval = setInterval(() => {
      progress = Math.min(progress + Math.random() * 18 + 6, 100);
      setUploadedFiles((prev) =>
        prev.map((f) =>
          f.id === id
            ? { ...f, progress: Math.round(progress), done: progress >= 100 }
            : f,
        ),
      );
      if (progress >= 100) {
        clearInterval(interval);
        delete progressRefs.current[id];
      }
    }, 150);
    progressRefs.current[id] = interval;
  }, []);

  const pollJobStatus = useCallback(async (fileId: string, jobId: string) => {
    const interval = setInterval(async () => {
      try {
        const data = await getJobStatus(jobId);
        setUploadedFiles((prev) =>
          prev.map((f) =>
            f.id === fileId
              ? {
                  ...f,
                  status: data.status,
                  progress:
                    data.progress ||
                    (data.status === "completed" ? 100 : f.progress),
                  error: data.error,
                  downloadUrl: data.downloadUrl,
                }
              : f,
          ),
        );

        // Stop polling if job is completed or failed
        if (data.status === "completed" || data.status === "failed") {
          clearInterval(interval);
        }
      } catch (error) {
        console.error("Error polling job status:", error);
        setUploadedFiles((prev) =>
          prev.map((f) =>
            f.id === fileId
              ? { ...f, status: "failed", error: "Gagal memeriksa status job" }
              : f,
          ),
        );
        clearInterval(interval);
      }
    }, 2000); // Poll every 2 seconds

    // Store interval to clear it later if needed
    // In a real app, you might want to store this in a ref or cleanup properly
  }, []);

  const onDrop = useCallback(
    async (accepted: File[], rejections: FileRejection[]) => {
      if (rejections.length > 0) {
        toast("Format tidak didukung", {
          description: "Hanya file PNG, JPG, atau WEBP yang diterima.",
          variant: "danger",
        });
        return;
      }

      // Process each file
      for (const file of accepted) {
        // Validate file size (max 20MB)
        if (file.size > 20 * 1024 * 1024) {
          toast("File terlalu besar", {
            description: "Maksimal ukuran file adalah 20MB.",
            variant: "danger",
          });
          continue;
        }

        const id = generateId();
        setUploadedFiles((prev) => [
          ...prev,
          {
            id,
            file,
            name: file.name,
            size: formatSize(file.size),
            progress: 0,
            done: false,
            status: "pending",
          },
        ]);

        try {
          // Upload file to backend
          const data = await uploadImage(file);
          const jobId = data.jobId;

          // Update file with jobId
          setUploadedFiles((prev) =>
            prev.map((f) =>
              f.id === id ? { ...f, jobId, status: "pending" } : f,
            ),
          );

          // Start polling for job status
          pollJobStatus(id, jobId);
        } catch (error) {
          console.error("Upload error:", error);
          setUploadedFiles((prev) =>
            prev.map((f) =>
              f.id === id
                ? { ...f, status: "failed", error: "Gagal mengupload file" }
                : f,
            ),
          );
          toast("Upload gagal", {
            description: "Terjadi kesalahan saat mengupload file.",
            variant: "danger",
          });
        }
      }
    },
    [],
  );

  const { getRootProps, getInputProps, isDragAccept, isDragReject } =
    useDropzone({
      onDrop,
      accept: {
        "image/png": [".png"],
        "image/jpeg": [".jpg", ".jpeg"],
        "image/webp": [".webp"],
      },
    });

  // ── URL upload ────────────────────────────────────────────────────────────

  const handleUrlUpload = useCallback(async () => {
    const trimmed = urlValue.trim();
    if (!trimmed) return;

    try {
      new URL(trimmed);
      setUrlError("");
    } catch {
      setUrlError("Masukkan URL yang valid.");
      return;
    }

    setUrlLoading(true);
    const id = generateId();
    const name = trimmed.split("/").pop()?.split("?")[0] || "imported-image";

    setUploadedFiles((prev) => [
      ...prev,
      { id, file: null, name, size: "—", progress: 0, done: false },
    ]);
    setUrlValue("");
    setUrlLoading(false);
    simulateProgress(id);
  }, [urlValue, simulateProgress]);

  const removeFile = useCallback((id: string) => {
    clearInterval(progressRefs.current[id]);
    delete progressRefs.current[id];
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleCancel = useCallback(() => {
    Object.values(progressRefs.current).forEach(clearInterval);
    progressRefs.current = {};
    setUploadedFiles([]);
    setUrlValue("");
    setUrlError("");
  }, []);

  const dropzoneBorderClass = isDragAccept
    ? "border-success-400"
    : isDragReject
      ? "border-danger-400"
      : "border-default-300";

  const dropzoneBgClass = isDragAccept
    ? "bg-success-50"
    : isDragReject
      ? "bg-danger-50"
      : "bg-default-50 hover:bg-default-100";

  return (
    <>
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-130 bg-background rounded-2xl shadow-md overflow-hidden border border-default-200">
          <div className="px-6 py-5 border-b border-default-100">
            <h1 className="text-base font-semibold text-foreground">
              Upload Photos
            </h1>
          </div>

          <div className="px-6 py-5 space-y-4">
            <div
              {...getRootProps()}
              role="button"
              tabIndex={0}
              aria-label="Drag and drop images here, or click to browse"
              className={[
                "border-2 border-dashed rounded-xl px-5 py-8",
                "text-center cursor-pointer transition-colors duration-200",
                dropzoneBorderClass,
                dropzoneBgClass,
              ].join(" ")}
            >
              <input {...getInputProps()} />

              <div
                aria-hidden="true"
                className="w-14 h-14 mx-auto mb-3 rounded-2xl flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, #dbeafe 0%, #bfdbfe 50%, #c7d2fe 100%)",
                }}
              >
                <PhImage size={28} weight="duotone" color="#3b82f6" />
              </div>

              <p className="text-sm font-medium text-foreground mb-1">
                Drop your image here, or{" "}
                <span className="text-primary cursor-pointer">browse</span>
              </p>
              <p className="text-xs text-default-400">
                Supports: PNG, JPG, JPEG, WEBP
              </p>
            </div>

            {/* File list */}
            {uploadedFiles.length > 0 && (
              <div className="space-y-2">
                {uploadedFiles.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-default-100 bg-background"
                  >
                    {/* Thumbnail */}
                    <div
                      aria-hidden="true"
                      className="w-10 h-10 rounded-lg bg-foreground flex items-center justify-center shrink-0"
                    >
                      <PhImage size={18} weight="duotone" color="white" />
                    </div>

                    {/* Info + progress bar */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate mb-0.5">
                        {f.name}
                      </p>
                      {f.jobId && (
                        <p className="text-xs text-default-400 mb-1">
                          Job ID: {f.jobId}
                        </p>
                      )}
                      <p className="text-xs text-default-400 mb-1.5">
                        {f.size}
                      </p>

                      {/* Status-based UI */}
                      {f.status === "processing" && (
                        <ProgressBar
                          value={f.progress}
                          aria-label={`Processing ${f.name}`}
                          color="accent"
                          size="sm"
                          className="w-full"
                        >
                          <ProgressBar.Track>
                            <ProgressBar.Fill />
                          </ProgressBar.Track>
                        </ProgressBar>
                      )}

                      {f.status === "completed" && (
                        <>
                          <ProgressBar
                            value={100}
                            aria-label={`Upload complete for ${f.name}`}
                            color="success"
                            size="sm"
                            className="w-full"
                          >
                            <ProgressBar.Track>
                              <ProgressBar.Fill />
                            </ProgressBar.Track>
                          </ProgressBar>
                          {f.downloadUrl && (
                            <a
                              href={f.downloadUrl}
                              download={`${f.name.split(".")[0]}.webp`}
                              className="text-sm font-medium text-primary mt-2 block"
                            >
                              Download Processed Image
                            </a>
                          )}
                        </>
                      )}

                      {f.status === "failed" && (
                        <div className="text-xs text-danger-500 mt-1">
                          {f.error || "Terjadi kesalahan saat memproses gambar"}
                        </div>
                      )}

                      {f.status === "pending" && (
                        <ProgressBar
                          value={f.progress}
                          aria-label={`Upload progress for ${f.name}`}
                          color={f.done ? "success" : "accent"}
                          size="sm"
                          className="w-full"
                        >
                          <ProgressBar.Track>
                            <ProgressBar.Fill />
                          </ProgressBar.Track>
                        </ProgressBar>
                      )}
                    </div>

                    <span className="text-xs text-default-400 shrink-0 min-w-8 text-right">
                      {f.progress}%
                    </span>

                    {f.done ? (
                      <CheckCircleIcon
                        size={20}
                        weight="fill"
                        className="text-success-500 shrink-0"
                        aria-label="Upload complete"
                      />
                    ) : (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="tertiary"
                        aria-label={`Remove ${f.name}`}
                        onPress={() => removeFile(f.id)}
                        className="shrink-0 text-default-400"
                      >
                        <XIcon size={14} weight="bold" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-default-100" />
              <span className="text-xs text-default-400">or</span>
              <div className="flex-1 h-px bg-default-100" />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">
                Import from URL
              </p>
              <div className="flex gap-2 items-start">
                <TextField
                  className="flex-1"
                  isInvalid={!!urlError}
                  value={urlValue}
                  onChange={setUrlValue}
                  onKeyDown={(e) => e.key === "Enter" && handleUrlUpload()}
                  aria-label="Image URL to import"
                >
                  <Input
                    type="url"
                    placeholder="Add file URL"
                    onFocus={() => {
                      if (urlError) setUrlError("");
                    }}
                  />
                  {urlError && <FieldError>{urlError}</FieldError>}
                </TextField>

                <Button
                  variant="secondary"
                  onPress={handleUrlUpload}
                  isDisabled={!urlValue.trim()}
                  isPending={urlLoading}
                  className="shrink-0"
                >
                  Upload
                </Button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end px-6 py-4 border-t border-default-100">
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onPress={handleCancel}
                className="font-medium"
              >
                Cancel
              </Button>

              <Button
                onPress={handleCancel}
                isDisabled={uploadedFiles.length === 0}
              >
                Submit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
