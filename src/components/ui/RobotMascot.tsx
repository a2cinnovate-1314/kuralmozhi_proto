import { motion } from 'framer-motion';
import type { RobotState } from '../../types/business';

interface RobotMascotProps {
  state: RobotState;
  audioLevel?: number;
  size?: 'sm' | 'md' | 'lg';
}

const STATE_LABELS: Record<RobotState, { label: string; badgeClass: string }> = {
  idle: { label: 'Standby', badgeClass: 'bg-[#FFF8F2] text-[#6F554E]' },
  ready: { label: 'Ready to Listen', badgeClass: 'bg-[#E4F5E9] text-[#1D6B42]' },
  listening: { label: 'Listening...', badgeClass: 'bg-[#FFD6C2] text-[#961F35]' },
  thinking: { label: 'Processing...', badgeClass: 'bg-[#E5DDFB] text-[#4F359B]' },
  executing: { label: 'Executing...', badgeClass: 'bg-[#FFD6C2]/80 text-[#B74732]' },
  speaking: { label: 'Speaking', badgeClass: 'bg-[#DCEEFF] text-[#1E5A96]' },
  waiting_confirmation: { label: 'Awaiting Confirmation', badgeClass: 'bg-[#FFF2D6] text-[#9C6200]' },
  success: { label: 'Completed', badgeClass: 'bg-[#E4F5E9] text-[#1D6B42]' },
  error: { label: 'Attention Needed', badgeClass: 'bg-[#FDE8EA] text-[#9E1D2F]' },
};

