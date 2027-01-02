import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Button } from '../ui';

gsap.registerPlugin(ScrollTrigger);

interface LedgerScrollHeroProps {
  schoolName: string;
  tagline: string;
  currentYear: string;
  onAdmissionPath?: string;
}

const STAGES = [
  {
    code: '০১',
    title: 'নার্সারি ও কেজি',
    subtitle: 'খেলার ছলে বর্ণমালা, সংখ্যা ও নৈতিক অভ্যাস গড়ে তোলা',
    meta: 'প্রারম্ভিক স্তর',
    icon: BookOpen,
  },
  {
    code: '০২',
    title: '১ম থেকে ৫ম শ্রেণি',
    subtitle: 'বাংলা, ইংরেজি, গণিত ও বিজ্ঞানে মজবুত ভিত্তি',
    meta: 'প্রাথমিক স্তর',
    icon: CheckCircle2,
  },
  {
    code: '০৩',
    title: '৬ষ্ঠ থেকে ৮ম শ্রেণি',
    subtitle: 'নিয়মিত মূল্যায়ন, স্বচ্ছ ফলাফল ও পরীক্ষার প্রস্তুতি',
    meta: 'নিম্ন-মাধ্যমিক স্তর',
    icon: FileCheck2,
  },
  {
    code: '০৪',
    title: 'ফি খাতা ও প্রবেশপত্র',
    subtitle: 'ম্যানুয়াল বিকাশ যাচাই, PDF রসিদ ও QR প্রবেশপত্র',
    meta: 'দৈনন্দিন পোর্টাল',
    icon: Wallet,
  },
];

