'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type RobotAction = 'idle' | 'wave' | 'hop' | 'dance' | 'think' | 'nod' | 'peek';
export type RobotEyeMood = 'normal' | 'happy' | 'curious' | 'wink' | 'excited';

interface EyeClusterProps {
  offset: { x: number; y: number };
  mood: RobotEyeMood;
  studyMode: boolean;
}

/**
 * Glowing visor eyes inside the robot head with cursor tracking, blinking, and expressions.
 */
function VisorEyes({ offset, mood, studyMode }: EyeClusterProps) {
  const glowColor = studyMode ? '#fbbf24' : '#34d399';
  const irisCore = studyMode ? '#fef3c7' : '#d1fae5';

  // Clamp cursor tracking strictly inside the visor socket
  const tx = Math.max(-2.6, Math.min(2.6, offset.x));
  const ty = Math.max(-2.1, Math.min(2.1, offset.y));

  return (
    <g aria-hidden="true">
      {[49, 71].map((cx, idx) => {
        const isWinkRight = mood === 'wink' && idx === 1;
        const isHappy = mood === 'happy';
        const isCuriousLeft = mood === 'curious' && idx === 0;
        const isExcited = mood === 'excited';

        if (isWinkRight) {
          return (
            <path
              key={idx}
              d={`M ${cx - 5.2} 33.5 Q ${cx} 29 ${cx + 5.2} 33.5`}
              stroke={glowColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
          );
        }

        if (isHappy) {
          return (
            <path
              key={idx}
              d={`M ${cx - 5.5} 34.5 Q ${cx} 27.5 ${cx + 5.5} 34.5`}
              stroke={glowColor}
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
          );
        }

        const rOuter = isCuriousLeft ? 6.4 : isExcited ? 6.1 : 5.4;

        return (
          <g key={idx}>
            <g className={studyMode ? undefined : 'robo-part robo-eye-blink'}>
              {/* Outer luminous iris socket */}
              <circle
                cx={cx}
                cy={32.5}
                r={rOuter}
                fill={glowColor}
                fillOpacity={0.22}
                stroke={glowColor}
                strokeWidth="1.5"
              />
              {/* Cursor-tracked glowing digital pupil */}
              <g
                style={{
                  transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`,
                  transition: 'transform 75ms ease-out',
                }}
              >
                <circle
                  cx={cx}
                  cy={32.5}
                  r={isExcited ? 3.3 : 2.8}
                  fill={glowColor}
                />
                <circle cx={cx - 0.9} cy={31.4} r={1.15} fill={irisCore} />
              </g>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Compact robo-head icon used inside the open chatbox header.
 */
export function RobotHeadBadge({
  offset,
  mood = 'normal',
  studyMode = false,
  action = 'idle',
}: {
  offset: { x: number; y: number };
  mood?: RobotEyeMood;
  studyMode?: boolean;
  action?: RobotAction;
}) {
  const accent = studyMode ? '#fbbf24' : '#34d399';
  return (
    <svg
      viewBox="20 0 80 62"
      className={cn(
        'h-10 w-11 shrink-0 overflow-visible drop-shadow-sm',
        !studyMode && action === 'nod' && 'robo-part robo-head-nod',
        !studyMode && action === 'think' && 'robo-part robo-head-think'
      )}
      aria-hidden="true"
    >
      {/* Spring Antenna */}
      <g className={!studyMode ? 'robo-part robo-antenna-bob' : undefined}>
        <line x1="60" y1="15" x2="60" y2="6" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
        <circle
          cx="60"
          cy="5"
          r="3.8"
          fill={accent}
          className={!studyMode ? 'animate-pulse' : undefined}
        />
      </g>
      {/* Ear Pods */}
      <rect x="23" y="25" width="5.5" height="15" rx="2.5" fill={accent} fillOpacity="0.85" />
      <rect x="91.5" y="25" width="5.5" height="15" rx="2.5" fill={accent} fillOpacity="0.85" />
      {/* Head Shell */}
      <rect
        x="28"
        y="15"
        width="64"
        height="39"
        rx="14"
        fill="#e2e8f0"
        stroke="#0f766e"
        strokeWidth="2.2"
      />
      {/* Dark Visor */}
      <rect x="34" y="21" width="52" height="26" rx="10" fill="#071a17" />
      <VisorEyes offset={offset} mood={studyMode ? 'normal' : mood} studyMode={studyMode} />
      {/* LED Mouth */}
      <path
        d={
          mood === 'happy' || mood === 'excited' || action === 'wave'
            ? 'M 52 41 Q 60 45.5 68 41'
            : 'M 54 42 H 66'
        }
        stroke={accent}
        strokeWidth="1.9"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

interface ArticulatedRobotProps {
  offset: { x: number; y: number };
  action?: RobotAction;
  mood?: RobotEyeMood;
  studyMode?: boolean;
  isOpen?: boolean;
  className?: string;
}

/**
 * Full articulated SVG robot mascot with independent animated parts:
 * head + antenna + cursor-tracking visor eyes, metallic torso + core reactor,
 * dual jointed arms & gripper claws, and dual jointed legs & boots.
 */
export function ArticulatedRobot({
  offset,
  action = 'idle',
  mood = 'normal',
  studyMode = false,
  isOpen = false,
  className,
}: ArticulatedRobotProps) {
  const effectiveAction: RobotAction = studyMode ? 'idle' : action;
  const effectiveMood: RobotEyeMood = studyMode ? 'normal' : mood;
  const accent = studyMode ? '#fbbf24' : '#10b981';
  const accentBright = studyMode ? '#fde68a' : '#34d399';
  const visorGlow = studyMode ? '#fbbf24' : '#34d399';

  const bodyActionClass =
    effectiveAction === 'hop'
      ? 'robo-whole-hop'
      : effectiveAction === 'dance'
        ? 'robo-whole-dance'
        : effectiveAction === 'peek'
          ? 'robo-whole-peek'
          : !studyMode
            ? 'robo-whole-float'
            : '';

  const headClass =
    effectiveAction === 'wave'
      ? 'robo-head-wave'
      : effectiveAction === 'think'
        ? 'robo-head-think'
        : effectiveAction === 'nod'
          ? 'robo-head-nod'
          : effectiveAction === 'dance'
            ? 'robo-head-dance'
            : '';

  const torsoClass =
    effectiveAction === 'nod'
      ? 'robo-torso-nod'
      : effectiveAction === 'dance'
        ? 'robo-torso-dance'
        : effectiveAction === 'think'
          ? 'robo-torso-think'
          : !studyMode
            ? 'robo-torso-breathe'
            : '';

  const leftArmClass =
    effectiveAction === 'hop'
      ? 'robo-arm-cheer-l'
      : effectiveAction === 'dance'
        ? 'robo-arm-dance-l'
        : effectiveAction === 'peek'
          ? 'robo-arm-peek-l'
          : effectiveAction === 'wave'
            ? 'robo-arm-idle-l'
            : !studyMode
              ? 'robo-arm-idle-l'
              : '';

  const rightArmClass =
    effectiveAction === 'wave'
      ? 'robo-arm-wave-r'
      : effectiveAction === 'hop'
        ? 'robo-arm-cheer-r'
        : effectiveAction === 'dance'
          ? 'robo-arm-dance-r'
          : effectiveAction === 'think'
            ? 'robo-arm-think-r'
            : !studyMode
              ? 'robo-arm-idle-r'
              : '';

  const leftLegClass =
    effectiveAction === 'hop'
      ? 'robo-leg-hop'
      : effectiveAction === 'dance'
        ? 'robo-leg-dance-l'
        : '';

  const rightLegClass =
    effectiveAction === 'hop'
      ? 'robo-leg-hop'
      : effectiveAction === 'dance'
        ? 'robo-leg-dance-r'
        : '';

  return (
    <svg
      viewBox="0 0 120 144"
      className={cn(
        'w-[84px] h-[100px] sm:w-[92px] sm:h-[110px] overflow-visible select-none drop-shadow-[0_10px_18px_rgba(6,78,59,0.32)] dark:drop-shadow-[0_10px_22px_rgba(0,0,0,0.75)]',
        className
      )}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="roboShellGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id="roboArmorDark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id="roboCoreGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accentBright} />
          <stop offset="70%" stopColor={accent} />
          <stop offset="100%" stopColor="#065f46" />
        </radialGradient>
      </defs>

      {/* Ground Contact Shadow */}
      <ellipse
        cx="60"
        cy="137"
        rx="28"
        ry="4.5"
        fill="#020617"
        fillOpacity="0.26"
        className={!studyMode ? 'robo-part robo-shadow-pulse' : undefined}
      />

      {/* Articulated Robot Assembly */}
      <g className={cn('robo-part', bodyActionClass)}>
        {/* Thruster Glow during Hop */}
        {effectiveAction === 'hop' && (
          <g className="robo-part robo-thruster-flare">
            <ellipse cx="46" cy="133" rx="6" ry="3.5" fill={accentBright} fillOpacity="0.7" />
            <ellipse cx="74" cy="133" rx="6" ry="3.5" fill={accentBright} fillOpacity="0.7" />
          </g>
        )}

        {/* LEFT LEG + KNEE + MAGNETIC BOOT */}
        <g className={cn('robo-part robo-joint-leg', leftLegClass)}>
          {/* Hip Servo Ball */}
          <circle cx="46" cy="99" r="5" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
          {/* Upper Thigh */}
          <rect x="41.5" y="101" width="9" height="12" rx="3.5" fill="url(#roboShellGrad)" stroke="#334155" strokeWidth="1.5" />
          {/* Knee Joint Bolt */}
          <circle cx="46" cy="113" r="3.4" fill={accent} stroke="#0f172a" strokeWidth="1.2" />
          {/* Lower Shin */}
          <rect x="41" y="115" width="10" height="11" rx="3" fill="#94a3b8" stroke="#334155" strokeWidth="1.5" />
          {/* Foot / Boot */}
          <path
            d="M 36 128 C 36 124 41 122 47 122 C 52 122 54 125 54 129 C 54 131 52 132 49 132 H 39 C 37 132 36 130.5 36 128 Z"
            fill="url(#roboArmorDark)"
            stroke="#0f172a"
            strokeWidth="1.5"
          />
          <rect x="37.5" y="128.5" width="14.5" height="2.2" rx="1" fill={accentBright} />
        </g>

        {/* RIGHT LEG + KNEE + MAGNETIC BOOT */}
        <g className={cn('robo-part robo-joint-leg', rightLegClass)}>
          <circle cx="74" cy="99" r="5" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
          <rect x="69.5" y="101" width="9" height="12" rx="3.5" fill="url(#roboShellGrad)" stroke="#334155" strokeWidth="1.5" />
          <circle cx="74" cy="113" r="3.4" fill={accent} stroke="#0f172a" strokeWidth="1.2" />
          <rect x="69" y="115" width="10" height="11" rx="3" fill="#94a3b8" stroke="#334155" strokeWidth="1.5" />
          <path
            d="M 66 129 C 66 125 68 122 73 122 C 79 122 84 124 84 128 C 84 130.5 83 132 81 132 H 71 C 68 132 66 131 66 129 Z"
            fill="url(#roboArmorDark)"
            stroke="#0f172a"
            strokeWidth="1.5"
          />
          <rect x="68" y="128.5" width="14.5" height="2.2" rx="1" fill={accentBright} />
        </g>

        {/* LEFT ARM (Jointed Shoulder -> Forearm -> Mechanical Hand/Claw) */}
        <g className={cn('robo-part robo-joint-arm-l', leftArmClass)}>
          {/* Shoulder Socket */}
          <circle cx="33" cy="66" r="5.5" fill="#334155" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="33" cy="66" r="2.2" fill={accentBright} />
          {/* Upper Arm */}
          <rect x="21" y="65" width="9.5" height="15" rx="4.5" transform="rotate(14 26 72)" fill="url(#roboShellGrad)" stroke="#334155" strokeWidth="1.6" />
          {/* Elbow Joint */}
          <circle cx="23.5" cy="80.5" r="3.5" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
          {/* Forearm */}
          <rect x="17.5" y="81" width="9" height="12" rx="4" transform="rotate(8 22 87)" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          {/* Gripper Hand */}
          <path
            d="M 16.5 92.5 C 14.5 95 15 99.5 18 100.5 M 24.5 92.5 C 26.5 95 25.5 99.5 22.5 100.5"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* RIGHT ARM (Waves warmly on Welcome & Raises on Cheers / Thinks!) */}
        <g className={cn('robo-part robo-joint-arm-r', rightArmClass)}>
          <circle cx="87" cy="66" r="5.5" fill="#334155" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="87" cy="66" r="2.2" fill={accentBright} />
          <rect x="89.5" y="65" width="9.5" height="15" rx="4.5" transform="rotate(-14 94 72)" fill="url(#roboShellGrad)" stroke="#334155" strokeWidth="1.6" />
          <circle cx="96.5" cy="80.5" r="3.5" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
          <rect x="93.5" y="81" width="9" height="12" rx="4" transform="rotate(-8 98 87)" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <path
            d="M 95.5 92.5 C 93.5 95 94.5 99.5 97.5 100.5 M 103.5 92.5 C 105.5 95 105 99.5 102 100.5"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* TORSO / CHASSIS + GLOWING REACTOR CORE */}
        <g className={cn('robo-part robo-joint-torso', torsoClass)}>
          {/* Waist Hinge */}
          <rect x="47" y="92" width="26" height="7" rx="3" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
          {/* Armored Body Shell */}
          <rect
            x="35"
            y="57"
            width="50"
            height="38"
            rx="12"
            fill="url(#roboShellGrad)"
            stroke="#0f766e"
            strokeWidth="2"
          />
          {/* Top Shoulder Armor Collar */}
          <path
            d="M 38 64 C 44 59 76 59 82 64"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Chest Core Console */}
          <rect x="44" y="67" width="32" height="21" rx="7" fill="url(#roboArmorDark)" stroke="#475569" strokeWidth="1.2" />
          {/* Glowing Reactor Core */}
          <circle
            cx="54"
            cy="77.5"
            r="6.2"
            fill="url(#roboCoreGrad)"
            className={!studyMode ? 'robo-part robo-core-pulse' : undefined}
          />
          <circle cx="54" cy="77.5" r="2.3" fill="#ffffff" fillOpacity="0.85" />
          {/* Telemetry LED Status Bars */}
          <rect x="64" y="72.5" width="7" height="2.2" rx="1" fill={accentBright} />
          <rect x="64" y="76.5" width="5" height="2.2" rx="1" fill={isOpen ? '#fbbf24' : accentBright} />
          <rect x="64" y="80.5" width="7" height="2.2" rx="1" fill={accentBright} fillOpacity="0.65" />
        </g>

        {/* NECK SERVO + ARTICULATED ROBO HEAD + ANTENNA */}
        <g className={cn('robo-part robo-joint-head', headClass)}>
          {/* Neck Joint */}
          <rect x="52" y="50" width="16" height="8" rx="3" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
          <line x1="55" y1="54" x2="65" y2="54" stroke={accentBright} strokeWidth="1.5" strokeLinecap="round" />

          {/* Antenna Coil + Pulsing Beacon */}
          <g className={!studyMode ? 'robo-part robo-antenna-bob' : undefined}>
            <path d="M 60 15 V 6" stroke="#64748b" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="60" cy="4.8" r="4.2" fill={visorGlow} stroke="#0f172a" strokeWidth="1.2" />
            <circle cx="58.8" cy="3.6" r="1.3" fill="#ffffff" fillOpacity="0.85" />
          </g>

          {/* Left & Right Audio Side Pods */}
          <rect x="22" y="25" width="6.5" height="16" rx="3" fill={accent} stroke="#0f172a" strokeWidth="1.5" />
          <rect x="91.5" y="25" width="6.5" height="16" rx="3" fill={accent} stroke="#0f172a" strokeWidth="1.5" />

          {/* Robo Head Housing */}
          <rect
            x="27"
            y="14"
            width="66"
            height="39"
            rx="15"
            fill="url(#roboShellGrad)"
            stroke="#0f766e"
            strokeWidth="2.2"
          />

          {/* Glass Visor Bezel */}
          <rect x="33" y="20" width="54" height="27" rx="10.5" fill="#061614" stroke="#1e293b" strokeWidth="1.5" />
          {/* Visor Top Specular Glint */}
          <path d="M 39 22.5 H 79" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1.5" strokeLinecap="round" />

          {/* Cursor-Tracking Glowing Visor Eyes */}
          <VisorEyes offset={offset} mood={effectiveMood} studyMode={studyMode} />

          {/* Digital Mouth Expression */}
          <path
            d={
              effectiveMood === 'happy' || effectiveMood === 'excited' || effectiveAction === 'wave'
                ? 'M 52.5 41.5 Q 60 45.8 67.5 41.5'
                : effectiveMood === 'curious'
                  ? 'M 56 42.5 Q 61 40.5 65 42.5'
                  : 'M 54 42.5 H 66'
            }
            stroke={visorGlow}
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </g>
    </svg>
  );
}
