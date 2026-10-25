import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { readFile } from 'node:fs/promises';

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
  ['Ticket ID', ticket.ticketId],
  ['PNR', ticket.pnrCode],
  ...(ticket.cabinClass ? [['Cabin class', ticket.cabinClass]] : []),
  ['Seat reference', ticket.seatId]
];

const formatIssuedAt = (occurredAt) => new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC'
}).format(new Date(occurredAt)) + ' UTC';

const renderPdf = async (event, qrImages) => new Promise((resolve, reject) => {
  const document = new PDFDocument({ autoFirstPage: false, size: 'A4', margin: 48 });
  const chunks = [];
  document.on('data', (chunk) => chunks.push(chunk));
  document.on('error', reject);
  document.on('end', () => resolve(Buffer.concat(chunks)));

  event.payload.tickets.forEach((ticket, index) => {
    document.addPage();
    document.fontSize(24).fillColor('#155eef').text('AERO E-TICKET');
    document.moveDown(0.75);
    document.fontSize(11).fillColor('#172033');
    document.font('Helvetica-Bold').text('Booking ID: ', { continued: true });
    document.font('Helvetica').text(event.payload.bookingId);
    document.font('Helvetica-Bold').text('Payment ID: ', { continued: true });
    document.font('Helvetica').text(event.payload.paymentId);
    document.font('Helvetica-Bold').text('Issued at: ', { continued: true });
    document.font('Helvetica').text(formatIssuedAt(event.occurredAt));
    for (const [label, value] of ticketLines(event, ticket)) {
      document.font('Helvetica-Bold').text(`${label}: `, { continued: true });
      document.font('Helvetica').text(String(value));
    }
    document.moveDown();
    document.image(qrImages[index], { fit: [180, 180], align: 'center' });
    document.moveDown(0.5);
    document.fontSize(9).fillColor('#586174').text('Present this QR code when requested.', { align: 'center' });
  });
  document.end();
});

export class ETicketService {
  async render(event) {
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
      const rows = ticketLines(event, ticket)
        .map(([label, value]) => `<tr><th style="text-align:left;padding:4px 12px 4px 0">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
        .join('');
      return `<section style="border:1px solid #d7dce5;border-radius:12px;padding:20px;margin:16px 0">
  <div style="margin-bottom:14px;color:#155eef;font-size:13px;font-weight:bold;letter-spacing:1px">TICKET ${index + 1} OF ${event.payload.tickets.length}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:20px">${rows}</table>
  <div style="margin-top:18px;padding-top:18px;border-top:1px dashed #c7cfdb;text-align:center">
    <img src="data:image/png;base64,${qrImages[index].toString('base64')}" alt="QR code for ticket ${escapeHtml(ticket.ticketId)}" width="180" height="180" style="display:inline-block">
    <div style="margin-top:8px;color:#667085;font-size:12px">Scan this code for ticket verification</div>
  </div>
</section>`;
    }).join('');

    const replacements = {
      '{{BOOKING_ID}}': escapeHtml(event.payload.bookingId),
      '{{PAYMENT_ID}}': escapeHtml(event.payload.paymentId),
      '{{ISSUED_AT}}': escapeHtml(formatIssuedAt(event.occurredAt)),
      '{{TICKET_COUNT}}': escapeHtml(event.payload.tickets.length),
      '{{TICKETS}}': ticketsHtml
    };
    const html = Object.entries(replacements).reduce(
      (content, [placeholder, value]) => content.replaceAll(placeholder, value),
      template
    );
    const text = [
      'Your AERO e-ticket',
      `Booking ID: ${event.payload.bookingId}`,
      `Payment ID: ${event.payload.paymentId}`,
      `Issued at: ${formatIssuedAt(event.occurredAt)}`,
      `Number of tickets: ${event.payload.tickets.length}`,
      ...event.payload.tickets.flatMap((ticket, index) => [
        `Ticket ${index + 1} of ${event.payload.tickets.length}`,
        ...ticketLines(event, ticket).map(([label, value]) => `${label}: ${value}`)
      ]),
      'Keep the attached PDF and present the QR code when requested. Do not share the QR code publicly.'
    ].join('\n');
    const pdf = await renderPdf(event, qrImages);

    return { html, text, pdf };
  }
}

export const eTicketService = new ETicketService();
export default eTicketService;
