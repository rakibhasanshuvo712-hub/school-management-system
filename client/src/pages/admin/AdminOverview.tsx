import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, GraduationCap, UserPlus, CreditCard, ArrowRight } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatBDT, formatDate } from '../../lib/format';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '../../components/ui';

export function AdminOverviewPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['reports', 'admin-overview'],
    queryFn: () =>
      apiRequest<{
        success: true;
        metrics: {
          activeStudents: number;
          activeTeachers: number;
          pendingAdmissions: number;
          pendingPaymentsCount: number;
          collectedThisMonth: number;
          totalDues: number;
        };
        duesByClass: Array<{ label?: string; className?: string; order?: number; due?: number; dueAmount?: number; count?: number }>;
        recentPayments: Array<{
          id: string;
          studentName: string;
          studentCode: string;
          amount: number;
          method: string;
          trxId: string | null;
          status: string;
          createdAt: string;
        }>;
      }>('/reports/admin-overview'),
  });

  const m = data?.metrics;
  const duesRows = (data?.duesByClass || []).map((d) => ({
    label: d.label || d.className || 'অন্যান্য',
    due: Number(d.due ?? d.dueAmount ?? 0),
    count: d.count ?? 0,
  }));
  const maxDue = Math.max(1, ...duesRows.map((d) => d.due));

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="দৈনন্দিন সারাংশ"
        title="অ্যাডমিন ওভারভিউ"
        description="বিদ্যালয়ের বর্তমান শিক্ষার্থী, বকেয়া, অপেক্ষমাণ ভর্তি আবেদন ও বিকাশ পেমেন্টের বাস্তব তথ্য।"
        actions={
          <Link to="/admin/payments">
            <Button variant="accent" size="sm">
              পেমেন্ট যাচাই করুন
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : isError || !m ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
                <span>সক্রিয় শিক্ষার্থী</span>
                <GraduationCap className="h-4 w-4 text-[#144535]" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#1B2420] tabular-nums">
                {m.activeStudents}
              </p>
              <Link to="/admin/students" className="mt-1 inline-block text-xs text-[#144535] hover:underline">
                তালিকা দেখুন →
              </Link>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
                <span>সক্রিয় শিক্ষক</span>
                <Users className="h-4 w-4 text-[#144535]" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#1B2420] tabular-nums">
                {m.activeTeachers}
              </p>
              <Link to="/admin/teachers" className="mt-1 inline-block text-xs text-[#144535] hover:underline">
                ব্যবস্থাপনা →
              </Link>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#525F59]">
                <span>চলতি মাসে আদায়</span>
                <CreditCard className="h-4 w-4 text-[#166534]" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#166534] tabular-nums">
                {formatBDT(m.collectedThisMonth)}
              </p>
              <p className="mt-1 text-xs text-[#525F59]">মোট বকেয়া: {formatBDT(m.totalDues)}</p>
            </Card>
            <Card className="border-[#FDE68A] bg-[#FFFBEB] p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#92400E]">
                <span>অপেক্ষমাণ কাজ</span>
                <UserPlus className="h-4 w-4 text-[#B4690E]" />
              </div>
              <p className="mt-2 text-sm font-semibold text-[#1B2420] tabular-nums">
                ভর্তি আবেদন: {m.pendingAdmissions}টি
              </p>
              <p className="text-sm font-semibold text-[#92400E] tabular-nums">
                পেমেন্ট যাচাই: {m.pendingPaymentsCount}টি
              </p>
            </Card>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Dues by class (real DB aggregation) */}
            <Card className="p-5 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-[#1B2420]">শ্রেণিভিত্তিক বকেয়া</h2>
              <p className="mb-4 text-xs text-[#525F59]">বর্তমান অপরিশোধিত ইনভয়েসের ভিত্তিতে</p>
              {duesRows.length === 0 ? (
                <EmptyState title="কোনো বকেয়া নেই" description="সব ইনভয়েস পরিশোধিত রয়েছে।" />
              ) : (
                <div className="space-y-3">
                  {duesRows.map((row) => (
                    <div key={row.label}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#1B2420]">
                          {row.label}{row.count > 0 ? ` (${row.count}টি ইনভয়েস)` : ''}
                        </span>
                        <span className="font-semibold text-[#991B1B] tabular-nums">
                          {formatBDT(row.due)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECE8DF]">
                        <div
                          className="h-full rounded-full bg-[#B4690E] transition-all duration-300"
                          style={{ width: `${Math.max(4, (row.due / maxDue) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Recent payments */}
            <Card className="overflow-hidden lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#E2DDD3] px-5 py-4">
                <h2 className="font-display text-lg font-bold text-[#1B2420]">সাম্প্রতিক পেমেন্ট</h2>
                <Link to="/admin/payments" className="text-xs font-semibold text-[#144535] hover:underline">
                  সব দেখুন →
                </Link>
              </div>
              {data.recentPayments.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="কোনো পেমেন্ট রেকর্ড নেই" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                      <tr>
                        <th className="px-4 py-3">শিক্ষার্থী</th>
                        <th className="px-4 py-3">TrxID</th>
                        <th className="px-4 py-3">পরিমাণ</th>
                        <th className="px-4 py-3">অবস্থা</th>
                        <th className="px-4 py-3">তারিখ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DDD3]">
                      {data.recentPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#1B2420]">{p.studentName}</p>
                            <p className="text-xs text-[#525F59] tabular-nums">{p.studentCode}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#525F59]">
                            {p.trxId || 'CASH'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#1B2420] tabular-nums">
                            {formatBDT(p.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-[#525F59] tabular-nums">
                            {formatDate(p.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
