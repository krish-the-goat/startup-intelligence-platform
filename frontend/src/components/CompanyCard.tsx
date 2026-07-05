import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trash2, Globe, ArrowRight } from 'lucide-react';
import type { WatchlistEntry } from '../types';
import StatusBadge from './StatusBadge';

interface CompanyCardProps {
  entry: WatchlistEntry;
  onDelete: (entryId: string) => void;
}

export default function CompanyCard({ entry, onDelete }: CompanyCardProps) {
  const navigate = useNavigate();
  const { company } = entry;

  const readySources = company.sources?.filter((s) => s.status === 'ready').length ?? 0;
  const totalSources = company.sources?.length ?? 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10, scale: 0.95 }}
      whileHover={{
        scale: 1.02,
        boxShadow: '0 0 30px rgba(99, 102, 241, 0.15), 0 8px 32px rgba(0,0,0,0.3)',
      }}
      transition={{ duration: 0.2 }}
      className="glass rounded-2xl p-5 cursor-pointer group relative overflow-hidden"
      onClick={() => navigate(`/company/${company.id}`)}
    >
      {/* Subtle gradient overlay on hover */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

      <div className="relative z-10">
        {/* Header row */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-text-primary group-hover:text-primary-hover transition-colors truncate">
              {company.name}
            </h3>
            <div className="flex items-center gap-1.5 mt-1">
              <Globe className="w-3.5 h-3.5 text-text-muted" />
              <span className="text-sm text-text-secondary truncate">{company.domain}</span>
            </div>
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(entry.id);
            }}
            className="p-2 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-all duration-200 opacity-0 group-hover:opacity-100"
            title="Remove from watchlist"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Industry & Funding badges */}
        {(company.industry || company.funding_stage) && (
          <div className="flex flex-wrap gap-2 mb-3">
            {company.industry && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-surface-lighter/80 text-text-secondary">
                {company.industry}
              </span>
            )}
            {company.funding_stage && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                {company.funding_stage}
              </span>
            )}
          </div>
        )}

        {/* Summary */}
        {company.summary && (
          <p className="text-sm text-text-secondary line-clamp-2 mb-4 leading-relaxed">
            {company.summary}
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-border-light/50">
          <div className="flex items-center gap-3">
            <StatusBadge status={company.status} size="sm" />
            {totalSources > 0 && (
              <span className="text-xs text-text-muted">
                {readySources}/{totalSources} sources
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 text-xs text-text-muted group-hover:text-primary-hover transition-colors">
            <span>Explore</span>
            <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
