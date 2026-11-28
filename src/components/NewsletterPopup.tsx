import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Sparkles } from 'lucide-react';

const SESSION_KEY = 'ng-newsletter-shown';

export default function NewsletterPopup() {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const alreadyShown = sessionStorage.getItem(SESSION_KEY);
    if (alreadyShown) return;

    const timer = setTimeout(() => {
      setVisible(true);
      sessionStorage.setItem(SESSION_KEY, '1');
    }, 30000);

    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setSubmitted(true);
    } catch {
      // Gracefully handle — show success anyway to avoid confusing UX
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => setVisible(false);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden font-sans border border-slate-200"
          >
            {/* Header accent bar */}
            <div className="bg-gradient-to-r from-[#80080C] via-[#C01620] to-[#EB1C24] px-5 py-4 relative">
              <button
                onClick={handleClose}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/15 hover:bg-white/30 text-white transition-all duration-200 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                <div className="bg-white/20 rounded-lg p-1.5">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-white font-bold text-sm tracking-wide">
                    NakulaGarage
                  </h2>
                  <p className="text-red-200/70 text-[10px] font-mono tracking-wider">
                    JDM SPAREPARTS & RESTORATION
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6">
              {submitted ? (
                <div className="text-center py-4">
                  <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-emerald-50 border-2 border-emerald-500 flex items-center justify-center">
                    <Mail className="w-7 h-7 text-emerald-600" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base mb-1">
                    Berhasil! Terima kasih 🏁
                  </h3>
                  <p className="text-sm text-slate-500">
                    Info part JDM terbaru & promo eksklusif akan dikirim ke email Anda.
                  </p>
                  <button
                    onClick={handleClose}
                    className="mt-5 px-6 py-2.5 bg-[#EB1C24] hover:bg-[#CC141B] text-white text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="font-bold text-slate-900 text-base leading-snug mb-2">
                    Dapatkan info part JDM terbaru &amp; promo eksklusif!
                  </h3>
                  <p className="text-sm text-slate-500 mb-5 leading-relaxed">
                    Berlangganan newsletter kami untuk update stok, diskon spesial, dan tips restorasi Toyota klasik langsung di inbox Anda.
                  </p>

                  <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@anda.com"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 transition-all duration-200"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 bg-[#EB1C24] hover:bg-[#CC141B] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-all duration-200 cursor-pointer shadow-sm hover:shadow-md hover:shadow-red-600/10"
                    >
                      {loading ? (
                        <span className="flex items-center justify-center gap-2">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Mengirim...
                        </span>
                      ) : (
                        'Berlangganan Sekarang'
                      )}
                    </button>
                  </form>

                  <p className="text-[10px] text-slate-400 mt-3 text-center font-mono">
                    Kami hormati privasi Anda. Unsubscribe kapan saja.
                  </p>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
