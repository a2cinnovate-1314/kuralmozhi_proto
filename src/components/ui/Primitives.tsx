import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function GlassCard({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`km-glass rounded-[24px] p-5 transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({
  children,
  variant = 'burgundy',
  size = 'md',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'burgundy' | 'terracotta' | 'soft' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    burgundy:
      'bg-[#961F35] text-white hover:bg-[#7D182B] shadow-[0_8px_20px_-6px_rgba(150,31,53,0.45)]',
    terracotta:
      'bg-[#B74732] text-white hover:bg-[#9E3A28] shadow-[0_8px_20px_-6px_rgba(183,71,50,0.4)]',
    soft: 'bg-[#FFD6C2]/70 text-[#961F35] hover:bg-[#FFD6C2]',
    outline:
      'bg-white/75 text-[#2C1814] border border-[#B74732]/20 hover:bg-[#FFF8F2] hover:border-[#961F35]/40',
    danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-[11px]',
    md: 'px-4 py-2.5 text-sm rounded-[14px]',
    lg: 'px-5 py-3 text-base rounded-[16px]',
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function PastelBadge({
  children,
  tone = 'peach',
  className = '',
}: {
  children: ReactNode;
  tone?: 'peach' | 'mint' | 'lavender' | 'blue' | 'burgundy' | 'amber' | 'danger';
  className?: string;
}) {
  const map = {
    peach: 'bg-[#FFD6C2]/80 text-[#9A3823]',
    mint: 'bg-[#E4F5E9] text-[#1D6B42]',
    lavender: 'bg-[#E5DDFB] text-[#4F359B]',
    blue: 'bg-[#DCEEFF] text-[#1E5A96]',
    burgundy: 'bg-[#F8E7EA] text-[#961F35]',
    amber: 'bg-[#FFF2D6] text-[#9C6200]',
    danger: 'bg-[#FDE8EA] text-[#9E1D2F]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
      <div>
        <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#2C1814]">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-[#6F554E] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C1814]/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`w-full ${maxWidth} km-glass bg-[#FFFBF7]/95 rounded-[26px] p-6 max-h-[90vh] overflow-y-auto km-scrollbar shadow-2xl`}
          >
            <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-[#B74732]/12">
              <h3 className="font-display text-lg font-bold text-[#2C1814]">{title}</h3>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-[#FFD6C2]/50 text-[#6F554E] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'burgundy',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'burgundy' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FFF2D6]/60 text-[#6F554E] text-sm">
          <AlertTriangle className="w-5 h-5 text-[#B74732] shrink-0 mt-0.5" />
          <p>{message}</p>
        </div>
        <div className="flex justify-end gap-2">
          <PrimaryButton variant="outline" onClick={onCancel}>
            Cancel
          </PrimaryButton>
          <PrimaryButton variant={tone} onClick={onConfirm}>
            {confirmLabel}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  return (
    <div className="fixed bottom-20 lg:bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto km-glass bg-[#FFFBF7]/95 rounded-2xl px-4 py-3 flex items-start gap-3 shadow-xl border border-[#B74732]/20"
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-[#1D6B42] shrink-0 mt-0.5" />
            ) : t.tone === 'warning' || t.tone === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-[#961F35] shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-[#B74732] shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#2C1814]">{t.title}</p>
              {t.description && <p className="text-xs text-[#6F554E] mt-0.5">{t.description}</p>}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-[#9A7E77] hover:text-[#2C1814] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function InputField({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-[#6F554E]">{label}</span>
      <input
        {...props}
        className={`w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm text-[#2C1814] outline-none focus:border-[#961F35] focus:ring-2 focus:ring-[#961F35]/15 ${
          props.className ?? ''
        }`}
      />
    </label>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-[#6F554E]">{label}</span>
      <select
        {...props}
        className={`w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm text-[#2C1814] outline-none focus:border-[#961F35] focus:ring-2 focus:ring-[#961F35]/15 ${
          props.className ?? ''
        }`}
      >
        {children}
      </select>
    </label>
  );
}
