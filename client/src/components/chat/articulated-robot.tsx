'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type RobotAction =
  | 'idle'
  | 'wave'
  | 'jetpack'
  | 'dance'
  | 'scan'
  | 'think'
  | 'salute'
  | 'spin'
  | 'sprint'
  | 'peek'
  | 'nod';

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
              <circle
                cx={cx}
                cy={32.5}
                r={rOuter}
                fill={glowColor}
                fillOpacity={0.22}
                stroke={glowColor}
                strokeWidth="1.5"
              />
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
                <circle cx={cx - 0.9} cy={31.4} r="1.15" fill={irisCore} />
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
        !studyMode && action === 'think' && 'robo-part robo-head-think',
        !studyMode && action === 'scan' && 'robo-part robo-head-scan'
      )}
      aria-hidden="true"
    >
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
      <rect x="23" y="25" width="5.5" height="15" rx="2.5" fill={accent} fillOpacity="0.85" />
      <rect x="91.5" y="25" width="5.5" height="15" rx="2.5" fill={accent} fillOpacity="0.85" />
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
      <rect x="34" y="21" width="52" height="26" rx="10" fill="#071a17" />
      <VisorEyes offset={offset} mood={studyMode ? 'normal' : mood} studyMode={studyMode} />
      <path
        d={
          mood === 'happy' || mood === 'excited' || action === 'wave' || action === 'salute'
            ? 'M 52 41 Q 60 45.5 68 41'
            : action === 'think'
              ? 'M 55 42.5 Q 60 40.5 65 42.5'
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
  isThinking?: boolean;
  className?: string;
}

/**
 * Full multi-joint articulated SVG robot mascot:
 * - Hierarchical shoulders -> elbows -> pinching gripper claws
 * - Hierarchical hips -> knees -> hinged magnetic boots + thruster flames
 * - Radar scan cones, antenna sonar waves, chest reactor orbit ring & animated equalizer LEDs
 * - Cursor-tracking eyes + subtle head parallax tilt
 */
