interface StatusBadgeProps {
  status: 'pending' | 'ready' | 'error';
  size?: 'sm' | 'md';
}

const statusConfig = {
  pending: {
    label: 'Processing',
    bg: 'bg-warning/15',
    text: 'text-warning',
    dot: 'bg-warning',
    animate: true,
  },
  ready: {
    label: 'Ready',
    bg: 'bg-success/15',
    text: 'text-success',
    dot: 'bg-success',
    animate: false,
  },
  error: {
    label: 'Error',
    bg: 'bg-error/15',
    text: 'text-error',
    dot: 'bg-error',
    animate: false,
  },
};

export default function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const config = statusConfig[status];
  const sizeClasses = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-xs px-2.5 py-1';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ${config.bg} ${config.text} ${sizeClasses}`}
    >
      <span className="relative flex h-2 w-2">
        {config.animate && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full ${config.dot} opacity-75`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${config.dot}`} />
      </span>
      {config.label}
    </span>
  );
}
