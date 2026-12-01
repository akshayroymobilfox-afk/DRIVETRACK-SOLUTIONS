import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

export function exportReportToExcel(
  reportTitle: string,
  rows: Array<Record<string, unknown>>
): void {
  const safeRows = rows.length > 0 ? rows : [{ Notice: 'No records available' }];
  const worksheet = XLSX.utils.json_to_sheet(safeRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, reportTitle.slice(0, 28));
  const filename = `DriveTrack_${reportTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

export function exportReportToPdf(
  reportTitle: string,
  rows: Array<Record<string, unknown>>
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Header
  doc.setFillColor(11, 30, 59);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`DRIVETRACK SOLUTIONS — ${reportTitle.toUpperCase()}`, 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(134, 239, 172);
  doc.text(`Generated on ${new Date().toLocaleString('en-IN')} | Total Records: ${rows.length}`, 14, 19);

  if (rows.length === 0) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(11);
    doc.text('No records found for this report criteria.', 14, 40);
    doc.save(`DriveTrack_${reportTitle.replace(/\s+/g, '_')}.pdf`);
    return;
  }

  const keys = Object.keys(rows[0]).filter((k) => k !== 'fileDataUrl' && k !== 'imageDataUrl').slice(0, 9);
  const colWidth = 268 / Math.max(keys.length, 1);

  let y = 34;
  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 5, 269, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 30, 59);
  keys.forEach((k, idx) => {
    doc.text(k.toUpperCase().slice(0, 18), 16 + idx * colWidth, y);
  });

  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  rows.forEach((row, rIdx) => {
    if (y > 192) {
      doc.addPage();
      y = 20;
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 4.5, 269, 6.5, 'F');
    }
    doc.setTextColor(30, 41, 59);
    keys.forEach((k, idx) => {
      const rawVal = row[k];
      const str = rawVal === null || rawVal === undefined ? '-' : String(rawVal);
      doc.text(str.slice(0, 24), 16 + idx * colWidth, y);
    });
    y += 6.5;
  });

  doc.save(`DriveTrack_${reportTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
