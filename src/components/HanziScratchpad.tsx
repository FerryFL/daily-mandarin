"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { Eraser, Eye, EyeOff, Undo2 } from "lucide-react";

interface Point {
  x: number;
  y: number;
}

interface HanziScratchpadProps {
  hanzi: string;
  size?: number;
}

export function HanziScratchpad({ hanzi, size = 210 }: HanziScratchpadProps) {
  const chars = Array.from(hanzi).filter((c) => /[\u4e00-\u9fff]/.test(c));
  const [activeIdx, setActiveIdx] = useState(0);
  const [showGuide, setShowGuide] = useState(true);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const drawingRef = useRef(false);
  const currentStrokeRef = useRef<Point[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeChar = chars[activeIdx] ?? hanzi.charAt(0) ?? "";

  // Reset when target word changes
  useEffect(() => {
    setActiveIdx(0);
    setStrokes([]);
  }, [hanzi]);

  const redraw = useCallback(
    (strokeList: Point[][], liveStroke?: Point[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const isDark = document.documentElement.classList.contains("dark");
      ctx.strokeStyle = isDark ? "#F3F4F6" : "#1C1917";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const all = liveStroke && liveStroke.length > 0 ? [...strokeList, liveStroke] : strokeList;

      for (const stroke of all) {
        if (stroke.length === 0) continue;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        if (stroke.length === 1) {
          ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
        } else {
          for (let i = 1; i < stroke.length; i++) {
            const prev = stroke[i - 1];
            const curr = stroke[i];
            const midX = (prev.x + curr.x) / 2;
            const midY = (prev.y + curr.y) / 2;
            ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
          }
          const last = stroke[stroke.length - 1];
          ctx.lineTo(last.x, last.y);
        }
        ctx.stroke();
      }
    },
    [size]
  );

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * size,
      y: ((e.clientY - rect.top) / rect.height) * size,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    currentStrokeRef.current = [pt];
    redraw(strokes, currentStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getPoint(e);
    currentStrokeRef.current.push(pt);
    redraw(strokes, currentStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = [];
    if (finished.length > 0) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleSelectChar = (idx: number) => {
    setActiveIdx(idx);
    setStrokes([]);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Character Switcher when word has 2+ Hanzi */}
      {chars.length > 1 && (
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {chars.map((ch, idx) => (
            <button
              key={`${ch}-${idx}`}
              type="button"
              onClick={() => handleSelectChar(idx)}
              className={`w-9 h-9 rounded-xl text-lg font-extrabold hanzi-font transition-all cursor-pointer border-2 ${
                idx === activeIdx
                  ? "bg-[#FF5A5F] text-white border-rose-700 shadow-xs"
                  : "bg-white dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/60"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {/* Tianzige (田字格) Practice Box */}
      <div
        className="relative rounded-2xl border-2 border-stone-300 dark:border-[#3A415A] bg-[#F8F7F5] dark:bg-[#1D2130] overflow-hidden select-none shadow-inner"
        style={{ width: size, height: size }}
      >
        {/* Tianzige dashed grid lines */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none text-stone-300 dark:text-[#343B54]"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <line
            x1="50"
            y1="0"
            x2="50"
            y2="100"
            stroke="currentColor"
            strokeWidth="0.7"
            strokeDasharray="3 3"
          />
          <line
            x1="0"
            y1="50"
            x2="100"
            y2="50"
            stroke="currentColor"
            strokeWidth="0.7"
            strokeDasharray="3 3"
          />
          <line
            x1="0"
            y1="0"
            x2="100"
            y2="100"
            stroke="currentColor"
            strokeWidth="0.5"
            strokeDasharray="2 4"
            opacity="0.6"
          />
          <line
            x1="100"
            y1="0"
            x2="0"
            y2="100"
            stroke="currentColor"
            strokeWidth="0.5"
            strokeDasharray="2 4"
            opacity="0.6"
          />
        </svg>

        {/* Ghost Character Trace Guide */}
        {showGuide && activeChar && (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center pointer-events-none hanzi-font font-bold text-stone-900/12 dark:text-white/12 leading-none"
            style={{ fontSize: `${Math.round(size * 0.72)}px` }}
          >
            {activeChar}
          </div>
        )}

        {/* Interactive Drawing Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border-2 transition-colors cursor-pointer ${
            showGuide
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
              : "bg-white dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-500"
          }`}
        >
          {showGuide ? (
            <Eye className="w-3.5 h-3.5" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          Bayangan
        </button>

        <button
          type="button"
          onClick={handleUndo}
          disabled={strokes.length === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 disabled:opacity-40 cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
          Undo
        </button>

        <button
          type="button"
          onClick={handleClear}
          disabled={strokes.length === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 disabled:opacity-40 cursor-pointer"
        >
          <Eraser className="w-3.5 h-3.5" />
          Hapus
        </button>
      </div>
    </div>
  );
}
