import axios from 'axios';
import type {
  AuthResponse,
  User,
  WatchlistEntry,
  Company,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Auth interceptor — attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth interceptor — handle 401 responses
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// ─── Auth ───────────────────────────────────────────────
export async function signup(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/signup', { email, password });
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  return data;
}

export async function getMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me');
  return data;
}

// ─── Watchlist ──────────────────────────────────────────
export async function getWatchlist(): Promise<WatchlistEntry[]> {
  const { data } = await api.get<unknown[]>('/watchlist');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return data.map((item: any) => ({
    id: item.id,
    added_at: item.created_at,
    company: {
      id: item.company_id,
      name: item.company_name,
      domain: item.company_domain,
      status: item.status,
      sources: [],
      added_at: item.created_at,
    },
  }));
}

export async function addCompany(name: string, domain: string): Promise<WatchlistEntry> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await api.post<any>('/watchlist/add', { name, domain });
  return {
    id: data.id,
    added_at: new Date().toISOString(),
    company: {
      id: data.company_id,
      name: data.company_name,
      domain: data.company_domain,
      status: data.status,
      sources: [],
      added_at: new Date().toISOString(),
    },
  };
}

export async function removeFromWatchlist(entryId: string): Promise<void> {
  await api.delete(`/watchlist/${entryId}`);
}

export async function getCompanyStatus(companyId: string): Promise<Company> {
  const { data } = await api.get<Company>(`/company/${companyId}/status`);
  return data;
}

// ─── Streaming Chat ─────────────────────────────────────
export interface StreamCallbacks {
  onToken: (token: string) => void;
  onThought?: (thought: string) => void;
  onSources: (sources: { title: string; url: string; snippet?: string }[]) => void;
  onDone: () => void;
  onError: (error: string) => void;
}

export async function streamQuery(
  companyId: string,
  query: string,
  callbacks: StreamCallbacks
): Promise<void> {
  const token = localStorage.getItem('auth_token');

  const response = await fetch(`/api/query/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ company_id: companyId, question: query }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    callbacks.onError(errorText || `Request failed with status ${response.status}`);
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    callbacks.onError('No response stream available');
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const payload = trimmed.slice(6);
        if (payload === '[DONE]') {
          callbacks.onDone();
          return;
        }

        try {
          const parsed = JSON.parse(payload);
          if (parsed.event === 'token' || parsed.type === 'token') {
            callbacks.onToken(parsed.data || parsed.content);
          } else if (parsed.event === 'thought') {
            callbacks.onThought?.(parsed.data);
          } else if (parsed.type === 'sources') {
            callbacks.onSources(parsed.sources);
          } else if (parsed.type === 'error') {
            callbacks.onError(parsed.message);
          }
        } catch {
          // Skip malformed JSON lines
        }
      }
    }
    callbacks.onDone();
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : 'Stream interrupted');
  }
}

export default api;
