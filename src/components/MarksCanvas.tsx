import React, { useEffect, useRef } from 'react';
import { MarksFrame } from '../game/types';

interface Props {
  marksRef: React.MutableRefObject<MarksFrame>;
  active: boolean;
}

/**
 * 2D HUD canvas overlay: aim rings with HP pips & status tags,
 * hidden-raider edge arrows, floating score/feedback popups, and top-down radar.
 */
export const MarksCanvas: React.FC<Props> = ({ marksRef, active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const m = marksRef.current;
      if (active) {
        const pulse = m.pulse;

        // Rotating aim rings
        for (const r of m.rings) {
          const reach = r.size * (1 + 0.08 * Math.sin(pulse * 9));
          for (let i = 0; i < 4; i++) {
            const a = pulse * 1.5 + (i * Math.PI) / 2;
            ctx.beginPath();
            ctx.arc(r.x, r.y, reach, a, a + 0.8);
            ctx.strokeStyle = 'rgba(25, 13, 5, 0.82)';
            ctx.lineWidth = 7;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(r.x, r.y, reach, a, a + 0.8);
            ctx.strokeStyle = r.colour;
            ctx.lineWidth = 3.5;
            ctx.stroke();
          }

          if (r.hp > 1) {
            const pips = Math.min(r.hp, 7);
            for (let i = 0; i < pips; i++) {
              const dx = (i - (pips - 1) / 2) * 11;
              ctx.beginPath();
              ctx.arc(r.x + dx, r.y - reach - 12, 4.5, 0, Math.PI * 2);
              ctx.fillStyle = r.colour;
              ctx.fill();
              ctx.strokeStyle = 'rgba(42, 27, 18, 0.9)';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
          }

          if (r.label) {
            ctx.font = 'bold 12px "Noto Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(25, 13, 5, 0.92)';
            ctx.strokeText(r.label, r.x, r.y + reach + 13);
            ctx.fillStyle = r.colour;
            ctx.fillText(r.label, r.x, r.y + reach + 13);
          }
        }

        // Hidden / off-screen raider arrows
        for (const a of m.arrows) {
          const d = a.side;
          const s = 1 + 0.14 * Math.sin(pulse * 8);
          ctx.beginPath();
          ctx.moveTo(a.x + 24 * d * s, a.y);
          ctx.lineTo(a.x - 8 * d * s, a.y - 20 * s);
          ctx.lineTo(a.x - 8 * d * s, a.y + 20 * s);
          ctx.closePath();
          ctx.fillStyle = '#ff6a3d';
          ctx.fill();
          ctx.strokeStyle = '#2a1b12';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // Floating score & status popups
        ctx.font = 'bold 24px "Yatra One", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const f of m.floats) {
          const alpha = Math.max(0, Math.min(1, 2.0 - f.age * 2.1));
          const x = f.x;
          const y = f.y - 42 * f.age - 18;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(25, 13, 5, 0.9)';
          ctx.strokeText(f.text, x, y);
          ctx.fillStyle = f.colour;
          ctx.fillText(f.text, x, y);
        }
        ctx.globalAlpha = 1;

        // Top-down radar (bottom-left, cleared from safe-area & action dock)
        if (m.radar) {
          const rad = w < 640 ? 52 : 66;
          const cx = w < 640 ? 68 : 88;
          const cy = h - (w < 640 ? 156 : 92);
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(33, 20, 13, 0.78)';
          ctx.fill();
          ctx.strokeStyle = '#f0b843';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - rad * 0.58, cy + rad * 0.8);
          ctx.lineTo(cx + rad * 0.58, cy + rad * 0.8);
          ctx.closePath();
          ctx.fillStyle = 'rgba(255, 230, 153, 0.16)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, 11, 0, Math.PI * 2);
          ctx.fillStyle = '#b4532c';
          ctx.fill();

          const scale = rad / 72;
          for (const d of m.dots) {
            ctx.beginPath();
            ctx.arc(cx + d.x * scale, cy + d.y * scale, d.size * scale + 1.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(cx + d.x * scale, cy + d.y * scale, d.size * scale, 0, Math.PI * 2);
            ctx.fillStyle = d.colour;
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [marksRef, active]);

  return <canvas ref={canvasRef} className="marks-canvas" />;
};
