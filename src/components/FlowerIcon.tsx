import React from 'react';

export const FlowerIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 60,
  className = '',
}) => (
  <svg
    viewBox="0 0 64 64"
    width={size}
    height={size}
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Bồn hoa lễ tân"
  >
    {/* Subtle tabletop shadow */}
    <ellipse cx="32" cy="57.5" rx="14" ry="2.5" fill="#cbd5e1" opacity="0.65" />

    {/* Lush green foliage layer (back) */}
    <path
      d="M32 36 C20 34, 10 25, 11 18 C16 17, 25 23, 32 34 Z"
      fill="#2d6a4f"
    />
    <path
      d="M32 36 C44 34, 54 25, 53 18 C48 17, 39 23, 32 34 Z"
      fill="#2d6a4f"
    />
    <path
      d="M32 34 C25 22, 24 11, 32 6 C40 11, 39 22, 32 34 Z"
      fill="#40916c"
    />

    {/* Front bright leaves */}
    <path
      d="M32 38 C21 39, 13 33, 13 27 C19 26, 26 30, 32 37 Z"
      fill="#52b788"
    />
    <path
      d="M32 38 C43 39, 51 33, 51 27 C45 26, 38 30, 32 37 Z"
      fill="#52b788"
    />

    {/* Reception floral cluster (ivory & soft rose accents) */}
    {/* Left bloom */}
    <g transform="translate(21 22)">
      <circle cx="0" cy="-3.5" r="3.4" fill="#f8d7da" />
      <circle cx="3.3" cy="-1.1" r="3.4" fill="#f5c2c7" />
      <circle cx="2" cy="2.8" r="3.4" fill="#f8d7da" />
      <circle cx="-2" cy="2.8" r="3.4" fill="#f5c2c7" />
      <circle cx="-3.3" cy="-1.1" r="3.4" fill="#f8d7da" />
      <circle cx="0" cy="0" r="2.2" fill="#e9a84c" />
    </g>

    {/* Right bloom */}
    <g transform="translate(43 22)">
      <circle cx="0" cy="-3.5" r="3.4" fill="#f8d7da" />
      <circle cx="3.3" cy="-1.1" r="3.4" fill="#f5c2c7" />
      <circle cx="2" cy="2.8" r="3.4" fill="#f8d7da" />
      <circle cx="-2" cy="2.8" r="3.4" fill="#f5c2c7" />
      <circle cx="-3.3" cy="-1.1" r="3.4" fill="#f8d7da" />
      <circle cx="0" cy="0" r="2.2" fill="#e9a84c" />
    </g>

    {/* Center focal bloom */}
    <g transform="translate(32 15.5)">
      <circle cx="0" cy="-4.5" r="4.2" fill="#fff5f5" />
      <circle cx="4.3" cy="-1.4" r="4.2" fill="#fde2e4" />
      <circle cx="2.7" cy="3.6" r="4.2" fill="#fff5f5" />
      <circle cx="-2.7" cy="3.6" r="4.2" fill="#fde2e4" />
      <circle cx="-4.3" cy="-1.4" r="4.2" fill="#fff5f5" />
      <circle cx="0" cy="0" r="3" fill="#e06d78" />
      <circle cx="0" cy="0" r="1.4" fill="#f4b942" />
    </g>

    {/* Small white accent buds */}
    <circle cx="26.5" cy="29" r="2.3" fill="#fff8f0" stroke="#e2e8f0" strokeWidth="0.6" />
    <circle cx="37.5" cy="29" r="2.3" fill="#fff8f0" stroke="#e2e8f0" strokeWidth="0.6" />
    <circle cx="32" cy="27.5" r="2.6" fill="#fad2e1" />
    <circle cx="32" cy="27.5" r="1" fill="#e9a84c" />

    {/* Minimalist ceramic/wood office planter pot */}
    <path
      d="M19 38 L45 38 L41.5 55 C41.2 56.2, 40.1 57, 38.9 57 L25.1 57 C23.9 57, 22.8 56.2, 22.5 55 Z"
      fill="#d6c7b2"
      stroke="#9c856b"
      strokeWidth="1.2"
    />
    {/* Subtle vertical shading on planter */}
    <path
      d="M34 38 L45 38 L41.5 55 C41.2 56.2, 40.1 57, 38.9 57 L32 57 Z"
      fill="#bfa98e"
      opacity="0.45"
    />
    {/* Planter top rim */}
    <rect
      x="17.5"
      y="35"
      width="29"
      height="4.2"
      rx="1.8"
      fill="#ede4d8"
      stroke="#9c856b"
      strokeWidth="1.2"
    />
    {/* Decorative walnut band */}
    <path d="M20.2 42 L43.8 42" stroke="#8b6f52" strokeWidth="1.4" opacity="0.7" />
  </svg>
);
