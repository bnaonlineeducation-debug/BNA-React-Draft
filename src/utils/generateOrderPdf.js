import { jsPDF } from 'jspdf';

function parseOrderItems(ord) {
  if (Array.isArray(ord.items_json)) return ord.items_json;
  try {
    const parsed = JSON.parse(ord.items_json || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatOrderDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getOrderStatusLabel(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'delivered' || s === 'completed') return 'DELIVERED';
  if (s === 'dispatched' || s === 'contacted' || s === 'paid') return s.toUpperCase();
  if (s === 'cancelled') return 'CANCELLED';
  return 'PENDING';
}

function detectImageFormat(dataUrl) {
  const s = String(dataUrl || '');
  if (s.startsWith('data:image/png')) return 'PNG';
  if (s.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

export function createOrderPdfDoc(ord, { photoDataUrl = '' } = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;

  const orderId = ord.order_id || ord.order_no || `ORD-${ord.id || '000'}`;
  const customerName = ord.student_name || ord.full_name || 'Customer';
  const grade = ord.grade || ord.student_class || '—';
  const whatsapp = ord.whatsapp || '—';
  const address = ord.address || ord.delivery_address || '—';
  const paymentMethod = ord.payment_method || 'COD';
  const statusLabel = getOrderStatusLabel(ord.order_status || ord.status);
  const createdAt = formatOrderDate(ord.created_at);
  const items = parseOrderItems(ord);

  const subtotal =
    Number(ord.subtotal ?? ord.subtotal_amount) ||
    items.reduce((sum, it) => sum + Number(it.price || it.unit_price || 0) * Number(it.qty || it.quantity || 1), 0);
  const deliveryFee = Number(ord.delivery_fee ?? ord.delivery_charge ?? 0);
  const totalAmount = Number(ord.total_amount ?? subtotal + deliveryFee);

  // Header Banner (Executive Navy + Gold Rule)
  doc.setFillColor(6, 24, 56);
  doc.rect(0, 0, pageWidth, 92, 'F');
  doc.setFillColor(201, 154, 30);
  doc.rect(0, 92, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('BRILLIANCE NEXUS ACADEMY', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Official Hardcopy Order Invoice & Dispatch Slip', margin, 54);
  doc.text('AKU-EB Study Notes · Formula Sheets · Exam Blueprints', margin, 68);

  // Order ID Badge (Top Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(253, 224, 71);
  doc.text(`ORDER: ${orderId}`, pageWidth - margin, 36, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(241, 245, 249);
  doc.text(`Date: ${createdAt}`, pageWidth - margin, 53, { align: 'right' });
  doc.text(`Status: ${statusLabel}`, pageWidth - margin, 67, { align: 'right' });

  let y = 118;

  const hasPhoto = typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/');

  // Two-Column Recipient & Order Info Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 96, 6, 6, 'FD');

  const colMid = margin + contentWidth / 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(colMid, y + 12, colMid, y + 84);

  // Left: Recipient (+ optional student photo)
  let recipientTextX = margin + 14;
  if (hasPhoto) {
    const pSize = 58;
    const px = margin + 12;
    const py = y + 24;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(px - 2, py - 2, pSize + 4, pSize + 4, 4, 4, 'FD');
    try {
      doc.addImage(photoDataUrl, detectImageFormat(photoDataUrl), px, py, pSize, pSize);
    } catch {
      // ignore invalid image
    }
    recipientTextX = px + pSize + 12;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('RECIPIENT DETAILS', margin + 14, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(customerName, recipientTextX, y + 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(51, 65, 85);
  doc.text(`Grade: ${grade}`, recipientTextX, y + 51);
  doc.text(`WhatsApp: ${whatsapp}`, recipientTextX, y + 64);
  const maxAddrWidth = colMid - recipientTextX - 10;
  const addrWrapped = doc.splitTextToSize(`Address: ${address}`, Math.max(90, maxAddrWidth));
  doc.text(addrWrapped.slice(0, 2), recipientTextX, y + 77);

  // Right: Payment & Fulfillment
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('PAYMENT & FULFILLMENT', colMid + 14, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Payment Method: ${paymentMethod}`, colMid + 14, y + 38);
  doc.text(`Fulfillment Status: ${statusLabel}`, colMid + 14, y + 53);
  doc.text(`Delivery Window: ${ord.delivery_window || '4 to 5 business days'}`, colMid + 14, y + 68);
  doc.text(`Invoice Ref: ${orderId}-PDF`, colMid + 14, y + 81);
  if (ord.payment_slip_url) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(21, 128, 61);
    doc.text('Payment Slip: Attached', pageWidth - margin - 14, y + 18, { align: 'right' });
  }

  y += 120;

  // Section Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 24, 56);
  doc.text('ORDERED ITEMS', margin, y);
  y += 10;

  // Table Header
  doc.setFillColor(11, 44, 104);
  doc.rect(margin, y, contentWidth, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(255, 255, 255);
  doc.text('#', margin + 10, y + 15);
  doc.text('ITEM TITLE', margin + 32, y + 15);
  doc.text('GRADE / SUBJECT', margin + 275, y + 15);
  doc.text('QTY', margin + 395, y + 15, { align: 'right' });
  doc.text('PRICE', margin + 455, y + 15, { align: 'right' });
  doc.text('TOTAL', pageWidth - margin - 10, y + 15, { align: 'right' });
  y += 24;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);

  items.forEach((it, idx) => {
    const title = it.title || 'Academic Resource';
    const itemGrade = it.grade || grade || '—';
    const itemSubject = it.subject || 'General';
    const qty = Number(it.qty ?? it.quantity ?? 1);
    const price = Number(it.price ?? it.unit_price ?? 0);
    const lineTotal = Number(it.line_total ?? price * qty);

    const wrappedTitle = doc.splitTextToSize(title, 232);
    const rowHeight = Math.max(26, wrappedTitle.length * 12 + 12);

    if (y + rowHeight > pageHeight - 150) {
      doc.addPage();
      y = 40;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setTextColor(71, 85, 105);
    doc.text(String(idx + 1), margin + 10, y + 16);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(wrappedTitle, margin + 32, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${itemGrade} · ${itemSubject}`, margin + 275, y + 16);

    doc.setTextColor(15, 23, 42);
    doc.text(String(qty), margin + 395, y + 16, { align: 'right' });
    doc.text(`PKR ${price.toLocaleString()}`, margin + 455, y + 16, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`PKR ${lineTotal.toLocaleString()}`, pageWidth - margin - 10, y + 16, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += rowHeight;
  });

  if (items.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('No line items recorded.', margin + 14, y + 20);
    y += 32;
  }

  y += 22;

  // Totals Summary Box
  const boxWidth = 230;
  const boxX = pageWidth - margin - boxWidth;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(boxX, y, boxWidth, 84, 6, 6, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', boxX + 14, y + 22);
  doc.text(`PKR ${subtotal.toLocaleString()}`, boxX + boxWidth - 14, y + 22, { align: 'right' });

  doc.text('Delivery Charges', boxX + 14, y + 40);
  doc.text(
    deliveryFee > 0 ? `PKR ${deliveryFee.toLocaleString()}` : 'Included / TBD',
    boxX + boxWidth - 14,
    y + 40,
    { align: 'right' }
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(boxX + 14, y + 51, boxX + boxWidth - 14, y + 51);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 24, 56);
  doc.text('Grand Total', boxX + 14, y + 70);
  doc.text(`PKR ${totalAmount.toLocaleString()}`, boxX + boxWidth - 14, y + 70, { align: 'right' });

  // Left Note Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 24, 56);
  doc.text('DISPATCH NOTE', margin, y + 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  const noteText =
    'Please verify recipient phone and parcel count prior to courier handoff. Keep this PDF slip attached to the dispatch record for BNA accounting.';
  doc.text(doc.splitTextToSize(noteText, contentWidth - boxWidth - 26), margin, y + 32);

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageHeight - 40, pageWidth - margin, pageHeight - 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Brilliance Nexus Academy · Order Invoice ${orderId} · Generated for Admin Archive`,
    pageWidth / 2,
    pageHeight - 24,
    { align: 'center' }
  );

  return { doc, filename: `BNA-Order-${orderId}.pdf` };
}

export function buildOrderPdfBlobUrl(ord, opts = {}) {
  const { doc, filename } = createOrderPdfDoc(ord, opts);
  const blob = doc.output('blob');
  return { url: URL.createObjectURL(blob), filename };
}

export function downloadOrderPdf(ord, opts = {}) {
  const { doc, filename } = createOrderPdfDoc(ord, opts);
  doc.save(filename);
}
