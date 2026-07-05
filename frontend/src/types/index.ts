export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface Subscription {
  plan: 'free' | 'pro' | 'enterprise';
  queries_remaining: number;
  queries_limit: number;
  renewal_date: string;
}

export interface SourceStatus {
  source: string;
  status: 'pending' | 'ready' | 'error';
  url?: string;
  error_message?: string;
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  status: 'pending' | 'ready' | 'error';
  sources: SourceStatus[];
  added_at: string;
  summary?: string;
  industry?: string;
  funding_stage?: string;
  employee_count?: string;
}

export interface WatchlistEntry {
  id: string;
  company: Company;
  added_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thoughts?: string[];
  sources?: SourceCitation[];
  timestamp: string;
  isStreaming?: boolean;
}

export interface SourceCitation {
  title: string;
  url: string;
  snippet?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}
