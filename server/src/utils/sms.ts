/**
 * SMS provider abstraction for future versions (v2+).
 * SMS OTP is intentionally not required in version 1.
 */
export interface SmsProvider {
  sendSms(phone: string, message: string): Promise<{ sent: boolean; message: string }>;
}

export const noopSmsProvider: SmsProvider = {
  async sendSms() {
    return {
      sent: false,
      message: 'SMS service is not enabled in version 1.',
    };
  },
};
