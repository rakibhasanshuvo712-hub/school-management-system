import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, X, KeyRound, Ban, UserCheck, Plus } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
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
// ADMISSIONS MANAGEMENT (Student Admissions + Teacher Applications)
// ---------------------------------------------------------------------------
export function AdminAdmissionsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'STUDENTS' | 'TEACHERS'>('STUDENTS');
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [approveTarget, setApproveTarget] = useState<any | null>(null);
  const [sectionId, setSectionId] = useState('');
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [tempCreds, setTempCreds] = useState<{ code: string; password: string; name: string; label?: string } | null>(null);

  // Teacher approval modal state
  const [teacherApproveTarget, setTeacherApproveTarget] = useState<any | null>(null);
  const [teacherCourse, setTeacherCourse] = useState({
    designation: 'Assistant Teacher',
    classId: '',
    sectionId: '',
    subjectId: '',
    isClassTeacher: false,
  });
  const [teacherRejectTarget, setTeacherRejectTarget] = useState<any | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admissions', statusFilter],
    queryFn: () =>
      apiRequest<{ success: true; applications: any[] }>(
        `/admissions${statusFilter ? `?status=${statusFilter}` : ''}`
      ),
    enabled: tab === 'STUDENTS',
  });

  const { data: teacherApps, isLoading: tLoading, isError: tError, refetch: tRefetch } = useQuery({
    queryKey: ['admissions', 'teachers', statusFilter],
    queryFn: () =>
      apiRequest<{ success: true; applications: any[] }>(
        `/admissions/teachers${statusFilter ? `?status=${statusFilter}` : ''}`
      ),
    enabled: tab === 'TEACHERS',
  });

  const { data: academics } = useQuery({
    queryKey: ['academics', 'overview'],
    queryFn: () => apiRequest<{ success: true; classes: any[]; subjects: any[] }>('/academics/overview'),
  });

  const approveMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>(`/admissions/${approveTarget.id}/approve`, {
        method: 'POST',
        body: { sectionId, createFirstMonthInvoice: true },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTempCreds({
        name: res.student.fullName,
        code: res.student.studentCode,
        password: res.temporaryPassword,
        label: 'শিক্ষার্থী আইডি (ইউজারনেম)',
      });
      setApproveTarget(null);
      setSectionId('');
      void qc.invalidateQueries({ queryKey: ['admissions'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>(`/admissions/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setRejectTarget(null);
      setRejectReason('');
      void qc.invalidateQueries({ queryKey: ['admissions'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const approveTeacherMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>(`/admissions/teachers/${teacherApproveTarget.id}/approve`, {
        method: 'POST',
        body: teacherCourse,
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTempCreds({
        name: teacherApproveTarget.fullName,
        code: res.teacher.employeeCode,
        password: res.temporaryPassword,
        label: 'শিক্ষক আইডি (ইউজারনেম)',
      });
      setTeacherApproveTarget(null);
      setTeacherCourse({
        designation: 'Assistant Teacher',
        classId: '',
        sectionId: '',
        subjectId: '',
        isClassTeacher: false,
      });
      void qc.invalidateQueries({ queryKey: ['admissions', 'teachers'] });
      void qc.invalidateQueries({ queryKey: ['users', 'teachers'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectTeacherMutation = useMutation({
    mutationFn: () =>
      apiRequest<any>(`/admissions/teachers/${teacherRejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason },
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTeacherRejectTarget(null);
      setRejectReason('');
      void qc.invalidateQueries({ queryKey: ['admissions', 'teachers'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const targetSections =
    academics?.classes.find((c: any) => c.id === approveTarget?.desiredClassId)?.sections || [];
  const teacherSections =
    academics?.classes.find((c: any) => c.id === teacherCourse.classId)?.sections || [];

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="ভর্তি ও নিয়োগ"
        title={tab === 'STUDENTS' ? 'শিক্ষার্থী ভর্তি আবেদন' : 'শিক্ষক আবেদন অনুমোদন'}
        description={
          tab === 'STUDENTS'
            ? 'আবেদন অনুমোদন করলে একসাথে শিক্ষার্থী অ্যাকাউন্ট, আইডি, রোল, ভর্তি ফি ও প্রথম মাসের ইনভয়েস তৈরি হয়।'
            : 'শিক্ষক আবেদন অনুমোদন করলে শিক্ষক আইডি (TCH-XXX) তৈরি হবে এবং আপনি কোর্স/বিষয় নির্ধারণ করে দিতে পারবেন।'
        }
        actions={
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="PENDING">অপেক্ষমাণ (Pending)</option>
            <option value="APPROVED">অনুমোদিত</option>
            <option value="REJECTED">বাতিল</option>
            <option value="">সকল আবেদন</option>
          </Select>
        }
      />

      <div className="mb-4 flex gap-2">
        <Button
          size="sm"
          variant={tab === 'STUDENTS' ? 'primary' : 'outline'}
          onClick={() => setTab('STUDENTS')}
        >
          শিক্ষার্থী ভর্তি
        </Button>
        <Button
          size="sm"
          variant={tab === 'TEACHERS' ? 'primary' : 'outline'}
          onClick={() => setTab('TEACHERS')}
        >
          শিক্ষক আবেদন
        </Button>
      </div>

      {tab === 'STUDENTS' ? (
        <Card className="overflow-hidden">
          {isLoading ? (
            <TableSkeleton />
          ) : isError ? (
            <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
          ) : !data || data.applications.length === 0 ? (
            <div className="p-6"><EmptyState title="কোনো ভর্তি আবেদন নেই" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                  <tr>
                    <th className="px-4 py-3">শিক্ষার্থী</th>
                    <th className="px-4 py-3">শ্রেণি</th>
                    <th className="px-4 py-3">অভিভাবক ও ফোন</th>
                    <th className="px-4 py-3">তারিখ</th>
                    <th className="px-4 py-3">অবস্থা</th>
                    <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD3]">
                  {data.applications.map((app: any) => (
                    <tr key={app.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1B2420]">{app.studentName}</p>
                        <p className="text-xs text-[#525F59]">{app.banglaName || app.gender}</p>
                      </td>
                      <td className="px-4 py-3">{app.desiredClass.banglaName || app.desiredClass.name}</td>
                      <td className="px-4 py-3">
                        <p className="text-[#1B2420]">{app.guardianName}</p>
                        <p className="text-xs text-[#525F59] tabular-nums">{app.guardianPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#525F59] tabular-nums">
                        {formatDate(app.createdAt)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={app.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {app.status === 'PENDING' && (
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setApproveTarget(app);
                                const secs =
                                  academics?.classes.find((c: any) => c.id === app.desiredClassId)
                                    ?.sections || [];
                                setSectionId(secs[0]?.id || '');
                              }}
                            >
                              <Check className="h-3.5 w-3.5" /> অনুমোদন
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => setRejectTarget(app)}>
                              <X className="h-3.5 w-3.5" /> বাতিল
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {tLoading ? (
            <TableSkeleton />
          ) : tError ? (
            <div className="p-4"><ErrorState onRetry={() => void tRefetch()} /></div>
          ) : !teacherApps || teacherApps.applications.length === 0 ? (
            <div className="p-6"><EmptyState title="কোনো শিক্ষক আবেদন নেই" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                  <tr>
                    <th className="px-4 py-3">আবেদনকারী</th>
                    <th className="px-4 py-3">যোগ্যতা ও অভিজ্ঞতা</th>
                    <th className="px-4 py-3">পছন্দের বিষয়</th>
                    <th className="px-4 py-3">যোগাযোগ</th>
                    <th className="px-4 py-3">অবস্থা</th>
                    <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD3]">
                  {teacherApps.applications.map((app: any) => (
                    <tr key={app.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1B2420]">{app.fullName}</p>
                        <p className="text-xs text-[#525F59]">{app.banglaName || ''}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-[#1B2420]">{app.qualification}</p>
                        <p className="text-[#525F59]">{app.experience || '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">{app.preferredSubjects}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="tabular-nums">{app.phone}</p>
                        <p className="text-[#525F59]">{app.email}</p>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={app.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {app.status === 'PENDING' && (
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => setTeacherApproveTarget(app)}
                            >
                              <Check className="h-3.5 w-3.5" /> অনুমোদন
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setTeacherRejectTarget(app)}
                            >
                              <X className="h-3.5 w-3.5" /> বাতিল
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Student Approve/Reject Modals */}
      <Modal open={Boolean(approveTarget)} onClose={() => setApproveTarget(null)} title="ভর্তি অনুমোদন করুন">
        <p className="mb-4 text-sm text-[#525F59]">
          শিক্ষার্থী: <strong className="text-[#1B2420]">{approveTarget?.studentName}</strong>
        </p>
        <Select label="শাখা নির্বাচন করুন" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          {targetSections.map((s: any) => (
            <option key={s.id} value={s.id}>শাখা {s.name}</option>
          ))}
        </Select>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setApproveTarget(null)}>বাতিল</Button>
          <Button loading={approveMutation.isPending} disabled={!sectionId} onClick={() => approveMutation.mutate()}>
            অনুমোদন সম্পন্ন করুন
          </Button>
        </div>
      </Modal>

      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="আবেদন বাতিল করুন">
        <Textarea
          label="বাতিলের কারণ"
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRejectTarget(null)}>ফিরে যান</Button>
          <Button variant="danger" loading={rejectMutation.isPending} onClick={() => rejectMutation.mutate()}>
            বাতিল নিশ্চিত করুন
          </Button>
        </div>
      </Modal>

      {/* Teacher Approve/Reject Modals */}
      <Modal open={Boolean(teacherApproveTarget)} onClose={() => setTeacherApproveTarget(null)} title="শিক্ষক আবেদন অনুমোদন ও কোর্স নির্ধারণ">
        <div className="space-y-3">
          <p className="text-sm text-[#525F59]">
            আবেদনকারী: <strong className="text-[#1B2420]">{teacherApproveTarget?.fullName}</strong> ({teacherApproveTarget?.preferredSubjects})
          </p>
          <Input
            label="পদবি"
            value={teacherCourse.designation}
            onChange={(e) => setTeacherCourse({ ...teacherCourse, designation: e.target.value })}
          />
          <p className="pt-1 text-xs font-semibold text-[#144535]">ঐচ্ছিক: এখনই প্রথম কোর্স/বিষয় নির্ধারণ করুন</p>
          <Select
            label="শ্রেণি"
            value={teacherCourse.classId}
            onChange={(e) => setTeacherCourse({ ...teacherCourse, classId: e.target.value, sectionId: '' })}
          >
            <option value="">পরে নির্ধারণ করব</option>
            {academics?.classes?.map((c: any) => (
              <option key={c.id} value={c.id}>{c.banglaName || c.name}</option>
            ))}
          </Select>
          {teacherCourse.classId && (
            <>
              <Select
                label="শাখা"
                value={teacherCourse.sectionId}
                onChange={(e) => setTeacherCourse({ ...teacherCourse, sectionId: e.target.value })}
              >
                <option value="">নির্বাচন করুন</option>
                {teacherSections.map((s: any) => (
                  <option key={s.id} value={s.id}>শাখা {s.name}</option>
                ))}
              </Select>
              <Select
                label="বিষয়"
                value={teacherCourse.subjectId}
                onChange={(e) => setTeacherCourse({ ...teacherCourse, subjectId: e.target.value })}
              >
                <option value="">নির্বাচন করুন</option>
                {academics?.subjects?.map((s: any) => (
                  <option key={s.id} value={s.id}>{s.banglaName || s.name}</option>
                ))}
              </Select>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTeacherApproveTarget(null)}>বাতিল</Button>
            <Button loading={approveTeacherMutation.isPending} onClick={() => approveTeacherMutation.mutate()}>
              অনুমোদন করুন
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(teacherRejectTarget)} onClose={() => setTeacherRejectTarget(null)} title="শিক্ষক আবেদন বাতিল করুন">
        <Textarea
          label="বাতিলের কারণ"
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setTeacherRejectTarget(null)}>ফিরে যান</Button>
          <Button variant="danger" loading={rejectTeacherMutation.isPending} onClick={() => rejectTeacherMutation.mutate()}>
            বাতিল নিশ্চিত করুন
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(tempCreds)}
        onClose={() => setTempCreds(null)}
        title="অস্থায়ী লগইন তথ্য (শুধুমাত্র একবার দেখানো হচ্ছে)"
      >
        <div className="space-y-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm">
          <p><strong>নাম:</strong> {tempCreds?.name}</p>
          <p><strong>{tempCreds?.label || 'আইডি (ইউজারনেম)'}:</strong> <code className="font-mono font-bold">{tempCreds?.code}</code></p>
          <p><strong>অস্থায়ী পাসওয়ার্ড:</strong> <code className="font-mono font-bold">{tempCreds?.password}</code></p>
        </div>
        <p className="mt-3 text-xs text-[#525F59]">
          প্রথমবার লগইনের পর নিরাপত্তার জন্য অবশ্যই পাসওয়ার্ড পরিবর্তন করতে হবে।
        </p>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setTempCreds(null)}>বুঝেছি</Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// STUDENTS MANAGEMENT
// ---------------------------------------------------------------------------
export function AdminStudentsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [tempReset, setTempReset] = useState<{ username: string; password: string } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users', 'students', search],
    queryFn: () =>
      apiRequest<{ success: true; students: any[] }>(
        `/users/students${search ? `?search=${encodeURIComponent(search)}` : ''}`
      ),
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: string }) =>
      apiRequest(`/users/${userId}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: (res: any) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: ['users', 'students'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const resetMutation = useMutation({
    mutationFn: (userId: string) =>
      apiRequest<{ username: string; temporaryPassword: string; message: string }>(
        `/users/${userId}/manual-reset-password`,
        { method: 'POST' }
      ),
    onSuccess: (res) => {
      toast.success(res.message);
      setTempReset({ username: res.username, password: res.temporaryPassword });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="শিক্ষার্থী খাতা"
        title="সকল শিক্ষার্থী"
        description="নাম, আইডি বা অভিভাবকের মোবাইল নম্বর দিয়ে খুঁজুন।"
        actions={
          <Input
            placeholder="খুঁজুন (নাম / STU-2026...)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        }
      />
      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
        ) : !data || data.students.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো শিক্ষার্থী পাওয়া যায়নি" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">আইডি ও নাম</th>
                  <th className="px-4 py-3">শ্রেণি / রোল</th>
                  <th className="px-4 py-3">অভিভাবক</th>
                  <th className="px-4 py-3">অবস্থা</th>
                  <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.students.map((st: any) => {
                  const enr = st.enrollments?.[0];
                  return (
                    <tr key={st.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1B2420]">{st.fullName}</p>
                        <p className="text-xs text-[#525F59] tabular-nums">{st.studentCode}</p>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {enr ? `${enr.schoolClass.banglaName || enr.schoolClass.name} (${enr.section.name}) · রোল ${enr.rollNumber}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <p>{st.guardianName}</p>
                        <p className="text-xs text-[#525F59] tabular-nums">{st.guardianPhone}</p>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={st.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => resetMutation.mutate(st.user.id)} title="পাসওয়ার্ড রিসেট">
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                          {st.status === 'ACTIVE' ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => statusMutation.mutate({ userId: st.user.id, status: 'BANNED' })}
                              title="স্থগিত করুন"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => statusMutation.mutate({ userId: st.user.id, status: 'ACTIVE' })}
                              title="সক্রিয় করুন"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                            </Button>
                          )}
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

      <Modal open={Boolean(tempReset)} onClose={() => setTempReset(null)} title="নতুন অস্থায়ী পাসওয়ার্ড">
        <div className="space-y-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm">
          <p><strong>ইউজারনেম:</strong> <code className="font-mono font-bold">{tempReset?.username}</code></p>
          <p><strong>অস্থায়ী পাসওয়ার্ড:</strong> <code className="font-mono font-bold">{tempReset?.password}</code></p>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => setTempReset(null)}>ঠিক আছে</Button></div>
      </Modal>
    </DashboardLayout>
  );
}

// ---------------------------------------------------------------------------
// TEACHERS MANAGEMENT
// ---------------------------------------------------------------------------
export function AdminTeachersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', designation: '' });
  const [tempCreds, setTempCreds] = useState<{ code: string; password: string } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users', 'teachers'],
    queryFn: () => apiRequest<{ success: true; teachers: any[] }>('/users/teachers'),
  });

  const createMutation = useMutation({
    mutationFn: () => apiRequest<any>('/users/teachers', { method: 'POST', body: form }),
    onSuccess: (res) => {
      toast.success(res.message);
      setOpen(false);
      setForm({ name: '', email: '', phone: '', designation: '' });
      setTempCreds({ code: res.teacher.employeeCode, password: res.temporaryPassword });
      void qc.invalidateQueries({ queryKey: ['users', 'teachers'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <DashboardLayout>
      <PageHeader
        eyebrow="শিক্ষকবৃন্দ"
        title="শিক্ষক ব্যবস্থাপনা"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> নতুন শিক্ষক
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetch()} /></div>
        ) : !data || data.teachers.length === 0 ? (
          <div className="p-6"><EmptyState title="কোনো শিক্ষক যুক্ত নেই" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD3] bg-[#FAF9F6] text-xs font-semibold text-[#525F59]">
                <tr>
                  <th className="px-4 py-3">আইডি ও নাম</th>
                  <th className="px-4 py-3">যোগাযোগ</th>
                  <th className="px-4 py-3">নির্ধারিত শ্রেণি/বিষয়</th>
                  <th className="px-4 py-3">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3]">
                {data.teachers.map((t: any) => (
                  <tr key={t.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B2420]">{t.user.name}</p>
                      <p className="text-xs text-[#525F59] tabular-nums">{t.employeeCode} · {t.designation}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="tabular-nums">{t.phone}</p>
                      <p className="text-[#525F59]">{t.user.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#525F59]">
                      {t.assignments.length === 0
                        ? 'এখনো দায়িত্ব দেওয়া হয়নি'
                        : t.assignments.map((a: any) => `${a.schoolClass.name}(${a.section.name})-${a.subject.name}`).join(', ')}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="নতুন শিক্ষক যুক্ত করুন">
        <div className="space-y-3">
          <Input label="নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="ইমেইল *" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="মোবাইল নম্বর *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="পদবি" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>বাতিল</Button>
            <Button loading={createMutation.isPending} onClick={() => createMutation.mutate()}>সংরক্ষণ করুন</Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(tempCreds)} onClose={() => setTempCreds(null)} title="শিক্ষকের অস্থায়ী লগইন তথ্য">
        <div className="space-y-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm">
          <p><strong>শিক্ষক আইডি:</strong> <code className="font-mono font-bold">{tempCreds?.code}</code></p>
          <p><strong>অস্থায়ী পাসওয়ার্ড:</strong> <code className="font-mono font-bold">{tempCreds?.password}</code></p>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => setTempCreds(null)}>বুঝেছি</Button></div>
      </Modal>
    </DashboardLayout>
  );
}
