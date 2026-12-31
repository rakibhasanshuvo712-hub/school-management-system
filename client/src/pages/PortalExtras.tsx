import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarCheck, CheckCheck, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/format';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  TableSkeleton,
} from '../components/ui';

type AttStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';

const ATT_OPTIONS: Array<{ value: AttStatus; label: string; activeCls: string }> = [
  { value: 'PRESENT', label: 'উপস্থিত', activeCls: 'bg-[#166534] text-white border-[#166534]' },
  { value: 'ABSENT', label: 'অনুপস্থিত', activeCls: 'bg-[#991B1B] text-white border-[#991B1B]' },
  { value: 'LATE', label: 'দেরি', activeCls: 'bg-[#B4690E] text-white border-[#B4690E]' },
  { value: 'LEAVE', label: 'ছুটি', activeCls: 'bg-[#1D2B3A] text-white border-[#1D2B3A]' },
];

// ---------------------------------------------------------------------------
// ADMIN & TEACHER: DAILY ATTENDANCE
// ---------------------------------------------------------------------------
export function AttendanceManagePage() {
  const { data: academics } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<any>('/academics/overview'),
  });

  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [draft, setDraft] = useState<Record<string, AttStatus>>({});

  const selectedClass = academics?.classes?.find((c: any) => c.id === classId);

  const { data, isLoading, error } = useQuery({
    queryKey: ['attendance', classId, sectionId, date],
    queryFn: () => apiRequest<any>(`/attendance?classId=${classId}&sectionId=${sectionId}&date=${date}`),
    enabled: Boolean(classId && sectionId && date),
    retry: false,
  });

  const rows: any[] = data?.rows || [];

  const saveMutation = useMutation({
    mutationFn: () => {
      const entries = rows.map((r) => ({
        studentId: r.studentId,
        status: draft[r.studentId] ?? r.status ?? 'PRESENT',
      }));
      return apiRequest<any>('/attendance/mark', {
        method: 'POST',
        body: { classId, sectionId, date, entries },
      });
    },
    onSuccess: (res) => toast.success(res.message),
    onError: (err: Error) => toast.error(err.message),
  });

  const markAllPresent = () => {
    const next: Record<string, AttStatus> = {};
    rows.forEach((r) => {
      next[r.studentId] = 'PRESENT';
    });
    setDraft(next);
  };

  const countBy = (st: AttStatus) =>
    rows.filter((r) => (draft[r.studentId] ?? r.status) === st).length;

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="দৈনন্দিন কার্যক্রম"
        title="দৈনিক হাজিরা (Attendance)"
        description="শ্রেণি, শাখা ও তারিখ নির্বাচন করে দ্রুত উপস্থিতি নিন এবং সংরক্ষণ করুন।"
        actions={
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> প্রিন্ট
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Select
          label="শ্রেণি"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSectionId('');
            setDraft({});
          }}
        >
          <option value="">শ্রেণি নির্বাচন করুন</option>
          {academics?.classes?.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.banglaName || c.name}
            </option>
          ))}
        </Select>
        <Select
          label="শাখা"
          value={sectionId}
          onChange={(e) => {
            setSectionId(e.target.value);
            setDraft({});
          }}
        >
          <option value="">শাখা নির্বাচন করুন</option>
          {selectedClass?.sections?.map((s: any) => (
            <option key={s.id} value={s.id}>
              শাখা {s.name}
            </option>
          ))}
        </Select>
        <Input label="তারিখ" type="date" value={date} onChange={(e) => { setDate(e.target.value); setDraft({}); }} />
      </div>

      {error && (
        <Card className="border-[#FECACA] bg-[#FEF2F2] p-5 text-sm font-medium text-[#991B1B]">
          {(error as Error).message}
        </Card>
      )}

      {isLoading && <TableSkeleton />}

      {classId && sectionId && !isLoading && !error && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD3] bg-[#FAF9F6] px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
              <span className="text-[#166534]">উপস্থিত: {countBy('PRESENT')}</span>
              <span className="text-[#991B1B]">অনুপস্থিত: {countBy('ABSENT')}</span>
              <span className="text-[#B4690E]">দেরি: {countBy('LATE')}</span>
              <span className="text-[#1D2B3A]">ছুটি: {countBy('LEAVE')}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={markAllPresent} disabled={rows.length === 0}>
                <CheckCheck className="h-4 w-4" /> সবাই উপস্থিত
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={saveMutation.isPending}
                disabled={rows.length === 0}
                onClick={() => saveMutation.mutate()}
              >
                <Save className="h-4 w-4" /> হাজিরা সংরক্ষণ
              </Button>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState title="এই শ্রেণি/শাখায় কোনো সক্রিয় শিক্ষার্থী নেই" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD3] text-xs font-semibold text-[#525F59]">
                  <tr>
                    <th className="px-4 py-3">রোল</th>
                    <th className="px-4 py-3">শিক্ষার্থী</th>
                    <th className="px-4 py-3">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD3]">
                  {rows.map((r) => {
                    const current: AttStatus = draft[r.studentId] ?? r.status ?? 'PRESENT';
                    return (
                      <tr key={r.studentId} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-bold tabular-nums">{r.rollNumber}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#1B2420]">{r.studentName}</p>
                          <p className="text-xs text-[#525F59] tabular-nums">{r.studentCode}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {ATT_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setDraft({ ...draft, [r.studentId]: opt.value })}
                                className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                  current === opt.value
                                    ? opt.activeCls
                                    : 'border-[#E2DDD3] bg-white text-[#525F59] hover:bg-[#F7F5F0]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// STUDENT: MY ATTENDANCE
// ---------------------------------------------------------------------------
export function StudentAttendancePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['attendance', 'my'],
    queryFn: () => apiRequest<any>('/attendance/my'),
  });
  const s = data?.summary;

  return (
    <DashboardLayout>
      <PageHeader eyebrow="দৈনিক উপস্থিতি" title="আমার হাজিরা খাতা" />
      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : !s || s.total === 0 ? (
        <EmptyState title="এখনো কোনো হাজিরা রেকর্ড নেই" />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <Card className="p-4">
              <p className="text-xs text-[#525F59]">উপস্থিতির হার</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#144535] tabular-nums">{s.percentage}%</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#525F59]">উপস্থিত</p>
              <p className="mt-1 font-display text-xl font-bold text-[#166534] tabular-nums">{s.present}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#525F59]">অনুপস্থিত</p>
              <p className="mt-1 font-display text-xl font-bold text-[#991B1B] tabular-nums">{s.absent}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#525F59]">দেরি</p>
              <p className="mt-1 font-display text-xl font-bold text-[#B4690E] tabular-nums">{s.late}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#525F59]">ছুটি</p>
              <p className="mt-1 font-display text-xl font-bold text-[#1D2B3A] tabular-nums">{s.leave}</p>
            </Card>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">তারিখ</th>
                  <th className="px-4 py-3">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.records.map((rec: any) => (
                  <tr key={rec.id}>
                    <td className="px-4 py-2.5 tabular-nums">{formatDate(rec.date)}</td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          rec.status === 'PRESENT'
                            ? 'success'
                            : rec.status === 'ABSENT'
                            ? 'danger'
                            : rec.status === 'LATE'
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {rec.status === 'PRESENT'
                          ? 'উপস্থিত'
                          : rec.status === 'ABSENT'
                          ? 'অনুপস্থিত'
                          : rec.status === 'LATE'
                          ? 'দেরি'
                          : 'ছুটি'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// CLASS ROUTINE (All roles; Admin can add/delete)
// ---------------------------------------------------------------------------
const DAYS = [
  { code: 'SUN', label: 'রবিবার' },
  { code: 'MON', label: 'সোমবার' },
  { code: 'TUE', label: 'মঙ্গলবার' },
  { code: 'WED', label: 'বুধবার' },
  { code: 'THU', label: 'বৃহস্পতিবার' },
];

export function ClassRoutinePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [form, setForm] = useState({
    academicYearId: '',
    classId: '',
    sectionId: '',
    subjectId: '',
    teacherId: '',
    dayOfWeek: 'SUN',
    startTime: '09:00',
    endTime: '09:45',
    roomNumber: '',
  });

  const { data: routineData, isLoading } = useQuery({
    queryKey: ['routine'],
    queryFn: () => apiRequest<{ slots: any[] }>('/routine'),
  });
  const { data: academics } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<any>('/academics/overview'),
    enabled: isAdmin,
  });
  const { data: teachers } = useQuery({
    queryKey: ['users', 'teachers'],
    queryFn: () => apiRequest<{ teachers: any[] }>('/users/teachers'),
    enabled: isAdmin,
  });

  const addMutation = useMutation({
    mutationFn: () => apiRequest<any>('/routine', { method: 'POST', body: form }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['routine'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/routine/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('পিরিয়ড মুছে ফেলা হয়েছে।');
      void qc.invalidateQueries({ queryKey: ['routine'] });
    },
  });

  const selectedClass = academics?.classes?.find((c: any) => c.id === form.classId);
  const slots = routineData?.slots || [];

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="সাপ্তাহিক সময়সূচি"
        title="ক্লাস রুটিন (রবি – বৃহঃ)"
        actions={
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> প্রিন্ট করুন
          </Button>
        }
      />

      {isAdmin && (
        <Card className="mb-6 p-5">
          <h2 className="mb-4 font-display text-base font-bold text-[#1B2420] flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-[#144535]" /> নতুন পিরিয়ড যোগ করুন
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select label="শিক্ষাবর্ষ" value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {academics?.academicYears?.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select>
            <Select label="শ্রেণি" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: '' })}>
              <option value="">নির্বাচন করুন</option>
              {academics?.classes?.map((c: any) => <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>)}
            </Select>
            <Select label="শাখা" value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {selectedClass?.sections?.map((s: any) => <option key={s.id} value={s.id}>শাখা {s.name}</option>)}
            </Select>
            <Select label="বিষয়" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {academics?.subjects?.map((s: any) => <option key={s.id} value={s.id}>{s.banglaName || s.name}</option>)}
            </Select>
            <Select label="শিক্ষক" value={form.teacherId} onChange={(e) => setForm({ ...form, teacherId: e.target.value })}>
              <option value="">ঐচ্ছিক</option>
              {teachers?.teachers?.map((t: any) => <option key={t.id} value={t.id}>{t.user.name}</option>)}
            </Select>
            <Select label="বার" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}>
              {DAYS.map((d) => <option key={d.code} value={d.code}>{d.label}</option>)}
            </Select>
            <Input label="সময় (শুরু)" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            <Input label="সময় (শেষ)" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Input label="কক্ষ নম্বর" value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} className="w-40" />
            <Button loading={addMutation.isPending} onClick={() => addMutation.mutate()}>
              <Plus className="h-4 w-4" /> রুটিনে যোগ করুন
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : slots.length === 0 ? (
        <EmptyState title="কোনো ক্লাস রুটিন যুক্ত করা হয়নি" />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((day) => {
            const daySlots = slots.filter((s) => s.dayOfWeek === day.code);
            if (daySlots.length === 0) return null;
            return (
              <Card key={day.code} className="overflow-hidden">
                <div className="border-b border-[#E2DDD3] bg-[#144535] px-4 py-2.5 font-display text-sm font-bold text-white">
                  {day.label}
                </div>
                <div className="divide-y divide-[#E2DDD3]">
                  {daySlots.map((slot) => (
                    <div key={slot.id} className="flex items-start justify-between gap-2 p-3.5 text-sm">
                      <div>
                        <p className="font-semibold text-[#1B2420]">
                          {slot.subject.banglaName || slot.subject.name}
                        </p>
                        <p className="text-xs text-[#525F59] tabular-nums">
                          {slot.startTime} – {slot.endTime} {slot.roomNumber ? `· কক্ষ ${slot.roomNumber}` : ''}
                        </p>
                        <p className="text-xs text-[#525F59]">
                          {slot.schoolClass.banglaName || slot.schoolClass.name} ({slot.section.name})
                          {slot.teacher ? ` · ${slot.teacher.user.name}` : ''}
                        </p>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(slot.id)}
                          className="rounded p-1 text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                          aria-label="মুছে ফেলুন"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
