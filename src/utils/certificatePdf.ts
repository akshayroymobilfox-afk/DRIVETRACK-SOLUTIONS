import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { CertificateRecord, LogoConfig } from '../types';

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

export async function generateCertificateQrDataUrl(qrToken: string): Promise<string> {
  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(qrToken)}`;
  return QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#0B1E3B', light: '#FFFFFF' },
  });
}

export async function downloadFitmentCertificatePdf(
  cert: CertificateRecord,
  availableLogos?: LogoConfig[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;

  // Outer Navy Frame
  doc.setDrawColor(11, 30, 59);
  doc.setLineWidth(1.2);
  doc.rect(8, 8, 194, 281);
  doc.setDrawColor(22, 163, 74);
  doc.setLineWidth(0.4);
  doc.rect(10.5, 10.5, 189, 276);

  // Header Banner
  doc.setFillColor(11, 30, 59);
  doc.rect(10.5, 10.5, 189, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('DRIVETRACK SOLUTIONS', 18, 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(134, 239, 172);
  doc.text('AIS-140 VLTD & PANIC BUTTON FITMENT CERTIFICATE', 18, 31);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.text('MORTH / ARAI / ICAT Compliant Vehicle Location Tracking Device Certification', 18, 37.5);

  // Certificate Number & Status Box on right side of header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(142, 14, 53, 27, 2, 2, 'F');
  doc.setTextColor(11, 30, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('CERTIFICATE NO.', 146, 20);
  doc.setFontSize(9.5);
  doc.text(cert.certificateNumber, 146, 26);

  const statusColor =
    cert.status === 'ACTIVE'
      ? [21, 128, 61]
      : cert.status === 'EXPIRING SOON'
      ? [217, 119, 6]
      : [220, 38, 38];
  doc.setTextColor(statusColor[0], statusColor[1], statusColor[2]);
  doc.setFontSize(9);
  doc.text(`STATUS: ${cert.status}`, 146, 35);

  // Render active logos (Logo 1..4) strip below banner
  const logosToRender =
    cert.activeLogos && cert.activeLogos.length > 0
      ? cert.activeLogos
      : (availableLogos || []).filter(
          (l) => l.isEnabled && l.showOnCertificate && cert.selectedLogoSlots.includes(l.slotNumber)
        );

  let yCursor = 51;
  if (logosToRender.length > 0) {
    let xLogo = 16;
    for (const logo of logosToRender.slice(0, 4)) {
      const pngData = await imageUrlToPngDataUrl(logo.imageDataUrl);
      if (pngData) {
        doc.addImage(pngData, 'PNG', xLogo, yCursor, 40, 14);
        xLogo += 45;
      }
    }
    yCursor += 19;
  }

  // Title Divider
  doc.setDrawColor(203, 213, 225);
  doc.line(15, yCursor, pageWidth - 15, yCursor);
  yCursor += 7;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('CERTIFICATE OF AIS-140 GPS FITMENT & ACTIVATION', pageWidth / 2, yCursor, { align: 'center' });
  yCursor += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `This certifies that the below commercial vehicle has been fitted with an approved AIS-140 GPS & Emergency SOS Panic system (${cert.rtoCode}).`,
    pageWidth / 2,
    yCursor,
    { align: 'center' }
  );
  yCursor += 9;

  const drawSection = (title: string, rows: Array<[string, string]>) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(15, yCursor, 180, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 30, 59);
    doc.text(title, 18, yCursor + 5);
    yCursor += 10;

    doc.setFontSize(9);
    for (let i = 0; i < rows.length; i += 2) {
      const [l1, v1] = rows[i];
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(`${l1}:`, 18, yCursor);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(String(v1 || 'N/A').slice(0, 38), 54, yCursor);

      if (rows[i + 1]) {
        const [l2, v2] = rows[i + 1];
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(71, 85, 105);
        doc.text(`${l2}:`, 110, yCursor);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(15, 23, 42);
        doc.text(String(v2 || 'N/A').slice(0, 34), 144, yCursor);
      }
      yCursor += 6.5;
    }
    yCursor += 3;
  };

  drawSection('1. OWNER & FLEET CUSTOMER DETAILS', [
    ['Customer Name', cert.customer?.customerName || 'N/A'],
    ['Company / Fleet', cert.customer?.companyName || 'N/A'],
    ['Mobile Number', cert.customer?.mobile || 'N/A'],
    ['GST Number', cert.customer?.gstNumber || 'Unregistered'],
    ['Address', `${cert.customer?.address || ''}, ${cert.customer?.city || ''}, ${cert.customer?.state || ''}`],
    ['RTO Jurisdiction', cert.rtoCode],
  ]);

  drawSection('2. VEHICLE PARTICULARS', [
    ['Registration No.', cert.vehicle?.registrationNumber || 'N/A'],
    ['Vehicle Type', cert.vehicle?.vehicleType || 'N/A'],
    ['Vehicle Model', cert.vehicle?.vehicleModel || 'N/A'],
    ['Category', cert.vehicle?.vehicleCategory || 'N/A'],
    ['Chassis Number', cert.vehicle?.chassisNumber || 'N/A'],
    ['Engine Number', cert.vehicle?.engineNumber || 'N/A'],
  ]);

  drawSection('3. AIS-140 GPS DEVICE & VALIDITY', [
    ['GPS Device IMEI', cert.device?.imei || 'N/A'],
    ['Serial Number', cert.device?.serialNumber || 'N/A'],
    ['Manufacturer', cert.device?.manufacturer || 'N/A'],
    ['Device Model', cert.device?.model || 'N/A'],
    ['Installation Date', cert.installationDate],
    ['SIM Provider', cert.device?.simProvider || 'M2M eSIM'],
    ['Valid From Date', cert.validFromDate],
    ['Valid Till Date', cert.validTillDate],
  ]);

  // QR Code & Verification + Signature + Stamp Footer Block
  const qrDataUrl = await generateCertificateQrDataUrl(cert.qrVerifyToken);
  const blockY = Math.max(yCursor + 4, 212);

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(15, blockY, 180, 52, 2, 2);

  // Left: QR Code
  doc.addImage(qrDataUrl, 'PNG', 20, blockY + 5, 34, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(11, 30, 59);
  doc.text('SCAN TO VERIFY ONLINE', 37, blockY + 43, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(cert.qrVerifyToken, 37, blockY + 47.5, { align: 'center' });

  // Center: Company Circular Stamp
  doc.setDrawColor(11, 30, 59);
  doc.setLineWidth(0.7);
  doc.circle(103, blockY + 24, 15);
  doc.setLineWidth(0.3);
  doc.circle(103, blockY + 24, 12.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(11, 30, 59);
  doc.text('DRIVETRACK', 103, blockY + 20, { align: 'center' });
  doc.setTextColor(21, 128, 61);
  doc.text('VERIFIED', 103, blockY + 25, { align: 'center' });
  doc.setTextColor(11, 30, 59);
  doc.text('FITMENT SEAL', 103, blockY + 30, { align: 'center' });

  // Right: Authorized Signatory
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(12);
  doc.setTextColor(11, 30, 59);
  doc.text('Akshay', 162, blockY + 21, { align: 'center' });
  doc.setDrawColor(100, 116, 139);
  doc.line(136, blockY + 26, 188, blockY + 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Authorized Signatory', 162, blockY + 32, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(cert.authorizedSignatory, 162, blockY + 37, { align: 'center' });
  doc.text('DriveTrack Solutions India', 162, blockY + 42, { align: 'center' });

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'DriveTrack Solutions — "Aapki Gaadi, Hamari Zimmedari!" | +91 9560914436 / +91 9319408566 | Gurgaon & Greater Noida',
    pageWidth / 2,
    279,
    { align: 'center' }
  );

  doc.save(`${cert.certificateNumber}_${cert.vehicle?.registrationNumber || 'Fitment'}.pdf`);
}
