import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth, SessionUser } from '../../lib/auth';
import { roleHomePath } from '../../lib/format';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button, Card, Input, PasswordInput } from '../../components/ui';

// ---------------------------------------------------------------------------
// LOGIN PAGE (3 Clear Role-Based Tabs: ADMIN, TEACHER, STUDENT)
// ---------------------------------------------------------------------------
const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'ইউজার আইডি বা ইমেইল দিন'),
  password: z.string().min(1, 'পাসওয়ার্ড দিন'),
});

type LoginRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

const ROLE_META: Record<
  LoginRole,
  { label: string; placeholder: string; hint: string; demoUser: string; demoPass: string }
> = {
  ADMIN: {
    label: 'অ্যাডমিন',
    placeholder: 'admin',
    hint: 'ভর্তি/শিক্ষক আবেদন অনুমোদন, ফি যাচাই, ফলাফল প্রকাশ ও প্রবেশপত্র নিয়ন্ত্রণ।',
    demoUser: 'admin',
    demoPass: 'DemoAdmin@2026',
  },
  TEACHER: {
    label: 'শিক্ষক',
    placeholder: 'TCH-001 বা ইমেইল',
    hint: 'অনুমোদিত শিক্ষক হিসেবে আপনার নির্ধারিত কোর্স/বিষয়ে নম্বর ও ফলাফল এন্ট্রি করুন।',
    demoUser: 'TCH-001',
    demoPass: 'DemoTeacher@2026',
  },
  STUDENT: {
    label: 'শিক্ষার্থী',
    placeholder: 'STU-2026-0001',
    hint: 'বকেয়া ফি, ম্যানুয়াল বিকাশ (01319124986) পেমেন্ট, ফলাফল ও প্রবেশপত্র ডাউনলোড।',
    demoUser: 'STU-2026-0001',
    demoPass: 'DemoStudent@2026',
  },
};

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRoleParam = params.get('role')?.toUpperCase();
  const initialRole: LoginRole =
    initialRoleParam === 'ADMIN' || initialRoleParam === 'TEACHER' || initialRoleParam === 'STUDENT'
      ? initialRoleParam
      : 'STUDENT';

  const { refetch } = useAuth();
  const [selectedRole, setSelectedRole] = useState<LoginRole>(initialRole);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    clearErrors,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    const param = params.get('role')?.toUpperCase();
    if (param === 'ADMIN' || param === 'TEACHER' || param === 'STUDENT') {
      setSelectedRole(param);
    }
  }, [params]);

  const meta = ROLE_META[selectedRole];

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: true; message: string; user: SessionUser }>(
        '/auth/login',
        { method: 'POST', body: { ...values, expectedRole: selectedRole } }
      );
      await refetch();
      toast.success(res.message);
      navigate(roleHomePath(res.user.role));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[72vh] max-w-md items-center px-4 py-12">
        <Card className="w-full p-6 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
            রোল-ভিত্তিক লগইন
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#1B2420]">
            পোর্টালে লগইন করুন
          </h1>

          {/* 3 Role Tabs */}
          <div
            role="tablist"
            aria-label="লগইন রোল নির্বাচন করুন"
            className="mt-5 grid grid-cols-3 gap-1.5 rounded-lg border border-[#E2DDD3] bg-[#F7F5F0] p-1"
          >
            {(['ADMIN', 'TEACHER', 'STUDENT'] as LoginRole[]).map((role) => {
              const active = selectedRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedRole(role);
                    reset({ identifier: '', password: '' });
                    clearErrors();
                  }}
                  className={`min-h-[40px] rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                    active
                      ? 'bg-[#144535] text-white shadow-sm'
                      : 'text-[#525F59] hover:text-[#1B2420]'
                  }`}
                >
                  {ROLE_META[role].label}
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#525F59]">{meta.hint}</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <Input
              label={`${meta.label} আইডি বা ইমেইল`}
              placeholder={meta.placeholder}
              autoComplete="username"
              {...register('identifier')}
              error={errors.identifier?.message}
            />
            <PasswordInput
              label="পাসওয়ার্ড"
              placeholder="আপনার পাসওয়ার্ড লিখুন"
              autoComplete="current-password"
              {...register('password')}
              error={errors.password?.message}
            />

            <div className="flex items-center justify-end">
              <Link to="/forgot-password" className="text-xs font-medium text-[#144535] hover:underline">
                পাসওয়ার্ড ভুলে গেছেন?
              </Link>
            </div>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              {meta.label} হিসেবে লগইন করুন
            </Button>
          </form>

          {/* Demo credentials info box (clearly marked for local testing only) */}
          <div className="mt-5 rounded-md border border-[#E2DDD3] bg-[#FAF9F6] p-3 text-xs text-[#525F59]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#1B2420]">ডেমো টেস্টিং তথ্য (Local Seed)</span>
              <button
                type="button"
                onClick={() => {
                  setValue('identifier', meta.demoUser);
                  setValue('password', meta.demoPass);
                }}
                className="font-semibold text-[#144535] hover:underline cursor-pointer"
              >
                ফর্মে বসান
              </button>
            </div>
            <p className="mt-1 font-mono text-[11px]">
              ID: <strong>{meta.demoUser}</strong> · Pass: <strong>{meta.demoPass}</strong>
            </p>
          </div>

          <div className="mt-5 border-t border-[#E2DDD3] pt-4 text-center text-xs text-[#525F59]">
            {selectedRole === 'TEACHER' ? (
              <>
                নতুন শিক্ষক হিসেবে যোগ দিতে চান?{' '}
                <Link to="/teacher-apply" className="font-semibold text-[#B4690E] hover:underline">
                  শিক্ষক হিসেবে আবেদন করুন →
                </Link>
              </>
            ) : (
              <>
                নতুন ভর্তি হতে চান?{' '}
                <Link to="/admission" className="font-semibold text-[#144535] hover:underline">
                  শিক্ষার্থী ভর্তি আবেদন →
                </Link>
              </>
            )}
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}

