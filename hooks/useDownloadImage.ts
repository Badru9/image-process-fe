"use client";

import { useMutation } from "@tanstack/react-query";
import { downloadImage } from "@/services/api";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useDownloadImage() {
  const mutation = useMutation({
    mutationFn: downloadImage,
    onSuccess: ({ blob, filename }) => {
      triggerDownload(blob, filename);
    },
  });

  return {
    download: (jobId: string) => mutation.mutateAsync(jobId),
    isDownloading: mutation.isPending,
    error: mutation.error?.message ?? null,
  };
}
