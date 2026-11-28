import React, { useState, useRef, useEffect, useCallback } from 'react';

interface Prize {
  name: string;
  type: string;
  value: number;
}

const SEGMENTS: { label: string; color: string; icon: string }[] = [
  { label: '5%', color: '#EB1C24', icon: '🏷️' },
  { label: '10%', color: '#1a1a1a', icon: '🏷️' },
  { label: '15%', color: '#EB1C24', icon: '🏷️' },
  { label: 'FREE\nSHIP', color: '#222', icon: '📦' },
  { label: 'MERCH', color: '#C01620', icon: '👕' },
  { label: 'JACKPOT\nRp500k', color: '#FFD700', icon: '💰' },
  { label: 'SORRY', color: '#333', icon: '🔄' },
  { label: 'SORRY', color: '#EB1C24', icon: '🔄' },
];

const SEGMENT_ANGLE = 360 / SEGMENTS.length;

export default function LuckyDrawWheel({ token }: { token: string | null }) {
  const [canSpin, setCanSpin] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [wonPrize, setWonPrize] = useState<Prize | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const wheelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startAngle: number; startRotation: number; lastTime: number; velocity: number } | null>(null);

  // Check status
  useEffect(() => {
    if (!token) { setLoading(false); return; }
    fetch('/api/lucky-draw/status', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => { setCanSpin(d.canSpin); setLoading(false); })
      .catch(() => setLoading(false));
  }, [token]);

  const handleSpin = useCallback(async () => {
    if (!canSpin || spinning || !token) return;
    setSpinning(true);

    try {
      const res = await fetch('/api/lucky-draw/spin', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (!res.ok) { setSpinning(false); alert(data.error); return; }

      // Determine which segment to land on
      const prizeIndex = SEGMENTS.findIndex(s => s.label.replace('\n', ' ').includes(data.prize.name.replace('%', '')));
      const targetIndex = prizeIndex >= 0 ? prizeIndex : Math.floor(Math.random() * SEGMENTS.length);
      const targetAngle = 360 - (targetIndex * SEGMENT_ANGLE) - (SEGMENT_ANGLE / 2);
      const totalRotation = rotation + 360 * 5 + targetAngle;
      
      setRotation(totalRotation);
      
      setTimeout(() => {
        setWonPrize(data.prize);
        setShowModal(true);
        setSpinning(false);
        setCanSpin(false);
      }, 4500);
    } catch {
      setSpinning(false);
    }
  }, [canSpin, spinning, token, rotation]);

  // Touch/drag to spin
  const getAngle = (x: number, y: number) => {
    if (!wheelRef.current) return 0;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(y - cy, x - cx) * (180 / Math.PI);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (spinning || !canSpin) return;
    const angle = getAngle(e.clientX, e.clientY);
    dragRef.current = { startAngle: angle, startRotation: rotation, lastTime: Date.now(), velocity: 0 };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const angle = getAngle(e.clientX, e.clientY);
    const delta = angle - dragRef.current.startAngle;
    const newRotation = dragRef.current.startRotation + delta;
    setRotation(newRotation);
    const now = Date.now();
    const dt = now - dragRef.current.lastTime;
    if (dt > 0) {
      dragRef.current.velocity = delta / dt * 16;
      dragRef.current.lastTime = now;
    }
  };

  const onPointerUp = () => {
    if (!dragRef.current) return;
    const velocity = Math.abs(dragRef.current.velocity);
    dragRef.current = null;
    if (velocity > 3) handleSpin();
  };

  const r = 140;
  const center = 160;

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Decorative frame */}
      <div className="relative">
        <div className="absolute -inset-4 rounded-full bg-gradient-to-br from-red-600/20 via-red-400/10 to-yellow-500/20 blur-xl" />
        <div className="relative w-[320px] h-[320px]">
          {/* SVG Wheel */}
          <svg
            ref={wheelRef as any}
            viewBox="0 0 320 320"
            className="w-full h-full cursor-pointer select-none"
            style={{ 
              transform: `rotate(${rotation}deg)`, 
              transition: spinning ? 'transform 4.5s cubic-bezier(0.17, 0.67, 0.12, 0.99)' : 'none',
              touchAction: 'none'
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            {/* Outer glow ring */}
            <circle cx={center} cy={center} r={r + 8} fill="none" stroke="#EB1C24" strokeWidth="3" opacity="0.6" />
            <circle cx={center} cy={center} r={r + 12} fill="none" stroke="#FFD700" strokeWidth="2" opacity="0.4" />
            
            {/* Decorative dots around edge */}
            {SEGMENTS.map((_, i) => {
              const angle = (i * SEGMENT_ANGLE + SEGMENT_ANGLE / 2) * (Math.PI / 180);
              const dotR = r + 10;
              return (
                <circle
                  key={`dot-${i}`}
                  cx={center + Math.cos(angle) * dotR}
                  cy={center + Math.sin(angle) * dotR}
                  r={4}
                  fill="#FFD700"
                  opacity={0.9}
                />
              );
            })}

            {/* Segment slices */}
            {SEGMENTS.map((seg, i) => {
              const startAngle = (i * SEGMENT_ANGLE - 90) * (Math.PI / 180);
              const endAngle = ((i + 1) * SEGMENT_ANGLE - 90) * (Math.PI / 180);
              const x1 = center + r * Math.cos(startAngle);
              const y1 = center + r * Math.sin(startAngle);
              const x2 = center + r * Math.cos(endAngle);
              const y2 = center + r * Math.sin(endAngle);
              const largeArc = SEGMENT_ANGLE > 180 ? 1 : 0;
              const path = `M ${center},${center} L ${x1},${y1} A ${r},${r} 0 ${largeArc},1 ${x2},${y2} Z`;
              const midAngle = ((i * SEGMENT_ANGLE + SEGMENT_ANGLE / 2) - 90) * (Math.PI / 180);
              const textR = r * 0.62;
              const tx = center + textR * Math.cos(midAngle);
              const ty = center + textR * Math.sin(midAngle);

              return (
                <g key={i}>
                  <path d={path} fill={seg.color} stroke="#fff" strokeWidth="1.5" />
                  {/* Text label */}
                  <text
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#fff"
                    fontSize={i === 5 ? "9" : "11"}
                    fontWeight="bold"
                    fontFamily="'SF Pro Display', system-ui, sans-serif"
                    style={{ pointerEvents: 'none' }}
                  >
                    {seg.label.split('\n').map((line, li) => (
                      <tspan key={li} x={tx} dy={li === 0 ? '-0.4em' : '1.1em'}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
            
            {/* Center hub */}
            <circle cx={center} cy={center} r={22} fill="#1a1a1a" stroke="#FFD700" strokeWidth="3" />
            <text x={center} y={center - 2} textAnchor="middle" dominantBaseline="central" fill="#FFD700" fontSize="8" fontWeight="bold" fontFamily="sans-serif">
              NAKULA
            </text>
            <text x={center} y={center + 8} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="7" fontFamily="sans-serif">
              GARAGE
            </text>
          </svg>

          {/* Pointer / Arrow (fixed, does not rotate) */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-10">
            <div className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[26px] border-t-[#FFD700] drop-shadow-lg" />
          </div>
        </div>
      </div>

      {/* Spin Button */}
      <button
        onClick={handleSpin}
        disabled={!canSpin || spinning || !token}
        className={`relative px-8 py-4 rounded-2xl font-sans font-black text-sm uppercase tracking-widest transition-all duration-300 ${
          canSpin && token && !spinning
            ? 'bg-gradient-to-r from-[#EB1C24] to-[#CC141B] text-white shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40 hover:-translate-y-0.5 active:scale-95 cursor-pointer'
            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
        }`}
      >
        {spinning ? (
          <span className="flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            BERPUTAR...
          </span>
        ) : !token ? (
          'LOGIN UNTUK SPIN'
        ) : !canSpin ? (
          'SUDAH SPIN BULAN INI'
        ) : (
          '🎰 SPIN SEKARANG!'
        )}
      </button>

      {!token && (
        <p className="text-xs text-slate-500 font-mono">Login dulu untuk ikutan Lucky Draw</p>
      )}

      {/* Winners List */}
      <WinnersList />

      {/* Prize Modal */}
      {showModal && wonPrize && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded-3xl p-8 max-w-sm w-[90%] mx-4 shadow-2xl border border-slate-200 animate-in zoom-in-95" onClick={e => e.stopPropagation()}>
            <div className="text-center">
              <div className="text-5xl mb-4">
                {wonPrize.type === 'NONE' ? '😔' : '🎉'}
              </div>
              <h3 className="text-lg font-black font-sans uppercase tracking-wider mb-2">
                {wonPrize.type === 'NONE' ? 'Semoga Bulan Depan!' : 'Selamat!'}
              </h3>
              {wonPrize.type !== 'NONE' ? (
                <>
                  <div className="bg-gradient-to-r from-red-50 to-red-100 border border-red-200 rounded-xl p-4 mb-4">
                    <p className="text-2xl font-black text-[#EB1C24] font-sans">{wonPrize.name}</p>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">
                    Hadiah telah dikirim ke akun Anda
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-600 font-sans">
                  {wonPrize.name}
                </p>
              )}
              <button
                onClick={() => setShowModal(false)}
                className="mt-6 w-full py-3 bg-gradient-to-r from-[#EB1C24] to-[#CC141B] text-white font-bold text-sm rounded-xl hover:shadow-lg transition-all cursor-pointer"
              >
                {wonPrize.type === 'NONE' ? 'COBA LAGI BULAN DEPAN' : 'TUTUP'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function WinnersList() {
  const [winners, setWinners] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/lucky-draw/winners')
      .then(r => r.json())
      .then(setWinners)
      .catch(() => {});
  }, []);

  if (winners.length === 0) return null;

  return (
    <div className="w-full max-w-sm mt-4">
      <h4 className="text-xs font-bold uppercase tracking-widest text-slate-400 font-mono mb-3 text-center">
        ✨ Pemenang Terbaru
      </h4>
      <div className="flex flex-col gap-2">
        {winners.map((w: any) => (
          <div key={w.id} className="flex items-center justify-between bg-gradient-to-r from-slate-50 to-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#EB1C24]/10 flex items-center justify-center text-sm">🏆</div>
              <div>
                <p className="text-sm font-bold text-slate-800 font-sans">{w.user?.name || 'Anonymous'}</p>
                <p className="text-[10px] text-slate-400 font-mono">{w.prizeWon}</p>
              </div>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              {new Date(w.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
