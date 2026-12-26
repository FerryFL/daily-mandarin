import React from "react";

interface BrandLogoProps {
  className?: string;
}

/**
 * Kawan Mandarin "Panda Play" logomark:
 * Minimalist speech bubble with panda ears + play triangle (no text).
 */
export function BrandLogo({ className = "w-10 h-10" }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Panda Ears */}
      <circle cx="20" cy="18.5" r="7" fill="#FFFFFF" />
      <circle cx="44" cy="18.5" r="7" fill="#FFFFFF" />
      {/* Speech Bubble Head */}
      <path
        d="M13.5 33C13.5 23.5 21.78 15.8 32 15.8C42.22 15.8 50.5 23.5 50.5 33C50.5 42.5 42.22 50.2 32 50.2C29.2 50.2 26.5 49.6 24.1 48.55L15.9 51.5C14.7 51.93 13.55 50.8 14 49.6L16.85 42.1C14.75 39.5 13.5 36.4 13.5 33Z"
        fill="#FFFFFF"
      />
      {/* Play Triangle */}
      <path
        d="M28.2 27.1C28.2 25.75 29.7 24.92 30.84 25.63L40.2 31.48C41.27 32.15 41.27 33.75 40.2 34.42L30.84 40.27C29.7 40.98 28.2 40.15 28.2 38.8V27.1Z"
        fill="#FF5A5F"
      />
    </svg>
  );
}
