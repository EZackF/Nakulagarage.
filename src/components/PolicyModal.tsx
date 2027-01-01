import { useEffect, useRef } from 'react';
import { Mail, MessageSquare, RotateCcw, ShieldCheck, Truck, X } from 'lucide-react';
import { POLICY_ORDER, STORE_POLICIES, STORE_POLICIES_EN, type PolicyTabId } from '../data/policies';
import { useLocale } from '../lib/LocaleContext';
import { whatsappLink } from '../lib/whatsapp';

interface PolicyModalProps {
  activePolicy: PolicyTabId | null;
  onChangePolicy: (tab: PolicyTabId) => void;
  onClose: () => void;
}

const TAB_ICONS: Record<PolicyTabId, typeof Truck> = {
  shipping: Truck,
  returns: RotateCcw,
  privacy: ShieldCheck,
};

export default function PolicyModal({
  activePolicy,
  onChangePolicy,
  onClose,
}: PolicyModalProps) {
  const { isEn } = useLocale();
  const isOpen = activePolicy !== null;
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      openerRef.current?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (activePolicy && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [activePolicy]);

  if (!activePolicy) return null;

  const policiesMap = isEn ? STORE_POLICIES_EN : STORE_POLICIES;
  const policy = policiesMap[activePolicy];
  const ActiveIcon = TAB_ICONS[activePolicy];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-modal-title"
        className="w-full sm:max-w-2xl max-h-[88dvh] sm:max-h-[85vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#ded9cd] bg-white shadow-2xl animate-scale-in"
      >
        {/* Header */}
        <div className="shrink-0 bg-[#f3f0e8] border-b border-[#ded9cd] px-5 pt-5 pb-3.5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="size-10 shrink-0 rounded-xl bg-brand-tint border border-brand-border text-brand grid place-items-center"
                aria-hidden="true"
              >
                <ActiveIcon className="w-5 h-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brand">
                  {isEn ? 'Store Policy' : 'Kebijakan Toko'} · {policy.updatedAt}
                </p>
                <h2
                  id="policy-modal-title"
                  className="text-base sm:text-lg font-extrabold tracking-tight text-ink leading-snug"
                >
                  {policy.title}
                </h2>
              </div>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close policy dialog' : 'Tutup jendela kebijakan'}
              className="size-11 sm:size-9 shrink-0 rounded-lg border border-[#ded9cd] bg-white text-slate-600 hover:text-ink hover:bg-slate-50 grid place-items-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Policy Tabs */}
          <div
            role="tablist"
            aria-label={isEn ? 'Choose store policy' : 'Pilih kebijakan toko'}
            className="mt-4 flex flex-wrap gap-1.5"
          >
            {POLICY_ORDER.map((id) => {
              const item = policiesMap[id];
              const Icon = TAB_ICONS[id];
              const selected = id === activePolicy;
              return (
                <button
                  key={id}
                  id={`policy-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="policy-tabpanel"
                  onClick={() => onChangePolicy(id)}
                  className={`inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'border-brand bg-brand text-white'
                      : 'border-[#ded9cd] bg-white text-slate-700 hover:border-brand-border hover:text-brand'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          id="policy-tabpanel"
          role="tabpanel"
          aria-labelledby={`policy-tab-${activePolicy}`}
          ref={bodyRef}
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5 text-xs sm:text-[13px] text-slate-700 leading-relaxed"
        >
          <p className="rounded-xl border border-[#e5e0d4] bg-[#faf9f5] px-4 py-3 text-slate-700 font-medium">
            {policy.summary}
          </p>

          {policy.sections.map((section) => (
            <section key={section.heading} className="space-y-2">
              <h3 className="text-sm font-bold text-ink">{section.heading}</h3>
              <ul className="space-y-1.5 pl-4 list-disc marker:text-brand">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 border-t border-slate-200 bg-[#faf9f5] px-5 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-[11px] text-slate-600">
            {isEn
              ? 'Need an international shipping quote or return assistance?'
              : 'Butuh estimasi ongkir internasional atau bantuan klaim?'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsappLink(
                activePolicy === 'shipping'
                  ? isEn
                    ? 'Hi NakulaGarage, I would like to request an international/domestic shipping quote.'
                    : 'Halo NakulaGarage, saya ingin menanyakan estimasi ongkir domestik/internasional.'
                  : isEn
                    ? `Hi NakulaGarage, I have a question regarding your ${policy.title}.`
                    : `Halo NakulaGarage, saya ingin menanyakan tentang ${policy.title}.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#31634c] hover:bg-[#264e3c] px-3 py-1.5 text-xs font-bold text-white transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'WhatsApp Us' : 'Chat WhatsApp'}</span>
            </a>
            <a
              href="mailto:nakulagarage8@gmail.com"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-ink transition-colors"
            >
              <Mail className="w-3.5 h-3.5 shrink-0 text-brand" aria-hidden="true" />
              <span>{isEn ? 'Email Us' : 'Email Admin'}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