export function RobotMascot({ state, audioLevel = 0, size = 'lg' }: RobotMascotProps) {
  const dims = size === 'sm' ? 'w-14 h-14' : size === 'md' ? 'w-28 h-28' : 'w-40 h-40';
  const pulseScale = state === 'listening' ? 1 + Math.min(0.18, audioLevel * 0.25) : 1;
  const info = STATE_LABELS[state];

  return (
    <div className="flex flex-col items-center select-none">
      <div className="relative flex items-center justify-center">
        {/* Ambient Halo synchronized with real state */}
        <motion.div
          animate={{
            scale:
              state === 'listening'
                ? [1, 1.12 + audioLevel * 0.15, 1]
                : state === 'speaking'
                  ? [1, 1.08, 1]
                  : [1, 1.03, 1],
            opacity: state === 'listening' || state === 'speaking' ? 0.75 : 0.35,
          }}
          transition={{ repeat: Infinity, duration: state === 'listening' ? 1.1 : 2.6 }}
          className={`absolute inset-0 rounded-full blur-xl ${
            state === 'listening'
              ? 'bg-[#F47750]/45'
              : state === 'speaking'
                ? 'bg-[#961F35]/30'
                : state === 'waiting_confirmation'
                  ? 'bg-amber-400/35'
                  : 'bg-[#FFD6C2]/70'
          }`}
        />

        {/* 3D-Styled Friendly Robot SVG */}
        <motion.div
          animate={{
            y:
              state === 'thinking'
                ? [-3, 3, -3]
                : state === 'speaking'
                  ? [-2, 2, -2]
                  : [0, -5, 0],
            rotate: state === 'thinking' ? [-2, 2, -2] : 0,
            scale: pulseScale,
          }}
          transition={{
            repeat: Infinity,
            duration: state === 'speaking' ? 0.55 : state === 'thinking' ? 0.9 : 3.2,
            ease: 'easeInOut',
          }}
          className={`relative ${dims}`}
        >
          <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-[0_14px_24px_rgba(150,31,53,0.22)]">
            <defs>
              <linearGradient id="kmHeadShell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFDFB" />
                <stop offset="65%" stopColor="#FFE6D8" />
                <stop offset="100%" stopColor="#F5BCA2" />
              </linearGradient>
              <linearGradient id="kmVisor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B1A1E" />
                <stop offset="100%" stopColor="#1D0C0E" />
              </linearGradient>
              <linearGradient id="kmAccent" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F47750" />
                <stop offset="100%" stopColor="#961F35" />
              </linearGradient>
            </defs>

            {/* Antenna */}
            <line x1="100" y1="20" x2="100" y2="42" stroke="#B74732" strokeWidth="6" strokeLinecap="round" />
            <circle
              cx="100"
              cy="17"
              r="9"
              fill={state === 'listening' ? '#F47750' : state === 'error' ? '#DC2626' : '#961F35'}
            />
            <circle cx="97" cy="14" r="3" fill="#FFF8F2" opacity="0.85" />

            {/* Ear Muffs / Audio Sensors */}
            <rect x="18" y="82" width="18" height="44" rx="9" fill="url(#kmAccent)" />
            <rect x="164" y="82" width="18" height="44" rx="9" fill="url(#kmAccent)" />

            {/* 3D Rounded Head */}
            <rect x="32" y="42" width="136" height="114" rx="46" fill="url(#kmHeadShell)" stroke="#FFFFFF" strokeWidth="3" />

            {/* Visor Screen */}
            <rect x="48" y="64" width="104" height="68" rx="28" fill="url(#kmVisor)" />
            {/* Soft Glass Reflection */}
            <path d="M58 74 Q100 66 142 74" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="3" fill="none" strokeLinecap="round" />

            {/* Eyes */}
            {state === 'thinking' ? (
              <>
                <circle cx="78" cy="94" r="7" fill="#FFD6C2" />
                <circle cx="100" cy="94" r="5" fill="#F47750" />
                <circle cx="122" cy="94" r="7" fill="#FFD6C2" />
              </>
            ) : state === 'success' ? (
              <>
                <path d="M68 96 Q78 84 88 96" stroke="#86EFAC" strokeWidth="5" fill="none" strokeLinecap="round" />
                <path d="M112 96 Q122 84 132 96" stroke="#86EFAC" strokeWidth="5" fill="none" strokeLinecap="round" />
              </>
            ) : state === 'error' ? (
              <>
                <path d="M71 88 L85 100 M85 88 L71 100" stroke="#FCA5A5" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M115 88 L129 100 M129 88 L115 100" stroke="#FCA5A5" strokeWidth="4.5" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cx="78" cy="94" rx="8" ry={state === 'listening' ? 11 : 9} fill="#FFD6C2" />
                <ellipse cx="122" cy="94" rx="8" ry={state === 'listening' ? 11 : 9} fill="#FFD6C2" />
                <circle cx="80" cy="91" r="2.8" fill="#FFFFFF" />
                <circle cx="124" cy="91" r="2.8" fill="#FFFFFF" />
              </>
            )}

            {/* Mouth / Voice Wave */}
            {state === 'speaking' ? (
              <g>
                <rect x="82" y="110" width="6" height="10" rx="3" fill="#F47750" />
                <rect x="92" y="106" width="6" height="16" rx="3" fill="#FFD6C2" />
                <rect x="102" y="108" width="6" height="13" rx="3" fill="#F47750" />
                <rect x="112" y="111" width="6" height="9" rx="3" fill="#FFD6C2" />
              </g>
            ) : (
              <path
                d={
                  state === 'listening'
                    ? 'M86 112 Q100 123 114 112'
                    : 'M88 113 Q100 121 112 113'
                }
                stroke="#F47750"
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
              />
            )}

            {/* Friendly Collar / Body Base */}
            <path d="M62 156 C62 146 138 146 138 156 L146 180 C146 188 54 188 54 180 Z" fill="url(#kmAccent)" />
            <circle cx="100" cy="170" r="7" fill="#FFF8F2" />
          </svg>
        </motion.div>
      </div>

      {size !== 'sm' && (
        <span className={`mt-2 px-3 py-1 rounded-full text-xs font-semibold shadow-sm ${info.badgeClass}`}>
          {info.label}
        </span>
      )}
    </div>
  );
}
