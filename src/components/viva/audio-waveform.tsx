"use client";

import { useEffect, useRef } from "react";

export function AudioWaveform({ analyser }: { analyser: AnalyserNode | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const stroke = getComputedStyle(element).getPropertyValue(analyser ? "--voice" : "--input").trim();
    const samples = new Uint8Array(analyser?.fftSize ?? 256);
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (element.width !== width * ratio || element.height !== height * ratio) { element.width = width * ratio; element.height = height * ratio; }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.beginPath();
      if (analyser) analyser.getByteTimeDomainData(samples);
      for (let i = 0; i < samples.length; i++) {
        const x = (i / (samples.length - 1)) * width;
        const amplitude = analyser ? (samples[i] - 128) / 128 : 0;
        const y = height / 2 + amplitude * height * 0.48;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      if (analyser) frame = requestAnimationFrame(draw);
    };
    draw();
    const observer = new ResizeObserver(() => { if (!analyser) draw(); });
    observer.observe(element);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [analyser]);
  return <canvas ref={canvas} className="h-12 w-full max-w-64" aria-hidden="true" />;
}