export function ArticulatedRobot({
  offset,
  action = 'idle',
  mood = 'normal',
  studyMode = false,
  isOpen = false,
  isThinking = false,
  className,
}: ArticulatedRobotProps) {
  const effectiveAction: RobotAction = studyMode ? 'idle' : isThinking ? 'think' : action;
  const effectiveMood: RobotEyeMood = studyMode
    ? 'normal'
    : isThinking
      ? 'curious'
      : mood;

  const accent = studyMode ? '#fbbf24' : '#10b981';
  const accentBright = studyMode ? '#fde68a' : '#34d399';
  const visorGlow = studyMode ? '#fbbf24' : '#34d399';

  const subtleFollowTilt = studyMode
    ? 0
    : Math.max(-5.5, Math.min(5.5, offset.x * 1.8));

  const bodyActionClass =
    effectiveAction === 'jetpack'
      ? 'robo-whole-jetpack'
      : effectiveAction === 'dance'
        ? 'robo-whole-dance'
        : effectiveAction === 'spin'
          ? 'robo-whole-spin'
          : effectiveAction === 'sprint'
            ? 'robo-whole-sprint'
            : effectiveAction === 'peek'
              ? 'robo-whole-peek'
              : '';

  const headClass =
    effectiveAction === 'wave'
      ? 'robo-head-wave'
      : effectiveAction === 'think'
        ? 'robo-head-think'
        : effectiveAction === 'scan'
          ? 'robo-head-scan'
          : effectiveAction === 'salute'
            ? 'robo-head-salute'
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
        : effectiveAction === 'sprint'
          ? 'robo-torso-sprint'
          : effectiveAction === 'think'
            ? 'robo-torso-think'
            : !studyMode
              ? 'robo-torso-breathe'
              : '';

  const leftShoulderClass =
    effectiveAction === 'jetpack'
      ? 'robo-arm-jetpack-l'
      : effectiveAction === 'dance'
        ? 'robo-arm-dance-l'
        : effectiveAction === 'sprint'
          ? 'robo-arm-sprint-l'
          : effectiveAction === 'salute'
            ? 'robo-arm-salute-l'
            : effectiveAction === 'peek'
              ? 'robo-arm-peek-l'
              : effectiveAction === 'think'
                ? 'robo-arm-hip-l'
                : !studyMode
                  ? 'robo-arm-idle-l'
                  : '';

  const leftElbowClass =
    effectiveAction === 'dance'
      ? 'robo-elbow-dance-l'
      : effectiveAction === 'sprint'
        ? 'robo-elbow-sprint-l'
        : effectiveAction === 'peek'
          ? 'robo-elbow-peek-l'
          : !studyMode
            ? 'robo-elbow-idle'
            : '';

  const rightShoulderClass =
    effectiveAction === 'wave'
      ? 'robo-arm-wave-r'
      : effectiveAction === 'jetpack'
        ? 'robo-arm-jetpack-r'
        : effectiveAction === 'dance'
          ? 'robo-arm-dance-r'
          : effectiveAction === 'sprint'
            ? 'robo-arm-sprint-r'
            : effectiveAction === 'salute'
              ? 'robo-arm-salute-r'
              : effectiveAction === 'scan'
                ? 'robo-arm-scan-r'
                : effectiveAction === 'think'
                  ? 'robo-arm-think-r'
                  : !studyMode
                    ? 'robo-arm-idle-r'
                    : '';

  const rightElbowClass =
    effectiveAction === 'wave'
      ? 'robo-elbow-wave-r'
      : effectiveAction === 'salute'
        ? 'robo-elbow-salute-r'
        : effectiveAction === 'think'
          ? 'robo-elbow-think-r'
          : effectiveAction === 'scan'
            ? 'robo-elbow-scan-r'
            : effectiveAction === 'dance'
              ? 'robo-elbow-dance-r'
              : effectiveAction === 'sprint'
                ? 'robo-elbow-sprint-r'
                : !studyMode
                  ? 'robo-elbow-idle'
                  : '';

  const leftHipClass =
    effectiveAction === 'jetpack' || effectiveAction === 'spin'
      ? 'robo-leg-tuck-l'
      : effectiveAction === 'dance'
        ? 'robo-leg-dance-l'
        : effectiveAction === 'sprint'
          ? 'robo-leg-sprint-l'
          : '';

  const rightHipClass =
    effectiveAction === 'jetpack' || effectiveAction === 'spin'
      ? 'robo-leg-tuck-r'
      : effectiveAction === 'dance'
        ? 'robo-leg-dance-r'
        : effectiveAction === 'sprint'
          ? 'robo-leg-sprint-r'
          : '';

  const leftKneeClass =
    effectiveAction === 'jetpack' || effectiveAction === 'spin'
      ? 'robo-knee-tuck'
      : effectiveAction === 'sprint'
        ? 'robo-knee-sprint-l'
        : effectiveAction === 'dance'
          ? 'robo-knee-dance-l'
          : '';

  const rightKneeClass =
    effectiveAction === 'jetpack' || effectiveAction === 'spin'
      ? 'robo-knee-tuck'
      : effectiveAction === 'sprint'
        ? 'robo-knee-sprint-r'
        : effectiveAction === 'dance'
          ? 'robo-knee-dance-r'
          : '';

  const showJetFlames =
    !studyMode && (effectiveAction === 'jetpack' || effectiveAction === 'spin');

  return (
    <svg
      viewBox="0 0 120 148"
      className={cn(
        'w-[68px] h-[82px] sm:w-[74px] sm:h-[90px] overflow-visible select-none drop-shadow-[0_8px_14px_rgba(6,78,59,0.3)] dark:drop-shadow-[0_8px_18px_rgba(0,0,0,0.75)]',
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
        <linearGradient id="roboFlameGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor={accentBright} />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="roboScanCone" x1="1" y1="0.5" x2="0" y2="0.5">
          <stop offset="0%" stopColor={accentBright} stopOpacity="0.45" />
          <stop offset="100%" stopColor={accentBright} stopOpacity="0" />
        </linearGradient>
        <linearGradient id="roboBaseLineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={accent} stopOpacity="0" />
          <stop offset="14%" stopColor={accent} stopOpacity="0.65" />
          <stop offset="50%" stopColor={accentBright} stopOpacity="0.88" />
          <stop offset="86%" stopColor={accent} stopOpacity="0.65" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
        <radialGradient id="roboBasePadGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="65%" stopColor={accent} stopOpacity="0.16" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Light Translucent Standing Platform, Horizon Line & Sole Contacts */}
      <g aria-hidden="true">
        <ellipse
          cx="60"
          cy="134.5"
          rx="54"
          ry="9.5"
          fill="url(#roboBasePadGrad)"
        />
        <ellipse
          cx="60"
          cy="133.8"
          rx="42"
          ry="6"
          fill={accent}
          fillOpacity="0.16"
          stroke={accent}
          strokeOpacity="0.52"
          strokeWidth="1.8"
        />
        <line
          x1="-12"
          y1="133.8"
          x2="132"
          y2="133.8"
          stroke="url(#roboBaseLineGrad)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Direct Left & Right Boot Floor Contact Shadows */}
        <ellipse
          cx="45"
          cy="133"
          rx={showJetFlames ? '6.5' : '11.5'}
          ry={showJetFlames ? '1.8' : '2.8'}
          fill="#020617"
          fillOpacity={showJetFlames ? '0.16' : '0.32'}
        />
        <ellipse
          cx="75"
          cy="133"
          rx={showJetFlames ? '6.5' : '11.5'}
          ry={showJetFlames ? '1.8' : '2.8'}
          fill="#020617"
          fillOpacity={showJetFlames ? '0.16' : '0.32'}
        />
      </g>

      {/* Articulated Robot Assembly */}
      <g className={cn('robo-part', bodyActionClass)}>
        {/* LEFT LEG (Hip -> Thigh -> Nested Knee -> Shin -> Magnetic Boot + Thruster) */}
        <g className={cn('robo-part robo-joint-leg', leftHipClass)}>
          <circle cx="46" cy="99" r="5" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
          <rect
            x="41.5"
            y="101"
            width="9"
            height="12"
            rx="3.5"
            fill="url(#roboShellGrad)"
            stroke="#334155"
            strokeWidth="1.5"
          />

          {/* Left Knee Pivot Sub-Assembly */}
          <g className={cn('robo-part robo-joint-knee', leftKneeClass)}>
            <circle cx="46" cy="113" r="3.4" fill={accent} stroke="#0f172a" strokeWidth="1.2" />
            <rect
              x="41"
              y="115"
              width="10"
              height="11"
              rx="3"
              fill="#94a3b8"
              stroke="#334155"
              strokeWidth="1.5"
            />
            <path
              d="M 36 128 C 36 124 41 122 47 122 C 52 122 54 125 54 129 C 54 131 52 132 49 132 H 39 C 37 132 36 130.5 36 128 Z"
              fill="url(#roboArmorDark)"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <rect x="37.5" y="128.5" width="14.5" height="2.2" rx="1" fill={accentBright} />
            {showJetFlames && (
              <path
                d="M 40 132 L 45 147 L 50 132 Z"
                fill="url(#roboFlameGrad)"
                className="robo-part robo-thruster-flare"
              />
            )}
          </g>
        </g>

        {/* RIGHT LEG (Hip -> Thigh -> Nested Knee -> Shin -> Magnetic Boot + Thruster) */}
        <g className={cn('robo-part robo-joint-leg', rightHipClass)}>
          <circle cx="74" cy="99" r="5" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
          <rect
            x="69.5"
            y="101"
            width="9"
            height="12"
            rx="3.5"
            fill="url(#roboShellGrad)"
            stroke="#334155"
            strokeWidth="1.5"
          />

          {/* Right Knee Pivot Sub-Assembly */}
          <g className={cn('robo-part robo-joint-knee', rightKneeClass)}>
            <circle cx="74" cy="113" r="3.4" fill={accent} stroke="#0f172a" strokeWidth="1.2" />
            <rect
              x="69"
              y="115"
              width="10"
              height="11"
              rx="3"
              fill="#94a3b8"
              stroke="#334155"
              strokeWidth="1.5"
            />
            <path
              d="M 66 129 C 66 125 68 122 73 122 C 79 122 84 124 84 128 C 84 130.5 83 132 81 132 H 71 C 68 132 66 131 66 129 Z"
              fill="url(#roboArmorDark)"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <rect x="68" y="128.5" width="14.5" height="2.2" rx="1" fill={accentBright} />
            {showJetFlames && (
              <path
                d="M 70 132 L 75 147 L 80 132 Z"
                fill="url(#roboFlameGrad)"
                className="robo-part robo-thruster-flare"
              />
            )}
          </g>
        </g>

        {/* LEFT ARM (Shoulder -> Upper Arm -> Nested Elbow -> Forearm -> Animated Gripper Claw) */}
        <g className={cn('robo-part robo-joint-arm-l', leftShoulderClass)}>
          <circle cx="33" cy="66" r="5.5" fill="#334155" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="33" cy="66" r="2.2" fill={accentBright} />
          <rect
            x="21"
            y="65"
            width="9.5"
            height="15"
            rx="4.5"
            transform="rotate(14 26 72)"
            fill="url(#roboShellGrad)"
            stroke="#334155"
            strokeWidth="1.6"
          />

          {/* Nested Left Elbow Joint */}
          <g className={cn('robo-part robo-joint-elbow-l', leftElbowClass)}>
            <circle cx="23.5" cy="80.5" r="3.5" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
            <rect
              x="17.5"
              y="81"
              width="9"
              height="12"
              rx="4"
              transform="rotate(8 22 87)"
              fill="#cbd5e1"
              stroke="#334155"
              strokeWidth="1.5"
            />
            <g className={!studyMode ? 'robo-part robo-claw-pinch' : undefined}>
              <path
                d="M 16.5 92.5 C 14.5 95 15 99.5 18 100.5 M 24.5 92.5 C 26.5 95 25.5 99.5 22.5 100.5"
                stroke={accent}
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
        </g>

        {/* RIGHT ARM (Shoulder -> Upper Arm -> Nested Elbow -> Forearm -> Animated Gripper Claw) */}
        <g className={cn('robo-part robo-joint-arm-r', rightShoulderClass)}>
          <circle cx="87" cy="66" r="5.5" fill="#334155" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="87" cy="66" r="2.2" fill={accentBright} />
          <rect
            x="89.5"
            y="65"
            width="9.5"
            height="15"
            rx="4.5"
            transform="rotate(-14 94 72)"
            fill="url(#roboShellGrad)"
            stroke="#334155"
            strokeWidth="1.6"
          />

          {/* Nested Right Elbow Joint */}
          <g className={cn('robo-part robo-joint-elbow-r', rightElbowClass)}>
            <circle cx="96.5" cy="80.5" r="3.5" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
            <rect
              x="93.5"
              y="81"
              width="9"
              height="12"
              rx="4"
              transform="rotate(-8 98 87)"
              fill="#cbd5e1"
              stroke="#334155"
              strokeWidth="1.5"
            />
            <g className={!studyMode ? 'robo-part robo-claw-pinch' : undefined}>
              <path
                d="M 95.5 92.5 C 93.5 95 94.5 99.5 97.5 100.5 M 103.5 92.5 C 105.5 95 105 99.5 102 100.5"
                stroke={accent}
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
        </g>

        {/* TORSO / CHASSIS + ROTATING REACTOR ORBIT + ANIMATED EQUALIZER LEDs */}
        <g className={cn('robo-part robo-joint-torso', torsoClass)}>
          <rect x="47" y="92" width="26" height="7" rx="3" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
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
          <path
            d="M 38 64 C 44 59 76 59 82 64"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />

          {/* Chest Core Console */}
          <rect x="43" y="67" width="34" height="21" rx="7" fill="url(#roboArmorDark)" stroke="#475569" strokeWidth="1.2" />

          {/* Orbital Spinning Core Ring */}
          {!studyMode && (
            <circle
              cx="53.5"
              cy="77.5"
              r="7.8"
              fill="none"
              stroke={accentBright}
              strokeWidth="1.2"
              strokeDasharray="6 4"
              strokeOpacity="0.85"
              className={
                isThinking || effectiveAction === 'scan' || effectiveAction === 'jetpack'
                  ? 'robo-part robo-core-spin-fast'
                  : 'robo-part robo-core-spin'
              }
            />
          )}

          <circle
            cx="53.5"
            cy="77.5"
            r="5.6"
            fill="url(#roboCoreGrad)"
            className={!studyMode ? 'robo-part robo-core-pulse' : undefined}
          />
          <circle cx="53.5" cy="77.5" r="2.1" fill="#ffffff" fillOpacity="0.85" />

          {/* Equalizer Spectrum Bars */}
          <g aria-hidden="true">
            <rect
              x="64"
              y="72"
              width="2.2"
              height="10.5"
              rx="1"
              fill={accentBright}
              className={!studyMode ? 'robo-part robo-eq-1' : undefined}
            />
            <rect
              x="67.8"
              y="72"
              width="2.2"
              height="10.5"
              rx="1"
              fill={isOpen ? '#fbbf24' : accentBright}
              className={!studyMode ? 'robo-part robo-eq-2' : undefined}
            />
            <rect
              x="71.6"
              y="72"
              width="2.2"
              height="10.5"
              rx="1"
              fill={accentBright}
              className={!studyMode ? 'robo-part robo-eq-3' : undefined}
            />
          </g>
        </g>

        {/* NECK SERVO + CURSOR PARALLAX HEAD TILT + ANTENNA SONAR */}
        <g
          style={{
            transform: `rotate(${subtleFollowTilt.toFixed(2)}deg)`,
            transformOrigin: '60px 55px',
            transition: 'transform 160ms ease-out',
          }}
        >
          <g className={cn('robo-part robo-joint-head', headClass)}>
            {/* Neck Bellows */}
            <rect x="52" y="50" width="16" height="8" rx="3" fill="#475569" stroke="#1e293b" strokeWidth="1.5" />
            <line x1="55" y1="54" x2="65" y2="54" stroke={accentBright} strokeWidth="1.5" strokeLinecap="round" />

            {/* Holographic Scan Beam during 'scan' */}
            {!studyMode && effectiveAction === 'scan' && (
              <polygon
                points="46,32 -14,12 -14,54"
                fill="url(#roboScanCone)"
                className="robo-part robo-scan-cone"
              />
            )}

            {/* Antenna Coil + Beacon + Sonar Waves */}
            <g className={!studyMode ? 'robo-part robo-antenna-bob' : undefined}>
              <path d="M 60 15 V 6" stroke="#64748b" strokeWidth="2.6" strokeLinecap="round" />
              {!studyMode &&
                (effectiveAction === 'scan' || effectiveAction === 'think' || effectiveAction === 'wave') && (
                  <circle
                    cx="60"
                    cy="4.8"
                    r="8"
                    fill="none"
                    stroke={visorGlow}
                    strokeWidth="1.4"
                    className="robo-part robo-sonar-ping"
                  />
                )}
              <circle cx="60" cy="4.8" r="4.2" fill={visorGlow} stroke="#0f172a" strokeWidth="1.2" />
              <circle cx="58.8" cy="3.6" r="1.3" fill="#ffffff" fillOpacity="0.85" />
            </g>

            {/* Left & Right Audio Side Pods (pulse subtly on action) */}
            <rect
              x="22"
              y="25"
              width="6.5"
              height="16"
              rx="3"
              fill={accent}
              stroke="#0f172a"
              strokeWidth="1.5"
              className={!studyMode && effectiveAction === 'dance' ? 'robo-part robo-ear-bounce' : undefined}
            />
            <rect
              x="91.5"
              y="25"
              width="6.5"
              height="16"
              rx="3"
              fill={accent}
              stroke="#0f172a"
              strokeWidth="1.5"
              className={!studyMode && effectiveAction === 'dance' ? 'robo-part robo-ear-bounce' : undefined}
            />

            {/* Head Armor */}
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

            {/* Visor Screen */}
            <rect x="33" y="20" width="54" height="27" rx="10.5" fill="#061614" stroke="#1e293b" strokeWidth="1.5" />
            <path d="M 39 22.5 H 79" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1.5" strokeLinecap="round" />

            {/* Animated Scanner Sweep Line inside Visor */}
            {!studyMode && (effectiveAction === 'scan' || isThinking) && (
              <rect
                x="35"
                y="21"
                width="3"
                height="25"
                rx="1.5"
                fill={visorGlow}
                fillOpacity="0.32"
                className="robo-part robo-visor-sweep"
              />
            )}

            {/* Cursor-Tracking Glowing Visor Eyes */}
            <VisorEyes offset={offset} mood={effectiveMood} studyMode={studyMode} />

            {/* Expressive LED Mouth */}
            {effectiveMood === 'excited' || effectiveAction === 'wave' || effectiveAction === 'salute' ? (
              <path
                d="M 52.5 41.2 Q 60 46 67.5 41.2 Z"
                fill={visorGlow}
                fillOpacity="0.85"
              />
            ) : (
              <path
                d={
                  effectiveMood === 'happy'
                    ? 'M 52.5 41.5 Q 60 45.8 67.5 41.5'
                    : effectiveMood === 'curious'
                      ? 'M 56 42.5 Q 61 40 65 42.5'
                      : 'M 54 42.5 H 66'
                }
                stroke={visorGlow}
                strokeWidth="1.9"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </g>
      </g>
    </svg>
  );
}
