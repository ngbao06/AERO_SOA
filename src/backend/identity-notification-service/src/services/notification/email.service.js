import env from '../../config/env.js';
import { sendMail } from '../../config/mailer.js';
import { eTicketService } from './eticket.service.js';

const escapeHtml = (value) => String(value || '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

export class EmailService {
  constructor(mailer = sendMail, verificationUrl = env.EMAIL_VERIFICATION_URL, ticketRenderer = eTicketService) {
    this.mailer = mailer;
    this.verificationUrl = verificationUrl;
    this.ticketRenderer = ticketRenderer;
  }

  buildVerificationUrl(token) {
    if (!this.verificationUrl) throw new Error('EMAIL_VERIFICATION_URL is not configured');
    const url = new URL(this.verificationUrl);
    url.searchParams.set('token', token);
    return url.toString();
  }

  async sendAccountActivation({ to, fullName, token }) {
    const verificationUrl = this.buildVerificationUrl(token);
    const safeName = escapeHtml(fullName || 'Passenger');
    const safeUrl = escapeHtml(verificationUrl);
    const result = await this.mailer({
      to,
      subject: 'Activate your AERO account',
      text: `Hello ${fullName || 'Passenger'}, activate your AERO account: ${verificationUrl}`,
      html: `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#172033">
  <h1>Welcome to AERO</h1>
  <p>Hello ${safeName},</p>
  <p>Please activate your account within 24 hours.</p>
  <p><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#155eef;color:#fff;text-decoration:none;border-radius:6px">Activate account</a></p>
  <p>If you did not create this account, you can ignore this email.</p>
</body></html>`
    });

    return {
      messageId: result?.messageId || null,
      response: result?.response || null
    };
  }

  async sendETicket({ to, event, fullName }) {
    const rendered = await this.ticketRenderer.render(event, { passengerName: fullName });
    const result = await this.mailer({
      to,
      subject: `Your AERO e-ticket - ${event.payload.bookingId}`,
      text: rendered.text,
      html: rendered.html,
      attachments: [{
        filename: `aero-eticket-${event.payload.bookingId}.pdf`,
        content: rendered.pdf,
        contentType: 'application/pdf'
      }]
    });
    return {
      messageId: result?.messageId || null,
      response: result?.response || null
    };
  }

  async sendCampaign({ to, fullName, title, body }) {
    const safeName = escapeHtml(fullName || 'Passenger');
    const safeTitle = escapeHtml(title || 'AERO notification');
    const safeBody = escapeHtml(body || '').replaceAll('\n', '<br>');
    const result = await this.mailer({
      to,
      subject: title || 'AERO notification',
      text: `Hello ${fullName || 'Passenger'},\n\n${body || ''}`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033"><h1>${safeTitle}</h1><p>Hello ${safeName},</p><p>${safeBody}</p></body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }

  async sendPaymentOtp({ to, fullName, otp, paymentId, expiresInMinutes = 5 }) {
    const result = await this.mailer({
      to,
      subject: 'Confirm your AERO payment',
      text: `Hello ${fullName || 'Passenger'}, your payment confirmation code is ${otp}. It expires in ${expiresInMinutes} minutes.`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033"><h1>Payment confirmation</h1><p>Hello ${escapeHtml(fullName || 'Passenger')},</p><p>Your confirmation code is <strong style="font-size:24px;letter-spacing:4px">${escapeHtml(otp)}</strong>.</p><p>This code expires in ${expiresInMinutes} minutes.</p><p>Payment reference: ${escapeHtml(paymentId)}</p></body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }

  async sendEmailChangeOtp({ to, fullName, otp, expiresInMinutes = 5 }) {
    const safeName = escapeHtml(fullName || 'Passenger');
    const safeOtp = escapeHtml(otp);
    const result = await this.mailer({
      to,
      subject: 'Confirm your AERO email change',
      text: `Hello ${fullName || 'Passenger'}, your email change verification code is ${otp}. It expires in ${expiresInMinutes} minutes.`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033"><h1>Email change verification</h1><p>Hello ${safeName},</p><p>Your verification code is <strong style="font-size:24px;letter-spacing:4px">${safeOtp}</strong>.</p><p>This code expires in ${expiresInMinutes} minutes.</p><p>If you did not request an email change, you can ignore this email.</p></body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }

  async sendPaymentFailedNotice({ to, fullName, bookingId, paymentId, code, reason }) {
    const safeName = escapeHtml(fullName || 'Passenger');
    const safeBooking = escapeHtml(bookingId);
    const safePayment = escapeHtml(paymentId);
    const safeCode = escapeHtml(code);
    const safeReason = escapeHtml(reason);
    const result = await this.mailer({
      to,
      subject: `AERO Payment Failed - Booking ${bookingId}`,
      text: `Hello ${fullName || 'Passenger'}, payment ${paymentId} for booking ${bookingId} failed (${code}): ${reason}.`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033"><h1>Payment Failed</h1><p>Hello ${safeName},</p><p>Your payment <strong>${safePayment}</strong> for booking <strong>${safeBooking}</strong> could not be completed.</p><p>Code: ${safeCode}<br>Reason: ${safeReason}</p><p>Your seat lock has been released cleanly. Please create a new booking if you wish to retry.</p></body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }

  async sendFlightStatusNotice({ to, fullName, flightId, oldStatus, newStatus, estimatedDepartureTime, reason }) {
    const safeName = escapeHtml(fullName || 'Passenger');
    const safeFlight = escapeHtml(flightId);
    const safeOld = escapeHtml(oldStatus || 'SCHEDULED');
    const safeNew = escapeHtml(newStatus);
    const safeReason = escapeHtml(reason || '');
    const safeEst = escapeHtml(estimatedDepartureTime || '');
    const result = await this.mailer({
      to,
      subject: `AERO Flight Update - ${flightId} (${newStatus})`,
      text: `Hello ${fullName || 'Passenger'}, flight ${flightId} status changed from ${oldStatus || 'SCHEDULED'} to ${newStatus}.${reason ? ` Reason: ${reason}` : ''}`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033"><h1>Flight Status Update</h1><p>Hello ${safeName},</p><p>Flight <strong>${safeFlight}</strong> status changed from <strong>${safeOld}</strong> to <strong>${safeNew}</strong>.</p>${safeEst ? `<p>Estimated departure: ${safeEst}</p>` : ''}${safeReason ? `<p>Note: ${safeReason}</p>` : ''}</body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }

  async sendVoucherAssigned({ to, fullName, code, discountType, discountValue, expiresAt }) {
    const safeName = escapeHtml(fullName || 'Quý khách');
    const safeCode = escapeHtml(code);
    const formattedDiscount = discountType === 'PERCENT'
      ? `Giảm ${Number(discountValue)}%`
      : `Giảm ${Number(discountValue).toLocaleString('vi-VN')} ₫`;
    const formattedExpiry = expiresAt
      ? new Date(expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
      : '';
    const result = await this.mailer({
      to,
      subject: `Bạn nhận được mã ưu đãi AERO: ${code}`,
      text: `Xin chào ${fullName || 'Quý khách'},\n\nBạn vừa được tặng mã giảm giá ${code} (${formattedDiscount}).${formattedExpiry ? ` Hạn sử dụng: ${formattedExpiry}.` : ''}\nHãy sử dụng mã này khi đặt vé trên AERO.`,
      html: `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#172033;line-height:1.6">
  <div style="max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px">
    <h2 style="color:#07509e;margin-top:0">Quà tặng mã ưu đãi từ AERO</h2>
    <p>Xin chào <strong>${safeName}</strong>,</p>
    <p>Tài khoản của bạn vừa được gán một mã giảm giá mới:</p>
    <div style="background:#ebf7ff;border:1px dashed #0194f3;border-radius:10px;padding:16px;text-align:center;margin:16px 0">
      <div style="font-size:22px;font-weight:800;letter-spacing:2px;color:#07509e">${safeCode}</div>
      <div style="font-size:15px;font-weight:700;color:#ff5e1f;margin-top:6px">${escapeHtml(formattedDiscount)}</div>
      ${formattedExpiry ? `<div style="font-size:12.5px;color:#64748b;margin-top:4px">Hạn sử dụng: ${escapeHtml(formattedExpiry)}</div>` : ''}
    </div>
    <p>Hãy áp dụng mã này ở bước thanh toán khi đặt chuyến bay tiếp theo cùng AERO.</p>
  </div>
</body></html>`
    });
    return { messageId: result?.messageId || null, response: result?.response || null };
  }
}

export const emailService = new EmailService();
export default emailService;
