import React from 'react';

export const FlowerIcon: React.FC<{ size?: number; className?: string }> = ({ size = 60, className = "" }) => (
  <svg
    viewBox="0 0 60 60"
    width={size}
    height={size}
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="30" cy="15" r="8" fill="#e8a0b0" opacity="0.85" />
    <circle cx="45" cy="25" r="8" fill="#e8a0b0" opacity="0.85" />
    <circle cx="40" cy="42" r="8" fill="#e8a0b0" opacity="0.85" />
    <circle cx="20" cy="42" r="8" fill="#e8a0b0" opacity="0.85" />
    <circle cx="15" cy="25" r="8" fill="#e8a0b0" opacity="0.85" />
    <circle cx="30" cy="30" r="10" fill="#f0c0c8" />
    <circle cx="30" cy="30" r="5" fill="#c86080" />
  </svg>
);
