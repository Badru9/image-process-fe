"use client";

import React, { useState } from "react";
import { ThemeProvider } from "next-themes";
import { Toast } from "@heroui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Avoid double-fetching on mount in React 19 strict mode
            refetchOnWindowFocus: false,
            retry: 2,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Toast.Provider />
        {children}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
