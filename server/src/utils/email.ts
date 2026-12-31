import { Resend } from 'resend';
import { env, isResendConfigured } from '../config/env';

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  message: string;
}

function getResendClient(): Resend | null {
  if (!isResendConfigured()) return null;
  return new Resend(env.RESEND_API_KEY);
}

async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const client = getResendClient();
  if (!client || !env.EMAIL_FROM) {
    return {
      sent: false,
      configured: false,
      message:
        'Resend ইমেইল সার্ভিস এখনো কনফিগার করা হয়নি। অ্যাডমিন .env ফাইলে RESEND_API_KEY এবং EMAIL_FROM সেট করুন।',
    };
  }

  try {
    const result = await client.emails.send({
      from: env.EMAIL_FROM,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    if (result.error) {
      return {
        sent: false,
        configured: true,
        message: 'ইমেইল পাঠানো যায়নি। দয়া করে পরে আবার চেষ্টা করুন বা অ্যাডমিনের সাথে যোগাযোগ করুন।',
      };
    }
    return {
      sent: true,
      configured: true,
      message: 'ইমেইল সফলভাবে পাঠানো হয়েছে।',
    };
  } catch {
    return {
      sent: false,
      configured: true,
      message: 'ইমেইল সার্ভারে সংযোগ করা যায়নি।',
    };
  }
}

function wrapHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="bn">
  <body style="margin:0;padding:24px;background:#F7F5F0;font-family:'Segoe UI',Arial,sans-serif;color:#1B2420;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2DDD3;border-radius:8px;overflow:hidden;">
      <div style="background:#144535;color:#FFFFFF;padding:20px 24px;">
        <h1 style="margin:0;font-size:20px;font-weight:700;">${title}</h1>
      </div>
      <div style="padding:24px;line-height:1.6;font-size:15px;">
        ${bodyHtml}
      </div>
      <div style="padding:14px 24px;background:#F7F5F0;border-top:1px solid #E2DDD3;font-size:12px;color:#525F59;">
        এই ইমেইলটি স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে। আপনি এটি অনুরোধ না করে থাকলে নিরাপদে উপেক্ষা করুন।
      </div>
    </div>
  </body>
</html>`;
}

export async function sendVerificationEmail(params: {
  to: string;
  name: string;
  token: string;
  schoolName?: string;
}): Promise<EmailSendResult> {
  const verifyUrl = `${env.APP_URL.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(
    params.token
  )}`;
  const school = params.schoolName || 'সবুজপাতা বিদ্যাপীঠ';
  return sendEmail({
    to: params.to,
    subject: `${school} — ইমেইল যাচাই করুন`,
    html: wrapHtml(
      school,
      `<p>প্রিয় ${params.name},</p>
       <p>আপনার অ্যাকাউন্টের ইমেইল যাচাই করতে নিচের বাটনে ক্লিক করুন। এই লিংকটি ২৪ ঘণ্টার জন্য এবং একবারই ব্যবহারযোগ্য।</p>
       <p style="margin:24px 0;">
         <a href="${verifyUrl}" style="display:inline-block;background:#144535;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:600;">
           ইমেইল যাচাই করুন
         </a>
       </p>
       <p style="font-size:13px;color:#525F59;">বাটন কাজ না করলে ব্রাউজারে এই লিংকটি খুলুন:<br/><span style="word-break:break-all;">${verifyUrl}</span></p>`
    ),
    text: `প্রিয় ${params.name}, আপনার ইমেইল যাচাই করতে এই লিংকে যান (২৪ ঘণ্টা মেয়াদ): ${verifyUrl}`,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  token: string;
  schoolName?: string;
}): Promise<EmailSendResult> {
  const resetUrl = `${env.APP_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(
    params.token
  )}`;
  const school = params.schoolName || 'সবুজপাতা বিদ্যাপীঠ';
  return sendEmail({
    to: params.to,
    subject: `${school} — পাসওয়ার্ড রিসেট লিংক`,
    html: wrapHtml(
      school,
      `<p>প্রিয় ${params.name},</p>
       <p>আপনার অ্যাকাউন্টের পাসওয়ার্ড রিসেট করার অনুরোধ পাওয়া গেছে। নিচের বাটনে ক্লিক করে নতুন পাসওয়ার্ড সেট করুন। লিংকটির মেয়াদ ৩০ মিনিট এবং এটি একবারই ব্যবহার করা যাবে।</p>
       <p style="margin:24px 0;">
         <a href="${resetUrl}" style="display:inline-block;background:#B4690E;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:600;">
           নতুন পাসওয়ার্ড সেট করুন
         </a>
       </p>
       <p style="font-size:13px;color:#525F59;">বাটন কাজ না করলে এই লিংকটি খুলুন:<br/><span style="word-break:break-all;">${resetUrl}</span></p>`
    ),
    text: `প্রিয় ${params.name}, পাসওয়ার্ড রিসেট করতে এই লিংকে যান (৩০ মিনিট মেয়াদ): ${resetUrl}`,
  });
}

export async function sendAdmissionWelcomeEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  tempPassword: string;
  schoolName?: string;
  verificationToken?: string;
}): Promise<EmailSendResult> {
  const loginUrl = `${env.APP_URL.replace(/\/$/, '')}/login`;
  const school = params.schoolName || 'সবুজপাতা বিদ্যাপীঠ';
  const verifySection = params.verificationToken
    ? `<p>ইমেইল যাচাই লিংক: <a href="${env.APP_URL.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(
        params.verificationToken
      )}">যাচাই করুন</a></p>`
    : '';
  return sendEmail({
    to: params.to,
    subject: `${school} — ভর্তি অনুমোদিত হয়েছে`,
    html: wrapHtml(
      school,
      `<p>অভিনন্দন! <strong>${params.studentName}</strong>-এর ভর্তি আবেদন অনুমোদিত হয়েছে।</p>
       <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#F7F5F0;border:1px solid #E2DDD3;">
         <tr><td style="padding:8px 12px;color:#525F59;">শিক্ষার্থী আইডি (ইউজারনেম)</td><td style="padding:8px 12px;font-weight:700;">${params.studentCode}</td></tr>
         <tr><td style="padding:8px 12px;color:#525F59;">অস্থায়ী পাসওয়ার্ড</td><td style="padding:8px 12px;font-weight:700;">${params.tempPassword}</td></tr>
       </table>
       <p>প্রথমবার লগইন করার পর নিরাপত্তার জন্য অবশ্যই পাসওয়ার্ড পরিবর্তন করতে হবে।</p>
       ${verifySection}
       <p style="margin:20px 0;">
         <a href="${loginUrl}" style="display:inline-block;background:#144535;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:600;">
           পোর্টালে লগইন করুন
         </a>
       </p>`
    ),
    text: `${school}-এ ${params.studentName}-এর ভর্তি অনুমোদিত হয়েছে। আইডি: ${params.studentCode}, অস্থায়ী পাসওয়ার্ড: ${params.tempPassword}. লগইন: ${loginUrl}`,
  });
}
