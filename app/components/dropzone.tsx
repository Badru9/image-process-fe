"use client";

import { useJobPolling } from "@/hooks/useJobPolling";
import { uploadImage } from "@/services/api";
import { Button, Link, ProgressBar, toast } from "@heroui/react";
import {
  CheckCircleIcon,
  DownloadIcon,
  ImageIcon as PhImage,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileRejection, useDropzone } from "react-dropzone";
import { MAX_FILE_SIZE } from "../constants";

type JobStatus = "pending" | "processing" | "completed" | "failed";

interface UploadedFile {
  id: string;
  file: File | null;
  name: string;
  size: string;
  uploadProgress: number;
  done: boolean;
  jobId?: string;
  status?: JobStatus;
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

  const progressTimers = useRef<Record<string, ReturnType<typeof setInterval>>>(
    {},
  );

  // Cleanup progress simulation timers on unmount
  useEffect(() => {
    return () => {
      Object.values(progressTimers.current).forEach(clearInterval);
    };
  }, []);

  const simulateProgress = useCallback((id: string) => {
    let progress = 0;
    const interval = setInterval(() => {
      progress = Math.min(progress + Math.random() * 18 + 6, 100);
      setUploadedFiles((prev) =>
        prev.map((f) =>
          f.id === id
            ? {
                ...f,
                uploadProgress: Math.round(progress),
                done: progress >= 100,
              }
            : f,
        ),
      );
      if (progress >= 100) {
        clearInterval(interval);
        delete progressTimers.current[id];
      }
    }, 150);
    progressTimers.current[id] = interval;
  }, []);

  const onJobComplete = useCallback((fileId: string, downloadUrl: string) => {
    setUploadedFiles((prev) =>
      prev.map((f) =>
        f.id === fileId
          ? { ...f, status: "completed", downloadUrl, uploadProgress: 100 }
          : f,
      ),
    );
  }, []);

  const onJobError = useCallback((fileId: string, error: string) => {
    setUploadedFiles((prev) =>
      prev.map((f) =>
        f.id === fileId ? { ...f, status: "failed", error } : f,
      ),
    );
  }, []);

