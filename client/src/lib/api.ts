export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiRequest<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
    body: isFormData
      ? (options.body as FormData)
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      data?.message ||
        (contentType.includes('text/html')
          ? 'ব্যাকএন্ড সার্ভার এখনো সংযুক্ত হয়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।'
          : 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'),
      res.status,
      data?.code || 'REQUEST_FAILED',
      data?.details
    );
  }

  // Catch SPA index.html fallback when API route is not backed by a live Express server
  if (data === null && contentType.includes('text/html')) {
    throw new ApiError(
      'ব্যাকএন্ড সার্ভার এখনো সংযুক্ত হয়নি। লাইভ ডাটাবেজ সংযোগ করলে এই সুবিধাটি কাজ করবে।',
      503,
      'BACKEND_UNAVAILABLE'
    );
  }

  return data as T;
}

export async function downloadProtectedFile(path: string, fallbackFilename: string): Promise<void> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const err = contentType.includes('application/json') ? await res.json() : null;
    throw new ApiError(
      err?.message || 'ফাইলটি ডাউনলোড করা যায়নি।',
      res.status,
      err?.code || 'DOWNLOAD_FAILED'
    );
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
