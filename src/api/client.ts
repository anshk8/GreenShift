/**
 * api/client.ts
 * Shared Axios client and typed request helper.
 */

import axios, { AxiosError, type AxiosRequestConfig } from "axios";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";

const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 20000,
});

function extractApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = (error as AxiosError<{ detail?: string }>).response?.data?.detail;
    if (detail) return detail;

    const status = error.response?.status;
    if (status) return `API error ${status}`;
  }

  return error instanceof Error ? error.message : "Unknown API error";
}

async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const response = await apiClient.request<T>(config);
    return response.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

export default apiRequest;
