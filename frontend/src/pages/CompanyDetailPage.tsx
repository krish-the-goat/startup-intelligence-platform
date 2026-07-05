import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Globe, Loader2 } from 'lucide-react';
import type { Company } from '../types';
import { getCompanyStatus } from '../api/client';
import ChatPanel from '../components/ChatPanel';
import StatusBadge from '../components/StatusBadge';

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [company, setCompany] = useState<Company | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;

    const fetchCompany = async () => {
      try {
        const data = await getCompanyStatus(id);
        setCompany(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load company');
      } finally {
        setIsLoading(false);
      }
    };

    fetchCompany();
  }, [id]);

  // Poll while pending
  useEffect(() => {
    if (!id || !company || company.status !== 'pending') return;

    const interval = setInterval(async () => {
      try {
        const data = await getCompanyStatus(id);
        setCompany(data);
      } catch {
        // Silently ignore polling errors
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [id, company]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-sm text-text-secondary">Loading company data…</p>
        </div>
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-error mb-4">{error || 'Company not found'}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="text-sm text-primary-hover hover:text-primary transition-colors"
          >
            ← Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Company Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 border-b border-border-light/50 glass-strong"
      >
        <div className="flex items-center gap-4 max-w-5xl mx-auto">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-lighter transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-xl font-bold text-text-primary truncate">{company.name}</h1>
              <StatusBadge status={company.status} />
            </div>
            <div className="flex items-center gap-4 text-sm text-text-secondary">
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>{company.domain}</span>
              </div>
              {company.industry && (
                <span className="px-2 py-0.5 rounded-full bg-surface-lighter/80 text-xs">
                  {company.industry}
                </span>
              )}
              {company.funding_stage && (
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">
                  {company.funding_stage}
                </span>
              )}
            </div>
          </div>

          {/* Source status summary */}
          {company.sources && company.sources.length > 0 && (
            <div className="hidden md:flex items-center gap-2">
              {company.sources.map((s, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-lighter/50 text-xs"
                  title={`${s.source}: ${s.status}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      s.status === 'ready'
                        ? 'bg-success'
                        : s.status === 'pending'
                        ? 'bg-warning'
                        : 'bg-error'
                    }`}
                  />
                  <span className="text-text-muted capitalize">{s.source}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* Chat Panel */}
      <div className="flex-1 max-w-5xl mx-auto w-full overflow-hidden">
        {company.status === 'pending' ? (
          <div className="flex items-center justify-center h-full">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center"
            >
              <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-text-primary mb-2">
                Gathering Intelligence
              </h3>
              <p className="text-sm text-text-secondary max-w-sm">
                We're collecting data from multiple sources. This usually takes 1–2 minutes.
                The chat will be available once processing completes.
              </p>
            </motion.div>
          </div>
        ) : (
          <ChatPanel companyId={company.id} />
        )}
      </div>
    </div>
  );
}
