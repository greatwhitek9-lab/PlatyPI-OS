import React from 'react';
import { CompanionId, EvolutionStageNumber } from '../data/seedData';
import { GOTCHI_SKIN_TONES, GotchiAppearance } from '../utils/cyberpunkThemes';
import {
  getGotchiHeadAnchor,
  resolveModelTier,
} from '../utils/gotchiHeadAnchors';
import type { EquippedGearTiers } from '../utils/gotchiPortraitTransforms';

interface GotchiAvatarOverlayProps {
  companionId: CompanionId;
  stage: EvolutionStageNumber;
  imageSrc?: string;
  appearance: GotchiAppearance;
  equippedHeadTier: 1 | 2 | 3;
  equippedTiers?: EquippedGearTiers;
  /** Optional ref updated directly by LivingGotchiCanvas for zero-rerender head motion sync */
  motionRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Ambient stage-level cyber lighting & Stage 6 Omega halo companion layer.
 * Hair styles, crests, headwear, and modular gear hardware are composited directly
 * into the Gotchi portrait pixels inside LivingGotchiCanvas so they integrate cleanly
 * with fur/scales/armor, lighting, and slice-warp breathing motion.
 */
export const GotchiAvatarOverlay: React.FC<GotchiAvatarOverlayProps> = ({
  companionId,
  stage,
  imageSrc,
  appearance,
  equippedHeadTier,
  equippedTiers,
  motionRef,
}) => {
  const tone =
    GOTCHI_SKIN_TONES.find((t) => t.id === appearance.skinTone) ?? GOTCHI_SKIN_TONES[0];
  const accent = tone.id === 'natural' ? '#14B8A6' : tone.rimHex;
  const warmAccent = tone.id === 'crimson-oni' ? '#F59E0B' : '#E65C2E';

  const modelTier = resolveModelTier(stage, imageSrc);
  const anchor = getGotchiHeadAnchor(companionId, modelTier);

  const showScanlines = appearance.skinFinish === 'holo-scan';
  const showChromeSheen = appearance.skinFinish === 'chrome';
  const hasCustomTone = appearance.skinTone !== 'natural';
  const hasCustomHair = appearance.hairStyle !== 'natural';
  const hasCustomHeadwear = appearance.headwear !== 'none';
  const hasGearUpgrades =
    equippedHeadTier >= 2 ||
    (equippedTiers?.rig ?? 1) >= 2 ||
    (equippedTiers?.module ?? 1) >= 2;
  const hasOmegaHalo = stage >= 6;

  // Keep the 3D Gotchi portrait 100% clear when default appearance & baseline Tier 1 gear are active
  if (
    !hasCustomTone &&
    !showScanlines &&
    !showChromeSheen &&
    !hasCustomHair &&
    !hasCustomHeadwear &&
    !hasGearUpgrades &&
    !hasOmegaHalo
  ) {
    return null;
  }

  const omegaY = Math.min(200, Math.max(108, anchor.browY + 42 * anchor.headScale));
  const omegaR = Math.min(156, Math.max(96, 86 * anchor.headScale + 38));

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-testid="gotchi-style-overlay"
      data-skin-tone={appearance.skinTone}
      data-skin-finish={appearance.skinFinish}
      data-hair-style={appearance.hairStyle}
      data-headwear={appearance.headwear}
      data-head-tier={equippedHeadTier}
      data-rig-tier={equippedTiers?.rig ?? 1}
      data-module-tier={equippedTiers?.module ?? 1}
      data-model-tier={modelTier}
      data-companion-anchor={companionId}
    >
      {/* Subtle rim tint only when user selects a custom Skin Tone or unlocks Stage 6 Omega */}
      {(hasCustomTone || hasOmegaHalo) && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at ${(anchor.crownX / 4).toFixed(1)}% ${(
              (anchor.browY + 60) /
              4
            ).toFixed(1)}%, transparent 50%, ${accent}${stage >= 6 ? '26' : '18'} 100%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Holo Scanline or Liquid Chrome Stage Coating */}
      {showScanlines && (
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 3px, ${accent}33 4px)`,
          }}
        />
      )}
      {showChromeSheen && (
        <div
          className="absolute inset-0 opacity-22"
          style={{
            background:
              'linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.28) 46%, transparent 65%)',
          }}
        />
      )}

      {/* Live motion wrapper reserved for Stage 6 Omega Orbital Ring */}
      <div
        ref={motionRef}
        className="absolute inset-0 will-change-transform"
        style={{
          transform: 'translate3d(0%, 0%, 0) rotate(0deg)',
          transformOrigin: `${(anchor.crownX / 4).toFixed(1)}% ${(anchor.browY / 4).toFixed(1)}%`,
        }}
      >
        {hasOmegaHalo && (
          <svg
            viewBox="0 0 400 400"
            className="absolute inset-0 w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <g transform={`translate(${anchor.crownX} ${omegaY})`} opacity="0.82">
              <circle
                r={omegaR}
                fill="none"
                stroke={accent}
                strokeWidth="1.25"
                strokeDasharray="10 6 3 6"
                opacity="0.72"
              />
              <polygon
                points={`0,${-omegaR * 1.1} ${omegaR * 0.95},${-omegaR * 0.55} ${omegaR * 0.95},${
                  omegaR * 0.55
                } 0,${omegaR * 1.1} ${-omegaR * 0.95},${omegaR * 0.55} ${-omegaR * 0.95},${
                  -omegaR * 0.55
                }`}
                fill="none"
                stroke={warmAccent}
                strokeWidth="1.05"
                strokeOpacity="0.56"
              />
            </g>
          </svg>
        )}
      </div>
    </div>
  );
};
