import { AnimatePresence, motion } from 'motion/react';
import { Clock, Tag } from 'lucide-react';
import type { PromoConfig, UserDiscountSession } from '../types';
import { formatCountdown } from '../utils/pricing';

interface PromoTimerBarProps {
  config: PromoConfig;
  session: UserDiscountSession | null;
  nowMs: number;
}

export function PromoTimerBar({ config, session, nowMs }: PromoTimerBarProps) {
  const remaining = session ? session.expiresAt - nowMs : 0;
  const visible = Boolean(config.enabled && session && !session.used && remaining > 0);

  return (
    <AnimatePresence>
      {visible && session && (
        <motion.div
          key="promo-timer-bar"
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="overflow-hidden bg-[#0B0D12] text-white border-b border-white/10"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-[11px] sm:text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#FFD13B]">
              <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>-{session.discountPct}% exclusivo</span>
            </span>
            <span className="hidden sm:inline text-white/35">•</span>
            <span className="min-w-0 max-w-full truncate font-medium text-white/90 sm:max-w-none">
              {config.message}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-0.5 font-extrabold tabular-nums text-white">
              <Clock className="h-3 w-3 text-[#EE3B88]" aria-hidden="true" />
              <span>{formatCountdown(remaining)}</span>
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
