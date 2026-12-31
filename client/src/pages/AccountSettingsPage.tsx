import { useState } from 'react';
import { toast } from 'sonner';
import { MailCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button, Card, PageHeader, PasswordInput } from '../components/ui';

export function AccountSettingsPage() {
  const { user, emailConfigured, refetch } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      toast.error('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      toast.success(res.message);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await refetch();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerify = async () => {
    setSendingVerify(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/resend-verification', {
        method: 'POST',
      });
      toast.success(res.message);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSendingVerify(false);
    }
  };

  return (
    <DashboardLayout>
      <PageHeader eyebrow="নিরাপত্তা" title="পাসওয়ার্ড ও অ্যাকাউন্ট সেটিংস" />

      <div className="grid max-w-2xl gap-6">
        {user?.email && !user.emailVerifiedAt && (
          <Card className="border-[#FDE68A] bg-[#FFFBEB] p-5">
            <h2 className="font-semibold text-[#92400E]">ইমেইল যাচাই বাকি আছে</h2>
            <p className="mt-1 text-sm text-[#525F59]">
              ইমেইল: <strong>{user.email}</strong>
            </p>
            {!emailConfigured && (
              <p className="mt-2 text-xs text-[#991B1B]">
                Resend ইমেইল সার্ভিস এখনো .env ফাইলে কনফিগার করা হয়নি।
              </p>
            )}
            <Button
              size="sm"
              variant="accent"
              className="mt-3"
              loading={sendingVerify}
              onClick={() => void handleResendVerify()}
            >
              <MailCheck className="h-4 w-4" /> যাচাই ইমেইল পাঠান
            </Button>
          </Card>
        )}

        <Card className="p-6">
          <h2 className="font-display text-lg font-bold text-[#1B2420]">পাসওয়ার্ড পরিবর্তন করুন</h2>
          <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
            <PasswordInput
              label="বর্তমান পাসওয়ার্ড"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            />
            <PasswordInput
              label="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            />
            <PasswordInput
              label="নতুন পাসওয়ার্ড নিশ্চিত করুন"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
            />
            <Button type="submit" loading={saving}>পাসওয়ার্ড আপডেট করুন</Button>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
}
