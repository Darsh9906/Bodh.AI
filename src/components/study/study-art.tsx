import s from "./prepare.module.css";
import type { ReactNode } from "react";

function Sketch({ children, className }: { children: ReactNode; className?: string }) {
  return <svg className={className} aria-hidden="true" viewBox="0 0 240 180" fill="none"
    stroke="#273c42" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>;
}

export function LeafSketch({ className }: { className?: string }) {
  return <Sketch className={className}>
    <g stroke="#d7571d">
      <path fill="#ffdb96" d="M51 32c-20-4-26 26-6 30 21 4 26-27 6-30Z"/>
      <path d="M47 23l-2-11m18 17 6-9m3 23 12-2M68 59l8 5M54 70l3 11M34 67l-6 9m-4-24-11 2m14-18-9-5"/>
      <path d="M90 55q36 2 41 36m-12-9 13 12 5-16"/>
    </g>
    <g stroke="#12685e">
      <path fill="#d7f1df" d="M112 145c6-42 52-39 85-72-1 46-17 90-85 72Z"/>
      <path d="M94 162c25-29 64-30 92-72m-64 52 11-18m4 11 26 3m-10-13 6-19m7 9 16-2"/>
      <path d="M111 145Q88 93 56 111q18 44 55 34Z" fill="#eff8d6"/>
      <path d="M110 145q-22-21-44-29"/>
    </g>
    <g transform="translate(106 28) rotate(-8)">
      {/* Hand-lettered sunlight */}
      <path d="M10 5C4 2-2 10 5 12s3 9-5 6m16-12q-5 24 7 3l1-4q-3 20 4 11m4 3 3-13-1 10q12-20 9-4t7 2c15-28 3-28 1-6q-3 19 8 5l3-9q-5 20 4 12m-3-17 1-1m17 8q-9-6-12 7t12-4l-5 18q-6 12-9 1t18-15m0 6q16-37 6-25l-5 24q13-23 10-7t8 1l6-19m-7 12 13-1m-12 8q-1 9 8 2"/>
    </g>
    <path d="M27 107q-9-5-15 8t12 6m15-15c-9-2-15 21-4 17s11-19 4-17Zm5 18q9-8 5 0l-6 6h8" />
  </Sketch>;
}

export function NotebookSketch({ className }: { className?: string }) {
  return <Sketch className={className}>
    <path d="M14 47q60-18 105 8 52-24 107-6l-4 101q-45-16-102 4-60-23-101-6Z" fill="#ff9053"/>
    <path d="M23 36q50-18 96 9 49-24 98-6l-6 99q-46-16-91 7-52-25-94-9Z" fill="white"/>
    <path d="M119 45q-4 50 1 100M41 56q23-6 54 5M40 75q30-5 62 6M41 93q26-5 40 1m-39 16q25-4 60 6m34-3q30-14 59-7m-58 18q28-13 52-7" stroke="#849395"/>
    <path d="M41 75q30-5 53 4" stroke="#fc9953" strokeWidth="8" opacity=".65"/>
    <path d="M142 97q30-41 56-43c-4 19-17 37-48 33 5-20 28-25 48-33" fill="#c9efde" stroke="#116e68"/>
    <path d="M115 37 123 18m8 19 14-13m-41 10-11-14" stroke="#e5682d"/>
  </Sketch>;
}

export function VoiceSketch({ className }: { className?: string }) {
  return <Sketch className={className}>
    <path d="M55 43Q51 22 90 23l91 2q33 1 31 27l-4 54q-1 21-25 23l-53 1-34 24 2-25-23-2q-26 0-24-24Z" fill="#fff6ec"/>
    { [6,16,34,18,47,64,28,12,26,48,24,12,4].map((height,i) =>
      <path key={i} d={`M${77+i*9} ${76-height/2}v${height}`} stroke="#cf531b" strokeWidth="4"/>
    )}
    <path d="m37 56-17-9m12 28-21 1m24 17-16 10" stroke="#116e68"/>
  </Sketch>;
}

export function StudyArt() {
  return <div className={s.art} aria-hidden="true">
    <NotebookSketch className={s.book} />
    <VoiceSketch className={s.mic} />
    <LeafSketch className={s.speech} />
  </div>;
}

