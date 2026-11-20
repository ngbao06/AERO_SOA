import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const REGULAR_FONT_CANDIDATES = [
  process.env.ETICKET_FONT_REGULAR,
  '/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  'C:\\Windows\\Fonts\\arial.ttf',
  'C:\\Windows\\Fonts\\tahoma.ttf'
].filter(Boolean);

const BOLD_FONT_CANDIDATES = [
  process.env.ETICKET_FONT_BOLD,
  '/usr/share/fonts/ttf-dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  'C:\\Windows\\Fonts\\arialbd.ttf',
  'C:\\Windows\\Fonts\\tahomabd.ttf'
].filter(Boolean);

export const resolveUnicodeFontPair = () => {
  const regular = REGULAR_FONT_CANDIDATES.find((candidate) => existsSync(candidate)) || null;
  const bold = BOLD_FONT_CANDIDATES.find((candidate) => existsSync(candidate)) || regular;
  return { regular, bold };
};

const templateUrl = new URL('../../templates/e-ticket.html', import.meta.url);
let templatePromise;

const loadTemplate = () => {
  templatePromise ||= readFile(templateUrl, 'utf8').catch((error) => {
    templatePromise = undefined;
    throw error;
  });
  return templatePromise;
};

export const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const ticketLines = (event, ticket) => [
  ['Mã vé (Ticket ID)', ticket.ticketId],
  ['Mã đặt chỗ (PNR)', ticket.pnrCode],
  ...(ticket.cabinClass ? [['Hạng vé', ticket.cabinClass === 'BUSINESS' ? 'Thương gia (Business)' : 'Phổ thông (Economy)']] : []),
  ['Mã ghế (Seat Ref)', ticket.seatId]
];

const formatIssuedAt = (occurredAt) => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh'
}).format(new Date(occurredAt)) + ' (Giờ VN)';

const renderPdf = async (event, qrImages, passengerName = null) => new Promise((resolve, reject) => {
  const document = new PDFDocument({ autoFirstPage: false, size: 'A4', margin: 48 });
  const chunks = [];
  document.on('data', (chunk) => chunks.push(chunk));
  document.on('error', reject);
  document.on('end', () => resolve(Buffer.concat(chunks)));

  const { regular, bold } = resolveUnicodeFontPair();
  let regularFont = 'Helvetica';
  let boldFont = 'Helvetica-Bold';
  if (regular) {
    document.registerFont('AeroUnicode', regular);
    document.registerFont('AeroUnicodeBold', bold || regular);
    regularFont = 'AeroUnicode';
    boldFont = 'AeroUnicodeBold';
  }

  event.payload.tickets.forEach((ticket, index) => {
    document.addPage();
    document.font(boldFont).fontSize(24).fillColor('#155eef').text('AERO AIRLINES');
    document.font(boldFont).fontSize(16).fillColor('#0f172a').text('VÉ ĐIỆN TỬ & XÁC NHẬN HÀNH TRÌNH (E-TICKET)');
    document.moveDown(0.75);
    document.fontSize(11).fillColor('#172033');
    if (passengerName) {
      document.font(boldFont).text('Hành khách (Passenger): ', { continued: true });
      document.font(regularFont).text(String(passengerName));
    }
    document.font(boldFont).text('Mã đặt chỗ (Booking ID): ', { continued: true });
    document.font(regularFont).text(event.payload.bookingId);
    document.font(boldFont).text('Mã thanh toán (Payment ID): ', { continued: true });
    document.font(regularFont).text(event.payload.paymentId);
    document.font(boldFont).text('Ngày phát hành (Issued at): ', { continued: true });
    document.font(regularFont).text(formatIssuedAt(event.occurredAt));
    for (const [label, value] of ticketLines(event, ticket)) {
      document.font(boldFont).text(`${label}: `, { continued: true });
      document.font(regularFont).text(String(value));
    }
    document.moveDown();
    document.image(qrImages[index], { fit: [180, 180], align: 'center' });
    document.moveDown(0.5);
    document.font(regularFont).fontSize(9).fillColor('#586174').text('Vui lòng xuất trình mã QR này khi làm thủ tục tại quầy hoặc cửa khởi hành.', { align: 'center' });
  });
  document.end();
});

