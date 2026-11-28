import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Trophy, Star, Award, History, Medal, TrendingUp, Shield } from 'lucide-react';

interface BadgeInfo {
  name: string;
  min: number;
  max: number;
  color: string;
  bgColor: string;
  borderColor: string;
  icon: string;
}

const BADGES: BadgeInfo[] = [
  { name: 'Bronze', min: 0, max: 100, color: 'text-amber-700', bgColor: 'bg-amber-50', borderColor: 'border-amber-300', icon: '🥉' },
  { name: 'Silver', min: 100, max: 500, color: 'text-slate-600', bgColor: 'bg-slate-50', borderColor: 'border-slate-300', icon: '🥈' },
  { name: 'Gold', min: 500, max: 1000, color: 'text-yellow-600', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-300', icon: '🥇' },
  { name: 'Platinum', min: 1000, max: Infinity, color: 'text-purple-700', bgColor: 'bg-purple-50', borderColor: 'border-purple-300', icon: '💎' },
];

interface LeaderboardEntry {
  rank: number;
  name: string;
  points: number;
  badge: string;
}

interface HistoryEntry {
  id: string;
  points: number;
  type: string;
  description: string;
  createdAt: string;
}

interface Props {
  userToken: string;
}

export default function MemberRewards({ userToken }: Props) {
  const [balance, setBalance] = useState<number>(0);
  const [badges, setBadges] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, [userToken]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${userToken}` };

      const [balanceRes, badgesRes, lbRes, histRes] = await Promise.allSettled([
        fetch('/api/rewards/balance', { headers }),
        fetch('/api/rewards/badges', { headers }),
        fetch('/api/rewards/leaderboard'),
        fetch('/api/rewards/history', { headers }),
      ]);

      if (balanceRes.status === 'fulfilled' && balanceRes.value.ok) {
        const data = await balanceRes.value.json();
        setBalance(data.balance ?? 0);
      }

      if (badgesRes.status === 'fulfilled' && badgesRes.value.ok) {
        const data = await badgesRes.value.json();
        setBadges(data.badges ?? []);
      }

      if (lbRes.status === 'fulfilled' && lbRes.value.ok) {
        const data = await lbRes.value.json();
        setLeaderboard(data.leaderboard ?? []);
      }

      if (histRes.status === 'fulfilled' && histRes.value.ok) {
        const data = await histRes.value.json();
        setHistory(data.history ?? []);
      }
    } catch (e) {
      console.error('Error fetching rewards data:', e);
    } finally {
      setLoading(false);
    }
  };

  const getCurrentBadge = (): BadgeInfo => {
    for (let i = BADGES.length - 1; i >= 0; i--) {
      if (balance >= BADGES[i].min) return BADGES[i];
    }
    return BADGES[0];
  };

  const getNextBadge = (): BadgeInfo | null => {
    const current = getCurrentBadge();
    const idx = BADGES.indexOf(current);
    return idx < BADGES.length - 1 ? BADGES[idx + 1] : null;
  };

  const getProgressPercent = (): number => {
    const current = getCurrentBadge();
    const next = getNextBadge();
    if (!next) return 100;
    const range = next.min - current.min;
    const progress = balance - current.min;
    return Math.min(100, Math.round((progress / range) * 100));
  };

  const formatPoints = (pts: number) => pts.toLocaleString('id-ID');
  const formatCurrency = (amount: number) => `Rp ${Math.round(amount).toLocaleString('id-ID')}`;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4 font-mono">
        <div className="w-10 h-10 border-4 border-[#EB1C24] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-500 animate-pulse uppercase tracking-widest">Memuat data rewards...</p>
      </div>
    );
  }

  const currentBadge = getCurrentBadge();
  const nextBadge = getNextBadge();
  const progressPercent = getProgressPercent();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="max-w-4xl mx-auto space-y-6"
    >
      {/* Points Balance Card */}
      <div className="bg-gradient-to-br from-[#80080C] via-[#C01620] to-[#EB1C24] rounded-2xl p-6 text-white shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-red-200/70 text-[10px] font-mono uppercase tracking-widest">Total Poin Anda</p>
            <h2 className="text-4xl font-black mt-1 tracking-tight font-mono">{formatPoints(balance)}</h2>
          </div>
          <div className={`w-16 h-16 rounded-2xl ${currentBadge.bgColor} flex items-center justify-center text-3xl shadow-sm border-2 ${currentBadge.borderColor}`}>
            {currentBadge.icon}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`font-bold ${currentBadge.color} bg-white/90 px-2 py-0.5 rounded-md`}>
            {currentBadge.icon} {currentBadge.name}
          </span>
          {nextBadge && (
            <>
              <span className="text-red-200/50">→</span>
              <span className="text-white/70">
                {nextBadge.icon} {nextBadge.name}: {formatPoints(nextBadge.min - balance)} poin lagi
              </span>
            </>
          )}
        </div>
      </div>

      {/* Badge Progress */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-[#EB1C24]" />
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">Progress Badge</h3>
        </div>

        {/* Progress Bar */}
        <div className="mb-5">
          <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1.5">
            <span>{currentBadge.name} ({formatPoints(balance)} pts)</span>
            {nextBadge && <span>{nextBadge.name} ({formatPoints(nextBadge.min)} pts)</span>}
          </div>
          <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-[#EB1C24] to-[#FF4D58] rounded-full"
            />
          </div>
          {!nextBadge && (
            <p className="text-[10px] text-purple-600 font-bold mt-1.5 font-mono">MAX LEVEL TERCAPAI! 🏆</p>
          )}
        </div>

        {/* Badge Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BADGES.map((badge) => {
            const isEarned = balance >= badge.min;
            return (
              <div
                key={badge.name}
                className={`rounded-xl p-3 border-2 text-center transition-all duration-200 ${
                  isEarned
                    ? `${badge.bgColor} ${badge.borderColor}`
                    : 'bg-slate-50 border-slate-200 opacity-50'
                }`}
              >
                <span className="text-2xl block mb-1">{badge.icon}</span>
                <p className={`text-xs font-bold ${isEarned ? badge.color : 'text-slate-400'}`}>{badge.name}</p>
                <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                  {badge.max === Infinity ? `≥ ${formatPoints(badge.min)}` : `${formatPoints(badge.min)}-${formatPoints(badge.max)}`}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Leaderboard */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="w-5 h-5 text-yellow-500" />
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">Leaderboard</h3>
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8 font-mono">Belum ada data leaderboard</p>
          ) : (
            <div className="flex flex-col gap-2">
              {leaderboard.map((entry) => (
                <div
                  key={entry.rank}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all duration-200 ${
                    entry.rank <= 3 ? 'bg-yellow-50/50 border-yellow-200/50' : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black font-mono ${
                    entry.rank === 1 ? 'bg-yellow-400 text-white' :
                    entry.rank === 2 ? 'bg-slate-300 text-white' :
                    entry.rank === 3 ? 'bg-amber-600 text-white' :
                    'bg-slate-100 text-slate-500'
                  }`}>
                    {entry.rank}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{entry.name}</p>
                    <p className="text-[10px] text-slate-400 font-mono">{entry.badge}</p>
                  </div>
                  <span className="text-xs font-bold text-[#EB1C24] font-mono">{formatPoints(entry.points)} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Points History */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-5 h-5 text-[#EB1C24]" />
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">Riwayat Poin</h3>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8 font-mono">Belum ada riwayat poin</p>
          ) : (
            <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    entry.type === 'EARN' || entry.type === 'BONUS'
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-red-50 text-red-500 border border-red-200'
                  }`}>
                    {entry.type === 'EARN' || entry.type === 'BONUS' ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : (
                      <Medal className="w-4 h-4" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {entry.description || entry.type}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {new Date(entry.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <span className={`text-xs font-bold font-mono shrink-0 ${
                    entry.type === 'EARN' || entry.type === 'BONUS' ? 'text-emerald-600' : 'text-red-500'
                  }`}>
                    {entry.type === 'EARN' || entry.type === 'BONUS' ? '+' : '-'}{formatPoints(entry.points)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* How It Works */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-[#EB1C24]" />
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">Cara Kerja Rewards</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EB1C24] text-white flex items-center justify-center text-xs font-black shrink-0">1</div>
            <div>
              <p className="text-xs font-bold text-slate-800">Beli Part JDM</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Setiap pembelian Rp 10.000 = 1 poin</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EB1C24] text-white flex items-center justify-center text-xs font-black shrink-0">2</div>
            <div>
              <p className="text-xs font-bold text-slate-800">Kumpulkan Poin</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Poin otomatis masuk setelah pesanan selesai</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EB1C24] text-white flex items-center justify-center text-xs font-black shrink-0">3</div>
            <div>
              <p className="text-xs font-bold text-slate-800">Naikkan Badge</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Bronze → Silver → Gold → Platinum</p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
