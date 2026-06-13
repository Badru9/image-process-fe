"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { uploadImage } from "@/services/api";
import { useCallback } from "react";

export function useUploadImage() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: uploadImage,
    onSuccess: (data) => {
      // Invalidate job queries so polling can start fresh
      queryClient.invalidateQueries({ queryKey: ["job", data.job_id] });
    },
  });

  const upload = useCallback(
    (file: File) => {
      return mutation.mutateAsync(file);
    },
    [mutation]
  );

  return {
    upload,
    isUploading: mutation.isPending,
    error: mutation.error?.message ?? null,
    jobId: mutation.data?.jobId ?? null,
    reset: mutation.reset,
  };
}
