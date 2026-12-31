export function formatBDT(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `৳${num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: 'অপেক্ষমাণ',
    APPROVED: 'অনুমোদিত',
    REJECTED: 'বাতিল',
    ACTIVE: 'সক্রিয়',
    INACTIVE: 'নিষ্ক্রিয়',
    BANNED: 'স্থগিত (Banned)',
    GRADUATED: 'উত্তীর্ণ',
    LEFT: 'চলে গেছে',
    ARCHIVED: 'আর্কাইভড',
    UNPAID: 'বকেয়া',
    PARTIALLY_PAID: 'আংশিক পরিশোধিত',
    PAID: 'পরিশোধিত',
    OVERDUE: 'মেয়াদোত্তীর্ণ',
    CANCELLED: 'বাতিল',
    DRAFT: 'খসড়া',
    LOCKED: 'লকড',
    PUBLISHED: 'প্রকাশিত',
    REVOKED: 'বাতিল (Revoked)',
  };
  return map[status] || status;
}

export function statusVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (['APPROVED', 'ACTIVE', 'PAID', 'PUBLISHED', 'GRADUATED'].includes(status)) return 'success';
  if (['PENDING', 'PARTIALLY_PAID', 'DRAFT', 'LOCKED'].includes(status)) return 'warning';
  if (['REJECTED', 'BANNED', 'UNPAID', 'OVERDUE', 'REVOKED'].includes(status)) return 'danger';
  return 'neutral';
}

export function roleHomePath(role: 'ADMIN' | 'TEACHER' | 'STUDENT'): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'TEACHER') return '/teacher';
  return '/student';
}
