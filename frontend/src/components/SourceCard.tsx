import { ExternalLink } from 'lucide-react';
import type { SourceCitation } from '../types';

interface SourceCardProps {
  source: SourceCitation;
}

export default function SourceCard({ source }: SourceCardProps) {
  const hostname = (() => {
    try {
      return new URL(source.url).hostname.replace('www.', '');
    } catch {
      return source.url;
    }
  })();

  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-3 p-3 rounded-lg bg-surface-light/60 border border-border-light
                 hover:border-primary/40 hover:bg-surface-light transition-all duration-200"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate group-hover:text-primary-hover transition-colors">
          {source.title}
        </p>
        <p className="text-xs text-text-muted mt-0.5 truncate">{hostname}</p>
        {source.snippet && (
          <p className="text-xs text-text-secondary mt-1.5 line-clamp-2 leading-relaxed">
            {source.snippet}
          </p>
        )}
      </div>

      <ExternalLink className="w-3.5 h-3.5 text-text-muted group-hover:text-primary-hover shrink-0 mt-0.5 transition-colors" />
    </a>
  );
}
