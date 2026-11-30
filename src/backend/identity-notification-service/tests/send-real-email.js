import dotenv from 'dotenv';
dotenv.config({ path: '../../../.env' });

import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { eTicketService } from '../src/services/notification/eticket.service.js';

async function sendRealETicket() {
  console.log('--- Bắt đầu gửi Email Vé Điện Tử (E-Ticket) thật tới ngbao.bmt@gmail.com ---');

  const bookingId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const ticketId = crypto.randomUUID();
  const seatId = crypto.randomUUID();

  const event = {
    eventId: crypto.randomUUID(),
    eventType: 'TicketIssued',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'booking-seat-service',
    sagaId: crypto.randomUUID(),
    correlationId: crypto.randomUUID(),
    causationId: crypto.randomUUID(),
    payload: {
      bookingId,
      userId: crypto.randomUUID(),
      paymentId,
      tickets: [
        {
          ticketId,
          seatId,
          pnrCode: 'VN8899',
          qrCode: `AERO:ETICKET:${bookingId}:VN8899`,
          cabinClass: 'BUSINESS'
        }
      ]
    }
  };

  console.log('1. Đang dựng nội dung E-Ticket (HTML + Text + PDF + QR Code)...');
  const rendered = await eTicketService.render(event, { passengerName: 'Nguyễn Bảo' });

  console.log(`   - HTML length: ${rendered.html.length} chars`);
  console.log(`   - PDF size: ${rendered.pdf.length} bytes`);

  console.log('2. Đang kết nối tới Gmail SMTP Server (smtp.gmail.com:465)...');
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  await transporter.verify();
  console.log('   -> Kết nối & Xác thực SMTP Gmail thành công!');

  console.log('3. Đang gửi email tới ngbao.bmt@gmail.com...');
  const sendResult = await transporter.sendMail({
    from: `"AERO Airlines" <${process.env.SMTP_USER}>`,
    to: 'ngbao.bmt@gmail.com',
    subject: `[AERO Airlines] Vé điện tử của bạn - Mã đặt chỗ: ${bookingId.slice(0, 8).toUpperCase()}`,
    text: rendered.text,
    html: rendered.html,
    attachments: [
      {
        filename: `aero-eticket-${bookingId}.pdf`,
        content: rendered.pdf,
        contentType: 'application/pdf'
      }
    ]
  });

  console.log('================================================================');
  console.log('EMAIL ĐÃ ĐƯỢC GỬI THÀNH CÔNG TỚI HỘP THƯ THẬT!');
  console.log(`- Người nhận: ngbao.bmt@gmail.com`);
  console.log(`- Message ID: ${sendResult.messageId}`);
  console.log(`- Server Response: ${sendResult.response}`);
  console.log(`- Booking ID: ${bookingId}`);
  console.log(`- PNR: VN8899`);
  console.log(`- Cabin Class: BUSINESS`);
  console.log(`- File đính kèm: aero-eticket-${bookingId}.pdf`);
  console.log('================================================================');
}

sendRealETicket().catch((err) => {
  console.error('❌ Gửi email thất bại:', err);
  process.exit(1);
});

