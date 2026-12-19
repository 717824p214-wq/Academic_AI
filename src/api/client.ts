import { ApiResponse, ApiError } from './types';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { AuthSession } from '../types/auth';

/**
 * Backend-ready HTTP Client Abstraction.
 * In Module 1, mock services handle local state via localStorage.
 * When real backend is connected, mock services delegate to this client without changing UI.
 */
class ApiClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = (import.meta as any).env?.VITE_API_BASE_URL || '/api';
  }

  private getAuthHeader(): Record<string, string> {
    const session = storage.get<AuthSession | null>(STORAGE_KEYS.AUTH, null);
    if (session?.token) {
      return { Authorization: `Bearer ${session.token}` };
    }
    return {};
  }

  async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.getAuthHeader(),
      ...(options.headers as Record<string, string> | undefined),
    };

    try {
      const response = await fetch(url, { ...options, headers });
      const data = await response.json();

      if (!response.ok) {
        const error: ApiError = {
          message: data.message || `HTTP error ${response.status}`,
          statusCode: response.status,
          errors: data.errors,
        };
        throw error;
      }

      return data as ApiResponse<T>;
    } catch (err: any) {
      if (err.statusCode) throw err;
      throw {
        message: err.message || 'Network communication error',
        statusCode: 500,
      } as ApiError;
    }
  }

  get<T>(endpoint: string, headers?: Record<string, string>) {
    return this.request<T>(endpoint, { method: 'GET', headers });
  }

  post<T>(endpoint: string, body?: unknown, headers?: Record<string, string>) {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  }

  put<T>(endpoint: string, body?: unknown, headers?: Record<string, string>) {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  }

  delete<T>(endpoint: string, headers?: Record<string, string>) {
    return this.request<T>(endpoint, { method: 'DELETE', headers });
  }
}

export const apiClient = new ApiClient();
