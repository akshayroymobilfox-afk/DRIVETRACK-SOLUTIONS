import { jsPDF } from 'jspdf';
import type { LogoConfig, PaymentRecord } from '../types';

async function imageUrlToPngDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 240;
        canvas.height = img.naturalHeight || 80;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function numberToIndianWords(amountNum: number): string {
  const num = Math.round(Number.isFinite(amountNum) ? amountNum : 0);
  if (num === 0) return 'Zero Rupees Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`.trim();
  };

  const parts: string[] = [];
  const crores = Math.floor(num / 10000000);
  const lakhs = Math.floor((num % 10000000) / 100000);
  const thousands = Math.floor((num % 100000) / 1000);
  const hundreds = Math.floor((num % 1000) / 100);
  const rem = num % 100;

  if (crores) parts.push(`${twoDigits(crores)} Crore`);
  if (lakhs) parts.push(`${twoDigits(lakhs)} Lakh`);
  if (thousands) parts.push(`${twoDigits(thousands)} Thousand`);
  if (hundreds) parts.push(`${ones[hundreds]} Hundred`);
  if (rem) parts.push(twoDigits(rem));

  return `Rupees ${parts.join(' ')} Only`;
}

export async function downloadInvoicePdf(
  invoice: PaymentRecord,
  availableLogos?: LogoConfig[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;

  // Outer Frame
  doc.setDrawColor(11, 30, 59);
  doc.setLineWidth(1);
  doc.rect(8, 8, 194, 281);

  // Header Banner
  doc.setFillColor(11, 30, 59);
  doc.rect(8, 8, 194, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('DRIVETRACK SOLUTIONS', 15, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(134, 239, 172);
  doc.text('AIS-140 GPS Vehicle Tracking, Fitment & Fleet Compliance Services', 15, 27);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(7.5);
  doc.text('Gurgaon HQ: H.N 2, 1st Floor, Office No. 2, Nitin Vihar Colony, Sec-33 | Noida: Sec-4 Gaur City Chowk', 15, 33);
  doc.text('Phone: +91 9560914436 / +91 9319408566 | Email: support@drivetracksolutions.in', 15, 38);

  // Right Invoice Box
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(146, 12, 50, 26, 2, 2, 'F');
  doc.setTextColor(11, 30, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TAX INVOICE', 171, 18.5, { align: 'center' });
  doc.setFontSize(8.5);
  doc.text(invoice.invoiceNumber, 171, 25, { align: 'center' });
  const isPaid = invoice.paymentStatus.toLowerCase() === 'paid';
  doc.setTextColor(isPaid ? 21 : 217, isPaid ? 128 : 119, isPaid ? 61 : 6);
  doc.text(`STATUS: ${invoice.paymentStatus.toUpperCase()}`, 171, 32.5, { align: 'center' });

  // Active Invoice Logos (LOGO 1-4)
  const invoiceLogos = (availableLogos || []).filter((l) => l.isEnabled && l.showOnInvoice);
  let yCursor = 48;
  if (invoiceLogos.length > 0) {
    let xLogo = 14;
    for (const logo of invoiceLogos.slice(0, 4)) {
      const pngData = await imageUrlToPngDataUrl(logo.imageDataUrl);
      if (pngData) {
        doc.addImage(pngData, 'PNG', xLogo, yCursor, 38, 13);
        xLogo += 44;
      }
    }
    yCursor += 18;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(13, yCursor, pageWidth - 13, yCursor);
  yCursor += 6;

  // Bill To & Invoice Metadata Boxes
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(13, yCursor, 92, 42, 2, 2, 'FD');
  doc.roundedRect(110, yCursor, 87, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 30, 59);
  doc.text('BILL TO (CUSTOMER / TRANSPORTER)', 17, yCursor + 6);

  doc.setFontSize(9.5);
  doc.text(String(invoice.customer?.companyName || `Customer #${invoice.customerId}`).slice(0, 40), 17, yCursor + 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Attn: ${invoice.customer?.customerName || 'Authorized Representative'}`, 17, yCursor + 18);
  doc.text(`Phone: ${invoice.customer?.mobile || 'N/A'} | ${invoice.customer?.email || ''}`.slice(0, 52), 17, yCursor + 23);
  doc.text(
    `${invoice.customer?.address || ''}, ${invoice.customer?.city || ''}, ${invoice.customer?.state || ''}`.slice(0, 52),
    17,
    yCursor + 28.5
  );
  doc.setFont('helvetica', 'bold');
  doc.text(`GSTIN: ${invoice.customer?.gstNumber || 'Unregistered / Consumer'}`, 17, yCursor + 35.5);

  // Right Box: Invoice & Vehicle Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 30, 59);
  doc.text('INVOICE & PAYMENT DETAILS', 114, yCursor + 6);

  const invoiceDate = new Date(invoice.paidAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const metaRows: Array<[string, string]> = [
    ['Invoice Date', invoiceDate],
    ['Payment Mode', invoice.paymentMode],
    ['Ref / UTR No.', invoice.transactionRef],
    ['Vehicle Reg.', invoice.vehicle?.registrationNumber || 'Fleet Account Billing'],
    ['Vehicle Model', invoice.vehicle?.vehicleModel || 'N/A'],
  ];

  let metaY = yCursor + 12.5;
  doc.setFontSize(8);
  for (const [k, v] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(`${k}:`, 114, metaY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(v).slice(0, 30), 144, metaY);
    metaY += 5.8;
  }

  yCursor += 50;

  // Itemized Table Header
  doc.setFillColor(11, 30, 59);
  doc.rect(13, yCursor, 184, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('#', 16, yCursor + 6);
  doc.text('SERVICE / DESCRIPTION', 24, yCursor + 6);
  doc.text('HSN/SAC', 102, yCursor + 6);
  doc.text('TAXABLE (INR)', 124, yCursor + 6);
  doc.text('GST 18%', 154, yCursor + 6);
  doc.text('TOTAL (INR)', 176, yCursor + 6);
  yCursor += 9;

  // Table Row
  const baseAmt = Number(invoice.amount || 0);
  const gstAmt = Number(invoice.gstAmount || 0);
  const totalAmt = Number(invoice.totalAmount || 0);
  const cgst = (gstAmt / 2).toFixed(2);
  const sgst = (gstAmt / 2).toFixed(2);

  doc.setDrawColor(203, 213, 225);
  doc.rect(13, yCursor, 184, 22);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('1', 16, yCursor + 8);
  doc.text(invoice.purpose.toUpperCase().slice(0, 42), 24, yCursor + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    invoice.vehicle
      ? `Vehicle: ${invoice.vehicle.registrationNumber} (${invoice.vehicle.vehicleModel})`
      : 'DriveTrack AIS-140 GPS Hardware & Annual Cloud Telemetry Plan',
    24,
    yCursor + 14
  );
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text('85269190', 102, yCursor + 8);
  doc.text(baseAmt.toFixed(2), 124, yCursor + 8);
  doc.text(gstAmt.toFixed(2), 154, yCursor + 8);
  doc.setFont('helvetica', 'bold');
  doc.text(totalAmt.toFixed(2), 176, yCursor + 8);

  yCursor += 28;

  // GST Summary & Words
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(13, yCursor, 108, 34, 2, 2, 'FD');
  doc.roundedRect(126, yCursor, 71, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(11, 30, 59);
  doc.text('AMOUNT IN WORDS', 17, yCursor + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(numberToIndianWords(totalAmt), 98);
  doc.text(wordsLines, 17, yCursor + 14);
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subject to Gurgaon / Greater Noida jurisdiction.', 17, yCursor + 29);

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Taxable Amount:', 130, yCursor + 8);
  doc.text(`INR ${baseAmt.toFixed(2)}`, 193, yCursor + 8, { align: 'right' });
  doc.text('CGST (9%):', 130, yCursor + 14);
  doc.text(`INR ${cgst}`, 193, yCursor + 14, { align: 'right' });
  doc.text('SGST (9%):', 130, yCursor + 20);
  doc.text(`INR ${sgst}`, 193, yCursor + 20, { align: 'right' });
  doc.setDrawColor(203, 213, 225);
  doc.line(130, yCursor + 23.5, 193, yCursor + 23.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(21, 128, 61);
  doc.text('Grand Total:', 130, yCursor + 30);
  doc.text(`INR ${totalAmt.toFixed(2)}`, 193, yCursor + 30, { align: 'right' });

  // Signature & Stamp Footer
  const sigY = 222;
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(13, sigY, 184, 46, 2, 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(11, 30, 59);
  doc.text('TERMS & CONDITIONS', 18, sigY + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('1. AIS-140 SIM & Cloud tracking renewals are valid for the billed subscription period.', 18, sigY + 15);
  doc.text('2. Hardware warranty applies as per manufacturer serial/IMEI norms.', 18, sigY + 21);
  doc.text('3. This is a computer-generated GST tax invoice authorized by DriveTrack Solutions.', 18, sigY + 27);

  // Stamp
  doc.setDrawColor(11, 30, 59);
  doc.setLineWidth(0.6);
  doc.circle(122, sigY + 23, 13);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(11, 30, 59);
  doc.text('DRIVETRACK', 122, sigY + 20, { align: 'center' });
  doc.setTextColor(21, 128, 61);
  doc.text('VERIFIED', 122, sigY + 24.5, { align: 'center' });
  doc.setTextColor(11, 30, 59);
  doc.text('ACCOUNTS', 122, sigY + 29, { align: 'center' });

  // Signatory
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(12);
  doc.setTextColor(11, 30, 59);
  doc.text('Akshay', 168, sigY + 19, { align: 'center' });
  doc.setDrawColor(100, 116, 139);
  doc.line(146, sigY + 24, 190, sigY + 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Authorized Signatory', 168, sigY + 30, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Akshay (Founder & Director)', 168, sigY + 35.5, { align: 'center' });

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'DriveTrack Solutions — "Aapki Gaadi, Hamari Zimmedari!" | +91 9560914436 / +91 9319408566',
    pageWidth / 2,
    279,
    { align: 'center' }
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
