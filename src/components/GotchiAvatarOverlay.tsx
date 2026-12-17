import React from 'react';
import { CompanionId, EvolutionStageNumber } from '../data/seedData';
import { GOTCHI_SKIN_TONES, GotchiAppearance } from '../utils/cyberpunkThemes';

interface GotchiAvatarOverlayProps {
  companionId: CompanionId;
  stage: EvolutionStageNumber;
  appearance: GotchiAppearance;
  equippedHeadTier: 1 | 2 | 3;
}

const HEAD_OFFSET_Y: Record<CompanionId, number> = {
  platygotchi: -14,
  koalagotchi: -8,
  gatorgotchi: -12,
  dingogotchi: -10,
  echidnagotchi: -6,
  wombatgotchi: -8,
  tassiegotchi: -8,
  cassogotchi: -8,
  netgotchi: -8,
};

const VISOR_OFFSET_Y: Record<CompanionId, number> = {
  platygotchi: -2,
  koalagotchi: 2,
  gatorgotchi: -4,
  dingogotchi: 0,
  echidnagotchi: 4,
  wombatgotchi: 2,
  tassiegotchi: 0,
  cassogotchi: 0,
  netgotchi: 0,
};

export const GotchiAvatarOverlay: React.FC<GotchiAvatarOverlayProps> = ({
  companionId,
  stage,
  appearance,
  equippedHeadTier,
}) => {
  const tone =
    GOTCHI_SKIN_TONES.find((t) => t.id === appearance.skinTone) ?? GOTCHI_SKIN_TONES[0];
  const accent = tone.rimHex;
  const dy = HEAD_OFFSET_Y[companionId];
  const visorDy = VISOR_OFFSET_Y[companionId];

  const showScanlines = appearance.skinFinish === 'holo-scan';
  const showChromeSheen = appearance.skinFinish === 'chrome';
  const hasCustomTone = appearance.skinTone !== 'natural';
  const hasCustomHair = appearance.hairStyle !== 'natural';
  const hasCustomHeadwear = appearance.headwear !== 'none';
  const hasOmegaHalo = stage >= 6;

  // Keep the 3D Gotchi portrait 100% clear and unobstructed when default appearance is active
  if (!hasCustomTone && !showScanlines && !showChromeSheen && !hasCustomHair && !hasCustomHeadwear && !hasOmegaHalo) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-testid="gotchi-style-overlay"
      data-skin-tone={appearance.skinTone}
      data-skin-finish={appearance.skinFinish}
      data-hair-style={appearance.hairStyle}
      data-headwear={appearance.headwear}
      data-head-tier={equippedHeadTier}
    >
      {/* Subtle rim glow only when user selects a custom Skin Tone or unlocks Stage 6 Omega */}
      {(hasCustomTone || hasOmegaHalo) && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at 50% 44%, transparent 52%, ${accent}${
              stage >= 6 ? '28' : '1a'
            } 100%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Holo Scanline or Liquid Chrome Overlay */}
      {showScanlines && (
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 3px, ${accent}33 4px)`,
          }}
        />
      )}
      {showChromeSheen && (
        <div
          className="absolute inset-0 opacity-25"
          style={{
            background:
              'linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.28) 46%, transparent 65%)',
          }}
        />
      )}

      {/* Vector Cyber-Hair, Headwear & Stage 5/6 Omega Halo */}
      <svg
        viewBox="0 0 400 400"
        className="absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`cpHairGrad-${companionId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.96" />
            <stop offset="100%" stopColor="#E65C2E" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id={`cpVisorGrad-${companionId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={accent} stopOpacity="0.32" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.58" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* Omega Stage 6 Hexagonal Orbit Ring */}
        {stage >= 6 && (
          <g transform={`translate(200 ${152 + dy})`} opacity="0.88">
            <circle
              r="148"
              fill="none"
              stroke={accent}
              strokeWidth="1.4"
              strokeDasharray="10 6 3 6"
            />
            <polygon
              points="0,-162 140,-81 140,81 0,162 -140,81 -140,-81"
              fill="none"
              stroke="#E65C2E"
              strokeWidth="1.2"
              strokeOpacity="0.7"
            />
          </g>
        )}

        {/* HAIR STYLES */}
        <g transform={`translate(0 ${dy})`}>
          {appearance.hairStyle === 'neon-mohawk' && (
            <g>
              <path
                d="M196 34 L208 22 L214 58 L224 44 L224 78 L234 68 L226 94 L178 94 L172 64 L184 72 L182 42 L194 56 Z"
                fill={`url(#cpHairGrad-${companionId})`}
                stroke="#F8FAFC"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M199 42 L201 88 M211 54 L208 88" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="1.5" />
            </g>
          )}

          {appearance.hairStyle === 'data-locs' && (
            <g fill="none" strokeLinecap="round">
              <path d="M172 78 C144 92 134 128 138 164" stroke={accent} strokeWidth="5.5" />
              <path d="M180 74 C156 96 148 134 150 170" stroke="#0F172A" strokeWidth="4" />
              <path d="M226 78 C254 92 266 128 262 164" stroke={accent} strokeWidth="5.5" />
              <path d="M218 74 C244 96 250 134 248 170" stroke="#0F172A" strokeWidth="4" />
              <circle cx="138" cy="166" r="4" fill="#F8FAFC" />
              <circle cx="150" cy="172" r="3.5" fill={accent} />
              <circle cx="262" cy="166" r="4" fill="#F8FAFC" />
              <circle cx="248" cy="172" r="3.5" fill={accent} />
            </g>
          )}

          {appearance.hairStyle === 'holo-undercut' && (
            <g>
              <path
                d="M158 92 C164 60 206 46 248 64 C236 82 224 94 198 92 C180 91 168 98 158 92 Z"
                fill={`url(#cpHairGrad-${companionId})`}
                stroke="#F8FAFC"
                strokeOpacity="0.7"
                strokeWidth="1.2"
              />
              <path d="M236 92 L248 92 M234 99 L252 99" stroke={accent} strokeWidth="2" />
            </g>
          )}

          {appearance.hairStyle === 'plasma-spikes' && (
            <g>
              <polygon
                points="158,92 146,56 178,72 178,34 202,64 218,26 226,64 252,44 242,84 264,74 240,98 170,96"
                fill={`url(#cpHairGrad-${companionId})`}
                stroke="#F8FAFC"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </g>
          )}

          {appearance.hairStyle === 'circuit-etch' && (
            <g fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" opacity="0.92">
              <path d="M168 88 L178 78 L194 78 L200 72" />
              <path d="M232 88 L222 78 L206 78" />
              <path d="M158 106 L168 106 L175 114" />
              <path d="M242 106 L232 106 L225 114" />
              <circle cx="200" cy="72" r="3" fill="#F8FAFC" />
              <circle cx="175" cy="114" r="2.5" fill={accent} />
              <circle cx="225" cy="114" r="2.5" fill={accent} />
            </g>
          )}

          {/* HEADWEAR */}
          {appearance.headwear === 'cyber-akubra' && (
            <g>
              {/* Classic Aussie Bush Akubra Hat with Optical Cyber Corks */}
              <ellipse cx="200" cy="86" rx="84" ry="15" fill="#1E1813" stroke={accent} strokeWidth="2.2" />
              <path
                d="M152 84 C156 50 172 42 200 42 C228 42 244 50 248 84 Z"
                fill="#292019"
                stroke="#E65C2E"
                strokeWidth="1.8"
              />
              <path d="M153 76 Q200 84 247 76" fill="none" stroke={accent} strokeWidth="3.2" />
              {/* Dangling glowing corks */}
              {[136, 158, 242, 264].map((cx, i) => (
                <g key={cx}>
                  <line
                    x1={cx}
                    y1={88}
                    x2={cx + (i < 2 ? -2 : 2)}
                    y2={112}
                    stroke="#F8FAFC"
                    strokeWidth="1.3"
                  />
                  <rect
                    x={cx + (i < 2 ? -6 : -2)}
                    y={112}
                    width="8"
                    height="12"
                    rx="2"
                    fill={i % 2 === 0 ? accent : '#E65C2E'}
                    stroke="#0F172A"
                    strokeWidth="1"
                  />
                </g>
              ))}
            </g>
          )}

          {appearance.headwear === 'ar-visor' && (
            <g transform={`translate(0 ${visorDy - dy})`}>
              <path
                d="M154 110 L246 110 L252 124 L232 135 L168 135 L148 124 Z"
                fill={`url(#cpVisorGrad-${companionId})`}
                stroke={accent}
                strokeWidth="2.2"
              />
              <line x1="166" y1="122" x2="206" y2="122" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.5" />
              <circle cx="236" cy="121" r="3" fill="#FF2A6D" />
            </g>
          )}

          {appearance.headwear === 'holo-cat-ears' && (
            <g>
              {/* Headband arc */}
              <path
                d="M154 102 C158 64 242 64 246 102"
                fill="none"
                stroke="#1E293B"
                strokeWidth="7"
              />
              <path
                d="M154 102 C158 64 242 64 246 102"
                fill="none"
                stroke={accent}
                strokeWidth="2"
              />
              {/* Left & Right Holo Ears */}
              <polygon
                points="154,84 142,40 180,68"
                fill="#0F172A"
                stroke={accent}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <polygon points="158,78 150,52 172,68" fill={accent} fillOpacity="0.55" />
              <polygon
                points="246,84 258,40 220,68"
                fill="#0F172A"
                stroke={accent}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <polygon points="242,78 250,52 228,68" fill={accent} fillOpacity="0.55" />
              {/* Whip antenna */}
              <line x1="258" y1="40" x2="266" y2="16" stroke="#F8FAFC" strokeWidth="1.6" />
              <circle cx="266" cy="16" r="3.2" fill="#FF2A6D" />
            </g>
          )}

          {appearance.headwear === 'oni-horns' && (
            <g>
              <path
                d="M174 84 C156 62 146 38 156 20 C162 42 174 58 188 78 Z"
                fill="#0F172A"
                stroke={accent}
                strokeWidth="2.2"
              />
              <path
                d="M226 84 C244 62 254 38 244 20 C238 42 226 58 212 78 Z"
                fill="#0F172A"
                stroke={accent}
                strokeWidth="2.2"
              />
              <path d="M164 40 L176 70 M236 40 L224 70" stroke="#FF2A6D" strokeWidth="2" />
            </g>
          )}

          {appearance.headwear === 'neural-crown' && (
            <g transform="translate(200 58)">
              <ellipse
                cx="0"
                cy="0"
                rx="54"
                ry="11"
                fill="none"
                stroke={accent}
                strokeWidth="2.6"
                strokeDasharray="16 6"
              />
              <ellipse
                cx="0"
                cy="-5"
                rx="40"
                ry="7"
                fill="none"
                stroke="#F8FAFC"
                strokeOpacity="0.8"
                strokeWidth="1.3"
              />
              <polygon points="-8,-15 0,-26 8,-15 0,-9" fill={accent} stroke="#F8FAFC" strokeWidth="1" />
            </g>
          )}
        </g>

      </svg>
    </div>
  );
};
