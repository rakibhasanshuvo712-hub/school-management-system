import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, BookOpen, CheckCircle2, FileCheck2, Wallet } from 'lucide-react';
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
    subtitle: 'খেলার ছলে বর্ণমালা, সংখ্যা ও নৈতিক অভ্যাস',
    tag: 'প্রারম্ভিক স্তর',
    icon: BookOpen,
  },
  {
    code: '০২',
    title: '১ম থেকে ৫ম শ্রেণি',
    subtitle: 'বাংলা, ইংরেজি, গণিত ও বিজ্ঞানে মজবুত ভিত্তি',
    tag: 'প্রাথমিক স্তর',
    icon: CheckCircle2,
  },
  {
    code: '০৩',
    title: '৬ষ্ঠ থেকে ৮ম শ্রেণি',
    subtitle: 'নিয়মিত মূল্যায়ন, স্বচ্ছ ফলাফল ও পরীক্ষার প্রস্তুতি',
    tag: 'নিম্ন-মাধ্যমিক স্তর',
    icon: FileCheck2,
  },
  {
    code: '০৪',
    title: 'অভিভাবক ও ফি খাতা',
    subtitle: 'মাসিক বেতন, ম্যানুয়াল বিকাশ যাচাই ও ডিজিটাল প্রবেশপত্র',
    tag: 'দৈনন্দিন পোর্টাল',
    icon: Wallet,
  },
];

/**
 * Signature homepage hero animation:
 * Physical metaphor — opening a bound Bangladeshi school register (ledger).
 * Uses GSAP + ScrollTrigger + Lenis so scrolling scrubs the stage cards and
 * spine progress bar smoothly in both directions.
 */
export function LedgerScrollHero({
  schoolName,
  tagline,
  currentYear,
  onAdmissionPath = '/admission',
}: LedgerScrollHeroProps) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current) return;

    const lenis = new Lenis({
      duration: 0.9,
      smoothWheel: true,
    });
    const onScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onScroll);

    const raf = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    const isMobile = window.innerWidth < 768;

    const ctx = gsap.context(() => {
      // Gentle entrance on load so hero is crisp immediately
      gsap.from('.hero-copy-item', {
        y: 16,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power2.out',
      });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top top',
          end: isMobile ? '+=420' : '+=680',
          scrub: 0.65,
          pin: !isMobile,
          anticipatePin: 1,
        },
      });

      if (progressRef.current) {
        tl.to(progressRef.current, { scaleY: 1, ease: 'none', duration: 1 }, 0);
      }

      tl.to(
        '.ledger-stage-card',
        {
          y: (i: number) => (isMobile ? -8 * (i + 1) : -14 * i),
          rotateZ: (i: number) => (i % 2 === 0 ? -0.4 : 0.4),
          borderColor: '#144535',
          duration: 0.6,
          stagger: 0.12,
          ease: 'power1.out',
        },
        0.05
      );

      tl.to(
        '.ledger-seal',
        {
          scale: 1.06,
          rotate: 6,
          duration: 0.8,
          ease: 'power1.inOut',
        },
        0.1
      );
    }, sectionRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="ledger-grid relative overflow-hidden border-b border-[#E2DDD3] bg-[#F7F5F0]"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 md:min-h-[82vh] md:grid-cols-12 md:py-16">
        {/* Left: Editorial headline & clear primary action */}
        <div className="md:col-span-6 lg:col-span-6">
          <div className="hero-copy-item mb-4 inline-flex items-center gap-2 border-l-2 border-[#B4690E] pl-3 text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
            শিক্ষাবর্ষ {currentYear} · নার্সারি – ৮ম শ্রেণি
          </div>
          <h1 className="hero-copy-item font-display text-3xl font-bold leading-[1.18] text-[#1B2420] sm:text-4xl lg:text-5xl">
            {schoolName}
          </h1>
          <p className="hero-copy-item mt-4 max-w-xl text-base leading-relaxed text-[#525F59] sm:text-lg">
            {tagline}
          </p>
          <div className="hero-copy-item mt-7 flex flex-wrap items-center gap-3">
            <Link to={onAdmissionPath}>
              <Button size="lg" variant="primary">
                অনলাইন ভর্তি আবেদন
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button size="lg" variant="outline">
                পোর্টালে লগইন
              </Button>
            </Link>
          </div>
          <p className="hero-copy-item mt-5 text-xs text-[#525F59]">
            শিক্ষক, অভিভাবক ও শিক্ষার্থীদের জন্য একীভূত ফলাফল, ফি এবং প্রবেশপত্র ব্যবস্থা।
          </p>
        </div>

        {/* Right: Bound School Ledger Stack (scrubs on scroll) */}
        <div className="relative md:col-span-6 lg:col-span-6">
          <div className="relative rounded-lg border border-[#D8D1C5] bg-white p-5 shadow-sm sm:p-6">
            {/* Spine rule & animated scroll progress bar */}
            <div className="absolute bottom-5 left-5 top-5 w-[3px] rounded-full bg-[#ECE8DF] sm:left-6">
              <div
                ref={progressRef}
                className="h-full w-full origin-top scale-y-0 rounded-full bg-[#144535]"
              />
            </div>

            <div className="mb-4 flex items-center justify-between pl-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#525F59]">
                  বিদ্যালয় খাতা · সূচিপত্র
                </p>
                <p className="font-display text-base font-bold text-[#144535]">
                  স্তরভিত্তিক শিক্ষা ও ব্যবস্থাপনা
                </p>
              </div>
              <div className="ledger-seal flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#B4690E] bg-[#FEF3C7] text-[11px] font-bold text-[#92400E] tabular-nums">
                {currentYear}
              </div>
            </div>

            <div className="space-y-3 pl-5">
              {STAGES.map((stage) => {
                const Icon = stage.icon;
                return (
                  <div
                    key={stage.code}
                    className="ledger-stage-card flex items-start gap-3 rounded-md border border-[#E2DDD3] bg-[#FAF9F6] p-3.5 transition-colors"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#E2DDD3] bg-white text-[#144535]">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#1B2420]">{stage.title}</h3>
                        <span className="text-[11px] font-medium text-[#B4690E] tabular-nums">
                          {stage.code}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#525F59]">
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