export class ETicketService {
  async render(event, { passengerName = null } = {}) {
    const template = await loadTemplate();
    if (!template.includes('{{TICKETS}}')) throw new Error('E-ticket template is missing {{TICKETS}}');
    const qrImages = await Promise.all(event.payload.tickets.map((ticket) =>
      QRCode.toBuffer(ticket.qrCode, {
        type: 'png',
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 180
      })
    ));

    const ticketsHtml = event.payload.tickets.map((ticket, index) => {
      const isBusiness = ticket.cabinClass === 'BUSINESS';
      const cabinBadge = isBusiness
        ? '<span style="display:inline-block;padding:3px 10px;background-color:#fef3c7;border:1px solid #fde68a;border-radius:12px;font-size:11px;font-weight:700;color:#92400e">★ HẠNG THƯƠNG GIA (BUSINESS)</span>'
        : '<span style="display:inline-block;padding:3px 10px;background-color:#e0f2fe;border:1px solid #bae6fd;border-radius:12px;font-size:11px;font-weight:700;color:#0369a1">HẠNG PHỔ THÔNG (ECONOMY)</span>';

      return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbd5e1;border-radius:14px;background-color:#ffffff;margin-bottom:18px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.03)">
  <tr>
    <td colspan="2" style="background:#f8fafc;padding:12px 20px;border-bottom:1px solid #e2e8f0">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="font-size:12px;font-weight:800;letter-spacing:1px;color:#155eef;text-transform:uppercase">
            VÉ HÀNH KHÁCH ${index + 1} / ${event.payload.tickets.length}
          </td>
          <td align="right">
            ${cabinBadge}
          </td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td valign="top" style="padding:20px;border-right:1px dashed #cbd5e1">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding-bottom:12px">
            <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">MÃ ĐẶT CHỖ (PNR)</div>
            <div style="font-size:22px;font-weight:800;letter-spacing:2px;color:#155eef;font-family:monospace;margin-top:2px">${escapeHtml(ticket.pnrCode)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:12px">
            <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">MÃ VÉ ĐIỆN TỬ (TICKET ID)</div>
            <div style="font-size:13px;font-weight:600;color:#0f172a;font-family:monospace;margin-top:2px;word-break:break-all">${escapeHtml(ticket.ticketId)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:4px">
            <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">MÃ ĐỊNH DANH GHẾ (SEAT REFERENCE)</div>
            <div style="font-size:13px;font-weight:600;color:#334155;font-family:monospace;margin-top:2px;word-break:break-all">${escapeHtml(ticket.seatId)}</div>
          </td>
        </tr>
      </table>
    </td>
    <td width="180" align="center" valign="middle" style="padding:16px;background-color:#fafafa">
      <img src="data:image/png;base64,${qrImages[index].toString('base64')}" alt="Mã QR vé ${escapeHtml(ticket.ticketId)}" width="140" height="140" style="display:block;border-radius:8px;border:1px solid #e2e8f0;background:#ffffff;padding:4px">
      <div style="margin-top:8px;font-size:11px;font-weight:600;color:#64748b;text-align:center">Quét mã làm thủ tục</div>
    </td>
  </tr>
</table>`;
    }).join('');

    const replacements = {
      '{{BOOKING_ID}}': escapeHtml(event.payload.bookingId),
      '{{PAYMENT_ID}}': escapeHtml(event.payload.paymentId),
      '{{ISSUED_AT}}': escapeHtml(formatIssuedAt(event.occurredAt)),
      '{{TICKET_COUNT}}': escapeHtml(event.payload.tickets.length),
      '{{PASSENGER_NAME}}': escapeHtml(passengerName || 'Quý khách'),
      '{{TICKETS}}': ticketsHtml
    };
    const html = Object.entries(replacements).reduce(
      (content, [placeholder, value]) => content.replaceAll(placeholder, value),
      template
    );
    const text = [
      'VÉ ĐIỆN TỬ VÀ XÁC NHẬN HÀNH TRÌNH - AERO AIRLINES',
      passengerName ? `Passenger: ${passengerName}` : null,
      `Booking ID: ${event.payload.bookingId}`,
      `Payment ID: ${event.payload.paymentId}`,
      `Issued at: ${formatIssuedAt(event.occurredAt)}`,
      `Number of tickets: ${event.payload.tickets.length}`,
      ...event.payload.tickets.flatMap((ticket, index) => [
        `Ticket ${index + 1} of ${event.payload.tickets.length}`,
        `Ticket ID: ${ticket.ticketId}`,
        `PNR: ${ticket.pnrCode}`,
        ticket.cabinClass ? `Cabin class: ${ticket.cabinClass}` : null,
        `Seat reference: ${ticket.seatId}`
      ].filter(Boolean)),
      'Quý khách vui lòng xuất trình mã QR hoặc file PDF đính kèm khi làm thủ tục tại sân bay.'
    ].filter(Boolean).join('\n');
    const pdf = await renderPdf(event, qrImages, passengerName);

    return { html, text, pdf };
  }
}

export const eTicketService = new ETicketService();
export default eTicketService;
