import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { Response } from 'express';
import { env } from '../config/env';

function resolveLocalUpload(url?: string | null): string | null {
  if (!url || !url.startsWith('/uploads/')) return null;
  const relative = url.replace(/^\/uploads\//, '');
  const full = path.resolve(env.uploadRoot, relative);
  if (!full.startsWith(env.uploadRoot)) return null;
  return fs.existsSync(full) ? full : null;
}

export async function streamAdmitCardPdf(
  res: Response,
  data: {
    schoolName: string;
    schoolAddress?: string | null;
    schoolPhone?: string | null;
    examName: string;
    academicYear: string;
    studentName: string;
    studentCode: string;
    rollNumber: number;
    className: string;
    sectionName: string;
    guardianName: string;
    photoUrl?: string | null;
    verificationCode: string;
    isException: boolean;
    routine: Array<{
      subjectName: string;
      examDate: Date | null;
      examTime: string | null;
      roomNumber: string | null;
    }>;
  }
): Promise<void> {
  const qrBuffer = await QRCode.toBuffer(
    `ADMIT:${data.verificationCode}|ID:${data.studentCode}|EXAM:${data.examName}`,
    { width: 120, margin: 1 }
  );

  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const safeFilename = `admit-card-${data.studentCode}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  doc.pipe(res);

  // Outer institutional frame
  doc
    .rect(28, 28, doc.page.width - 56, doc.page.height - 56)
    .lineWidth(1.5)
    .stroke('#144535');
  doc
    .rect(34, 34, doc.page.width - 68, doc.page.height - 68)
    .lineWidth(0.5)
    .stroke('#B4690E');

  // Header band
  doc.rect(34, 34, doc.page.width - 68, 84).fill('#144535');
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(data.schoolName, 50, 50, { align: 'center', width: doc.page.width - 100 });
  doc
    .font('Helvetica')
    .fontSize(10)
    .text(
      [data.schoolAddress, data.schoolPhone].filter(Boolean).join('  |  ') ||
        'Academic Examination Cell',
      50,
      78,
      { align: 'center', width: doc.page.width - 100 }
    );
  doc
    .fillColor('#FEF3C7')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(`ADMIT CARD — ${data.examName} (${data.academicYear})`, 50, 96, {
      align: 'center',
      width: doc.page.width - 100,
    });

  // Student info box
  doc.fillColor('#1B2420');
  const infoTop = 140;
  doc.rect(48, infoTop, 360, 145).lineWidth(0.75).stroke('#E2DDD3');

  const rows: Array<[string, string]> = [
    ['Student Name', data.studentName],
    ['Student ID', data.studentCode],
    ['Class & Section', `${data.className} — Section ${data.sectionName}`],
    ['Roll Number', String(data.rollNumber)],
    ['Guardian Name', data.guardianName],
    ['Verification Code', data.verificationCode],
  ];

  let y = infoTop + 14;
  rows.forEach(([label, value]) => {
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#525F59').text(label, 60, y, { width: 120 });
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1B2420').text(`:  ${value}`, 182, y, {
      width: 215,
    });
    y += 21;
  });

  // Photo slot
  const photoBoxX = 428;
  const photoBoxY = infoTop;
  doc.rect(photoBoxX, photoBoxY, 118, 145).lineWidth(0.75).stroke('#E2DDD3');
  const photoPath = resolveLocalUpload(data.photoUrl);
  if (photoPath) {
    try {
      doc.image(photoPath, photoBoxX + 4, photoBoxY + 4, {
        fit: [110, 137],
        align: 'center',
        valign: 'center',
      });
    } catch {
      doc.font('Helvetica').fontSize(9).fillColor('#525F59').text('Student Photo', photoBoxX, photoBoxY + 66, {
        width: 118,
        align: 'center',
      });
    }
  } else {
    doc.font('Helvetica').fontSize(9).fillColor('#525F59').text('Student Photo', photoBoxX, photoBoxY + 66, {
      width: 118,
      align: 'center',
    });
  }

  // Routine table
  let tableTop = 310;
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#144535').text('Examination Routine', 48, tableTop);
  tableTop += 22;

  doc.rect(48, tableTop, 498, 26).fill('#F7F5F0').stroke('#E2DDD3');
  doc.fillColor('#1B2420').font('Helvetica-Bold').fontSize(9.5);
  doc.text('Subject', 58, tableTop + 8, { width: 200 });
  doc.text('Date', 268, tableTop + 8, { width: 95 });
  doc.text('Time', 370, tableTop + 8, { width: 95 });
  doc.text('Room', 470, tableTop + 8, { width: 65 });
  tableTop += 26;

  doc.font('Helvetica').fontSize(9.5).fillColor('#1B2420');
  data.routine.forEach((item, index) => {
    if (tableTop > 640) {
      doc.addPage();
      tableTop = 50;
    }
    const rowBg = index % 2 === 1 ? '#FAF9F6' : '#FFFFFF';
    doc.rect(48, tableTop, 498, 24).fill(rowBg).stroke('#E2DDD3');
    doc.fillColor('#1B2420');
    doc.text(item.subjectName, 58, tableTop + 7, { width: 200 });
    doc.text(
      item.examDate ? new Date(item.examDate).toISOString().slice(0, 10) : 'TBD',
      268,
      tableTop + 7,
      { width: 95 }
    );
    doc.text(item.examTime || 'TBD', 370, tableTop + 7, { width: 95 });
    doc.text(item.roomNumber || '—', 470, tableTop + 7, { width: 65 });
    tableTop += 24;
  });

  // Verification QR & Signatures
  const footerY = Math.max(tableTop + 34, 620);
  doc.image(qrBuffer, 48, footerY, { width: 88, height: 88 });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#525F59')
    .text(`Scan or quote code: ${data.verificationCode}`, 148, footerY + 12, { width: 210 })
    .text('Bring this admit card to every examination hall.', 148, footerY + 28, { width: 210 })
    .text('Electronic verification replaces manual stamps.', 148, footerY + 42, { width: 210 });

  if (data.isException) {
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#B4690E')
      .text('Status: Approved under administrative exception', 148, footerY + 60, { width: 210 });
  }

  doc
    .moveTo(396, footerY + 64)
    .lineTo(544, footerY + 64)
    .lineWidth(0.75)
    .stroke('#1B2420');
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#1B2420')
    .text('Principal / Controller', 396, footerY + 70, { width: 148, align: 'center' });

  doc.end();
}

export async function streamReceiptPdf(
  res: Response,
  data: {
    schoolName: string;
    schoolAddress?: string | null;
    schoolPhone?: string | null;
    receiptNumber: string;
    studentName: string;
    studentCode: string;
    className?: string | null;
    sectionName?: string | null;
    method: string;
    amount: number;
    senderNumber?: string | null;
    trxId?: string | null;
    paidAt: Date;
    approvedAt?: Date | null;
    allocations: Array<{
      invoiceNumber: string;
      title: string;
      amount: number;
    }>;
  }
): Promise<void> {
  const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 32 });
  const safeFilename = `receipt-${data.receiptNumber}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  doc.pipe(res);

  doc
    .rect(20, 20, doc.page.width - 40, doc.page.height - 40)
    .lineWidth(1.2)
    .stroke('#144535');

  doc.rect(20, 20, doc.page.width - 40, 62).fill('#144535');
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(17)
    .text(data.schoolName, 36, 32, { align: 'left' });
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .text([data.schoolAddress, data.schoolPhone].filter(Boolean).join(' | '), 36, 54);
  doc
    .fillColor('#FEF3C7')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text('PAYMENT RECEIPT', doc.page.width - 210, 38, { width: 170, align: 'right' });

  doc.fillColor('#1B2420').font('Helvetica-Bold').fontSize(10);
  doc.text(`Receipt No: ${data.receiptNumber}`, 36, 98);
  doc.text(`Date: ${(data.approvedAt || data.paidAt).toISOString().slice(0, 10)}`, 360, 98, {
    width: 195,
    align: 'right',
  });

  doc.font('Helvetica').fontSize(10);
  doc.text(`Student: ${data.studentName} (${data.studentCode})`, 36, 118);
  if (data.className) {
    doc.text(`Class: ${data.className}${data.sectionName ? ` — ${data.sectionName}` : ''}`, 36, 134);
  }
  doc.text(`Method: ${data.method === 'BKASH_MANUAL' ? 'bKash (Manual Verified)' : 'Cash'}`, 36, 150);
  if (data.trxId) doc.text(`TrxID: ${data.trxId}`, 260, 150);
  if (data.senderNumber) doc.text(`Sender: ${data.senderNumber}`, 410, 150);

  let y = 178;
  doc.rect(36, y, doc.page.width - 72, 22).fill('#F7F5F0').stroke('#E2DDD3');
  doc.fillColor('#1B2420').font('Helvetica-Bold').fontSize(9.5);
  doc.text('Invoice', 46, y + 6, { width: 130 });
  doc.text('Description', 180, y + 6, { width: 250 });
  doc.text('Allocated (BDT)', 430, y + 6, { width: 110, align: 'right' });
  y += 22;

  doc.font('Helvetica').fontSize(9.5);
  data.allocations.forEach((item) => {
    doc.rect(36, y, doc.page.width - 72, 22).stroke('#E2DDD3');
    doc.fillColor('#1B2420');
    doc.text(item.invoiceNumber, 46, y + 6, { width: 130 });
    doc.text(item.title, 180, y + 6, { width: 250 });
    doc.text(`BDT ${item.amount.toFixed(2)}`, 430, y + 6, { width: 110, align: 'right' });
    y += 22;
  });

  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#144535')
    .text(`Total Paid: BDT ${data.amount.toFixed(2)}`, 36, y + 14, {
      width: doc.page.width - 72,
      align: 'right',
    });

  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#525F59')
    .text('This is a computer-generated receipt for an approved payment.', 36, doc.page.height - 52);

  doc.end();
}
