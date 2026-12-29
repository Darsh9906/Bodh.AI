"use client";

import { VoiceSphere, useReducedMotion } from "./voice-sphere";
import { Wordmark } from "@/components/layout/wordmark";
import Image from "next/image";
import Link from "next/link";
import { LeafSketch } from "@/components/study/study-art";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { motion, type MotionValue, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, AudioLines, BookOpen, Brain, FileText, Languages, Mic, Play, Volume2 } from "lucide-react";
import s from "./landing.module.css";

const speech = [
  { lang: "en", name: "English", question: "How do plants use sunlight to make food?", answer: "Chlorophyll absorbs light. The plant uses that energy to make sugar." },
  { lang: "hi", name: "हिन्दी", question: "पौधे भोजन बनाने के लिए सूर्य के प्रकाश का उपयोग कैसे करते हैं?", answer: "क्लोरोफिल प्रकाश को सोखता है। पौधा उस ऊर्जा से शर्करा बनाता है।" },
  { lang: "gu", name: "ગુજરાતી", question: "છોડ ખોરાક બનાવવા માટે સૂર્યપ્રકાશનો ઉપયોગ કેવી રીતે કરે છે?", answer: "હરિતદ્રવ્ય પ્રકાશ શોષે છે. છોડ એ ઊર્જાથી શર્કરા બનાવે છે." },
];

const Language = createContext<{ language: number; select: (index: number) => void }>({ language: 0, select: () => {} });

function PreviewLanguages({ hero = false }: { hero?: boolean }) {
  const { language, select } = useContext(Language);
  return <div className={hero ? s.languages : s.choices} role="group" aria-label="Preview language">
    {speech.map(({ lang, name }, i) =>
      <button key={lang} lang={lang} aria-pressed={language === i} onClick={() => select(i)}>{name}</button>
    )}
  </div>;
}

function HeroAnswer({ progress }: { progress: MotionValue<number> }) {
  const { language } = useContext(Language);
  const reduced = useReducedMotion();
  const opacity = useTransform(progress, [0, .4], [1, 0]);
  const y = useTransform(progress, [0, .5], [0, -60]);
  const line = speech[language];
  return <motion.div className={s.answer} style={reduced ? {} : { opacity, y }}>
    <div><Mic size={15} /> Sample answer <Wave index={language} /></div>
    <p key={line.lang} lang={line.lang}>{line.answer.split(/(?<=[.\u0964]) /)[0]}</p>
  </motion.div>;
}

const steps = [
  ["Study material", "Start with a page.", "Paste your notes or upload a PDF or image. Check the text, then let Bodh-AI turn it into questions grounded in your material."],
  ["Voice viva", "Explain it aloud.", "Listen in English, Hindi or Gujarati. Record your answer and check the transcript before submitting it."],
  ["Concept feedback", "Find the missing idea.", "See how each part of your explanation earned marks and which detail would make your answer stronger."],
  ["Teach Me Mode", "Try a new angle.", "Get a simpler explanation, then answer a follow-up on the concept you missed. Compare your independent and assisted attempts in this browser."],
];

const services = [
  [FileText, "Document AI", "Extracts text from PDFs and images."],
  [Brain, "Sarvam 105B", "Writes questions and evaluates your reasoning."],
  [Volume2, "Bulbul", "Reads questions and explanations aloud."],
  [Mic, "Saaras", "Transcribes your spoken answers."],
  [Languages, "Sarvam Translate", "Translates lessons into Hindi and Gujarati."],
] as const;

function Start() {
  return <Link className={s.start} href="/study">Start Viva <ArrowUpRight size={19} /></Link>;
}

function Wave({ index }: { index: number }) {
  return <div className={s.wave} aria-hidden="true" key={index}>
    {Array.from({ length: 75 }, (_, i) => {
      const t = i + index * 8;
      const amplitude = Math.sin(i * Math.PI / 74) * Math.abs(Math.sin(t * .19) * Math.cos(t * .38));
      return <i key={i} style={{ height: (5 + Math.round(amplitude * 95)) + "%", animationDelay: -(i % 13) * .11 + "s" }} />;
    })}
  </div>;
}

function Examiner() {
  const { language } = useContext(Language);
  const line = speech[language];
  return <>
    <PreviewLanguages />
    <div aria-live="polite">
      <div key={line.lang} lang={line.lang} className={s.transcript}>
        <h3>{line.question}</h3>
        <Wave index={language} />
        <p>“{line.answer}”</p>
      </div>
    </div>
  </>;
}

function Notes({ progress }: { progress: MotionValue<number> }) {
  const { language } = useContext(Language);
  const opacity = useTransform(progress, [.13, .19], [1, 0]);
  const y = useTransform(progress, [.13, .21], [0, -36]);
  const reveal = useTransform(progress, [.16, .22], ["inset(0 100% 0 0)", "inset(0 0% 0 0)"]);
  return <div className={s.paper}>
    <motion.div className={s.notes} style={{ opacity, y }}>
      <div className={s.noteTitle}><h3>Photosynthesis</h3><LeafSketch /></div>
      <p>Chlorophyll absorbs <mark>sunlight</mark>. Plants use that energy to turn carbon dioxide and water into <mark>glucose</mark>.</p>
    </motion.div>
    <motion.div lang={speech[language].lang} className={s.generated} style={{ clipPath: reveal }}>
      <div className={s.caption}>AI question</div>
      <h3>{speech[language].question}</h3>
    </motion.div>
  </div>;
}

