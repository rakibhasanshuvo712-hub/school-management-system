import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, GraduationCap, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui';

export function TeacherOverviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['teacher', 'assignments'],
    queryFn: () => apiRequest<{ assignments: any[] }>('/users/me/teacher-assignments'),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="শিক্ষক পোর্টাল"
        title="আমার নির্ধারিত শ্রেণি ও বিষয়"
        description="আপনি শুধুমাত্র নিচের শ্রেণি, শাখা ও বিষয়গুলোর শিক্ষার্থী দেখতে এবং নম্বর এন্ট্রি করতে পারবেন।"
      />
      {isLoading ? (
        <TableSkeleton rows={3} />
      ) : !data || data.assignments.length === 0 ? (
        <EmptyState title="কোনো দায়িত্ব দেওয়া হয়নি" description="অ্যাডমিনের সাথে যোগাযোগ করুন।" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.assignments.map((a: any) => (
            <Card key={a.id} className="p-5">
              <div className="flex items-center justify-between">
                <BookOpen className="h-5 w-5 text-[#144535]" />
                <span className="text-xs font-medium text-[#525F59]">{a.academicYear.name}</span>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold text-[#1B2420]">
                {a.subject.banglaName || a.subject.name}
              </h3>
              <p className="mt-1 text-sm text-[#525F59]">
                {a.schoolClass.banglaName || a.schoolClass.name} — শাখা {a.section.name}
              </p>
              {a.isClassTeacher && (
                <p className="mt-2 inline-block rounded bg-[#DCFCE7] px-2 py-0.5 text-xs font-medium text-[#166534]">
                  শ্রেণি শিক্ষক
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function TeacherStudentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['teacher', 'students'],
    queryFn: () => apiRequest<{ enrollments: any[] }>('/users/me/teacher-students'),
  });

  return (
    <DashboardLayout>
      <PageHeader eyebrow="শিক্ষক পোর্টাল" title="আমার শিক্ষার্থী তালিকা" />
      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : !data || data.enrollments.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো শিক্ষার্থী পাওয়া যায়নি" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">রোল</th>
                  <th className="px-4 py-3">আইডি ও নাম</th>
                  <th className="px-4 py-3">শ্রেণি ও শাখা</th>
                  <th className="px-4 py-3">অভিভাবক</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.enrollments.map((enr: any) => (
                  <tr key={enr.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-bold tabular-nums">{enr.rollNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold flex items-center gap-1.5">
                        <GraduationCap className="h-4 w-4 text-[#144535]" />
                        {enr.student.fullName}
                      </p>
                      <p className="text-xs text-[#525F59] tabular-nums">{enr.student.studentCode}</p>
                    </td>
                    <td className="px-4 py-3">{enr.schoolClass.banglaName || enr.schoolClass.name} ({enr.section.name})</td>
                    <td className="px-4 py-3 text-xs">
                      <p>{enr.student.guardianName}</p>
                      <p className="text-[#525F59] tabular-nums">{enr.student.guardianPhone}</p>
                    </td>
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

export function TeacherMarksPage() {
  const [examId, setExamId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});

  const { data: examsData } = useQuery({
    queryKey: ['exams'],
    queryFn: () => apiRequest<{ exams: any[] }>('/exams'),
  });
  const selectedExam = examsData?.exams?.find((e: any) => e.id === examId);

  const { data: sheet, isLoading, error } = useQuery({
    queryKey: ['marks', examId, subjectId],
    queryFn: () => apiRequest<any>(`/exams/${examId}/subjects/${subjectId}/marks`),
    enabled: Boolean(examId && subjectId),
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const entries = (sheet?.rows || []).map((r: any) => ({
        studentId: r.studentId,
        marksObtained: Number(marksDraft[r.studentId] ?? r.marksObtained ?? 0),
      }));
      return apiRequest<any>(`/exams/${examId}/subjects/${subjectId}/marks`, {
        method: 'POST',
        body: { entries },
      });
    },
    onSuccess: (res) => toast.success(res.message),
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="ফলাফল এন্ট্রি"
        title="নম্বর এন্ট্রি"
        description="শুধুমাত্র আপনার নির্ধারিত বিষয়েই নম্বর এন্ট্রি করতে পারবেন।"
      />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="পরীক্ষা নির্বাচন করুন" value={examId} onChange={(e) => { setExamId(e.target.value); setSubjectId(''); setMarksDraft({}); }}>
          <option value="">পরীক্ষা বাছাই করুন</option>
          {examsData?.exams?.map((ex: any) => (
            <option key={ex.id} value={ex.id}>{ex.banglaName || ex.name} ({ex.schoolClass.name})</option>
          ))}
        </Select>
        <Select label="বিষয় নির্বাচন করুন" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setMarksDraft({}); }}>
          <option value="">বিষয় বাছাই করুন</option>
          {selectedExam?.examSubjects?.map((es: any) => (
            <option key={es.subjectId} value={es.subjectId}>
              {es.subject.banglaName || es.subject.name} (পূর্ণমান {es.fullMarks})
            </option>
          ))}
        </Select>
      </div>

      {error && (
        <Card className="border-[#FECACA] bg-[#FEF2F2] p-5 text-sm font-medium text-[#991B1B]">
          {(error as Error).message}
        </Card>
      )}

      {isLoading && <TableSkeleton />}

      {sheet && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DDD3] px-5 py-4">
            <div>
              <h2 className="font-semibold text-[#1B2420]">{sheet.exam.name} — {sheet.examSubject.subject.name}</h2>
              <p className="text-xs text-[#525F59]">পূর্ণমান: {sheet.examSubject.fullMarks} · পাশ: {sheet.examSubject.passMarks}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={sheet.exam.status} />
              <Button
                size="sm"
                loading={saveMutation.isPending}
                disabled={sheet.exam.status !== 'DRAFT'}
                onClick={() => saveMutation.mutate()}
              >
                <Save className="h-4 w-4" /> নম্বর সংরক্ষণ
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">রোল</th>
                  <th className="px-4 py-3">শিক্ষার্থী</th>
                  <th className="px-4 py-3 w-40">প্রাপ্ত নম্বর</th>
                  <th className="px-4 py-3">গ্রেড</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {sheet.rows.map((r: any) => (
                  <tr key={r.studentId}>
                    <td className="px-4 py-3 font-bold tabular-nums">{r.rollNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.studentName}</p>
                      <p className="text-xs text-[#525F59] tabular-nums">{r.studentCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        min={0}
                        max={sheet.examSubject.fullMarks}
                        disabled={sheet.exam.status !== 'DRAFT'}
                        value={marksDraft[r.studentId] ?? (r.marksObtained !== null ? String(r.marksObtained) : '')}
                        onChange={(e) => setMarksDraft({ ...marksDraft, [r.studentId]: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-3 font-semibold">{r.grade || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </DashboardLayout>
  );
}

export function PortalNoticesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['notices'],
    queryFn: () => apiRequest<{ notices: any[] }>('/notices'),
  });
  return (
    <DashboardLayout>
      <PageHeader eyebrow="ঘোষণা" title="নোটিশ বোর্ড" />
      <div className="space-y-3">
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : !data || data.notices.length === 0 ? (
          <EmptyState title="কোনো নোটিশ নেই" />
        ) : (
          data.notices.map((n: any) => (
            <Card key={n.id} className="p-5">
              <p className="text-xs text-[#525F59] tabular-nums">{formatDate(n.publishedAt)}</p>
              <h3 className="mt-1 font-display text-lg font-bold text-[#1B2420]">{n.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-[#525F59]">{n.body}</p>
            </Card>
          ))
        )}
      </div>
    </DashboardLayout>
  );
}
