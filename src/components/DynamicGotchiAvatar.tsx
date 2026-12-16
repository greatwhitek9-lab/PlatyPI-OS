import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import type { CompanionId, CompanionMood, EvolutionStageNumber } from '../data/seedData';
import type { LivingActionState } from '../utils/livingGotchiMotion';
import {
  deriveDynamicGotchiAvatarState,
  type DynamicAvatarEyeState,
} from '../utils/dynamicGotchiAvatarLogic';
import type { Pi5RuntimeProfileId } from '../utils/pi5StandaloneFramework';

export interface DynamicGotchiAvatarProps {
  companionId: CompanionId;
  name: string;
  imageSrc: string;
  imageFilter?: string;
  mood: CompanionMood;
  action: LivingActionState;
  energy: number;
  happiness: number;
  bond: number;
  stage: EvolutionStageNumber;
  xp: number;
  currentStageMinXp: number;
  nextStageMinXp: number | null;
  cpuTempC?: number | null;
  profileId?: Pi5RuntimeProfileId;
  selected?: boolean;
  size?: 'sm' | 'md';
}

function ExpressionGlyph({
  eyeState,
  color,
}: {
  eyeState: DynamicAvatarEyeState;
  color: string;
}) {
  return (
    <svg
      viewBox="0 0 24 14"
      className="w-5 h-3 shrink-0"
      aria-hidden="true"
    >
      {eyeState === 'happy-arc' ? (
        <>
          <path
            d="M3 9 Q6.5 4 10 9"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M14 9 Q17.5 4 21 9"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : eyeState === 'visor-scan' ? (
        <>
          <rect
            x="2"
            y="4"
            width="20"
            height="6"
            rx="2.5"
            fill="none"
            stroke={color}
            strokeWidth="1.6"
          />
          <line
            x1="5"
            y1="7"
            x2="19"
            y2="7"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : eyeState === 'sleepy' ? (
        <>
          <line x1="3" y1="8" x2="9.5" y2="8" stroke={color} strokeWidth="2" strokeLinecap="round" />
          <line x1="14.5" y1="8" x2="21" y2="8" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </>
      ) : eyeState === 'wide-alert' ? (
        <>
          <circle cx="6.5" cy="7" r="3" fill="none" stroke={color} strokeWidth="1.8" />
          <circle cx="6.5" cy="7" r="1.1" fill={color} />
          <circle cx="17.5" cy="7" r="3" fill="none" stroke={color} strokeWidth="1.8" />
          <circle cx="17.5" cy="7" r="1.1" fill={color} />
        </>
      ) : (
        <>
          <circle cx="6.5" cy="7" r="2.2" fill={color} />
          <circle cx="17.5" cy="7" r="2.2" fill={color} />
        </>
      )}
    </svg>
  );
}

/**
 * Dynamic Gotchi Avatar Ring Component
 *
 * Renders an articulated portrait avatar with a live SVG XP progress ring,
 * subtle compositor-only breathing motion (respecting Pi 5 Eco mode and
 * prefers-reduced-motion), and an explicit accessible expression readout.
 */
export const DynamicGotchiAvatar: React.FC<DynamicGotchiAvatarProps> = ({
  companionId,
  name,
  imageSrc,
  imageFilter,
  mood,
  action,
  energy,
  happiness,
  bond,
  stage,
  xp,
  currentStageMinXp,
  nextStageMinXp,
  cpuTempC = null,
  profileId = 'balanced',
  selected = false,
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const avatarState = deriveDynamicGotchiAvatarState({
    companionId,
    mood,
    action,
    energy,
    happiness,
    bond,
    stage,
    xp,
    currentStageMinXp,
    nextStageMinXp,
    cpuTempC,
    profileId,
  });

  const ringBox = size === 'sm' ? 48 : 58;
  const radius = size === 'sm' ? 21 : 25.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - avatarState.xpProgressPercent / 100);

  return (
    <div
      className="flex items-center gap-3 min-w-0"
      data-testid={`dynamic-avatar-${companionId}`}
      data-expression={avatarState.expression}
    >
      {/* Circular XP-Ring Dynamic Portrait */}
      <div
        className="relative shrink-0 flex items-center justify-center"
        style={{ width: ringBox, height: ringBox }}
      >
        <svg
          width={ringBox}
          height={ringBox}
          viewBox={`0 0 ${ringBox} ${ringBox}`}
          className="absolute inset-0 -rotate-90 pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx={ringBox / 2}
            cy={ringBox / 2}
            r={radius}
            fill="none"
            stroke="#1E293B"
            strokeWidth="2.5"
          />
          <circle
            cx={ringBox / 2}
            cy={ringBox / 2}
            r={radius}
            fill="none"
            stroke={avatarState.ringColor}
            strokeWidth={selected ? '3' : '2.4'}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 260ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>

        <div
          className="rounded-full overflow-hidden bg-[#090D12] border border-[#1E293B] relative"
          style={{
            width: ringBox - 9,
            height: ringBox - 9,
            animation:
              profileId === 'eco'
                ? undefined
                : `gotchiAvatarBreath ${avatarState.breathDurationSec}s ease-in-out infinite`,
          }}
        >
          {!imgFailed ? (
            <img
              src={imageSrc}
              alt={`${name} Stage ${stage} avatar — ${avatarState.expressionLabel}`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
              style={
                imageFilter && imageFilter !== 'none'
                  ? { filter: imageFilter }
                  : undefined
              }
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#111827] text-slate-400">
              <Shield className="w-4 h-4" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>

      {/* Unboxed Typographic Identity & Live Expression Readout */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`text-xs font-semibold truncate ${
              selected ? 'text-[#F8FAFC]' : 'text-[#CBD5E1]'
            }`}
          >
            {name}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#94A3B8] shrink-0">
            S{stage}
          </span>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <ExpressionGlyph
            eyeState={avatarState.eyeState}
            color={avatarState.ringColor}
          />
          <span
            className="text-[11px] font-mono truncate"
            style={{ color: avatarState.ringColor }}
          >
            {avatarState.expressionLabel}
          </span>
        </div>

        {/* Compact Energy & Bond micro-bar */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <div className="h-1 bg-[#1B2430] rounded-full overflow-hidden" title={`Energy ${energy}%`}>
            <div
              className="h-full bg-[#14B8A6] transition-all duration-200"
              style={{ width: `${Math.max(4, energy)}%` }}
            />
          </div>
          <div className="h-1 bg-[#1B2430] rounded-full overflow-hidden" title={`Bond ${bond}%`}>
            <div
              className="h-full bg-[#F59E0B] transition-all duration-200"
              style={{ width: `${Math.max(4, bond)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