function Example({ step, visible = true, progress }: { step: number; visible?: boolean; progress: MotionValue<number> }) {
  return <div className={s.sample}>
    <div className={s.caption}><AudioLines size={18} /> Illustrative preview</div>
    {step === 0 && <Notes progress={progress} />}
    {step === 1 && <Examiner />}
    {step === 2 && <>
      <h3>Photosynthesis · 75/100</h3>
      {["Light absorption", "Glucose production"].map((title, i) => <div className={s.score} key={title}>
        {title}<span>{i ? 25 : 50} / 50</span>
        <div><motion.div initial={{ scaleX: 0 }} whileInView={{ scaleX: visible ? 1 : 0 }} transition={{ duration: .65 }} style={{ width: i ? "50%" : "100%" }} /></div>
      </div>)}
      <p>You explained where the energy comes from. What two ingredients does the plant turn into sugar?</p>
    </>}
    {step === 3 && <>
      <h3>Think of a solar kitchen.</h3>
      <p>Sunlight powers the kitchen. Water and carbon dioxide are the ingredients. Glucose is the food it makes.</p>
      <div className={s.follow}><BookOpen size={18} /> Follow-up question</div>
      <p>Why would a plant still need water on a sunny day?</p>
      <div className={s.compare}>
        <div>Independent<strong>75 / 100</strong></div>
        <ArrowRight size={18} />
        <div>Assisted<strong>100 / 100</strong></div>
      </div>
    </>}
  </div>;
}

function Story() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start center", "end center"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", value => setActive(Math.min(3, Math.floor(value * 4))));
  return <div className={s.story} id="how" ref={ref}>
    <div className={s.stage}>
      {steps.map(([label], i) => <div key={label} inert={active !== i} className={s.frame}>
        <Example step={i} visible={active === i} progress={scrollYProgress} />
      </div>)}
    </div>
    {steps.map(([label, title, copy], i) => <section className={s.step} key={label} id={i === 1 ? "languages" : undefined}>
      <div>
        <div className={s.label}>0{i + 1} &nbsp; / &nbsp; {label}</div>
        <h2>{title}</h2>
        <p>{copy}</p>
        {i === 3 && <Link className={s.progress} href="/analytics">My progress <ArrowRight size={17} /></Link>}
      </div>
      <Example step={i} progress={scrollYProgress} />
    </section>)}
  </div>;
}

export default function Home() {
  const hero = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const [language, setLanguage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [atTop, setAtTop] = useState(true);
  useMotionValueEvent(scrollYProgress, "change", value => setAtTop(value < .18));

  // One pass through the languages. Keep the example still once the reader scrolls or chooses.
  useEffect(() => {
    if (paused || reduced || !atTop) return;
    const timer = window.setTimeout(() => {
      const next = (language + 1) % speech.length;
      setLanguage(next);
      if (next === 0) setPaused(true);
    }, 4800);
    return () => window.clearTimeout(timer);
  }, [paused, reduced, atTop, language]);
  const select = (index: number) => { setPaused(true); setLanguage(index); };
  return <Language.Provider value={{ language, select }}><div className={s.home}>
    <a className="skip-link" href="#home-main">Skip to main content</a>
    <section className={s.hero} ref={hero}>
      <header className={s.header}>
        <Link className={s.brand} href="/" aria-label="Bodh-AI home">
          <Wordmark />
        </Link>
        <nav aria-label="Main navigation">
          <a href="#how">How it works</a><a href="#languages">Languages</a><Link href="/analytics">My progress</Link>
        </nav>
        <Start />
      </header>
      <VoiceSphere progress={scrollYProgress} />
      <div id="home-main" className={s.intro}>
        <div className={s.label}><AudioLines size={21} /> Multilingual AI viva</div>
        <h1>Your notes.<br /><em>Your voice.</em></h1>
        <p>Turn your study material into a practice viva. Answer out loud in your language and discover what you really understand.</p>
        <div className={s.actions}><Start /><Link href="/viva/session"><Play size={15} fill="currentColor" /> Try a demo</Link></div>
      </div>
      <div className={s.bottom}>
        <a href="#how"><ArrowDown size={16} /> Scroll to explore</a>
        <div className={s.preview}><HeroAnswer progress={scrollYProgress} /><PreviewLanguages hero /></div>
      </div>
    </section>
    <main>
      <Story />
      <section className={s.tech}>
        <div>
          <div className={s.label}>Powered by Sarvam AI</div>
          <a href="https://www.sarvam.ai/"><Image src="/sarvam-wordmark-black.svg" alt="Sarvam" width={202} height={32} /></a>
        </div>
        <ul>{services.map(([Icon, name, copy], i) => <motion.li key={name} initial={reduced ? false : { x: 24, opacity: .4 }} whileInView={{ x: 0, opacity: 1 }} viewport={{ once: true }} transition={{ delay: i * .06 }}>
          <Icon /><div><h3>{name}</h3><p>{copy}</p></div>
        </motion.li>)}</ul>
      </section>
      <section className={s.end}>
        <h2>What can you <em>explain?</em></h2>
        <Start />
        <p>No account needed. Your history stays in this browser.</p>
      </section>
    </main>
  </div></Language.Provider>;
}
