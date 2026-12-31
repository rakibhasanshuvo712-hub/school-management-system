import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  Clock,
  ChevronDown,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { LedgerScrollHero } from '../../components/brand/LedgerScrollHero';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui';

function useSchoolInfo() {
  return useQuery({
    queryKey: ['public', 'school-info'],
    queryFn: () =>
      apiRequest<{
        success: true;
        settings: {
          schoolName: string;
          banglaName: string;
          tagline: string | null;
          address: string | null;
          phone: string | null;
          email: string | null;
          officeHours: string | null;
          eiin: string | null;
          admissionNotice: string | null;
          aboutText: string | null;
        } | null;
        currentYear: { id: string; name: string } | null;
        classes: Array<{
          id: string;
          name: string;
          banglaName: string | null;
          code: string;
          order: number;
          sections: Array<{ id: string; name: string; capacity: number }>;
          classSubjects: Array<{ subject: { name: string; banglaName: string | null } }>;
        }>;
      }>('/public/school-info'),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

function PublicShell({ children }: { children: React.ReactNode }) {
  const { data } = useSchoolInfo();
  const s = data?.settings;
  return (
    <PublicLayout
      schoolName={s?.banglaName || s?.schoolName || 'সবুজপাতা বিদ্যাপীঠ'}
      address={s?.address}
      phone={s?.phone}
      email={s?.email}
      officeHours={s?.officeHours}
    >
      {children}
    </PublicLayout>
  );
}

// ---------------------------------------------------------------------------
// HOME PAGE
// ---------------------------------------------------------------------------
export function HomePage() {
  const { data: info } = useSchoolInfo();
  const { data: noticeData, isLoading: noticesLoading } = useQuery({
    queryKey: ['public', 'notices'],
    queryFn: () =>
      apiRequest<{
        success: true;
        notices: Array<{
          id: string;
          title: string;
          body: string;
          isPinned: boolean;
          publishedAt: string;
        }>;
      }>('/public/notices'),
  });

  const s = info?.settings;
  const currentYear = info?.currentYear?.name || String(new Date().getFullYear());
  const classes = info?.classes || [];
  const notices = (noticeData?.notices || []).slice(0, 4);

  return (
    <PublicShell>
      <LedgerScrollHero
        schoolName={s?.banglaName || s?.schoolName || 'সবুজপাতা বিদ্যাপীঠ'}
        tagline={
          s?.tagline || 'নার্সারি থেকে ৮ম শ্রেণি — যত্ন, শৃঙ্খলা ও প্রকৃত শিক্ষার ভিত্তি।'
        }
        currentYear={currentYear}
      />

      {/* 3 Role-Based Portals Strip */}
      <section className="border-b border-[#E2DDD3] bg-[#FFFFFF]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
              পোর্টাল প্রবেশ
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#1B2420] sm:text-3xl">
              তিনটি আলাদা রোল-ভিত্তিক লগইন
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="flex flex-col justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-[#144535]">01 · ADMIN</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#1B2420]">অ্যাডমিন প্যানেল</h3>
                <p className="mt-1.5 text-sm text-[#525F59]">
                  ভর্তি ও শিক্ষক আবেদন অনুমোদন, কোর্স বণ্টন, বিকাশ (01319124986) যাচাই, ফলাফল প্রকাশ ও প্রবেশপত্র নিয়ন্ত্রণ।
                </p>
              </div>
              <Link to="/login?role=ADMIN" className="mt-4">
                <Button variant="outline" size="sm" className="w-full">
                  অ্যাডমিন লগইন →
                </Button>
              </Link>
            </Card>
            <Card className="flex flex-col justify-between border-[#FDE68A] bg-[#FFFBEB] p-5">
              <div>
                <p className="text-xs font-semibold text-[#92400E]">02 · TEACHER</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#1B2420]">শিক্ষক পোর্টাল</h3>
                <p className="mt-1.5 text-sm text-[#525F59]">
                  প্রথমে শিক্ষক হিসেবে আবেদন করুন। অ্যাডমিন অনুমোদন করলে কোর্স/বিষয় নিয়ে নম্বর ও রেজাল্ট দিতে পারবেন।
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <Link to="/teacher-apply" className="flex-1">
                  <Button variant="accent" size="sm" className="w-full">
                    আবেদন করুন
                  </Button>
                </Link>
                <Link to="/login?role=TEACHER" className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    লগইন
                  </Button>
                </Link>
              </div>
            </Card>
            <Card className="flex flex-col justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-[#144535]">03 · STUDENT</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#1B2420]">শিক্ষার্থী পোর্টাল</h3>
                <p className="mt-1.5 text-sm text-[#525F59]">
                  বকেয়া ফি, ম্যানুয়াল বিকাশ পেমেন্ট, প্রকাশিত ফলাফল এবং পরীক্ষার প্রবেশপত্র (Exam Admit Card) ডাউনলোড।
                </p>
              </div>
              <Link to="/login?role=STUDENT" className="mt-4">
                <Button variant="primary" size="sm" className="w-full">
                  শিক্ষার্থী লগইন →
                </Button>
              </Link>
            </Card>
          </div>
        </div>
      </section>

      {/* Admission Notice Band */}
      <section className="border-b border-[#E2DDD3] bg-[#F7F5F0]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-12 md:items-center">
          <div className="md:col-span-8">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
              ভর্তি বিজ্ঞপ্তি
            </p>
            <h2 className="font-display text-2xl font-bold text-[#1B2420] sm:text-3xl">
              নতুন শিক্ষাবর্ষে ভর্তি কার্যক্রম চলছে
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#525F59]">
              {s?.admissionNotice ||
                'নার্সারি, কেজি এবং ১ম থেকে ৮ম শ্রেণিতে অনলাইনে ভর্তি আবেদন জমা নেওয়া হচ্ছে।'}
            </p>
          </div>
          <div className="flex flex-col gap-3 md:col-span-4 md:items-end">
            <Link to="/admission" className="w-full sm:w-auto">
              <Button size="lg" variant="accent" className="w-full sm:w-auto">
                এখনই আবেদন করুন
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/classes" className="text-sm font-medium text-[#144535] hover:underline">
              শ্রেণি ও বিষয় তালিকা দেখুন
            </Link>
          </div>
        </div>
      </section>

      {/* Academic Structure Row (editorial list, not generic identical cards) */}
      <section className="border-b border-[#E2DDD3] bg-[#F7F5F0]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
                একাডেমিক স্তর
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#1B2420] sm:text-3xl">
                নার্সারি থেকে ৮ম শ্রেণি
              </h2>
            </div>
            <Link to="/classes" className="text-sm font-semibold text-[#144535] hover:underline">
              সবগুলো শ্রেণি দেখুন →
            </Link>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E2DDD3] bg-white">
            <div className="grid grid-cols-1 divide-y divide-[#E2DDD3] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5">
              {(classes.length > 0
                ? classes
                : [
                    { id: '1', name: 'Nursery', banglaName: 'নার্সারি', code: 'NUR', sections: [], classSubjects: [] },
                    { id: '2', name: 'KG', banglaName: 'কেজি', code: 'KG', sections: [], classSubjects: [] },
                    { id: '3', name: 'Class 1', banglaName: '১ম শ্রেণি', code: 'C1', sections: [], classSubjects: [] },
                    { id: '4', name: 'Class 2', banglaName: '২য় শ্রেণি', code: 'C2', sections: [], classSubjects: [] },
                    { id: '5', name: 'Class 3', banglaName: '৩য় শ্রেণি', code: 'C3', sections: [], classSubjects: [] },
                    { id: '6', name: 'Class 4', banglaName: '৪র্থ শ্রেণি', code: 'C4', sections: [], classSubjects: [] },
                    { id: '7', name: 'Class 5', banglaName: '৫ম শ্রেণি', code: 'C5', sections: [], classSubjects: [] },
                    { id: '8', name: 'Class 6', banglaName: '৬ষ্ঠ শ্রেণি', code: 'C6', sections: [], classSubjects: [] },
                    { id: '9', name: 'Class 7', banglaName: '৭ম শ্রেণি', code: 'C7', sections: [], classSubjects: [] },
                    { id: '10', name: 'Class 8', banglaName: '৮ম শ্রেণি', code: 'C8', sections: [], classSubjects: [] },
                  ]
              ).map((cls) => (
                <div
                  key={cls.id}
                  className="border-[#E2DDD3] p-5 transition-colors hover:bg-[#FAF9F6] sm:border-b sm:border-r"
                >
                  <p className="text-xs font-semibold text-[#B4690E] tabular-nums">{cls.code}</p>
                  <h3 className="mt-1 text-base font-bold text-[#1B2420]">
                    {cls.banglaName || cls.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#525F59]">{cls.name}</p>
                  {cls.classSubjects.length > 0 && (
                    <p className="mt-3 text-xs text-[#525F59]">
                      বিষয়: {cls.classSubjects.length}টি
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Latest Notices + Quick Portal Guide */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#1B2420]">সর্বশেষ নোটিশ</h2>
              <Link to="/notices" className="text-sm font-medium text-[#144535] hover:underline">
                সব নোটিশ →
              </Link>
            </div>
            {noticesLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : notices.length === 0 ? (
              <EmptyState title="কোনো প্রকাশিত নোটিশ নেই" description="নতুন নোটিশ প্রকাশ হলে এখানে দেখা যাবে।" />
            ) : (
              <div className="divide-y divide-[#E2DDD3] rounded-lg border border-[#E2DDD3]">
                {notices.map((n) => (
                  <article key={n.id} className="p-4 transition-colors hover:bg-[#FAF9F6]">
                    <div className="flex items-center gap-2 text-xs text-[#525F59]">
                      <Bell className="h-3.5 w-3.5 text-[#B4690E]" />
                      <span className="tabular-nums">{formatDate(n.publishedAt)}</span>
                      {n.isPinned && (
                        <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-medium text-[#92400E]">
                          গুরুত্বপূর্ণ
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-[#1B2420]">{n.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-[#525F59]">{n.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <h2 className="mb-5 font-display text-2xl font-bold text-[#1B2420]">
              অনলাইন পোর্টালের সুবিধা
            </h2>
            <div className="space-y-3 rounded-lg border border-[#E2DDD3] bg-[#F7F5F0] p-5">
              {[
                {
                  title: 'সহজ ফি ও বিকাশ যাচাই',
                  desc: 'বকেয়া দেখুন, ম্যানুয়াল বিকাশ TrxID জমা দিন এবং অনুমোদনের পর PDF রসিদ ডাউনলোড করুন।',
                },
                {
                  title: 'স্বচ্ছ ফলাফল ও প্রবেশপত্র',
                  desc: 'প্রকাশিত পরীক্ষার ফলাফল দেখুন এবং যোগ্য হলে সরাসরি QR-কোডযুক্ত প্রবেশপত্র নিন।',
                },
                {
                  title: 'অভিভাবকদের জন্য মোবাইল-বান্ধব',
                  desc: 'কম ইন্টারনেটেও যেকোনো ফোনে সহজে ভর্তি আবেদন, নোটিশ ও বেতনের হিসাব পাওয়া যাবে।',
                },
              ].map((item) => (
                <div key={item.title} className="flex gap-3 border-b border-[#E2DDD3] pb-3 last:border-b-0 last:pb-0">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#144535]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#1B2420]">{item.title}</h3>
                    <p className="mt-0.5 text-sm text-[#525F59]">{item.desc}</p>
                  </div>
                </div>
              ))}
              <div className="pt-2">
                <Link to="/login">
                  <Button variant="primary" className="w-full">
                    শিক্ষার্থী / শিক্ষক / অ্যাডমিন লগইন
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// ABOUT PAGE
// ---------------------------------------------------------------------------
export function AboutPage() {
  const { data, isLoading } = useSchoolInfo();
  const s = data?.settings;
  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">বিদ্যালয় পরিচিতি</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">
          {s?.banglaName || 'সবুজপাতা বিদ্যাপীঠ'}
        </h1>
        <p className="mt-2 text-base text-[#525F59]">{s?.tagline}</p>

        <Card className="mt-8 p-6">
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <p className="whitespace-pre-line text-base leading-relaxed text-[#1B2420]">
              {s?.aboutText ||
                'এই অংশের তথ্য অ্যাডমিন প্যানেলের "স্কুল সেটিংস" থেকে যেকোনো সময় সম্পাদনা করা যাবে।'}
            </p>
          )}
          {s?.eiin && (
            <div className="mt-6 border-t border-[#E2DDD3] pt-4 text-sm text-[#525F59]">
              EIIN / নিবন্ধন নম্বর: <span className="font-semibold text-[#1B2420] tabular-nums">{s.eiin}</span>
            </div>
          )}
        </Card>
      </div>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// CLASSES PAGE
// ---------------------------------------------------------------------------
export function ClassesPage() {
  const { data, isLoading, isError, refetch } = useSchoolInfo();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <PublicShell>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">একাডেমিক তালিকা</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">
          শ্রেণি, শাখা ও বিষয়সমূহ
        </h1>
        <p className="mt-2 text-sm text-[#525F59]">
          নার্সারি থেকে ৮ম শ্রেণি পর্যন্ত প্রতিটি শ্রেণির শাখা ও পাঠ্যবিষয়ের তালিকা।
        </p>

        <div className="mt-8 space-y-3">
          {isLoading && <Skeleton className="h-40 w-full" />}
          {isError && <ErrorState onRetry={() => void refetch()} />}
          {data?.classes.map((cls) => {
            const expanded = openId === cls.id;
            return (
              <Card key={cls.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenId(expanded ? null : cls.id)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded border border-[#E2DDD3] bg-[#F7F5F0] text-[#144535]">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#1B2420]">
                        {cls.banglaName || cls.name}
                      </h2>
                      <p className="text-xs text-[#525F59]">
                        {cls.name} · শাখা: {cls.sections.length}টি · বিষয়: {cls.classSubjects.length}টি
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 text-[#525F59] transition-transform duration-200 ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-[#E2DDD3] bg-[#FAF9F6] px-5 py-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold text-[#525F59]">শাখাসমূহ</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {cls.sections.map((sec) => (
                            <span
                              key={sec.id}
                              className="rounded border border-[#E2DDD3] bg-white px-2.5 py-1 text-xs font-medium text-[#1B2420]"
                            >
                              শাখা {sec.name} (আসন {sec.capacity})
                            </span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#525F59]">পাঠ্যবিষয়</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {cls.classSubjects.map((cs, i) => (
                            <span
                              key={i}
                              className="rounded border border-[#E2DDD3] bg-white px-2.5 py-1 text-xs text-[#1B2420]"
                            >
                              {cs.subject.banglaName || cs.subject.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// ADMISSION APPLICATION PAGE
// ---------------------------------------------------------------------------
const admissionSchema = z.object({
  desiredClassId: z.string().min(1, 'শ্রেণি নির্বাচন করুন'),
  studentName: z.string().trim().min(2, 'শিক্ষার্থীর নাম লিখুন'),
  banglaName: z.string().optional(),
  dateOfBirth: z.string().min(1, 'জন্মতারিখ দিন'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  guardianName: z.string().trim().min(2, 'অভিভাবকের নাম লিখুন'),
  guardianPhone: z.string().trim().min(10, 'সঠিক মোবাইল নম্বর দিন'),
  guardianEmail: z.string().trim().email('সঠিক ইমেইল দিন').optional().or(z.literal('')),
  address: z.string().trim().min(5, 'পূর্ণ ঠিকানা লিখুন'),
  previousSchool: z.string().optional(),
});
type AdmissionFormValues = z.infer<typeof admissionSchema>;

export function AdmissionPage() {
  const { data: info } = useSchoolInfo();
  const [photo, setPhoto] = useState<File | null>(null);
  const [submittedApp, setSubmittedApp] = useState<{ id: string; studentName: string } | null>(
    null
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdmissionFormValues>({
    resolver: zodResolver(admissionSchema),
    defaultValues: { gender: 'MALE' },
  });

  const mutation = useMutation({
    mutationFn: async (values: AdmissionFormValues) => {
      const fd = new FormData();
      Object.entries(values).forEach(([k, v]) => {
        if (v) fd.append(k, String(v));
      });
      if (photo) fd.append('photo', photo);
      return apiRequest<{
        success: true;
        message: string;
        application: { id: string; studentName: string };
      }>('/public/admissions', { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setSubmittedApp(res.application);
      reset();
      setPhoto(null);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
          অনলাইন ভর্তি ফর্ম
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">ভর্তি আবেদন</h1>
        <p className="mt-2 text-sm text-[#525F59]">
          সঠিক তথ্য দিয়ে নিচের ফর্মটি পূরণ করুন। স্কুল অ্যাডমিন যাচাই করে অনুমোদন করলে শিক্ষার্থী আইডি ও
          লগইন তথ্য জানানো হবে।
        </p>

        {submittedApp ? (
          <Card className="mt-8 border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#166534]" />
            <h2 className="font-display text-xl font-bold text-[#166534]">
              আবেদন সফলভাবে জমা হয়েছে
            </h2>
            <p className="mt-2 text-sm text-[#1B2420]">
              শিক্ষার্থী: <strong>{submittedApp.studentName}</strong>
              <br />
              আবেদন রেফারেন্স আইডি:{' '}
              <span className="font-mono font-semibold">{submittedApp.id}</span>
            </p>
            <Button className="mt-5" variant="outline" onClick={() => setSubmittedApp(null)}>
              আরেকটি আবেদন করুন
            </Button>
          </Card>
        ) : (
          <Card className="mt-8 p-6">
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="ভর্তিচ্ছু শ্রেণি *"
                  {...register('desiredClassId')}
                  error={errors.desiredClassId?.message}
                >
                  <option value="">শ্রেণি নির্বাচন করুন</option>
                  {info?.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.banglaName || c.name} ({c.name})
                    </option>
                  ))}
                </Select>
                <Select label="লিঙ্গ *" {...register('gender')} error={errors.gender?.message}>
                  <option value="MALE">ছেলে (Male)</option>
                  <option value="FEMALE">মেয়ে (Female)</option>
                  <option value="OTHER">অন্যান্য</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="শিক্ষার্থীর নাম (ইংরেজি) *"
                  placeholder="যেমন: Nusrat Jahan"
                  {...register('studentName')}
                  error={errors.studentName?.message}
                />
                <Input
                  label="শিক্ষার্থীর নাম (বাংলা)"
                  placeholder="যেমন: নুসরাত জাহান"
                  {...register('banglaName')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="জন্মতারিখ *"
                  type="date"
                  {...register('dateOfBirth')}
                  error={errors.dateOfBirth?.message}
                />
                <Input
                  label="পূর্ববর্তী বিদ্যালয়ের নাম (যদি থাকে)"
                  placeholder="প্রযোজ্য না হলে খালি রাখুন"
                  {...register('previousSchool')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="অভিভাবকের নাম *"
                  {...register('guardianName')}
                  error={errors.guardianName?.message}
                />
                <Input
                  label="অভিভাবকের মোবাইল নম্বর *"
                  placeholder="01XXXXXXXXX"
                  {...register('guardianPhone')}
                  error={errors.guardianPhone?.message}
                />
              </div>

              <Input
                label="অভিভাবকের ইমেইল (ঐচ্ছিক)"
                type="email"
                placeholder="name@example.com"
                hint="ইমেইল দিলে অনুমোদনের পর ওয়েলকাম ও যাচাই লিংক পাঠানো হবে।"
                {...register('guardianEmail')}
                error={errors.guardianEmail?.message}
              />

              <Textarea
                label="বর্তমান ঠিকানা *"
                rows={3}
                {...register('address')}
                error={errors.address?.message}
              />

              <div className="space-y-1">
                <label className="block text-sm font-medium text-[#1B2420]">
                  শিক্ষার্থীর ছবি (ঐচ্ছিক, JPG/PNG/WebP, সর্বোচ্চ ২ MB)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-md border border-[#E2DDD3] bg-white px-3 py-2 text-sm text-[#525F59] file:mr-3 file:rounded file:border-0 file:bg-[#ECE8DF] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#144535]"
                />
              </div>

              <div className="pt-2">
                <Button type="submit" size="lg" loading={mutation.isPending} className="w-full sm:w-auto">
                  ভর্তি আবেদন জমা দিন
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// NOTICES PAGE
// ---------------------------------------------------------------------------
export function NoticesPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public', 'notices'],
    queryFn: () =>
      apiRequest<{
        success: true;
        notices: Array<{
          id: string;
          title: string;
          body: string;
          isPinned: boolean;
          publishedAt: string;
        }>;
      }>('/public/notices'),
  });

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">নোটিশ বোর্ড</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">সকল নোটিশ</h1>

        <div className="mt-8 space-y-4">
          {isLoading && <Skeleton className="h-36 w-full" />}
          {isError && <ErrorState onRetry={() => void refetch()} />}
          {data && data.notices.length === 0 && (
            <EmptyState title="কোনো নোটিশ পাওয়া যায়নি" />
          )}
          {data?.notices.map((n) => (
            <Card key={n.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#525F59]">
                <Calendar className="h-3.5 w-3.5 text-[#B4690E]" />
                <span className="tabular-nums">{formatDate(n.publishedAt)}</span>
                {n.isPinned && (
                  <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">
                    পিন করা
                  </span>
                )}
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-[#1B2420]">{n.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#525F59]">
                {n.body}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// CONTACT PAGE
// ---------------------------------------------------------------------------
export function ContactPage() {
  const { data } = useSchoolInfo();
  const s = data?.settings;
  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">যোগাযোগ</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">
          বিদ্যালয় অফিসের তথ্য
        </h1>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="flex gap-3 p-5">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#144535]" />
            <div>
              <h2 className="text-sm font-semibold text-[#1B2420]">ঠিকানা</h2>
              <p className="mt-1 text-sm text-[#525F59]">
                {s?.address || 'অ্যাডমিন সেটিংস থেকে ঠিকানা যোগ করুন।'}
              </p>
            </div>
          </Card>
          <Card className="flex gap-3 p-5">
            <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#144535]" />
            <div>
              <h2 className="text-sm font-semibold text-[#1B2420]">ফোন</h2>
              <p className="mt-1 text-sm text-[#525F59] tabular-nums">{s?.phone || '—'}</p>
            </div>
          </Card>
          <Card className="flex gap-3 p-5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#144535]" />
            <div>
              <h2 className="text-sm font-semibold text-[#1B2420]">ইমেইল</h2>
              <p className="mt-1 text-sm text-[#525F59]">{s?.email || '—'}</p>
            </div>
          </Card>
          <Card className="flex gap-3 p-5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#144535]" />
            <div>
              <h2 className="text-sm font-semibold text-[#1B2420]">অফিস সময়</h2>
              <p className="mt-1 text-sm text-[#525F59]">{s?.officeHours || '—'}</p>
            </div>
          </Card>
        </div>
      </div>
    </PublicShell>
  );
}

// ---------------------------------------------------------------------------
// TEACHER APPLICATION PAGE (Public: Teacher applies -> Admin approves)
// ---------------------------------------------------------------------------
const teacherApplySchema = z.object({
  fullName: z.string().trim().min(2, 'পূর্ণ নাম লিখুন'),
  banglaName: z.string().optional(),
  email: z.string().trim().email('সঠিক ইমেইল দিন'),
  phone: z.string().trim().min(10, 'সঠিক মোবাইল নম্বর দিন'),
  qualification: z.string().trim().min(2, 'শিক্ষাগত যোগ্যতা লিখুন'),
  preferredSubjects: z.string().trim().min(2, 'কোন কোন বিষয় পড়াতে চান লিখুন'),
  experience: z.string().optional(),
  bio: z.string().optional(),
});
type TeacherApplyValues = z.infer<typeof teacherApplySchema>;

export function TeacherApplyPage() {
  const [submitted, setSubmitted] = useState<{ fullName: string; email: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TeacherApplyValues>({
    resolver: zodResolver(teacherApplySchema),
  });

  const mutation = useMutation({
    mutationFn: (values: TeacherApplyValues) =>
      apiRequest<{
        success: true;
        message: string;
        application: { fullName: string; email: string };
      }>('/public/teacher-applications', { method: 'POST', body: values }),
    onSuccess: (res) => {
      toast.success(res.message);
      setSubmitted(res.application);
      reset();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
          শিক্ষক নিয়োগ / নিবন্ধন
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#1B2420]">
          শিক্ষক হিসেবে আবেদন করুন
        </h1>
        <p className="mt-2 text-sm text-[#525F59]">
          আবেদন জমা দেওয়ার পর অ্যাডমিন যাচাই করে অনুমোদন করবেন। অনুমোদনের পর আপনি শিক্ষক আইডি (TCH-XXX)
          ও অস্থায়ী পাসওয়ার্ড পাবেন এবং নির্ধারিত কোর্স/বিষয়ের নম্বর ও ফলাফল এন্ট্রি করতে পারবেন।
        </p>

        {submitted ? (
          <Card className="mt-8 border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#166534]" />
            <h2 className="font-display text-xl font-bold text-[#166534]">
              শিক্ষক আবেদন সফলভাবে জমা হয়েছে
            </h2>
            <p className="mt-2 text-sm text-[#1B2420]">
              আবেদনকারী: <strong>{submitted.fullName}</strong> ({submitted.email})
              <br />
              অ্যাডমিন অনুমোদন করলে আপনি শিক্ষক পোর্টালে লগইন করতে পারবেন।
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Button variant="outline" onClick={() => setSubmitted(null)}>
                নতুন আবেদন
              </Button>
              <Link to="/login?role=TEACHER">
                <Button variant="primary">শিক্ষক লগইন পাতায় যান</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="mt-8 p-6">
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="পূর্ণ নাম (ইংরেজি) *"
                  placeholder="যেমন: Farhana Akter"
                  {...register('fullName')}
                  error={errors.fullName?.message}
                />
                <Input
                  label="পূর্ণ নাম (বাংলা)"
                  placeholder="যেমন: ফারহানা আক্তার"
                  {...register('banglaName')}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="ইমেইল *"
                  type="email"
                  placeholder="teacher@example.com"
                  {...register('email')}
                  error={errors.email?.message}
                />
                <Input
                  label="মোবাইল নম্বর *"
                  placeholder="01XXXXXXXXX"
                  {...register('phone')}
                  error={errors.phone?.message}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="শিক্ষাগত যোগ্যতা *"
                  placeholder="যেমন: B.A (Honours), M.A"
                  {...register('qualification')}
                  error={errors.qualification?.message}
                />
                <Input
                  label="অভিজ্ঞতা (ঐচ্ছিক)"
                  placeholder="যেমন: ২ বছর"
                  {...register('experience')}
                />
              </div>
              <Input
                label="যে বিষয়গুলো পড়াতে চান *"
                placeholder="যেমন: বাংলা, গণিত, ইংরেজি"
                {...register('preferredSubjects')}
                error={errors.preferredSubjects?.message}
              />
              <Textarea
                label="সংক্ষিপ্ত পরিচিতি / মন্তব্য (ঐচ্ছিক)"
                rows={3}
                {...register('bio')}
              />
              <Button type="submit" size="lg" variant="accent" loading={mutation.isPending}>
                শিক্ষক আবেদন জমা দিন
              </Button>
            </form>
          </Card>
        )}
      </div>
    </PublicShell>
  );
}
