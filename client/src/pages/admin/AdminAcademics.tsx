import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2, CheckCircle2, Lock, Unlock, ShieldAlert, Download } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatBDT, formatDate } from '../../lib/format';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  PasswordInput,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui';

// ---------------------------------------------------------------------------
// ACADEMICS & TEACHER ASSIGNMENTS
// ---------------------------------------------------------------------------
export function AdminAcademicsPage() {
  const qc = useQueryClient();
  const [assignForm, setAssignForm] = useState({
    academicYearId: '',
    teacherId: '',
    classId: '',
    sectionId: '',
    subjectId: '',
    isClassTeacher: false,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<any>('/academics/overview'),
  });
  const { data: teachers } = useQuery({
    queryKey: ['users', 'teachers'],
    queryFn: () => apiRequest<{ teachers: any[] }>('/users/teachers'),
  });

  const assignMutation = useMutation({
    mutationFn: () => apiRequest<any>('/academics/assignments', { method: 'POST', body: assignForm }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['academics', 'overview'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteAssignMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/academics/assignments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('দায়িত্বটি বাতিল করা হয়েছে।');
      void qc.invalidateQueries({ queryKey: ['academics', 'overview'] });
    },
  });

  const selectedClass = data?.classes?.find((c: any) => c.id === assignForm.classId);

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="একাডেমিক কাঠামো"
        title="শ্রেণি, বিষয় ও শিক্ষক বণ্টন"
        description="শিক্ষকদের নির্দিষ্ট শ্রেণি, শাখা ও বিষয়ের দায়িত্ব দিন। শিক্ষক শুধু নির্ধারিত বিষয়ে নম্বর দিতে পারবেন।"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <h2 className="font-display text-lg font-bold text-[#1B2420]">শিক্ষককে দায়িত্ব দিন</h2>
          <div className="mt-4 space-y-3">
            <Select label="শিক্ষাবর্ষ" value={assignForm.academicYearId} onChange={(e) => setAssignForm({ ...assignForm, academicYearId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {data?.academicYears?.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select>
            <Select label="শিক্ষক" value={assignForm.teacherId} onChange={(e) => setAssignForm({ ...assignForm, teacherId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {teachers?.teachers?.map((t: any) => <option key={t.id} value={t.id}>{t.user.name} ({t.employeeCode})</option>)}
            </Select>
            <Select label="শ্রেণি" value={assignForm.classId} onChange={(e) => setAssignForm({ ...assignForm, classId: e.target.value, sectionId: '' })}>
              <option value="">নির্বাচন করুন</option>
              {data?.classes?.map((c: any) => <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>)}
            </Select>
            <Select label="শাখা" value={assignForm.sectionId} onChange={(e) => setAssignForm({ ...assignForm, sectionId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {selectedClass?.sections?.map((s: any) => <option key={s.id} value={s.id}>শাখা {s.name}</option>)}
            </Select>
            <Select label="বিষয়" value={assignForm.subjectId} onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {data?.subjects?.map((s: any) => <option key={s.id} value={s.id}>{s.banglaName || s.name}</option>)}
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={assignForm.isClassTeacher}
                onChange={(e) => setAssignForm({ ...assignForm, isClassTeacher: e.target.checked })}
              />
              শ্রেণি শিক্ষক হিসেবে চিহ্নিত করুন
            </label>
            <Button className="w-full" loading={assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              দায়িত্ব নির্ধারণ করুন
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-8">
          <div className="border-b border-[#E2DDD3] px-5 py-4">
            <h2 className="font-display text-lg font-bold text-[#1B2420]">বর্তমান শিক্ষক বণ্টন</h2>
          </div>
          {isLoading ? (
            <TableSkeleton />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                  <tr>
                    <th className="px-4 py-3">শিক্ষক</th>
                    <th className="px-4 py-3">শ্রেণি ও শাখা</th>
                    <th className="px-4 py-3">বিষয়</th>
                    <th className="px-4 py-3 text-right">মুছুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD3]">
                  {data?.teacherAssignments?.map((a: any) => (
                    <tr key={a.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-medium">
                        {a.teacher.user.name}
                        {a.isClassTeacher && <span className="ml-2 rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] text-[#166534]">Class Teacher</span>}
                      </td>
                      <td className="px-4 py-3">{a.schoolClass.banglaName || a.schoolClass.name} ({a.section.name})</td>
                      <td className="px-4 py-3">{a.subject.banglaName || a.subject.name}</td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => deleteAssignMutation.mutate(a.id)}>
                          <Trash2 className="h-4 w-4 text-[#991B1B]" />
                        </Button>
                      </td>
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
// EXAMS & RESULTS PUBLISHING
// ---------------------------------------------------------------------------
export function AdminExamsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ academicYearId: '', classId: '', name: '', termCode: '', startDate: '', endDate: '' });

  const { data: examsData, isLoading } = useQuery({
    queryKey: ['exams'],
    queryFn: () => apiRequest<{ exams: any[] }>('/exams'),
  });
  const { data: academics } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<any>('/academics/overview'),
  });

  const createMutation = useMutation({
    mutationFn: () => apiRequest<any>('/exams', { method: 'POST', body: form }),
    onSuccess: (res) => {
      toast.success(res.message);
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest<any>(`/exams/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['exams'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="পরীক্ষা ও ফলাফল"
        title="পরীক্ষা ব্যবস্থাপনা"
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> নতুন পরীক্ষা</Button>}
      />
      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : !examsData || examsData.exams.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো পরীক্ষা তৈরি হয়নি" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">পরীক্ষা</th>
                  <th className="px-4 py-3">শ্রেণি ও শিক্ষাবর্ষ</th>
                  <th className="px-4 py-3">তারিখ</th>
                  <th className="px-4 py-3">অবস্থা</th>
                  <th className="px-4 py-3 text-right">নিয়ন্ত্রণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {examsData.exams.map((ex: any) => (
                  <tr key={ex.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-semibold">{ex.banglaName || ex.name}</td>
                    <td className="px-4 py-3">{ex.schoolClass.banglaName || ex.schoolClass.name} · {ex.academicYear.name}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{formatDate(ex.startDate)} – {formatDate(ex.endDate)}</td>
                    <td className="px-4 py-3"><StatusBadge status={ex.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {ex.status === 'DRAFT' && (
                          <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ id: ex.id, status: 'LOCKED' })}>
                            <Lock className="h-3.5 w-3.5" /> লক
                          </Button>
                        )}
                        {ex.status !== 'PUBLISHED' && (
                          <Button size="sm" variant="primary" onClick={() => statusMutation.mutate({ id: ex.id, status: 'PUBLISHED' })}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> প্রকাশ
                          </Button>
                        )}
                        {ex.status === 'LOCKED' && (
                          <Button size="sm" variant="ghost" onClick={() => statusMutation.mutate({ id: ex.id, status: 'DRAFT' })}>
                            <Unlock className="h-3.5 w-3.5" /> আনলক
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="নতুন পরীক্ষা তৈরি করুন">
        <div className="space-y-3">
          <Select label="শিক্ষাবর্ষ *" value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}>
            <option value="">নির্বাচন করুন</option>
            {academics?.academicYears?.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </Select>
          <Select label="শ্রেণি *" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
            <option value="">নির্বাচন করুন</option>
            {academics?.classes?.map((c: any) => <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>)}
          </Select>
          <Input label="পরীক্ষার নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="টার্ম কোড *" placeholder="FIRST-TERM" value={form.termCode} onChange={(e) => setForm({ ...form, termCode: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="শুরুর তারিখ *" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            <Input label="শেষ তারিখ *" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>বাতিল</Button>
            <Button loading={createMutation.isPending} onClick={() => createMutation.mutate()}>তৈরি করুন</Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// ADMIT CARD MANAGEMENT
// ---------------------------------------------------------------------------
export function AdminAdmitCardsPage() {
  const qc = useQueryClient();
  const [selectedSettingId, setSelectedSettingId] = useState('');
  const [excTarget, setExcTarget] = useState<any | null>(null);
  const [reason, setReason] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [settingForm, setSettingForm] = useState({
    examId: '',
    sectionId: '',
    downloadStartAt: today,
    downloadEndAt: in15Days,
    isPublished: true,
    blockOnDues: true,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['admit-cards', 'settings'],
    queryFn: () => apiRequest<{ settings: any[] }>('/admit-cards/settings'),
  });

  const { data: examsData } = useQuery({
    queryKey: ['exams'],
    queryFn: () => apiRequest<{ exams: any[] }>('/exams'),
  });

  const { data: academics } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<any>('/academics/overview'),
  });

  const selectedExam = examsData?.exams?.find((e: any) => e.id === settingForm.examId);
  const selectedClass = academics?.classes?.find((c: any) => c.id === selectedExam?.classId);

  const createSettingMutation = useMutation({
    mutationFn: () => {
      if (!selectedExam) throw new Error('একটি পরীক্ষা নির্বাচন করুন।');
      if (!settingForm.sectionId) throw new Error('একটি শাখা নির্বাচন করুন।');
      if (!settingForm.downloadStartAt || !settingForm.downloadEndAt) {
        throw new Error('ডাউনলোডের শুরুর ও শেষ তারিখ দিন।');
      }
      return apiRequest<any>('/admit-cards/settings', {
        method: 'POST',
        body: {
          examId: selectedExam.id,
          academicYearId: selectedExam.academicYearId,
          classId: selectedExam.classId,
          sectionId: settingForm.sectionId,
          downloadStartAt: settingForm.downloadStartAt,
          downloadEndAt: `${settingForm.downloadEndAt}T23:59:59`,
          isPublished: settingForm.isPublished,
          blockOnDues: settingForm.blockOnDues,
        },
      });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setCreateOpen(false);
      if (res.setting?.id) setSelectedSettingId(res.setting.id);
      void qc.invalidateQueries({ queryKey: ['admit-cards'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const activeSettingId = selectedSettingId || settingsData?.settings?.[0]?.id || '';

  const { data: eligData, isLoading } = useQuery({
    queryKey: ['admit-cards', 'eligibility', activeSettingId],
    queryFn: () => apiRequest<any>(`/admit-cards/eligibility?settingId=${activeSettingId}`),
    enabled: Boolean(activeSettingId),
  });

  const bulkMutation = useMutation({
    mutationFn: () => apiRequest<any>('/admit-cards/bulk-approve', { method: 'POST', body: { settingId: activeSettingId } }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['admit-cards'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const exceptionMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>('/admit-cards/exception', {
        method: 'POST',
        body: { examId: eligData.setting.examId, studentId: excTarget.studentId, reason },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setExcTarget(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admit-cards'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ studentId }: { studentId: string }) =>
      apiRequest<any>('/admit-cards/revoke', {
        method: 'POST',
        body: { examId: eligData.setting.examId, studentId, reason: 'অ্যাডমিন কর্তৃক বাতিল' },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['admit-cards'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="পরীক্ষার প্রবেশপত্র"
        title="প্রবেশপত্র প্রকাশ, যোগ্যতা ও অনুমোদন"
        description="এখানে আলাদা PDF ফাইল আপলোড করার প্রয়োজন নেই—পরীক্ষা ও সময়সীমা সেট করলেই সিস্টেম প্রতিটি শিক্ষার্থীর জন্য স্বয়ংক্রিয়ভাবে প্রিন্টযোগ্য PDF প্রবেশপত্র তৈরি করে।"
        actions={
          <div className="flex flex-wrap gap-2">
            {settingsData?.settings && settingsData.settings.length > 0 && (
              <Select value={activeSettingId} onChange={(e) => setSelectedSettingId(e.target.value)} className="w-64">
                {settingsData.settings.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.exam.name} — {s.schoolClass.name} ({s.section.name})
                  </option>
                ))}
              </Select>
            )}
            <Button variant="accent" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> নতুন প্রবেশপত্র প্রকাশ
            </Button>
            <Button disabled={!activeSettingId} loading={bulkMutation.isPending} onClick={() => bulkMutation.mutate()}>
              যোগ্যদের একসাথে অনুমোদন
            </Button>
          </div>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : !eligData ? (
          <div className="p-6">
            <EmptyState
              title="কোনো প্রবেশপত্র সেটিংস পাওয়া যায়নি"
              description="প্রথমে 'পরীক্ষা' পেজে একটি পরীক্ষা তৈরি করুন, এরপর এখানে 'নতুন প্রবেশপত্র প্রকাশ' বাটনে ক্লিক করে সময়সীমা সেট করুন।"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/admin/exams">
                    <Button variant="outline">পরীক্ষা তৈরি করতে যান</Button>
                  </Link>
                  <Button variant="primary" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" /> নতুন প্রবেশপত্র প্রকাশ
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">রোল</th>
                  <th className="px-4 py-3">শিক্ষার্থী</th>
                  <th className="px-4 py-3">বকেয়া</th>
                  <th className="px-4 py-3">যোগ্যতা / কারণ</th>
                  <th className="px-4 py-3">কার্ড অবস্থা</th>
                  <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {eligData.rows.map((r: any) => (
                  <tr key={r.studentId} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 tabular-nums font-semibold">{r.rollNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.studentName}</p>
                      <p className="text-xs text-[#525F59] tabular-nums">{r.studentCode}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-semibold text-[#991B1B]">{formatBDT(r.dueAmount)}</td>
                    <td className="px-4 py-3 text-xs">{r.reason}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.admitCard?.status || 'PENDING'} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {!r.eligible && (
                          <Button size="sm" variant="accent" onClick={() => setExcTarget(r)}>
                            <ShieldAlert className="h-3.5 w-3.5" /> ব্যতিক্রম অনুমোদন
                          </Button>
                        )}
                        {r.admitCard?.status === 'APPROVED' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                downloadProtectedFile(
                                  `/admit-cards/${eligData.setting.examId}/download?studentId=${r.studentId}`,
                                  `admit-card-${r.studentCode}.pdf`
                                ).catch((e) => toast.error(e.message))
                              }
                            >
                              <Download className="h-3.5 w-3.5" /> PDF
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => revokeMutation.mutate({ studentId: r.studentId })}>
                              বাতিল
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="নতুন প্রবেশপত্র প্রকাশ / সেটিংস">
        {!examsData?.exams || examsData.exams.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-[#525F59]">
              এখনো কোনো পরীক্ষা তৈরি করা হয়নি। প্রবেশপত্র প্রকাশ করার আগে অবশ্যই একটি পরীক্ষা তৈরি করুন।
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>বন্ধ করুন</Button>
              <Link to="/admin/exams">
                <Button variant="primary">পরীক্ষা পেজে যান</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <Select
              label="পরীক্ষা নির্বাচন করুন *"
              value={settingForm.examId}
              onChange={(e) => {
                const nextExamId = e.target.value;
                const ex = examsData.exams.find((item: any) => item.id === nextExamId);
                const cls = academics?.classes?.find((c: any) => c.id === ex?.classId);
                setSettingForm({
                  ...settingForm,
                  examId: nextExamId,
                  sectionId: cls?.sections?.[0]?.id || '',
                });
              }}
            >
              <option value="">পরীক্ষা বাছাই করুন</option>
              {examsData.exams.map((ex: any) => (
                <option key={ex.id} value={ex.id}>
                  {ex.banglaName || ex.name} — {ex.schoolClass?.banglaName || ex.schoolClass?.name} ({ex.academicYear?.name})
                </option>
              ))}
            </Select>

            <Select
              label="শাখা (Section) *"
              value={settingForm.sectionId}
              disabled={!selectedClass}
              onChange={(e) => setSettingForm({ ...settingForm, sectionId: e.target.value })}
            >
              <option value="">শাখা বাছাই করুন</option>
              {selectedClass?.sections?.map((s: any) => (
                <option key={s.id} value={s.id}>শাখা {s.name}</option>
              ))}
            </Select>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="ডাউনলোড শুরুর তারিখ *"
                type="date"
                value={settingForm.downloadStartAt}
                onChange={(e) => setSettingForm({ ...settingForm, downloadStartAt: e.target.value })}
              />
              <Input
                label="ডাউনলোড শেষ তারিখ *"
                type="date"
                value={settingForm.downloadEndAt}
                onChange={(e) => setSettingForm({ ...settingForm, downloadEndAt: e.target.value })}
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-medium text-[#1B2420]">
              <input
                type="checkbox"
                checked={settingForm.isPublished}
                onChange={(e) => setSettingForm({ ...settingForm, isPublished: e.target.checked })}
              />
              শিক্ষার্থীদের জন্য প্রকাশ করুন (Published)
            </label>

            <label className="flex items-center gap-2 text-sm font-medium text-[#1B2420]">
              <input
                type="checkbox"
                checked={settingForm.blockOnDues}
                onChange={(e) => setSettingForm({ ...settingForm, blockOnDues: e.target.checked })}
              />
              বকেয়া থাকলে ডাউনলোড বন্ধ রাখুন (ব্যতিক্রম অনুমোদন ছাড়া)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>বাতিল</Button>
              <Button loading={createSettingMutation.isPending} onClick={() => createSettingMutation.mutate()}>
                সংরক্ষণ ও প্রকাশ করুন
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(excTarget)} onClose={() => setExcTarget(null)} title="বিশেষ বিবেচনায় প্রবেশপত্র অনুমোদন">
        <p className="mb-3 text-sm text-[#525F59]">
          শিক্ষার্থী: <strong>{excTarget?.studentName}</strong> (বকেয়া: {formatBDT(excTarget?.dueAmount)})
        </p>
        <Textarea label="ব্যতিক্রমের লিখিত কারণ *" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setExcTarget(null)}>বাতিল</Button>
          <Button variant="accent" loading={exceptionMutation.isPending} onClick={() => exceptionMutation.mutate()}>
            অনুমোদন করুন
          </Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// NOTICES, AUDIT LOGS, PROMOTION & SETTINGS
// ---------------------------------------------------------------------------
export function AdminNoticesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', audience: 'ALL', isPinned: false });

  const { data, isLoading } = useQuery({
    queryKey: ['notices'],
    queryFn: () => apiRequest<{ notices: any[] }>('/notices'),
  });

  const createMutation = useMutation({
    mutationFn: () => apiRequest<any>('/notices', { method: 'POST', body: form }),
    onSuccess: (res) => {
      toast.success(res.message);
      setOpen(false);
      setForm({ title: '', body: '', audience: 'ALL', isPinned: false });
      void qc.invalidateQueries({ queryKey: ['notices'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notices/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('নোটিশ মুছে ফেলা হয়েছে।');
      void qc.invalidateQueries({ queryKey: ['notices'] });
    },
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="প্রচার ও ঘোষণা"
        title="নোটিশ বোর্ড"
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> নতুন নোটিশ</Button>}
      />
      <div className="space-y-3">
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : !data?.notices || data.notices.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              title="কোনো নোটিশ প্রকাশিত হয়নি"
              description="নতুন নোটিশ প্রকাশ করতে উপরের '+ নতুন নোটিশ' বাটনে ক্লিক করুন।"
              action={
                <Button onClick={() => setOpen(true)}>
                  <Plus className="h-4 w-4" /> নতুন নোটিশ
                </Button>
              }
            />
          </Card>
        ) : (
          data.notices.map((n: any) => (
            <Card key={n.id} className="flex items-start justify-between gap-4 p-5">
              <div>
                <p className="text-xs text-[#525F59]">{n.audience} · {formatDate(n.publishedAt)}</p>
                <h3 className="mt-1 font-semibold text-[#1B2420]">{n.title}</h3>
                <p className="mt-1 text-sm text-[#525F59]">{n.body}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(n.id)}>
                <Trash2 className="h-4 w-4 text-[#991B1B]" />
              </Button>
            </Card>
          ))
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="নতুন নোটিশ প্রকাশ করুন">
        <div className="space-y-3">
          <Input label="শিরোনাম *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Select label="দর্শক" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="ALL">সকলের জন্য</option>
            <option value="PUBLIC">পাবলিক ওয়েবসাইট</option>
            <option value="TEACHERS">শুধু শিক্ষক</option>
            <option value="STUDENTS">শুধু শিক্ষার্থী</option>
          </Select>
          <Textarea label="বিস্তারিত *" rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({ ...form, isPinned: e.target.checked })} />
            শীর্ষে পিন করে রাখুন
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>বাতিল</Button>
            <Button loading={createMutation.isPending} onClick={() => createMutation.mutate()}>প্রকাশ করুন</Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

export function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'audit-logs'],
    queryFn: () => apiRequest<{ logs: any[] }>('/reports/audit-logs'),
  });

  return (
    <DashboardLayout>
      <PageHeader eyebrow="নিরাপত্তা ও স্বচ্ছতা" title="অডিট লগ" description="গুরুত্বপূর্ণ সকল অ্যাডমিন কার্যক্রমের অপরিবর্তনীয় ইতিহাস।" />
      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">সময়</th>
                  <th className="px-4 py-3">কার্যক্রম</th>
                  <th className="px-4 py-3">সম্পাদনকারী</th>
                  <th className="px-4 py-3">বিবরণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data?.logs?.map((log: any) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 text-xs tabular-nums">{formatDate(log.createdAt)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#144535]">{log.action}</td>
                    <td className="px-4 py-3 text-xs">{log.actorName || 'SYSTEM'}</td>
                    <td className="px-4 py-3 text-xs text-[#525F59]">{log.summary}</td>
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

export function AdminPromotionPage() {
  const [form, setForm] = useState({ fromYearId: '', toYearId: '', fromClassId: '', toClassId: '', toSectionId: '', graduate: false });
  const { data } = useQuery({ queryKey: ['academics', 'overview'], queryFn: () => apiRequest<any>('/academics/overview') });
  const mutation = useMutation({
    mutationFn: () => apiRequest<any>('/academics/promote', { method: 'POST', body: form }),
    onSuccess: (res) => toast.success(res.message),
    onError: (err: Error) => toast.error(err.message),
  });
  const toClass = data?.classes?.find((c: any) => c.id === form.toClassId);

  return (
    <DashboardLayout>
      <PageHeader eyebrow="শিক্ষাবর্ষ সমাপনী" title="প্রোমোশন ও আর্কাইভ" description="পুরনো কোনো ইতিহাস মুছে না ফেলে শিক্ষার্থীদের পরবর্তী শ্রেণিতে উত্তীর্ণ বা গ্র্যাজুয়েট করুন।" />
      <Card className="max-w-xl p-6 space-y-4">
        <Select label="বর্তমান শিক্ষাবর্ষ" value={form.fromYearId} onChange={(e) => setForm({ ...form, fromYearId: e.target.value })}>
          <option value="">নির্বাচন করুন</option>
          {data?.academicYears?.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
        </Select>
        <Select label="বর্তমান শ্রেণি" value={form.fromClassId} onChange={(e) => setForm({ ...form, fromClassId: e.target.value })}>
          <option value="">নির্বাচন করুন</option>
          {data?.classes?.map((c: any) => <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={form.graduate} onChange={(e) => setForm({ ...form, graduate: e.target.checked })} />
          ৮ম শ্রেণি শেষে গ্র্যাজুয়েট / আর্কাইভ হিসেবে চিহ্নিত করুন
        </label>
        {!form.graduate && (
          <>
            <Select label="পরবর্তী শিক্ষাবর্ষ" value={form.toYearId} onChange={(e) => setForm({ ...form, toYearId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {data?.academicYears?.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select>
            <Select label="পরবর্তী শ্রেণি" value={form.toClassId} onChange={(e) => setForm({ ...form, toClassId: e.target.value, toSectionId: '' })}>
              <option value="">নির্বাচন করুন</option>
              {data?.classes?.map((c: any) => <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>)}
            </Select>
            <Select label="পরবর্তী শাখা" value={form.toSectionId} onChange={(e) => setForm({ ...form, toSectionId: e.target.value })}>
              <option value="">নির্বাচন করুন</option>
              {toClass?.sections?.map((s: any) => <option key={s.id} value={s.id}>শাখা {s.name}</option>)}
            </Select>
          </>
        )}
        <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>সম্পন্ন করুন</Button>
      </Card>
    </DashboardLayout>
  );
}

export function AdminSettingsPage() {
  const { refetch: refetchAuth } = useAuth();
  const { data } = useQuery({ queryKey: ['settings'], queryFn: () => apiRequest<{ settings: any }>('/settings') });
  const [form, setForm] = useState<any>({});
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (data?.settings) setForm(data.settings);
  }, [data]);

  const mutation = useMutation({
    mutationFn: () => apiRequest<any>('/settings', { method: 'PUT', body: form }),
    onSuccess: (res) => toast.success(res.message),
    onError: (err: Error) => toast.error(err.message),
  });

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      toast.error('বর্তমান ও নতুন পাসওয়ার্ড দিন।');
      return;
    }
    if (pwForm.newPassword.length < 6) {
      toast.error('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    setSavingPw(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword },
      });
      toast.success(res.message);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await refetchAuth();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <DashboardLayout>
      <PageHeader eyebrow="প্রতিষ্ঠান তথ্য ও নিরাপত্তা" title="স্কুল সেটিংস, বিকাশ নম্বর ও পাসওয়ার্ড" />
      <div className="grid max-w-2xl gap-6">
        <Card className="p-6">
          <h3 className="font-display text-lg font-bold text-[#1B2420]">অ্যাডমিন পাসওয়ার্ড পরিবর্তন করুন</h3>
          <p className="mt-1 text-xs text-[#525F59]">
            নিরাপত্তার জন্য অস্থায়ী পাসওয়ার্ড পরিবর্তন করে নিজের গোপন পাসওয়ার্ড সেট করুন।
          </p>
          <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
            <PasswordInput
              label="বর্তমান পাসওয়ার্ড"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
            <PasswordInput
              label="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
            <PasswordInput
              label="নতুন পাসওয়ার্ড নিশ্চিত করুন"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            />
            <Button type="submit" loading={savingPw}>পাসওয়ার্ড আপডেট করুন</Button>
          </form>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="স্কুলের নাম (ইংরেজি)" value={form.schoolName || ''} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
            <Input label="স্কুলের নাম (বাংলা)" value={form.banglaName || ''} onChange={(e) => setForm({ ...form, banglaName: e.target.value })} />
          </div>
          <Input label="ট্যাগলাইন" value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          <Textarea label="ঠিকানা" rows={2} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="ফোন নম্বর" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input label="অফিস ইমেইল" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <hr className="border-[#E2DDD3]" />
          <h3 className="font-display text-base font-bold text-[#144535]">ম্যানুয়াল বিকাশ পেমেন্ট তথ্য</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="স্কুলের বিকাশ নম্বর" value={form.bkashNumber || ''} onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })} />
            <Input label="অ্যাকাউন্ট ধরন" value={form.bkashAccountType || ''} onChange={(e) => setForm({ ...form, bkashAccountType: e.target.value })} />
          </div>
          <Textarea label="পেমেন্ট নির্দেশনা" rows={3} value={form.bkashInstructions || ''} onChange={(e) => setForm({ ...form, bkashInstructions: e.target.value })} />
          <Textarea label="ভর্তি বিজ্ঞপ্তি" rows={2} value={form.admissionNotice || ''} onChange={(e) => setForm({ ...form, admissionNotice: e.target.value })} />
          <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>সেটিংস সংরক্ষণ করুন</Button>
        </Card>
      </div>
    </DashboardLayout>
  );
}
