import React from 'react';

/**
 * Геометричний SVG-аватар AI-рекрутера для Google Meet:
 * - Тулуб: півколо
 * - Голова: коло
 * - Очі: 2 кола
 * - Брови: 2 прямокутники (чим більше промахів -> сильніше скошені до центру; чим кращі відповіді -> нейтральні 0°)
 * - Рот: прямокутник більшість часу (пульсує під час мовлення), а якщо кандидат довго відповідає ->
 *   плавно перетворюється на широку усмішку морального тиску 😏
 */
export default function RecruiterAvatar({
  frownLevel = 0, // 0..1 (0 = нейтральні брови, 1 = максимально насуплені брови)
  waitSeconds = 0, // Секунди очікування відповіді кандидата
  isSpeaking = false,
  compact = false
}) {
  const clampedFrown = Math.max(0, Math.min(1, Number(frownLevel) || 0));

  // Якщо кандидат мовчить/думає > 12 сек — рекрутер починає усміхатися (моральний тиск)
  const pressureLevel = isSpeaking
    ? 0
    : Math.max(0, Math.min(1, (waitSeconds - 12) / 16));
  const isMoralPressureSmile = pressureLevel > 0.05;

  // Кут нахилу брів-прямокутників: від 0° (нейтральні) до 28° (сильно насуплені)
  const browAngle = Number((clampedFrown * 28).toFixed(1));
  const browDropY = Number((clampedFrown * 5.5).toFixed(1));

  // Ширина та вигин усмішки морального тиску зростають із часом очікування
  const smileHalfWidth = 17 + pressureLevel * 10;
  const smileControlY = 113 + pressureLevel * 15;
  const smileCornerY = 114 - pressureLevel * 4;
  const smilePath = `M ${120 - smileHalfWidth} ${smileCornerY} Q 120 ${smileControlY} ${120 + smileHalfWidth} ${smileCornerY}`;

  return (
    <div className={`recruiter-svg-wrapper ${compact ? 'compact' : ''}`}>
      <svg
        viewBox="0 0 240 210"
        className="recruiter-svg-figure"
        role="img"
        aria-label="Геометричний аватар технічного рекрутера"
      >
        <defs>
          <linearGradient id="recruiterTorsoGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <linearGradient id="recruiterHeadGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f0f9ff" />
            <stop offset="100%" stopColor="#bae6fd" />
          </linearGradient>
        </defs>

        {/* 1. ТУЛУБ — півколо */}
        <path
          d="M 32 210 A 88 70 0 0 1 208 210 Z"
          fill="url(#recruiterTorsoGrad)"
          stroke="rgba(255, 255, 255, 0.45)"
          strokeWidth="2.5"
        />

        {/* 2. ГОЛОВА — коло */}
        <circle
          cx="120"
          cy="86"
          r="52"
          fill="url(#recruiterHeadGrad)"
          stroke="#ffffff"
          strokeWidth="3"
        />

        {/* 3. ОЧІ — 2 кола */}
        <g className="recruiter-eyes">
          <circle cx="99" cy="84" r="7.5" fill="#0f172a" />
          <circle cx="96.5" cy="81.5" r="2.2" fill="#ffffff" />

          <circle cx="141" cy="84" r="7.5" fill="#0f172a" />
          <circle cx="138.5" cy="81.5" r="2.2" fill="#ffffff" />
        </g>

        {/* 4. БРОВИ — 2 прямокутники (скошуються до центру залежно від промахів) */}
        <rect
          x="84"
          y={64 + browDropY}
          width="28"
          height="6"
          rx="2"
          fill="#0c4a6e"
          style={{
            transformBox: 'fill-box',
            transformOrigin: 'center',
            transform: `rotate(${browAngle}deg)`,
            transition: 'transform 0.4s ease, y 0.4s ease'
          }}
        />
        <rect
          x="128"
          y={64 + browDropY}
          width="28"
          height="6"
          rx="2"
          fill="#0c4a6e"
          style={{
            transformBox: 'fill-box',
            transformOrigin: 'center',
            transform: `rotate(${-browAngle}deg)`,
            transition: 'transform 0.4s ease, y 0.4s ease'
          }}
        />

        {/* 5. РОТ — прямокутник більшість часу; усмішка (моральний тиск), якщо довго відповідаєш */}
        {!isMoralPressureSmile ? (
          <rect
            x="102"
            y={isSpeaking ? 109 : 112}
            width="36"
            height={isSpeaking ? 11 : 6.5}
            rx="2"
            fill="#0c4a6e"
            className={isSpeaking ? 'recruiter-mouth-talking' : ''}
            style={{ transition: 'all 0.25s ease' }}
          />
        ) : (
          <path
            d={smilePath}
            fill="none"
            stroke="#0c4a6e"
            strokeWidth="5.5"
            strokeLinecap="round"
            style={{ transition: 'all 0.35s ease' }}
          />
        )}
      </svg>
    </div>
  );
}
