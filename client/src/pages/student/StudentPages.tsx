import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, Wallet, ClipboardCheck, FileBadge2, AlertCircle } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../../lib/api';
import { formatBDT, formatDate } from '../../lib/format';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui';

export function StudentOverviewPage() {
  const { data: profile, isLoading } = useQuery({
    queryKey: ['student', 'profile'],
    queryFn: () => apiRequest<any>('/users/me/student-profile'),
  });
  const { data: feeSummary } = useQuery({
    queryKey: ['fees', 'my-summary'],
    queryFn: () => apiRequest<any>('/fees/my-summary'),
  });

  const st = profile?.student;
  const enr = st?.enrollments?.[0];

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="শিক্ষার্থী পোর্টাল"
        title={st ? `স্বাগতম, ${st.fullName}` : 'ড্যাশবোর্ড'}
        description={
          enr
            ? `আইডি: ${st.studentCode} · ${enr.schoolClass.banglaName || enr.schoolClass.name} (শাখা ${enr.section.name}) · রোল ${enr.rollNumber}`
            : undefined
        }
      />

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
              <span>মোট বকেয়া</span>
              <Wallet className="h-4 w-4 text-[#B4690E]" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#991B1B] tabular-nums">
              {formatBDT(feeSummary?.summary?.totalDue || 0)}
            </p>
            <Link to="/student/fees" className="mt-2 inline-block text-xs font-semibold text-[#144535] hover:underline">
              পেমেন্ট করুন →
            </Link>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
              <span>পরিশোধিত</span>
              <ClipboardCheck className="h-4 w-4 text-[#166534]" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#166534] tabular-nums">
              {formatBDT(feeSummary?.summary?.totalPaid || 0)}
            </p>
            <Link to="/student/results" className="mt-2 inline-block text-xs font-semibold text-[#144535] hover:underline">
              ফলাফল দেখুন →
            </Link>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
              <span>প্রবেশপত্র</span>
              <FileBadge2 className="h-4 w-4 text-[#144535]" />
            </div>
            <p className="mt-2 text-sm font-semibold text-[#1B2420]">
              {feeSummary?.summary?.totalDue > 0
                ? 'বকেয়া পরিশোধ সাপেক্ষে প্রাপ্য'
                : 'যোগ্যতা যাচাই করুন'}
            </p>
            <Link to="/student/admit-card" className="mt-2 inline-block text-xs font-semibold text-[#144535] hover:underline">
              প্রবেশপত্র দেখুন →
            </Link>
          </Card>
        </div>
      )}

      {enr && (
        <Card className="mt-6 p-5">
          <h2 className="font-display text-lg font-bold text-[#1B2420]">আমার বিষয় ও শিক্ষকবৃন্দ</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {enr.section.teacherAssignments.map((a: any) => (
              <div key={a.id} className="rounded border border-[#E2DDD3] bg-[#FAF9F6] p-3">
                <p className="font-semibold text-[#1B2420]">{a.subject.banglaName || a.subject.name}</p>
                <p className="text-xs text-[#525F59]">শিক্ষক: {a.teacher.user.name}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </DashboardLayout>
  );
}

export function StudentFeesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ amount: '', senderNumber: '', trxId: '', referenceNote: '' });
  const [screenshot, setScreenshot] = useState<File | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['fees', 'my-summary'],
    queryFn: () => apiRequest<any>('/fees/my-summary'),
  });
  const { data: invoicesData, isLoading: invLoading } = useQuery({
    queryKey: ['fees', 'invoices', 'mine'],
    queryFn: () => apiRequest<{ invoices: any[] }>('/fees/invoices'),
  });
  const { data: paymentsData } = useQuery({
    queryKey: ['payments', 'mine'],
    queryFn: () => apiRequest<{ payments: any[] }>('/payments'),
  });

  const submitClaim = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('amount', form.amount);
      fd.append('senderNumber', form.senderNumber);
      fd.append('trxId', form.trxId);
      if (form.referenceNote) fd.append('referenceNote', form.referenceNote);
      if (screenshot) fd.append('screenshot', screenshot);
      return apiRequest<any>('/payments/bkash-claim', { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setForm({ amount: '', senderNumber: '', trxId: '', referenceNote: '' });
      setScreenshot(null);
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['fees'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader eyebrow="ফি ও বকেয়া" title="ফি পরিশোধ ও রসিদ" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Manual bKash claim form */}
        <Card className="p-5 lg:col-span-5">
          <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#92400E]">
              ম্যানুয়াল বিকাশ নম্বর
            </p>
            <p className="mt-1 font-display text-xl font-bold text-[#1B2420] tabular-nums">
              {summary?.bkash?.bkashNumber || '01319124986'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#525F59]">
              {summary?.bkash?.bkashInstructions}
            </p>
          </div>

          <h2 className="mt-5 font-display text-lg font-bold text-[#1B2420]">বিকাশ পেমেন্ট তথ্য জমা দিন</h2>
          <p className="mb-3 text-xs text-[#525F59]">
            বর্তমান মোট বকেয়া: <strong className="text-[#991B1B]">{formatBDT(summary?.summary?.totalDue || 0)}</strong>
          </p>

          <div className="space-y-3">
            <Input label="টাকার পরিমাণ (BDT) *" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <Input label="প্রেরক বিকাশ নম্বর *" placeholder="01XXXXXXXXX" value={form.senderNumber} onChange={(e) => setForm({ ...form, senderNumber: e.target.value })} />
            <Input label="TrxID *" placeholder="যেমন: 9X7K2M..." value={form.trxId} onChange={(e) => setForm({ ...form, trxId: e.target.value.toUpperCase() })} />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-[#1B2420]">পেমেন্ট স্ক্রিনশট (ঐচ্ছিক)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setScreenshot(e.target.files?.[0] ?? null)}
                className="block w-full rounded-md border border-[#E2DDD3] bg-white px-3 py-2 text-xs"
              />
            </div>
            <Button className="w-full" variant="accent" loading={submitClaim.isPending} onClick={() => submitClaim.mutate()}>
              পেমেন্ট তথ্য জমা দিন
            </Button>
          </div>
        </Card>

        {/* Invoices & Payment History */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="overflow-hidden">
            <div className="border-b border-[#E2DDD3] px-5 py-3.5">
              <h2 className="font-display text-lg font-bold text-[#1B2420]">আমার ইনভয়েসসমূহ</h2>
            </div>
            {invLoading ? (
              <TableSkeleton rows={3} />
            ) : !invoicesData || invoicesData.invoices.length === 0 ? (
              <div className="p-5"><EmptyState title="কোনো ইনভয়েস নেই" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                    <tr>
                      <th className="px-4 py-2.5">বিবরণ</th>
                      <th className="px-4 py-2.5">মোট</th>
                      <th className="px-4 py-2.5">বকেয়া</th>
                      <th className="px-4 py-2.5">অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DDD3]">
                    {invoicesData.invoices.map((inv: any) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium">{inv.title}</p>
                          <p className="font-mono text-[11px] text-[#525F59]">{inv.invoiceNumber}</p>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{formatBDT(inv.totalAmount)}</td>
                        <td className="px-4 py-2.5 font-semibold text-[#991B1B] tabular-nums">{formatBDT(inv.dueAmount)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={inv.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-[#E2DDD3] px-5 py-3.5">
              <h2 className="font-display text-lg font-bold text-[#1B2420]">পেমেন্ট ইতিহাস ও রসিদ</h2>
            </div>
            {!paymentsData || paymentsData.payments.length === 0 ? (
              <div className="p-5"><EmptyState title="কোনো পেমেন্ট ইতিহাস নেই" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                    <tr>
                      <th className="px-4 py-2.5">TrxID</th>
                      <th className="px-4 py-2.5">পরিমাণ</th>
                      <th className="px-4 py-2.5">অবস্থা</th>
                      <th className="px-4 py-2.5 text-right">রসিদ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DDD3]">
                    {paymentsData.payments.map((p: any) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-mono text-xs">{p.trxId || 'CASH'}</td>
                        <td className="px-4 py-2.5 font-semibold tabular-nums">{formatBDT(p.amount)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                        <td className="px-4 py-2.5 text-right">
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
                              <Download className="h-3.5 w-3.5" /> PDF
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
        </div>
      </div>
    </DashboardLayout>
  );
}

export function StudentResultsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['exams', 'my-results'],
    queryFn: () => apiRequest<{ examResults: any[] }>('/exams/my-results'),
  });

  return (
    <DashboardLayout>
      <PageHeader eyebrow="একাডেমিক ফলাফল" title="আমার প্রকাশিত ফলাফল" />
      {isLoading ? (
        <TableSkeleton />
      ) : !data || data.examResults.length === 0 ? (
        <EmptyState title="এখনো কোনো ফলাফল প্রকাশিত হয়নি" />
      ) : (
        <div className="space-y-6">
          {data.examResults.map((ex: any) => (
            <Card key={ex.examId} className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DDD3] bg-[#FAF9F6] px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1B2420]">{ex.examName}</h2>
                  <p className="text-xs text-[#525F59]">{ex.className} · {ex.academicYear}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#144535] tabular-nums">
                    মোট: {ex.totalObtained} / {ex.totalFull}
                  </p>
                  {ex.gpa !== null && (
                    <p className="text-xs font-semibold text-[#B4690E] tabular-nums">GPA: {ex.gpa}</p>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2DDD3] text-xs font-semibold text-[#525F59]">
                    <tr>
                      <th className="px-4 py-2.5">বিষয়</th>
                      <th className="px-4 py-2.5">প্রাপ্ত নম্বর</th>
                      <th className="px-4 py-2.5">পূর্ণমান</th>
                      <th className="px-4 py-2.5">গ্রেড</th>
                      <th className="px-4 py-2.5">GPA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DDD3]">
                    {ex.subjects.map((sub: any, idx: number) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 font-medium">{sub.subjectName}</td>
                        <td className="px-4 py-2.5 font-semibold tabular-nums">{sub.marksObtained}</td>
                        <td className="px-4 py-2.5 tabular-nums text-[#525F59]">{sub.fullMarks}</td>
                        <td className="px-4 py-2.5 font-semibold">{sub.grade}</td>
                        <td className="px-4 py-2.5 tabular-nums">{sub.gpa}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function StudentAdmitCardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admit-cards', 'my'],
    queryFn: () => apiRequest<{ items: any[]; dueAmount: number }>('/admit-cards/my'),
  });

  const handleDownload = async (examId: string) => {
    try {
      await downloadProtectedFile(`/admit-cards/${examId}/download`, `admit-card-${examId}.pdf`);
      toast.success('প্রবেশপত্র ডাউনলোড শুরু হয়েছে।');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="পরীক্ষার প্রবেশপত্র"
        title="পরীক্ষার প্রবেশপত্র (Exam Admit Card) ডাউনলোড"
        description="পরীক্ষার হলে প্রবেশের জন্য এই QR-কোডযুক্ত প্রবেশপত্রটি ডাউনলোড ও প্রিন্ট করে সঙ্গে আনুন।"
      />
      {isLoading ? (
        <TableSkeleton rows={2} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="বর্তমানে কোনো প্রকাশিত প্রবেশপত্র নেই" />
      ) : (
        <div className="space-y-4">
          {data.items.map((item: any) => (
            <Card key={item.settingId} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1B2420]">{item.examName}</h2>
                <p className="mt-1 text-xs text-[#525F59] tabular-nums">
                  ডাউনলোডের সময়সীমা: {formatDate(item.downloadStartAt)} – {formatDate(item.downloadEndAt)}
                </p>
                {item.blockReason && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[#991B1B]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {item.blockReason}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <StatusBadge status={item.status} />
                {item.canDownload ? (
                  <Button variant="primary" onClick={() => void handleDownload(item.examId)}>
                    <Download className="h-4 w-4" /> PDF ডাউনলোড
                  </Button>
                ) : (
                  <Link to="/student/fees">
                    <Button variant="accent" size="sm">ফি পরিশোধ পাতায় যান</Button>
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