// ---------------------------------------------------------------------------
// FORGOT PASSWORD PAGE
// ---------------------------------------------------------------------------
const forgotSchema = z.object({
  identifier: z.string().trim().min(1, 'ইমেইল বা ইউজার আইডি দিন'),
});

export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: z.infer<typeof forgotSchema>) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: true; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: values,
      });
      setSentMessage(res.message);
      toast.success('অনুরোধ গ্রহণ করা হয়েছে।');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <Card className="w-full p-6 sm:p-7">
          <h1 className="font-display text-2xl font-bold text-[#1B2420]">পাসওয়ার্ড পুনরুদ্ধার</h1>
          <p className="mt-1 text-sm text-[#525F59]">
            আপনার নিবন্ধিত ইমেইল বা ইউজার আইডি লিখুন। রিসেট লিংক ইমেইলে পাঠানো হবে।
          </p>

          {sentMessage ? (
            <div className="mt-6 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-sm text-[#166534]">
              {sentMessage}
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <Input
                label="ইমেইল বা ইউজার আইডি"
                {...register('identifier')}
                error={errors.identifier?.message}
              />
              <Button type="submit" size="lg" loading={submitting} className="w-full">
                রিসেট লিংক পাঠান
              </Button>
            </form>
          )}

          <p className="mt-5 text-center text-xs text-[#525F59]">
            <Link to="/login" className="font-semibold text-[#144535] hover:underline">
              ← লগইন পাতায় ফিরে যান
            </Link>
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}

// ---------------------------------------------------------------------------
// RESET PASSWORD PAGE
// ---------------------------------------------------------------------------
const resetSchema = z
  .object({
    newPassword: z.string().min(8, 'কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন'),
    confirmPassword: z.string().min(1, 'পাসওয়ার্ড নিশ্চিত করুন'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'দুটি পাসওয়ার্ড মেলেনি',
    path: ['confirmPassword'],
  });

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  });

  const onSubmit = async (values: z.infer<typeof resetSchema>) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: true; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: values.newPassword },
      });
      toast.success(res.message);
      navigate('/login');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <Card className="w-full p-6 sm:p-7">
          <h1 className="font-display text-2xl font-bold text-[#1B2420]">নতুন পাসওয়ার্ড সেট করুন</h1>
          {!token ? (
            <p className="mt-4 text-sm text-[#991B1B]">
              বৈধ রিসেট টোকেন পাওয়া যায়নি। অনুগ্রহ করে আবার Forgot Password থেকে লিংক নিন।
            </p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <PasswordInput
                label="নতুন পাসওয়ার্ড"
                {...register('newPassword')}
                error={errors.newPassword?.message}
              />
              <PasswordInput
                label="নতুন পাসওয়ার্ড নিশ্চিত করুন"
                {...register('confirmPassword')}
                error={errors.confirmPassword?.message}
              />
              <Button type="submit" size="lg" loading={submitting} className="w-full">
                পাসওয়ার্ড পরিবর্তন করুন
              </Button>
            </form>
          )}
        </Card>
      </div>
    </PublicLayout>
  );
}

// ---------------------------------------------------------------------------
// VERIFY EMAIL PAGE
// ---------------------------------------------------------------------------
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('ইমেইল যাচাই করা হচ্ছে...');

  useEffect(() => {
    if (!token) {
      setState('error');
      setMessage('যাচাই লিংকটি সঠিক নয়।');
      return;
    }
    apiRequest<{ success: true; message: string }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
    })
      .then((res) => {
        setState('success');
        setMessage(res.message);
        toast.success(res.message);
      })
      .catch((err: Error) => {
        setState('error');
        setMessage(err.message);
        toast.error(err.message);
      });
  }, [token]);

  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <Card className="w-full p-8 text-center">
          {state === 'loading' && <Loader2 className="mx-auto mb-3 h-9 w-9 animate-spin text-[#144535]" />}
          {state === 'success' && <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#166534]" />}
          {state === 'error' && <XCircle className="mx-auto mb-3 h-10 w-10 text-[#991B1B]" />}
          <h1 className="font-display text-xl font-bold text-[#1B2420]">
            {state === 'loading'
              ? 'যাচাই চলছে...'
              : state === 'success'
              ? 'ইমেইল যাচাইকৃত'
              : 'যাচাই ব্যর্থ হয়েছে'}
          </h1>
          <p className="mt-2 text-sm text-[#525F59]">{message}</p>
          <Link to="/login" className="mt-6 inline-block">
            <Button variant="primary">লগইন পাতায় যান</Button>
          </Link>
        </Card>
      </div>
    </PublicLayout>
  );
}
