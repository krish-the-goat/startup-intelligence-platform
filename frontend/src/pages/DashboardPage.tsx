import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Building2, Activity, CheckCircle2, AlertCircle } from 'lucide-react';
import type { WatchlistEntry } from '../types';
import * as api from '../api/client';
import CompanyCard from '../components/CompanyCard';
import AddCompanyModal from '../components/AddCompanyModal';
import EmptyState from '../components/EmptyState';

export default function DashboardPage() {
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchWatchlist = useCallback(async () => {
    try {
      const data = await api.getWatchlist();
      setWatchlist(data);
    } catch (err) {
      console.error('Failed to fetch watchlist:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchWatchlist();
  }, [fetchWatchlist]);

  // Poll for pending companies
  useEffect(() => {
    const hasPending = watchlist.some((w) => w.company.status === 'pending');
    if (!hasPending) return;

    const interval = setInterval(fetchWatchlist, 10000);
    return () => clearInterval(interval);
  }, [watchlist, fetchWatchlist]);

  const handleAddCompany = async (name: string, domain: string) => {
    const entry = await api.addCompany(name, domain);
    setWatchlist((prev) => [entry, ...prev]);
  };

  const handleDelete = async (entryId: string) => {
    try {
      await api.removeFromWatchlist(entryId);
      setWatchlist((prev) => prev.filter((w) => w.id !== entryId));
    } catch (err) {
      console.error('Failed to delete:', err);
    }
  };

  // Stats
  const totalCompanies = watchlist.length;
  const readyCompanies = watchlist.filter((w) => w.company.status === 'ready').length;
  const pendingCompanies = watchlist.filter((w) => w.company.status === 'pending').length;
  const errorCompanies = watchlist.filter((w) => w.company.status === 'error').length;

  const stats = [
    { label: 'Total Companies', value: totalCompanies, icon: Building2, color: 'text-primary-hover' },
    { label: 'Ready', value: readyCompanies, icon: CheckCircle2, color: 'text-success' },
    { label: 'Processing', value: pendingCompanies, icon: Activity, color: 'text-warning' },
    { label: 'Errors', value: errorCompanies, icon: AlertCircle, color: 'text-error' },
  ];

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between mb-8"
      >
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Dashboard</h1>
          <p className="text-sm text-text-secondary mt-1">
            Track and research startups with AI-powered intelligence
          </p>
        </div>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-primary text-white font-medium text-sm
                     hover:shadow-lg hover:shadow-primary/25 transition-all duration-200"
        >
          <Plus className="w-4 h-4" />
          Add Company
        </motion.button>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="glass rounded-xl p-4"
          >
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg bg-surface-lighter/50 ${stat.color}`}>
                <stat.icon className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-text-primary">{stat.value}</p>
                <p className="text-xs text-text-muted">{stat.label}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Company Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-text-secondary">Loading your watchlist…</p>
          </div>
        </div>
      ) : watchlist.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No companies yet"
          description="Start by adding a company to your watchlist. We'll gather intelligence and let you ask AI-powered questions."
          action={
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl gradient-primary text-white font-medium text-sm
                         hover:shadow-lg hover:shadow-primary/25 transition-all duration-200"
            >
              <Plus className="w-4 h-4" />
              Add Your First Company
            </motion.button>
          }
        />
      ) : (
        <motion.div layout className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          <AnimatePresence>
            {watchlist.map((entry) => (
              <CompanyCard key={entry.id} entry={entry} onDelete={handleDelete} />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Modal */}
      <AddCompanyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleAddCompany}
      />
    </div>
  );
}
