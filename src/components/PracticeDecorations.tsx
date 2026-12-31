"use client";

import React from "react";

interface DecorProps {
  className?: string;
}

/** Cute Chinese Red Lantern (灯笼) */
export function LanternDecor({ className = "w-14 h-20" }: DecorProps) {
  return (
    <svg
      viewBox="0 0 64 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Hanging string */}
      <line x1="32" y1="0" x2="32" y2="14" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      {/* Top cap */}
      <rect x="22" y="13" width="20" height="6" rx="3" fill="#F59E0B" />
      {/* Lantern body */}
      <ellipse cx="32" cy="41" rx="23" ry="22" fill="#FF5A5F" />
      {/* Ribs */}
      <ellipse cx="32" cy="41" rx="13" ry="22" stroke="#E11D48" strokeWidth="2" fill="none" opacity="0.6" />
      <line x1="32" y1="19" x2="32" y2="63" stroke="#E11D48" strokeWidth="2" opacity="0.5" />
      {/* Soft highlight */}
      <ellipse cx="23" cy="34" rx="5" ry="9" fill="#FFFFFF" opacity="0.22" />
      {/* Bottom cap */}
      <rect x="23" y="61" width="18" height="5" rx="2.5" fill="#F59E0B" />
      {/* Golden knot */}
      <circle cx="32" cy="70" r="3" fill="#FBBF24" />
      {/* Tassels */}
      <line x1="32" y1="73" x2="32" y2="91" stroke="#FF5A5F" strokeWidth="3" strokeLinecap="round" />
      <line x1="27" y1="74" x2="25" y2="88" stroke="#FB7185" strokeWidth="2" strokeLinecap="round" />
      <line x1="37" y1="74" x2="39" y2="88" stroke="#FB7185" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Fresh Bamboo Stalks (竹子) */
export function BambooDecor({ className = "w-16 h-24" }: DecorProps) {
  return (
    <svg
      viewBox="0 0 72 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Main stalk */}
      <rect x="31" y="14" width="9" height="88" rx="4.5" fill="#10B981" />
      {/* Secondary stalk */}
      <rect x="46" y="34" width="7" height="68" rx="3.5" fill="#34D399" opacity="0.85" />
      {/* Nodes */}
      <rect x="29" y="36" width="13" height="3" rx="1.5" fill="#059669" />
      <rect x="29" y="62" width="13" height="3" rx="1.5" fill="#059669" />
      <rect x="29" y="86" width="13" height="3" rx="1.5" fill="#059669" />
      <rect x="44.5" y="56" width="10" height="2.5" rx="1.25" fill="#059669" />
      <rect x="44.5" y="78" width="10" height="2.5" rx="1.25" fill="#059669" />
      {/* Leaves left */}
      <path d="M31 36C20 30 12 31 6 38C15 41 24 41 31 38Z" fill="#34D399" />
      <path d="M31 36C23 24 16 18 10 18C14 27 21 33 31 36Z" fill="#10B981" />
      <path d="M31 62C21 58 14 60 9 66C17 68 25 67 31 64Z" fill="#34D399" />
      {/* Leaves right */}
      <path d="M40 24C49 16 58 14 66 18C59 25 50 28 40 26Z" fill="#34D399" />
      <path d="M53 56C61 50 67 51 71 56C64 60 58 60 53 58Z" fill="#10B981" />
    </svg>
  );
}

/** Stylized Chinese Auspicious Cloud (祥云) */
export function CloudDecor({ className = "w-20 h-10" }: DecorProps) {
  return (
    <svg
      viewBox="0 0 96 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M22 36H74C81.732 36 88 29.732 88 22C88 15.01 82.878 9.218 76.19 8.176C73.246 3.268 67.878 0 61.75 0C54.996 0 49.146 3.946 46.42 9.656C44.57 8.604 42.432 8 40.15 8C33.438 8 28 13.438 28 20.15C28 20.66 28.032 21.162 28.094 21.656C26.322 20.606 24.252 20 22.04 20C15.39 20 10 25.39 10 32.04C10 34.228 11.772 36 13.96 36H22Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Warm Steaming Chinese Tea Cup (茶) */
export function TeaCupDecor({ className = "w-16 h-16" }: DecorProps) {
  return (
    <svg
      viewBox="0 0 72 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Steam lines */}
      <path
        d="M27 22C25 17 29 14 27 9"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M36 20C34 15 38 11 36 6"
        stroke="#FF5A5F"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M45 22C43 17 47 14 45 9"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Cup body */}
      <path
        d="M16 30H56V43C56 54.0457 47.0457 63 36 63C24.9543 63 16 54.0457 16 43V30Z"
        fill="#FEF3C7"
        stroke="#D97706"
        strokeWidth="3"
      />
      {/* Tea rim */}
      <ellipse cx="36" cy="30" rx="20" ry="4.5" fill="#10B981" stroke="#D97706" strokeWidth="2.5" />
      {/* Decorative band */}
      <path
        d="M22 44C26 47 31 47 36 44C41 41 46 41 50 44"
        stroke="#FF5A5F"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Saucer */}
      <ellipse cx="36" cy="64" rx="24" ry="4" fill="#F59E0B" opacity="0.35" />
    </svg>
  );
}

/** Floating Hanzi Medallion Charm */
export function HanziCharm({
  hanzi,
  accent = "rose",
  className = "",
}: {
  hanzi: string;
  accent?: "rose" | "amber" | "sky" | "emerald" | "violet";
  className?: string;
}) {
  const styles: Record<string, string> = {
    rose: "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-[#FF5A5F]",
    amber: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-300",
    sky: "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/70 text-sky-600 dark:text-sky-300",
    emerald: "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-300",
    violet: "bg-violet-50 dark:bg-violet-950/50 border-violet-200 dark:border-violet-800/70 text-violet-600 dark:text-violet-300",
  };

  return (
    <div
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-2xl border-2 shadow-sm select-none px-3 py-1.5 hanzi-font font-extrabold text-sm ${styles[accent]} ${className}`}
    >
      {hanzi}
    </div>
  );
}