  const onDrop = useCallback(
    async (accepted: File[], rejections: FileRejection[]) => {
      if (rejections.length > 0) {
        toast("Unsupported format", {
          description: "Only PNG, JPG, or WEBP files are accepted.",
          variant: "danger",
        });
        return;
      }

      for (const file of accepted) {
        if (file.size > MAX_FILE_SIZE) {
          toast("File too large", {
            description: "Maximum file size is 20MB.",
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
            uploadProgress: 0,
            done: false,
            status: "pending",
          },
        ]);

        try {
          const data = await uploadImage(file);
          setUploadedFiles((prev) =>
            prev.map((f) =>
              f.id === id ? { ...f, jobId: data.job_id, status: "pending" } : f,
            ),
          );
        } catch (error) {
          console.error("Upload error:", error);
          setUploadedFiles((prev) =>
            prev.map((f) =>
              f.id === id
                ? { ...f, status: "failed", error: "Failed to upload file" }
                : f,
            ),
          );
          toast("Upload failed", {
            description: "An error occurred while uploading the file.",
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

  const handleUrlUpload = useCallback(async () => {
    const trimmed = urlValue.trim();
    if (!trimmed) return;

    try {
      new URL(trimmed);
      setUrlError("");
    } catch {
      setUrlError("Enter a valid URL.");
      return;
    }

    setUrlLoading(true);
    const id = generateId();
    const name = trimmed.split("/").pop()?.split("?")[0] || "imported-image";

    setUploadedFiles((prev) => [
      ...prev,
      { id, file: null, name, size: "—", uploadProgress: 0, done: false },
    ]);
    setUrlValue("");
    setUrlLoading(false);
    simulateProgress(id);
  }, [urlValue, simulateProgress]);

  const removeFile = useCallback((id: string) => {
    clearInterval(progressTimers.current[id]);
    delete progressTimers.current[id];
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleCancel = useCallback(() => {
    Object.values(progressTimers.current).forEach(clearInterval);
    progressTimers.current = {};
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
            {/* Dropzone area */}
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
                  <FileItem
                    key={f.id}
                    file={f}
                    onRemove={removeFile}
                    onJobComplete={onJobComplete}
                    onJobError={onJobError}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// Each FileItem independently polls its own job via useJobPolling.
// This is the idiomatic React pattern — hooks can't be called in loops,
// so each mounted FileItem is its own hook owner.

interface FileItemProps {
  file: UploadedFile;
  onRemove: (id: string) => void;
  onJobComplete: (fileId: string, downloadUrl: string) => void;
  onJobError: (fileId: string, error: string) => void;
}

function FileItem({
  file,
  onRemove,
  onJobComplete,
  onJobError,
}: FileItemProps) {
  const { status, error, downloadUrl } = useJobPolling({
    jobId: file.jobId ?? null,
    enabled:
      !!file.jobId && !["completed", "failed"].includes(file.status ?? ""),
    onComplete: (url) => {
      if (url) onJobComplete(file.id, url);
    },
    onError: (msg) => onJobError(file.id, msg),
  });

  // Determine display values — prefer live hook data, fall back to file state
  const displayStatus = status ?? file.status;
  const displayError = error ?? file.error;
  const displayDownloadUrl = downloadUrl ?? file.downloadUrl;

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-default-100 bg-background">
      {/* Thumbnail */}
      <div
        aria-hidden="true"
        className="w-10 h-10 rounded-lg bg-foreground flex items-center justify-center shrink-0"
      >
        <PhImage size={18} weight="duotone" color="white" />
      </div>

      {/* Info + status */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate mb-0.5">
          {file.name}
        </p>
        {file.jobId && (
          <p className="text-xs text-default-400 mb-1">Job ID: {file.jobId}</p>
        )}
        <p className="text-xs text-default-400 mb-1.5">{file.size}</p>

        {/* Status: pending / processing → progress bar */}
        {(displayStatus === "pending" || displayStatus === "processing") && (
          <ProgressBar
            value={file.uploadProgress}
            aria-label={`Processing ${file.name}`}
            color="accent"
            size="sm"
            className="w-full"
          >
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
        )}

        {/* Status: completed → 100% bar + download link */}
        {displayStatus === "completed" && (
          <>
            <ProgressBar
              value={100}
              aria-label={`Complete for ${file.name}`}
              color="success"
              size="sm"
              className="w-full"
            >
              <ProgressBar.Track>
                <ProgressBar.Fill />
              </ProgressBar.Track>
            </ProgressBar>
            {displayDownloadUrl && (
              <Button variant="primary" className="mt-2">
                <Link
                  href={displayDownloadUrl}
                  download={`${file.name.split(".")[0]}.webp`}
                  className="text-sm font-medium text-slate-200 no-underline"
                >
                  Download Processed Image
                  <Link.Icon
                    className="text-primary size-10"
                    aria-hidden="true"
                  >
                    <DownloadIcon weight="bold" size={16} />
                  </Link.Icon>
                </Link>
              </Button>
            )}
          </>
        )}

        {/* Status: failed → error message */}
        {displayStatus === "failed" && (
          <div className="text-xs text-danger-500 mt-1">
            {displayError || "An error occurred during processing"}
          </div>
        )}
      </div>

      <span className="text-xs text-default-400 shrink-0 min-w-8 text-right">
        {displayStatus === "completed" ? "100" : file.uploadProgress}%
      </span>

      {displayStatus === "completed" ? (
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
          aria-label={`Remove ${file.name}`}
          onPress={() => onRemove(file.id)}
          className="shrink-0 text-default-400"
        >
          <XIcon size={14} weight="bold" />
        </Button>
      )}
    </div>
  );
}
