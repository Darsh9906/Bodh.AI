"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { motion, type MotionValue, useTransform } from "framer-motion";
import { LeafSketch } from "@/components/study/study-art";
import s from "./voice-sphere.module.css";

const preference = "(prefers-reduced-motion: reduce)";

function subscribe(listener: () => void) {
  const query = window.matchMedia(preference);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(preference).matches, () => true);
}

const tau = Math.PI * 2;

function smooth(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

// Distribute dots along rings of latitude. Each ring becomes a bar in the waveform.
function rings(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const u = index / (count - 1);
    const latitude = (u - .5) * Math.PI;
    const width = Math.cos(latitude);
    const size = Math.round(155 * width) + 3;
    const points = Array.from({ length: size }, (_, j) => {
      const theta = tau * (j + (index % 2) * .5) / size;
      return { sin: Math.sin(theta), cos: Math.cos(theta), height: j / size * 2 - 1 };
    });
    return { u, width, y: Math.sin(latitude), points };
  });
}

function paint(ctx: CanvasRenderingContext2D, mesh: ReturnType<typeof rings>, time: number, blend: number) {
  ctx.clearRect(-320, -320, 640, 640);
  const glow = ctx.createRadialGradient(-34, 18, 0, 0, 0, 193);
  glow.addColorStop(0, "#fff9e9");
  glow.addColorStop(.6, "#ffb35a55");
  glow.addColorStop(.88, "#ff651435");
  glow.addColorStop(1, "#ff7c1900");
  ctx.globalAlpha = 1 - blend;
  ctx.fillStyle = glow;
  ctx.fillRect(-210, -210, 420, 420);

  const colors = ctx.createLinearGradient(-70, -160, 60, 170);
  colors.addColorStop(0, "#ff9b23");
  colors.addColorStop(.36, "#ff7016");
  colors.addColorStop(.72, "#f2490a");
  colors.addColorStop(1, "#c4380a");
  ctx.fillStyle = colors;
  const radius = 175 + Math.sin(time * 1.6) * 3;
  for (const ring of mesh) {
    const { width, u, y, points } = ring;
    const angle = time * .17 + u * 1.8;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const phase = y * 6.5 + time * .64;
    const pulse = Math.sin(phase), curl = Math.cos(phase);
    const waveX = (u - .5) * 545;
    const signal = Math.abs(Math.sin(u * 21 + time * 2) * Math.cos(u * 12 - time * 1.3));
    const amp = 3 + width * (11 + 97 * signal);
    for (const p of points) {
      const x = (p.cos * cos - p.sin * sin) * width;
      const z = (p.sin * cos + p.cos * sin) * width;
      // Twist the front and back hemispheres in opposite directions.
      const bend = (x * x - z * z) * pulse + 2 * x * z * curl;
      const dx = x * radius + 19 * bend;
      const dy = y * radius + 36 * bend + 18 * z * curl;
      const depth = (z + 1) / 2;
      const px = (dx * .91 + dy * .415) * (1 - blend) + waveX * blend;
      const py = (dy * .91 - dx * .415) * (1 - blend) + p.height * amp * blend;
      const dot = 1.15 + depth * 1.45 + blend * .85;
      ctx.globalAlpha = (.13 + depth * .81) * (1 - blend) + .66 * blend;
      ctx.fillRect(px, py, dot, dot);
    }
  }
  ctx.globalAlpha = 1;
}

function Particles({ progress }: { progress: MotionValue<number> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const compact = window.matchMedia("(max-width: 680px)");
    const mesh = rings(node.clientWidth < 420 ? 67 : 103);
    let frame = 0, last = -Infinity;
    const draw = (now: number) => {
      const mix = reduced ? 0 : smooth(compact.matches ? progress.get() / .18 : (progress.get() - .08) / .39);
      paint(ctx, mesh, reduced ? 1 : now / 1000, mix);
    };
    function animate(now: number) {
      if (now - last >= 32) {
        draw(now);
        last = now;
      }
      frame = requestAnimationFrame(animate);
    }
    const resize = new ResizeObserver(() => {
      const size = Math.min(1350, Math.round(node.clientWidth * Math.min(2, window.devicePixelRatio)));
      node.width = node.height = size;
      ctx.setTransform(size / 640, 0, 0, size / 640, size / 2, size / 2);
      draw(performance.now());
    });
    resize.observe(node);
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !reduced) frame = requestAnimationFrame(animate);
    });
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
    };
  }, [progress, reduced]);
  return <canvas ref={canvas} />;
}

export function VoiceSphere({ progress }: { progress: MotionValue<number> }) {
  const reduced = useReducedMotion();
  const scale = useTransform(progress, [0, .35], [1, .24]);
  const turn = useTransform(progress, [0, .35], [0, 24]);
  const fade = useTransform(progress, [.035, .28], [1, 0]);
  const opacity = useTransform(progress, [.56, .92], [1, 0]);
  const y = useTransform(progress, [0, .86], ["0vh", "36vh"]);
  return <motion.div className={s.scene} style={reduced ? {} : { y, opacity }} aria-hidden="true">
    <Particles progress={progress} />
    <motion.div className={s.orbits} style={reduced ? {} : { scale, rotate: turn, opacity: fade }}>
      <svg viewBox="0 0 640 640" fill="none">
        <g stroke="#ed894a" strokeWidth="1">
          <ellipse cx="320" cy="320" rx="303" ry="99" transform="rotate(-26 320 320)" opacity=".55" />
          <ellipse cx="320" cy="320" rx="275" ry="149" transform="rotate(42 320 320)" opacity=".4" strokeDasharray="3 5"/>
          <circle cx="320" cy="320" r="217" opacity=".3" />
        </g>
        <g fill="#f57928"><circle cx="48" cy="453" r="5"/><circle cx="592" cy="187" r="6"/><circle cx="320" cy="103" r="4"/><circle cx="452" cy="492" r="4"/></g>
      </svg>
      <LeafSketch className={s.leaf} />
      <span className={s.math}>E = mc²</span>
      <span className={s.hindi} lang="hi">अ</span>
      <span className={s.gujarati} lang="gu">જ્ઞાન</span>
      <span className={s.formula}>H₂O</span>
      <span className={s.integral}>∫</span>
    </motion.div>
  </motion.div>;
}
