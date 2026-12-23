"use client";

import React from "react";

export type MascotMood = "happy" | "celebrate" | "sad";

interface MandarinMascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
}

/**
 * "Xiao Bao" (小宝) — Daily Mandarin's cute chubby panda mascot
 * wearing a signature coral (#FF5A5F) scarf!
 */
export function MandarinMascot({
  mood = "happy",
  size = 96,
  className = "",
}: MandarinMascotProps) {
  const animClass =
    mood === "celebrate"
      ? "animate-dm-mascot-bounce"
      : mood === "sad"
      ? "animate-dm-mascot-sad"
      : "animate-dm-mascot-float";

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${animClass} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 140 140"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Celebrate Sparkles */}
        {mood === "celebrate" && (
          <g>
            <path
              d="M18 28L20.5 21L23 28L30 30.5L23 33L20.5 40L18 33L11 30.5L18 28Z"
              fill="#FBBF24"
            />
            <path
              d="M116 22L118 17L120 22L125 24L120 26L118 31L116 26L111 24L116 22Z"
              fill="#FF5A5F"
            />
            <circle cx="122" cy="48" r="3.5" fill="#38BDF8" />
            <circle cx="16" cy="54" r="3" fill="#34D399" />
          </g>
        )}

        {/* Ground Shadow */}
        <ellipse cx="70" cy="128" rx="34" ry="6" fill="#000000" fillOpacity="0.12" />

        {/* Ears (droop slightly when sad) */}
        <g
          transform={
            mood === "sad" ? "translate(0, 4)" : "translate(0, 0)"
          }
        >
          <circle cx="38" cy="36" r="15" fill="#292524" />
          <circle cx="38" cy="36" r="7.5" fill="#44403C" />
          <circle cx="102" cy="36" r="15" fill="#292524" />
          <circle cx="102" cy="36" r="7.5" fill="#44403C" />
        </g>

        {/* Chubby Body */}
        <ellipse
          cx="70"
          cy="102"
          rx="32"
          ry="24"
          fill="#FFFFFF"
          stroke="#292524"
          strokeWidth="3.5"
        />

        {/* Cute Feet */}
        <ellipse cx="52" cy="121" rx="11" ry="7.5" fill="#292524" />
        <ellipse cx="52" cy="122" rx="5" ry="3.5" fill="#FF9CA0" />
        <ellipse cx="88" cy="121" rx="11" ry="7.5" fill="#292524" />
        <ellipse cx="88" cy="122" rx="5" ry="3.5" fill="#FF9CA0" />

        {/* Arms (raised when celebrating, waving when happy, down when sad) */}
        {mood === "celebrate" ? (
          <g>
            <path
              d="M42 96C30 84 24 72 28 64C32 58 40 64 46 78"
              fill="#292524"
              stroke="#292524"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M98 96C110 84 116 72 112 64C108 58 100 64 94 78"
              fill="#292524"
              stroke="#292524"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        ) : mood === "sad" ? (
          <g>
            <ellipse
              cx="42"
              cy="104"
              rx="8"
              ry="13"
              transform="rotate(20 42 104)"
              fill="#292524"
            />
            <ellipse
              cx="98"
              cy="104"
              rx="8"
              ry="13"
              transform="rotate(-20 98 104)"
              fill="#292524"
            />
          </g>
        ) : (
          <g>
            <ellipse
              cx="41"
              cy="100"
              rx="8"
              ry="12"
              transform="rotate(28 41 100)"
              fill="#292524"
            />
            {/* Waving right paw */}
            <ellipse
              cx="104"
              cy="88"
              rx="8"
              ry="13"
              transform="rotate(35 104 88)"
              fill="#292524"
            />
          </g>
        )}

        {/* Signature Coral Scarf (#FF5A5F) */}
        <path
          d="M44 86C52 94 88 94 96 86C99 90 98 96 93 99C82 104 58 104 47 99C42 96 41 90 44 86Z"
          fill="#FF5A5F"
          stroke="#292524"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Scarf Tail */}
        <path
          d="M84 96L93 111L82 113L76 99Z"
          fill="#E11D48"
          stroke="#292524"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Round Panda Head */}
        <ellipse
          cx="70"
          cy="61"
          rx="39"
          ry="34"
          fill="#FFFFFF"
          stroke="#292524"
          strokeWidth="3.5"
        />

        {/* Panda Eye Patches */}
        <ellipse
          cx="52"
          cy="61"
          rx="11"
          ry="9.5"
          transform={mood === "sad" ? "rotate(-18 52 61)" : "rotate(-12 52 61)"}
          fill="#292524"
        />
        <ellipse
          cx="88"
          cy="61"
          rx="11"
          ry="9.5"
          transform={mood === "sad" ? "rotate(18 88 61)" : "rotate(12 88 61)"}
          fill="#292524"
        />

        {/* Eyes based on mood */}
        {mood === "celebrate" ? (
          <g stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d="M47 61C49 56 55 56 57 61" />
            <path d="M83 61C85 56 91 56 93 61" />
          </g>
        ) : mood === "sad" ? (
          <g>
            {/* Big watery puppy eyes */}
            <circle cx="53" cy="61" r="4.2" fill="#FFFFFF" />
            <circle cx="54.2" cy="60" r="1.8" fill="#292524" />
            <circle cx="51.5" cy="59" r="1.4" fill="#FFFFFF" />

            <circle cx="87" cy="61" r="4.2" fill="#FFFFFF" />
            <circle cx="85.8" cy="60" r="1.8" fill="#292524" />
            <circle cx="88.5" cy="59" r="1.4" fill="#FFFFFF" />

            {/* Cute little teardrop */}
            <path
              d="M44 68C44 68 41 72.5 41 74.5C41 76.2 42.3 77.5 44 77.5C45.7 77.5 47 76.2 47 74.5C47 72.5 44 68 44 68Z"
              fill="#38BDF8"
            />
          </g>
        ) : (
          <g>
            {/* Sparkling happy eyes */}
            <circle cx="53" cy="60" r="3.8" fill="#FFFFFF" />
            <circle cx="54.2" cy="59.2" r="1.6" fill="#292524" />
            <circle cx="51.8" cy="58.5" r="1.1" fill="#FFFFFF" />

            <circle cx="87" cy="60" r="3.8" fill="#FFFFFF" />
            <circle cx="85.8" cy="59.2" r="1.6" fill="#292524" />
            <circle cx="88.2" cy="58.5" r="1.1" fill="#FFFFFF" />
          </g>
        )}

        {/* Rosy Cheeks */}
        <ellipse
          cx="41"
          cy="71"
          rx="6"
          ry="3.6"
          fill="#FF8A90"
          fillOpacity={mood === "sad" ? "0.45" : "0.75"}
        />
        <ellipse
          cx="99"
          cy="71"
          rx="6"
          ry="3.6"
          fill="#FF8A90"
          fillOpacity={mood === "sad" ? "0.45" : "0.75"}
        />

        {/* Cute Nose */}
        <ellipse cx="70" cy="67.5" rx="4.5" ry="3" fill="#292524" />

        {/* Mouth based on mood */}
        {mood === "celebrate" ? (
          <path
            d="M62 72.5C64 80 76 80 78 72.5Z"
            fill="#FF5A5F"
            stroke="#292524"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ) : mood === "sad" ? (
          <path
            d="M64 77C66.5 73.5 73.5 73.5 76 77"
            stroke="#292524"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <path
            d="M63 72.5C65.5 76.5 68.5 75.5 70 73C71.5 75.5 74.5 76.5 77 72.5"
            stroke="#292524"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}

        {/* Cute little sweat drop on forehead when sad */}
        {mood === "sad" && (
          <path
            d="M99 42C99 42 96.5 46 96.5 47.5C96.5 48.9 97.6 50 99 50C100.4 50 101.5 48.9 101.5 47.5C101.5 46 99 42 99 42Z"
            fill="#7DD3FC"
          />
        )}
      </svg>
    </div>
  );
}
