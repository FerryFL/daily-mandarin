import React from "react";

interface BrandLogoProps {
  className?: string;
}

/**
 * Kawan Mandarin "Panda Play" logomark:
 * Minimalist panda head silhouette (ears + round head) with play triangle.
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
      <circle cx="19.5" cy="19.5" r="7.2" fill="#FFFFFF" />
      <circle cx="44.5" cy="19.5" r="7.2" fill="#FFFFFF" />
      {/* Round Panda Head */}
      <ellipse cx="32" cy="35" rx="19" ry="17.5" fill="#FFFFFF" />
      {/* Play Triangle */}
      <path
        d="M27.8 28.5C27.8 27.15 29.3 26.32 30.44 27.03L40 32.98C41.07 33.65 41.07 35.25 40 35.92L30.44 41.87C29.3 42.58 27.8 41.75 27.8 40.4V28.5Z"
        fill="#FF5A5F"
      />
    </svg>
  );
}
