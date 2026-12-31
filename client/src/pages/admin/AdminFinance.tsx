import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, X, Download, Plus, Receipt } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../../lib/api';
import { formatBDT, formatDate } from '../../lib/format';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui';

// ---------------------------------------------------------------------------
// ADMIN: FEE STRUCTURES & MONTHLY INVOICE GENERATOR
// ---------------------------------------------------------------------------
export function AdminFeesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ academicYearId: '', classId: '', feeTypeId: '', amount: '', dueDayOfMonth: '10' });
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['fees', 'structures'],
    queryFn: () => apiRequest<any>('/fees/structures'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>('/fees/structures', {
        method: 'POST',
        body: {
          ...form,
          amount: Number(form.amount),
          dueDayOfMonth: Number(form.dueDayOfMonth),
        },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setForm({ ...form, amount: '' });
      void qc.invalidateQueries({ queryKey: ['fees', 'structures'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const generateMutation = useMutation({
    mutationFn: () => {
      const currentYear = data?.academicYears?.find((y: any) => y.isCurrent) || data?.academicYears?.[0];
      return apiRequest<any>('/fees/generate-monthly', {
        method: 'POST',
        body: { academicYearId: currentYear.id, billingPeriod: month },
      });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['fees', 'invoices'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="হিসাব ও ফি"
        title="ফি কাঠামো ও মাসিক ইনভয়েস"
        description="শ্রেণিভিত্তিক ফি নির্ধারণ করুন এবং এক ক্লিকে মাসিক বেতনের ইনভয়েস তৈরি করুন (ডুপ্লিকেট হবে না)।"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <h2 className="font-display text-lg font-bold text-[#1B2420]">মাসিক ইনভয়েস তৈরি</h2>
          <p className="mt-1 text-xs text-[#525F59]">
            একই মাসের জন্য দুবার চালালেও কোনো ডুপ্লিকেট ইনভয়েস তৈরি হবে না।
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Input
              label="মাস (YYYY-MM)"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
            <Button
              variant="accent"
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="shrink-0"
            >
              <Receipt className="h-4 w-4" /> তৈরি করুন
            </Button>
          </div>

          <hr className="my-6 border-[#E2DDD3]" />

          <h2 className="font-display text-lg font-bold text-[#1B2420]">ফি নির্ধারণ / আপডেট</h2>
          <div className="mt-4 space-y-3">
            <Select
              label="শিক্ষাবর্ষ"
              value={form.academicYearId}
              onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
            >
              <option value="">নির্বাচন করুন</option>
              {data?.academicYears?.map((y: any) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </Select>
            <Select
              label="শ্রেণি"
              value={form.classId}
              onChange={(e) => setForm({ ...form, classId: e.target.value })}
            >
              <option value="">নির্বাচন করুন</option>
              {data?.classes?.map((c: any) => (
                <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>
              ))}
            </Select>
            <Select
              label="ফি-এর ধরন"
              value={form.feeTypeId}
              onChange={(e) => setForm({ ...form, feeTypeId: e.target.value })}
            >
              <option value="">নির্বাচন করুন</option>
              {data?.feeTypes?.map((ft: any) => (
                <option key={ft.id} value={ft.id}>{ft.banglaName || ft.name}</option>
              ))}
            </Select>
            <Input
              label="পরিমাণ (BDT)"
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
            <Button className="w-full" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              সংরক্ষণ করুন
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-[#E2DDD3] px-5 py-4">
            <h2 className="font-display text-lg font-bold text-[#1B2420]">বর্তমান ফি তালিকা</h2>
          </div>
          {isLoading ? (
            <TableSkeleton />
          ) : isError ? (
            <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                  <tr>
                    <th className="px-4 py-3">শ্রেণি</th>
                    <th className="px-4 py-3">ফি-এর ধরন</th>
                    <th className="px-4 py-3">শিক্ষাবর্ষ</th>
                    <th className="px-4 py-3 text-right">পরিমাণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD3]">
                  {data?.structures?.map((s: any) => (
                    <tr key={s.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-medium">{s.schoolClass.banglaName || s.schoolClass.name}</td>
                      <td className="px-4 py-3">{s.feeType.banglaName || s.feeType.name}</td>
                      <td className="px-4 py-3 tabular-nums">{s.academicYear.name}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatBDT(s.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// ADMIN: INVOICES & DUES
// ---------------------------------------------------------------------------
export function AdminInvoicesPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['fees', 'invoices', status, search],
    queryFn: () =>
      apiRequest<{ success: true; invoices: any[]; totalDue: number }>(
        `/fees/invoices?status=${status}&search=${encodeURIComponent(search)}`
      ),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="ইনভয়েস খাতা"
        title="ইনভয়েস ও বকেয়া তালিকা"
        description={data ? `তালিকাভুক্ত মোট বকেয়া: ${formatBDT(data.totalDue)}` : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="ইনভয়েস / নাম / আইডি"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-52"
            />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
              <option value="">সকল অবস্থা</option>
              <option value="UNPAID">বকেয়া</option>
              <option value="PARTIALLY_PAID">আংশিক পরিশোধিত</option>
              <option value="PAID">পরিশোধিত</option>
            </Select>
          </div>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
        ) : !data || data.invoices.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো ইনভয়েস পাওয়া যায়নি" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">ইনভয়েস</th>
                  <th className="px-4 py-3">শিক্ষার্থী</th>
                  <th className="px-4 py-3">বিবরণ</th>
                  <th className="px-4 py-3">মোট</th>
                  <th className="px-4 py-3">বকেয়া</th>
                  <th className="px-4 py-3">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.invoices.map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{inv.student.fullName}</p>
                      <p className="text-xs text-[#525F59] tabular-nums">{inv.student.studentCode}</p>
                    </td>
                    <td className="px-4 py-3">{inv.title}</td>
                    <td className="px-4 py-3 tabular-nums">{formatBDT(inv.totalAmount)}</td>
                    <td className="px-4 py-3 font-semibold text-[#991B1B] tabular-nums">
                      {formatBDT(inv.dueAmount)}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// ADMIN: MANUAL BKASH VERIFICATION & CASH PAYMENTS
// ---------------------------------------------------------------------------
export function AdminPaymentsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [cashOpen, setCashOpen] = useState(false);
  const [cashForm, setCashForm] = useState({ studentId: '', amount: '', referenceNote: '' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['payments', status],
    queryFn: () =>
      apiRequest<{ success: true; payments: any[] }>(`/payments${status ? `?status=${status}` : ''}`),
  });

  const { data: studentsData } = useQuery({
    queryKey: ['users', 'students', 'all'],
    queryFn: () => apiRequest<{ success: true; students: any[] }>('/users/students?limit=100'),
    enabled: cashOpen,
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiRequest<any>(`/payments/${id}/approve`, { method: 'POST', body: {} }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['fees'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>(`/payments/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setRejectTarget(null);
      setRejectReason('');
      void qc.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const cashMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>('/payments/cash', {
        method: 'POST',
        body: { ...cashForm, amount: Number(cashForm.amount) },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setCashOpen(false);
      setCashForm({ studentId: '', amount: '', referenceNote: '' });
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['fees'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="বিকাশ ও ক্যাশ"
        title="পেমেন্ট যাচাই"
        description="আপনার প্রকৃত বিকাশ অ্যাকাউন্ট মিলিয়ে অনুমোদন বা বাতিল করুন। অনুমোদনের পরই বকেয়া কমবে।"
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
              <option value="PENDING">অপেক্ষমাণ (Pending)</option>
              <option value="APPROVED">অনুমোদিত</option>
              <option value="REJECTED">বাতিল</option>
              <option value="">সকল</option>
            </Select>
            <Button onClick={() => setCashOpen(true)}>
              <Plus className="h-4 w-4" /> ক্যাশ পেমেন্ট
            </Button>
          </div>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
        ) : !data || data.payments.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো পেমেন্ট নেই" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">শিক্ষার্থী</th>
                  <th className="px-4 py-3">পদ্ধতি / TrxID</th>
                  <th className="px-4 py-3">পরিমাণ</th>
                  <th className="px-4 py-3">তারিখ</th>
                  <th className="px-4 py-3">অবস্থা</th>
                  <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.payments.map((p: any) => (
                  <tr key={p.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{p.student.fullName}</p>
                      <p className="text-xs text-[#525F59] tabular-nums">{p.student.studentCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold">{p.method === 'BKASH_MANUAL' ? 'bKash' : 'Cash'}</p>
                      {p.trxId && <p className="font-mono text-[#144535]">{p.trxId}</p>}
                      {p.senderNumber && <p className="text-[#525F59] tabular-nums">{p.senderNumber}</p>}
                      {p.screenshotUrl && (
                        <a href={p.screenshotUrl} target="_blank" rel="noreferrer" className="text-[#B4690E] underline">
                          স্ক্রিনশট দেখুন
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold tabular-nums">{formatBDT(p.amount)}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{formatDate(p.createdAt)}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'PENDING' && (
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" loading={approveMutation.isPending} onClick={() => approveMutation.mutate(p.id)}>
                            <Check className="h-3.5 w-3.5" /> অনুমোদন
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => setRejectTarget(p)}>
                            <X className="h-3.5 w-3.5" /> বাতিল
                          </Button>
                        </div>
                      )}
                      {p.status === 'APPROVED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadProtectedFile(`/payments/${p.id}/receipt`, `receipt-${p.receiptNumber}.pdf`).catch(
                              (e) => toast.error(e.message)
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> রসিদ
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="পেমেন্ট বাতিল করুন">
        <Textarea label="বাতিলের কারণ *" rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRejectTarget(null)}>ফিরে যান</Button>
          <Button variant="danger" loading={rejectMutation.isPending} onClick={() => rejectMutation.mutate()}>
            বাতিল নিশ্চিত করুন
          </Button>
        </div>
      </Modal>

      <Modal open={cashOpen} onClose={() => setCashOpen(false)} title="ক্যাশ পেমেন্ট এন্ট্রি">
        <div className="space-y-3">
          <Select label="শিক্ষার্থী *" value={cashForm.studentId} onChange={(e) => setCashForm({ ...cashForm, studentId: e.target.value })}>
            <option value="">শিক্ষার্থী নির্বাচন করুন</option>
            {studentsData?.students?.map((st: any) => (
              <option key={st.id} value={st.id}>{st.fullName} ({st.studentCode})</option>
            ))}
          </Select>
          <Input label="টাকার পরিমাণ (BDT) *" type="number" value={cashForm.amount} onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })} />
          <Input label="নোট" value={cashForm.referenceNote} onChange={(e) => setCashForm({ ...cashForm, referenceNote: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCashOpen(false)}>বাতিল</Button>
            <Button loading={cashMutation.isPending} onClick={() => cashMutation.mutate()}>জমা ও অনুমোদন করুন</Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