export function LedgerScrollHero({
  schoolName,
  tagline,
  currentYear,
  onAdmissionPath = '/admission',
}: LedgerScrollHeroProps) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const underlineRef = useRef<SVGPathElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(true);
  const [activeStage, setActiveStage] = useState(0);

  // Smooth 60fps pointer-reactive 3D tilt (desktop only, pauses when off-screen, respects reduced motion)
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    const section = sectionRef.current;
    const card = tiltRef.current;
    const sheen = sheenRef.current;
    if (prefersReduced || !isFinePointer || !section || !card) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let rafId = 0;
    const onMove = (e: MouseEvent) => {
      if (!visibleRef.current) return;
      const rect = section.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const rotY = (nx - 0.5) * 9;
      const rotX = (0.5 - ny) * 7;

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
        if (sheen) {
          sheen.style.setProperty('--spot-x', `${(nx * 100).toFixed(1)}%`);
          sheen.style.setProperty('--spot-y', `${(ny * 100).toFixed(1)}%`);
          sheen.style.opacity = '1';
        }
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(rafId);
      card.style.transform = 'rotateX(0deg) rotateY(0deg)';
      if (sheen) sheen.style.opacity = '0';
    };

    section.addEventListener('mousemove', onMove, { passive: true });
    section.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      section.removeEventListener('mousemove', onMove);
      section.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      // Immediate crisp entrance timeline
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });

      intro
        .from('.hero-badge', { y: -8, opacity: 0, duration: 0.28, clearProps: 'transform,opacity' })
        .from('.hero-title', { y: 16, opacity: 0, duration: 0.42, clearProps: 'transform,opacity' }, '-=0.16')
        .from('.hero-sub', { y: 12, opacity: 0, duration: 0.34, clearProps: 'transform,opacity' }, '-=0.22')
        .from('.hero-cta', { y: 8, opacity: 0, duration: 0.28, stagger: 0.05, clearProps: 'transform,opacity' }, '-=0.18')
        .from('.hero-trust', { opacity: 0, duration: 0.28, clearProps: 'opacity' }, '-=0.14')
        .from(
          '.hero-ledger-frame',
          { y: 20, opacity: 0, scale: 0.97, duration: 0.46, ease: 'power2.out', clearProps: 'transform,opacity' },
          '-=0.45'
        )
        .from(
          '.ledger-stage-card',
          { x: 14, opacity: 0, duration: 0.3, stagger: 0.05, ease: 'power2.out', clearProps: 'transform,opacity' },
          '-=0.32'
        )
        .from(
          '.hero-float-pill',
          { scale: 0.92, opacity: 0, duration: 0.32, stagger: 0.08, ease: 'power2.out', clearProps: 'transform,opacity' },
          '-=0.22'
        );

      // Hand-drawn SVG accent brush underline
      if (underlineRef.current) {
        const len = underlineRef.current.getTotalLength();
        gsap.set(underlineRef.current, { strokeDasharray: len, strokeDashoffset: len });
        gsap.to(underlineRef.current, {
          strokeDashoffset: 0,
          duration: 0.95,
          delay: 0.32,
          ease: 'power2.inOut',
        });
      }

      // Scroll-linked storytelling choreography
      const scrubTl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top top',
          end: 'bottom 20%',
          scrub: 0.55,
          onUpdate: (self) => {
            const idx = Math.min(3, Math.floor(self.progress * 4));
            setActiveStage(idx);
          },
        },
      });

      if (progressRef.current) {
        scrubTl.fromTo(progressRef.current, { scaleY: 0.18 }, { scaleY: 1, ease: 'none' }, 0);
      }
      scrubTl.to('.ledger-seal', { rotate: 24, scale: 1.08, ease: 'none' }, 0);
      scrubTl.to('.hero-parallax-up', { y: -28, ease: 'none' }, 0);
      scrubTl.to('.hero-parallax-down', { y: 20, ease: 'none' }, 0);
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-b border-[#E2DDD3] bg-[#F7F5F0]"
    >
      {/* Subtle architectural ledger lines + strict 3-color ambient accents */}
      <div className="ledger-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#144535]/[0.06]" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#B4690E]/[0.08]" />

      {/* Botanical crest watermark */}
      <svg
        className="animate-gentle-float pointer-events-none absolute right-6 top-8 hidden h-40 w-40 text-[#144535]/[0.06] lg:block"
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="60" cy="60" r="54" stroke="currentColor" strokeWidth="2" strokeDasharray="6 6" />
        <path
          d="M60 22C74 34 78 56 60 88C42 56 46 34 60 22Z"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path d="M60 24V96" stroke="currentColor" strokeWidth="1.5" />
      </svg>

      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-12 md:py-24">
        {/* Left: Bold clamp-based editorial headline & clear CTAs */}
        <div className="md:col-span-6">
          <div className="hero-badge mb-6 inline-flex items-center gap-2 rounded-full border border-[#B4690E]/35 bg-[#FEF3C7] px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-[#92400E]">
            <GraduationCap className="h-3.5 w-3.5" />
            শিক্ষাবর্ষ {currentYear} · নার্সারি – ৮ম শ্রেণি
          </div>

          <h1
            className="hero-title font-display font-bold tracking-tight text-[#12201B]"
            style={{ fontSize: 'clamp(2.25rem, 4.8vw, 3.6rem)', lineHeight: 1.12 }}
          >
            {schoolName}
            <svg
              viewBox="0 0 280 14"
              fill="none"
              className="mt-2 h-3.5 w-56 max-w-full sm:w-72"
              aria-hidden="true"
            >
              <path
                ref={underlineRef}
                d="M3 10C72 3 195 2 277 9"
                stroke="#B4690E"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </h1>

          <p className="hero-sub mt-6 max-w-[60ch] text-base leading-[1.7] text-[#4A5953] sm:text-lg">
            {tagline}
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center lg:flex-nowrap">
            <Link to={onAdmissionPath} className="hero-cta block w-full sm:w-auto">
              <Button
                size="md"
                variant="primary"
                className="w-full min-h-[48px] whitespace-nowrap px-5 shadow-md shadow-[#144535]/20 transition-transform duration-200 hover:-translate-y-0.5 sm:w-auto"
              >
                শিক্ষার্থী ভর্তি আবেদন
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/teacher-apply" className="hero-cta block w-full sm:w-auto">
              <Button
                size="md"
                variant="accent"
                className="w-full min-h-[48px] whitespace-nowrap px-5 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 sm:w-auto"
              >
                শিক্ষক আবেদন
              </Button>
            </Link>
            <Link to="/login" className="hero-cta block w-full sm:w-auto">
              <Button
                size="md"
                variant="outline"
                className="w-full min-h-[48px] whitespace-nowrap px-5 transition-transform duration-200 hover:-translate-y-0.5 sm:w-auto"
              >
                লগইন
              </Button>
            </Link>
          </div>

          <div className="hero-trust mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#4A5953]">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#144535]" />
              ৩টি রোল-ভিত্তিক পোর্টাল
            </span>
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#144535]" />
              QR-যাচাইকৃত প্রবেশপত্র
            </span>
            <span className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#B4690E]" />
              বিকাশ: 01319124986
            </span>
          </div>
        </div>

        {/* Right: Interactive 3D-tilting School Admission Ledger */}
        <div className="hero-tilt-stage relative md:col-span-6">
          {/* Floating parallax badges */}
          <div className="hero-float-pill hero-parallax-up absolute -right-2 -top-4 z-20 hidden rounded-lg border border-[#144535]/20 bg-white px-4 py-2 shadow-lg sm:flex sm:items-center sm:gap-2">
            <span className="h-2 w-2 rounded-full bg-[#144535]" />
            <span className="text-xs font-semibold text-[#144535]">দৈনিক হাজিরা ও রুটিন</span>
          </div>

          <div className="hero-float-pill hero-parallax-down absolute -bottom-4 -left-2 z-20 hidden rounded-lg border border-[#B4690E]/30 bg-white px-4 py-2 shadow-lg sm:flex sm:items-center sm:gap-2">
            <FileCheck2 className="h-4 w-4 text-[#B4690E]" />
            <span className="text-xs font-semibold text-[#92400E]">PDF প্রবেশপত্র ও রসিদ</span>
          </div>

          <div
            ref={tiltRef}
            className="hero-tilt-card hero-ledger-frame relative overflow-hidden rounded-xl border border-[#D8D1C5] bg-white p-6 shadow-2xl shadow-[#144535]/10 sm:p-8"
          >
            {/* Cursor-reactive warm spotlight sheen */}
            <div ref={sheenRef} className="hero-sheen absolute inset-0 opacity-0" />

            {/* Top accent rule */}
            <div className="absolute left-0 right-0 top-0 h-1.5 bg-[#144535]" />
            <div className="absolute right-0 top-0 h-1.5 w-28 bg-[#B4690E]" />

            {/* Spine rule & animated scroll progress bar */}
            <div className="absolute bottom-8 left-6 top-8 w-[3px] rounded-full bg-[#ECE8DF] sm:left-8">
              <div
                ref={progressRef}
                className="h-full w-full origin-top scale-y-[0.22] rounded-full bg-[#144535]"
              />
            </div>

            <div className="relative mb-6 flex items-center justify-between pl-6 pt-1">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#B4690E]">
                  বিদ্যালয় খাতা · সূচিপত্র
                </p>
                <p className="mt-0.5 font-display text-lg font-bold text-[#144535]">
                  স্তরভিত্তিক শিক্ষা ও ব্যবস্থাপনা
                </p>
              </div>
              <div className="ledger-seal flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#B4690E] bg-[#FEF3C7] text-xs font-bold text-[#92400E] shadow-sm tabular-nums">
                {currentYear}
              </div>
            </div>

            <div className="relative space-y-3 pl-6">
              {STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const isActive = idx === activeStage;
                return (
                  <div
                    key={stage.code}
                    onMouseEnter={() => setActiveStage(idx)}
                    className={`ledger-stage-card group flex items-start gap-4 rounded-lg border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                      isActive
                        ? 'border-[#144535] bg-[#F2F7F4]'
                        : 'border-[#E2DDD3] bg-[#FAF9F6] hover:border-[#B4690E]/60'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        isActive
                          ? 'border-[#144535] bg-[#144535] text-white'
                          : 'border-[#E2DDD3] bg-white text-[#144535] group-hover:bg-[#144535] group-hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#12201B]">{stage.title}</h3>
                        <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E] tabular-nums">
                          {stage.code}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#4A5953]">
                        {stage.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
